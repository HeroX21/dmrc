import { NCR_DESTINATIONS } from '../data/ncrDestinations.ts';
import { findNearestStations, searchStations } from '../shared/searchEngine.ts';
import type { DestinationCategory, MetroLine, MetroStation, PlaceLocation } from '../shared/types.ts';

interface CachedSearch {
  expiresAt: number;
  results: PlaceLocation[];
}

const searchCache = new Map<string, CachedSearch>();
const CACHE_TTL_MS = 10 * 60 * 1000;
let lastNominatimCallMs = 0;

function isWithinDelhiNcr(lat: number, lng: number): boolean {
  return lat >= 28.1 && lat <= 29.1 && lng >= 76.6 && lng <= 77.9;
}

function inferCategoryFromOsm(type?: string, cls?: string, displayName = ''): DestinationCategory {
  const text = `${cls ?? ''} ${type ?? ''} ${displayName}`.toLowerCase();
  if (text.includes('cinema') || text.includes('theatre') || text.includes('pvr') || text.includes('inox') || text.includes('cinepolis')) {
    return 'movie_theatre';
  }
  if (text.includes('mall') || text.includes('shopping')) return 'shopping_mall';
  if (text.includes('hospital') || text.includes('clinic') || text.includes('aiims')) return 'hospital';
  if (text.includes('airport') || text.includes('terminal')) return 'airport';
  if (text.includes('railway') || text.includes('train_station')) return 'railway_station';
  if (text.includes('bus_station') || text.includes('isbt')) return 'bus_terminal';
  if (text.includes('university') || text.includes('college') || text.includes('iit')) return 'college_university';
  if (text.includes('school')) return 'school';
  if (text.includes('hotel')) return 'hotel';
  if (text.includes('restaurant') || text.includes('cafe')) return 'restaurant';
  if (text.includes('office') || text.includes('commercial')) return 'office_park';
  if (text.includes('monument') || text.includes('temple') || text.includes('fort') || text.includes('tourism')) {
    return 'tourist_attraction';
  }
  return 'custom_address';
}

export function searchCuratedAndStations(
  rawQuery: string,
  stations: MetroStation[],
  lines: MetroLine[],
  category?: DestinationCategory | 'all',
  limit = 12
): PlaceLocation[] {
  const q = rawQuery.trim().toLowerCase();
  const destMatches = NCR_DESTINATIONS.filter((d) => {
    if (category && category !== 'all' && d.category !== category) return false;
    if (!q) return true;
    const hay = `${d.name} ${d.address} ${d.category} ${(d.tags ?? []).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });

  if (category && category !== 'all') {
    return destMatches.slice(0, limit);
  }

  const stationPlaces: PlaceLocation[] = q
    ? searchStations(q, stations, lines, 5).map(({ station }) => ({
        id: `station:${station.id}`,
        name: `${station.name} Metro Station`,
        address: `${station.hindiName} · ${station.lines.join(', ').toUpperCase()}`,
        category: 'metro_station',
        lat: station.lat,
        lng: station.lng,
        stationId: station.id,
        source: 'metro',
      }))
    : [];

  return [...destMatches, ...stationPlaces].slice(0, limit);
}

async function fetchNominatimSearch(queryText: string): Promise<PlaceLocation[]> {
  const now = Date.now();
  if (now - lastNominatimCallMs < 950) {
    return [];
  }
  lastNominatimCallMs = now;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', `${queryText}, Delhi NCR, India`);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '6');
    url.searchParams.set('viewbox', '76.7,29.0,77.7,28.2');
    url.searchParams.set('bounded', '1');

    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'DelhiMetroNavigator/2.0 (NCR Transit Research & Commuter App)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const items = (await res.json()) as Array<{
      place_id: number;
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
      type?: string;
      class?: string;
    }>;

    return items
      .map((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinDelhiNcr(lat, lng)) {
          return null;
        }
        const shortName = item.name || item.display_name.split(',')[0] || queryText;
        return {
          id: `osm-${item.place_id}`,
          name: shortName,
          address: item.display_name,
          category: inferCategoryFromOsm(item.type, item.class, item.display_name),
          lat,
          lng,
          source: 'nominatim' as const,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function searchPlacesHybrid(params: {
  query: string;
  stations: MetroStation[];
  lines: MetroLine[];
  category?: DestinationCategory | 'all';
  nominatimEnabled?: boolean;
  limit?: number;
}): Promise<PlaceLocation[]> {
  const {
    query,
    stations,
    lines,
    category = 'all',
    nominatimEnabled = true,
    limit = 12,
  } = params;

  const enrichPlace = (place: PlaceLocation) => {
    const nearest = findNearestStations(place.lat, place.lng, stations, 1)[0];
    if (!nearest) return place;
    const distKm = Math.round(nearest.distanceKm * 1.28 * 100) / 100;
    return {
      ...place,
      nearestStation: nearest.station,
      distanceFromStationKm: distKm,
      walkMinutesFromStation: Math.max(1, Math.round((distKm / 4.6) * 60)),
    };
  };

  const trimmed = query.trim();
  const localMatches = searchCuratedAndStations(trimmed, stations, lines, category, limit);
  if (!trimmed || trimmed.length < 3 || (category !== 'all' && localMatches.length >= 4)) {
    return localMatches.map(enrichPlace);
  }

  const cacheKey = `${category}::${trimmed.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results.slice(0, limit);
  }

  const combined = [...localMatches];
  const seenNames = new Set(combined.map((c) => c.name.toLowerCase()));

  if (nominatimEnabled && combined.length < 8) {
    const osm = await fetchNominatimSearch(trimmed);
    for (const item of osm) {
      if (!seenNames.has(item.name.toLowerCase())) {
        seenNames.add(item.name.toLowerCase());
        combined.push(item);
      }
    }
  }

  const sliced = combined.slice(0, limit).map((place) => {
    const nearest = findNearestStations(place.lat, place.lng, stations, 1)[0];
    if (!nearest) return place;
    const distKm = Math.round(nearest.distanceKm * 1.28 * 100) / 100;
    return {
      ...place,
      nearestStation: nearest.station,
      distanceFromStationKm: distKm,
      walkMinutesFromStation: Math.max(1, Math.round((distKm / 4.6) * 60)),
    };
  });
  searchCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    results: sliced,
  });
  return sliced;
}

export async function reverseGeocodePlace(lat: number, lng: number): Promise<PlaceLocation> {
  const fallback: PlaceLocation = {
    id: `pin-${lat.toFixed(4)}-${lng.toFixed(4)}`,
    name: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    address: 'Selected point in Delhi NCR',
    category: 'custom_address',
    lat,
    lng,
    source: 'map_pin',
  };

  if (!isWithinDelhiNcr(lat, lng)) return fallback;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lng));
    url.searchParams.set('format', 'jsonv2');
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'DelhiMetroNavigator/2.0 (NCR Transit Research & Commuter App)',
      },
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { display_name?: string; name?: string };
    if (!data.display_name) return fallback;
    return {
      ...fallback,
      name: data.name || data.display_name.split(',')[0] || fallback.name,
      address: data.display_name,
      source: 'nominatim',
    };
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
