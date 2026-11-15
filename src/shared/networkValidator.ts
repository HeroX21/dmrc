import type { MetroNetworkDatabase } from './types.ts';

export interface NetworkValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    operatorsCount: number;
    linesCount: number;
    stationsCount: number;
    membershipsCount: number;
    connectionsCount: number;
    interchangeLinksCount: number;
    aliasesCount: number;
    unpaidTransfersCount: number;
    reachableFromHubCount: number;
    unreachableStations: string[];
    stationsMissingPrevNextSymmetry: number;
  };
}

const EXPECTED_SEPARATE_PHYSICAL_PAIRS: Array<[string, string]> = [
  ['pitampura', 'madhuban-chowk'],
  ['dhaula-kuan', 'durgabai-deshmukh-south-campus'],
  ['noida-sector-52', 'noida-sector-51'],
];

export function validateMetroNetworkDatabase(
  db: MetroNetworkDatabase
): NetworkValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const operatorIds = new Set(db.operators.map((op) => op.id));
  const lineMap = new Map(db.lines.map((l) => [l.id, l]));
  const stationMap = new Map(db.stations.map((s) => [s.id, s]));

  // 1. Check duplicate station IDs and coordinate bounds
  if (stationMap.size !== db.stations.length) {
    errors.push(
      `Duplicate station IDs detected: ${db.stations.length} records vs ${stationMap.size} unique IDs.`
    );
  }

  for (const line of db.lines) {
    if (!operatorIds.has(line.operator)) {
      errors.push(`Line "${line.id}" references unknown operator "${line.operator}".`);
    }
    if (!line.terminals || line.terminals.length !== 2) {
      errors.push(`Line "${line.id}" must define exactly 2 terminal stations.`);
    }
  }

  // 2. Validate station fields, coordinates, and sequence links
  for (const st of db.stations) {
    if (!st.name.trim()) errors.push(`Station "${st.id}" is missing English name.`);
    if (st.lines.length === 0) errors.push(`Station "${st.id}" has zero metro lines.`);
    if (st.lat < 28.0 || st.lat > 29.2 || st.lng < 76.5 || st.lng > 78.0) {
      errors.push(`Station "${st.id}" coordinates (${st.lat}, ${st.lng}) outside Delhi NCR bounds.`);
    }
    if (st.schematicX < 0 || st.schematicX > 1650 || st.schematicY < 0 || st.schematicY > 1130) {
      warnings.push(
        `Station "${st.id}" schematic (${st.schematicX}, ${st.schematicY}) nears SVG viewport edge.`
      );
    }
    if (!st.scheduleVerified) {
      // Informational transparency tracking; not an integrity error
    }
    for (const lid of st.lines) {
      if (!lineMap.has(lid)) {
        errors.push(`Station "${st.id}" references missing line "${lid}".`);
      }
    }
  }

  // 3. Validate StationLineMemberships & prev/next link symmetry per (lineId, branchId)
  const membershipsByBranch = new Map<string, typeof db.stationLineMemberships>();
  for (const m of db.stationLineMemberships) {
    if (!stationMap.has(m.stationId)) {
      errors.push(`Membership "${m.id}" references unknown station "${m.stationId}".`);
    }
    if (!lineMap.has(m.lineId)) {
      errors.push(`Membership "${m.id}" references unknown line "${m.lineId}".`);
    }
    const branchKey = `${m.lineId}::${m.branchId}`;
    const list = membershipsByBranch.get(branchKey) ?? [];
    list.push(m);
    membershipsByBranch.set(branchKey, list);
  }

  let symmetryErrors = 0;
  for (const [branchKey, members] of membershipsByBranch.entries()) {
    const sorted = [...members].sort((a, b) => a.sequenceNumber - b.sequenceNumber);
    if (sorted.length < 2) {
      errors.push(`Branch "${branchKey}" has fewer than 2 ordered stations.`);
      continue;
    }

    for (let i = 0; i < sorted.length; i++) {
      const curr = sorted[i];
      const expectedPrev = i > 0 ? sorted[i - 1].stationId : null;
      const expectedNext = i < sorted.length - 1 ? sorted[i + 1].stationId : null;
      if (curr.prevStationId !== expectedPrev || curr.nextStationId !== expectedNext) {
        symmetryErrors += 1;
        errors.push(
          `Broken prev/next link in "${branchKey}" at "${curr.stationId}": got (${curr.prevStationId}, ${curr.nextStationId}), expected (${expectedPrev}, ${expectedNext}).`
        );
      }
    }
  }

  // 4. Validate StationConnections
  for (const conn of db.stationConnections) {
    if (!stationMap.has(conn.fromStationId) || !stationMap.has(conn.toStationId)) {
      errors.push(`Connection "${conn.id}" has invalid station endpoint.`);
    }
    if (conn.fromStationId === conn.toStationId) {
      errors.push(`Self-loop connection "${conn.id}" is invalid.`);
    }
    if (conn.distanceKm <= 0 || conn.travelTimeMinutes <= 0) {
      errors.push(`Connection "${conn.id}" must have positive distance and travel time.`);
    }
    if (!lineMap.has(conn.lineId)) {
      errors.push(`Connection "${conn.id}" references unknown line "${conn.lineId}".`);
    }
  }

  // 5. Validate InterchangeConnections & separate physical stations requirement
  let unpaidTransfersCount = 0;
  for (const ic of db.interchangeConnections) {
    if (!stationMap.has(ic.stationId) || !stationMap.has(ic.targetStationId)) {
      errors.push(`Interchange "${ic.id}" references missing station.`);
    }
    if (!lineMap.has(ic.fromLineId) || !lineMap.has(ic.toLineId)) {
      errors.push(`Interchange "${ic.id}" references missing line.`);
    }
    if (ic.physicalSameStation && ic.stationId !== ic.targetStationId) {
      errors.push(`Interchange "${ic.id}" marked physicalSameStation with distinct IDs.`);
    }
    if (!ic.paidAreaTransfer) {
      unpaidTransfersCount += 1;
    }
  }

  for (const [idA, idB] of EXPECTED_SEPARATE_PHYSICAL_PAIRS) {
    if (!stationMap.has(idA) || !stationMap.has(idB)) {
      errors.push(`Expected separate physical station pair "${idA}" <-> "${idB}" missing.`);
    } else {
      const hasPedLink = db.interchangeConnections.some(
        (ic) =>
          !ic.physicalSameStation &&
          ((ic.stationId === idA && ic.targetStationId === idB) ||
            (ic.stationId === idB && ic.targetStationId === idA))
      );
      if (!hasPedLink) {
        errors.push(
          `Missing explicit pedestrian interchange record between separate physical stations "${idA}" and "${idB}".`
        );
      }
    }
  }

  // 6. Verify required networks & Aqua Line completeness (21 stations)
  const aquaCount = db.stations.filter((s) => s.lines.includes('aqua')).length;
  if (aquaCount !== 21) {
    errors.push(`NMRC Aqua Line must have 21 verified operational stations, found ${aquaCount}.`);
  }

  const pinkStationsCount = db.stations.filter((s) => s.lines.includes('pink')).length;
  if (pinkStationsCount < 45) {
    errors.push(
      `Pink Line Ring Metro must include core + northern ring closure stations (>=45), found ${pinkStationsCount}.`
    );
  }

  // 7. Full NCR Graph Connectivity BFS (all operational lines + interchanges)
  const graphAdj = new Map<string, Set<string>>();
  const addUndirected = (a: string, b: string) => {
    const sA = graphAdj.get(a) ?? new Set<string>();
    sA.add(b);
    graphAdj.set(a, sA);
    const sB = graphAdj.get(b) ?? new Set<string>();
    sB.add(a);
    graphAdj.set(b, sB);
  };

  for (const conn of db.stationConnections) {
    if (conn.operationalStatus === 'maintenance') continue;
    addUndirected(conn.fromStationId, conn.toStationId);
  }
  for (const ic of db.interchangeConnections) {
    if (ic.stationId !== ic.targetStationId) {
      addUndirected(ic.stationId, ic.targetStationId);
    }
  }

  const visited = new Set<string>();
  const seed = stationMap.has('rajiv-chowk') ? 'rajiv-chowk' : db.stations[0]?.id;
  if (seed) {
    const queue = [seed];
    visited.add(seed);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const next of graphAdj.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
  }

  const unreachableStations = db.stations
    .filter((s) => !visited.has(s.id))
    .map((s) => s.id);
  if (unreachableStations.length > 0) {
    errors.push(
      `Disconnected station(s) unreachable from central hub: ${unreachableStations.join(', ')}`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      operatorsCount: db.operators.length,
      linesCount: db.lines.length,
      stationsCount: db.stations.length,
      membershipsCount: db.stationLineMemberships.length,
      connectionsCount: db.stationConnections.length,
      interchangeLinksCount: db.interchangeConnections.length,
      aliasesCount: db.stationAliases.length,
      unpaidTransfersCount,
      reachableFromHubCount: visited.size,
      unreachableStations,
      stationsMissingPrevNextSymmetry: symmetryErrors,
    },
  };
}
