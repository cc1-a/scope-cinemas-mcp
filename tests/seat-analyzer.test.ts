import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { mapSeatStatus, ScopeClient } from '../src/client/scope-client.js';
import type { SeatItem, SeatPlanData } from '../src/client/types.js';
import { analyzeSeatPlan } from '../src/services/seat-analyzer.js';

function makeSeat(
  alias: string,
  rowId: number,
  col: number,
  rawStatus: number,
  areaCode: string,
): SeatItem {
  return {
    seatId: `${areaCode}-${alias}`,
    alias,
    rowId,
    rowLabel: alias.replace(/\d+$/, ''),
    col,
    areaCode,
    rawStatus,
    status: mapSeatStatus(rawStatus),
  };
}

describe('seat-analyzer: status codes, sold-out, multi-area, pricing, fallback, and adjacency', () => {
  it('maps Scope seat status codes: 1=occupied, 6=unavailable, 0=available', () => {
    assert.equal(mapSeatStatus(1), 'occupied');
    assert.equal(mapSeatStatus(6), 'unavailable');
    assert.equal(mapSeatStatus(0), 'available');
    assert.equal(mapSeatStatus(2), 'available');
  });

  it('detects sold-out shows when availableSeats === 0', () => {
    const plan: SeatPlanData = {
      sessionId: 67211,
      cinemaId: 'CCC',
      seatsAvailReported: 0,
      seatsTotalReported: 4,
      rowNumbers: ['A'],
      areas: [
        {
          areaCode: 'ODC',
          areaNum: '1',
          areaName: 'Odc',
          rows: 1,
          cols: 4,
          seats: [
            makeSeat('A1', 1, 1, 1, 'ODC'),
            makeSeat('A2', 1, 2, 1, 'ODC'),
            makeSeat('A3', 1, 3, 6, 'ODC'),
            makeSeat('A4', 1, 4, 1, 'ODC'),
          ],
        },
      ],
      prices: [
        {
          cinemaId: 'CCC',
          areaCatCode: 'ODC',
          ticketTypeCode: 'AD',
          description: 'Adult',
          priceLkr: 1500,
          isChild: false,
          status: 1,
        },
      ],
    };

    const analysis = analyzeSeatPlan(plan);
    assert.equal(analysis.availableSeats, 0);
    assert.equal(analysis.occupiedSeats, 3);
    assert.equal(analysis.unavailableSeats, 1);
    assert.equal(analysis.totalSeats, 4);
    assert.equal(analysis.isSoldOut, true);
    assert.equal(analysis.availabilityStatus, 'SOLD_OUT');
    assert.equal(analysis.occupancyPercent, 100);
    assert.equal(analysis.maxConsecutiveSeats, 0);
    assert.equal(analysis.hasAdjacentSeats, false);
    assert.equal(analysis.adjacentBlocks.length, 0);
  });

  it('analyzes multi-area cinemas (Balcony + Odc), LKR Adult/Child pricing, and adjacent blocks', () => {
    const plan: SeatPlanData = {
      sessionId: 67300,
      cinemaId: 'LIB',
      seatsAvailReported: 6,
      seatsTotalReported: 10,
      screenName: 'Liberty Main',
      rowNumbers: ['A', 'B'],
      areas: [
        {
          areaCode: 'BAL',
          areaNum: '2',
          areaName: 'Balcony',
          rows: 1,
          cols: 5,
          seats: [
            makeSeat('B1', 2, 1, 0, 'BAL'),
            makeSeat('B2', 2, 2, 0, 'BAL'),
            makeSeat('B3', 2, 3, 0, 'BAL'),
            makeSeat('B4', 2, 4, 1, 'BAL'),
            makeSeat('B5', 2, 5, 0, 'BAL'),
          ],
        },
        {
          areaCode: 'ODC',
          areaNum: '1',
          areaName: 'Odc',
          rows: 1,
          cols: 5,
          seats: [
            makeSeat('A1', 1, 1, 0, 'ODC'),
            makeSeat('A2', 1, 2, 6, 'ODC'), // unavailable gap
            makeSeat('A3', 1, 3, 0, 'ODC'),
            makeSeat('A4', 1, 4, 1, 'ODC'), // occupied gap
            makeSeat('A5', 1, 5, 1, 'ODC'),
          ],
        },
      ],
      prices: [
        {
          cinemaId: 'LIB',
          areaCatCode: 'BAL',
          ticketTypeCode: 'AD',
          description: 'Balcony Adult',
          priceLkr: 1950,
          isChild: false,
          status: 1,
        },
        {
          cinemaId: 'LIB',
          areaCatCode: 'BAL',
          ticketTypeCode: 'CH',
          description: 'Balcony Child',
          priceLkr: 1350,
          isChild: true,
          status: 1,
        },
        {
          cinemaId: 'LIB',
          areaCatCode: 'ODC',
          ticketTypeCode: 'AD',
          description: 'ODC Adult',
          priceLkr: 1450,
          isChild: false,
          status: 1,
        },
        {
          cinemaId: 'LIB',
          areaCatCode: 'ODC',
          ticketTypeCode: 'CH',
          description: 'ODC Child',
          priceLkr: 1050,
          isChild: true,
          status: 1,
        },
        {
          cinemaId: 'LIB',
          areaCatCode: 'ODC',
          ticketTypeCode: 'OLD',
          description: 'Inactive Price',
          priceLkr: 999,
          isChild: false,
          status: 0,
        },
      ],
    };

    const analysis = analyzeSeatPlan(plan, {
      minAdjacentSeats: 2,
      includeSeatMap: true,
    });

    assert.equal(analysis.totalSeats, 10);
    assert.equal(analysis.availableSeats, 6);
    assert.equal(analysis.occupiedSeats, 3);
    assert.equal(analysis.unavailableSeats, 1);
    assert.equal(analysis.isSoldOut, false);
    assert.equal(analysis.availabilityStatus, 'LIMITED'); // 6 <= 10 available seats
    assert.equal(analysis.maxConsecutiveSeats, 3);
    assert.equal(analysis.hasAdjacentSeats, true);

    assert.equal(analysis.adjacentBlocks.length, 1);
    assert.deepEqual(analysis.adjacentBlocks[0], {
      areaCode: 'BAL',
      areaName: 'Balcony',
      row: 'B',
      count: 3,
      startSeat: 'B1',
      endSeat: 'B3',
      label: 'B1-B3',
      seats: ['B1', 'B2', 'B3'],
    });

    assert.equal(analysis.areas.length, 2);
    const balcony = analysis.areas.find((a) => a.areaName === 'Balcony');
    const odc = analysis.areas.find((a) => a.areaName === 'Odc');
    assert.ok(balcony);
    assert.ok(odc);

    assert.equal(balcony.availableSeats, 4);
    assert.equal(balcony.adultPriceLkr, 1950);
    assert.equal(balcony.childPriceLkr, 1350);
    assert.deepEqual(balcony.freeSeatsByRow, { B: ['B1', 'B2', 'B3', 'B5'] });

    assert.equal(odc.availableSeats, 2);
    assert.equal(odc.occupiedSeats, 2);
    assert.equal(odc.unavailableSeats, 1);
    assert.equal(odc.adultPriceLkr, 1450);
    assert.equal(odc.childPriceLkr, 1050);
    assert.equal(odc.prices.length, 2); // inactive price excluded

    assert.ok(analysis.seatMap);
    assert.equal(analysis.seatMap.length, 2);
    assert.equal(analysis.seatMap[0].rows[0].seats.length, 5);
  });

  it('splits adjacent blocks across non-consecutive column indices even when both seats are available', () => {
    const plan: SeatPlanData = {
      sessionId: 67301,
      cinemaId: 'CCC',
      seatsAvailReported: 4,
      seatsTotalReported: 4,
      rowNumbers: ['C'],
      areas: [
        {
          areaCode: 'ODC',
          areaNum: '1',
          areaName: 'Odc',
          rows: 1,
          cols: 6,
          seats: [
            makeSeat('C1', 3, 1, 0, 'ODC'),
            makeSeat('C2', 3, 2, 0, 'ODC'),
            // Aisle gap at col 3
            makeSeat('C4', 3, 4, 0, 'ODC'),
            makeSeat('C5', 3, 5, 0, 'ODC'),
          ],
        },
      ],
      prices: [],
    };

    const analysis = analyzeSeatPlan(plan, { minAdjacentSeats: 2 });
    assert.equal(analysis.maxConsecutiveSeats, 2);
    assert.equal(analysis.adjacentBlocks.length, 2);
    assert.deepEqual(
      analysis.adjacentBlocks.map((b) => b.label),
      ['C1-C2', 'C4-C5'],
    );
  });

  it('counts seats accurately from groupedSeatAreas when Session_intSeatsTotal is 0', async () => {
    // Verify both raw RSC -> ScopeClient.fetchSeatPlan mapping and analyzeSeatPlan when Session_intSeatsTotal is 0
    const mockRscBody = `1:${JSON.stringify({
      success: true,
      message: 'OK',
      data: {
        data: {
          Session_lngSessionId: 67999,
          Cinema_strID: 'HVL',
          Session_intSeatsAvail: 0,
          Session_intSeatsTotal: 0,
          Screen_strName: 'ATMOS 1',
        },
        groupedSeatAreas: [
          {
            strAreaCode: 'ODC',
            strAreaNum: '1',
            areaName: 'Odc',
            rows: 1,
            cols: 3,
            seats: [
              { seatID: '1', alias: 'D1', rowID: 4, col: 1, status: 0, strAreaCode: 'ODC' },
              { seatID: '2', alias: 'D2', rowID: 4, col: 2, status: 0, strAreaCode: 'ODC' },
              { seatID: '3', alias: 'D3', rowID: 4, col: 3, status: 1, strAreaCode: 'ODC' },
            ],
          },
        ],
        prices: [
          {
            Cinema_strID: 'HVL',
            AreaCat_strCode: 'ODC',
            TType_strCode: 'AD',
            TType_strDescription: 'Adult',
            Price_curPrice: 2100,
            status: 1,
          },
        ],
        reservation: { rowNumbers: ['D'] },
      },
    })}`;

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/showtimes') && !url.includes('page-')) {
        // Both initial GET (for action discovery) and POST (for Server Action) hit /showtimes
        return new Response(mockRscBody, {
          status: 200,
          headers: { 'content-type': 'text/x-component' },
        });
      }
      return new Response('', { status: 404 });
    };

    const client = new ScopeClient({ fetchFn: mockFetch, maxRetries: 0 });
    const seatPlan = await client.fetchSeatPlan('sample-movie', 67999, 'HVL');

    assert.equal(seatPlan.seatsTotalReported, 0);
    assert.equal(seatPlan.seatsAvailReported, 0);

    const analysis = analyzeSeatPlan(seatPlan, { minAdjacentSeats: 2 });
    // Must fall back to counting actual seats from groupedSeatAreas instead of falsely reporting SOLD_OUT
    assert.equal(analysis.totalSeats, 3);
    assert.equal(analysis.availableSeats, 2);
    assert.equal(analysis.occupiedSeats, 1);
    assert.equal(analysis.isSoldOut, false);
    assert.equal(analysis.availabilityStatus, 'LIMITED');
    assert.equal(analysis.maxConsecutiveSeats, 2);
    assert.equal(analysis.areas[0].adultPriceLkr, 2100);
  });
});
