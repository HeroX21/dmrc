import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Calendar, CheckCircle2, Info } from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import { findMetroRoutes } from '../shared/routeEngine.ts';
import { StationAutocomplete } from './StationAutocomplete.tsx';

export const FareCalculatorView: React.FC = () => {
  const {
    t,
    stations,
    lines,
    fareConfig,
    fromStationId,
    toStationId,
    setFromStationId,
    setToStationId,
    swapStations,
    setActiveTab,
  } = useMetro();

  const [isHoliday, setIsHoliday] = useState<boolean>(false);

  const calculation = useMemo(() => {
    return findMetroRoutes(
      fromStationId,
      toStationId,
      stations,
      lines,
      fareConfig,
      { isHoliday }
    );
  }, [fromStationId, toStationId, stations, lines, fareConfig, isHoliday]);

  const primaryRoute = calculation.routes[0] ?? null;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Calculator Inputs & Fare Breakdown */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-7 shadow-xs space-y-6">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {t.fareCalculatorTitle}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
              <span>{fareConfig.sourceLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {t.fareLastUpdated}: {fareConfig.lastUpdated}
              </span>
            </p>
          </div>

          <div className="space-y-3">
            <StationAutocomplete
              inputId="fare-from-station"
              label={t.fromLabel}
              value={fromStationId}
              onChange={setFromStationId}
              placeholder={t.fromPlaceholder}
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={swapStations}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.swapStations}</span>
              </button>
            </div>

            <StationAutocomplete
              inputId="fare-to-station"
              label={t.toLabel}
              value={toStationId}
              onChange={setToStationId}
              placeholder={t.toPlaceholder}
            />
          </div>

          {/* Day Type Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setIsHoliday(false)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  !isHoliday
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Mon – Sat (Standard)
              </button>
              <button
                type="button"
                onClick={() => setIsHoliday(true)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isHoliday
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.holidayFare}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
            >
              Edit Fare Rules in Admin
            </button>
          </div>

          {/* Fare Calculation Result */}
          {calculation.error && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-300"
            >
              {calculation.error}
            </div>
          )}

          {primaryRoute && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-700 tabular-nums">
                <div className="p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {t.singleJourney}
                  </div>
                  <div className="mt-1 font-mono text-3xl font-bold text-slate-900 dark:text-white">
                    ₹{primaryRoute.fare.singleJourneyFare}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Standard Token / QR Ticket
                  </div>
                </div>

                <div className="p-4 bg-blue-50/40 dark:bg-blue-950/20">
                  <div className="text-xs font-medium text-blue-800 dark:text-blue-300">
                    {t.smartCard}
                  </div>
                  <div className="mt-1 font-mono text-3xl font-bold text-[#0B2545] dark:text-blue-300">
                    ₹{primaryRoute.fare.smartCardFare}
                  </div>
                  <div className="mt-1 text-[11px] text-blue-700 dark:text-blue-400">
                    NCMC &amp; DMRC Smart Card
                  </div>
                </div>

                <div className="p-4 bg-emerald-50/40 dark:bg-emerald-950/20">
                  <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                    {t.offPeakSmartCard}
                  </div>
                  <div className="mt-1 font-mono text-3xl font-bold text-emerald-800 dark:text-emerald-300">
                    ₹{primaryRoute.fare.offPeakSmartCardFare}
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                    Before 8AM · 12–5PM · After 9PM
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                  <span>Shortest Distance: {primaryRoute.fare.distanceKm} km</span>
                  <span aria-hidden="true">·</span>
                  <span>Matched Slab: {primaryRoute.fare.slabLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Est. Time: {primaryRoute.totalMinutes} min</span>
                </div>

                <ul className="space-y-1.5 pt-2">
                  {primaryRoute.fare.concessionNotes.map((note, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>

        {/* Right 5 cols: Verified Fare Slab Table */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Configurable DMRC Fare Slabs
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              All fare calculations are derived dynamically from this ruleset.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Distance Slab</th>
                  <th className="py-2.5 px-3 text-right font-medium">Mon–Sat</th>
                  <th className="py-2.5 px-3 text-right font-medium">Sun/Holiday</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Card Disc.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {fareConfig.slabs.map((slab) => {
                  const isMatched =
                    primaryRoute?.fare.slabLabel.includes(slab.label);
                  return (
                    <tr
                      key={slab.id}
                      className={
                        isMatched
                          ? 'bg-blue-50/70 dark:bg-blue-950/40 font-semibold text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }
                    >
                      <td className="py-2.5 pr-3">{slab.label}</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        ₹{slab.weekdayFare}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        ₹{slab.holidayFare}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono">
                        {slab.smartCardDiscountPct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3.5 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
            <span>
              Estimates are based on shortest track distance between selected stations. Rapid Metro Gurugram (₹{fareConfig.rapidMetroFare}) and Airport Express (capped at ₹{fareConfig.airportExpressMaxFare}) apply dedicated corridor rules.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
