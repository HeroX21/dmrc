import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Compass,
  Film,
  Layers,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Square,
  TrainFront,
  X,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import {
  LINE_BRANCH_ORDERS,
  LINE_STATION_ORDERS,
  PEDESTRIAN_INTERCHANGES,
} from '../data/dmrcNetwork.ts';
import { NCR_DESTINATIONS } from '../data/ncrDestinations.ts';
import { findNearestStations, searchStations } from '../shared/searchEngine.ts';
import type { MetroStation, PlaceLocation } from '../shared/types.ts';
import { LineIndicator } from './LineIndicator.tsx';

export const MetroMapView: React.FC = () => {
  const {
    t,
    language,
    lines,
    stations,
    appSettings,
    fromStationId,
    toStationId,
    setFromStationId,
    setToStationId,
    activeRoute,
    activeMultimodalRoute,
    originPlace,
    destinationPlace,
    setOriginPlace,
    setDestinationPlace,
    calculateAndOpenRoute,
    calculateDoorToDoorRoute,
    openStationDetails,
    getStationById,
    theme,
    mapPickTarget,
    setMapPickTarget,
    userGpsLocation,
    setUserGpsLocation,
    liveTrackingEnabled,
    setLiveTrackingEnabled,
  } = useMetro();

  const [mapMode, setMapMode] = useState<'schematic' | 'geographic'>(
    activeMultimodalRoute || mapPickTarget
      ? 'geographic'
      : appSettings.mapDefaults.defaultMode
  );
  const [selectedLineFilter, setSelectedLineFilter] = useState<string>('all');
  const [mapSearch, setMapSearch] = useState<string>('');
  const [showDestinationPins, setShowDestinationPins] = useState<boolean>(
    appSettings.mapDefaults.showDestinationPins
  );
  const [inspectedStationId, setInspectedStationId] = useState<string | null>(
    activeRoute?.fromStation.id ?? null
  );
  const [trackingError, setTrackingError] = useState<string>('');
  const [tileWarning, setTileWarning] = useState<string>('');

  // Schematic Pan & Zoom state
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
  });

  // Leaflet container ref
  const leafletContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const gpsWatchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (mapPickTarget) {
      setMapMode('geographic');
    }
  }, [mapPickTarget]);

  // Opt-in Live GPS Journey Tracking (NEVER runs unless user explicitly activates)
  useEffect(() => {
    if (!liveTrackingEnabled) {
      if (gpsWatchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
      return;
    }

    if (!navigator.geolocation) {
      setTrackingError('Live GPS tracking is not supported by this browser.');
      setLiveTrackingEnabled(false);
      return;
    }

    setTrackingError('');
    setMapMode('geographic');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserGpsLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        setTrackingError(
          err.code === 1
            ? 'Location permission declined — Live GPS tracking stopped.'
            : 'Unable to acquire continuous GPS signal.'
        );
        setLiveTrackingEnabled(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    gpsWatchIdRef.current = watchId;

    return () => {
      if (gpsWatchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    };
  }, [liveTrackingEnabled, setLiveTrackingEnabled, setUserGpsLocation]);

  const nearestToLiveGps = useMemo(() => {
    if (!userGpsLocation) return null;
    return findNearestStations(userGpsLocation.lat, userGpsLocation.lng, stations, 1)[0] ?? null;
  }, [userGpsLocation, stations]);

  const stationById = useMemo(() => {
    const map = new Map<string, MetroStation>();
    stations.forEach((s) => map.set(s.id, s));
    return map;
  }, [stations]);

  const activeRouteStationSet = useMemo(
    () => new Set(activeRoute?.allStationIds ?? []),
    [activeRoute]
  );

  const mapSearchMatches = useMemo(() => {
    if (!mapSearch.trim()) return [];
    return searchStations(mapSearch, stations, lines, 6);
  }, [mapSearch, stations, lines]);

  const focusStationOnSchematic = (st: MetroStation) => {
    setInspectedStationId(st.id);
    const targetZoom = Math.max(1.5, zoom);
    setZoom(targetZoom);
    const cx = 820;
    const cy = 560;
    setPan({
      x: (cx - st.schematicX) * targetZoom * 0.65,
      y: (cy - st.schematicY) * targetZoom * 0.65,
    });
    setMapSearch('');

    if (mapMode === 'geographic' && leafletMapRef.current) {
      leafletMapRef.current.setView([st.lat, st.lng], 14, { animate: true });
    }
  };

  const handleLocateOnGeographic = () => {
    if (!navigator.geolocation) return;
    setMapMode('geographic');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setUserGpsLocation({ lat, lng });
        if (leafletMapRef.current) {
          leafletMapRef.current.setView([lat, lng], 14, { animate: true });
        }
      },
      () => {
        setTrackingError('Location permission denied. Showing Central Delhi NCR view.');
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
  };

  // Build SVG polylines per metro line
  const linePolylines = useMemo(() => {
    return lines.map((line) => {
      const staticOrder = LINE_STATION_ORDERS[line.id];
      const orderedIds =
        staticOrder && staticOrder.length > 0
          ? staticOrder
          : stations
              .filter((s) =>
                s.sequences.some(
                  (sq) => sq.lineId === line.id && (!sq.branchId || sq.branchId === 'main')
                )
              )
              .sort((a, b) => {
                const oa =
                  a.sequences.find(
                    (sq) => sq.lineId === line.id && (!sq.branchId || sq.branchId === 'main')
                  )?.order ?? 0;
                const ob =
                  b.sequences.find(
                    (sq) => sq.lineId === line.id && (!sq.branchId || sq.branchId === 'main')
                  )?.order ?? 0;
                return oa - ob;
              })
              .map((s) => s.id);

      const coords = orderedIds
        .map((id) => stationById.get(id))
        .filter((s): s is MetroStation => Boolean(s));

      const points = coords.map((s) => `${s.schematicX},${s.schematicY}`).join(' ');

      const rawBranches = LINE_BRANCH_ORDERS[line.id] ?? line.branchSequences ?? [];
      const branchPolylines = rawBranches
        .map((branchIds) => {
          const bCoords = branchIds
            .map((id) => stationById.get(id))
            .filter((s): s is MetroStation => Boolean(s));
          return {
            coords: bCoords,
            points: bCoords.map((s) => `${s.schematicX},${s.schematicY}`).join(' '),
          };
        })
        .filter((b) => b.coords.length >= 2);

      return { line, coords, points, branchPolylines };
    });
  }, [lines, stations, stationById]);

  const pedestrianLinks = useMemo(() => {
    return PEDESTRIAN_INTERCHANGES.map((ped) => ({
      ...ped,
      a: stationById.get(ped.stationA),
      b: stationById.get(ped.stationB),
    })).filter(
      (item): item is typeof item & { a: MetroStation; b: MetroStation } =>
        Boolean(item.a && item.b)
    );
  }, [stationById]);

  useEffect(() => {
    setShowDestinationPins(appSettings.mapDefaults.showDestinationPins);
  }, [appSettings.mapDefaults.showDestinationPins]);

  // Mount & update Leaflet OpenStreetMap when in Geographic mode
  useEffect(() => {
    if (mapMode !== 'geographic' || !leafletContainerRef.current) return;

    if (leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
    }

    const initialZoom = Number.isFinite(appSettings.mapDefaults.defaultZoom)
      ? Math.min(17, Math.max(9, appSettings.mapDefaults.defaultZoom))
      : 11;

    const map = L.map(leafletContainerRef.current, {
      center: userGpsLocation
        ? [userGpsLocation.lat, userGpsLocation.lng]
        : [28.628, 77.215],
      zoom: initialZoom,
      zoomControl: true,
    });
    leafletMapRef.current = map;

    setTileWarning('');
    const style = appSettings.mapDefaults.mapStyle ?? 'standard';
    const tileUrl =
      style === 'voyager'
        ? 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
        : style === 'dark_matter'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      style === 'standard'
        ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
        : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; CARTO';

    const tileLayer = L.tileLayer(tileUrl, {
      attribution,
      minZoom: 9,
      maxZoom: 19,
      crossOrigin: true,
    });
    tileLayer.on('tileerror', () => {
      setTileWarning('OpenStreetMap tiles are temporarily unavailable; transit lines and stations remain active.');
    });
    tileLayer.addTo(map);

    // Handle Pick Origin / Destination on Map click
    if (mapPickTarget) {
      map.on('click', async (ev: L.LeafletMouseEvent) => {
        const { lat, lng } = ev.latlng;
        let place: PlaceLocation = {
          id: `pin-${lat.toFixed(4)}-${lng.toFixed(4)}`,
          name: `Pinned Point (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          address: 'Picked from interactive map',
          category: 'custom_address',
          lat,
          lng,
          source: 'map_pin',
        };
        try {
          const res = await fetch(
            `/api/places/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.place) place = data.place;
          }
        } catch {
          // Offline pin works directly
        }
        if (mapPickTarget === 'origin') setOriginPlace(place);
        else setDestinationPlace(place);
        setMapPickTarget(null);
      });
    }

    // Draw base metro lines
    for (const { line, coords, branchPolylines } of linePolylines) {
      if (selectedLineFilter !== 'all' && line.id !== selectedLineFilter) continue;
      const latLngs: [number, number][] = coords.map((s) => [s.lat, s.lng]);
      if (latLngs.length >= 2) {
        L.polyline(latLngs, {
          color: line.color,
          weight: activeRoute || activeMultimodalRoute ? 3 : 4.5,
          opacity: activeRoute || activeMultimodalRoute ? 0.35 : 0.85,
        }).addTo(map);
      }
      for (const b of branchPolylines) {
        const bLatLngs: [number, number][] = b.coords.map((s) => [s.lat, s.lng]);
        if (bLatLngs.length >= 2) {
          L.polyline(bLatLngs, {
            color: line.color,
            weight: activeRoute || activeMultimodalRoute ? 3 : 4.5,
            opacity: activeRoute || activeMultimodalRoute ? 0.35 : 0.85,
          }).addTo(map);
        }
      }
    }

    // Pedestrian skywalk transfers
    for (const ped of pedestrianLinks) {
      L.polyline(
        [
          [ped.a.lat, ped.a.lng],
          [ped.b.lat, ped.b.lng],
        ],
        {
          color: '#475569',
          weight: 2.5,
          dashArray: '5, 5',
          opacity: 0.85,
        }
      ).addTo(map);
    }

    // Multimodal Door-to-Door polylines (dashed walk, solid metro, dotted road auto/cab/bus)
    const boundsPoints: [number, number][] = [];
    if (activeMultimodalRoute) {
      for (const leg of activeMultimodalRoute.legs) {
        if (leg.pathCoordinates.length < 2) continue;
        leg.pathCoordinates.forEach((p) => boundsPoints.push(p));

        if (leg.mode === 'metro') {
          L.polyline(leg.pathCoordinates, {
            color: leg.lineColor ?? '#2563EB',
            weight: 7,
            opacity: 1,
          }).addTo(map);
        } else if (leg.mode === 'walk' || leg.mode === 'interchange') {
          L.polyline(leg.pathCoordinates, {
            color: '#0F172A',
            weight: 4,
            dashArray: '6, 8',
            opacity: 0.9,
          })
            .bindTooltip(`${leg.title} (${leg.durationMinutes} min)`)
            .addTo(map);
        } else {
          L.polyline(leg.pathCoordinates, {
            color: leg.mode === 'auto' ? '#D97706' : leg.mode === 'cab' ? '#7C3AED' : '#0EA5E9',
            weight: 4.5,
            dashArray: '3, 7',
            opacity: 0.95,
          })
            .bindTooltip(`${leg.title} (${leg.durationMinutes} min)`)
            .addTo(map);
        }
      }
    } else if (activeRoute) {
      for (const seg of activeRoute.segments) {
        const segLatLngs: [number, number][] = seg.stations.map((s) => [s.lat, s.lng]);
        segLatLngs.forEach((p) => boundsPoints.push(p));
        L.polyline(segLatLngs, {
          color: seg.lineColor,
          weight: 7,
          opacity: 1,
        }).addTo(map);
      }
    }

    // Station markers
    for (const st of stations) {
      if (selectedLineFilter !== 'all' && !st.lines.includes(selectedLineFilter)) continue;
      const isSource = st.id === fromStationId;
      const isDest = st.id === toStationId;
      const isOnRoute = activeRouteStationSet.has(st.id);
      const primaryColor = lines.find((l) => l.id === st.lines[0])?.color ?? '#2563EB';

      const marker = L.circleMarker([st.lat, st.lng], {
        radius: isSource || isDest ? 8 : st.isInterchange || isOnRoute ? 6 : 4,
        color: isSource ? '#16A34A' : isDest ? '#DC2626' : '#0F172A',
        weight: isSource || isDest ? 3 : st.isInterchange ? 2 : 1.2,
        fillColor: isOnRoute || st.isInterchange ? '#FFFFFF' : primaryColor,
        fillOpacity: 1,
      }).addTo(map);

      marker.bindTooltip(`${st.name} (${st.hindiName})`, { direction: 'top', offset: [0, -6] });
      marker.on('click', () => setInspectedStationId(st.id));
    }

    // Destination & Movie Theatre POI pins
    if (showDestinationPins) {
      for (const dest of NCR_DESTINATIONS) {
        L.circleMarker([dest.lat, dest.lng], {
          radius: 5.5,
          color: '#FFFFFF',
          weight: 2,
          fillColor: dest.category === 'movie_theatre' ? '#E11D48' : '#7C3AED',
          fillOpacity: 0.9,
        })
          .bindTooltip(`${dest.name} (${dest.category.replace('_', ' ')})`)
          .on('click', () => {
            setDestinationPlace(dest);
            calculateDoorToDoorRoute(originPlace ?? undefined, dest);
          })
          .addTo(map);
      }
    }

    // Origin & Destination Pin Markers
    if (originPlace) {
      L.circleMarker([originPlace.lat, originPlace.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#16A34A',
        fillOpacity: 1,
      })
        .bindTooltip(`Origin: ${originPlace.name}`, { permanent: false })
        .addTo(map);
    }
    if (destinationPlace) {
      L.circleMarker([destinationPlace.lat, destinationPlace.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#DC2626',
        fillOpacity: 1,
      })
        .bindTooltip(`Destination: ${destinationPlace.name}`, { permanent: false })
        .addTo(map);
    }

    // Current / Live GPS User Marker
    if (userGpsLocation) {
      L.circleMarker([userGpsLocation.lat, userGpsLocation.lng], {
        radius: 10,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#2563EB',
        fillOpacity: 1,
      })
        .bindTooltip(liveTrackingEnabled ? 'Live GPS Position (Tracking Active)' : 'Your Location')
        .addTo(map);
    }

    if (boundsPoints.length >= 2 && !liveTrackingEnabled) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [45, 45] });
    }

    return () => {
      map.remove();
      leafletMapRef.current = null;
    };
  }, [
    mapMode,
    linePolylines,
    pedestrianLinks,
    stations,
    lines,
    selectedLineFilter,
    fromStationId,
    toStationId,
    activeRoute,
    activeMultimodalRoute,
    activeRouteStationSet,
    stationById,
    originPlace,
    destinationPlace,
    showDestinationPins,
    mapPickTarget,
    userGpsLocation,
    liveTrackingEnabled,
    appSettings.mapDefaults.defaultZoom,
    appSettings.mapDefaults.mapStyle,
    setOriginPlace,
    setDestinationPlace,
    setMapPickTarget,
    calculateDoorToDoorRoute,
  ]);

  const inspectedStation = inspectedStationId ? getStationById(inspectedStationId) : null;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 sm:py-6 space-y-4">
      {/* Top Map Toolbar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Delhi NCR Interactive Metro &amp; Multimodal Map
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dashed lines show walking legs · Solid colors show metro lines · Dotted paths show auto/cab links
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Map Mode Toggle */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setMapMode('schematic')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  mapMode === 'schematic'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.schematicMap}
              </button>
              <button
                type="button"
                onClick={() => setMapMode('geographic')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  mapMode === 'geographic'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.geographicMap}
              </button>
            </div>

            {mapMode === 'geographic' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDestinationPins((p) => !p)}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                    showDestinationPins
                      ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Theatres &amp; POIs</span>
                </button>

                <button
                  type="button"
                  onClick={handleLocateOnGeographic}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Locate Me</span>
                </button>
              </>
            )}

            {appSettings.features.liveGpsTrackingOptIn && (
              <button
                type="button"
                onClick={() => setLiveTrackingEnabled(!liveTrackingEnabled)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  liveTrackingEnabled
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-[#0B2545] dark:bg-blue-600 text-white hover:opacity-95'
                }`}
              >
                {liveTrackingEnabled ? (
                  <>
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Stop Tracking</span>
                  </>
                ) : (
                  <>
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Start Live GPS Tracking</span>
                  </>
                )}
              </button>
            )}

            {/* Direct Map Search */}
            <div className="relative w-52 sm:w-60">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label={t.searchMapPlaceholder}
                placeholder={t.searchMapPlaceholder}
                value={mapSearch}
                onChange={(e) => setMapSearch(e.target.value)}
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              {mapSearchMatches.length > 0 && (
                <ul className="absolute z-40 mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {mapSearchMatches.map(({ station }) => (
                    <li key={station.id}>
                      <button
                        type="button"
                        onClick={() => focusStationOnSchematic(station)}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {station.name}
                        </span>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {station.hindiName}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Map Pick Origin/Dest & Live GPS Status Strip */}
        {(mapPickTarget || liveTrackingEnabled || trackingError || (originPlace && destinationPlace && mapMode === 'geographic')) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {mapPickTarget ? (
                <span className="font-semibold text-blue-700 dark:text-blue-400">
                  Click anywhere on the map to set {mapPickTarget === 'origin' ? 'Origin' : 'Destination'} pin
                  <button
                    type="button"
                    onClick={() => setMapPickTarget(null)}
                    className="ml-2 underline"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setMapPickTarget('origin')}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Pick Origin Pin
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapPickTarget('destination')}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Pick Destination Pin
                  </button>
                </>
              )}

              {liveTrackingEnabled && nearestToLiveGps && (
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  Live GPS Active · Nearest: {nearestToLiveGps.station.name} ({nearestToLiveGps.distanceKm.toFixed(2)} km)
                </span>
              )}
              {trackingError && (
                <span className="text-amber-700 dark:text-amber-400">{trackingError}</span>
              )}
            </div>

            {originPlace && destinationPlace && (
              <button
                type="button"
                onClick={() => calculateDoorToDoorRoute(originPlace, destinationPlace)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Navigation className="h-3 w-3" aria-hidden="true" />
                <span>Calculate Door-to-Door Route</span>
              </button>
            )}
          </div>
        )}

        {/* Line Filter Buttons */}
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible pb-1">
          <button
            type="button"
            onClick={() => setSelectedLineFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              selectedLineFilter === 'all'
                ? 'bg-[#0B2545] text-white dark:bg-blue-600'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {t.allLines}
          </button>
          {lines.map((line) => {
            const active = selectedLineFilter === line.id;
            return (
              <button
                key={line.id}
                type="button"
                onClick={() => setSelectedLineFilter(active ? 'all' : line.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'border-slate-900 dark:border-white bg-slate-900/5 dark:bg-white/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: line.color }}
                />
                <span>{line.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tileWarning && mapMode === 'geographic' && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200">
          {tileWarning}
        </div>
      )}

      {/* Main Interactive Map Viewport */}
      <div className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1222] overflow-hidden shadow-xs h-[460px] sm:h-[580px] lg:h-[640px]">
        {mapMode === 'schematic' ? (
          <>
            {/* Zoom Controls */}
            <div className="absolute top-4 right-4 z-20 flex flex-col gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-md backdrop-blur-xs">
              <button
                type="button"
                aria-label={t.zoomIn}
                onClick={() => setZoom((z) => Math.min(3.2, +(z + 0.3).toFixed(2)))}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={t.zoomOut}
                onClick={() => setZoom((z) => Math.max(0.65, +(z - 0.3).toFixed(2)))}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={t.resetView}
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>

            {activeRoute && (
              <div className="absolute top-4 left-4 z-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-md backdrop-blur-xs max-w-xs sm:max-w-sm">
                <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                  Highlighted Route · {activeRoute.totalMinutes} min · ₹{activeRoute.fare.singleJourneyFare}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {activeRoute.fromStation.name} → {activeRoute.toStation.name}
                </div>
              </div>
            )}

            <div
              data-testid="schematic-metro-map"
              className={`h-full w-full select-none ${
                dragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button, g[data-station-node]')) {
                  return;
                }
                setDragging(true);
                dragStartRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  panX: pan.x,
                  panY: pan.y,
                };
              }}
              onPointerMove={(e) => {
                if (!dragging) return;
                setPan({
                  x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
                  y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
                });
              }}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setDragging(false)}
              onWheel={(e) => {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.14 : -0.14;
                setZoom((z) => Math.min(3.2, Math.max(0.65, +(z + delta).toFixed(2))));
              }}
            >
              <svg
                viewBox="0 15 1640 1110"
                className="h-full w-full"
                role="img"
                aria-label="Interactive Delhi Metro Network Schematic Map"
              >
                <g
                  transform={`translate(${pan.x}, ${pan.y}) translate(820, 560) scale(${zoom}) translate(-820, -560)`}
                >
                  <path
                    d="M 880,40 Q 945,320 960,540 T 1050,1080"
                    fill="none"
                    stroke={theme === 'dark' ? '#1E3A5F' : '#DBEAFE'}
                    strokeWidth="22"
                    strokeLinecap="round"
                    opacity="0.55"
                  />

                  {linePolylines.map(({ line, points, branchPolylines }) => {
                    const isFilteredOut =
                      selectedLineFilter !== 'all' && line.id !== selectedLineFilter;
                    const dimmedForRoute = Boolean(activeRoute);
                    const strokeOpacity = isFilteredOut ? 0.12 : dimmedForRoute ? 0.25 : 0.92;
                    return (
                      <g key={line.id}>
                        <polyline
                          points={points}
                          fill="none"
                          stroke={line.color}
                          strokeWidth={isFilteredOut ? 2 : 5.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={strokeOpacity}
                        />
                        {branchPolylines.map((b, bIdx) => (
                          <polyline
                            key={`${line.id}-branch-${bIdx}`}
                            points={b.points}
                            fill="none"
                            stroke={line.color}
                            strokeWidth={isFilteredOut ? 2 : 5.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity={strokeOpacity}
                          />
                        ))}
                      </g>
                    );
                  })}

                  {pedestrianLinks.map((ped) => (
                    <line
                      key={`${ped.stationA}-${ped.stationB}`}
                      x1={ped.a.schematicX}
                      y1={ped.a.schematicY}
                      x2={ped.b.schematicX}
                      y2={ped.b.schematicY}
                      stroke={theme === 'dark' ? '#94A3B8' : '#475569'}
                      strokeWidth="2.5"
                      strokeDasharray="4 4"
                      opacity={selectedLineFilter === 'all' ? 0.85 : 0.25}
                    />
                  ))}

                  {activeRoute &&
                    activeRoute.segments.map((seg, idx) => {
                      const pts = seg.stations
                        .map((s) => `${s.schematicX},${s.schematicY}`)
                        .join(' ');
                      return (
                        <g key={`route-hl-${idx}`}>
                          <polyline
                            points={pts}
                            fill="none"
                            stroke={theme === 'dark' ? '#FFFFFF' : '#0B2545'}
                            strokeWidth="12"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity="0.22"
                          />
                          <polyline
                            points={pts}
                            fill="none"
                            stroke={seg.lineColor}
                            strokeWidth="7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </g>
                      );
                    })}

                  {stations.map((st) => {
                    const isSource = st.id === fromStationId;
                    const isDest = st.id === toStationId;
                    const isOnRoute = activeRouteStationSet.has(st.id);
                    const isInspected = st.id === inspectedStationId;
                    const isVisible =
                      selectedLineFilter === 'all' || st.lines.includes(selectedLineFilter);

                    if (!isVisible) return null;

                    const primaryLineColor =
                      lines.find((l) => l.id === st.lines[0])?.color ?? '#2563EB';
                    const showLabel =
                      st.isInterchange ||
                      isSource ||
                      isDest ||
                      isOnRoute ||
                      isInspected ||
                      selectedLineFilter !== 'all' ||
                      zoom >= 1.45;

                    return (
                      <g
                        key={st.id}
                        data-station-node={st.id}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectedStationId(st.id);
                        }}
                      >
                        {(isSource || isDest || isInspected) && (
                          <circle
                            cx={st.schematicX}
                            cy={st.schematicY}
                            r={isSource || isDest ? 12 : 10}
                            fill="none"
                            stroke={
                              isSource ? '#16A34A' : isDest ? '#DC2626' : '#2563EB'
                            }
                            strokeWidth="3"
                          />
                        )}

                        {st.isInterchange ? (
                          <>
                            <circle
                              cx={st.schematicX}
                              cy={st.schematicY}
                              r={6.5}
                              fill="#FFFFFF"
                              stroke="#0F172A"
                              strokeWidth="2.4"
                            />
                            <circle
                              cx={st.schematicX}
                              cy={st.schematicY}
                              r={2.4}
                              fill={primaryLineColor}
                            />
                          </>
                        ) : (
                          <circle
                            cx={st.schematicX}
                            cy={st.schematicY}
                            r={isOnRoute ? 5 : 3.6}
                            fill={isOnRoute ? '#FFFFFF' : primaryLineColor}
                            stroke={
                              isOnRoute
                                ? primaryLineColor
                                : theme === 'dark'
                                ? '#0B1222'
                                : '#FFFFFF'
                            }
                            strokeWidth={isOnRoute ? 2.5 : 1.2}
                          />
                        )}

                        {showLabel && (
                          <text
                            x={st.schematicX + (st.schematicY === 520 ? 0 : 9)}
                            y={st.schematicY + (st.schematicY === 520 ? -10 : 3.5)}
                            textAnchor={st.schematicY === 520 ? 'middle' : 'start'}
                            fontSize={st.isInterchange || isSource || isDest ? 10.5 : 9}
                            fontWeight={st.isInterchange || isSource || isDest ? 700 : 500}
                            fill={theme === 'dark' ? '#E2E8F0' : '#0F172A'}
                            stroke={theme === 'dark' ? '#0B1222' : '#FFFFFF'}
                            strokeWidth="3"
                            paintOrder="stroke"
                            style={{ pointerEvents: 'none' }}
                          >
                            {language === 'hi' ? st.hindiName : st.name}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
          </>
        ) : (
          <div
            ref={leafletContainerRef}
            data-testid="leaflet-metro-map"
            className="h-full w-full"
          />
        )}

        {/* Selected Station Quick Drawer */}
        {inspectedStation && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-96 z-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-4 shadow-xl backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{inspectedStation.layout ?? 'Metro Station'}</span>
                  {inspectedStation.isInterchange && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        Interchange Hub
                      </span>
                    </>
                  )}
                </div>
                <h2 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {inspectedStation.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {inspectedStation.hindiName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close station quick view"
                onClick={() => setInspectedStationId(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              {inspectedStation.lines.map((lid) => (
                <LineIndicator key={lid} lineId={lid} />
              ))}
            </div>

            <div className="mt-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums flex items-center gap-2">
              <span>First: {inspectedStation.firstTrain}</span>
              <span aria-hidden="true">·</span>
              <span>Last: {inspectedStation.lastTrain}</span>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openStationDetails(inspectedStation.id)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Details</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFromStationId(inspectedStation.id);
                  if (toStationId && toStationId !== inspectedStation.id) {
                    calculateAndOpenRoute(inspectedStation.id, toStationId);
                  }
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Set Origin</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setToStationId(inspectedStation.id);
                  if (fromStationId && fromStationId !== inspectedStation.id) {
                    calculateAndOpenRoute(fromStationId, inspectedStation.id);
                  }
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Set Destination</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
