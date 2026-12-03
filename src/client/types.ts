export type MovieStatus = 'now_showing' | 'coming_soon' | 'exclusive';

export interface MovieSummary {
  id?: string;
  title: string;
  slug: string;
  genres: string[];
  languages: string[];
  locations: string[];
  formats: string[];
  runtime?: string;
  releaseDate?: string;
  status: MovieStatus;
  ticketingOpen: boolean;
  posterUrl?: string;
  movieUrl: string;
  showtimesUrl: string;
}

export interface CinemaInfo {
  id?: string;
  name: string;
  vistaCode: string;
  city?: string;
  order?: number;
}

export interface ShowtimeSession {
  sessionId: number;
  cinemaId: string;
  theaterId?: string;
  theaterName: string;
  experienceId?: string;
  experienceName: string;
  formatShort: string;
  date: string;
  showDate?: string;
  showTime?: string;
  realShowDtm: string;
  status: boolean;
  screenNum?: number;
  screenName?: string;
  filmCode?: string;
  seatsAvailHint?: number;
}

export interface MovieShowtimesData {
  slug: string;
  movieId?: string;
  movieTitle?: string;
  genres?: string[];
  formats?: string[];
  runtime?: string;
  showtimesUrl: string;
  cinemas: CinemaInfo[];
  sessions: ShowtimeSession[];
  dates: string[];
}

export type SeatStatus = 'available' | 'occupied' | 'unavailable';

export interface SeatItem {
  seatId: string;
  alias: string;
  rowId: number;
  rowLabel?: string;
  col: number;
  gridId?: number;
  areaCode: string;
  areaNum?: string;
  rawStatus: number;
  status: SeatStatus;
}

export interface SeatArea {
  areaCode: string;
  areaNum: string;
  areaName: string;
  rows: number;
  cols: number;
  seats: SeatItem[];
}

export interface TicketPrice {
  cinemaId: string;
  areaCatCode: string;
  ticketTypeCode: string;
  description: string;
  priceLkr: number;
  isChild: boolean;
  status: number | boolean;
}

export interface SeatPlanNotice {
  status: boolean;
  title?: string;
  body?: string;
}

export interface SeatPlanData {
  sessionId: number;
  cinemaId: string;
  seatsAvailReported: number;
  seatsTotalReported: number;
  screenName?: string;
  realShowDtm?: string;
  showDate?: string;
  showTime?: string;
  theaterName?: string;
  rowNumbers: string[];
  areas: SeatArea[];
  prices: TicketPrice[];
  notice?: SeatPlanNotice;
}
