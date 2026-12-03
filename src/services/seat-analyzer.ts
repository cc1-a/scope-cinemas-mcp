import type {
  SeatArea,
  SeatItem,
  SeatPlanData,
  SeatPlanNotice,
  TicketPrice,
} from '../client/types.js';

export type AvailabilityStatus = 'SOLD_OUT' | 'LIMITED' | 'AVAILABLE';

export interface AnalyzeSeatPlanOptions {
  minAdjacentSeats?: number;
  includeSeatMap?: boolean;
}

export interface AdjacentSeatBlock {
  areaCode: string;
  areaName: string;
  row: string;
  count: number;
  startSeat: string;
  endSeat: string;
  label: string;
  seats: string[];
}

export interface AreaPriceSummary {
  ticketTypeCode?: string;
  description: string;
  priceLkr: number;
}

export interface AreaAvailabilitySummary {
  areaCode: string;
  areaName: string;
  availableSeats: number;
  occupiedSeats: number;
  unavailableSeats: number;
  totalSeats: number;
  adultPriceLkr: number | null;
  childPriceLkr: number | null;
  prices: AreaPriceSummary[];
  freeSeatsByRow: Record<string, string[]>;
}

export interface SeatMapRow {
  row: string;
  seats: Array<{
    alias: string;
    col: number;
    status: SeatItem['status'];
  }>;
}

export interface AreaSeatMap {
  areaCode: string;
  areaName: string;
  rows: SeatMapRow[];
}

export interface SeatPlanAnalysis {
  sessionId: number;
  cinemaId: string;
  screenName?: string;
  realShowDtm?: string;
  notice?: SeatPlanNotice;
  totalSeats: number;
  availableSeats: number;
  occupiedSeats: number;
  unavailableSeats: number;
  seatsAvailReported: number;
  seatsTotalReported: number;
  occupancyPercent: number;
  isSoldOut: boolean;
  availabilityStatus: AvailabilityStatus;
  minAdjacentSeatsRequested: number;
  maxConsecutiveSeats: number;
  hasAdjacentSeats: boolean;
  adjacentBlocks: AdjacentSeatBlock[];
  areas: AreaAvailabilitySummary[];
  seatMap?: AreaSeatMap[];
}

function extractRowLabel(seat: SeatItem): string {
  if (seat.rowLabel && seat.rowLabel.trim() !== '') {
    return seat.rowLabel.trim().toUpperCase();
  }
  const aliasMatch = seat.alias?.trim().match(/^([A-Za-z]+)/);
  if (aliasMatch?.[1]) {
    return aliasMatch[1].toUpperCase();
  }
  if (seat.rowId !== undefined && seat.rowId !== null && String(seat.rowId).trim() !== '') {
    return String(seat.rowId).trim();
  }
  return 'ROW';
}

function getRowGroupingKey(seat: SeatItem): string {
  if (seat.rowId !== undefined && seat.rowId !== null && String(seat.rowId).trim() !== '') {
    return `id:${String(seat.rowId).trim()}`;
  }
  return `label:${extractRowLabel(seat)}`;
}

function groupSeatsByRow(seats: SeatItem[]): Array<{ row: string; seats: SeatItem[] }> {
  const rowMap = new Map<string, { row: string; seats: SeatItem[] }>();

  for (const seat of seats) {
    const key = getRowGroupingKey(seat);
    const label = extractRowLabel(seat);
    let group = rowMap.get(key);
    if (!group) {
      group = { row: label, seats: [] };
      rowMap.set(key, group);
    }
    group.seats.push(seat);
  }

  const groups = Array.from(rowMap.values());
  for (const group of groups) {
    group.seats.sort((a, b) => {
      if (a.col !== b.col) {
        return a.col - b.col;
      }
      return (a.alias ?? '').localeCompare(b.alias ?? '', undefined, { numeric: true });
    });
  }

  return groups;
}

function findContiguousAvailableBlocks(
  area: SeatArea,
  rowGroups: Array<{ row: string; seats: SeatItem[] }>,
): AdjacentSeatBlock[] {
  const blocks: AdjacentSeatBlock[] = [];

  for (const group of rowGroups) {
    let currentRun: SeatItem[] = [];

    const flushRun = () => {
      if (currentRun.length === 0) {
        return;
      }
      const first = currentRun[0];
      const last = currentRun[currentRun.length - 1];
      const startSeat = first.alias || String(first.col);
      const endSeat = last.alias || String(last.col);
      const label = currentRun.length === 1 ? startSeat : `${startSeat}-${endSeat}`;
      blocks.push({
        areaCode: area.areaCode,
        areaName: area.areaName,
        row: group.row,
        count: currentRun.length,
        startSeat,
        endSeat,
        label,
        seats: currentRun.map((s) => s.alias || String(s.col)),
      });
      currentRun = [];
    };

    for (const seat of group.seats) {
      if (seat.status !== 'available') {
        flushRun();
        continue;
      }

      if (currentRun.length === 0) {
        currentRun.push(seat);
      } else {
        const prev = currentRun[currentRun.length - 1];
        if (seat.col === prev.col + 1) {
          currentRun.push(seat);
        } else {
          flushRun();
          currentRun.push(seat);
        }
      }
    }

    flushRun();
  }

  return blocks;
}

function summarizeAreaPrices(
  areaCode: string,
  cinemaId: string,
  allPrices: TicketPrice[],
): {
  adultPriceLkr: number | null;
  childPriceLkr: number | null;
  prices: AreaPriceSummary[];
} {
  const normalizedAreaCode = areaCode.trim().toUpperCase();
  const normalizedCinemaId = cinemaId.trim().toUpperCase();
  const matchingPrices = allPrices.filter((p) => {
    const matchesArea = p.areaCatCode.trim().toUpperCase() === normalizedAreaCode;
    const matchesCinema =
      !p.cinemaId ||
      !normalizedCinemaId ||
      p.cinemaId.trim().toUpperCase() === normalizedCinemaId;
    const isActive = p.status === undefined || p.status === true || p.status === 1;
    return matchesArea && matchesCinema && isActive;
  });

  let adultPriceLkr: number | null = null;
  let fallbackNonChildPriceLkr: number | null = null;
  let childPriceLkr: number | null = null;
  const prices: AreaPriceSummary[] = [];

  for (const p of matchingPrices) {
    const desc = (p.description ?? '').trim();
    const code = (p.ticketTypeCode ?? '').trim();
    prices.push({
      ...(code ? { ticketTypeCode: code } : {}),
      description: desc || code || 'Standard',
      priceLkr: p.priceLkr,
    });

    const isChild = p.isChild || /\bchild\b/i.test(`${desc} ${code}`);
    if (isChild) {
      if (childPriceLkr === null) {
        childPriceLkr = p.priceLkr;
      }
    } else {
      if (adultPriceLkr === null && /\badult\b/i.test(`${desc} ${code}`)) {
        adultPriceLkr = p.priceLkr;
      } else if (fallbackNonChildPriceLkr === null) {
        fallbackNonChildPriceLkr = p.priceLkr;
      }
    }
  }

  return {
    adultPriceLkr: adultPriceLkr ?? fallbackNonChildPriceLkr,
    childPriceLkr,
    prices,
  };
}

export function analyzeSeatPlan(
  plan: SeatPlanData,
  options: AnalyzeSeatPlanOptions = {},
): SeatPlanAnalysis {
  const minAdjacentSeats = Math.max(1, Math.floor(options.minAdjacentSeats ?? 2));
  const includeSeatMap = options.includeSeatMap === true;

  let totalSeats = 0;
  let availableSeats = 0;
  let occupiedSeats = 0;
  let unavailableSeats = 0;
  let maxConsecutiveSeats = 0;

  const allBlocks: AdjacentSeatBlock[] = [];
  const areaSummaries: AreaAvailabilitySummary[] = [];
  const seatMap: AreaSeatMap[] = [];

  for (const area of plan.areas) {
    let areaAvailable = 0;
    let areaOccupied = 0;
    let areaUnavailable = 0;

    for (const seat of area.seats) {
      if (seat.status === 'available') {
        areaAvailable++;
      } else if (seat.status === 'occupied') {
        areaOccupied++;
      } else {
        areaUnavailable++;
      }
    }

    const areaTotal = area.seats.length;
    totalSeats += areaTotal;
    availableSeats += areaAvailable;
    occupiedSeats += areaOccupied;
    unavailableSeats += areaUnavailable;

    const rowGroups = groupSeatsByRow(area.seats);
    const freeSeatsByRow: Record<string, string[]> = {};
    for (const group of rowGroups) {
      const freeInRow = group.seats
        .filter((s) => s.status === 'available')
        .map((s) => s.alias || String(s.col));
      if (freeInRow.length > 0) {
        freeSeatsByRow[group.row] = freeInRow;
      }
    }

    const areaBlocks = findContiguousAvailableBlocks(area, rowGroups);
    for (const block of areaBlocks) {
      if (block.count > maxConsecutiveSeats) {
        maxConsecutiveSeats = block.count;
      }
      if (block.count >= minAdjacentSeats) {
        allBlocks.push(block);
      }
    }

    const pricing = summarizeAreaPrices(area.areaCode, plan.cinemaId, plan.prices ?? []);

    areaSummaries.push({
      areaCode: area.areaCode,
      areaName: area.areaName,
      availableSeats: areaAvailable,
      occupiedSeats: areaOccupied,
      unavailableSeats: areaUnavailable,
      totalSeats: areaTotal,
      adultPriceLkr: pricing.adultPriceLkr,
      childPriceLkr: pricing.childPriceLkr,
      prices: pricing.prices,
      freeSeatsByRow,
    });

    if (includeSeatMap) {
      seatMap.push({
        areaCode: area.areaCode,
        areaName: area.areaName,
        rows: rowGroups.map((group) => ({
          row: group.row,
          seats: group.seats.map((s) => ({
            alias: s.alias || String(s.col),
            col: s.col,
            status: s.status,
          })),
        })),
      });
    }
  }

  // Fallback if Scope returned zero seat items in areas (rare)
  if (totalSeats === 0 && plan.seatsTotalReported > 0) {
    totalSeats = plan.seatsTotalReported;
    availableSeats = Math.max(0, plan.seatsAvailReported);
    occupiedSeats = Math.max(0, totalSeats - availableSeats);
  }

  const isSoldOut = totalSeats > 0 ? availableSeats === 0 : plan.seatsAvailReported <= 0;
  const occupancyPercent =
    totalSeats > 0
      ? Number((((totalSeats - availableSeats) / totalSeats) * 100).toFixed(1))
      : isSoldOut
        ? 100
        : 0;

  let availabilityStatus: AvailabilityStatus;
  if (isSoldOut) {
    availabilityStatus = 'SOLD_OUT';
  } else if (availableSeats <= 10 || occupancyPercent >= 90) {
    availabilityStatus = 'LIMITED';
  } else {
    availabilityStatus = 'AVAILABLE';
  }

  return {
    sessionId: plan.sessionId,
    cinemaId: plan.cinemaId,
    ...(plan.screenName ? { screenName: plan.screenName } : {}),
    ...(plan.realShowDtm ? { realShowDtm: plan.realShowDtm } : {}),
    ...(plan.notice && (plan.notice.status || plan.notice.title || plan.notice.body)
      ? { notice: plan.notice }
      : {}),
    totalSeats,
    availableSeats,
    occupiedSeats,
    unavailableSeats,
    seatsAvailReported: plan.seatsAvailReported,
    seatsTotalReported: plan.seatsTotalReported,
    occupancyPercent,
    isSoldOut,
    availabilityStatus,
    minAdjacentSeatsRequested: minAdjacentSeats,
    maxConsecutiveSeats,
    hasAdjacentSeats: maxConsecutiveSeats >= minAdjacentSeats,
    adjacentBlocks: allBlocks,
    areas: areaSummaries,
    ...(includeSeatMap ? { seatMap } : {}),
  };
}
