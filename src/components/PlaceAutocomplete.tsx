import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Film,
  Home,
  LocateFixed,
  MapPin,
  Search,
  ShoppingBag,
  TrainFront,
  X,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import { NCR_DESTINATIONS } from '../data/ncrDestinations.ts';
import { searchStations } from '../shared/searchEngine.ts';
import type { PlaceLocation } from '../shared/types.ts';

interface PlaceAutocompleteProps {
  label: string;
  value: PlaceLocation | null;
  onChange: (place: PlaceLocation | null) => void;
  placeholder: string;
  inputId?: string;
  allowSaveAsHome?: boolean;
  pickTarget?: 'origin' | 'destination';
}

export const PlaceAutocomplete: React.FC<PlaceAutocompleteProps> = ({
  label,
  value,
  onChange,
  placeholder,
  inputId,
  allowSaveAsHome = false,
  pickTarget,
}) => {
  const {
    stations,
    lines,
    savedHomeLocation,
    saveHomeLocation,
    setMapPickTarget,
    setActiveTab,
    setUserGpsLocation,
  } = useMetro();
  const generatedId = useId();
  const fieldId = inputId ?? generatedId;

  const [query, setQuery] = useState<string>(value?.name ?? '');
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [remoteResults, setRemoteResults] = useState<PlaceLocation[]>([]);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string>('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value?.name ?? '');
  }, [value]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        if (value) setQuery(value.name);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [value]);

  // Local instant matches (curated theatres/malls/airports/hospitals + DMRC stations)
  const localMatches = useMemo<PlaceLocation[]>(() => {
    const q = query.trim().toLowerCase();
    if (value && query === value.name) {
      return NCR_DESTINATIONS.slice(0, 6);
    }
    const destHits = NCR_DESTINATIONS.filter((d) => {
      if (!q) return true;
      return `${d.name} ${d.address} ${d.category} ${(d.tags ?? []).join(' ')}`
        .toLowerCase()
        .includes(q);
    }).slice(0, 6);

    const stHits: PlaceLocation[] = searchStations(q, stations, lines, 5).map(({ station }) => ({
      id: `station:${station.id}`,
      name: `${station.name} Metro Station`,
      address: `${station.hindiName} · ${station.lines.join(', ').toUpperCase()}`,
      category: 'metro_station',
      lat: station.lat,
      lng: station.lng,
      stationId: station.id,
      source: 'metro',
    }));

    return [...destHits, ...stHits].slice(0, 10);
  }, [query, value, stations, lines]);

  // Debounced hybrid Nominatim/Places search via Express API
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || trimmed.length < 3 || (value && trimmed === value.name)) {
      setRemoteResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/places/search?q=${encodeURIComponent(trimmed)}&limit=8`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.results) setRemoteResults(data.results as PlaceLocation[]);
        })
        .catch(() => {});
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen, value]);

  const combinedResults = useMemo(() => {
    const map = new Map<string, PlaceLocation>();
    for (const item of localMatches) map.set(item.name.toLowerCase(), item);
    for (const item of remoteResults) {
      if (!map.has(item.name.toLowerCase())) {
        map.set(item.name.toLowerCase(), item);
      }
    }
    return Array.from(map.values()).slice(0, 10);
  }, [localMatches, remoteResults]);

  const handleUseCurrentGps = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('Geolocation unavailable in this browser. Pick a place or map pin.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setUserGpsLocation({ lat, lng });
        let place: PlaceLocation = {
          id: 'current-gps-location',
          name: 'Current GPS Location',
          address: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          category: 'current_location',
          lat,
          lng,
          source: 'gps',
        };
        try {
          const res = await fetch(
            `/api/places/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.place) {
              place = {
                ...data.place,
                id: 'current-gps-location',
                name: `Current Location (${data.place.name})`,
                category: 'current_location',
                source: 'gps',
              };
            }
          }
        } catch {
          // Offline GPS coordinates still work directly for nearest metro calculation
        }
        onChange(place);
        setIsOpen(false);
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === 1
            ? 'GPS permission denied — enter an address, landmark, or pick on map.'
            : 'Could not read GPS signal. Enter your address or station below.'
        );
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
  };

  const renderCategoryIcon = (cat: PlaceLocation['category']) => {
    if (cat === 'metro_station') return <TrainFront className="h-3.5 w-3.5 text-blue-600 shrink-0" aria-hidden="true" />;
    if (cat === 'movie_theatre') return <Film className="h-3.5 w-3.5 text-rose-600 shrink-0" aria-hidden="true" />;
    if (cat === 'shopping_mall') return <ShoppingBag className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />;
    if (cat === 'home_location') return <Home className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />;
    return <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />;
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <label
          htmlFor={fieldId}
          className="block text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          {label}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseCurrentGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
          >
            <LocateFixed className="h-3 w-3" aria-hidden="true" />
            <span>{gpsLoading ? 'Locating...' : 'Use GPS'}</span>
          </button>

          {savedHomeLocation && (
            <button
              type="button"
              onClick={() => {
                onChange(savedHomeLocation);
                setIsOpen(false);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              <Home className="h-3 w-3" aria-hidden="true" />
              <span>Home</span>
            </button>
          )}

          {allowSaveAsHome && value && value.category !== 'home_location' && (
            <button
              type="button"
              onClick={() =>
                saveHomeLocation({
                  ...value,
                  id: 'saved-home-location',
                  name: `Home (${value.name})`,
                  category: 'home_location',
                })
              }
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <Bookmark className="h-3 w-3" aria-hidden="true" />
              <span>Save Home</span>
            </button>
          )}

          {pickTarget && (
            <button
              type="button"
              onClick={() => {
                setMapPickTarget(pickTarget);
                setActiveTab('map');
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400"
            >
              <MapPin className="h-3 w-3" aria-hidden="true" />
              <span>Pick on Map</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 dark:text-slate-500"
          aria-hidden="true"
        />
        <input
          id={fieldId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          value={query}
          placeholder={placeholder}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            if (value && e.target.value !== value.name) {
              onChange(null);
            }
          }}
          className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-600/15 transition-colors"
        />
        {query && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={() => {
              setQuery('');
              onChange(null);
              setIsOpen(true);
            }}
            className="absolute right-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {gpsError && (
        <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">{gpsError}</p>
      )}

      {isOpen && (
        <ul
          role="listbox"
          className="absolute z-40 mt-1.5 w-full max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800"
        >
          {combinedResults.length === 0 ? (
            <li className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
              No places match &ldquo;{query}&rdquo;. Try a Delhi NCR mall, movie theatre, hospital, landmark, or metro station.
            </li>
          ) : (
            combinedResults.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(place);
                    setQuery(place.name);
                    setIsOpen(false);
                  }}
                  className="w-full min-h-[48px] px-3.5 py-2.5 text-left flex items-start gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <div className="mt-0.5">{renderCategoryIcon(place.category)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {place.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {place.address}
                    </div>
                  </div>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};
