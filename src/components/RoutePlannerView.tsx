import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Bus,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Footprints,
  Info,
  Map as MapIcon,
  Navigation,
  Share2,
  TrainFront,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import { NCR_DESTINATIONS } from '../data/ncrDestinations.ts';
import type {
  DoorToDoorJourneyOption,
  MultimodalRankingTag,
  RouteCategory,
  RouteOption,
} from '../shared/types.ts';
import { PlaceAutocomplete } from './PlaceAutocomplete.tsx';
import { StationAutocomplete } from './StationAutocomplete.tsx';

function formatRouteText(route: RouteOption): string {
  const lines: string[] = [
    `Delhi Metro Navigator: ${route.fromStation.name} -> ${route.toStation.name}`,
    `Est. Time: ${route.totalMinutes} min · Stations: ${route.totalStations} · Interchanges: ${route.interchangeCount}`,
    `Fare: ₹${route.fare.singleJourneyFare} (Token/QR) | ₹${route.fare.smartCardFare} (Smart Card)`,
    '',
  ];

  if (route.steps && route.steps.length > 0) {
    for (const step of route.steps) {
      lines.push(`STEP ${step.stepNumber} — ${step.title}`);
      lines.push(`   ${step.description}`);
    }
  }
  return lines.join('\n');
}

function formatDoorToDoorText(option: DoorToDoorJourneyOption): string {
  const lines: string[] = [
    `${option.modeLabel}: ${option.origin.name} -> ${option.destination.name}`,
    `Total Est. Time: ${option.totalMinutes} min · Walking: ${option.totalWalkingMinutes} min (${option.totalWalkingKm} km) · Total Distance: ${option.totalDistanceKm} km · Interchanges: ${option.interchangeCount}`,
    `Verified Metro Fare: ₹${option.verifiedMetroFareInr} (Smart Card ₹${option.verifiedSmartCardFareInr}) | Est. Total Cost: ₹${option.estimatedTotalCostInr}`,
    '',
  ];
  for (const leg of option.legs) {
    lines.push(`STAGE ${leg.stepNumber} [${leg.mode.toUpperCase()}] — ${leg.title}`);
    lines.push(`   ${leg.instruction}`);
  }
  return lines.join('\n');
}

export const RoutePlannerView: React.FC = () => {
  const {
    t,
    language,
    appSettings,
    fromStationId,
    toStationId,
    setFromStationId,
    setToStationId,
    swapStations,
    isHolidayFare,
    setIsHolidayFare,
    routeResult,
    selectedRouteIndex,
    setSelectedRouteIndex,
    activeRoute,
    calculateAndOpenRoute,
    originPlace,
    destinationPlace,
    setOriginPlace,
    setDestinationPlace,
    swapPlaces,
    multimodalResult,
    selectedMultimodalIndex,
    setSelectedMultimodalIndex,
    activeMultimodalRoute,
    calculateDoorToDoorRoute,
    setActiveTab,
    openStationDetails,
  } = useMetro();

  const [modeTab, setModeTab] = useState<'door_to_door' | 'station_to_station'>(
    multimodalResult ? 'door_to_door' : routeResult ? 'station_to_station' : 'door_to_door'
  );
  const [rankingFilter, setRankingFilter] = useState<'all' | MultimodalRankingTag>('all');
  const [expandedLegs, setExpandedLegs] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const effectiveMode =
    multimodalResult && multimodalResult.options.length > 0 && modeTab === 'door_to_door'
      ? 'door_to_door'
      : modeTab;

  const filteredMultimodalOptions = useMemo(() => {
    const opts = multimodalResult?.options ?? [];
    if (rankingFilter === 'all') return opts;
    const matched = opts.filter((o) => o.rankingTags.includes(rankingFilter));
    return matched.length > 0 ? matched : opts;
  }, [multimodalResult, rankingFilter]);

  const displayedMultimodal =
    filteredMultimodalOptions.includes(activeMultimodalRoute!)
      ? activeMultimodalRoute
      : filteredMultimodalOptions[0] ?? null;

  const getCategoryLabel = (cat: RouteCategory, idx: number) => {
    if (cat === 'recommended') return t.recommended;
    if (cat === 'fastest') return t.fastest;
    if (cat === 'fewest_interchanges') return t.fewestInterchanges;
    return `${t.alternative} ${idx}`;
  };

  const toggleLeg = (key: string) => {
    setExpandedLegs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard failure in non-HTTPS contexts
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2200);
  };

  const handleShareStationRoute = async (route: RouteOption) => {
    const shareUrl = `${window.location.origin}/?from=${encodeURIComponent(
      route.fromStation.id
    )}&to=${encodeURIComponent(route.toStation.id)}`;
    const text = formatRouteText(route);

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Delhi Metro: ${route.fromStation.name} to ${route.toStation.name}`,
          text,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback
      }
    }
    await handleCopyText(route.id, `${shareUrl}\n\n${text}`);
    setShareNote('Share link & instructions copied to clipboard');
    setTimeout(() => setShareNote(null), 2600);
  };

  const formatEtaTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const legIcon = (mode: DoorToDoorJourneyOption['legs'][number]['mode']) => {
    if (mode === 'walk' || mode === 'interchange') return <Footprints className="h-3.5 w-3.5" />;
    if (mode === 'auto' || mode === 'cab') return <Car className="h-3.5 w-3.5" />;
    if (mode === 'bus') return <Bus className="h-3.5 w-3.5" />;
    return <TrainFront className="h-3.5 w-3.5" />;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Planner Search Bar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {effectiveMode === 'door_to_door'
              ? 'Door-to-Door Multimodal Planner'
              : 'Station-to-Station Metro Planner'}
          </h1>
          {appSettings.features.doorToDoorPlanner && (
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setModeTab('door_to_door')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  modeTab === 'door_to_door'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Door-to-Door Place
              </button>
              <button
                type="button"
                onClick={() => setModeTab('station_to_station')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  modeTab === 'station_to_station'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Metro Stations Only
              </button>
            </div>
          )}
        </div>

        {modeTab === 'door_to_door' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-4">
              <PlaceAutocomplete
                inputId="planner-origin-place"
                label={t.originPlaceLabel}
                value={originPlace}
                onChange={setOriginPlace}
                placeholder={t.originPlacePlaceholder}
                allowSaveAsHome
                pickTarget="origin"
              />
            </div>

            <div className="lg:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={swapPlaces}
                aria-label={t.swapStations}
                className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="lg:col-span-4">
              <PlaceAutocomplete
                inputId="planner-dest-place"
                label={t.destinationPlaceLabel}
                value={destinationPlace}
                onChange={setDestinationPlace}
                placeholder={t.destinationPlacePlaceholder}
                pickTarget="destination"
              />
            </div>

            <div className="lg:col-span-3">
              <button
                type="button"
                onClick={() => calculateDoorToDoorRoute()}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 transition-opacity"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <span>{t.findSmartJourney}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-4">
              <StationAutocomplete
                inputId="planner-from-station"
                label={t.fromLabel}
                value={fromStationId}
                onChange={setFromStationId}
                placeholder={t.fromPlaceholder}
              />
            </div>

            <div className="lg:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={swapStations}
                aria-label={t.swapStations}
                className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="lg:col-span-4">
              <StationAutocomplete
                inputId="planner-to-station"
                label={t.toLabel}
                value={toStationId}
                onChange={setToStationId}
                placeholder={t.toPlaceholder}
              />
            </div>

            <div className="lg:col-span-3">
              <button
                type="button"
                onClick={() => calculateAndOpenRoute()}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 transition-opacity"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <span>{t.findRoute}</span>
              </button>
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isHolidayFare}
              onChange={(e) => setIsHolidayFare(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>{t.holidayFare} Slab</span>
          </label>

          {shareNote && (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {shareNote}
            </span>
          )}
        </div>
      </section>

      {/* === DOOR-TO-DOOR MULTIMODAL VIEW === */}
      {modeTab === 'door_to_door' && (
        <>
          {multimodalResult?.closureNotices && multimodalResult.closureNotices.length > 0 && (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                {multimodalResult.closureNotices.map((n, i) => (
                  <div key={i}>{n}</div>
                ))}
              </div>
            </div>
          )}

          {multimodalResult?.error && multimodalResult.options.length === 0 && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-5 text-sm text-red-800 dark:text-red-300"
            >
              {multimodalResult.error}
            </div>
          )}

          {!multimodalResult && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-8 text-center">
              <TrainFront className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                Compare Walk, Auto, Cab &amp; Metro Combinations
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Choose any Delhi NCR home address, GPS location, movie theatre, or landmark to compare fastest, cheapest, and least-walking routes.
              </p>
              <button
                type="button"
                onClick={() =>
                  calculateDoorToDoorRoute(
                    originPlace ?? {
                      id: 'station:kashmere-gate',
                      name: 'Kashmere Gate Metro Station',
                      address: 'Kashmere Gate, Delhi',
                      category: 'metro_station',
                      lat: 28.6675,
                      lng: 77.2282,
                      stationId: 'kashmere-gate',
                    },
                    destinationPlace ??
                      NCR_DESTINATIONS.find((d) => d.id === 'pvr-select-citywalk-saket')!
                  )
                }
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
              >
                Plan Sample Door-to-Door Route to PVR Select Citywalk
              </button>
            </div>
          )}

          {multimodalResult && multimodalResult.options.length > 0 && displayedMultimodal && (
            <div className="space-y-4">
              {/* Comparison Criteria Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    'all',
                    'Fastest',
                    'Cheapest',
                    'Least Walking',
                    'Fewest Interchanges',
                    'Most Convenient',
                  ] as const
                ).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setRankingFilter(tag)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      rankingFilter === tag
                        ? 'bg-[#0B2545] text-white dark:bg-blue-600'
                        : 'bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {tag === 'all' ? `All Options (${multimodalResult.options.length})` : tag}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left 4 cols: Multimodal Option Cards */}
                <div className="lg:col-span-4 space-y-3" data-testid="multimodal-options-list">
                  {filteredMultimodalOptions.map((opt) => {
                    const origIdx = multimodalResult.options.findIndex((o) => o.id === opt.id);
                    const isSelected = displayedMultimodal.id === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedMultimodalIndex(origIdx >= 0 ? origIdx : 0);
                          setExpandedLegs({});
                        }}
                        aria-pressed={isSelected}
                        className={`w-full text-left rounded-2xl border p-4 transition-all space-y-2.5 ${
                          isSelected
                            ? 'border-blue-600 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/30 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {opt.modeLabel}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {opt.modeDescription}
                            </div>
                          </div>
                          <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                            {opt.totalMinutes} min
                          </span>
                        </div>

                        {opt.rankingTags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                            {opt.rankingTags.join(' · ')}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          <span>
                            Walk {opt.totalWalkingMinutes} min ({opt.totalWalkingKm.toFixed(1)} km)
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {opt.interchangeCount === 0
                              ? 'Direct'
                              : `${opt.interchangeCount} change${opt.interchangeCount > 1 ? 's' : ''}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {opt.estimatedFirstLastMileInr > 0
                              ? `Est. ₹${opt.estimatedTotalCostInr}`
                              : `₹${opt.verifiedMetroFareInr}`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right 8 cols: Active Door-to-Door Journey Breakdown */}
                <div
                  className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-7 shadow-xs space-y-6"
                  data-testid="active-door-to-door-details"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {displayedMultimodal.modeLabel} · ETA {formatEtaTime(displayedMultimodal.etaIso)}
                      </div>
                      <h2 className="mt-1 font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                        <span>{displayedMultimodal.origin.name}</span>
                        <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        <span>{displayedMultimodal.destination.name}</span>
                      </h2>
                      {displayedMultimodal.boardingStation && displayedMultimodal.alightingStation && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Metro Corridor: {displayedMultimodal.boardingStation.name} →{' '}
                          {displayedMultimodal.alightingStation.name}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('map')}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
                      >
                        <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.viewOnMap}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            displayedMultimodal.id,
                            formatDoorToDoorText(displayedMultimodal)
                          )
                        }
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {copiedId === displayedMultimodal.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            <span>{t.copied}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.copyRoute}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Verified vs Estimated Cost & Distance Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pb-5 border-b border-slate-100 dark:border-slate-800 tabular-nums">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Total Journey Time
                      </div>
                      <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                        {displayedMultimodal.totalMinutes} min
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {displayedMultimodal.interchangeCount === 0
                          ? 'Direct corridor'
                          : `${displayedMultimodal.interchangeCount} interchange${
                              displayedMultimodal.interchangeCount > 1 ? 's' : ''
                            }`}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Walking Time
                      </div>
                      <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                        {displayedMultimodal.totalWalkingMinutes} min
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {displayedMultimodal.totalWalkingKm.toFixed(2)} km walk
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Verified Metro Fare
                      </div>
                      <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                        ₹{displayedMultimodal.verifiedMetroFareInr}
                      </div>
                      {displayedMultimodal.verifiedSmartCardFareInr > 0 && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          ₹{displayedMultimodal.verifiedSmartCardFareInr} Smart Card
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Est. First/Last Mile
                      </div>
                      <div className="mt-0.5 font-mono text-lg font-bold text-amber-700 dark:text-amber-400">
                        {displayedMultimodal.estimatedFirstLastMileInr > 0
                          ? `~₹${displayedMultimodal.estimatedFirstLastMileInr}`
                          : '₹0 (Walk)'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Total Est. ₹{displayedMultimodal.estimatedTotalCostInr}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Total Distance
                      </div>
                      <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                        {displayedMultimodal.totalDistanceKm.toFixed(1)} km
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {displayedMultimodal.totalMetroDistanceKm.toFixed(1)} km Metro
                      </div>
                    </div>
                  </div>

                  {/* Stage-by-Stage Multimodal Timeline */}
                  <ol className="space-y-3">
                    {displayedMultimodal.legs.map((leg) => {
                      const isExpanded = Boolean(expandedLegs[leg.id]);
                      const hasMidStations = (leg.stationsPassed?.length ?? 0) > 2;
                      return (
                        <li
                          key={leg.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5">
                              <span
                                className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-lg text-white shrink-0"
                                style={{
                                  backgroundColor:
                                    leg.lineColor ??
                                    (leg.mode === 'walk'
                                      ? '#475569'
                                      : leg.mode === 'auto'
                                      ? '#D97706'
                                      : leg.mode === 'cab'
                                      ? '#7C3AED'
                                      : '#0EA5E9'),
                                }}
                              >
                                {legIcon(leg.mode)}
                              </span>
                              <div>
                                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                                  Stage {leg.stepNumber}: {leg.title}
                                </div>
                                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                  {leg.instruction}
                                </p>
                              </div>
                            </div>

                            <div className="text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                              <div>
                                {leg.durationMinutes} min · {leg.distanceKm.toFixed(2)} km
                              </div>
                              {leg.isCostEstimate && (leg.estimatedCostInr ?? 0) > 0 && (
                                <div className="text-amber-700 dark:text-amber-400 font-semibold">
                                  Est. ~₹{leg.estimatedCostInr}
                                </div>
                              )}
                              {leg.verifiedMetroFareInr !== undefined && leg.verifiedMetroFareInr > 0 && (
                                <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                  Metro ₹{leg.verifiedMetroFareInr}
                                </div>
                              )}
                            </div>
                          </div>

                          {hasMidStations && leg.stationsPassed && (
                            <div className="pl-8">
                              <button
                                type="button"
                                onClick={() => toggleLeg(leg.id)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  View {leg.stationsPassed.length - 2} intermediate stations
                                </span>
                              </button>
                              {isExpanded && (
                                <ul className="mt-2 space-y-1 border-l border-slate-200 dark:border-slate-700 pl-3">
                                  {leg.stationsPassed.slice(1, -1).map((st) => (
                                    <li key={st.id}>
                                      <button
                                        type="button"
                                        onClick={() => openStationDetails(st.id)}
                                        className="text-xs text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400"
                                      >
                                        {st.name}
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>

                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{displayedMultimodal.costDisclaimer}</span>
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* === STATION-TO-STATION METRO PLANNER VIEW === */}
      {modeTab === 'station_to_station' && (
        <>
          {routeResult?.error && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-5 text-sm text-red-800 dark:text-red-300"
            >
              {routeResult.error}
            </div>
          )}

          {!routeResult && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-8 text-center">
              <TrainFront className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                Select your stations and click Find Metro Route
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Our multi-criteria Dijkstra engine compares fastest, fewest-interchange, and balanced corridors across the entire DMRC network.
              </p>
              <button
                type="button"
                onClick={() => calculateAndOpenRoute('kashmere-gate', 'rajiv-chowk')}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
              >
                Compute Sample Route: Kashmere Gate → Rajiv Chowk
              </button>
            </div>
          )}

          {routeResult && !routeResult.error && routeResult.routes.length > 0 && activeRoute && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 4 cols */}
              <div className="lg:col-span-4 space-y-3" data-testid="route-options-list">
                <h2 className="font-display text-sm font-semibold text-slate-600 dark:text-slate-300">
                  Available Routes ({routeResult.routes.length})
                </h2>
                {routeResult.routes.map((route, idx) => {
                  const isSelected = idx === selectedRouteIndex;
                  return (
                    <button
                      key={route.id}
                      type="button"
                      onClick={() => {
                        setSelectedRouteIndex(idx);
                        setExpandedLegs({});
                      }}
                      aria-pressed={isSelected}
                      className={`w-full text-left rounded-2xl border p-4 transition-all ${
                        isSelected
                          ? 'border-blue-600 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/30 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                          {getCategoryLabel(route.category, idx)}
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                          {route.totalMinutes} {t.minutes}
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {route.segments.map((seg, sIdx) => (
                          <React.Fragment key={`${seg.lineId}-${sIdx}`}>
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                              <span
                                className="h-2.5 w-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: seg.lineColor }}
                              />
                              <span>{seg.lineName}</span>
                            </span>
                            {sIdx < route.segments.length - 1 && (
                              <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {route.totalStations} {t.stationsCount}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {route.interchangeCount === 0
                            ? t.directRoute
                            : `${route.interchangeCount} ${t.interchanges}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          ₹{route.fare.singleJourneyFare}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right 8 cols */}
              <div
                className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-7 shadow-xs"
                data-testid="active-route-details"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                      {getCategoryLabel(activeRoute.category, selectedRouteIndex)}
                    </div>
                    <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                      <span>
                        {language === 'hi'
                          ? activeRoute.fromStation.hindiName
                          : activeRoute.fromStation.name}
                      </span>
                      <ArrowRight className="h-5 w-5 text-slate-400" aria-hidden="true" />
                      <span>
                        {language === 'hi'
                          ? activeRoute.toStation.hindiName
                          : activeRoute.toStation.name}
                      </span>
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('map')}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
                    >
                      <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.viewOnMap}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(activeRoute.id, formatRouteText(activeRoute))}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {copiedId === activeRoute.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          <span>{t.copied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t.copyRoute}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareStationRoute(activeRoute)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.shareRoute}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-100 dark:border-slate-800 tabular-nums">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Travel Time</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                      {activeRoute.totalMinutes} {t.minutes}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Token / Smart Card
                    </div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                      ₹{activeRoute.fare.singleJourneyFare}{' '}
                      <span className="text-xs font-normal text-emerald-700 dark:text-emerald-400">
                        (₹{activeRoute.fare.smartCardFare} Card)
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Stations · Distance
                    </div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                      {activeRoute.totalStations} · {activeRoute.totalDistanceKm} km
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Interchanges</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                      {activeRoute.interchangeCount}
                    </div>
                  </div>
                </div>

                <div className="mt-6 space-y-6">
                  {activeRoute.segments.map((seg, idx) => {
                    const intermediateStations = seg.stations.slice(1, -1);
                    const legKey = `st-${idx}`;
                    const isExpanded = Boolean(expandedLegs[legKey]);
                    const interchange = activeRoute.interchanges[idx];

                    return (
                      <div key={`${seg.lineId}-${idx}`} className="space-y-4">
                        <div className="flex gap-4">
                          <div className="flex flex-col items-center pt-1">
                            <span
                              className="h-3.5 w-3.5 rounded-full border-2 border-white dark:border-slate-900"
                              style={{
                                backgroundColor: seg.lineColor,
                                boxShadow: `0 0 0 2px ${seg.lineColor}`,
                              }}
                            />
                            <span
                              className="my-1 w-1 flex-1 rounded-full min-h-[48px]"
                              style={{ backgroundColor: seg.lineColor }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-full border-2 border-white dark:border-slate-900"
                              style={{
                                backgroundColor: seg.lineColor,
                                boxShadow: `0 0 0 2px ${seg.lineColor}`,
                              }}
                            />
                          </div>

                          <div className="flex-1 min-w-0 pb-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => openStationDetails(seg.fromStation.id)}
                                className="font-display text-base font-bold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 text-left"
                              >
                                {language === 'hi'
                                  ? seg.fromStation.hindiName
                                  : seg.fromStation.name}
                              </button>
                              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                ~{seg.durationMinutes} min · {seg.distanceKm} km
                              </span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <span className="font-semibold" style={{ color: seg.lineColor }}>
                                {t.boardLine}{' '}
                                {language === 'hi' ? seg.lineHindiName : seg.lineName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {t.towards}{' '}
                                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                                  {language === 'hi'
                                    ? seg.directionTerminalHindi
                                    : seg.directionTerminal}
                                </strong>
                              </span>
                            </div>

                            <div className="mt-3">
                              {intermediateStations.length > 0 ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => toggleLeg(legKey)}
                                    aria-expanded={isExpanded}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 py-1"
                                  >
                                    {isExpanded ? (
                                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span>
                                      {seg.stationCount - 1} stops ({intermediateStations.length} intermediate stations)
                                    </span>
                                  </button>

                                  {isExpanded && (
                                    <ul className="mt-2 ml-1 space-y-1.5 border-l border-slate-200 dark:border-slate-700 pl-3">
                                      {intermediateStations.map((mid) => (
                                        <li key={mid.id}>
                                          <button
                                            type="button"
                                            onClick={() => openStationDetails(mid.id)}
                                            className="text-xs text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400"
                                          >
                                            {language === 'hi'
                                              ? `${mid.hindiName} (${mid.name})`
                                              : mid.name}
                                          </button>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </>
                              ) : (
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  1 stop (non-stop next station)
                                </span>
                              )}
                            </div>

                            <div className="mt-3">
                              <button
                                type="button"
                                onClick={() => openStationDetails(seg.toStation.id)}
                                className="font-display text-base font-bold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 text-left"
                              >
                                {language === 'hi'
                                  ? seg.toStation.hindiName
                                  : seg.toStation.name}
                              </button>
                            </div>
                          </div>
                        </div>

                        {interchange && (
                          <div className="ml-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-3 flex items-start gap-3">
                            <Footprints
                              className="h-4 w-4 text-blue-700 dark:text-blue-400 mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 space-y-1">
                              <div>
                                <span className="font-semibold">
                                  Interchange at{' '}
                                  {interchange.targetStation &&
                                  interchange.targetStation.id !== interchange.station.id
                                    ? `${interchange.station.name} → ${interchange.targetStation.name}`
                                    : interchange.station.name}
                                  :
                                </span>{' '}
                                {t.changeTo}{' '}
                                <strong style={{ color: interchange.toLineColor }}>
                                  {interchange.toLineName}
                                </strong>{' '}
                                ({t.towards} {interchange.toDirection}) · ~{interchange.walkMinutes}{' '}
                                {t.minutes} {t.walkApprox}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                <span
                                  className={`font-semibold ${
                                    interchange.paidAreaTransfer
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {interchange.paidAreaTransfer
                                    ? 'Paid-area transfer'
                                    : 'Unpaid-area transfer (exit & re-enter gates)'}
                                </span>{' '}
                                · {interchange.platformInfo}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {activeRoute.steps && activeRoute.steps.length > 0 && (
                    <div
                      data-testid="numbered-journey-steps"
                      className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3"
                    >
                      <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Turn-by-Turn Journey Steps
                      </h3>
                      <ol className="space-y-2.5">
                        {activeRoute.steps.map((step) => (
                          <li
                            key={step.stepNumber}
                            className="rounded-xl border border-slate-100 dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-2.5 flex items-start gap-3"
                          >
                            <span
                              className="mt-0.5 inline-flex items-center justify-center rounded-md px-2 py-0.5 font-mono text-[11px] font-bold text-white shrink-0"
                              style={{ backgroundColor: step.lineColor }}
                            >
                              STEP {step.stepNumber}
                            </span>
                            <div className="min-w-0 text-xs">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {step.title}
                              </div>
                              <p className="mt-0.5 text-slate-600 dark:text-slate-300 leading-relaxed">
                                {step.description}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
