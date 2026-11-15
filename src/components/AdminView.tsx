import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Lock,
  LogIn,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import { buildMetroNetworkDatabase } from '../data/metroDatabase.ts';
import { validateMetroNetworkDatabase } from '../shared/networkValidator.ts';
import type { FareRuleSlab, LineStatus } from '../shared/types.ts';

type AdminSubTab = 'alerts' | 'fares' | 'stations' | 'lines' | 'database';

export const AdminView: React.FC = () => {
  const {
    t,
    user,
    isAdmin,
    signInWithGoogle,
    lines,
    stations,
    fareConfig,
    alerts,
    saveAdminStation,
    saveAdminLine,
    saveAdminFareRules,
    publishServiceAlert,
    removeServiceAlert,
  } = useMetro();

  const [subTab, setSubTab] = useState<AdminSubTab>('alerts');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  // Alert form state
  const [alertLineId, setAlertLineId] = useState<string>('all');
  const [alertSeverity, setAlertSeverity] = useState<'info' | 'advisory' | 'disruption'>('advisory');
  const [alertTitle, setAlertTitle] = useState<string>('');
  const [alertMessage, setAlertMessage] = useState<string>('');

  // Fare slabs local draft
  const [draftSlabs, setDraftSlabs] = useState<FareRuleSlab[]>(() =>
    fareConfig.slabs.map((s) => ({ ...s }))
  );

  // Station form state
  const [stationId, setStationId] = useState<string>('');
  const [stationName, setStationName] = useState<string>('');
  const [stationHindi, setStationHindi] = useState<string>('');
  const [stationLine, setStationLine] = useState<string>('yellow');
  const [stationLat, setStationLat] = useState<string>('28.6328');
  const [stationLng, setStationLng] = useState<string>('77.2197');
  const [stationFirstTrain, setStationFirstTrain] = useState<string>('05:30');
  const [stationLastTrain, setStationLastTrain] = useState<string>('23:15');
  const [stationParking, setStationParking] = useState<string>('Two-wheeler & Bicycle parking');

  // Line form state
  const [newLineId, setNewLineId] = useState<string>('');
  const [newLineName, setNewLineName] = useState<string>('');
  const [newLineColor, setNewLineColor] = useState<string>('#0EA5E9');

  const normalizedDb = useMemo(
    () =>
      buildMetroNetworkDatabase({
        lines,
        stations,
        fareConfig,
        alerts,
      }),
    [lines, stations, fareConfig, alerts]
  );

  const validationReport = useMemo(
    () => validateMetroNetworkDatabase(normalizedDb),
    [normalizedDb]
  );

  const handleDownloadDatabaseJson = () => {
    const blob = new Blob([JSON.stringify(normalizedDb, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `delhi-ncr-metro-db-${normalizedDb.metadata.lastVerifiedDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Normalized Delhi NCR metro database JSON exported.');
  };

  const notify = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3200);
  };

  const handlePublishAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTitle.trim() || !alertMessage.trim()) {
      setErrorMsg('Please enter both an alert title and message.');
      return;
    }
    setSaving(true);
    try {
      await publishServiceAlert({
        lineId: alertLineId,
        severity: alertSeverity,
        title: alertTitle.trim(),
        message: alertMessage.trim(),
        active: true,
      });
      setAlertTitle('');
      setAlertMessage('');
      notify('Service alert published to the network.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish alert.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFares = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAdminFareRules({
        ...fareConfig,
        slabs: draftSlabs,
        lastUpdated: new Date().toISOString().slice(0, 10),
      });
      notify('Fare rules updated live across route planner and calculator.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save fare rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stationId.trim() || !stationName.trim()) {
      setErrorMsg('Station ID (slug) and Name are required.');
      return;
    }
    setSaving(true);
    try {
      await saveAdminStation({
        id: stationId.trim().toLowerCase().replace(/\s+/g, '-'),
        name: stationName.trim(),
        hindiName: stationHindi.trim() || stationName.trim(),
        lines: [stationLine],
        lat: Number(stationLat),
        lng: Number(stationLng),
        firstTrain: stationFirstTrain,
        lastTrain: stationLastTrain,
        parking: stationParking,
      });
      notify(`Station "${stationName.trim()}" saved to active network graph.`);
      setStationId('');
      setStationName('');
      setStationHindi('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save station.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLineId.trim() || !newLineName.trim()) {
      setErrorMsg('Line ID and Line Name are required.');
      return;
    }
    setSaving(true);
    try {
      await saveAdminLine({
        id: newLineId.trim().toLowerCase().replace(/\s+/g, '-'),
        name: newLineName.trim(),
        color: newLineColor,
        status: 'operational',
      });
      notify(`Metro line "${newLineName.trim()}" saved.`);
      setNewLineId('');
      setNewLineName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save line.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-7 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {t.adminTitle}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Manage DMRC stations, corridors, fare slabs, schedules, and service advisories without rebuilding.
            </p>
          </div>

          {!isAdmin && (
            <div className="flex items-center gap-3">
              {!user ? (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Admin Google Sign-In</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Signed in as {user.email} (Read-only preview)</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Sub-tab navigation */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-4">
          {(
            [
              { id: 'alerts', label: `Service Alerts (${alerts.length})` },
              { id: 'fares', label: `Fare Rules (${fareConfig.slabs.length} slabs)` },
              { id: 'stations', label: `Stations (${stations.length})` },
              { id: 'lines', label: `Metro Lines (${lines.length})` },
              { id: 'database', label: 'Database & Validation' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === tab.id
                  ? 'bg-[#0B2545] text-white dark:bg-blue-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-300"
          >
            {errorMsg}
          </div>
        )}

        {/* Tab 1: Service Alerts */}
        {subTab === 'alerts' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handlePublishAlert} className="lg:col-span-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Publish Service Advisory
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Corridor
                </label>
                <select
                  value={alertLineId}
                  onChange={(e) => setAlertLineId(e.target.value)}
                  disabled={!isAdmin}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Lines</option>
                  {lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Severity
                </label>
                <select
                  value={alertSeverity}
                  onChange={(e) =>
                    setAlertSeverity(e.target.value as 'info' | 'advisory' | 'disruption')
                  }
                  disabled={!isAdmin}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="info">Information</option>
                  <option value="advisory">Advisory</option>
                  <option value="disruption">Service Disruption</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={alertTitle}
                  onChange={(e) => setAlertTitle(e.target.value)}
                  disabled={!isAdmin}
                  placeholder="e.g. Weekend Maintenance on Yellow Line"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Message
                </label>
                <textarea
                  rows={3}
                  value={alertMessage}
                  onChange={(e) => setAlertMessage(e.target.value)}
                  disabled={!isAdmin}
                  placeholder="Clear commuter guidance..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={!isAdmin || saving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{isAdmin ? 'Publish Alert' : 'Sign in as Admin to Publish'}</span>
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Active Network Advisories
              </h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {alerts.map((al) => (
                  <li key={al.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className="h-4 w-4 mt-0.5 text-amber-600 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {al.title}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {al.message}
                        </p>
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void removeServiceAlert(al.id)}
                        aria-label={`Delete alert ${al.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Tab 2: Configurable Fare Rules */}
        {subTab === 'fares' && (
          <form onSubmit={handleSaveFares} className="mt-6 space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Distance Slab</th>
                    <th className="py-2 px-3">Max Km</th>
                    <th className="py-2 px-3">Mon–Sat (₹)</th>
                    <th className="py-2 px-3">Sun/Holiday (₹)</th>
                    <th className="py-2 pl-3">Smart Card Disc (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {draftSlabs.map((slab, idx) => (
                    <tr key={slab.id}>
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">
                        {slab.label}
                      </td>
                      <td className="py-2 px-3 font-mono">{slab.maxKm}</td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min={0}
                          max={500}
                          disabled={!isAdmin}
                          value={slab.weekdayFare}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftSlabs((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, weekdayFare: val } : item
                              )
                            );
                          }}
                          className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min={0}
                          max={500}
                          disabled={!isAdmin}
                          value={slab.holidayFare}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftSlabs((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, holidayFare: val } : item
                              )
                            );
                          }}
                          className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="py-2 pl-3">
                        <input
                          type="number"
                          min={0}
                          max={50}
                          disabled={!isAdmin}
                          value={slab.smartCardDiscountPct}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftSlabs((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, smartCardDiscountPct: val }
                                  : item
                              )
                            );
                          }}
                          className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="submit"
              disabled={!isAdmin || saving}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{isAdmin ? 'Save Fare Rules' : 'Admin Sign-In Required to Edit'}</span>
            </button>
          </form>
        )}

        {/* Tab 3: Station & Schedule Editor */}
        {subTab === 'stations' && (
          <form
            onSubmit={handleSaveStation}
            className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Station ID (or existing ID to update)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                placeholder="e.g. rajiv-chowk or new-station"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Official Name (English)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="Station Name"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Hindi Name
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={stationHindi}
                onChange={(e) => setStationHindi(e.target.value)}
                placeholder="हिंदी नाम"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Primary Metro Line
              </label>
              <select
                disabled={!isAdmin}
                value={stationLine}
                onChange={(e) => setStationLine(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
              >
                {lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Latitude
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={stationLat}
                  onChange={(e) => setStationLat(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Longitude
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={stationLng}
                  onChange={(e) => setStationLng(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  First Train
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={stationFirstTrain}
                  onChange={(e) => setStationFirstTrain(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Last Train
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={stationLastTrain}
                  onChange={(e) => setStationLastTrain(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Parking Details
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={stationParking}
                onChange={(e) => setStationParking(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={!isAdmin || saving}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{isAdmin ? 'Save Station' : 'Admin Sign-In Required'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 4: Metro Lines & Operational Status */}
        {subTab === 'lines' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 divide-y divide-slate-100 dark:divide-slate-800">
              {lines.map((line) => (
                <div
                  key={line.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 rounded-sm shrink-0"
                      style={{ backgroundColor: line.color }}
                    />
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {line.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {line.terminals[0]} ↔ {line.terminals[1]}
                      </div>
                    </div>
                  </div>
                  <select
                    aria-label={`Operational status for ${line.name}`}
                    value={line.status}
                    disabled={!isAdmin}
                    onChange={(e) =>
                      void saveAdminLine({
                        ...line,
                        status: e.target.value as LineStatus,
                      }).then(() => notify(`Updated ${line.name} status.`))
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs"
                  >
                    <option value="operational">Operational</option>
                    <option value="partial">Partial Service</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>
              ))}
            </div>

            <form onSubmit={handleSaveLine} className="lg:col-span-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Add New Metro Corridor
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Line ID
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={newLineId}
                  onChange={(e) => setNewLineId(e.target.value)}
                  placeholder="e.g. golden-line"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Line Name
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={newLineName}
                  onChange={(e) => setNewLineName(e.target.value)}
                  placeholder="e.g. Golden Line"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Line Color
                </label>
                <input
                  type="color"
                  disabled={!isAdmin}
                  value={newLineColor}
                  onChange={(e) => setNewLineColor(e.target.value)}
                  className="h-10 w-20 rounded-lg border border-slate-200 dark:border-slate-700"
                />
              </div>
              <button
                type="submit"
                disabled={!isAdmin || saving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{isAdmin ? 'Add Metro Line' : 'Admin Sign-In Required'}</span>
              </button>
            </form>
          </div>
        )}

        {/* Tab 5: Normalized Database & Integrity Audit */}
        {subTab === 'database' && (
          <div className="mt-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Database className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Normalized NCR Transit Database ({normalizedDb.metadata.version})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Verified {normalizedDb.metadata.lastVerifiedDate} · Graph Reachability:{' '}
                    {validationReport.stats.reachableFromHubCount}/{validationReport.stats.stationsCount} stations
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadDatabaseJson}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export Normalized JSON</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
              {[
                { label: 'Operators', value: normalizedDb.operators.length },
                { label: 'Metro Lines', value: normalizedDb.lines.length },
                { label: 'Stations', value: normalizedDb.stations.length },
                { label: 'Memberships', value: normalizedDb.stationLineMemberships.length },
                { label: 'Track Edges', value: normalizedDb.stationConnections.length },
                { label: 'Interchanges', value: normalizedDb.interchangeConnections.length },
                { label: 'Fare Slabs', value: normalizedDb.fareRules.slabs.length },
                { label: 'Travel Times', value: normalizedDb.travelTimeData.length },
                { label: 'Aliases', value: normalizedDb.stationAliases.length },
                { label: 'Updates', value: normalizedDb.networkUpdates.length },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            <div
              className={`rounded-xl border p-4 text-xs ${
                validationReport.valid
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-red-200 dark:border-red-800 bg-red-50/60 dark:bg-red-950/30 text-red-900 dark:text-red-200'
              }`}
            >
              <div className="font-semibold">
                {validationReport.valid
                  ? 'Integrity Check Passed (0 sequence, edge, or reachability errors)'
                  : `Integrity Errors (${validationReport.errors.length})`}
              </div>
              {validationReport.errors.length > 0 && (
                <ul className="mt-2 list-disc pl-5 space-y-1">
                  {validationReport.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
              <div className="mt-2 text-[11px] opacity-80">
                CLI Validation &amp; Import: Run <code>npm run validate:network</code> or{' '}
                <code>npm run import:network -- --export-json=data/metro-network.json</code>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
