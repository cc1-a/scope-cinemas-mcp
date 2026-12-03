import type { McpServer, ToolCallback } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type {
  AvailabilityService,
  CheckedSessionAvailability,
  EnrichedShowtimeSession,
} from '../services/availability-service.js';
import type {
  AdjacentSeatBlock,
  AreaAvailabilitySummary,
} from '../services/seat-analyzer.js';

const READ_ONLY_ANNOTATIONS: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

function formatAreaSummary(area: AreaAvailabilitySummary) {
  return {
    area_code: area.areaCode,
    area_name: area.areaName,
    available_seats: area.availableSeats,
    occupied_seats: area.occupiedSeats,
    unavailable_seats: area.unavailableSeats,
    total_seats: area.totalSeats,
    adult_price_lkr: area.adultPriceLkr,
    child_price_lkr: area.childPriceLkr,
    prices: area.prices.map((p) => ({
      ...(p.ticketTypeCode ? { ticket_type_code: p.ticketTypeCode } : {}),
      description: p.description,
      price_lkr: p.priceLkr,
    })),
    free_seats_by_row: area.freeSeatsByRow,
  };
}

function formatAdjacentBlock(block: AdjacentSeatBlock) {
  return {
    area_code: block.areaCode,
    area_name: block.areaName,
    row: block.row,
    count: block.count,
    start_seat: block.startSeat,
    end_seat: block.endSeat,
    label: block.label,
    seats: block.seats,
  };
}

function formatShowtimeSession(session: EnrichedShowtimeSession) {
  return {
    session_id: session.sessionId,
    cinema_id: session.cinemaId,
    theater_name: session.theaterName,
    experience_name: session.experienceName,
    format_short: session.formatShort,
    date: session.showDate || session.date,
    show_time: session.showTime,
    real_show_dtm: session.realShowDtm,
    ...(session.screenName ? { screen_name: session.screenName } : {}),
    status: session.status,
    booking_url: session.bookingUrl,
    selectionInstructions: session.selectionInstructions,
  };
}

function formatCheckedSession(session: CheckedSessionAvailability) {
  return {
    session_id: session.sessionId,
    cinema_id: session.cinemaId,
    theater_name: session.theaterName,
    experience_name: session.experienceName,
    format_short: session.formatShort,
    date: session.date,
    show_time: session.showTime,
    real_show_dtm: session.realShowDtm,
    ...(session.screenName ? { screen_name: session.screenName } : {}),
    meets_requirements: session.meetsRequirements,
    availability_status: session.availabilityStatus,
    is_sold_out: session.isSoldOut,
    available_seats: session.availableSeats,
    occupied_seats: session.occupiedSeats,
    unavailable_seats: session.unavailableSeats,
    total_seats: session.totalSeats,
    occupancy_percent: session.occupancyPercent,
    max_consecutive_seats: session.maxConsecutiveSeats,
    adjacent_blocks: session.adjacentBlocks.map(formatAdjacentBlock),
    areas: session.areas.map(formatAreaSummary),
    ...(session.seatMap ? { seat_map: session.seatMap } : {}),
    booking_url: session.bookingUrl,
    selectionInstructions: session.selectionInstructions,
    ...(session.error ? { error: session.error } : {}),
  };
}

function jsonToolResult(payload: unknown): CallToolResult {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorToolResult(err: unknown): CallToolResult {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify({ error: message }, null, 2),
      },
    ],
  };
}

const listMoviesShape = {
  query: z
    .string()
    .optional()
    .describe('Optional search query matching movie title, slug, genre, language, format, or location.'),
  status: z
    .enum(['now_showing', 'coming_soon', 'exclusive', 'all'])
    .optional()
    .describe('Filter by release status: now_showing, coming_soon, exclusive, or all.'),
  location: z
    .string()
    .optional()
    .describe('Filter by cinema/location (e.g. CCC, Colombo City Centre, Havelock, Colpetty, Kiribathgoda).'),
  language: z
    .string()
    .optional()
    .describe('Filter by language (e.g. English, Sinhala, Tamil).'),
  genre: z
    .string()
    .optional()
    .describe('Filter by genre (e.g. Action, Animation, Horror).'),
  force_refresh: z
    .boolean()
    .optional()
    .describe('Bypass in-memory cache and fetch fresh movie listings from Scope Cinemas.'),
};

const getMovieShowtimesShape = {
  slug_or_query: z
    .string()
    .min(1)
    .describe('Movie slug (e.g. "zootopia-2") or partial movie title.'),
  date: z
    .string()
    .optional()
    .describe('Date filter: "today", "tomorrow", "YYYY-MM-DD", or display date like "Dec 04".'),
  location: z
    .string()
    .optional()
    .describe('Cinema/location filter (e.g. CCC, Colombo City Centre, Havelock, Colpetty, Kiribathgoda).'),
  experience: z
    .string()
    .optional()
    .describe('Experience/format filter (e.g. IMAX, Dolby Atmos, Gold Class, 2D, 3D).'),
  include_closed: z
    .boolean()
    .optional()
    .describe('Include past/closed sessions (status: false). Defaults to false.'),
  force_refresh: z
    .boolean()
    .optional()
    .describe('Bypass in-memory cache and fetch fresh showtime metadata.'),
};

const checkShowtimeSeatsShape = {
  slug: z
    .string()
    .min(1)
    .describe('Exact movie slug (from list_movies or get_movie_showtimes).'),
  session_id: z
    .number()
    .int()
    .positive()
    .describe('Numeric Scope Cinemas session_id (Session_lngSessionId).'),
  cinema_id: z
    .string()
    .min(1)
    .describe('Cinema code (Cinema_strID, e.g. CCC, HCM).'),
  min_adjacent_seats: z
    .number()
    .int()
    .min(1)
    .max(20)
    .optional()
    .describe('Minimum consecutive seats together to highlight (defaults to 2).'),
  include_seat_map: z
    .boolean()
    .optional()
    .describe('Include full row-by-row seat map grid in the response (defaults to false).'),
  force_refresh: z
    .boolean()
    .optional()
    .describe('Bypass in-memory cache and fetch live seat plan.'),
};

const checkMovieAvailabilityShape = {
  slug_or_query: z
    .string()
    .min(1)
    .describe('Movie slug or partial movie title to check availability for.'),
  date: z
    .string()
    .optional()
    .describe('Date filter: "today", "tomorrow", "YYYY-MM-DD", or display date like "Dec 04".'),
  location: z
    .string()
    .optional()
    .describe('Cinema/location filter (e.g. CCC, Havelock, Colpetty, Kiribathgoda).'),
  experience: z
    .string()
    .optional()
    .describe('Experience/format filter (e.g. IMAX, Dolby Atmos, Gold Class, 2D, 3D).'),
  min_seats: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe('Minimum total available seats required (defaults to 1).'),
  min_adjacent_seats: z
    .number()
    .int()
    .min(1)
    .max(20)
    .optional()
    .describe('Minimum contiguous seats together required.'),
  only_available: z
    .boolean()
    .optional()
    .describe('Return only sessions meeting the seat requirements (defaults to false, showing SOLD OUT vs LIMITED vs AVAILABLE).'),
  max_sessions_to_check: z
    .number()
    .int()
    .min(1)
    .max(30)
    .optional()
    .describe('Maximum number of matched open sessions to inspect live (defaults to 15, max 30).'),
  include_seat_map: z
    .boolean()
    .optional()
    .describe('Include full row-by-row seat map grid for each checked session (defaults to false).'),
  force_refresh: z
    .boolean()
    .optional()
    .describe('Bypass in-memory cache and fetch live showtimes and seat plans.'),
};

const findAvailableShowsShape = {
  date: z
    .string()
    .optional()
    .describe('Date filter: "today", "tomorrow", "YYYY-MM-DD", or display date like "Dec 04".'),
  location: z
    .string()
    .optional()
    .describe('Cinema/location filter (e.g. CCC, Havelock, Colpetty, Kiribathgoda).'),
  experience: z
    .string()
    .optional()
    .describe('Experience/format filter (e.g. IMAX, Dolby Atmos, Gold Class, 2D, 3D).'),
  min_seats: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe('Minimum total available seats required (defaults to 1).'),
  min_adjacent_seats: z
    .number()
    .int()
    .min(1)
    .max(20)
    .optional()
    .describe('Minimum contiguous seats together required.'),
  movie_query: z
    .string()
    .optional()
    .describe('Optional movie title/genre/keyword filter.'),
  max_movies: z
    .number()
    .int()
    .min(1)
    .max(15)
    .optional()
    .describe('Maximum number of movies to evaluate (defaults to 6, max 15).'),
  max_sessions_per_movie: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .describe('Maximum sessions per movie to inspect (defaults to 4, max 10).'),
  force_refresh: z
    .boolean()
    .optional()
    .describe('Bypass in-memory cache and fetch live movie/seat data.'),
};

export interface ToolDefinition<TShape extends z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  inputSchema: TShape;
  execute: (
    service: AvailabilityService,
    args: z.infer<z.ZodObject<TShape>>,
  ) => Promise<unknown>;
}

const listMoviesTool: ToolDefinition<typeof listMoviesShape> = {
  name: 'list_movies',
  title: 'List Scope Cinemas Movies',
  description:
    'Search and list Now Showing, Exclusive, and Coming Soon movies at Scope Cinemas Sri Lanka with slugs, formats, languages, locations, ticketing_open status, and direct showtimes_url.',
  inputSchema: listMoviesShape,
  async execute(service, args) {
    const result = await service.listMovies({
      query: args.query,
      status: args.status,
      location: args.location,
      language: args.language,
      genre: args.genre,
      forceRefresh: args.force_refresh,
    });

    return {
      total: result.total,
      movies: result.movies.map((m) => ({
        title: m.title,
        slug: m.slug,
        status: m.status,
        ticketing_open: m.ticketingOpen,
        formats: m.formats,
        languages: m.languages,
        locations: m.locations,
        genres: m.genres,
        ...(m.runtime ? { runtime: m.runtime } : {}),
        ...(m.releaseDate ? { release_date: m.releaseDate } : {}),
        movie_url: m.movieUrl,
        showtimes_url: m.showtimesUrl,
        booking_url: m.bookingUrl,
      })),
      readOnlyNote: result.readOnlyNote,
    };
  },
};

const getMovieShowtimesTool: ToolDefinition<typeof getMovieShowtimesShape> = {
  name: 'get_movie_showtimes',
  title: 'Get Movie Showtimes',
  description:
    'Fast metadata lookup of Scope Cinemas showtimes for a movie grouped by date, cinema, and experience, including session_id, cinema_id, booking_url, and selectionInstructions.',
  inputSchema: getMovieShowtimesShape,
  async execute(service, args) {
    const result = await service.getMovieShowtimes({
      slugOrQuery: args.slug_or_query,
      date: args.date,
      location: args.location,
      experience: args.experience,
      includeClosed: args.include_closed,
      forceRefresh: args.force_refresh,
    });

    return {
      movie: {
        title: result.movie.title,
        slug: result.movie.slug,
        booking_url: result.movie.bookingUrl,
        ...(result.movie.status ? { status: result.movie.status } : {}),
        ...(result.movie.ticketingOpen !== undefined
          ? { ticketing_open: result.movie.ticketingOpen }
          : {}),
      },
      filters: {
        ...(result.filters.date ? { date: result.filters.date } : {}),
        ...(result.filters.location ? { location: result.filters.location } : {}),
        ...(result.filters.experience ? { experience: result.filters.experience } : {}),
        include_closed: result.filters.includeClosed,
      },
      total_sessions: result.totalSessions,
      open_sessions: result.openSessions,
      grouped_by_date: result.groupedByDate.map((d) => ({
        date: d.date,
        cinemas: d.cinemas.map((c) => ({
          cinema_id: c.cinemaId,
          theater_name: c.theaterName,
          experiences: c.experiences.map((e) => ({
            experience_name: e.experienceName,
            sessions: e.sessions.map(formatShowtimeSession),
          })),
        })),
      })),
      booking_url: result.bookingUrl,
      readOnlyNote: result.readOnlyNote,
    };
  },
};

const checkShowtimeSeatsTool: ToolDefinition<typeof checkShowtimeSeatsShape> = {
  name: 'check_showtime_seats',
  title: 'Check Showtime Seats',
  description:
    'Inspect live seat availability for one specific Scope Cinemas showtime (available/occupied/unavailable/total counts, sold-out status, area pricing in LKR, consecutive seats, booking_url, and selectionInstructions).',
  inputSchema: checkShowtimeSeatsShape,
  async execute(service, args) {
    const result = await service.checkShowtimeSeats({
      slug: args.slug,
      sessionId: args.session_id,
      cinemaId: args.cinema_id,
      minAdjacentSeats: args.min_adjacent_seats,
      includeSeatMap: args.include_seat_map,
      forceRefresh: args.force_refresh,
    });

    const a = result.analysis;
    return {
      slug: result.slug,
      ...(result.movieTitle ? { movie_title: result.movieTitle } : {}),
      session_id: a.sessionId,
      cinema_id: a.cinemaId,
      ...(result.session
        ? {
            theater_name: result.session.theaterName,
            experience_name: result.session.experienceName,
            format_short: result.session.formatShort,
            date: result.session.showDate || result.session.date,
            show_time: result.session.showTime,
          }
        : {}),
      ...(a.screenName ? { screen_name: a.screenName } : {}),
      ...(a.realShowDtm ? { real_show_dtm: a.realShowDtm } : {}),
      availability_status: a.availabilityStatus,
      is_sold_out: a.isSoldOut,
      available_seats: a.availableSeats,
      occupied_seats: a.occupiedSeats,
      unavailable_seats: a.unavailableSeats,
      total_seats: a.totalSeats,
      occupancy_percent: a.occupancyPercent,
      consecutive_seats: {
        min_requested: a.minAdjacentSeatsRequested,
        max_consecutive_seats: a.maxConsecutiveSeats,
        has_adjacent_seats: a.hasAdjacentSeats,
        adjacent_blocks: a.adjacentBlocks.map(formatAdjacentBlock),
      },
      areas: a.areas.map(formatAreaSummary),
      ...(a.seatMap ? { seat_map: a.seatMap } : {}),
      ...(a.notice ? { notice: a.notice } : {}),
      booking_url: result.bookingUrl,
      selectionInstructions: result.selectionInstructions,
      readOnlyNote: result.readOnlyNote,
    };
  },
};

const checkMovieAvailabilityTool: ToolDefinition<typeof checkMovieAvailabilityShape> = {
  name: 'check_movie_availability',
  title: 'Check Movie Availability',
  description:
    'Check live seat availability across active Scope Cinemas showtimes for a movie, summarizing SOLD OUT vs LIMITED vs AVAILABLE shows, seat counts, pricing (LKR), consecutive seats, booking_url, and exact selectionInstructions.',
  inputSchema: checkMovieAvailabilityShape,
  async execute(service, args) {
    const result = await service.checkMovieAvailability({
      slugOrQuery: args.slug_or_query,
      date: args.date,
      location: args.location,
      experience: args.experience,
      minSeats: args.min_seats,
      minAdjacentSeats: args.min_adjacent_seats,
      onlyAvailable: args.only_available,
      maxSessionsToCheck: args.max_sessions_to_check,
      includeSeatMap: args.include_seat_map,
      forceRefresh: args.force_refresh,
    });

    return {
      movie: {
        title: result.movie.title,
        slug: result.movie.slug,
        booking_url: result.movie.bookingUrl,
      },
      filters: {
        ...(result.filters.date ? { date: result.filters.date } : {}),
        ...(result.filters.location ? { location: result.filters.location } : {}),
        ...(result.filters.experience ? { experience: result.filters.experience } : {}),
        min_seats: result.filters.minSeats,
        ...(result.filters.minAdjacentSeats !== undefined
          ? { min_adjacent_seats: result.filters.minAdjacentSeats }
          : {}),
        only_available: result.filters.onlyAvailable,
      },
      summary: {
        headline: result.summary.headline,
        total_matched_sessions: result.summary.totalMatchedSessions,
        sessions_checked: result.summary.sessionsChecked,
        sessions_matching_requirements: result.summary.sessionsMatchingRequirements,
        available_count: result.summary.availableCount,
        limited_count: result.summary.limitedCount,
        sold_out_count: result.summary.soldOutCount,
        error_count: result.summary.errorCount,
        all_checked_sold_out: result.summary.allCheckedSoldOut,
      },
      sessions: result.sessions.map(formatCheckedSession),
      booking_url: result.bookingUrl,
      readOnlyNote: result.readOnlyNote,
    };
  },
};

const findAvailableShowsTool: ToolDefinition<typeof findAvailableShowsShape> = {
  name: 'find_available_shows',
  title: 'Find Available Shows',
  description:
    'Search across multiple Scope Cinemas movies to find shows with open seats matching date, location, experience (e.g. IMAX, Dolby Atmos), and seat count criteria.',
  inputSchema: findAvailableShowsShape,
  async execute(service, args) {
    const result = await service.findAvailableShows({
      date: args.date,
      location: args.location,
      experience: args.experience,
      minSeats: args.min_seats,
      minAdjacentSeats: args.min_adjacent_seats,
      movieQuery: args.movie_query,
      maxMovies: args.max_movies,
      maxSessionsPerMovie: args.max_sessions_per_movie,
      forceRefresh: args.force_refresh,
    });

    return {
      filters: {
        ...(result.filters.date ? { date: result.filters.date } : {}),
        ...(result.filters.location ? { location: result.filters.location } : {}),
        ...(result.filters.experience ? { experience: result.filters.experience } : {}),
        min_seats: result.filters.minSeats,
        ...(result.filters.minAdjacentSeats !== undefined
          ? { min_adjacent_seats: result.filters.minAdjacentSeats }
          : {}),
        ...(result.filters.movieQuery ? { movie_query: result.filters.movieQuery } : {}),
      },
      summary: {
        headline: result.summary.headline,
        movies_evaluated: result.summary.moviesEvaluated,
        sessions_checked: result.summary.sessionsChecked,
        matching_shows_count: result.summary.matchingShowsCount,
        sold_out_count: result.summary.soldOutCount,
      },
      shows: result.shows.map((s) => ({
        movie_title: s.movieTitle,
        movie_slug: s.movieSlug,
        ...formatCheckedSession(s),
      })),
      readOnlyNote: result.readOnlyNote,
    };
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const SCOPE_TOOLS: ReadonlyArray<ToolDefinition<any>> = [
  listMoviesTool,
  getMovieShowtimesTool,
  checkShowtimeSeatsTool,
  checkMovieAvailabilityTool,
  findAvailableShowsTool,
];

function registerSingleTool<TShape extends z.ZodRawShape>(
  server: McpServer,
  service: AvailabilityService,
  tool: ToolDefinition<TShape>,
): void {
  const callback = (async (args: z.infer<z.ZodObject<TShape>>) => {
    try {
      const payload = await tool.execute(service, args);
      return jsonToolResult(payload);
    } catch (err) {
      return errorToolResult(err);
    }
  }) as unknown as ToolCallback<TShape>;

  server.registerTool(
    tool.name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    callback,
  );
}

export function registerScopeTools(
  server: McpServer,
  service: AvailabilityService,
): void {
  for (const tool of SCOPE_TOOLS) {
    registerSingleTool(server, service, tool);
  }
}

export async function executeToolCli(
  service: AvailabilityService,
  toolName: string,
  rawArgs: unknown,
): Promise<CallToolResult> {
  const tool = SCOPE_TOOLS.find((t) => t.name === toolName);
  if (!tool) {
    const validNames = SCOPE_TOOLS.map((t) => t.name).join(', ');
    throw new Error(`Unknown tool "${toolName}". Available tools: ${validNames}`);
  }

  const parsedArgs = z.object(tool.inputSchema).parse(rawArgs ?? {});
  try {
    const payload = await tool.execute(service, parsedArgs);
    return jsonToolResult(payload);
  } catch (err) {
    return errorToolResult(err);
  }
}
