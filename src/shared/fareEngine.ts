import type { FareBreakdown, FareConfig } from './types.ts';

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function calculateFare(
  distanceKm: number,
  lineIdsUsed: string[],
  fareConfig: FareConfig,
  options?: { isHoliday?: boolean }
): FareBreakdown {
  const sortedSlabs = [...fareConfig.slabs].sort((a, b) => a.maxKm - b.maxKm);
  const matchedSlab =
    sortedSlabs.find((s) => distanceKm <= s.maxKm) ??
    sortedSlabs[sortedSlabs.length - 1];

  const isOnlyRapid =
    lineIdsUsed.length > 0 && lineIdsUsed.every((l) => l === 'rapid');
  const includesAirportExpress = lineIdsUsed.includes('airport');
  const includesRapidMetro = lineIdsUsed.includes('rapid');

  let baseWeekdayFare = matchedSlab.weekdayFare;
  let baseHolidayFare = matchedSlab.holidayFare;
  let slabLabel = matchedSlab.label;

  if (isOnlyRapid) {
    baseWeekdayFare = fareConfig.rapidMetroFare;
    baseHolidayFare = fareConfig.rapidMetroFare;
    slabLabel = 'Rapid Metro Gurugram Flat Slab';
  } else if (includesAirportExpress) {
    const airportTariff =
      distanceKm <= 4
        ? 20
        : distanceKm <= 10
        ? 30
        : distanceKm <= 18
        ? 50
        : fareConfig.airportExpressMaxFare;
    baseWeekdayFare = Math.min(
      fareConfig.airportExpressMaxFare,
      Math.max(baseWeekdayFare, airportTariff)
    );
    baseHolidayFare = baseWeekdayFare;
    slabLabel = `Airport Express Corridor (${matchedSlab.label})`;
  }

  const singleJourneyFare = options?.isHoliday ? baseHolidayFare : baseWeekdayFare;
  const discountFactor = 1 - matchedSlab.smartCardDiscountPct / 100;
  const smartCardFare = Math.max(
    10,
    Math.round(singleJourneyFare * discountFactor)
  );
  const offPeakFactor = 1 - fareConfig.offPeakExtraDiscountPct / 100;
  const offPeakSmartCardFare = Math.max(
    10,
    Math.round(smartCardFare * offPeakFactor)
  );

  const concessionNotes: string[] = [
    `${matchedSlab.smartCardDiscountPct}% Smart Card / National Common Mobility Card (NCMC) discount on all journeys`,
    `Additional ${fareConfig.offPeakExtraDiscountPct}% off-peak Smart Card discount (before 8:00 AM, 12:00–5:00 PM, after 9:00 PM)`,
    'Reduced Sunday & National Holiday fare slabs apply on standard DMRC corridors',
  ];

  if (includesAirportExpress) {
    concessionNotes.push('Airport Express Line uses dedicated corridor fare capping');
  }
  if (includesRapidMetro) {
    concessionNotes.push('Rapid Metro Gurugram integrated Smart Card & QR ticketing supported');
  }

  return {
    singleJourneyFare,
    smartCardFare,
    offPeakSmartCardFare,
    holidayFare: baseHolidayFare,
    distanceKm: Math.round(distanceKm * 10) / 10,
    slabLabel,
    includesAirportExpress,
    includesRapidMetro,
    concessionNotes,
    lastUpdated: fareConfig.lastUpdated,
  };
}
