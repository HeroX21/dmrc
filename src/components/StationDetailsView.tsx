import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Accessibility,
  Bus,
  Car,
  Clock,
  Compass,
  Heart,
  Landmark,
  Map as MapIcon,
  MapPin,
  Navigation,
  ShieldCheck,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import {
  PEDESTRIAN_INTERCHANGES,
  SAME_STATION_INTERCHANGE_NOTES,
} from '../data/dmrcNetwork.ts';
import { LineIndicator } from './LineIndicator.tsx';
import { StationAutocomplete } from './StationAutocomplete.tsx';

export const StationDetailsView: React.FC = () => {
  const {
    t,
    lines,
    stations,
    selectedStationId,
    openStationDetails,
    getStationById,
    fromStationId,
    setFromStationId,
    setToStationId,
    calculateAndOpenRoute,
    isFavourite,
    toggleFavourite,
    setActiveTab,
  } = useMetro();

  const station = getStationById(selectedStationId) ?? stations[0];
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!station || !mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: [station.lat, station.lng],
      zoom: 15,
      zoomControl: true,
    });
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
      minZoom: 10,
      maxZoom: 19,
      crossOrigin: true,
    }).addTo(map);

    const primaryColor =
      lines.find((l) => l.id === station.lines[0])?.color ?? '#2563EB';

    L.circleMarker([station.lat, station.lng], {
      radius: 9,
      color: '#0B2545',
      weight: 3,
      fillColor: primaryColor,
      fillOpacity: 1,
    })
      .addTo(map)
      .bindPopup(`<strong>${station.name}</strong><br/>${station.hindiName}`)
      .openPopup();

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [station, lines]);

  if (!station) return null;

  const saved = isFavourite(station.id);
  const pedestrianLinks = PEDESTRIAN_INTERCHANGES.filter(
    (p) => p.stationA === station.id || p.stationB === station.id
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Directory Picker */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-4 sm:p-5 shadow-xs">
        <div className="max-w-xl">
          <StationAutocomplete
            inputId="station-directory-search"
            label={t.stationDetailsTitle}
            value={station.id}
            onChange={(id) => {
              if (id) openStationDetails(id);
            }}
            placeholder="Search any station by name, Hindi, or alias..."
          />
        </div>
      </section>

      {/* Main Station Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-7 shadow-xs space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono uppercase">{station.id}</span>
                <span aria-hidden="true">·</span>
                <span>{station.layout ?? 'Elevated'} Station</span>
                {station.isInterchange && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-blue-700 dark:text-blue-400">
                      Interchange Hub
                    </span>
                  </>
                )}
              </div>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {station.name}
              </h1>
              <p className="mt-0.5 text-base text-slate-600 dark:text-slate-300">
                {station.hindiName}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                {station.lines.map((lid) => (
                  <LineIndicator key={lid} lineId={lid} />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void toggleFavourite(station)}
              aria-pressed={saved}
              className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                saved
                  ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Heart
                className={`h-4 w-4 ${saved ? 'fill-rose-500 text-rose-500' : ''}`}
                aria-hidden="true"
              />
              <span>{saved ? t.removeFromFavourites : t.addToFavourites}</span>
            </button>
          </div>

          {/* Primary Station Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setToStationId(station.id);
                if (fromStationId && fromStationId !== station.id) {
                  calculateAndOpenRoute(fromStationId, station.id);
                } else {
                  setActiveTab('planner');
                }
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:opacity-90 transition-opacity"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>{t.navigateToStation}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFromStationId(station.id);
                setActiveTab('planner');
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>{t.findRoutesFromHere}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              <span>View on Map</span>
            </button>
          </div>

          {/* First / Last Train & Interchange Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>{t.firstTrain} &amp; {t.lastTrain}</span>
              </div>
              <div className="mt-2 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {station.firstTrain} – {station.lastTrain}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {station.scheduleVerified
                  ? 'Verified corridor timetable (subject to direction)'
                  : 'Typical operating window (exact terminal timings vary)'}
                {station.lastVerifiedDate ? ` · Verified ${station.lastVerifiedDate}` : ''}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Car className="h-4 w-4" aria-hidden="true" />
                <span>{t.parking}</span>
              </div>
              <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {station.parking}
              </div>
            </div>
          </div>

          {/* Connected Previous & Next Stations per Line/Branch */}
          {station.sequences.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Adjacent Corridor Stations
              </div>
              <div className="space-y-2">
                {station.sequences.map((seq, idx) => {
                  const prevSt = seq.prevStationId ? getStationById(seq.prevStationId) : null;
                  const nextSt = seq.nextStationId ? getStationById(seq.nextStationId) : null;
                  const lineMeta = lines.find((l) => l.id === seq.lineId);
                  return (
                    <div
                      key={`${seq.lineId}-${seq.branchId ?? 'main'}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 border-t first:border-t-0 border-slate-100 dark:border-slate-800"
                    >
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {lineMeta?.name ?? seq.lineId}
                        {seq.branchId && seq.branchId !== 'main' ? ' (Ring Loop)' : ''}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {prevSt ? (
                          <button
                            type="button"
                            onClick={() => openStationDetails(prevSt.id)}
                            className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400"
                          >
                            ← {prevSt.name}
                          </button>
                        ) : (
                          <span className="text-slate-400">Terminal</span>
                        )}
                        {nextSt ? (
                          <button
                            type="button"
                            onClick={() => openStationDetails(nextSt.id)}
                            className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400"
                          >
                            {nextSt.name} →
                          </button>
                        ) : (
                          <span className="text-slate-400">Terminal</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Interchange Walk Guidance */}
          {(station.isInterchange || pedestrianLinks.length > 0) && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Interchange Connections
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Connects {station.lines.length} metro corridor{station.lines.length === 1 ? '' : 's'}. Typical transfer walk time: ~{station.interchangeWalkMinutes ?? 4} minutes.
              </p>
              {SAME_STATION_INTERCHANGE_NOTES[station.id] && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold">
                    {SAME_STATION_INTERCHANGE_NOTES[station.id].paidAreaTransfer
                      ? 'Paid-area concourse:'
                      : 'Separate fare gate transfer:'}
                  </span>{' '}
                  {SAME_STATION_INTERCHANGE_NOTES[station.id].platformInfo}
                </p>
              )}
              {pedestrianLinks.map((link, idx) => {
                const partnerId = link.stationA === station.id ? link.stationB : link.stationA;
                const partner = getStationById(partnerId);
                return (
                  <p key={idx} className="text-xs text-blue-700 dark:text-blue-400">
                    Unpaid transfer to {partner?.name ?? partnerId}: {link.note} (~{link.walkMinutes} min)
                  </p>
                );
              })}
            </div>
          )}

          {/* Detailed Station Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                <Landmark className="h-4 w-4" aria-hidden="true" />
                <span>{t.landmarks}</span>
              </h2>
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
                {station.nearbyLandmarks.map((lm, i) => (
                  <li key={i}>{lm}</li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                <Bus className="h-4 w-4" aria-hidden="true" />
                <span>{t.feederBus}</span>
              </h2>
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
                {station.feederBus.map((bus, i) => (
                  <li key={i}>{bus}</li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>{t.facilities}</span>
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {station.facilities.join(' · ')}
              </p>
            </div>

            <div>
              <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                <Accessibility className="h-4 w-4" aria-hidden="true" />
                <span>{t.accessibility}</span>
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {station.accessibility}
              </p>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Embedded Location Map */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
              <MapPin className="h-4 w-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span>Station Geographic Location</span>
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {station.lat.toFixed(4)}, {station.lng.toFixed(4)}
            </span>
          </div>
          <div
            ref={mapContainerRef}
            data-testid="station-detail-leaflet-map"
            className="h-80 sm:h-[420px] w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800"
          />
        </div>
      </div>
    </div>
  );
};
