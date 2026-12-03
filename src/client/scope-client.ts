import {
  discoverSeatplanActionId,
  getCachedSeatplanActionId,
  invalidateSeatplanActionCache,
} from './action-discovery.js';
import {
  decodeNextFlightStream,
  findJsonPropertyValues,
  parseRscFlightRows,
  parseSeatplanRscResponse,
  resolveRscReferences,
  StaleServerActionError,
  stripRscDatePrefix,
} from './rsc-parser.js';
import type {
  CinemaInfo,
  MovieShowtimesData,
  MovieStatus,
  MovieSummary,
  SeatArea,
  SeatItem,
  SeatPlanData,
  SeatPlanNotice,
  SeatStatus,
  ShowtimeSession,
  TicketPrice,
} from './types.js';

export const DEFAULT_SCOPE_BASE_URL = 'https://www.scopecinemas.com';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface ScopeClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  userAgent?: string;
  fetchFn?: typeof fetch;
}

/**
 * Execute an async mapper over `items` with bounded concurrency, preserving order.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const workerCount = Math.min(items.length, Math.max(1, Math.floor(limit) || 1));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (true) {
      const current = nextIndex++;
      if (current >= items.length) return;
      results[current] = await fn(items[current], current);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

interface RawTheaterWrapper {
  theater?: {
    id?: string;
    name?: string;
    city?: string;
  };
}

interface RawMovieItem {
  id?: string;
  slug?: string;
  name?: string;
  movieTitle?: string;
  image?: string;
  mobile_image?: string;
  status?: number;
  scope_exclusive?: boolean;
  release_date?: string;
  movieTheaters?: RawTheaterWrapper[];
  hasSessions?: boolean;
  genres?: string[];
  languages?: string[];
  formats?: string[];
}

interface RawMovieOption {
  id?: string;
  slug?: string;
  movieTitle?: string;
  headerTags?: {
    genre?: string[];
    movieDuration?: { hours?: number; minutes?: number } | null;
    experiences?: Array<{ id?: string; name?: string }>;
    rating?: string | null;
  };
}

interface RawCinema {
  id?: string;
  name?: string;
  vista_code?: string;
  city?: string;
  order?: number;
}

interface RawSession {
  Cinema_strID?: string;
  Session_lngSessionId?: number;
  Film_strCode?: string;
  Screen_bytNum?: number;
  Screen_strName?: string;
  Session_dtmRealShow?: string;
  Session_intSeatsAvail?: number;
  Attrib_strShortName?: string;
  Attrib_strAltDescription?: string;
  date?: string;
  show_date?: string;
  show_time?: string;
  date_time?: string;
  status?: boolean;
  theater_id?: string;
  theater_name?: string;
  movie_id?: string;
  movie_data?: {
    slug?: string;
    movieTitle?: string;
    genres?: string[];
    duration?: { hours?: number; minutes?: number } | null;
    experience?: Array<{ name?: string }>;
  };
  experience_id?: string;
  experience_name?: string;
}

interface RawSeat {
  seatID?: string;
  alias?: string;
  rowID?: number;
  rowLabel?: string;
  col?: number;
  gridID?: number;
  status?: number;
  strAreaCode?: string;
  strAreaNum?: string;
}

interface RawSeatArea {
  strAreaCode?: string;
  strAreaNum?: string;
  areaName?: string;
  name?: string;
  rows?: number;
  cols?: number;
  seats?: RawSeat[];
}

interface RawPrice {
  Cinema_strID?: string;
  AreaCat_strCode?: string;
  TType_strCode?: string;
  TType_strDescription?: string;
  name?: string;
  Price_curPrice?: number;
  Price_strChildTicket?: string;
  status?: number | boolean;
}

export class ScopeClient {
  readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly userAgent: string;
  private readonly fetchFn: typeof fetch;
  private readonly showtimesHtmlCache = new Map<string, string>();

  constructor(options: ScopeClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_SCOPE_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.retryDelayMs = options.retryDelayMs ?? 300;
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  /**
   * Fetch Now Showing and Coming Soon movies from Scope Cinemas.
   * Performs a best-effort metadata enrichment from a single active showtimes page
   * to populate genres, formats, and runtime when available.
   */
  async fetchMovies(): Promise<MovieSummary[]> {
    const pages: Array<{ path: string; defaultStatus: MovieStatus }> = [
      { path: '/movies/now-showing', defaultStatus: 'now_showing' },
      { path: '/movies/coming-soon', defaultStatus: 'coming_soon' },
    ];

    const settled = await Promise.allSettled(
      pages.map(async ({ path, defaultStatus }) => {
        const html = await this.getHtml(`${this.baseUrl}${path}`);
        return { defaultStatus, movies: this.parseMoviesFromHtml(html, defaultStatus) };
      }),
    );

    const bySlug = new Map<string, MovieSummary>();
    let anySuccess = false;
    let lastError: unknown = null;

    for (const result of settled) {
      if (result.status === 'fulfilled') {
        anySuccess = true;
        for (const movie of result.value.movies) {
          const existing = bySlug.get(movie.slug);
          if (!existing) {
            bySlug.set(movie.slug, movie);
          } else if (existing.status === 'coming_soon' && movie.status === 'now_showing') {
            bySlug.set(movie.slug, mergeMovieSummary(movie, existing));
          } else {
            bySlug.set(movie.slug, mergeMovieSummary(existing, movie));
          }
        }
      } else {
        lastError = result.reason;
      }
    }

    if (!anySuccess) {
      throw lastError instanceof Error ? lastError : new Error('Failed to fetch Scope Cinemas movies');
    }

    // Fallback to `/movies` if neither specialized page yielded any movies
    if (bySlug.size === 0) {
      const html = await this.getHtml(`${this.baseUrl}/movies`);
      for (const movie of this.parseMoviesFromHtml(html, 'now_showing')) {
        bySlug.set(movie.slug, movie);
      }
    }

    const movies = Array.from(bySlug.values());

    // Best-effort enrichment: one showtimes page contains `movieOptionsData` and
    // `sessionList` for all active movies with genres, formats, and runtime.
    const activeMovie = movies.find((m) => m.ticketingOpen);
    if (activeMovie) {
      try {
        const showtimesHtml = await this.getHtml(activeMovie.showtimesUrl);
        this.showtimesHtmlCache.set(activeMovie.slug, showtimesHtml);
        this.enrichMoviesFromShowtimesHtml(movies, showtimesHtml);
      } catch {
        // Enrichment is optional; keep base movie list on failure
      }
    }

    return movies;
  }

  /**
   * Fetch all showtimes across available dates & cinemas for a specific movie slug.
   */
  async fetchShowtimes(slug: string): Promise<MovieShowtimesData> {
    const cleanSlug = slug.trim().replace(/^\/+|\/+$/g, '');
    const showtimesUrl = `${this.baseUrl}/movies/${encodeURIComponent(cleanSlug)}/showtimes`;
    const html = await this.getHtml(showtimesUrl);
    this.showtimesHtmlCache.set(cleanSlug, html);

    // Opportunistically warm the action ID cache in the background? Better: don't block
    // metadata-only `get_movie_showtimes` with an extra JS chunk fetch unless needed.
    return this.parseShowtimesFromHtml(cleanSlug, showtimesUrl, html);
  }

  /**
   * Fetch live seat layout, availability, and LKR ticket pricing for a specific showtime
   * via Next.js Server Action `getSeatplanAction` (read-only).
   * Automatically refreshes the Server Action ID if Scope rejects a stale hash.
   */
  async fetchSeatPlan(slug: string, sessionId: number, cinemaId: string): Promise<SeatPlanData> {
    const cleanSlug = slug.trim().replace(/^\/+|\/+$/g, '');
    const showtimesUrl = `${this.baseUrl}/movies/${encodeURIComponent(cleanSlug)}/showtimes`;

    let actionId = getCachedSeatplanActionId();
    if (!actionId) {
      const html = await this.getOrFetchShowtimesHtml(cleanSlug, showtimesUrl);
      actionId = await discoverSeatplanActionId(html, this.baseUrl, {
        fetchFn: this.fetchFn,
        timeoutMs: this.timeoutMs,
      });
    }

    try {
      const rawResponse = await this.postSeatplanAction(showtimesUrl, actionId, sessionId, cinemaId);
      return this.mapSeatPlanResponse(rawResponse, sessionId, cinemaId);
    } catch (error) {
      if (error instanceof StaleServerActionError) {
        invalidateSeatplanActionCache();
        const freshHtml = await this.getHtml(showtimesUrl);
        this.showtimesHtmlCache.set(cleanSlug, freshHtml);
        const freshActionId = await discoverSeatplanActionId(freshHtml, this.baseUrl, {
          forceRefresh: true,
          fetchFn: this.fetchFn,
          timeoutMs: this.timeoutMs,
        });
        const rawResponse = await this.postSeatplanAction(
          showtimesUrl,
          freshActionId,
          sessionId,
          cinemaId,
        );
        return this.mapSeatPlanResponse(rawResponse, sessionId, cinemaId);
      }
      throw error;
    }
  }

  private async getOrFetchShowtimesHtml(slug: string, showtimesUrl: string): Promise<string> {
    const cached = this.showtimesHtmlCache.get(slug);
    if (cached) return cached;
    const html = await this.getHtml(showtimesUrl);
    this.showtimesHtmlCache.set(slug, html);
    return html;
  }

  private async getHtml(url: string): Promise<string> {
    return this.withRetries(async () => {
      const res = await this.fetchWithTimeout(url, {
        method: 'GET',
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'User-Agent': this.userAgent,
        },
      });
      if (!res.ok) {
        throw new HttpStatusError(res.status, `GET ${url} failed with HTTP ${res.status}`);
      }
      return res.text();
    });
  }

  private async postSeatplanAction(
    showtimesUrl: string,
    actionId: string,
    sessionId: number,
    cinemaId: string,
  ): Promise<Record<string, unknown>> {
    return this.withRetries(async () => {
      const res = await this.fetchWithTimeout(showtimesUrl, {
        method: 'POST',
        headers: {
          Accept: 'text/x-component',
          'Content-Type': 'text/plain;charset=UTF-8',
          'Next-Action': actionId,
          'User-Agent': this.userAgent,
        },
        body: JSON.stringify([sessionId, cinemaId]),
      });

      const bodyText = await res.text();

      if (
        res.status === 404 ||
        res.headers.get('x-nextjs-action-not-found') === '1' ||
        /server action not found/i.test(bodyText)
      ) {
        throw new StaleServerActionError(
          `Next-Action "${actionId}" rejected with HTTP ${res.status}: ${bodyText.slice(0, 120)}`,
        );
      }

      if (!res.ok) {
        throw new HttpStatusError(
          res.status,
          `POST ${showtimesUrl} (getSeatplanAction) failed with HTTP ${res.status}`,
        );
      }

      return parseSeatplanRscResponse(bodyText);
    });
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await this.fetchFn(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  private async withRetries<T>(fn: () => Promise<T>): Promise<T> {
    let attempt = 0;
    let lastError: unknown;
    while (attempt <= this.maxRetries) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        // Never retry stale action errors at the transport layer — caller refreshes action ID
        if (err instanceof StaleServerActionError) throw err;
        // Only retry on network/abort errors or transient HTTP 429/5xx
        if (err instanceof HttpStatusError && err.status < 500 && err.status !== 429) {
          throw err;
        }
        if (attempt >= this.maxRetries) break;
        const backoff = this.retryDelayMs * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, backoff));
        attempt++;
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  private parseMoviesFromHtml(html: string, defaultStatus: MovieStatus): MovieSummary[] {
    const stream = decodeNextFlightStream(html);
    if (!stream) return [];

    const rawMovies: RawMovieItem[] = [];
    const initialMovieLists = findJsonPropertyValues<RawMovieItem[]>(stream, 'initialMovies');
    for (const list of initialMovieLists) {
      if (Array.isArray(list)) {
        rawMovies.push(...list);
      }
    }

    // Fallback for `/movies` landing page where cards are individual `"data":{"id":...,"slug":...}` props
    if (rawMovies.length === 0) {
      const cardDataList = findJsonPropertyValues<RawMovieItem>(stream, 'data');
      for (const item of cardDataList) {
        if (item && typeof item === 'object' && typeof item.slug === 'string' && typeof item.name === 'string') {
          rawMovies.push(item);
        }
      }
    }

    const result: MovieSummary[] = [];
    const seenSlugs = new Set<string>();

    for (const raw of rawMovies) {
      if (!raw || typeof raw.slug !== 'string' || !raw.slug) continue;
      if (seenSlugs.has(raw.slug)) continue;
      seenSlugs.add(raw.slug);

      const title = (raw.name ?? raw.movieTitle ?? raw.slug).trim();
      const status: MovieStatus = raw.scope_exclusive
        ? 'exclusive'
        : raw.status === 2
          ? 'coming_soon'
          : raw.status === 1
            ? 'now_showing'
            : defaultStatus;

      const locations = dedupeStrings(
        (raw.movieTheaters ?? [])
          .map((mt) => mt?.theater?.name?.trim())
          .filter((n): n is string => Boolean(n)),
      );

      const languages = raw.languages?.length
        ? dedupeStrings(raw.languages)
        : inferLanguagesFromTitle(title);

      result.push({
        id: raw.id,
        title,
        slug: raw.slug,
        genres: raw.genres ? dedupeStrings(raw.genres) : [],
        languages,
        locations,
        formats: raw.formats ? dedupeStrings(raw.formats) : [],
        releaseDate: stripRscDatePrefix(raw.release_date),
        status,
        ticketingOpen: Boolean(raw.hasSessions),
        posterUrl: raw.image ?? raw.mobile_image,
        movieUrl: `${this.baseUrl}/movies/${raw.slug}`,
        showtimesUrl: `${this.baseUrl}/movies/${raw.slug}/showtimes`,
      });
    }

    return result;
  }

  private enrichMoviesFromShowtimesHtml(movies: MovieSummary[], html: string): void {
    const stream = decodeNextFlightStream(html);
    if (!stream) return;

    const optionsBySlug = new Map<string, RawMovieOption>();
    const selectedMovies = findJsonPropertyValues<RawMovieOption>(stream, 'selectedMovieData');
    for (const sel of selectedMovies) {
      if (sel?.slug) optionsBySlug.set(sel.slug, sel);
    }

    const optionLists = findJsonPropertyValues<RawMovieOption[]>(stream, 'movieOptionsData');
    for (const list of optionLists) {
      if (!Array.isArray(list)) continue;
      for (const opt of list) {
        if (opt?.slug) optionsBySlug.set(opt.slug, opt);
      }
    }

    const sessionLists = findJsonPropertyValues<RawSession[]>(stream, 'sessionList');
    const formatsBySlug = new Map<string, Set<string>>();
    const locationsBySlug = new Map<string, Set<string>>();
    const genresBySlug = new Map<string, Set<string>>();
    const runtimeBySlug = new Map<string, string>();

    for (const list of sessionLists) {
      if (!Array.isArray(list)) continue;
      for (const session of list) {
        const sSlug = session?.movie_data?.slug;
        if (!sSlug) continue;
        const fmt = session.experience_name ?? session.Attrib_strShortName;
        if (fmt) {
          if (!formatsBySlug.has(sSlug)) formatsBySlug.set(sSlug, new Set());
          formatsBySlug.get(sSlug)!.add(fmt.trim());
        }
        if (session.theater_name) {
          if (!locationsBySlug.has(sSlug)) locationsBySlug.set(sSlug, new Set());
          locationsBySlug.get(sSlug)!.add(session.theater_name.trim());
        }
        if (Array.isArray(session.movie_data?.genres)) {
          if (!genresBySlug.has(sSlug)) genresBySlug.set(sSlug, new Set());
          for (const g of session.movie_data.genres) {
            if (g?.trim()) genresBySlug.get(sSlug)!.add(g.trim());
          }
        }
        if (!runtimeBySlug.has(sSlug)) {
          const dur = formatDuration(session.movie_data?.duration);
          if (dur) runtimeBySlug.set(sSlug, dur);
        }
      }
    }

    for (const movie of movies) {
      const opt = optionsBySlug.get(movie.slug);
      if (opt?.headerTags) {
        if (movie.genres.length === 0 && Array.isArray(opt.headerTags.genre)) {
          movie.genres = dedupeStrings(opt.headerTags.genre);
        }
        if (!movie.runtime) {
          movie.runtime = formatDuration(opt.headerTags.movieDuration);
        }
        if (Array.isArray(opt.headerTags.experiences)) {
          const expNames = opt.headerTags.experiences
            .map((e) => e?.name?.trim())
            .filter((n): n is string => Boolean(n));
          movie.formats = dedupeStrings([...movie.formats, ...expNames]);
        }
      }

      if (movie.genres.length === 0 && genresBySlug.has(movie.slug)) {
        movie.genres = Array.from(genresBySlug.get(movie.slug)!);
      }
      if (!movie.runtime && runtimeBySlug.has(movie.slug)) {
        movie.runtime = runtimeBySlug.get(movie.slug);
      }

      const sessionFormats = formatsBySlug.get(movie.slug);
      if (sessionFormats) {
        movie.formats = dedupeStrings([...movie.formats, ...sessionFormats]);
      }

      const sessionLocations = locationsBySlug.get(movie.slug);
      if (movie.locations.length === 0 && sessionLocations) {
        movie.locations = Array.from(sessionLocations);
      }
    }
  }

  private parseShowtimesFromHtml(
    slug: string,
    showtimesUrl: string,
    html: string,
  ): MovieShowtimesData {
    const stream = decodeNextFlightStream(html);
    if (!stream) {
      return {
        slug,
        showtimesUrl,
        cinemas: [],
        sessions: [],
        dates: [],
      };
    }

    const rows = parseRscFlightRows(stream);

    // Extract selectedMovieData (if present)
    const selectedMovies = findJsonPropertyValues<RawMovieOption>(stream, 'selectedMovieData');
    const selectedMovie = selectedMovies.find((m) => m?.slug === slug) ?? selectedMovies[0];

    // Extract cinemaList (skip string RSC references like "$28:...", resolving via rows if needed)
    let rawCinemas: RawCinema[] = [];
    const cinemaCandidates = findJsonPropertyValues<RawCinema[]>(stream, 'cinemaList');
    for (const cand of cinemaCandidates) {
      if (Array.isArray(cand) && cand.length > 0) {
        rawCinemas = cand;
        break;
      }
    }
    if (rawCinemas.length === 0) {
      // Check for `"cinemaList":"$28:..."`
      const refMatch = stream.match(/"cinemaList":"(\$[^"]+)"/);
      if (refMatch?.[1]) {
        const resolved = resolveRscReferences(refMatch[1], rows);
        if (Array.isArray(resolved)) {
          rawCinemas = resolved as RawCinema[];
        }
      }
    }

    const cinemas: CinemaInfo[] = rawCinemas
      .filter((c) => c && (c.name || c.vista_code))
      .map((c) => ({
        id: c.id,
        name: (c.name ?? c.vista_code ?? '').trim(),
        vistaCode: (c.vista_code ?? '').trim(),
        city: c.city,
        order: c.order,
      }));

    const cinemaNameByVista = new Map<string, string>();
    for (const c of cinemas) {
      if (c.vistaCode && c.name) {
        cinemaNameByVista.set(c.vistaCode.toUpperCase(), c.name);
      }
    }

    // Extract sessionList (Scope embeds sessions for all active movies in `sessionList`,
    // so filter to the requested `slug` or `movieId` when `movie_data.slug` is present).
    const sessionLists = findJsonPropertyValues<RawSession[]>(stream, 'sessionList');
    const allRawSessions: RawSession[] = [];
    for (const list of sessionLists) {
      if (Array.isArray(list)) {
        allRawSessions.push(...list);
      }
    }

    const hasAnyMovieSlug = allRawSessions.some((s) => Boolean(s?.movie_data?.slug));
    const selectedMovieId = selectedMovie?.id;

    const matchingRawSessions = allRawSessions.filter((s) => {
      if (!s || typeof s.Session_lngSessionId !== 'number') return false;
      if (s.movie_data?.slug) {
        return s.movie_data.slug === slug;
      }
      if (selectedMovieId && s.movie_id) {
        return s.movie_id === selectedMovieId;
      }
      return !hasAnyMovieSlug;
    });

    let movieTitle = selectedMovie?.movieTitle?.trim();
    let movieId = selectedMovie?.id;
    let genres = selectedMovie?.headerTags?.genre
      ? dedupeStrings(selectedMovie.headerTags.genre)
      : undefined;
    let runtime = formatDuration(selectedMovie?.headerTags?.movieDuration);
    const formatSet = new Set<string>(
      (selectedMovie?.headerTags?.experiences ?? [])
        .map((e) => e?.name?.trim())
        .filter((n): n is string => Boolean(n)),
    );

    const sessions: ShowtimeSession[] = matchingRawSessions.map((s) => {
      if (!movieTitle && s.movie_data?.movieTitle) movieTitle = s.movie_data.movieTitle.trim();
      if (!movieId && s.movie_id) movieId = s.movie_id;
      if ((!genres || genres.length === 0) && s.movie_data?.genres) {
        genres = dedupeStrings(s.movie_data.genres);
      }
      if (!runtime && s.movie_data?.duration) {
        runtime = formatDuration(s.movie_data.duration);
      }

      const cinemaId = (s.Cinema_strID ?? '').trim();
      const theaterName =
        (s.theater_name ?? cinemaNameByVista.get(cinemaId.toUpperCase()) ?? cinemaId).trim();
      const formatShort = (
        s.Attrib_strShortName ??
        s.Attrib_strAltDescription ??
        s.experience_name ??
        ''
      ).trim();
      const experienceName = (s.experience_name ?? formatShort ?? s.Screen_strName ?? '').trim();
      if (experienceName) formatSet.add(experienceName);
      if (formatShort) formatSet.add(formatShort);

      const dateStr = (s.date ?? (s.date_time ? s.date_time.slice(0, 10) : '')).trim();
      const realShowDtm = (s.Session_dtmRealShow ?? s.show_time ?? '').trim();
      const showTime = (s.show_time ?? extractTimeLabel(realShowDtm)).trim() || undefined;
      const showDate = (s.show_date ?? formatShortDateLabel(dateStr)).trim() || undefined;

      return {
        sessionId: s.Session_lngSessionId!,
        cinemaId,
        theaterId: s.theater_id,
        theaterName,
        experienceId: s.experience_id,
        experienceName,
        formatShort,
        date: dateStr,
        showDate,
        showTime,
        realShowDtm,
        status: Boolean(s.status),
        screenNum: s.Screen_bytNum,
        screenName: s.Screen_strName?.trim(),
        filmCode: s.Film_strCode?.trim(),
        seatsAvailHint: typeof s.Session_intSeatsAvail === 'number' ? s.Session_intSeatsAvail : undefined,
      };
    });

    const dates = dedupeStrings(sessions.map((s) => s.date).filter(Boolean)).sort();

    return {
      slug,
      movieId,
      movieTitle,
      genres,
      formats: Array.from(formatSet),
      runtime,
      showtimesUrl,
      cinemas,
      sessions,
      dates,
    };
  }

  private mapSeatPlanResponse(
    raw: Record<string, unknown>,
    requestedSessionId: number,
    requestedCinemaId: string,
  ): SeatPlanData {
    if (raw.success === false) {
      const errMsg = typeof raw.message === 'string' && raw.message ? raw.message : 'Scope returned success=false';
      throw new Error(`getSeatplanAction failed: ${errMsg}`);
    }

    const outerData = (raw.data ?? {}) as Record<string, unknown>;
    const meta = (outerData.data ?? {}) as Record<string, unknown>;
    const rawAreas = Array.isArray(outerData.groupedSeatAreas)
      ? (outerData.groupedSeatAreas as RawSeatArea[])
      : [];
    const rawPrices = Array.isArray(outerData.prices)
      ? (outerData.prices as RawPrice[])
      : [];
    const reservation = (outerData.reservation ?? {}) as Record<string, unknown>;
    const rawNotice = outerData.notice as Record<string, unknown> | undefined;

    const areas: SeatArea[] = rawAreas.map((area) => {
      const areaCode = String(area.strAreaCode ?? '');
      const areaNum = String(area.strAreaNum ?? '');
      const areaName = String(area.areaName ?? area.name ?? areaCode ?? 'General').trim();
      const rawSeats = Array.isArray(area.seats) ? area.seats : [];

      const seats: SeatItem[] = rawSeats.map((s) => {
        const rawStatus = typeof s.status === 'number' ? s.status : Number(s.status ?? 0);
        const alias = String(s.alias ?? '').trim();
        const rowLabel =
          typeof s.rowLabel === 'string' && s.rowLabel.trim()
            ? s.rowLabel.trim()
            : extractRowFromAlias(alias);

        return {
          seatId: String(s.seatID ?? ''),
          alias,
          rowId: Number(s.rowID ?? 0),
          rowLabel,
          col: Number(s.col ?? 0),
          gridId: typeof s.gridID === 'number' ? s.gridID : undefined,
          areaCode: String(s.strAreaCode ?? areaCode),
          areaNum: s.strAreaNum !== undefined ? String(s.strAreaNum) : areaNum,
          rawStatus,
          status: mapSeatStatus(rawStatus),
        };
      });

      return {
        areaCode,
        areaNum,
        areaName,
        rows: Number(area.rows ?? 0),
        cols: Number(area.cols ?? 0),
        seats,
      };
    });

    const prices: TicketPrice[] = rawPrices.map((p) => {
      const description = String(p.TType_strDescription ?? p.name ?? '').trim();
      const isChild =
        String(p.Price_strChildTicket ?? '').toUpperCase() === 'Y' || /\bchild\b/i.test(description);
      return {
        cinemaId: String(p.Cinema_strID ?? requestedCinemaId),
        areaCatCode: String(p.AreaCat_strCode ?? ''),
        ticketTypeCode: String(p.TType_strCode ?? ''),
        description,
        priceLkr: Number(p.Price_curPrice ?? 0),
        isChild,
        status: (p.status as number | boolean | undefined) ?? 1,
      };
    });

    const rowNumbers = Array.isArray(reservation.rowNumbers)
      ? reservation.rowNumbers.map((r) => String(r))
      : dedupeStrings(
          areas.flatMap((a) => a.seats.map((s) => s.rowLabel ?? '')).filter(Boolean),
        );

    const locationObj = meta.location as Record<string, unknown> | undefined;
    const notice: SeatPlanNotice | undefined =
      rawNotice && typeof rawNotice === 'object'
        ? {
            status: Boolean(rawNotice.status),
            title: typeof rawNotice.title === 'string' && rawNotice.title ? rawNotice.title : undefined,
            body: typeof rawNotice.body === 'string' && rawNotice.body ? rawNotice.body : undefined,
          }
        : undefined;

    return {
      sessionId: Number(meta.Session_lngSessionId ?? requestedSessionId),
      cinemaId: String(meta.Cinema_strID ?? requestedCinemaId),
      seatsAvailReported: Number(meta.Session_intSeatsAvail ?? 0),
      seatsTotalReported: Number(meta.Session_intSeatsTotal ?? 0),
      screenName: typeof meta.Screen_strName === 'string' ? meta.Screen_strName.trim() : undefined,
      realShowDtm: stripRscDatePrefix(meta.Session_dtmRealShow),
      showDate: typeof meta.show_date === 'string' ? meta.show_date.trim() : undefined,
      showTime: typeof meta.show_time === 'string' ? meta.show_time.trim() : undefined,
      theaterName:
        typeof locationObj?.name === 'string'
          ? locationObj.name.trim()
          : typeof locationObj?.short_name === 'string'
            ? locationObj.short_name.trim()
            : undefined,
      rowNumbers,
      areas,
      prices,
      notice,
    };
  }
}

class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpStatusError';
  }
}

export function mapSeatStatus(rawStatus: number): SeatStatus {
  if (rawStatus === 1) return 'occupied';
  if (rawStatus === 6) return 'unavailable';
  return 'available';
}

function dedupeStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const trimmed = val.trim();
    if (!trimmed) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function mergeMovieSummary(primary: MovieSummary, secondary: MovieSummary): MovieSummary {
  return {
    ...primary,
    genres: dedupeStrings([...primary.genres, ...secondary.genres]),
    languages: dedupeStrings([...primary.languages, ...secondary.languages]),
    locations: dedupeStrings([...primary.locations, ...secondary.locations]),
    formats: dedupeStrings([...primary.formats, ...secondary.formats]),
    runtime: primary.runtime ?? secondary.runtime,
    releaseDate: primary.releaseDate ?? secondary.releaseDate,
    ticketingOpen: primary.ticketingOpen || secondary.ticketingOpen,
    posterUrl: primary.posterUrl ?? secondary.posterUrl,
  };
}

function inferLanguagesFromTitle(title: string): string[] {
  const known = ['Sinhala', 'Tamil', 'Hindi', 'Japanese', 'Malayalam', 'Telugu', 'Korean', 'English'];
  const found: string[] = [];
  for (const lang of known) {
    const re = new RegExp(`\\b${lang}\\b`, 'i');
    if (re.test(title)) found.push(lang);
  }
  return found;
}

function formatDuration(duration?: { hours?: number; minutes?: number } | null): string | undefined {
  if (!duration) return undefined;
  const h = Number(duration.hours ?? 0);
  const m = Number(duration.minutes ?? 0);
  if (h <= 0 && m <= 0) return undefined;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function extractRowFromAlias(alias: string): string | undefined {
  const match = alias.match(/^([A-Za-z]+)/);
  return match?.[1];
}

function extractTimeLabel(realShowDtm: string): string {
  if (!realShowDtm) return '';
  if (/\b(?:AM|PM)\b/i.test(realShowDtm)) return realShowDtm;
  const match = realShowDtm.match(/T(\d{2}):(\d{2})/);
  if (!match) return realShowDtm;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${minute} ${period}`;
}

function formatShortDateLabel(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  });
}
