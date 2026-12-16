import {
  LINE_BRANCH_ORDERS,
  LINE_STATION_ORDERS,
  PEDESTRIAN_INTERCHANGES,
  SAME_STATION_INTERCHANGE_NOTES,
} from '../data/dmrcNetwork.ts';
import { calculateFare, haversineDistanceKm } from './fareEngine.ts';
import type {
  AppSettings,
  FareConfig,
  InterchangeInstruction,
  MetroLine,
  MetroStation,
  RouteCategory,
  RouteOption,
  RouteSegment,
  RouteStep,
} from './types.ts';

interface GraphNodeEdge {
  toKey: string;
  toStationId: string;
  toLineId: string;
  minutes: number;
  distanceKm: number;
  isTransfer: boolean;
}

interface PathResult {
  keys: string[];
  totalMinutes: number;
  totalDistanceKm: number;
  transferCount: number;
}

export interface RouteSearchOutput {
  routes: RouteOption[];
  error?: string;
}

function makeKey(stationId: string, lineId: string): string {
  return `${stationId}::${lineId}`;
}

function parseKey(key: string): { stationId: string; lineId: string } {
  const idx = key.indexOf('::');
  return {
    stationId: key.slice(0, idx),
    lineId: key.slice(idx + 2),
  };
}

function buildStateGraph(
  stations: MetroStation[],
  lines: MetroLine[],
  journeyTimeConfig?: AppSettings['journeyTimeConfig']
): {
  adj: Map<string, GraphNodeEdge[]>;
  stationMap: Map<string, MetroStation>;
  lineMap: Map<string, MetroLine>;
  lineOrders: Map<string, string[]>;
  lineBranches: Map<string, string[][]>;
} {
  const stationMap = new Map<string, MetroStation>();
  for (const s of stations) {
    stationMap.set(s.id, s);
  }

  const lineMap = new Map<string, MetroLine>();
  for (const l of lines) {
    lineMap.set(l.id, l);
  }

  // Derive main station sequence per line from stations' sequences array (handles admin-added stations too)
  const lineOrders = new Map<string, string[]>();
  const lineBranches = new Map<string, string[][]>();

  for (const line of lines) {
    const fromStations = stations
      .filter((s) =>
        s.sequences.some(
          (sq) => sq.lineId === line.id && (!sq.branchId || sq.branchId === 'main')
        )
      )
      .sort((a, b) => {
        const orderA =
          a.sequences.find(
            (sq) => sq.lineId === line.id && (!sq.branchId || sq.branchId === 'main')
          )?.order ?? 9999;
        const orderB =
          b.sequences.find(
            (sq) => sq.lineId === line.id && (!sq.branchId || sq.branchId === 'main')
          )?.order ?? 9999;
        return orderA - orderB;
      })
      .map((s) => s.id);

    const fallbackOrder = LINE_STATION_ORDERS[line.id];
    lineOrders.set(
      line.id,
      fromStations.length >= 2 ? fromStations : fallbackOrder ?? fromStations
    );

    const staticBranches = LINE_BRANCH_ORDERS[line.id] ?? line.branchSequences ?? [];
    if (staticBranches.length > 0) {
      lineBranches.set(line.id, staticBranches);
    }
  }

  const adj = new Map<string, GraphNodeEdge[]>();
  const addedTrackEdges = new Set<string>();

  const addEdge = (fromKey: string, edge: GraphNodeEdge) => {
    const list = adj.get(fromKey) ?? [];
    list.push(edge);
    adj.set(fromKey, list);
  };

  const registerTrackSequence = (lineId: string, order: string[]) => {
    const line = lineMap.get(lineId);
    if (!line || line.status === 'maintenance') return;

    for (let i = 0; i < order.length - 1; i++) {
      const aId = order[i];
      const bId = order[i + 1];
      if (aId === bId) continue;

      const canonical = aId < bId ? `${aId}::${bId}::${lineId}` : `${bId}::${aId}::${lineId}`;
      if (addedTrackEdges.has(canonical)) continue;

      const stA = stationMap.get(aId);
      const stB = stationMap.get(bId);
      if (!stA || !stB) continue;
      if (stA.operationalStatus === 'maintenance' || stB.operationalStatus === 'maintenance') {
        continue;
      }

      addedTrackEdges.add(canonical);

      const straightDist = haversineDistanceKm(stA.lat, stA.lng, stB.lat, stB.lng);
      const trackDist = Math.max(0.65, Math.round(straightDist * 1.18 * 100) / 100);
      const isAirport = lineId === 'airport';
      const customSpeed = journeyTimeConfig?.averageTrainSpeedKmh;
      const customDwell = journeyTimeConfig?.stationDwellSeconds;
      const hasCustomTiming =
        journeyTimeConfig &&
        (customSpeed !== 34 || customDwell !== 25);

      const minutes = isAirport
        ? Math.max(2, Math.round((trackDist * 0.9 + 0.6) * 10) / 10)
        : hasCustomTiming && customSpeed && customDwell
        ? Math.max(1.2, Math.round(((trackDist / customSpeed) * 60 + customDwell / 60) * 10) / 10)
        : Math.max(1.5, Math.round((trackDist * 1.85 + 0.55) * 10) / 10);

      const keyA = makeKey(aId, lineId);
      const keyB = makeKey(bId, lineId);

      addEdge(keyA, {
        toKey: keyB,
        toStationId: bId,
        toLineId: lineId,
        minutes,
        distanceKm: trackDist,
        isTransfer: false,
      });
      addEdge(keyB, {
        toKey: keyA,
        toStationId: aId,
        toLineId: lineId,
        minutes,
        distanceKm: trackDist,
        isTransfer: false,
      });
    }
  };

  // 1. Track edges along main lines + branch/ring closures
  for (const [lineId, order] of lineOrders.entries()) {
    registerTrackSequence(lineId, order);
    const branches = lineBranches.get(lineId) ?? [];
    for (const branchOrder of branches) {
      registerTrackSequence(lineId, branchOrder);
    }
  }

  // 2. Same-station line transfers
  const defaultWalk = journeyTimeConfig?.defaultInterchangeWalkMinutes ?? 4;
  for (const st of stations) {
    if (st.operationalStatus === 'maintenance' || st.lines.length < 2) continue;
    const walkMin = st.interchangeWalkMinutes ?? defaultWalk;
    for (let i = 0; i < st.lines.length; i++) {
      for (let j = 0; j < st.lines.length; j++) {
        if (i === j) continue;
        const l1 = st.lines[i];
        const l2 = st.lines[j];
        if (lineMap.get(l1)?.status === 'maintenance' || lineMap.get(l2)?.status === 'maintenance') {
          continue;
        }
        addEdge(makeKey(st.id, l1), {
          toKey: makeKey(st.id, l2),
          toStationId: st.id,
          toLineId: l2,
          minutes: walkMin,
          distanceKm: 0,
          isTransfer: true,
        });
      }
    }
  }

  // 3. Pedestrian / skywalk / street transfers (separate physical stations)
  for (const ped of PEDESTRIAN_INTERCHANGES) {
    const stA = stationMap.get(ped.stationA);
    const stB = stationMap.get(ped.stationB);
    if (!stA || !stB) continue;
    if (stA.operationalStatus === 'maintenance' || stB.operationalStatus === 'maintenance') {
      continue;
    }

    for (const lA of stA.lines) {
      if (lineMap.get(lA)?.status === 'maintenance') continue;
      for (const lB of stB.lines) {
        if (lineMap.get(lB)?.status === 'maintenance') continue;
        addEdge(makeKey(stA.id, lA), {
          toKey: makeKey(stB.id, lB),
          toStationId: stB.id,
          toLineId: lB,
          minutes: ped.walkMinutes,
          distanceKm: 0.25,
          isTransfer: true,
        });
        addEdge(makeKey(stB.id, lB), {
          toKey: makeKey(stA.id, lA),
          toStationId: stA.id,
          toLineId: lA,
          minutes: ped.walkMinutes,
          distanceKm: 0.25,
          isTransfer: true,
        });
      }
    }
  }

  return { adj, stationMap, lineMap, lineOrders, lineBranches };
}

function runDijkstra(
  adj: Map<string, GraphNodeEdge[]>,
  fromStation: MetroStation,
  toStation: MetroStation,
  transferPenaltyCost: number,
  edgePenalties?: Map<string, number>,
  avoidLines?: Set<string>
): PathResult | null {
  const dist = new Map<string, number>();
  const prev = new Map<string, { prevKey: string | null; edge?: GraphNodeEdge }>();
  const visited = new Set<string>();

  const queue: Array<{ key: string; cost: number }> = [];

  for (const lineId of fromStation.lines) {
    if (avoidLines?.has(lineId)) continue;
    const startKey = makeKey(fromStation.id, lineId);
    if (!adj.has(startKey)) continue;
    dist.set(startKey, 0);
    prev.set(startKey, { prevKey: null });
    queue.push({ key: startKey, cost: 0 });
  }

  let bestTargetKey: string | null = null;
  let bestTargetCost = Infinity;

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;
    if (visited.has(current.key)) continue;
    visited.add(current.key);

    const parsed = parseKey(current.key);
    if (parsed.stationId === toStation.id) {
      if (current.cost < bestTargetCost) {
        bestTargetCost = current.cost;
        bestTargetKey = current.key;
      }
      break;
    }

    const neighbors = adj.get(current.key) ?? [];
    for (const edge of neighbors) {
      if (avoidLines?.has(edge.toLineId)) continue;
      const extraEdgePenalty = edgePenalties?.get(`${current.key}->${edge.toKey}`) ?? 0;
      const stepCost =
        edge.minutes +
        (edge.isTransfer ? transferPenaltyCost : 0) +
        extraEdgePenalty;
      const nextCost = current.cost + stepCost;
      const known = dist.get(edge.toKey) ?? Infinity;
      if (nextCost < known) {
        dist.set(edge.toKey, nextCost);
        prev.set(edge.toKey, { prevKey: current.key, edge });
        queue.push({ key: edge.toKey, cost: nextCost });
      }
    }
  }

  if (!bestTargetKey) return null;

  const keys: string[] = [];
  let totalMinutes = 0;
  let totalDistanceKm = 0;
  let transferCount = 0;

  let cursor: string | null = bestTargetKey;
  while (cursor) {
    keys.unshift(cursor);
    const step = prev.get(cursor);
    if (step?.edge) {
      totalMinutes += step.edge.minutes;
      totalDistanceKm += step.edge.distanceKm;
      if (step.edge.isTransfer) transferCount += 1;
    }
    cursor = step?.prevKey ?? null;
  }

  return {
    keys,
    totalMinutes: Math.max(2, Math.round(totalMinutes)),
    totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
    transferCount,
  };
}

function getDirectionTerminal(
  lineId: string,
  stationsOnSegment: MetroStation[],
  lineOrders: Map<string, string[]>,
  lineBranches: Map<string, string[][]>,
  stationMap: Map<string, MetroStation>,
  line: MetroLine
): { en: string; hi: string } {
  const fromId = stationsOnSegment[0]?.id;
  const nextId = stationsOnSegment[1]?.id;
  const endPrevId = stationsOnSegment[stationsOnSegment.length - 2]?.id ?? fromId;
  const endId = stationsOnSegment[stationsOnSegment.length - 1]?.id ?? nextId;

  const branches = lineBranches.get(lineId) ?? [];
  const mainOrder = lineOrders.get(lineId) ?? [];
  const allSequences = [...branches, mainOrder];

  // Check end pair first in branch/ring sequences (accurate for Pink Ring Metro transitions)
  for (const seq of branches) {
    const i1 = seq.indexOf(endPrevId);
    const i2 = seq.indexOf(endId);
    if (i1 !== -1 && i2 !== -1) {
      const terminalId = i2 > i1 ? seq[seq.length - 1] : seq[0];
      const terminalSt = stationMap.get(terminalId);
      if (terminalSt) {
        return {
          en: lineId === 'pink' ? `${terminalSt.name} (Ring)` : terminalSt.name,
          hi: lineId === 'pink' ? `${terminalSt.hindiName} (रिंग)` : terminalSt.hindiName,
        };
      }
    }
  }

  for (const seq of allSequences) {
    const idxFrom = seq.indexOf(fromId);
    const idxNext = seq.indexOf(nextId);
    if (idxFrom !== -1 && idxNext !== -1) {
      const terminalId = idxNext > idxFrom ? seq[seq.length - 1] : seq[0];
      const terminalStation = stationMap.get(terminalId);
      if (terminalStation) {
        return { en: terminalStation.name, hi: terminalStation.hindiName };
      }
    }
  }

  return { en: line.terminals[1], hi: line.terminals[1] };
}

function buildInterchangeDetail(
  exitStation: MetroStation,
  boardStation: MetroStation,
  prevLine: MetroLine,
  nextLine: MetroLine,
  toDirection: string
): InterchangeInstruction {
  const pedMatch = PEDESTRIAN_INTERCHANGES.find(
    (p) =>
      (p.stationA === exitStation.id && p.stationB === boardStation.id) ||
      (p.stationB === exitStation.id && p.stationA === boardStation.id)
  );

  if (pedMatch) {
    return {
      station: exitStation,
      targetStation: boardStation,
      fromLineId: prevLine.id,
      fromLineName: prevLine.name,
      fromLineColor: prevLine.color,
      toLineId: nextLine.id,
      toLineName: nextLine.name,
      toLineColor: nextLine.color,
      toDirection,
      walkMinutes: pedMatch.walkMinutes,
      transferType: pedMatch.transferType,
      paidAreaTransfer: pedMatch.paidAreaTransfer,
      platformInfo: pedMatch.platformInfo,
      instructions: pedMatch.note,
    };
  }

  const sameNote = SAME_STATION_INTERCHANGE_NOTES[boardStation.id];
  const isAirportGate =
    boardStation.id === 'new-delhi' &&
    (prevLine.id === 'airport' || nextLine.id === 'airport');

  return {
    station: exitStation,
    targetStation: boardStation,
    fromLineId: prevLine.id,
    fromLineName: prevLine.name,
    fromLineColor: prevLine.color,
    toLineId: nextLine.id,
    toLineName: nextLine.name,
    toLineColor: nextLine.color,
    toDirection,
    walkMinutes: boardStation.interchangeWalkMinutes ?? 4,
    transferType: sameNote?.transferType ?? 'same-station-concourse',
    paidAreaTransfer: isAirportGate ? false : sameNote?.paidAreaTransfer ?? true,
    platformInfo:
      sameNote?.platformInfo ??
      `${prevLine.name} to ${nextLine.name} concourse at ${boardStation.name}`,
    instructions:
      sameNote?.instructions ??
      `Follow ${nextLine.name} signage inside ${boardStation.name} towards ${toDirection}.`,
  };
}

function hydratePath(
  path: PathResult,
  category: RouteCategory,
  stationMap: Map<string, MetroStation>,
  lineMap: Map<string, MetroLine>,
  lineOrders: Map<string, string[]>,
  lineBranches: Map<string, string[][]>,
  fareConfig: FareConfig,
  isHoliday: boolean
): RouteOption {
  const rawSegments: RouteSegment[] = [];
  const rawInterchanges: Array<{
    afterRawSegIdx: number;
    instruction: InterchangeInstruction;
  }> = [];
  const allStationIds: string[] = [];

  let currentLineId = parseKey(path.keys[0]).lineId;
  let currentStations: MetroStation[] = [];
  let segMinutes = 0;
  let segDistanceKm = 0;

  // Store provisional segment blocks & pending transfers so we can compute next segment direction accurately
  interface PendingTransfer {
    segIndexBefore: number;
    exitStation: MetroStation;
    boardStation: MetroStation;
    fromLine: MetroLine;
    toLine: MetroLine;
  }
  const pendingTransfers: PendingTransfer[] = [];

  for (let i = 0; i < path.keys.length; i++) {
    const { stationId, lineId } = parseKey(path.keys[i]);
    const st = stationMap.get(stationId)!;

    if (i === 0) {
      currentStations.push(st);
      allStationIds.push(st.id);
      continue;
    }

    const prevParsed = parseKey(path.keys[i - 1]);
    const prevSt = stationMap.get(prevParsed.stationId)!;

    if (lineId !== currentLineId) {
      const line = lineMap.get(currentLineId)!;
      if (currentStations.length >= 2) {
        const dir = getDirectionTerminal(
          currentLineId,
          currentStations,
          lineOrders,
          lineBranches,
          stationMap,
          line
        );
        rawSegments.push({
          lineId: line.id,
          lineName: line.name,
          lineHindiName: line.hindiName,
          lineColor: line.color,
          directionTerminal: dir.en,
          directionTerminalHindi: dir.hi,
          fromStation: currentStations[0],
          toStation: currentStations[currentStations.length - 1],
          stations: currentStations,
          stationCount: currentStations.length,
          durationMinutes: Math.max(2, Math.round(segMinutes)),
          distanceKm: Math.round(segDistanceKm * 10) / 10,
        });
      }

      const prevLine = lineMap.get(currentLineId)!;
      const nextLine = lineMap.get(lineId)!;
      pendingTransfers.push({
        segIndexBefore: rawSegments.length - 1,
        exitStation: prevSt,
        boardStation: st,
        fromLine: prevLine,
        toLine: nextLine,
      });

      currentLineId = lineId;
      currentStations = [st];
      if (allStationIds[allStationIds.length - 1] !== st.id) {
        allStationIds.push(st.id);
      }
      segMinutes = 0;
      segDistanceKm = 0;
    } else {
      const straight = haversineDistanceKm(prevSt.lat, prevSt.lng, st.lat, st.lng);
      const trackDist = Math.max(0.65, straight * 1.18);
      const stepMin =
        lineId === 'airport'
          ? Math.max(2, trackDist * 0.9 + 0.6)
          : Math.max(1.5, trackDist * 1.85 + 0.55);

      segDistanceKm += trackDist;
      segMinutes += stepMin;
      currentStations.push(st);
      if (allStationIds[allStationIds.length - 1] !== st.id) {
        allStationIds.push(st.id);
      }
    }
  }

  // Flush final segment if it has >= 2 stations
  if (currentStations.length >= 2) {
    const line = lineMap.get(currentLineId)!;
    const dir = getDirectionTerminal(
      currentLineId,
      currentStations,
      lineOrders,
      lineBranches,
      stationMap,
      line
    );
    rawSegments.push({
      lineId: line.id,
      lineName: line.name,
      lineHindiName: line.hindiName,
      lineColor: line.color,
      directionTerminal: dir.en,
      directionTerminalHindi: dir.hi,
      fromStation: currentStations[0],
      toStation: currentStations[currentStations.length - 1],
      stations: currentStations,
      stationCount: currentStations.length,
      durationMinutes: Math.max(2, Math.round(segMinutes)),
      distanceKm: Math.round(segDistanceKm * 10) / 10,
    });
  }

  // Hydrate interchanges linked to segments
  for (const pt of pendingTransfers) {
    const nextSeg = rawSegments[pt.segIndexBefore + 1];
    const toDirection = nextSeg ? nextSeg.directionTerminal : pt.toLine.terminals[1];
    const instruction = buildInterchangeDetail(
      pt.exitStation,
      pt.boardStation,
      pt.fromLine,
      pt.toLine,
      toDirection
    );
    rawInterchanges.push({
      afterRawSegIdx: pt.segIndexBefore,
      instruction,
    });
  }

  const interchanges = rawInterchanges.map((x) => x.instruction);
  const fromStation = stationMap.get(parseKey(path.keys[0]).stationId)!;
  const toStation = stationMap.get(parseKey(path.keys[path.keys.length - 1]).stationId)!;

  // Build sequential STEP 1..N instructions
  const steps: RouteStep[] = [];
  let stepCounter = 1;

  // Handle opening pedestrian transfer if trip begins with an unpaid walk (e.g. Noida Sec 51 -> Sec 52 -> Rajiv Chowk)
  const openingWalk = rawInterchanges.find((ic) => ic.afterRawSegIdx === -1);
  if (openingWalk) {
    const ic = openingWalk.instruction;
    steps.push({
      stepNumber: stepCounter++,
      type: 'interchange',
      lineId: ic.toLineId,
      lineName: ic.toLineName,
      lineColor: ic.toLineColor,
      title:
        ic.targetStation && ic.targetStation.id !== ic.station.id
          ? `Walk from ${ic.station.name} to ${ic.targetStation.name}`
          : `Transfer at ${ic.station.name}`,
      description: `${ic.paidAreaTransfer ? 'Paid-area transfer' : 'Unpaid-area transfer'} · ${ic.instructions} (~${ic.walkMinutes} min walk)`,
      paidAreaTransfer: ic.paidAreaTransfer,
      walkMinutes: ic.walkMinutes,
    });
  }

  rawSegments.forEach((seg, segIdx) => {
    steps.push({
      stepNumber: stepCounter++,
      type: 'board',
      lineId: seg.lineId,
      lineName: seg.lineName,
      lineColor: seg.lineColor,
      title: `Board ${seg.lineName} at ${seg.fromStation.name}`,
      description: `Catch train towards ${seg.directionTerminal}`,
    });

    const stops = Math.max(1, seg.stationCount - 1);
    steps.push({
      stepNumber: stepCounter++,
      type: 'ride',
      lineId: seg.lineId,
      lineName: seg.lineName,
      lineColor: seg.lineColor,
      title: `Travel ${stops} stop${stops === 1 ? '' : 's'} to ${seg.toStation.name}`,
      description: `Pass through ${seg.stations.map((s) => s.name).join(' → ')} (~${seg.durationMinutes} min · ${seg.distanceKm} km)`,
      stationsPassed: seg.stations,
    });

    const trailingTransfers = rawInterchanges.filter((ic) => ic.afterRawSegIdx === segIdx);
    for (const tr of trailingTransfers) {
      const ic = tr.instruction;
      const isCrossStation =
        ic.targetStation && ic.targetStation.id !== ic.station.id;
      steps.push({
        stepNumber: stepCounter++,
        type: 'interchange',
        lineId: ic.toLineId,
        lineName: ic.toLineName,
        lineColor: ic.toLineColor,
        title: isCrossStation
          ? `Interchange: ${ic.station.name} → ${ic.targetStation!.name}`
          : `Interchange at ${ic.station.name}`,
        description: `${
          ic.paidAreaTransfer ? 'Paid-area transfer' : 'Unpaid-area transfer (exit fare gates)'
        } · Change from ${ic.fromLineName} to ${ic.toLineName} towards ${ic.toDirection} (~${ic.walkMinutes} min walk). ${ic.platformInfo}`,
        paidAreaTransfer: ic.paidAreaTransfer,
        walkMinutes: ic.walkMinutes,
      });
    }
  });

  const lastSeg = rawSegments[rawSegments.length - 1];
  steps.push({
    stepNumber: stepCounter,
    type: 'arrive',
    lineId: lastSeg?.lineId ?? lineMap.get(currentLineId)?.id ?? 'blue',
    lineName: lastSeg?.lineName ?? lineMap.get(currentLineId)?.name ?? 'Metro',
    lineColor: lastSeg?.lineColor ?? lineMap.get(currentLineId)?.color ?? '#2563EB',
    title: `Arrive at ${toStation.name}`,
    description: `Destination reached · Total ${allStationIds.length} stations, est. ${path.totalMinutes} min`,
  });

  const linesUsed = Array.from(new Set(rawSegments.map((s) => s.lineId)));
  const fare = calculateFare(
    path.totalDistanceKm,
    linesUsed.length > 0 ? linesUsed : [currentLineId],
    fareConfig,
    { isHoliday }
  );

  return {
    id: `${category}-${linesUsed.join('-') || currentLineId}-${allStationIds.length}`,
    category,
    fromStation,
    toStation,
    segments: rawSegments,
    interchanges,
    steps,
    interchangeCount: interchanges.length,
    totalStations: allStationIds.length,
    totalMinutes: path.totalMinutes,
    totalDistanceKm: path.totalDistanceKm,
    fare,
    allStationIds,
  };
}

export function findMetroRoutes(
  fromStationId: string,
  toStationId: string,
  stations: MetroStation[],
  lines: MetroLine[],
  fareConfig: FareConfig,
  options?: { isHoliday?: boolean; journeyTimeConfig?: AppSettings['journeyTimeConfig'] }
): RouteSearchOutput {
  if (!fromStationId || !toStationId) {
    return {
      routes: [],
      error: 'Please select both source and destination stations.',
    };
  }

  if (fromStationId === toStationId) {
    return {
      routes: [],
      error: 'Source and destination stations cannot be the same.',
    };
  }

  const { adj, stationMap, lineMap, lineOrders, lineBranches } = buildStateGraph(
    stations,
    lines,
    options?.journeyTimeConfig
  );
  const fromStation = stationMap.get(fromStationId);
  const toStation = stationMap.get(toStationId);

  if (!fromStation || !toStation) {
    return {
      routes: [],
      error: 'One or more selected stations could not be found in the operational network.',
    };
  }

  const fromHasActiveLine = fromStation.lines.some(
    (lid) => lineMap.get(lid)?.status !== 'maintenance'
  );
  const toHasActiveLine = toStation.lines.some(
    (lid) => lineMap.get(lid)?.status !== 'maintenance'
  );
  if (!fromHasActiveLine || !toHasActiveLine) {
    return {
      routes: [],
      error: 'Selected corridor is currently under maintenance and has no active train service.',
    };
  }

  const isHoliday = options?.isHoliday ?? false;
  const candidates: Array<{ category: RouteCategory; path: PathResult }> = [];

  // 1. Recommended (balanced comfort penalty: +7 min per transfer)
  const recPath = runDijkstra(adj, fromStation, toStation, 7);
  if (recPath) candidates.push({ category: 'recommended', path: recPath });

  // 2. Fastest (pure travel + walk minutes)
  const fastPath = runDijkstra(adj, fromStation, toStation, 0);
  if (fastPath) candidates.push({ category: 'fastest', path: fastPath });

  // 3. Fewest Interchanges (strictly minimizes transfers)
  const fewestPath = runDijkstra(adj, fromStation, toStation, 10000);
  if (fewestPath) candidates.push({ category: 'fewest_interchanges', path: fewestPath });

  // 4. Alternatives via penalizing middle segments or avoiding an intermediate corridor
  if (recPath && recPath.keys.length > 4) {
    const penalties = new Map<string, number>();
    const midIdx = Math.floor(recPath.keys.length / 2);
    for (
      let i = Math.max(1, midIdx - 2);
      i < Math.min(recPath.keys.length - 1, midIdx + 3);
      i++
    ) {
      penalties.set(`${recPath.keys[i - 1]}->${recPath.keys[i]}`, 18);
    }
    const alt1 = runDijkstra(adj, fromStation, toStation, 6, penalties);
    if (alt1) candidates.push({ category: 'alternative', path: alt1 });

    const recLines = Array.from(new Set(recPath.keys.map((k) => parseKey(k).lineId)));
    if (recLines.length >= 2) {
      for (const lineToAvoid of recLines) {
        if (
          fromStation.lines.every((l) => l === lineToAvoid) ||
          toStation.lines.every((l) => l === lineToAvoid)
        ) {
          continue;
        }
        const alt2 = runDijkstra(
          adj,
          fromStation,
          toStation,
          6,
          undefined,
          new Set([lineToAvoid])
        );
        if (alt2) {
          candidates.push({ category: 'alternative', path: alt2 });
          break;
        }
      }
    }
  }

  if (candidates.length === 0) {
    return {
      routes: [],
      error: 'No operational route found between these stations right now.',
    };
  }

  const uniqueRoutes: RouteOption[] = [];
  const seenSignatures = new Set<string>();

  for (const cand of candidates) {
    const hydrated = hydratePath(
      cand.path,
      cand.category,
      stationMap,
      lineMap,
      lineOrders,
      lineBranches,
      fareConfig,
      isHoliday
    );
    if (hydrated.segments.length === 0 && hydrated.interchanges.length === 0) continue;
    const sig =
      hydrated.segments.length > 0
        ? hydrated.segments
            .map((s) => `${s.lineId}:${s.fromStation.id}->${s.toStation.id}`)
            .join('|')
        : hydrated.allStationIds.join('->');
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);
    uniqueRoutes.push(hydrated);
  }

  if (uniqueRoutes.length === 0) {
    return {
      routes: [],
      error: 'No operational route found between these stations right now.',
    };
  }

  return { routes: uniqueRoutes.slice(0, 4) };
}
