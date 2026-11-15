import type { MetroLine, MetroStation } from './types.ts';
import { haversineDistanceKm } from './fareEngine.ts';

export interface StationSearchMatch {
  station: MetroStation;
  score: number;
  matchReason: 'exact' | 'prefix' | 'substring' | 'hindi' | 'alias' | 'interchange' | 'line';
}

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\bsec\b/g, 'sector')
    .replace(/\bstn\b/g, 'station')
    .replace(/[.\-_,()/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactText(text: string): string {
  return normalizeSearchText(text).replace(/\s+/g, '');
}

export function searchStations(
  rawQuery: string,
  stations: MetroStation[],
  lines: MetroLine[],
  limit = 12
): StationSearchMatch[] {
  const query = rawQuery.trim().toLowerCase();
  const normQuery = normalizeSearchText(rawQuery);
  const compQuery = compactText(rawQuery);

  if (!query || !normQuery) {
    // Return major interchange hubs first when query is empty
    return stations
      .filter((s) => s.isInterchange)
      .sort((a, b) => b.lines.length - a.lines.length || a.name.localeCompare(b.name))
      .slice(0, limit)
      .map((station) => ({
        station,
        score: 50 + station.lines.length * 10,
        matchReason: 'interchange' as const,
      }));
  }

  const lineNameById = new Map<string, string>();
  for (const line of lines) {
    lineNameById.set(
      line.id,
      normalizeSearchText(`${line.name} ${line.hindiName} ${line.code}`)
    );
  }

  const matches: StationSearchMatch[] = [];

  for (const station of stations) {
    const enName = station.name.toLowerCase();
    const normName = normalizeSearchText(station.name);
    const compName = compactText(station.name);
    const hiName = station.hindiName.toLowerCase();
    const aliases = station.aliases.map((a) => a.toLowerCase());
    const normAliases = station.aliases.map((a) => normalizeSearchText(a));
    const landmarks = station.nearbyLandmarks.map((l) => normalizeSearchText(l));

    let score = 0;
    let matchReason: StationSearchMatch['matchReason'] | null = null;

    if (enName === query || normName === normQuery || hiName === query) {
      score = 1000;
      matchReason = hiName === query ? 'hindi' : 'exact';
    } else if (enName.startsWith(query) || normName.startsWith(normQuery)) {
      score = 800;
      matchReason = 'prefix';
    } else if (
      enName.split(/[\s-]+/).some((w) => w.startsWith(query)) ||
      normName.split(/\s+/).some((w) => w.startsWith(normQuery))
    ) {
      score = 700;
      matchReason = 'prefix';
    } else if (aliases.some((a) => a === query) || normAliases.some((a) => a === normQuery)) {
      score = 750;
      matchReason = 'alias';
    } else if (
      aliases.some((a) => a.includes(query)) ||
      normAliases.some((a) => a.includes(normQuery))
    ) {
      score = 620;
      matchReason = 'alias';
    } else if (hiName.includes(query)) {
      score = 600;
      matchReason = 'hindi';
    } else if (enName.includes(query) || normName.includes(normQuery)) {
      score = 520;
      matchReason = 'substring';
    } else if (compQuery.length >= 3 && compName.includes(compQuery)) {
      score = 480;
      matchReason = 'substring';
    } else if (landmarks.some((l) => l.includes(normQuery))) {
      score = 420;
      matchReason = 'alias';
    } else if (
      station.lines.some((lid) => (lineNameById.get(lid) ?? '').includes(normQuery))
    ) {
      score = 300;
      matchReason = 'line';
    }

    if (matchReason) {
      if (station.isInterchange) {
        score += 35 + station.lines.length * 5;
      }
      matches.push({ station, score, matchReason });
    }
  }

  return matches
    .sort((a, b) => b.score - a.score || a.station.name.localeCompare(b.station.name))
    .slice(0, limit);
}

export interface NearbyStationResult {
  station: MetroStation;
  distanceKm: number;
}

export function findNearestStations(
  lat: number,
  lng: number,
  stations: MetroStation[],
  limit = 6
): NearbyStationResult[] {
  return stations
    .map((station) => ({
      station,
      distanceKm:
        Math.round(haversineDistanceKm(lat, lng, station.lat, station.lng) * 100) / 100,
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
