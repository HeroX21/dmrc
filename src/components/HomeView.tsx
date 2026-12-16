import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Clock,
  Compass,
  Film,
  Heart,
  IndianRupee,
  Info,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Trash2,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import {
  DESTINATION_CATEGORY_LABELS,
  NCR_DESTINATIONS,
} from '../data/ncrDestinations.ts';
import {
  enrichDestinationWithNearestStation,
  planDoorToDoorJourneys,
} from '../shared/multimodalEngine.ts';
import { findNearestStations, type NearbyStationResult } from '../shared/searchEngine.ts';
import type { DestinationCategory } from '../shared/types.ts';
import { LineIndicator } from './LineIndicator.tsx';
import { PlaceAutocomplete } from './PlaceAutocomplete.tsx';
import { StationAutocomplete } from './StationAutocomplete.tsx';

const DISCOVERY_CATEGORIES: DestinationCategory[] = [
  'movie_theatre',
  'shopping_mall',
  'airport',
  'railway_station',
  'hospital',
  'college_university',
  'office_park',
  'tourist_attraction',
];

export const HomeView: React.FC = () => {
  const {
    t,
    language,
    lines,
    stations,
    fareConfig,
    alerts,
    closures,
    appSettings,
    fromStationId,
    toStationId,
    setFromStationId,
    setToStationId,
    swapStations,
    calculateAndOpenRoute,
    originPlace,
    destinationPlace,
    setOriginPlace,
    setDestinationPlace,
    swapPlaces,
    calculateDoorToDoorRoute,
    setActiveTab,
    favourites,
    journeyHistory,
    clearJourneyHistory,
    openStationDetails,
    getStationById,
  } = useMetro();

  const [plannerMode, setPlannerMode] = useState<'door_to_door' | 'station_to_station'>(
    appSettings.features.doorToDoorPlanner ? 'door_to_door' : 'station_to_station'
  );
  const [selectedCategory, setSelectedCategory] =
    useState<DestinationCategory>('movie_theatre');
  const [placeFilterQuery, setPlaceFilterQuery] = useState<string>('');

  const [nearbyStations, setNearbyStations] = useState<NearbyStationResult[]>([]);
  const [nearbyStatus, setNearbyStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  );
  const [nearbyError, setNearbyError] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  const interchangeCount = useMemo(
    () => stations.filter((s) => s.isInterchange).length,
    [stations]
  );

  const handleFindRoute = (e: React.FormEvent) => {
    e.preventDefault();
    if (plannerMode === 'door_to_door') {
      if (!originPlace || !destinationPlace) {
        setFormError('Please choose both an origin place and a destination.');
        return;
      }
      setFormError('');
      calculateDoorToDoorRoute();
      return;
    }

    if (!fromStationId || !toStationId) {
      setFormError('Please select both an origin and destination station.');
      return;
    }
    if (fromStationId === toStationId) {
      setFormError('Origin and destination stations cannot be the same.');
      return;
    }
    setFormError('');
    calculateAndOpenRoute();
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setNearbyStatus('error');
      setNearbyError('Geolocation is not supported in this browser.');
      return;
    }
    setNearbyStatus('loading');
    setNearbyError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const list = findNearestStations(
          pos.coords.latitude,
          pos.coords.longitude,
          stations,
          5
        );
        setNearbyStations(list);
        setNearbyStatus('ready');
      },
      (err) => {
        setNearbyStatus('error');
        setNearbyError(
          err.code === 1
            ? 'Location permission was declined. You can preview stations near Central Delhi below.'
            : 'Unable to determine GPS position right now.'
        );
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  };

  const handleCentralDelhiFallback = () => {
    const list = findNearestStations(28.6328, 77.2197, stations, 5);
    setNearbyStations(list);
    setNearbyStatus('ready');
    setNearbyError('');
  };

  const discoveredDestinations = useMemo(() => {
    const q = placeFilterQuery.trim().toLowerCase();
    return NCR_DESTINATIONS.filter((place) => {
      if (place.category !== selectedCategory) return false;
      if (!q) return true;
      return `${place.name} ${place.address} ${(place.tags ?? []).join(' ')}`
        .toLowerCase()
        .includes(q);
    })
      .map((place) => {
        const info = enrichDestinationWithNearestStation(place, stations);
        if (!info) return null;
        let previewTimeMin: number | null = null;
        let previewCostInr: number | null = null;
        if (originPlace) {
          const preview = planDoorToDoorJourneys({
            origin: originPlace,
            destination: place,
            stations,
            lines,
            fareConfig,
            closures,
          });
          if (preview.options[0]) {
            previewTimeMin = preview.options[0].totalMinutes;
            previewCostInr = preview.options[0].estimatedTotalCostInr;
          }
        }
        return { ...info, previewTimeMin, previewCostInr };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [selectedCategory, placeFilterQuery, stations, originPlace, lines, fareConfig, closures]);

  const activeAlerts = alerts.filter((a) => a.active);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Main Hero & Journey Planner Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Unified Door-to-Door + Station Search Card */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-7 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div>
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                {t.tagline}
              </p>
              <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                {plannerMode === 'door_to_door'
                  ? 'Door-to-Door Smart NCR Journey Planner'
                  : 'Plan Your Delhi NCR Metro Journey'}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{lines.length} Operational Corridors</span>
                <span aria-hidden="true">·</span>
                <span>{stations.length} Verified Stations</span>
                <span aria-hidden="true">·</span>
                <span>{interchangeCount} Interchange Hubs</span>
              </div>
            </div>

            {appSettings.features.doorToDoorPlanner && (
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setPlannerMode('door_to_door')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    plannerMode === 'door_to_door'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Door-to-Door
                </button>
                <button
                  type="button"
                  onClick={() => setPlannerMode('station_to_station')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    plannerMode === 'station_to_station'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Station-to-Station
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleFindRoute} className="space-y-4">
            {plannerMode === 'door_to_door' ? (
              <div className="space-y-3">
                <PlaceAutocomplete
                  inputId="home-origin-place"
                  label={t.originPlaceLabel}
                  value={originPlace}
                  onChange={(p) => {
                    setOriginPlace(p);
                    setFormError('');
                  }}
                  placeholder={t.originPlacePlaceholder}
                  allowSaveAsHome
                  pickTarget="origin"
                />

                <div className="flex justify-end sm:justify-center my-0.5">
                  <button
                    type="button"
                    onClick={swapPlaces}
                    aria-label={t.swapStations}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Swap Origin &amp; Destination</span>
                  </button>
                </div>

                <PlaceAutocomplete
                  inputId="home-destination-place"
                  label={t.destinationPlaceLabel}
                  value={destinationPlace}
                  onChange={(p) => {
                    setDestinationPlace(p);
                    setFormError('');
                  }}
                  placeholder={t.destinationPlacePlaceholder}
                  pickTarget="destination"
                />
              </div>
            ) : (
              <div className="relative space-y-3">
                <StationAutocomplete
                  inputId="home-from-station"
                  label={t.fromLabel}
                  value={fromStationId}
                  onChange={(id) => {
                    setFromStationId(id);
                    setFormError('');
                  }}
                  placeholder={t.fromPlaceholder}
                />

                <div className="flex justify-end sm:justify-center my-0.5">
                  <button
                    type="button"
                    onClick={swapStations}
                    aria-label={t.swapStations}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.swapStations}</span>
                  </button>
                </div>

                <StationAutocomplete
                  inputId="home-to-station"
                  label={t.toLabel}
                  value={toStationId}
                  onChange={(id) => {
                    setToStationId(id);
                    setFormError('');
                  }}
                  placeholder={t.toPlaceholder}
                />
              </div>
            )}

            {formError && (
              <p
                role="alert"
                className="text-xs font-medium text-red-600 dark:text-red-400"
              >
                {formError}
              </p>
            )}

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                style={{ backgroundColor: appSettings.primaryColor || undefined }}
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:opacity-95 active:scale-[0.99] transition-all whitespace-nowrap"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <span>
                  {plannerMode === 'door_to_door' ? t.findSmartJourney : t.findRoute}
                </span>
              </button>

              {plannerMode === 'door_to_door' ? (
                <button
                  type="button"
                  onClick={() => {
                    const cpOrigin = {
                      id: 'station:kashmere-gate',
                      name: 'Kashmere Gate Metro Station',
                      address: 'Kashmere Gate, Delhi 110006',
                      category: 'metro_station' as const,
                      lat: 28.6675,
                      lng: 77.2282,
                      stationId: 'kashmere-gate',
                    };
                    const pvrSaket = NCR_DESTINATIONS.find(
                      (d) => d.id === 'pvr-select-citywalk-saket'
                    )!;
                    calculateDoorToDoorRoute(cpOrigin, pvrSaket);
                  }}
                  className="min-h-[44px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 underline-offset-4 hover:underline"
                >
                  Try: Kashmere Gate → PVR Select Citywalk
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => calculateAndOpenRoute('kashmere-gate', 'rajiv-chowk')}
                    className="min-h-[44px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 underline-offset-4 hover:underline"
                  >
                    Try: Kashmere Gate → Rajiv Chowk
                  </button>
                  <button
                    type="button"
                    onClick={() => calculateAndOpenRoute('new-delhi', 'igi-airport-t3')}
                    className="min-h-[44px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 underline-offset-4 hover:underline"
                  >
                    Try: New Delhi → IGI Airport T-3
                  </button>
                </>
              )}
            </div>
          </form>

          {/* Quick Access Row */}
          <div className="mt-7 pt-6 border-t border-slate-100 dark:border-slate-800">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              {t.quickAccess}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className="min-h-[56px] flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-4 py-3 text-left hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
              >
                <MapIcon className="h-5 w-5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t.navMap}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Schematic &amp; Live GPS
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('fare')}
                className="min-h-[56px] flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-4 py-3 text-left hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
              >
                <IndianRupee className="h-5 w-5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Fare Calculator
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Token &amp; Smart Card
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('planner')}
                className="min-h-[56px] flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-4 py-3 text-left hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
              >
                <Compass className="h-5 w-5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Multimodal Planner
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Walk, Auto, Cab &amp; Metro
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Network Overview & Service Alerts */}
        <div className="lg:col-span-5 space-y-6">
          {appSettings.homepageSections.showNetworkOverview && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  DMRC &amp; NCR Network Lines
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('map')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  Open Map
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                {lines.map((line) => (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => setActiveTab('map')}
                    className="min-w-0 flex items-center justify-between gap-2 py-1 text-left hover:opacity-80 transition-opacity"
                  >
                    <div className="min-w-0 truncate">
                      <LineIndicator lineId={line.id} />
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {line.status === 'operational' ? `${line.frequencyPeakMin}m` : line.status}
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2">
                <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{t.staticDataNotice}</span>
              </p>
            </section>
          )}

          {appSettings.homepageSections.showServiceAlerts && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t.serviceAlerts}
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeAlerts.length} active
                </span>
              </div>
              {activeAlerts.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No active service advisories.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeAlerts.slice(0, 3).map((alert) => (
                    <li key={alert.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-start gap-2">
                        <AlertTriangle
                          className={`h-4 w-4 mt-0.5 shrink-0 ${
                            alert.severity === 'disruption'
                              ? 'text-red-600 dark:text-red-400'
                              : alert.severity === 'advisory'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-blue-600 dark:text-blue-400'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {alert.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {alert.message}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </section>

      {/* Movie Theatres & Popular Delhi NCR Destinations Discovery */}
      {appSettings.homepageSections.showPopularDestinations &&
        appSettings.features.movieTheatresDiscovery && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Film className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                  <span>Explore Delhi NCR Movie Theatres &amp; Destinations</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Instant nearest metro station, walking distance, and door-to-door journey planning
                </p>
              </div>
              <input
                type="text"
                value={placeFilterQuery}
                onChange={(e) => setPlaceFilterQuery(e.target.value)}
                placeholder="Filter theatres, malls, hospitals..."
                aria-label="Filter destinations"
                className="w-full sm:w-64 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible pb-1">
              {DISCOVERY_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#0B2545] text-white dark:bg-blue-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {DESTINATION_CATEGORY_LABELS[cat]}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {discoveredDestinations.slice(0, 6).map((dest) => (
                <div
                  key={dest.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {dest.name}
                      </h3>
                      <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {dest.address}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        Nearest: {dest.nearestStation.name}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {dest.distanceFromStationKm.toFixed(1)} km ({dest.walkMinutesFromStation} min walk)
                      </span>
                    </div>
                    {dest.previewTimeMin !== null && dest.previewCostInr !== null && (
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        From {originPlace?.name.split('(')[0].trim()}: ~{dest.previewTimeMin} min · Est. ₹{dest.previewCostInr}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => calculateDoorToDoorRoute(originPlace ?? undefined, dest)}
                    className="min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Plan Route Here</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

      {/* Secondary Row: Nearby Stations, Favourites & Recent Journeys */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {appSettings.homepageSections.showNearbyStations && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t.nearbyStations}
              </h2>
              <button
                type="button"
                onClick={handleLocateMe}
                disabled={nearbyStatus === 'loading'}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{nearbyStatus === 'loading' ? t.locating : t.locateMe}</span>
              </button>
            </div>

            {nearbyStatus === 'idle' && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Allow location access on demand to find the closest Delhi Metro stations using GPS coordinates.
              </p>
            )}

            {nearbyStatus === 'error' && (
              <div className="space-y-3">
                <p className="text-xs text-amber-700 dark:text-amber-400">{nearbyError}</p>
                <button
                  type="button"
                  onClick={handleCentralDelhiFallback}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Show stations near Connaught Place
                </button>
              </div>
            )}

            {nearbyStatus === 'ready' && (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {nearbyStations.map(({ station, distanceKm }) => (
                  <li key={station.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openStationDetails(station.id)}
                        className="text-left min-w-0 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                      >
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {language === 'hi' ? station.hindiName : station.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2">
                          {station.lines.slice(0, 2).map((lid) => (
                            <LineIndicator key={lid} lineId={lid} compact />
                          ))}
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {distanceKm.toFixed(1)} km
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setOriginPlace({
                              id: `station:${station.id}`,
                              name: `${station.name} Metro Station`,
                              address: station.hindiName,
                              category: 'metro_station',
                              lat: station.lat,
                              lng: station.lng,
                              stationId: station.id,
                            });
                            setFromStationId(station.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          From
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {appSettings.homepageSections.showFavourites && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t.favouriteStations}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t.savedLocally}
              </span>
            </div>

            {favourites.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No favourite stations saved yet. Open any station page to bookmark it locally.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {favourites.slice(0, 5).map((fav) => {
                  const st = getStationById(fav.stationId);
                  return (
                    <li key={fav.stationId} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openStationDetails(fav.stationId)}
                          className="min-w-0 flex items-center gap-2 text-left hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                        >
                          <Heart
                            className="h-3.5 w-3.5 text-rose-500 fill-rose-500 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {st ? (language === 'hi' ? st.hindiName : st.name) : fav.stationName}
                          </span>
                        </button>
                        {st && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {st.lines.slice(0, 2).map((lid) => (
                              <LineIndicator key={lid} lineId={lid} compact />
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {appSettings.homepageSections.showRecentJourneys && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t.recentSearches}
              </h2>
              {journeyHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearJourneyHistory()}
                  aria-label="Clear recent journey history"
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {journeyHistory.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Your recent route searches will appear here on this device for one-tap replay.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {journeyHistory.slice(0, 5).map((item) => (
                  <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => calculateAndOpenRoute(item.fromStationId, item.toStationId)}
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 truncate flex items-center gap-1.5">
                          <span className="truncate">{item.fromStationName}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="truncate">{item.toStationName}</span>
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>{item.durationMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span>₹{item.fareInr}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.interchanges === 0
                            ? 'Direct'
                            : `${item.interchanges} change${item.interchanges > 1 ? 's' : ''}`}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
