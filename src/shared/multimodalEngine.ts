import { haversineDistanceKm } from './fareEngine.ts';
import { findMetroRoutes } from './routeEngine.ts';
import { findNearestStations } from './searchEngine.ts';
import type {
  DestinationWithMetroInfo,
  DoorToDoorJourneyOption,
  FareConfig,
  JourneyLeg,
  MetroLine,
  MetroStation,
  MultimodalModeId,
  MultimodalRankingTag,
  PlaceLocation,
  StationClosureRule,
} from './types.ts';

const WALK_DETOUR_FACTOR = 1.28;
const ROAD_DETOUR_FACTOR = 1.32;
const WALK_SPEED_KMH = 4.6;
const AUTO_SPEED_KMH = 22;
const CAB_SPEED_KMH = 26;
const BUS_SPEED_KMH = 18;

export const FIRST_LAST_MILE_DISCLAIMER =
  'Metro fare uses verified DMRC/NCR tariff rules. Auto, Cab, Bus, and walk durations are realistic local estimates—not metered live quotes.';

export function estimateStreetDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number, factor: number): number {
  const straight = haversineDistanceKm(lat1, lng1, lat2, lng2);
  return Math.round(straight * factor * 100) / 100;
}

export function estimateWalkMinutes(distanceKm: number): number {
  if (distanceKm <= 0.05) return 1;
  return Math.max(1, Math.round((distanceKm / WALK_SPEED_KMH) * 60));
}

export function estimateAutoFareInr(distanceKm: number): number {
  if (distanceKm <= 0.1) return 0;
  // Delhi NCR auto tariff estimate: ₹30 first 1.5 km + ~₹11/km thereafter
  const extraKm = Math.max(0, distanceKm - 1.5);
  return Math.round((30 + extraKm * 11) / 5) * 5;
}

export function estimateCabFareInr(distanceKm: number): number {
  if (distanceKm <= 0.1) return 0;
  // NCR app cab estimate: ₹65 base + ~₹18/km
  return Math.round((65 + distanceKm * 18) / 5) * 5;
}

export function estimateFeederBusFareInr(distanceKm: number): number {
  if (distanceKm <= 0.1) return 0;
  return distanceKm <= 4 ? 10 : distanceKm <= 10 ? 15 : 25;
}

export function applyClosuresToNetwork(
  stations: MetroStation[],
  lines: MetroLine[],
  closures: StationClosureRule[] = []
): {
  activeStations: MetroStation[];
  activeLines: MetroLine[];
  closedStationNames: string[];
  closedLineNames: string[];
} {
  const closedStations = new Set(
    closures.filter((c) => c.active && c.targetType === 'station').map((c) => c.targetId)
  );
  const closedLines = new Set(
    closures.filter((c) => c.active && c.targetType === 'line').map((c) => c.targetId)
  );

  const activeStations = stations.map((st) =>
    closedStations.has(st.id) ? { ...st, operationalStatus: 'maintenance' as const } : st
  );
  const activeLines = lines.map((ln) =>
    closedLines.has(ln.id) ? { ...ln, status: 'maintenance' as const } : ln
  );

  return {
    activeStations,
    activeLines,
    closedStationNames: closures
      .filter((c) => c.active && c.targetType === 'station')
      .map((c) => c.targetName),
    closedLineNames: closures
      .filter((c) => c.active && c.targetType === 'line')
      .map((c) => c.targetName),
  };
}

export function enrichDestinationWithNearestStation(
  place: PlaceLocation,
  stations: MetroStation[]
): DestinationWithMetroInfo | null {
  const operationalStations = stations.filter((s) => s.operationalStatus !== 'maintenance');
  const nearest = findNearestStations(place.lat, place.lng, operationalStations, 1)[0];
  if (!nearest) return null;
  const distKm = Math.round(nearest.distanceKm * WALK_DETOUR_FACTOR * 100) / 100;
  return {
    ...place,
    nearestStation: nearest.station,
    distanceFromStationKm: distKm,
    walkMinutesFromStation: estimateWalkMinutes(distKm),
  };
}

function resolvePlaceStation(
  place: PlaceLocation,
  stations: MetroStation[]
): MetroStation[] {
  const operational = stations.filter((s) => s.operationalStatus !== 'maintenance');
  if (place.stationId) {
    const exact = operational.find((s) => s.id === place.stationId);
    if (exact) return [exact];
  }
  return findNearestStations(place.lat, place.lng, operational, 3).map((r) => r.station);
}

function buildFirstMileLeg(
  mode: 'walk' | 'auto' | 'cab' | 'bus',
  origin: PlaceLocation,
  station: MetroStation
): JourneyLeg {
  const isAtStation = origin.stationId === station.id || haversineDistanceKm(origin.lat, origin.lng, station.lat, station.lng) < 0.08;
  const factor = mode === 'walk' ? WALK_DETOUR_FACTOR : ROAD_DETOUR_FACTOR;
  const distanceKm = isAtStation
    ? 0
    : estimateStreetDistanceKm(origin.lat, origin.lng, station.lat, station.lng, factor);
  const speed =
    mode === 'walk'
      ? WALK_SPEED_KMH
      : mode === 'auto'
      ? AUTO_SPEED_KMH
      : mode === 'cab'
      ? CAB_SPEED_KMH
      : BUS_SPEED_KMH;
  const waitMin = mode === 'walk' || isAtStation ? 0 : mode === 'bus' ? 7 : 4;
  const moveMin = isAtStation ? 0 : Math.max(1, Math.round((distanceKm / speed) * 60));
  const durationMinutes = moveMin + waitMin;
  const estimatedCostInr =
    mode === 'auto'
      ? estimateAutoFareInr(distanceKm)
      : mode === 'cab'
      ? estimateCabFareInr(distanceKm)
      : mode === 'bus'
      ? estimateFeederBusFareInr(distanceKm)
      : 0;

  const modeVerb =
    mode === 'walk'
      ? 'Walk'
      : mode === 'auto'
      ? 'Auto-rickshaw'
      : mode === 'cab'
      ? 'Cab / Ride-hail'
      : 'Feeder Bus';

  return {
    id: `leg-first-${mode}-${station.id}`,
    stepNumber: 1,
    mode,
    title: isAtStation
      ? `Enter ${station.name} Metro Station`
      : `${modeVerb} to ${station.name} Metro Station`,
    instruction: isAtStation
      ? `Proceed through security & AFC fare gates at ${station.name}.`
      : `${modeVerb} ${distanceKm.toFixed(2)} km from ${origin.name} to ${station.name}${
          waitMin > 0 ? ` (includes ~${waitMin} min Est. pickup/wait)` : ''
        }.`,
    fromName: origin.name,
    toName: station.name,
    fromLatLng: [origin.lat, origin.lng],
    toLatLng: [station.lat, station.lng],
    distanceKm,
    durationMinutes,
    estimatedCostInr,
    isCostEstimate: estimatedCostInr > 0,
    pathCoordinates: [
      [origin.lat, origin.lng],
      [station.lat, station.lng],
    ],
  };
}

function buildLastMileLeg(
  mode: 'walk' | 'auto' | 'cab' | 'bus',
  station: MetroStation,
  destination: PlaceLocation,
  stepNumber: number
): JourneyLeg {
  const isAtStation =
    destination.stationId === station.id ||
    haversineDistanceKm(station.lat, station.lng, destination.lat, destination.lng) < 0.08;
  const factor = mode === 'walk' ? WALK_DETOUR_FACTOR : ROAD_DETOUR_FACTOR;
  const distanceKm = isAtStation
    ? 0
    : estimateStreetDistanceKm(station.lat, station.lng, destination.lat, destination.lng, factor);
  const speed =
    mode === 'walk'
      ? WALK_SPEED_KMH
      : mode === 'auto'
      ? AUTO_SPEED_KMH
      : mode === 'cab'
      ? CAB_SPEED_KMH
      : BUS_SPEED_KMH;
  const waitMin = mode === 'walk' || isAtStation ? 0 : mode === 'bus' ? 6 : 4;
  const moveMin = isAtStation ? 0 : Math.max(1, Math.round((distanceKm / speed) * 60));
  const durationMinutes = moveMin + waitMin;
  const estimatedCostInr =
    mode === 'auto'
      ? estimateAutoFareInr(distanceKm)
      : mode === 'cab'
      ? estimateCabFareInr(distanceKm)
      : mode === 'bus'
      ? estimateFeederBusFareInr(distanceKm)
      : 0;

  const modeVerb =
    mode === 'walk'
      ? 'Walk'
      : mode === 'auto'
      ? 'Auto-rickshaw'
      : mode === 'cab'
      ? 'Cab / Ride-hail'
      : 'Feeder Bus';

  return {
    id: `leg-last-${mode}-${station.id}`,
    stepNumber,
    mode,
    title: isAtStation
      ? `Arrive at ${destination.name}`
      : `${modeVerb} from ${station.name} to ${destination.name}`,
    instruction: isAtStation
      ? `Exit ${station.name} station to arrive at ${destination.name}.`
      : `Exit ${station.name} and take ${modeVerb.toLowerCase()} (${distanceKm.toFixed(
          2
        )} km, ~${durationMinutes} min) to ${destination.name}.`,
    fromName: station.name,
    toName: destination.name,
    fromLatLng: [station.lat, station.lng],
    toLatLng: [destination.lat, destination.lng],
    distanceKm,
    durationMinutes,
    estimatedCostInr,
    isCostEstimate: estimatedCostInr > 0,
    pathCoordinates: [
      [station.lat, station.lng],
      [destination.lat, destination.lng],
    ],
  };
}

export function planDoorToDoorJourneys(params: {
  origin: PlaceLocation;
  destination: PlaceLocation;
  stations: MetroStation[];
  lines: MetroLine[];
  fareConfig: FareConfig;
  closures?: StationClosureRule[];
  isHoliday?: boolean;
  departureTime?: Date;
}): {
  options: DoorToDoorJourneyOption[];
  closureNotices: string[];
  error?: string;
} {
  const {
    origin,
    destination,
    stations,
    lines,
    fareConfig,
    closures = [],
    isHoliday = false,
    departureTime = new Date(),
  } = params;

  const { activeStations, activeLines, closedStationNames, closedLineNames } =
    applyClosuresToNetwork(stations, lines, closures);

  const closureNotices: string[] = [];
  if (closedStationNames.length > 0) {
    closureNotices.push(`Temporary station closure active: ${closedStationNames.join(', ')}`);
  }
  if (closedLineNames.length > 0) {
    closureNotices.push(`Temporary corridor suspension active: ${closedLineNames.join(', ')}`);
  }

  const directStraightKm = haversineDistanceKm(
    origin.lat,
    origin.lng,
    destination.lat,
    destination.lng
  );
  if (directStraightKm < 0.04 && origin.id === destination.id) {
    return {
      options: [],
      closureNotices,
      error: 'Origin and destination are at the same location. Choose a distinct destination.',
    };
  }

  const entryCandidates = resolvePlaceStation(origin, activeStations);
  const exitCandidates = resolvePlaceStation(destination, activeStations);

  // Find best metro route across candidate entry/exit station pairs
  let bestMetroPair: {
    entry: MetroStation;
    exit: MetroStation;
    route: NonNullable<ReturnType<typeof findMetroRoutes>['routes']>[number];
    score: number;
  } | null = null;

  for (const entry of entryCandidates) {
    for (const exit of exitCandidates) {
      if (entry.id === exit.id) continue;
      const computed = findMetroRoutes(
        entry.id,
        exit.id,
        activeStations,
        activeLines,
        fareConfig,
        { isHoliday }
      );
      if (computed.error || computed.routes.length === 0) continue;
      for (const route of computed.routes.slice(0, 2)) {
        const firstKm = estimateStreetDistanceKm(
          origin.lat,
          origin.lng,
          entry.lat,
          entry.lng,
          WALK_DETOUR_FACTOR
        );
        const lastKm = estimateStreetDistanceKm(
          exit.lat,
          exit.lng,
          destination.lat,
          destination.lng,
          WALK_DETOUR_FACTOR
        );
        const totalScore = route.totalMinutes + (firstKm + lastKm) * 8 + route.interchangeCount * 4;
        if (!bestMetroPair || totalScore < bestMetroPair.score) {
          bestMetroPair = { entry, exit, route, score: totalScore };
        }
      }
    }
  }

  const options: DoorToDoorJourneyOption[] = [];

  if (bestMetroPair) {
    const { entry, exit, route } = bestMetroPair;
    const firstStraightKm = haversineDistanceKm(origin.lat, origin.lng, entry.lat, entry.lng);
    const lastStraightKm = haversineDistanceKm(exit.lat, exit.lng, destination.lat, destination.lng);
    const hasBusData =
      (entry.feederBus?.length ?? 0) > 0 || (exit.feederBus?.length ?? 0) > 0;

    const modeConfigs: Array<{
      modeId: MultimodalModeId;
      modeLabel: string;
      modeDescription: string;
      first: 'walk' | 'auto' | 'cab' | 'bus';
      last: 'walk' | 'auto' | 'cab' | 'bus';
      skipIf?: boolean;
    }> = [
      {
        modeId: 'walk_metro_walk',
        modeLabel: 'Walk + Metro + Walk',
        modeDescription: 'Lowest carbon & verified Metro fare only',
        first: 'walk',
        last: 'walk',
      },
      {
        modeId: 'auto_metro_walk',
        modeLabel: 'Auto + Metro + Last Mile',
        modeDescription: 'Skip long walks with NCR auto-rickshaw connections',
        first: firstStraightKm > 0.25 ? 'auto' : 'walk',
        last: lastStraightKm > 0.8 ? 'auto' : 'walk',
        skipIf: firstStraightKm <= 0.25 && lastStraightKm <= 0.8,
      },
      {
        modeId: 'cab_metro_walk',
        modeLabel: 'Cab + Metro + Walk/Cab',
        modeDescription: 'Doorstep cab transfer paired with traffic-free Metro',
        first: firstStraightKm > 0.2 ? 'cab' : 'walk',
        last: lastStraightKm > 1.2 ? 'cab' : 'walk',
        skipIf: firstStraightKm <= 0.2 && lastStraightKm <= 1.2,
      },
      {
        modeId: 'bus_metro_walk',
        modeLabel: 'Feeder Bus + Metro + Walk',
        modeDescription: 'Uses DMRC / DTC feeder bus corridors where available',
        first: firstStraightKm > 0.5 && (entry.feederBus?.length ?? 0) > 0 ? 'bus' : 'walk',
        last: lastStraightKm > 0.9 && (exit.feederBus?.length ?? 0) > 0 ? 'bus' : 'walk',
        skipIf: !hasBusData || (firstStraightKm <= 0.5 && lastStraightKm <= 0.9),
      },
    ];

    for (const cfg of modeConfigs) {
      if (cfg.skipIf) continue;

      const legs: JourneyLeg[] = [];
      let stepCounter = 1;

      const firstLeg = buildFirstMileLeg(cfg.first, origin, entry);
      if (firstLeg.distanceKm > 0 || cfg.first === 'walk') {
        firstLeg.stepNumber = stepCounter++;
        legs.push(firstLeg);
      }

      // Metro entry/platform wait + segments + interchanges
      const entryWaitMin = 3;
      route.segments.forEach((seg, segIdx) => {
        legs.push({
          id: `leg-metro-${cfg.modeId}-${segIdx}`,
          stepNumber: stepCounter++,
          mode: 'metro',
          title: `Board ${seg.lineName} at ${seg.fromStation.name} → ${seg.toStation.name}`,
          instruction: `Towards ${seg.directionTerminal} · ${Math.max(
            1,
            seg.stationCount - 1
          )} stops (${seg.distanceKm} km, ~${seg.durationMinutes} min)`,
          fromName: seg.fromStation.name,
          toName: seg.toStation.name,
          fromLatLng: [seg.fromStation.lat, seg.fromStation.lng],
          toLatLng: [seg.toStation.lat, seg.toStation.lng],
          distanceKm: seg.distanceKm,
          durationMinutes: seg.durationMinutes,
          lineId: seg.lineId,
          lineName: seg.lineName,
          lineColor: seg.lineColor,
          directionTerminal: seg.directionTerminal,
          stationsCount: seg.stationCount,
          stationsPassed: seg.stations,
          verifiedMetroFareInr: segIdx === 0 ? route.fare.singleJourneyFare : undefined,
          pathCoordinates: seg.stations.map((s) => [s.lat, s.lng]),
        });

        const ic = route.interchanges[segIdx];
        if (ic) {
          legs.push({
            id: `leg-ic-${cfg.modeId}-${segIdx}`,
            stepNumber: stepCounter++,
            mode: 'interchange',
            title:
              ic.targetStation && ic.targetStation.id !== ic.station.id
                ? `Interchange: ${ic.station.name} → ${ic.targetStation.name}`
                : `Interchange at ${ic.station.name}`,
            instruction: `${
              ic.paidAreaTransfer ? 'Paid-area transfer' : 'Unpaid-area transfer'
            } to ${ic.toLineName} towards ${ic.toDirection} (~${ic.walkMinutes} min walk). ${
              ic.platformInfo
            }`,
            fromName: ic.station.name,
            toName: ic.targetStation?.name ?? ic.station.name,
            fromLatLng: [ic.station.lat, ic.station.lng],
            toLatLng: [
              ic.targetStation?.lat ?? ic.station.lat,
              ic.targetStation?.lng ?? ic.station.lng,
            ],
            distanceKm:
              ic.targetStation && ic.targetStation.id !== ic.station.id ? 0.25 : 0.08,
            durationMinutes: ic.walkMinutes,
            lineId: ic.toLineId,
            lineName: ic.toLineName,
            lineColor: ic.toLineColor,
            paidAreaTransfer: ic.paidAreaTransfer,
            pathCoordinates: [
              [ic.station.lat, ic.station.lng],
              [
                ic.targetStation?.lat ?? ic.station.lat,
                ic.targetStation?.lng ?? ic.station.lng,
              ],
            ],
          });
        }
      });

      const lastLeg = buildLastMileLeg(cfg.last, exit, destination, stepCounter++);
      legs.push(lastLeg);

      const walkingKm =
        Math.round(
          legs
            .filter((l) => l.mode === 'walk' || l.mode === 'interchange')
            .reduce((acc, l) => acc + l.distanceKm, 0) * 100
        ) / 100;
      const walkingMinutes = legs
        .filter((l) => l.mode === 'walk' || l.mode === 'interchange')
        .reduce((acc, l) => acc + l.durationMinutes, 0);
      const estimatedFirstLastMileInr = legs.reduce(
        (acc, l) => acc + (l.estimatedCostInr ?? 0),
        0
      );
      const metroTotalWait =
        entryWaitMin +
        route.interchanges.reduce((acc, ic) => acc + ic.walkMinutes, 0) +
        (firstLeg.mode !== 'walk' && firstLeg.distanceKm > 0 ? 4 : 0) +
        (lastLeg.mode !== 'walk' && lastLeg.distanceKm > 0 ? 4 : 0);

      const totalMinutes =
        firstLeg.durationMinutes +
        entryWaitMin +
        route.totalMinutes +
        lastLeg.durationMinutes;

      const totalDistanceKm =
        Math.round((firstLeg.distanceKm + route.totalDistanceKm + lastLeg.distanceKm) * 10) /
        10;

      const eta = new Date(departureTime.getTime() + totalMinutes * 60_000).toISOString();

      options.push({
        id: `${cfg.modeId}-${entry.id}-${exit.id}`,
        modeId: cfg.modeId,
        modeLabel: cfg.modeLabel,
        modeDescription: cfg.modeDescription,
        rankingTags: [],
        origin,
        destination,
        boardingStation: entry,
        alightingStation: exit,
        metroRoute: route,
        legs,
        totalMinutes,
        totalWalkingMinutes: walkingMinutes,
        waitingAndTransferMinutes: metroTotalWait,
        totalWalkingKm: walkingKm,
        totalMetroDistanceKm: route.totalDistanceKm,
        totalDistanceKm,
        interchangeCount: route.interchangeCount,
        verifiedMetroFareInr: route.fare.singleJourneyFare,
        verifiedSmartCardFareInr: route.fare.smartCardFare,
        estimatedFirstLastMileInr,
        estimatedTotalCostInr: route.fare.singleJourneyFare + estimatedFirstLastMileInr,
        etaIso: eta,
        costDisclaimer: FIRST_LAST_MILE_DISCLAIMER,
        closureWarnings: closureNotices,
      });
    }
  }

  // Option E: Direct Walking (if reasonable <= 4.0 km road distance)
  const directWalkKm = estimateStreetDistanceKm(
    origin.lat,
    origin.lng,
    destination.lat,
    destination.lng,
    WALK_DETOUR_FACTOR
  );
  if (directWalkKm <= 4.0) {
    const walkMin = estimateWalkMinutes(directWalkKm);
    options.push({
      id: `direct_walk-${origin.id}-${destination.id}`,
      modeId: 'direct_walk',
      modeLabel: 'Direct Walking',
      modeDescription: 'No transit or waiting needed for short urban distance',
      rankingTags: [],
      origin,
      destination,
      legs: [
        {
          id: 'leg-direct-walk',
          stepNumber: 1,
          mode: 'walk',
          title: `Walk from ${origin.name} to ${destination.name}`,
          instruction: `Direct pedestrian walk (~${directWalkKm.toFixed(2)} km, est. ${walkMin} min).`,
          fromName: origin.name,
          toName: destination.name,
          fromLatLng: [origin.lat, origin.lng],
          toLatLng: [destination.lat, destination.lng],
          distanceKm: directWalkKm,
          durationMinutes: walkMin,
          estimatedCostInr: 0,
          isCostEstimate: false,
          pathCoordinates: [
            [origin.lat, origin.lng],
            [destination.lat, destination.lng],
          ],
        },
      ],
      totalMinutes: walkMin,
      totalWalkingMinutes: walkMin,
      waitingAndTransferMinutes: 0,
      totalWalkingKm: directWalkKm,
      totalMetroDistanceKm: 0,
      totalDistanceKm: directWalkKm,
      interchangeCount: 0,
      verifiedMetroFareInr: 0,
      verifiedSmartCardFareInr: 0,
      estimatedFirstLastMileInr: 0,
      estimatedTotalCostInr: 0,
      etaIso: new Date(departureTime.getTime() + walkMin * 60_000).toISOString(),
      costDisclaimer: 'Free pedestrian route estimate.',
      closureWarnings: closureNotices,
    });
  }

  // Option F: Direct Cab
  const directCabKm = Math.max(
    0.5,
    estimateStreetDistanceKm(
      origin.lat,
      origin.lng,
      destination.lat,
      destination.lng,
      ROAD_DETOUR_FACTOR
    )
  );
  const directCabMin = Math.max(8, Math.round((directCabKm / CAB_SPEED_KMH) * 60) + 5);
  const directCabCost = estimateCabFareInr(directCabKm);
  options.push({
    id: `direct_cab-${origin.id}-${destination.id}`,
    modeId: 'direct_cab',
    modeLabel: 'Direct Cab (Est.)',
    modeDescription: 'Point-to-point road cab comparison (traffic & surge vary)',
    rankingTags: [],
    origin,
    destination,
    legs: [
      {
        id: 'leg-direct-cab',
        stepNumber: 1,
        mode: 'cab',
        title: `Direct Cab: ${origin.name} → ${destination.name}`,
        instruction: `Road transfer (~${directCabKm.toFixed(1)} km, est. ${directCabMin} min incl. 5 min pickup). Estimated fare ₹${directCabCost}.`,
        fromName: origin.name,
        toName: destination.name,
        fromLatLng: [origin.lat, origin.lng],
        toLatLng: [destination.lat, destination.lng],
        distanceKm: directCabKm,
        durationMinutes: directCabMin,
        estimatedCostInr: directCabCost,
        isCostEstimate: true,
        pathCoordinates: [
          [origin.lat, origin.lng],
          [destination.lat, destination.lng],
        ],
      },
    ],
    totalMinutes: directCabMin,
    totalWalkingMinutes: 0,
    waitingAndTransferMinutes: 5,
    totalWalkingKm: 0,
    totalMetroDistanceKm: 0,
    totalDistanceKm: directCabKm,
    interchangeCount: 0,
    verifiedMetroFareInr: 0,
    verifiedSmartCardFareInr: 0,
    estimatedFirstLastMileInr: directCabCost,
    estimatedTotalCostInr: directCabCost,
    etaIso: new Date(departureTime.getTime() + directCabMin * 60_000).toISOString(),
    costDisclaimer: FIRST_LAST_MILE_DISCLAIMER,
    closureWarnings: closureNotices,
  });

  // Assign comparative ranking tags
  assignMultimodalRankingTags(options);

  // Default order: Walk+Metro+Walk / Auto+Metro first, then others
  const priorityOrder: Record<MultimodalModeId, number> = {
    walk_metro_walk: 1,
    auto_metro_walk: 2,
    bus_metro_walk: 3,
    cab_metro_walk: 4,
    direct_walk: 0,
    direct_cab: 5,
  };

  options.sort((a, b) => (priorityOrder[a.modeId] ?? 9) - (priorityOrder[b.modeId] ?? 9));

  return {
    options,
    closureNotices,
    error:
      options.length === 0
        ? 'No operational route could be constructed right now due to active corridor closures.'
        : undefined,
  };
}

export interface OsrmSegmentResult {
  distanceKm: number;
  durationMinutes: number;
  pathCoordinates: [number, number][];
  source: 'osrm' | 'fallback';
}

export function osrmSegmentKey(
  profile: 'foot' | 'driving',
  fromLatLng: [number, number],
  toLatLng: [number, number]
): string {
  return `${profile}:${fromLatLng[0].toFixed(4)},${fromLatLng[1].toFixed(4)}->${toLatLng[0].toFixed(
    4
  )},${toLatLng[1].toFixed(4)}`;
}

export function assignMultimodalRankingTags(options: DoorToDoorJourneyOption[]): void {
  if (options.length === 0) return;

  const fastest = [...options].sort((a, b) => a.totalMinutes - b.totalMinutes)[0];
  const cheapest = [...options].sort(
    (a, b) => a.estimatedTotalCostInr - b.estimatedTotalCostInr
  )[0];
  const leastWalk = [...options].sort((a, b) => a.totalWalkingKm - b.totalWalkingKm)[0];
  const fewestIc = [...options].sort(
    (a, b) => a.interchangeCount - b.interchangeCount || a.totalMinutes - b.totalMinutes
  )[0];
  const convenient = [...options].sort((a, b) => {
    const score = (o: DoorToDoorJourneyOption) =>
      o.totalMinutes +
      o.totalWalkingKm * 6 +
      o.estimatedTotalCostInr * 0.08 +
      o.interchangeCount * 5;
    return score(a) - score(b);
  })[0];

  const tagMap = new Map<string, MultimodalRankingTag[]>();
  const addTag = (id: string, tag: MultimodalRankingTag) => {
    const curr = tagMap.get(id) ?? [];
    if (!curr.includes(tag)) curr.push(tag);
    tagMap.set(id, curr);
  };

  if (fastest) addTag(fastest.id, 'Fastest');
  if (cheapest) addTag(cheapest.id, 'Cheapest');
  if (leastWalk) addTag(leastWalk.id, 'Least Walking');
  if (fewestIc) addTag(fewestIc.id, 'Fewest Interchanges');
  if (convenient) addTag(convenient.id, 'Most Convenient');

  for (const opt of options) {
    opt.rankingTags = tagMap.get(opt.id) ?? [];
  }
}

export function applyOsrmResultsToOptions(
  options: DoorToDoorJourneyOption[],
  osrmMap: Map<string, OsrmSegmentResult>,
  departureTime: Date = new Date()
): DoorToDoorJourneyOption[] {
  const updated = options.map((opt) => {
    const legs = opt.legs.map((leg) => {
      if (leg.mode === 'metro' || leg.mode === 'interchange' || leg.distanceKm === 0) {
        return leg;
      }
      const profile = leg.mode === 'walk' ? 'foot' : 'driving';
      const key = osrmSegmentKey(profile, leg.fromLatLng, leg.toLatLng);
      const osrm = osrmMap.get(key);
      if (!osrm || osrm.pathCoordinates.length < 2) {
        return leg;
      }

      const waitMin =
        leg.mode === 'walk'
          ? 0
          : opt.modeId === 'direct_cab'
          ? 5
          : leg.mode === 'bus'
          ? leg.id.startsWith('leg-first')
            ? 7
            : 6
          : 4;

      const roadDurationMin = Math.max(1, osrm.durationMinutes);
      const durationMinutes =
        opt.modeId === 'direct_cab'
          ? Math.max(8, roadDurationMin + waitMin)
          : roadDurationMin + waitMin;
      const distanceKm = Math.round(osrm.distanceKm * 100) / 100;

      const estimatedCostInr =
        leg.mode === 'auto'
          ? estimateAutoFareInr(distanceKm)
          : leg.mode === 'cab'
          ? estimateCabFareInr(distanceKm)
          : leg.mode === 'bus'
          ? estimateFeederBusFareInr(distanceKm)
          : 0;

      const modeVerb =
        leg.mode === 'walk'
          ? 'Walk'
          : leg.mode === 'auto'
          ? 'Auto-rickshaw'
          : leg.mode === 'cab'
          ? 'Cab / Ride-hail'
          : 'Feeder Bus';

      const sourceNote = osrm.source === 'osrm' ? ' via OSRM road/foot network' : '';

      return {
        ...leg,
        distanceKm,
        durationMinutes,
        estimatedCostInr,
        pathCoordinates: osrm.pathCoordinates,
        instruction:
          leg.mode === 'walk'
            ? `Walk ${distanceKm.toFixed(2)} km (~${durationMinutes} min${sourceNote}) from ${leg.fromName} to ${leg.toName}.`
            : `${modeVerb} ${distanceKm.toFixed(2)} km (~${durationMinutes} min${sourceNote}${
                waitMin > 0 ? `, incl. ${waitMin} min pickup/wait` : ''
              }) from ${leg.fromName} to ${leg.toName}.`,
      };
    });

    const entryWaitMin = opt.metroRoute ? 3 : 0;
    const totalMinutes =
      entryWaitMin + legs.reduce((acc, l) => acc + l.durationMinutes, 0);
    const totalWalkingKm =
      Math.round(
        legs
          .filter((l) => l.mode === 'walk' || l.mode === 'interchange')
          .reduce((acc, l) => acc + l.distanceKm, 0) * 100
      ) / 100;
    const totalWalkingMinutes = legs
      .filter((l) => l.mode === 'walk' || l.mode === 'interchange')
      .reduce((acc, l) => acc + l.durationMinutes, 0);
    const totalDistanceKm =
      Math.round(legs.reduce((acc, l) => acc + l.distanceKm, 0) * 10) / 10;
    const estimatedFirstLastMileInr = legs.reduce(
      (acc, l) => acc + (l.estimatedCostInr ?? 0),
      0
    );

    return {
      ...opt,
      legs,
      totalMinutes,
      totalWalkingMinutes,
      totalWalkingKm,
      totalDistanceKm,
      estimatedFirstLastMileInr,
      estimatedTotalCostInr: opt.verifiedMetroFareInr + estimatedFirstLastMileInr,
      etaIso: new Date(departureTime.getTime() + totalMinutes * 60_000).toISOString(),
    };
  });

  assignMultimodalRankingTags(updated);
  return updated;
}

