import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Footprints,
  Map as MapIcon,
  Navigation,
  Share2,
  TrainFront,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import type { RouteCategory, RouteOption } from '../shared/types.ts';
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
  } else {
    route.segments.forEach((seg, idx) => {
      lines.push(
        `STEP ${idx + 1}. Board ${seg.lineName} at ${seg.fromStation.name} (Towards ${seg.directionTerminal})`
      );
      lines.push(
        `   Travel ${seg.stationCount - 1} stops (~${seg.durationMinutes} min) to ${seg.toStation.name}`
      );
      const ic = route.interchanges[idx];
      if (ic) {
        lines.push(
          `   -> Interchange at ${ic.station.name}: Change to ${ic.toLineName} towards ${ic.toDirection} (~${ic.walkMinutes} min walk)`
        );
      }
    });
  }

  return lines.join('\n');
}

export const RoutePlannerView: React.FC = () => {
  const {
    t,
    language,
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
    setActiveTab,
    openStationDetails,
  } = useMetro();

  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const getCategoryLabel = (cat: RouteCategory, idx: number) => {
    if (cat === 'recommended') return t.recommended;
    if (cat === 'fastest') return t.fastest;
    if (cat === 'fewest_interchanges') return t.fewestInterchanges;
    return `${t.alternative} ${idx}`;
  };

  const toggleLeg = (idx: number) => {
    setExpandedLegs((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleCopy = async (route: RouteOption) => {
    const text = formatRouteText(route);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(route.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      setCopiedId(route.id);
      setTimeout(() => setCopiedId(null), 2200);
    }
  };

  const handleShare = async (route: RouteOption) => {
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
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareUrl}\n\n${text}`);
      setShareNote('Share link & instructions copied to clipboard');
      setTimeout(() => setShareNote(null), 2600);
    } catch {
      setShareNote('Ready to share: copy the page URL');
      setTimeout(() => setShareNote(null), 2600);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Planner Search Bar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-4 sm:p-6 shadow-xs">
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

          <div className="lg:col-span-3 flex flex-col sm:flex-row lg:flex-col gap-2">
            <button
              type="button"
              onClick={() => calculateAndOpenRoute()}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#133863] dark:hover:bg-blue-700 transition-colors"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>{t.findRoute}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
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

      {/* Error / Empty State */}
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
            Select your stations and click Find Route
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

      {/* Route Options & Step-by-Step Guide */}
      {routeResult && !routeResult.error && routeResult.routes.length > 0 && activeRoute && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Route Option Selector List (Left 4 cols) */}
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

                  {/* Line Sequence Strip */}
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
                          <ArrowRight
                            className="h-3 w-3 text-slate-400"
                            aria-hidden="true"
                          />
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

          {/* Active Route Detail Panel (Right 8 cols) */}
          <div
            className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-7 shadow-xs"
            data-testid="active-route-details"
          >
            {/* Route Header Summary */}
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
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.viewOnMap}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopy(activeRoute)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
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
                  onClick={() => void handleShare(activeRoute)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.shareRoute}</span>
                </button>
              </div>
            </div>

            {/* Key Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-100 dark:border-slate-800 tabular-nums">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Travel Time
                </div>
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
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Interchanges
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                  {activeRoute.interchangeCount}
                </div>
              </div>
            </div>

            {/* Step-by-Step Segment Timeline */}
            <div className="mt-6 space-y-6">
              {activeRoute.segments.map((seg, idx) => {
                const intermediateStations = seg.stations.slice(1, -1);
                const isExpanded = Boolean(expandedLegs[idx]);
                const interchange = activeRoute.interchanges[idx];

                return (
                  <div key={`${seg.lineId}-${idx}`} className="space-y-4">
                    <div className="flex gap-4">
                      {/* Colored vertical track line */}
                      <div className="flex flex-col items-center pt-1">
                        <span
                          className="h-3.5 w-3.5 rounded-full border-2 border-white dark:border-slate-900 ring-2"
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

                      {/* Segment Content */}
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

                        {/* Intermediate Stations Toggle */}
                        <div className="mt-3">
                          {intermediateStations.length > 0 ? (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleLeg(idx)}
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

                        {/* Arrival Station of this Leg */}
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

                    {/* Interchange Instruction Banner */}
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

              {/* Numbered STEP 1..N Turn-by-Turn Journey Guide */}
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
    </div>
  );
};
