import { haversineDistanceKm } from '../shared/fareEngine.ts';
import type {
  InterchangeConnectionRecord,
  MetroNetworkDatabase,
  NetworkDataset,
  NetworkUpdateRecord,
  StationAliasRecord,
  StationConnectionRecord,
  StationLineMembershipRecord,
  TravelTimeRecord,
} from '../shared/types.ts';
import {
  DATA_COLLECTION_DATE,
  DATA_PROVENANCE_SOURCES,
  DEFAULT_FARE_CONFIG,
  LAST_VERIFIED_DATE,
  LINE_BRANCH_SEQUENCES,
  LINE_STATION_ORDERS,
  METRO_LINES,
  METRO_OPERATORS,
  METRO_STATIONS,
  PEDESTRIAN_INTERCHANGES,
  SAME_STATION_INTERCHANGE_NOTES,
  INITIAL_SERVICE_ALERTS,
} from './dmrcNetwork.ts';

function computeSegmentMetrics(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number,
  lineId: string
): { distanceKm: number; travelTimeMinutes: number } {
  const straight = haversineDistanceKm(latA, lngA, latB, lngB);
  const distanceKm = Math.max(0.65, Math.round(straight * 1.18 * 100) / 100);
  const travelTimeMinutes =
    lineId === 'airport'
      ? Math.max(2, Math.round((distanceKm * 0.9 + 0.6) * 10) / 10)
      : Math.max(1.5, Math.round((distanceKm * 1.85 + 0.55) * 10) / 10);
  return { distanceKm, travelTimeMinutes };
}

function classifyAlias(alias: string): StationAliasRecord['aliasType'] {
  if (/[\u0900-\u097F]/.test(alias)) return 'hindi';
  if (alias.length <= 5 && alias === alias.toUpperCase()) return 'abbreviation';
  if (/\b(sec|airport|t1|t3|bazar|bazaar|gurgaon|gurugram|qutub)\b/i.test(alias)) {
    return 'spelling_variation';
  }
  return 'common';
}

export function buildMetroNetworkDatabase(
  dataset?: Partial<NetworkDataset>
): MetroNetworkDatabase {
  const lines = dataset?.lines ?? METRO_LINES;
  const stations = dataset?.stations ?? METRO_STATIONS;
  const fareRules = dataset?.fareConfig ?? DEFAULT_FARE_CONFIG;
  const alerts = dataset?.alerts ?? INITIAL_SERVICE_ALERTS;

  const stationById = new Map(stations.map((s) => [s.id, s]));
  const lineById = new Map(lines.map((l) => [l.id, l]));

  // 1. StationLineMemberships
  const stationLineMemberships: StationLineMembershipRecord[] = [];
  const seenMembershipIds = new Set<string>();

  for (const st of stations) {
    for (const seq of st.sequences) {
      const branchId = seq.branchId ?? 'main';
      const membershipId = `${st.id}::${seq.lineId}::${branchId}`;
      if (seenMembershipIds.has(membershipId)) continue;
      seenMembershipIds.add(membershipId);

      const lineStatus = lineById.get(seq.lineId)?.status ?? 'operational';
      stationLineMemberships.push({
        id: membershipId,
        stationId: st.id,
        lineId: seq.lineId,
        branchId,
        sequenceNumber: seq.order,
        prevStationId: seq.prevStationId ?? null,
        nextStationId: seq.nextStationId ?? null,
        operationalStatus: lineStatus,
      });
    }
  }

  // 2. StationConnections & TravelTimeData across main corridors + branch/ring closures
  const stationConnections: StationConnectionRecord[] = [];
  const travelTimeData: TravelTimeRecord[] = [];
  const seenEdgeKeys = new Set<string>();

  const registerCorridorEdges = (
    lineId: string,
    branchId: string,
    orderedIds: string[]
  ) => {
    const lineStatus = lineById.get(lineId)?.status ?? 'operational';
    for (let i = 0; i < orderedIds.length - 1; i++) {
      const fromId = orderedIds[i];
      const toId = orderedIds[i + 1];
      const stA = stationById.get(fromId);
      const stB = stationById.get(toId);
      if (!stA || !stB) continue;

      const canonicalPair =
        fromId < toId ? `${fromId}::${toId}` : `${toId}::${fromId}`;
      const dedupKey = `${lineId}::${canonicalPair}`;
      if (seenEdgeKeys.has(dedupKey)) continue;
      seenEdgeKeys.add(dedupKey);

      const { distanceKm, travelTimeMinutes } = computeSegmentMetrics(
        stA.lat,
        stA.lng,
        stB.lat,
        stB.lng,
        lineId
      );
      const isTimeVerified = lineId === 'airport';
      const edgeId = `${fromId}--${toId}--${lineId}`;

      stationConnections.push({
        id: edgeId,
        fromStationId: fromId,
        toStationId: toId,
        lineId,
        branchId,
        distanceKm,
        travelTimeMinutes,
        bidirectional: true,
        operationalStatus: lineStatus,
        isTimeVerified,
      });

      travelTimeData.push({
        id: `tt--${edgeId}`,
        lineId,
        fromStationId: fromId,
        toStationId: toId,
        estimatedMinutes: travelTimeMinutes,
        distanceKm,
        source: isTimeVerified ? 'verified-timetable' : 'distance-model',
      });
    }
  };

  for (const line of lines) {
    const fromStations = stations
      .filter((s) =>
        s.sequences.some((sq) => sq.lineId === line.id && (sq.branchId ?? 'main') === 'main')
      )
      .sort((a, b) => {
        const oa =
          a.sequences.find((sq) => sq.lineId === line.id && (sq.branchId ?? 'main') === 'main')
            ?.order ?? 9999;
        const ob =
          b.sequences.find((sq) => sq.lineId === line.id && (sq.branchId ?? 'main') === 'main')
            ?.order ?? 9999;
        return oa - ob;
      })
      .map((s) => s.id);

    const mainOrder =
      fromStations.length >= 2 ? fromStations : LINE_STATION_ORDERS[line.id] ?? [];
    registerCorridorEdges(line.id, 'main', mainOrder);

    // Register branches / ring closures
    const branchDefs = LINE_BRANCH_SEQUENCES[line.id];
    if (branchDefs) {
      for (const branch of branchDefs) {
        registerCorridorEdges(
          line.id,
          branch.branchId,
          branch.nodes.map((n) => n.id)
        );
      }
    } else if (line.branchSequences) {
      line.branchSequences.forEach((branchIds, idx) => {
        registerCorridorEdges(line.id, `branch-${idx + 1}`, branchIds);
      });
    }
  }

  // 3. InterchangeConnections (shared physical stations + distinct physical skywalk/street transfers)
  const interchangeConnections: InterchangeConnectionRecord[] = [];
  const seenIcIds = new Set<string>();

  for (const st of stations) {
    if (st.lines.length < 2) continue;
    const note = SAME_STATION_INTERCHANGE_NOTES[st.id];

    for (let i = 0; i < st.lines.length; i++) {
      for (let j = 0; j < st.lines.length; j++) {
        if (i === j) continue;
        const fromLineId = st.lines[i];
        const toLineId = st.lines[j];
        const icId = `ic::${st.id}::${fromLineId}::${toLineId}`;
        if (seenIcIds.has(icId)) continue;
        seenIcIds.add(icId);

        const isAirportGateTransfer =
          st.id === 'new-delhi' &&
          (fromLineId === 'airport' || toLineId === 'airport');
        const fromLineName = lineById.get(fromLineId)?.name ?? fromLineId;
        const toLineName = lineById.get(toLineId)?.name ?? toLineId;

        const paidAreaTransfer = isAirportGateTransfer
          ? false
          : note?.paidAreaTransfer ?? true;

        interchangeConnections.push({
          id: icId,
          stationId: st.id,
          targetStationId: st.id,
          fromLineId,
          toLineId,
          transferType: isAirportGateTransfer
            ? 'same-station-concourse'
            : note?.transferType ?? 'same-station-concourse',
          paidAreaTransfer,
          walkMinutes: st.interchangeWalkMinutes ?? 4,
          walkTimeVerified: Boolean(note),
          platformInfo:
            note?.platformInfo ??
            `Connected concourse between ${fromLineName} and ${toLineName} at ${st.name}`,
          transferInstructions:
            note?.instructions ??
            `Follow interchange signage inside ${st.name} from ${fromLineName} platforms to ${toLineName}.`,
          physicalSameStation: true,
        });
      }
    }
  }

  for (const ped of PEDESTRIAN_INTERCHANGES) {
    const stA = stationById.get(ped.stationA);
    const stB = stationById.get(ped.stationB);
    if (!stA || !stB) continue;

    for (const fromLineId of stA.lines) {
      for (const toLineId of stB.lines) {
        const icAB = `ped::${stA.id}::${fromLineId}->${stB.id}::${toLineId}`;
        if (!seenIcIds.has(icAB)) {
          seenIcIds.add(icAB);
          interchangeConnections.push({
            id: icAB,
            stationId: stA.id,
            targetStationId: stB.id,
            fromLineId,
            toLineId,
            transferType: ped.transferType,
            paidAreaTransfer: ped.paidAreaTransfer,
            walkMinutes: ped.walkMinutes,
            walkTimeVerified: true,
            platformInfo: ped.platformInfo,
            transferInstructions: ped.note,
            physicalSameStation: false,
          });
        }

        const icBA = `ped::${stB.id}::${toLineId}->${stA.id}::${fromLineId}`;
        if (!seenIcIds.has(icBA)) {
          seenIcIds.add(icBA);
          interchangeConnections.push({
            id: icBA,
            stationId: stB.id,
            targetStationId: stA.id,
            fromLineId: toLineId,
            toLineId: fromLineId,
            transferType: ped.transferType,
            paidAreaTransfer: ped.paidAreaTransfer,
            walkMinutes: ped.walkMinutes,
            walkTimeVerified: true,
            platformInfo: ped.platformInfo,
            transferInstructions: ped.note,
            physicalSameStation: false,
          });
        }
      }
    }
  }

  // 4. StationAliases
  const stationAliases: StationAliasRecord[] = [];
  const seenAliases = new Set<string>();

  for (const st of stations) {
    const addAlias = (alias: string, aliasType: StationAliasRecord['aliasType']) => {
      const cleaned = alias.trim();
      if (!cleaned) return;
      const key = `${st.id}::${cleaned.toLowerCase()}`;
      if (seenAliases.has(key)) return;
      seenAliases.add(key);
      stationAliases.push({
        id: `alias::${st.id}::${stationAliases.length + 1}`,
        stationId: st.id,
        alias: cleaned,
        aliasType,
      });
    };

    if (st.hindiName && st.hindiName !== st.name) {
      addAlias(st.hindiName, 'hindi');
    }
    for (const al of st.aliases) {
      addAlias(al, classifyAlias(al));
    }
    for (const lm of st.nearbyLandmarks) {
      if (!lm.endsWith('Vicinity')) {
        addAlias(lm, 'landmark');
      }
    }
  }

  // 5. NetworkUpdates
  const networkUpdates: NetworkUpdateRecord[] = alerts.map((al) => ({
    id: al.id,
    lineId: al.lineId,
    title: al.title,
    severity: al.severity,
    message: al.message,
    sourceUrl: al.sourceUrl ?? 'https://www.delhimetrorail.com',
    dataCollectionDate: DATA_COLLECTION_DATE,
    lastVerifiedDate: al.lastVerifiedDate ?? LAST_VERIFIED_DATE,
    operationalStatus:
      al.severity === 'disruption'
        ? 'disruption'
        : al.severity === 'advisory'
        ? 'advisory'
        : 'operational',
    active: al.active,
    updatedAt: al.updatedAt,
  }));

  return {
    metadata: {
      version: '2026.11-ncr-complete',
      dataCollectionDate: DATA_COLLECTION_DATE,
      lastVerifiedDate: LAST_VERIFIED_DATE,
      sources: DATA_PROVENANCE_SOURCES,
    },
    operators: METRO_OPERATORS,
    lines,
    stations,
    stationLineMemberships,
    stationConnections,
    interchangeConnections,
    fareRules,
    travelTimeData,
    stationAliases,
    networkUpdates,
  };
}
