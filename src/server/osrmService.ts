import { haversineDistanceKm } from '../shared/fareEngine.ts';
import {
  applyOsrmResultsToOptions,
  osrmSegmentKey,
  type OsrmSegmentResult,
} from '../shared/multimodalEngine.ts';
import type { DoorToDoorJourneyOption } from '../shared/types.ts';

interface CachedOsrmEntry {
  expiresAt: number;
  result: OsrmSegmentResult;
}

const osrmCache = new Map<string, CachedOsrmEntry>();
const OSRM_CACHE_TTL_MS = 15 * 60 * 1000;
const OSRM_DEFAULT_BASE_URL = 'https://router.project-osrm.org';

/**
 * Converts OSRM GeoJSON LineString coordinates ([lng, lat]) into Leaflet LatLng pairs ([lat, lng]).
 */
export function decodeOsrmGeoJsonCoordinates(
  rawCoords: Array<[number, number]> | Array<number[]> | undefined
): [number, number][] {
  if (!Array.isArray(rawCoords)) return [];
  const points: [number, number][] = [];
  for (const coord of rawCoords) {
    if (!Array.isArray(coord) || coord.length < 2) continue;
    const lng = Number(coord[0]);
    const lat = Number(coord[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      points.push([lat, lng]);
    }
  }
  return points;
}

export async function routeOsrmSegment(params: {
  profile: 'foot' | 'driving';
  fromLatLng: [number, number];
  toLatLng: [number, number];
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}): Promise<OsrmSegmentResult> {
  const {
    profile,
    fromLatLng,
    toLatLng,
    fetchImpl = fetch,
    baseUrl = process.env.OSRM_BASE_URL?.trim() || OSRM_DEFAULT_BASE_URL,
  } = params;

  const [lat1, lng1] = fromLatLng;
  const [lat2, lng2] = toLatLng;

  const straightKm = haversineDistanceKm(lat1, lng1, lat2, lng2);
  if (straightKm < 0.05) {
    return {
      distanceKm: 0,
      durationMinutes: 0,
      pathCoordinates: [fromLatLng, toLatLng],
      source: 'fallback',
    };
  }

  const cacheKey = osrmSegmentKey(profile, fromLatLng, toLatLng);
  const cached = osrmCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  const fallbackFactor = profile === 'foot' ? 1.28 : 1.32;
  const fallbackSpeedKmh = profile === 'foot' ? 4.6 : 24;
  const fallbackDistKm = Math.round(straightKm * fallbackFactor * 100) / 100;
  const fallbackResult: OsrmSegmentResult = {
    distanceKm: fallbackDistKm,
    durationMinutes: Math.max(1, Math.round((fallbackDistKm / fallbackSpeedKmh) * 60)),
    pathCoordinates: [fromLatLng, toLatLng],
    source: 'fallback',
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const url = `${cleanBase}/route/v1/${profile}/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`;
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'DelhiMetroNavigator/2.0 (OpenStreetMap OSRM Transit Integration)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return fallbackResult;

    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };

    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route) return fallbackResult;

    const coords = decodeOsrmGeoJsonCoordinates(route.geometry?.coordinates);
    if (coords.length < 2) return fallbackResult;

    const distanceKm = Math.round(((route.distance ?? fallbackDistKm * 1000) / 1000) * 100) / 100;
    // Public OSRM demo servers sometimes compute /foot/ using car speeds; enforce a realistic 4.8 km/h pedestrian pace floor
    const rawMin = Math.round((route.duration ?? fallbackResult.durationMinutes * 60) / 60);
    const minPedestrianMin =
      profile === 'foot' ? Math.max(1, Math.round((distanceKm / 4.8) * 60)) : 1;
    const durationMinutes = Math.max(minPedestrianMin, rawMin);

    const osrmResult: OsrmSegmentResult = {
      distanceKm,
      durationMinutes,
      pathCoordinates: coords,
      source: 'osrm',
    };

    osrmCache.set(cacheKey, {
      expiresAt: Date.now() + OSRM_CACHE_TTL_MS,
      result: osrmResult,
    });

    return osrmResult;
  } catch {
    return fallbackResult;
  } finally {
    clearTimeout(timer);
  }
}

export async function enrichOptionsWithOsrm(
  options: DoorToDoorJourneyOption[],
  enabled = true
): Promise<DoorToDoorJourneyOption[]> {
  if (!enabled || options.length === 0) return options;

  const uniqueRequests = new Map<
    string,
    { profile: 'foot' | 'driving'; fromLatLng: [number, number]; toLatLng: [number, number] }
  >();

  for (const opt of options) {
    for (const leg of opt.legs) {
      if (leg.mode === 'metro' || leg.mode === 'interchange' || leg.distanceKm === 0) continue;
      const profile: 'foot' | 'driving' = leg.mode === 'walk' ? 'foot' : 'driving';
      const key = osrmSegmentKey(profile, leg.fromLatLng, leg.toLatLng);
      if (!uniqueRequests.has(key)) {
        uniqueRequests.set(key, {
          profile,
          fromLatLng: leg.fromLatLng,
          toLatLng: leg.toLatLng,
        });
      }
    }
  }

  if (uniqueRequests.size === 0) return options;

  const entries = Array.from(uniqueRequests.entries());
  const results = await Promise.all(
    entries.map(async ([key, req]) => {
      const seg = await routeOsrmSegment(req);
      return [key, seg] as const;
    })
  );

  const osrmMap = new Map<string, OsrmSegmentResult>(results);
  return applyOsrmResultsToOptions(options, osrmMap);
}
