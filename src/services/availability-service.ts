import { ScopeClient, mapWithConcurrency } from '../client/scope-client.js';
import type {
  MovieShowtimesData,
  MovieSummary,
  SeatPlanData,
  ShowtimeSession,
} from '../client/types.js';
import { CACHE_TTLS, TtlCache } from './cache.js';
import {
  analyzeSeatPlan,
  type AvailabilityStatus,
  type SeatPlanAnalysis,
} from './seat-analyzer.js';

const SCOPE_BASE_URL = 'https://www.scopecinemas.com';
const COLOMBO_TIMEZONE = 'Asia/Colombo';
export const READ_ONLY_NOTE =
  'Read-only service: this tool only checks public availability and never locks seats, creates bookings, or processes payments.';

export interface ListMoviesOptions {
  query?: string;
  status?: MovieSummary['status'] | 'all';
  location?: string;
  language?: string;
  genre?: string;
  forceRefresh?: boolean;
}

export interface MovieListItem extends MovieSummary {
  bookingUrl: string;
}

export interface ListMoviesResult {
  total: number;
  movies: MovieListItem[];
  readOnlyNote: string;
}

export interface GetMovieShowtimesOptions {
  slugOrQuery: string;
  date?: string;
  location?: string;
  experience?: string;
  includeClosed?: boolean;
  forceRefresh?: boolean;
}

export interface EnrichedShowtimeSession extends ShowtimeSession {
  bookingUrl: string;
  selectionInstructions: string;
}

export interface ShowtimeExperienceGroup {
  experienceName: string;
  sessions: EnrichedShowtimeSession[];
}

export interface ShowtimeCinemaGroup {
  cinemaId: string;
  theaterName: string;
  experiences: ShowtimeExperienceGroup[];
}

export interface ShowtimeDateGroup {
  date: string;
  cinemas: ShowtimeCinemaGroup[];
}

export interface GetMovieShowtimesResult {
  movie: {
    title: string;
    slug: string;
    bookingUrl: string;
    status?: MovieSummary['status'];
    ticketingOpen?: boolean;
  };
  filters: {
    date?: string;
    location?: string;
    experience?: string;
    includeClosed: boolean;
  };
  totalSessions: number;
  openSessions: number;
  sessions: EnrichedShowtimeSession[];
  groupedByDate: ShowtimeDateGroup[];
  bookingUrl: string;
  readOnlyNote: string;
}

export interface CheckShowtimeSeatsOptions {
  slug: string;
  sessionId: number;
  cinemaId: string;
  minAdjacentSeats?: number;
  includeSeatMap?: boolean;
  forceRefresh?: boolean;
}

export interface CheckShowtimeSeatsResult {
  slug: string;
  movieTitle?: string;
  session?: ShowtimeSession;
  analysis: SeatPlanAnalysis;
  bookingUrl: string;
  selectionInstructions: string;
  readOnlyNote: string;
}

export interface CheckMovieAvailabilityOptions {
  slugOrQuery: string;
  date?: string;
  location?: string;
  experience?: string;
  minSeats?: number;
  minAdjacentSeats?: number;
  onlyAvailable?: boolean;
  maxSessionsToCheck?: number;
  includeSeatMap?: boolean;
  forceRefresh?: boolean;
}

export interface CheckedSessionAvailability {
  sessionId: number;
  cinemaId: string;
  theaterName: string;
  experienceName: string;
  formatShort: string;
  date: string;
  showTime: string;
  realShowDtm: string;
  screenName?: string;
  meetsRequirements: boolean;
  availabilityStatus: AvailabilityStatus;
  isSoldOut: boolean;
  availableSeats: number;
  occupiedSeats: number;
  unavailableSeats: number;
  totalSeats: number;
  occupancyPercent: number;
  maxConsecutiveSeats: number;
  adjacentBlocks: SeatPlanAnalysis['adjacentBlocks'];
  areas: SeatPlanAnalysis['areas'];
  seatMap?: SeatPlanAnalysis['seatMap'];
  bookingUrl: string;
  selectionInstructions: string;
  error?: string;
}

export interface CheckMovieAvailabilityResult {
  movie: {
    title: string;
    slug: string;
    bookingUrl: string;
  };
  filters: {
    date?: string;
    location?: string;
    experience?: string;
    minSeats: number;
    minAdjacentSeats?: number;
    onlyAvailable: boolean;
  };
  summary: {
    totalMatchedSessions: number;
    sessionsChecked: number;
    sessionsMatchingRequirements: number;
    availableCount: number;
    limitedCount: number;
    soldOutCount: number;
    errorCount: number;
    allCheckedSoldOut: boolean;
    headline: string;
  };
  sessions: CheckedSessionAvailability[];
  bookingUrl: string;
  readOnlyNote: string;
}

export interface FindAvailableShowsOptions {
  date?: string;
  location?: string;
  experience?: string;
  minSeats?: number;
  minAdjacentSeats?: number;
  movieQuery?: string;
  maxMovies?: number;
  maxSessionsPerMovie?: number;
  forceRefresh?: boolean;
}

export interface AvailableShowMatch extends CheckedSessionAvailability {
  movieTitle: string;
  movieSlug: string;
}

export interface FindAvailableShowsResult {
  filters: {
    date?: string;
    location?: string;
    experience?: string;
    minSeats: number;
    minAdjacentSeats?: number;
    movieQuery?: string;
  };
  summary: {
    moviesEvaluated: number;
    sessionsChecked: number;
    matchingShowsCount: number;
    soldOutCount: number;
    headline: string;
  };
  shows: AvailableShowMatch[];
  readOnlyNote: string;
}

const LOCATION_ALIAS_GROUPS: string[][] = [
  ['ccc', 'colombo city centre', 'colombo city center', 'city centre'],
  ['hcm', 'hav', 'havelock', 'havelock city', 'havelock city mall'],
  ['colpetty', 'kollupitiya', 'liberty colpetty', 'liberty by scope cinemas - colpetty'],
  ['kiribathgoda', 'liberty kiribathgoda', 'liberty by scope cinemas - kiribathgoda'],
];

const EXPERIENCE_ALIAS_GROUPS: string[][] = [
  ['imax', 'imax 2d', 'imax 3d', 'imax with laser'],
  ['atmos', 'dolby atmos', 'dolby'],
  ['gold class', 'goldclass', 'gold', 'vip'],
  ['luxe'],
];

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildBookingUrl(slug: string): string {
  return `${SCOPE_BASE_URL}/movies/${encodeURIComponent(slug)}/showtimes`;
}

function extractShowTime(session: ShowtimeSession): string {
  if (session.showTime && session.showTime.trim() !== '') {
    return session.showTime.trim();
  }
  const dtm = session.realShowDtm?.trim() ?? '';
  const timeMatch = dtm.match(/[T ](\d{2}):(\d{2})/);
  if (timeMatch) {
    const hours24 = Number(timeMatch[1]);
    const mins = timeMatch[2];
    const period = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    return `${hours12}:${mins} ${period}`;
  }
  return dtm || 'Selected time';
}

function extractIsoDate(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  const isoMatch = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  return undefined;
}

function getColomboIsoDate(offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

function getColomboMonthDay(isoDate: string): { month: number; day: number } | undefined {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    return undefined;
  }
  return { month: Number(m[2]), day: Number(m[3]) };
}

function parseMonthDayQuery(query: string): { month: number; day: number } | undefined {
  const cleaned = query
    .toLowerCase()
    .replace(/,/g, ' ')
    .replace(/(\d+)(st|nd|rd|th)\b/g, '$1')
    .trim();

  const monthFirst = cleaned.match(/^([a-z]+)\s+(\d{1,2})$/);
  if (monthFirst) {
    const month = MONTH_MAP[monthFirst[1]];
    const day = Number(monthFirst[2]);
    if (month && day >= 1 && day <= 31) {
      return { month, day };
    }
  }

  const dayFirst = cleaned.match(/^(\d{1,2})\s+([a-z]+)$/);
  if (dayFirst) {
    const day = Number(dayFirst[1]);
    const month = MONTH_MAP[dayFirst[2]];
    if (month && day >= 1 && day <= 31) {
      return { month, day };
    }
  }

  return undefined;
}

function matchesLocation(candidateValues: Array<string | undefined>, query: string): boolean {
  const qNorm = normalizeText(query);
  if (!qNorm) {
    return true;
  }

  const candidatesNorm = candidateValues
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => normalizeText(v));

  if (candidatesNorm.some((c) => c === qNorm || c.includes(qNorm) || qNorm.includes(c))) {
    return true;
  }

  for (const group of LOCATION_ALIAS_GROUPS) {
    const queryInGroup = group.some((alias) => {
      const aNorm = normalizeText(alias);
      return aNorm === qNorm || aNorm.includes(qNorm) || qNorm.includes(aNorm);
    });
    if (!queryInGroup) {
      continue;
    }
    const candidateInGroup = candidatesNorm.some((c) =>
      group.some((alias) => {
        const aNorm = normalizeText(alias);
        return c === aNorm || c.includes(aNorm);
      }),
    );
    if (candidateInGroup) {
      return true;
    }
  }

  return false;
}

function matchesExperience(
  candidateValues: Array<string | undefined>,
  query: string,
): boolean {
  const qNorm = normalizeText(query);
  if (!qNorm) {
    return true;
  }

  const combined = candidateValues
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => normalizeText(v))
    .join(' ');

  if (!combined) {
    return false;
  }

  if (qNorm === '2d' || qNorm === '3d') {
    const regex = new RegExp(`\\b${qNorm}\\b`, 'i');
    return regex.test(combined);
  }

  if (combined.includes(qNorm)) {
    return true;
  }

  for (const group of EXPERIENCE_ALIAS_GROUPS) {
    const queryInGroup = group.some((alias) => {
      const aNorm = normalizeText(alias);
      return aNorm === qNorm || aNorm.includes(qNorm) || qNorm.includes(aNorm);
    });
    if (!queryInGroup) {
      continue;
    }
    if (group.some((alias) => combined.includes(normalizeText(alias)))) {
      return true;
    }
  }

  return false;
}

function matchesDate(session: ShowtimeSession, dateQuery: string): boolean {
  const qRaw = dateQuery.trim().toLowerCase();
  if (!qRaw) {
    return true;
  }

  const sessionIso =
    extractIsoDate(session.date) ??
    extractIsoDate(session.showDate) ??
    extractIsoDate(session.realShowDtm);

  if (qRaw === 'today') {
    const todayIso = getColomboIsoDate(0);
    return sessionIso === todayIso;
  }
  if (qRaw === 'tomorrow') {
    const tomorrowIso = getColomboIsoDate(1);
    return sessionIso === tomorrowIso;
  }

  const queryIso = extractIsoDate(qRaw);
  if (queryIso && sessionIso) {
    return sessionIso === queryIso;
  }

  const monthDay = parseMonthDayQuery(qRaw);
  if (monthDay && sessionIso) {
    const sessionMd = getColomboMonthDay(sessionIso);
    if (sessionMd) {
      return sessionMd.month === monthDay.month && sessionMd.day === monthDay.day;
    }
  }

  const candidateDateStrings = [session.date, session.showDate, session.realShowDtm]
    .filter((v): v is string => Boolean(v))
    .map((v) => normalizeText(v));
  const qNorm = normalizeText(qRaw);

  if (candidateDateStrings.some((c) => c.includes(qNorm))) {
    return true;
  }

  if (sessionIso) {
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: COLOMBO_TIMEZONE,
      weekday: 'long',
    })
      .format(new Date(`${sessionIso}T12:00:00+05:30`))
      .toLowerCase();
    if (weekday === qNorm || weekday.startsWith(qNorm)) {
      return true;
    }
  }

  return false;
}

function buildSelectionInstructions(params: {
  slug: string;
  theaterName?: string;
  cinemaId: string;
  experienceName?: string;
  formatShort?: string;
  date?: string;
  showTime?: string;
  realShowDtm?: string;
}): string {
  const bookingUrl = buildBookingUrl(params.slug);
  const cinemaLabel = params.theaterName
    ? `${params.theaterName} (${params.cinemaId})`
    : params.cinemaId;
  const experienceLabel = params.experienceName || params.formatShort || 'Standard';
  const dateLabel =
    params.date || extractIsoDate(params.realShowDtm) || 'the desired date';
  const timeLabel =
    params.showTime ||
    (params.realShowDtm
      ? extractShowTime({
          sessionId: 0,
          cinemaId: params.cinemaId,
          theaterName: cinemaLabel,
          experienceName: experienceLabel,
          formatShort: params.formatShort ?? '',
          date: dateLabel,
          realShowDtm: params.realShowDtm,
          status: true,
        })
      : 'the target showtime');
  const buttonText = params.formatShort
    ? `${timeLabel} (${params.formatShort})`
    : timeLabel;

  return `Open ${bookingUrl} -> Select Cinema: "${cinemaLabel}" -> Experience: "${experienceLabel}" -> Date: "${dateLabel}" -> Click showtime button: "${buttonText}". (${READ_ONLY_NOTE})`;
}

function scoreMovieMatch(movie: MovieSummary, query: string): number {
  const raw = query.trim().toLowerCase();
  const slugLower = movie.slug.toLowerCase();
  const titleLower = movie.title.toLowerCase();

  if (slugLower === raw || titleLower === raw) {
    return 100;
  }

  const qNorm = normalizeText(query);
  const slugNorm = normalizeText(movie.slug);
  const titleNorm = normalizeText(movie.title);

  if (!qNorm) {
    return 0;
  }
  if (titleNorm === qNorm || slugNorm === qNorm) {
    return 95;
  }
  if (titleNorm.startsWith(qNorm) || slugNorm.startsWith(qNorm)) {
    return 80;
  }
  if (titleNorm.includes(qNorm) || slugNorm.includes(qNorm)) {
    return 65;
  }

  const queryTokens = qNorm.split(/\s+/).filter(Boolean);
  if (queryTokens.length > 0) {
    const titleTokens = new Set(titleNorm.split(/\s+/).filter(Boolean));
    const matchedTokens = queryTokens.filter(
      (qt) => titleTokens.has(qt) || titleNorm.includes(qt),
    );
    if (matchedTokens.length === queryTokens.length) {
      return 55;
    }
    if (matchedTokens.length > 0) {
      return Math.round((matchedTokens.length / queryTokens.length) * 40);
    }
  }

  return 0;
}

export class AvailabilityService {
  private readonly moviesCache = new TtlCache<string, MovieSummary[]>(
    CACHE_TTLS.MOVIES_MS,
  );
  private readonly showtimesCache = new TtlCache<string, MovieShowtimesData>(
    CACHE_TTLS.SHOWTIMES_MS,
  );
  private readonly seatPlanCache = new TtlCache<string, SeatPlanData>(
    CACHE_TTLS.SEAT_PLAN_MS,
  );

  constructor(private readonly client: ScopeClient = new ScopeClient()) {}

  private async getCachedMovies(forceRefresh = false): Promise<MovieSummary[]> {
    return this.moviesCache.getOrFetch(
      'all-movies',
      () => this.client.fetchMovies(),
      { ttlMs: CACHE_TTLS.MOVIES_MS, forceRefresh },
    );
  }

  private async getCachedShowtimes(
    slug: string,
    forceRefresh = false,
  ): Promise<MovieShowtimesData> {
    return this.showtimesCache.getOrFetch(
      slug,
      () => this.client.fetchShowtimes(slug),
      { ttlMs: CACHE_TTLS.SHOWTIMES_MS, forceRefresh },
    );
  }

  private async getCachedSeatPlan(
    slug: string,
    sessionId: number,
    cinemaId: string,
    forceRefresh = false,
  ): Promise<SeatPlanData> {
    const key = `${slug}:${sessionId}:${cinemaId}`;
    return this.seatPlanCache.getOrFetch(
      key,
      () => this.client.fetchSeatPlan(slug, sessionId, cinemaId),
      { ttlMs: CACHE_TTLS.SEAT_PLAN_MS, forceRefresh },
    );
  }

  private async resolveMovie(
    slugOrQuery: string,
    forceRefresh = false,
  ): Promise<{ slug: string; movie?: MovieSummary; prefetchedShowtimes?: MovieShowtimesData }> {
    const trimmed = slugOrQuery.trim();
    if (!trimmed) {
      throw new Error('slugOrQuery must be a non-empty movie title or slug.');
    }

    const movies = await this.getCachedMovies(forceRefresh);
    let bestMovie: MovieSummary | undefined;
    let bestScore = 0;

    for (const movie of movies) {
      const score = scoreMovieMatch(movie, trimmed);
      if (score > bestScore) {
        bestScore = score;
        bestMovie = movie;
      }
    }

    if (bestMovie && bestScore >= 25) {
      return { slug: bestMovie.slug, movie: bestMovie };
    }

    // Fallback: if caller provided an exact slug-like string, only accept it if it actually has sessions.
    if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(trimmed)) {
      const candidateSlug = trimmed.toLowerCase();
      try {
        const showtimes = await this.getCachedShowtimes(candidateSlug, forceRefresh);
        if (showtimes.sessions.length > 0) {
          return { slug: candidateSlug, prefetchedShowtimes: showtimes };
        }
      } catch {
        // Fall through to helpful Now Showing error below
      }
    }

    const nowShowing = movies.filter((m) => m.status === 'now_showing');
    const listedMovies = (nowShowing.length > 0 ? nowShowing : movies).slice(0, 12);
    const availableList = listedMovies
      .map(
        (m) =>
          `${m.title} (slug: "${m.slug}", ${m.showtimesUrl || buildBookingUrl(m.slug)})`,
      )
      .join('; ');
    throw new Error(
      `"${trimmed}" is not currently screening at Scope Cinemas.${
        availableList
          ? ` Currently showing: ${availableList}`
          : ' No movies are currently listed.'
      }`,
    );
  }

  async listMovies(options: ListMoviesOptions = {}): Promise<ListMoviesResult> {
    const movies = await this.getCachedMovies(options.forceRefresh === true);

    const filtered = movies.filter((movie) => {
      if (options.status && options.status !== 'all' && movie.status !== options.status) {
        return false;
      }
      if (options.location && !matchesLocation(movie.locations, options.location)) {
        return false;
      }
      if (
        options.language &&
        !movie.languages.some(
          (l) => normalizeText(l) === normalizeText(options.language!),
        )
      ) {
        return false;
      }
      if (
        options.genre &&
        !movie.genres.some((g) =>
          normalizeText(g).includes(normalizeText(options.genre!)),
        )
      ) {
        return false;
      }
      if (options.query) {
        const q = options.query.trim();
        if (q !== '') {
          const titleScore = scoreMovieMatch(movie, q);
          const metaMatch = [
            ...movie.genres,
            ...movie.languages,
            ...movie.formats,
            ...movie.locations,
          ].some((m) => normalizeText(m).includes(normalizeText(q)));
          if (titleScore === 0 && !metaMatch) {
            return false;
          }
        }
      }
      return true;
    });

    return {
      total: filtered.length,
      movies: filtered.map((m) => ({
        ...m,
        bookingUrl: m.showtimesUrl || buildBookingUrl(m.slug),
      })),
      readOnlyNote: READ_ONLY_NOTE,
    };
  }

  async getMovieShowtimes(
    options: GetMovieShowtimesOptions,
  ): Promise<GetMovieShowtimesResult> {
    const forceRefresh = options.forceRefresh === true;
    const includeClosed = options.includeClosed === true;
    const { slug, movie, prefetchedShowtimes } = await this.resolveMovie(
      options.slugOrQuery,
      forceRefresh,
    );
    const data =
      prefetchedShowtimes ?? (await this.getCachedShowtimes(slug, forceRefresh));
    const bookingUrl = buildBookingUrl(slug);

    const filteredSessions = data.sessions.filter((session) => {
      if (!includeClosed && !session.status) {
        return false;
      }
      if (options.date && !matchesDate(session, options.date)) {
        return false;
      }
      if (
        options.location &&
        !matchesLocation([session.cinemaId, session.theaterName], options.location)
      ) {
        return false;
      }
      if (
        options.experience &&
        !matchesExperience(
          [session.experienceName, session.formatShort],
          options.experience,
        )
      ) {
        return false;
      }
      return true;
    });

    const enrichedSessions: EnrichedShowtimeSession[] = filteredSessions.map(
      (session) => ({
        ...session,
        showTime: extractShowTime(session),
        bookingUrl,
        selectionInstructions: buildSelectionInstructions({
          slug,
          theaterName: session.theaterName,
          cinemaId: session.cinemaId,
          experienceName: session.experienceName,
          formatShort: session.formatShort,
          date: session.showDate || session.date,
          showTime: extractShowTime(session),
          realShowDtm: session.realShowDtm,
        }),
      }),
    );

    const groupedByDate = groupShowtimesByDate(enrichedSessions);

    return {
      movie: {
        title: movie?.title || data.movieTitle || slug,
        slug,
        bookingUrl,
        ...(movie?.status ? { status: movie.status } : {}),
        ...(movie?.ticketingOpen !== undefined
          ? { ticketingOpen: movie.ticketingOpen }
          : {}),
      },
      filters: {
        ...(options.date ? { date: options.date } : {}),
        ...(options.location ? { location: options.location } : {}),
        ...(options.experience ? { experience: options.experience } : {}),
        includeClosed,
      },
      totalSessions: enrichedSessions.length,
      openSessions: enrichedSessions.filter((s) => s.status).length,
      sessions: enrichedSessions,
      groupedByDate,
      bookingUrl,
      readOnlyNote: READ_ONLY_NOTE,
    };
  }

  async checkShowtimeSeats(
    options: CheckShowtimeSeatsOptions,
  ): Promise<CheckShowtimeSeatsResult> {
    const forceRefresh = options.forceRefresh === true;
    const plan = await this.getCachedSeatPlan(
      options.slug,
      options.sessionId,
      options.cinemaId,
      forceRefresh,
    );

    const analysis = analyzeSeatPlan(plan, {
      minAdjacentSeats: options.minAdjacentSeats,
      includeSeatMap: options.includeSeatMap,
    });

    let matchedSession: ShowtimeSession | undefined;
    let movieTitle: string | undefined;
    try {
      const showtimes = await this.getCachedShowtimes(options.slug, false);
      movieTitle = showtimes.movieTitle;
      matchedSession = showtimes.sessions.find(
        (s) =>
          s.sessionId === options.sessionId &&
          s.cinemaId.toUpperCase() === options.cinemaId.toUpperCase(),
      );
    } catch {
      // Optional enrichment; seat plan itself already succeeded
    }

    const bookingUrl = buildBookingUrl(options.slug);
    const selectionInstructions = buildSelectionInstructions({
      slug: options.slug,
      theaterName: matchedSession?.theaterName ?? plan.theaterName,
      cinemaId: options.cinemaId,
      experienceName: matchedSession?.experienceName,
      formatShort: matchedSession?.formatShort,
      date: matchedSession?.showDate || matchedSession?.date || plan.showDate,
      showTime: matchedSession ? extractShowTime(matchedSession) : plan.showTime,
      realShowDtm: matchedSession?.realShowDtm || plan.realShowDtm,
    });

    return {
      slug: options.slug,
      ...(movieTitle ? { movieTitle } : {}),
      ...(matchedSession ? { session: matchedSession } : {}),
      analysis,
      bookingUrl,
      selectionInstructions,
      readOnlyNote: READ_ONLY_NOTE,
    };
  }

  async checkMovieAvailability(
    options: CheckMovieAvailabilityOptions,
  ): Promise<CheckMovieAvailabilityResult> {
    const forceRefresh = options.forceRefresh === true;
    const minSeats = Math.max(1, Math.floor(options.minSeats ?? 1));
    const minAdjacentSeats =
      options.minAdjacentSeats !== undefined
        ? Math.max(1, Math.floor(options.minAdjacentSeats))
        : undefined;
    const onlyAvailable = options.onlyAvailable === true;
    const maxSessionsToCheck = Math.min(
      30,
      Math.max(1, Math.floor(options.maxSessionsToCheck ?? 15)),
    );

    const showtimesResult = await this.getMovieShowtimes({
      slugOrQuery: options.slugOrQuery,
      date: options.date,
      location: options.location,
      experience: options.experience,
      includeClosed: false,
      forceRefresh,
    });

    const sessionsToCheck = showtimesResult.sessions.slice(0, maxSessionsToCheck);
    const analyzerMinAdjacent = minAdjacentSeats ?? (minSeats > 1 ? minSeats : 2);

    const checked = await mapWithConcurrency(
      sessionsToCheck,
      4,
      async (session): Promise<CheckedSessionAvailability> => {
        try {
          const plan = await this.getCachedSeatPlan(
            showtimesResult.movie.slug,
            session.sessionId,
            session.cinemaId,
            forceRefresh,
          );
          const analysis = analyzeSeatPlan(plan, {
            minAdjacentSeats: analyzerMinAdjacent,
            includeSeatMap: options.includeSeatMap,
          });
          const meetsRequirements =
            !analysis.isSoldOut &&
            analysis.availableSeats >= minSeats &&
            (minAdjacentSeats === undefined ||
              analysis.maxConsecutiveSeats >= minAdjacentSeats);

          return {
            sessionId: session.sessionId,
            cinemaId: session.cinemaId,
            theaterName: session.theaterName,
            experienceName: session.experienceName,
            formatShort: session.formatShort,
            date: session.showDate || session.date,
            showTime: extractShowTime(session),
            realShowDtm: session.realShowDtm,
            ...(session.screenName || analysis.screenName
              ? { screenName: session.screenName || analysis.screenName }
              : {}),
            meetsRequirements,
            availabilityStatus: analysis.availabilityStatus,
            isSoldOut: analysis.isSoldOut,
            availableSeats: analysis.availableSeats,
            occupiedSeats: analysis.occupiedSeats,
            unavailableSeats: analysis.unavailableSeats,
            totalSeats: analysis.totalSeats,
            occupancyPercent: analysis.occupancyPercent,
            maxConsecutiveSeats: analysis.maxConsecutiveSeats,
            adjacentBlocks: analysis.adjacentBlocks,
            areas: analysis.areas,
            ...(analysis.seatMap ? { seatMap: analysis.seatMap } : {}),
            bookingUrl: session.bookingUrl,
            selectionInstructions: session.selectionInstructions,
          };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return {
            sessionId: session.sessionId,
            cinemaId: session.cinemaId,
            theaterName: session.theaterName,
            experienceName: session.experienceName,
            formatShort: session.formatShort,
            date: session.showDate || session.date,
            showTime: extractShowTime(session),
            realShowDtm: session.realShowDtm,
            ...(session.screenName ? { screenName: session.screenName } : {}),
            meetsRequirements: false,
            availabilityStatus: 'SOLD_OUT',
            isSoldOut: true,
            availableSeats: 0,
            occupiedSeats: 0,
            unavailableSeats: 0,
            totalSeats: 0,
            occupancyPercent: 0,
            maxConsecutiveSeats: 0,
            adjacentBlocks: [],
            areas: [],
            bookingUrl: session.bookingUrl,
            selectionInstructions: session.selectionInstructions,
            error: message,
          };
        }
      },
    );

    const validChecked = checked.filter((c) => !c.error);
    const errorCount = checked.length - validChecked.length;
    const availableCount = validChecked.filter(
      (c) => c.availabilityStatus === 'AVAILABLE',
    ).length;
    const limitedCount = validChecked.filter(
      (c) => c.availabilityStatus === 'LIMITED',
    ).length;
    const soldOutCount = validChecked.filter((c) => c.isSoldOut).length;
    const sessionsMatchingRequirements = validChecked.filter(
      (c) => c.meetsRequirements,
    ).length;
    const allCheckedSoldOut =
      validChecked.length > 0 && soldOutCount === validChecked.length;

    let headline: string;
    if (showtimesResult.totalSessions === 0) {
      headline = `No open showtimes matched "${showtimesResult.movie.title}" with the given filters.`;
    } else if (validChecked.length === 0) {
      headline = `Failed to check seat plans for ${checked.length} showtime(s).`;
    } else if (allCheckedSoldOut) {
      headline = `ALL ${validChecked.length} checked showtime(s) for "${showtimesResult.movie.title}" are SOLD OUT.`;
    } else {
      headline = `Checked ${validChecked.length} showtime(s) for "${showtimesResult.movie.title}": ${availableCount} AVAILABLE, ${limitedCount} LIMITED, ${soldOutCount} SOLD OUT (${sessionsMatchingRequirements} meet your seat requirement).`;
    }

    const visibleSessions = onlyAvailable
      ? checked.filter((c) => !c.error && c.meetsRequirements)
      : checked;

    return {
      movie: {
        title: showtimesResult.movie.title,
        slug: showtimesResult.movie.slug,
        bookingUrl: showtimesResult.bookingUrl,
      },
      filters: {
        ...(options.date ? { date: options.date } : {}),
        ...(options.location ? { location: options.location } : {}),
        ...(options.experience ? { experience: options.experience } : {}),
        minSeats,
        ...(minAdjacentSeats !== undefined ? { minAdjacentSeats } : {}),
        onlyAvailable,
      },
      summary: {
        totalMatchedSessions: showtimesResult.totalSessions,
        sessionsChecked: checked.length,
        sessionsMatchingRequirements,
        availableCount,
        limitedCount,
        soldOutCount,
        errorCount,
        allCheckedSoldOut,
        headline,
      },
      sessions: visibleSessions,
      bookingUrl: showtimesResult.bookingUrl,
      readOnlyNote: READ_ONLY_NOTE,
    };
  }

  async findAvailableShows(
    options: FindAvailableShowsOptions = {},
  ): Promise<FindAvailableShowsResult> {
    const forceRefresh = options.forceRefresh === true;
    const minSeats = Math.max(1, Math.floor(options.minSeats ?? 1));
    const minAdjacentSeats =
      options.minAdjacentSeats !== undefined
        ? Math.max(1, Math.floor(options.minAdjacentSeats))
        : undefined;
    const maxMovies = Math.min(15, Math.max(1, Math.floor(options.maxMovies ?? 8)));
    const maxSessionsPerMovie = Math.min(
      10,
      Math.max(1, Math.floor(options.maxSessionsPerMovie ?? 4)),
    );

    const movieList = await this.listMovies({
      query: options.movieQuery,
      location: options.location,
      forceRefresh,
    });

    const openMovies = movieList.movies.filter((m) => m.ticketingOpen);
    const experienceFiltered = options.experience
      ? openMovies
          .filter(
            (m) =>
              m.formats.length === 0 ||
              matchesExperience(m.formats, options.experience!),
          )
          .sort((a, b) => {
            const aExplicit =
              a.formats.length > 0 &&
              matchesExperience(a.formats, options.experience!)
                ? 1
                : 0;
            const bExplicit =
              b.formats.length > 0 &&
              matchesExperience(b.formats, options.experience!)
                ? 1
                : 0;
            return bExplicit - aExplicit;
          })
      : openMovies;

    const candidateMovies = experienceFiltered.slice(0, maxMovies);

    const perMovieResults = await mapWithConcurrency(
      candidateMovies,
      3,
      async (movie): Promise<AvailableShowMatch[]> => {
        try {
          const avail = await this.checkMovieAvailability({
            slugOrQuery: movie.slug,
            date: options.date,
            location: options.location,
            experience: options.experience,
            minSeats,
            minAdjacentSeats,
            onlyAvailable: false,
            maxSessionsToCheck: maxSessionsPerMovie,
            includeSeatMap: false,
            forceRefresh,
          });
          return avail.sessions
            .filter((s) => !s.error)
            .map((s) => ({
              ...s,
              movieTitle: movie.title,
              movieSlug: movie.slug,
            }));
        } catch {
          return [];
        }
      },
    );

    const allCheckedShows = perMovieResults.flat();
    const matchingShows = allCheckedShows
      .filter((s) => s.meetsRequirements)
      .sort((a, b) => {
        if (a.availabilityStatus !== b.availabilityStatus) {
          return a.availabilityStatus === 'AVAILABLE' ? -1 : 1;
        }
        return b.availableSeats - a.availableSeats;
      });

    const soldOutCount = allCheckedShows.filter((s) => s.isSoldOut).length;
    const headline =
      matchingShows.length > 0
        ? `Found ${matchingShows.length} show(s) with availability across ${candidateMovies.length} movie(s) (${soldOutCount} checked show(s) sold out).`
        : `No available shows matched your criteria across ${candidateMovies.length} movie(s) (${allCheckedShows.length} sessions checked, ${soldOutCount} sold out).`;

    return {
      filters: {
        ...(options.date ? { date: options.date } : {}),
        ...(options.location ? { location: options.location } : {}),
        ...(options.experience ? { experience: options.experience } : {}),
        minSeats,
        ...(minAdjacentSeats !== undefined ? { minAdjacentSeats } : {}),
        ...(options.movieQuery ? { movieQuery: options.movieQuery } : {}),
      },
      summary: {
        moviesEvaluated: candidateMovies.length,
        sessionsChecked: allCheckedShows.length,
        matchingShowsCount: matchingShows.length,
        soldOutCount,
        headline,
      },
      shows: matchingShows,
      readOnlyNote: READ_ONLY_NOTE,
    };
  }
}

function groupShowtimesByDate(
  sessions: EnrichedShowtimeSession[],
): ShowtimeDateGroup[] {
  const dateMap = new Map<
    string,
    Map<
      string,
      {
        cinemaId: string;
        theaterName: string;
        experiences: Map<string, EnrichedShowtimeSession[]>;
      }
    >
  >();

  for (const session of sessions) {
    const dateKey = session.showDate || session.date || 'Unknown Date';
    let cinemaMap = dateMap.get(dateKey);
    if (!cinemaMap) {
      cinemaMap = new Map();
      dateMap.set(dateKey, cinemaMap);
    }

    const cinemaKey = `${session.cinemaId}::${session.theaterName}`;
    let cinemaEntry = cinemaMap.get(cinemaKey);
    if (!cinemaEntry) {
      cinemaEntry = {
        cinemaId: session.cinemaId,
        theaterName: session.theaterName,
        experiences: new Map(),
      };
      cinemaMap.set(cinemaKey, cinemaEntry);
    }

    const expKey = session.experienceName || session.formatShort || 'Standard';
    let expSessions = cinemaEntry.experiences.get(expKey);
    if (!expSessions) {
      expSessions = [];
      cinemaEntry.experiences.set(expKey, expSessions);
    }
    expSessions.push(session);
  }

  return Array.from(dateMap.entries()).map(([date, cinemaMap]) => ({
    date,
    cinemas: Array.from(cinemaMap.values()).map((c) => ({
      cinemaId: c.cinemaId,
      theaterName: c.theaterName,
      experiences: Array.from(c.experiences.entries()).map(
        ([experienceName, expSessions]) => ({
          experienceName,
          sessions: expSessions,
        }),
      ),
    })),
  }));
}
