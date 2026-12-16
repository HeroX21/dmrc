import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gauge,
  GitBranch,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Map as MapIcon,
  MapPin,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Ticket,
  TrainFront,
  Trash2,
  UserCog,
  XCircle,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import { AdminLoginView } from './AdminLoginView.tsx';
import { AdminManagementPanel } from './AdminManagementPanel.tsx';
import type {
  AdminPermissionKey,
  AllowedSyncIntervalMinutes,
  AppSettings,
  FareRuleSlab,
  LineStatus,
  NetworkUpdateProposal,
  OperatorId,
  UpdateEntityType,
} from '../shared/types.ts';

const SYNC_FREQUENCY_OPTIONS: Array<{ value: AllowedSyncIntervalMinutes; label: string }> = [
  { value: 15, label: '15 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 60, label: '1 hour (Default)' },
  { value: 360, label: '6 hours' },
  { value: 1440, label: '24 hours' },
];

type AdminSectionId =
  | 'overview'
  | 'lines'
  | 'stations'
  | 'interchanges'
  | 'fares'
  | 'journey_time'
  | 'auto_sync'
  | 'new_line'
  | 'map_config'
  | 'branding'
  | 'app_settings'
  | 'admin_users'
  | 'audit_security';

interface NavSectionItem {
  id: AdminSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: AdminPermissionKey;
}

const ADMIN_SECTIONS: NavSectionItem[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'lines', label: 'Metro Lines & Alerts', icon: TrainFront, permission: 'manage_lines' },
  { id: 'stations', label: 'Metro Stations', icon: MapPin, permission: 'manage_stations' },
  { id: 'interchanges', label: 'Interchanges', icon: ArrowLeftRight, permission: 'manage_interchanges' },
  { id: 'fares', label: 'Fare Management', icon: Ticket, permission: 'manage_fares' },
  { id: 'journey_time', label: 'Journey Time Config', icon: Gauge, permission: 'manage_journey_time' },
  { id: 'auto_sync', label: 'Data Synchronization', icon: RefreshCw, permission: 'manage_sync' },
  { id: 'new_line', label: 'New Metro Line', icon: GitBranch, permission: 'manage_lines' },
  { id: 'map_config', label: 'Map Configuration', icon: MapIcon, permission: 'manage_map_config' },
  { id: 'branding', label: 'Branding & Theme', icon: Palette, permission: 'manage_branding' },
  { id: 'app_settings', label: 'Application Settings', icon: Sliders, permission: 'manage_app_settings' },
  { id: 'admin_users', label: 'Administrators', icon: UserCog, permission: 'manage_admins' },
  { id: 'audit_security', label: 'Security & Audit Logs', icon: Lock },
];

export const AdminView: React.FC = () => {
  const {
    authReady,
    isAdmin,
    adminProfile,
    hasPermission,
    signOutAdmin,
    appSettings,
    networkVersion,
    saveAppSettings,
    saveBrandingSettings,
    saveMapConfig,
    saveJourneyTimeConfig,
    saveInterchangeStation,
    lines,
    stations,
    fareConfig,
    alerts,
    closures,
    myAdminSessions,
    adminAuditLogs,
    autoSyncState,
    refreshAdminOverview,
    saveAdminStation,
    saveAdminLine,
    saveAdminFareRules,
    publishServiceAlert,
    removeServiceAlert,
    addStationClosure,
    removeStationClosure,
    triggerAutoSyncNow,
    verifyNetworkIntegrity,
    approveSyncProposal,
    rejectSyncProposal,
    rollbackNetworkVersion,
    toggleSyncSource,
    updateSyncSchedule,
    stageSyncProposal,
  } = useMetro();

  const visibleSections = useMemo(
    () =>
      ADMIN_SECTIONS.filter((item) => !item.permission || hasPermission(item.permission)),
    [hasPermission]
  );

  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  // If current section becomes inaccessible due to permission change, snap to overview
  useEffect(() => {
    if (!visibleSections.some((s) => s.id === activeSection)) {
      setActiveSection('overview');
    }
  }, [visibleSections, activeSection]);

  // Confirmations
  const [confirmDeleteAlertId, setConfirmDeleteAlertId] = useState<string | null>(null);
  const [confirmRollbackVersionId, setConfirmRollbackVersionId] = useState<string | null>(null);
  const [confirmRemoveClosureId, setConfirmRemoveClosureId] = useState<string | null>(null);

  // Settings / Branding / Map / JourneyTime Drafts synced with live appSettings
  const [settingsDraft, setSettingsDraft] = useState<AppSettings>(() => ({ ...appSettings }));
  useEffect(() => {
    setSettingsDraft(appSettings);
  }, [appSettings]);

  // Fare slabs local draft
  const [draftSlabs, setDraftSlabs] = useState<FareRuleSlab[]>(() =>
    fareConfig.slabs.map((s) => ({ ...s }))
  );
  useEffect(() => {
    setDraftSlabs(fareConfig.slabs.map((s) => ({ ...s })));
  }, [fareConfig.slabs]);

  // Auto-sync controls
  const [scheduleInput, setScheduleInput] = useState<AllowedSyncIntervalMinutes>(60);
  useEffect(() => {
    if (autoSyncState?.syncIntervalMinutes) {
      setScheduleInput(autoSyncState.syncIntervalMinutes);
    }
  }, [autoSyncState?.syncIntervalMinutes]);
  const [showStageForm, setShowStageForm] = useState<boolean>(false);
  const [stageTitle, setStageTitle] = useState<string>('');
  const [stageSummary, setStageSummary] = useState<string>('');
  const [stageEntityType, setStageEntityType] = useState<UpdateEntityType>('project');
  const [stageOpFlag, setStageOpFlag] = useState<string>('planned');
  const [stagePayloadId, setStagePayloadId] = useState<string>('golden-line-aerocity-tughlakabad');
  const [stagePayloadName, setStagePayloadName] = useState<string>('Golden Line (Aerocity – Tughlakabad)');

  // Temporary Closure & Alert Forms
  const [closureTargetType, setClosureTargetType] = useState<'station' | 'line'>('station');
  const [closureTargetId, setClosureTargetId] = useState<string>('rajiv-chowk');
  const [closureReason, setClosureReason] = useState<string>('Scheduled platform maintenance');
  const [alertLineId, setAlertLineId] = useState<string>('all');
  const [alertSeverity, setAlertSeverity] = useState<'info' | 'advisory' | 'disruption'>('advisory');
  const [alertTitle, setAlertTitle] = useState<string>('');
  const [alertMessage, setAlertMessage] = useState<string>('');

  // Station form state + lookup
  const [stationSearchQuery, setStationSearchQuery] = useState<string>('');
  const [stationId, setStationId] = useState<string>('');
  const [stationName, setStationName] = useState<string>('');
  const [stationHindi, setStationHindi] = useState<string>('');
  const [stationLine, setStationLine] = useState<string>('yellow');
  const [stationLat, setStationLat] = useState<string>('28.6328');
  const [stationLng, setStationLng] = useState<string>('77.2197');
  const [stationFirstTrain, setStationFirstTrain] = useState<string>('05:30');
  const [stationLastTrain, setStationLastTrain] = useState<string>('23:15');
  const [stationParking, setStationParking] = useState<string>('Two-wheeler & Bicycle parking');

  // Interchange management state
  const [interchangeFilter, setInterchangeFilter] = useState<string>('');
  const [interchangeWalkDrafts, setInterchangeWalkDrafts] = useState<Record<string, number>>({});

  // New Metro Line creation form state
  const [newLineId, setNewLineId] = useState<string>('');
  const [newLineCode, setNewLineCode] = useState<string>('');
  const [newLineName, setNewLineName] = useState<string>('');
  const [newLineHindiName, setNewLineHindiName] = useState<string>('');
  const [newLineColor, setNewLineColor] = useState<string>('#0EA5E9');
  const [newLineOperator, setNewLineOperator] = useState<OperatorId>('DMRC');
  const [newLineTerminalA, setNewLineTerminalA] = useState<string>('');
  const [newLineTerminalB, setNewLineTerminalB] = useState<string>('');
  const [newLinePeakMin, setNewLinePeakMin] = useState<number>(5);
  const [newLineOffPeakMin, setNewLineOffPeakMin] = useState<number>(8);

  const interchangeStations = useMemo(() => {
    const q = interchangeFilter.trim().toLowerCase();
    return stations
      .filter((s) => s.isInterchange || s.lines.length > 1)
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          s.lines.some((l) => l.toLowerCase().includes(q))
      );
  }, [stations, interchangeFilter]);

  const filteredStationsForEditor = useMemo(() => {
    const q = stationSearchQuery.trim().toLowerCase();
    const list = q
      ? stations.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.id.toLowerCase().includes(q) ||
            s.hindiName.includes(q)
        )
      : stations;
    return list.slice(0, 12);
  }, [stations, stationSearchQuery]);

  const notify = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 4000);
  };

  const handleError = (msg: string) => {
    setStatusMsg('');
    setErrorMsg(msg);
  };

  // === Gate Check ===
  if (!authReady) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
        Checking administrator session...
      </div>
    );
  }

  if (!isAdmin) {
    return <AdminLoginView />;
  }

  // === Authenticated Admin Action Handlers ===

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveBrandingSettings({
        appName: settingsDraft.appName,
        tagline: settingsDraft.tagline,
        logoUrl: settingsDraft.logoUrl,
        faviconUrl: settingsDraft.faviconUrl,
        primaryColor: settingsDraft.primaryColor,
        secondaryColor: settingsDraft.secondaryColor,
        lightBackgroundColor: settingsDraft.lightBackgroundColor,
        darkBackgroundColor: settingsDraft.darkBackgroundColor,
        fontFamily: settingsDraft.fontFamily,
        defaultTheme: settingsDraft.defaultTheme,
        navStyle: settingsDraft.navStyle,
      });
      notify('Application branding & theme saved and applied live.');
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Failed to save branding.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMapConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveMapConfig(settingsDraft.mapDefaults);
      notify('Interactive map style, default zoom, and pin settings updated.');
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Failed to save map configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveJourneyTime = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveJourneyTimeConfig(settingsDraft.journeyTimeConfig);
      notify('Journey speed, dwell time, and interchange walking times updated live.');
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Failed to update journey timings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAppSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAppSettings(settingsDraft);
      notify('Application settings, feature toggles, and banners saved.');
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Failed to save application settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunSync = async () => {
    setSaving(true);
    try {
      const job = await triggerAutoSyncNow(false);
      notify(
        `Sync finished: checked ${job.sourcesChecked} official sources (${job.sourcesHealthy} healthy), ${job.proposalsCreated} new candidates.`
      );
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Sync run failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyNetwork = async () => {
    setSaving(true);
    try {
      const result = await verifyNetworkIntegrity();
      if (result.valid) {
        notify('Network graph integrity check passed with 0 errors.');
      } else {
        handleError(`Integrity issues found: ${result.errors.join(' | ')}`);
      }
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleStageProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageTitle.trim() || !stageSummary.trim()) {
      handleError('Proposal title and summary are required.');
      return;
    }
    setSaving(true);
    try {
      const prop = await stageSyncProposal({
        title: stageTitle.trim(),
        summary: stageSummary.trim(),
        entityType: stageEntityType,
        changeType: 'update',
        operationalStatusFlag: stageOpFlag,
        previousValue: null,
        newValue: {
          id: stagePayloadId.trim(),
          name: stagePayloadName.trim(),
          operationalStatus: stageOpFlag,
        },
      });
      setStageTitle('');
      setStageSummary('');
      setShowStageForm(false);
      notify(`Staged proposal "${prop.title}" under category ${prop.category}.`);
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Failed to stage proposal.');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveProposal = async (proposal: NetworkUpdateProposal) => {
    setSaving(true);
    try {
      await approveSyncProposal(proposal.id);
      notify(
        proposal.category === 'B_planned_future'
          ? `Approved "${proposal.title}" as Future Planned Project (excluded from active routing).`
          : `Approved & published "${proposal.title}".`
      );
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Approval blocked.');
    } finally {
      setSaving(false);
    }
  };

  const handleRejectProposal = async (proposalId: string) => {
    setSaving(true);
    try {
      await rejectSyncProposal(proposalId);
      notify('Proposal marked as rejected.');
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Reject failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRollback = async (versionId: string) => {
    setSaving(true);
    try {
      await rollbackNetworkVersion(versionId);
      setConfirmRollbackVersionId(null);
      notify('Rolled back active metro network to selected snapshot.');
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closureTargetId || !closureReason.trim()) {
      handleError('Please select a station or corridor and specify a reason.');
      return;
    }
    const targetName =
      closureTargetType === 'station'
        ? stations.find((s) => s.id === closureTargetId)?.name ?? closureTargetId
        : lines.find((l) => l.id === closureTargetId)?.name ?? closureTargetId;
    setSaving(true);
    try {
      await addStationClosure({
        targetType: closureTargetType,
        targetId: closureTargetId,
        targetName,
        reason: closureReason.trim(),
      });
      notify(`Temporary closure activated for ${targetName}.`);
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Failed to activate closure.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTitle.trim() || !alertMessage.trim()) {
      handleError('Please enter both an alert title and message.');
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
      handleError(err instanceof Error ? err.message : 'Failed to publish alert.');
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
      handleError(err instanceof Error ? err.message : 'Failed to save fare rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stationId.trim() || !stationName.trim()) {
      handleError('Station ID (slug) and Name are required.');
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
      handleError(err instanceof Error ? err.message : 'Failed to save station.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNewLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLineId.trim() || !newLineName.trim()) {
      handleError('Line ID and Line Name are required.');
      return;
    }
    setSaving(true);
    try {
      const slug = newLineId.trim().toLowerCase().replace(/\s+/g, '-');
      await saveAdminLine({
        id: slug,
        code: (newLineCode.trim() || slug.slice(0, 2)).toUpperCase(),
        name: newLineName.trim(),
        hindiName: newLineHindiName.trim() || newLineName.trim(),
        color: newLineColor,
        operator: newLineOperator,
        terminals: [
          newLineTerminalA.trim() || newLineName.trim(),
          newLineTerminalB.trim() || newLineName.trim(),
        ],
        frequencyPeakMin: Number(newLinePeakMin) || 5,
        frequencyOffPeakMin: Number(newLineOffPeakMin) || 8,
        status: 'operational',
      });
      notify(`Metro line "${newLineName.trim()}" saved to network.`);
      setNewLineId('');
      setNewLineCode('');
      setNewLineName('');
      setNewLineHindiName('');
      setNewLineTerminalA('');
      setNewLineTerminalB('');
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Failed to save line.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInterchangeWalk = async (stationIdTarget: string, fallbackMinutes: number) => {
    const minutes = interchangeWalkDrafts[stationIdTarget] ?? fallbackMinutes;
    setSaving(true);
    try {
      await saveInterchangeStation({ stationId: stationIdTarget, walkMinutes: minutes });
      notify(`Updated interchange walking duration to ${minutes} min.`);
    } catch (err) {
      handleError(err instanceof Error ? err.message : 'Failed to update interchange.');
    } finally {
      setSaving(false);
    }
  };

  const proposals = autoSyncState?.proposals ?? [];
  const pendingCount = proposals.filter((p) => p.status === 'pending').length;
  const approvedCount = proposals.filter((p) => p.status === 'approved').length;
  const rejectedCount = proposals.filter(
    (p) => p.status === 'rejected' || p.status === 'blocked_validation'
  ).length;
  const futureCount = proposals.filter((p) => p.category === 'B_planned_future').length;
  const sources = autoSyncState?.sources ?? [];
  const healthySources = sources.filter((s) => s.health === 'reachable').length;
  const failedJobsCount = (autoSyncState?.jobs ?? []).filter((j) => j.status === 'failed').length;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Control Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex flex-wrap items-center gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {adminProfile?.email} ({adminProfile?.role?.replace('_', ' ').toUpperCase()})
              </span>
              <span className="text-slate-400 dark:text-slate-500">·</span>
              <span className="text-slate-500 dark:text-slate-400 font-normal">
                {adminProfile?.authMethod === 'password' ? 'HTTP-Only Session' : 'Google Admin SSO'}
              </span>
            </div>
            <h1 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {appSettings.appName} — Control Center
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Network v{networkVersion} · {stations.length} Stations · {lines.length} Lines · {closures.length} Closures
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshAdminOverview()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void signOutAdmin()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banners */}
      {statusMsg && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-300 flex items-center gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Responsive Mobile Navigation Strip */}
      <div className="lg:hidden overflow-x-auto pb-1">
        <div className="inline-flex gap-1.5 min-w-full">
          {visibleSections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#0B2545] text-white dark:bg-blue-600'
                    : 'bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Left Sidebar + Workspace Content */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <aside className="hidden lg:block w-64 shrink-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-3 space-y-1">
          {visibleSections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#0B2545] text-white dark:bg-blue-600'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{sec.label}</span>
                </span>
                {sec.id === 'auto_sync' && pendingCount > 0 && (
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-mono bg-amber-500 text-white">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <section className="flex-1 min-w-0 w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-5 sm:p-6 shadow-xs">
          {/* 1. DASHBOARD OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  System Overview &amp; Health
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time operational snapshot across metro corridors, transit configuration, and administrator access.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                {[
                  { label: 'Active Stations', value: stations.length, sub: `${interchangeStations.length} interchanges` },
                  { label: 'Metro Lines', value: lines.length, sub: `${closures.length} closures · ${alerts.length} alerts` },
                  {
                    label: 'Auto-Sync Engine',
                    value: (autoSyncState?.syncStatus ?? 'idle').toUpperCase(),
                    sub: `${pendingCount} pending proposals`,
                  },
                  {
                    label: 'Security & Sessions',
                    value: `${myAdminSessions.length || 1} Active`,
                    sub: `${adminAuditLogs.length} recent audit logs`,
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4"
                  >
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{card.label}</div>
                    <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
                      {card.value}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {card.sub}
                    </div>
                  </div>
                ))}
              </div>

              {/* Active Speed & Map Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Current Transit Timing &amp; Map Defaults
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 font-mono">
                    <div>
                      Train Speed: {appSettings.journeyTimeConfig.averageTrainSpeedKmh} km/h · Dwell:{' '}
                      {appSettings.journeyTimeConfig.stationDwellSeconds}s
                    </div>
                    <div>
                      Interchange Walk Default: {appSettings.journeyTimeConfig.defaultInterchangeWalkMinutes} min
                    </div>
                    <div>
                      Map Mode: {appSettings.mapDefaults.defaultMode} · Style: {appSettings.mapDefaults.mapStyle} ·
                      Zoom {appSettings.mapDefaults.defaultZoom}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Your Role &amp; Module Permissions
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Signed in as <span className="font-semibold">{adminProfile?.name}</span> (
                    <span className="font-mono">{adminProfile?.role}</span>).
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {visibleSections
                      .filter((s) => s.id !== 'overview')
                      .map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setActiveSection(s.id)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {s.label}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. METRO LINES MANAGEMENT, CLOSURES & ALERTS */}
          {activeSection === 'lines' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Metro Lines, Closures &amp; Service Advisories
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Update corridor operational status, activate emergency closures, and publish commuter advisories.
                </p>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 px-4">
                {lines.map((line) => (
                  <div key={line.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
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
                          {line.terminals[0]} ↔ {line.terminals[1]} · {line.operator}
                        </div>
                      </div>
                    </div>
                    <select
                      aria-label={`Operational status for ${line.name}`}
                      value={line.status}
                      onChange={(e) =>
                        void saveAdminLine({
                          ...line,
                          status: e.target.value as LineStatus,
                        })
                          .then(() => notify(`Updated ${line.name} status.`))
                          .catch((err) => handleError(err instanceof Error ? err.message : 'Update failed.'))
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    >
                      <option value="operational">Operational</option>
                      <option value="partial">Partial Service</option>
                      <option value="maintenance">Maintenance</option>
                    </select>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Temporary Closures */}
                <div className="lg:col-span-6 space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    <span>Temporary Station / Corridor Closures</span>
                  </h3>
                  <form onSubmit={handleAddClosure} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={closureTargetType}
                        onChange={(e) => {
                          const nextType = e.target.value as 'station' | 'line';
                          setClosureTargetType(nextType);
                          setClosureTargetId(
                            nextType === 'station'
                              ? stations[0]?.id ?? 'rajiv-chowk'
                              : lines[0]?.id ?? 'yellow'
                          );
                        }}
                        className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                      >
                        <option value="station">Close Station</option>
                        <option value="line">Close Metro Line</option>
                      </select>
                      <select
                        value={closureTargetId}
                        onChange={(e) => setClosureTargetId(e.target.value)}
                        className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                      >
                        {closureTargetType === 'station'
                          ? stations.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))
                          : lines.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={closureReason}
                      onChange={(e) => setClosureReason(e.target.value)}
                      placeholder="Reason shown to commuters..."
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Activate Temporary Closure</span>
                    </button>
                  </form>

                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
                    {closures.length === 0 ? (
                      <li className="py-2 text-xs text-slate-500">No active closures.</li>
                    ) : (
                      closures.map((c) => (
                        <li key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {c.targetName} ({c.targetType})
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">{c.reason}</div>
                          </div>
                          {confirmRemoveClosureId === c.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void removeStationClosure(c.id).then(() => {
                                    setConfirmRemoveClosureId(null);
                                    notify(`Lifted closure on ${c.targetName}.`);
                                  })
                                }
                                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                              >
                                Confirm Lift
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveClosureId(null)}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveClosureId(c.id)}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                            >
                              Lift Closure
                            </button>
                          )}
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                {/* Service Alerts */}
                <div className="lg:col-span-6 space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <form onSubmit={handlePublishAlert} className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Publish Service Advisory
                    </h3>
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={alertLineId}
                        onChange={(e) => setAlertLineId(e.target.value)}
                        className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                      >
                        <option value="all">All Lines</option>
                        {lines.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={alertSeverity}
                        onChange={(e) =>
                          setAlertSeverity(e.target.value as 'info' | 'advisory' | 'disruption')
                        }
                        className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                      >
                        <option value="info">Information</option>
                        <option value="advisory">Advisory</option>
                        <option value="disruption">Service Disruption</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={alertTitle}
                      onChange={(e) => setAlertTitle(e.target.value)}
                      placeholder="Alert title..."
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={alertMessage}
                      onChange={(e) => setAlertMessage(e.target.value)}
                      placeholder="Clear commuter guidance..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Publish Alert</span>
                    </button>
                  </form>

                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
                    {alerts.map((al) => (
                      <li key={al.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="h-3.5 w-3.5 mt-0.5 text-amber-600 shrink-0" />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">{al.title}</div>
                            <div className="text-slate-500 dark:text-slate-400">{al.message}</div>
                          </div>
                        </div>
                        {confirmDeleteAlertId === al.id ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void removeServiceAlert(al.id).then(() => {
                                  setConfirmDeleteAlertId(null);
                                  notify('Service alert deleted.');
                                })
                              }
                              className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAlertId(null)}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAlertId(al.id)}
                            aria-label={`Delete alert ${al.title}`}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* 3. METRO STATIONS MANAGEMENT */}
          {activeSection === 'stations' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Metro Stations Management ({stations.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add new operational stations or load an existing station to edit coordinates, timings, and parking details.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-900/40">
                <input
                  type="text"
                  value={stationSearchQuery}
                  onChange={(e) => setStationSearchQuery(e.target.value)}
                  placeholder="Quick search existing station to load into editor..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                />
                <div className="flex flex-wrap gap-1.5">
                  {filteredStationsForEditor.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setStationId(st.id);
                        setStationName(st.name);
                        setStationHindi(st.hindiName);
                        setStationLine(st.lines[0] ?? 'yellow');
                        setStationLat(String(st.lat));
                        setStationLng(String(st.lng));
                        setStationFirstTrain(st.firstTrain);
                        setStationLastTrain(st.lastTrain);
                        setStationParking(st.parking);
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {st.name}
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleSaveStation}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Station ID (slug)
                  </label>
                  <input
                    type="text"
                    value={stationId}
                    onChange={(e) => setStationId(e.target.value)}
                    placeholder="e.g. rajiv-chowk"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Official Name (English)
                  </label>
                  <input
                    type="text"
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
                    value={stationParking}
                    onChange={(e) => setStationParking(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>Save Station</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4. INTERCHANGE MANAGEMENT */}
          {activeSection === 'interchanges' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Interchange Hub Management ({interchangeStations.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tune station-specific interchange walking durations used by the metro routing engine.
                  </p>
                </div>
                <input
                  type="text"
                  value={interchangeFilter}
                  onChange={(e) => setInterchangeFilter(e.target.value)}
                  placeholder="Filter interchange hubs..."
                  className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                />
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 px-4">
                {interchangeStations.map((st) => {
                  const walkVal = interchangeWalkDrafts[st.id] ?? st.interchangeWalkMinutes ?? 4;
                  return (
                    <div key={st.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <div className="font-semibold text-sm text-slate-900 dark:text-white">
                          {st.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {st.lines.map((lineId) => {
                            const lineObj = lines.find((l) => l.id === lineId);
                            return (
                              <span
                                key={lineId}
                                className="rounded px-2 py-0.5 text-[10px] font-semibold text-white"
                                style={{ backgroundColor: lineObj?.color ?? '#334155' }}
                              >
                                {lineObj?.name ?? lineId}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <span>Walk (min):</span>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={walkVal}
                            onChange={(e) =>
                              setInterchangeWalkDrafts((prev) => ({
                                ...prev,
                                [st.id]: Number(e.target.value),
                              }))
                            }
                            className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveInterchangeWalk(st.id, st.interchangeWalkMinutes ?? 4)}
                          className="rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. FARE MANAGEMENT */}
          {activeSection === 'fares' && (
            <form onSubmit={handleSaveFares} className="space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  DMRC Distance Slab &amp; Smart Card Fares
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Changes take effect immediately across both route planner and fare calculator.
                </p>
              </div>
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
                            value={slab.weekdayFare}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setDraftSlabs((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, weekdayFare: val } : item))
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
                            value={slab.holidayFare}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setDraftSlabs((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, holidayFare: val } : item))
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
                            value={slab.smartCardDiscountPct}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setDraftSlabs((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, smartCardDiscountPct: val } : item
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
                disabled={saving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Save Fare Rules</span>
              </button>
            </form>
          )}

          {/* 6. JOURNEY TIME CONFIGURATION */}
          {activeSection === 'journey_time' && (
            <form onSubmit={handleSaveJourneyTime} className="space-y-5">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Journey Time &amp; Speed Configuration
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Calibrate average metro operating speed, station dwell time, and default walking pace used in live route timing calculations.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Average Metro Speed (km/h, range 20–90)
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={90}
                    step={0.5}
                    value={settingsDraft.journeyTimeConfig.averageTrainSpeedKmh}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        journeyTimeConfig: {
                          ...s.journeyTimeConfig,
                          averageTrainSpeedKmh: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Station Dwell Time (seconds, range 10–90)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    value={settingsDraft.journeyTimeConfig.stationDwellSeconds}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        journeyTimeConfig: {
                          ...s.journeyTimeConfig,
                          stationDwellSeconds: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Default Interchange Walk (minutes, range 1–20)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={settingsDraft.journeyTimeConfig.defaultInterchangeWalkMinutes}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        journeyTimeConfig: {
                          ...s.journeyTimeConfig,
                          defaultInterchangeWalkMinutes: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Pedestrian Walking Speed (km/h, range 2.5–7.5)
                  </label>
                  <input
                    type="number"
                    min={2.5}
                    max={7.5}
                    step={0.1}
                    value={settingsDraft.journeyTimeConfig.walkingSpeedKmh}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        journeyTimeConfig: {
                          ...s.journeyTimeConfig,
                          walkingSpeedKmh: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Save Journey Time Configuration</span>
              </button>
            </form>
          )}

          {/* 7. METRO DATA SYNCHRONIZATION (node-cron + Diff Proposals + Rollback) */}
          {activeSection === 'auto_sync' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
                    <span>Metro Network Auto-Sync Engine</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Official DMRC, PIB MoHUA, NMRC &amp; Rapid Metro monitor with graph validation gate and version rollback.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || Boolean(autoSyncState?.isSyncRunning)}
                    onClick={() => void handleRunSync()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${saving || autoSyncState?.isSyncRunning ? 'animate-spin' : ''}`}
                    />
                    <span>{autoSyncState?.isSyncRunning ? 'Syncing...' : 'Synchronize Now'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleVerifyNetwork()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Verify Network</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStageForm((v) => !v)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Stage Bulletin</span>
                  </button>
                </div>
              </div>

              {autoSyncState?.lastSyncError && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="font-semibold">Latest Sync Error:</span> {autoSyncState.lastSyncError}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                {[
                  {
                    label: 'Sync Status (node-cron)',
                    value: (autoSyncState?.syncStatus ?? 'idle').toUpperCase(),
                    sub: autoSyncState?.lastSuccessfulSyncAt
                      ? `Last OK: ${autoSyncState.lastSuccessfulSyncAt.slice(0, 16).replace('T', ' ')} UTC`
                      : 'No completed sync yet',
                  },
                  {
                    label: 'Sources Monitored',
                    value: `${healthySources}/${sources.length}`,
                    sub: `Cadence: ${
                      SYNC_FREQUENCY_OPTIONS.find((o) => o.value === (autoSyncState?.syncIntervalMinutes ?? 60))
                        ?.label ?? '1 hour'
                    }`,
                  },
                  {
                    label: 'Network Version',
                    value: autoSyncState?.currentVersionNumber ?? '2026.04.1',
                    sub: autoSyncState?.lastValidationValid ? 'Graph Verified' : 'Needs Review',
                  },
                  {
                    label: 'Proposals & Jobs',
                    value: `${pendingCount} Pending`,
                    sub: `${approvedCount} approved · ${rejectedCount} rejected · ${futureCount} planned · ${failedJobsCount} failed`,
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5"
                  >
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{kpi.label}</div>
                    <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white">
                      {kpi.value}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {kpi.sub}
                    </div>
                  </div>
                ))}
              </div>

              {showStageForm && (
                <form
                  onSubmit={handleStageProposal}
                  className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Stage Official Update Candidate (Auto-Classified A–E)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={stageTitle}
                      onChange={(e) => setStageTitle(e.target.value)}
                      placeholder="Bulletin Title"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                    <select
                      value={stageEntityType}
                      onChange={(e) => setStageEntityType(e.target.value as UpdateEntityType)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option value="project">Future Project / Corridor</option>
                      <option value="disruption">Temporary Disruption / Advisory</option>
                      <option value="station">Operational Station Update</option>
                      <option value="line">Operational Line Update</option>
                    </select>
                    <select
                      value={stageOpFlag}
                      onChange={(e) => setStageOpFlag(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option value="planned">Status: Planned (Category B)</option>
                      <option value="operational">Status: Confirmed Operational (Category A)</option>
                      <option value="advisory">Status: Temporary Advisory (Category D)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={stagePayloadId}
                      onChange={(e) => setStagePayloadId(e.target.value)}
                      placeholder="Entity ID"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={stagePayloadName}
                      onChange={(e) => setStagePayloadName(e.target.value)}
                      placeholder="Entity Display Name"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={stageSummary}
                      onChange={(e) => setStageSummary(e.target.value)}
                      placeholder="Summary note"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowStageForm(false)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-[#0B2545] dark:bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      Classify &amp; Stage
                    </button>
                  </div>
                </form>
              )}

              {/* Sources & Schedule */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Official Transit Sources &amp; Sync Cadence
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    <select
                      aria-label="Sync frequency"
                      value={scheduleInput}
                      onChange={(e) => setScheduleInput(Number(e.target.value) as AllowedSyncIntervalMinutes)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium"
                    >
                      {SYNC_FREQUENCY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void updateSyncSchedule(scheduleInput)
                          .then(() => {
                            const label =
                              SYNC_FREQUENCY_OPTIONS.find((o) => o.value === scheduleInput)?.label ??
                              `${scheduleInput}m`;
                            notify(`Backend node-cron sync updated to ${label}.`);
                          })
                          .catch((err) => handleError(err instanceof Error ? err.message : 'Failed.'))
                      }
                      className="rounded-lg bg-slate-900 dark:bg-slate-700 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Save Schedule
                    </button>
                    <span className="font-mono text-[11px] text-slate-500">
                      cron: {autoSyncState?.cronExpression ?? '0 * * * *'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {sources.map((src) => (
                    <div
                      key={src.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <span className="truncate">{src.name}</span>
                          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px]">
                            {src.health}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {src.lastStatusNote}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleSyncSource(src.id, !src.enabled)}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold border ${
                          src.enabled
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {src.enabled ? 'Enabled' : 'Paused'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Proposals Diff Review */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Network Update Proposals ({proposals.length})
                </h3>
                {proposals.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                    No proposals queued.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {proposals.map((prop) => (
                      <div
                        key={prop.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-mono rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-semibold">
                                {prop.category}
                              </span>
                              <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-semibold">
                                {prop.status}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {prop.title}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">{prop.summary}</p>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2">
                              <span>Source: {prop.sourceName}</span>
                              <a
                                href={prop.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-blue-600 hover:underline"
                              >
                                <span>Verify Link</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </div>
                          {prop.status === 'pending' && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleApproveProposal(prop)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleRejectProposal(prop.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                              >
                                <XCircle className="h-3.5 w-3.5 text-red-600" />
                                <span>Reject</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Rollback History */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-slate-500" />
                  <span>Network Version History &amp; Rollback ({autoSyncState?.versions.length ?? 0})</span>
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(autoSyncState?.versions ?? []).map((v, idx) => (
                    <div key={v.versionId} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <span className="font-mono">{v.versionNumber}</span>
                          {idx === 0 && (
                            <span className="rounded bg-blue-100 dark:bg-blue-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800 dark:text-blue-300">
                              Active
                            </span>
                          )}
                          <span className="text-slate-500 font-normal">
                            · {v.stationsCount} stations, {v.linesCount} lines
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {v.summary} · {v.createdBy}
                        </div>
                      </div>
                      {idx > 0 && (
                        confirmRollbackVersionId === v.versionId ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleConfirmRollback(v.versionId)}
                              className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              Confirm Rollback
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRollbackVersionId(null)}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRollbackVersionId(v.versionId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Roll Back</span>
                          </button>
                        )
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 8. NEW METRO LINE MANAGEMENT */}
          {activeSection === 'new_line' && (
            <form onSubmit={handleSaveNewLine} className="space-y-5">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Add New Metro Line / Corridor
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Register a new operational metro corridor with official colors, operator code, terminal endpoints, and peak headways.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Line ID (slug)
                  </label>
                  <input
                    type="text"
                    required
                    value={newLineId}
                    onChange={(e) => setNewLineId(e.target.value)}
                    placeholder="e.g. golden-ext"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Short Line Code
                  </label>
                  <input
                    type="text"
                    value={newLineCode}
                    onChange={(e) => setNewLineCode(e.target.value)}
                    placeholder="e.g. L10"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Operator
                  </label>
                  <select
                    value={newLineOperator}
                    onChange={(e) => setNewLineOperator(e.target.value as OperatorId)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  >
                    <option value="DMRC">DMRC</option>
                    <option value="NMRC">NMRC</option>
                    <option value="RMGL">RMGL</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Official Line Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newLineName}
                    onChange={(e) => setNewLineName(e.target.value)}
                    placeholder="Golden Line"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Hindi Name
                  </label>
                  <input
                    type="text"
                    value={newLineHindiName}
                    onChange={(e) => setNewLineHindiName(e.target.value)}
                    placeholder="गोल्डन लाइन"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Corridor Color
                  </label>
                  <input
                    type="color"
                    value={newLineColor}
                    onChange={(e) => setNewLineColor(e.target.value)}
                    className="h-[42px] w-24 rounded-xl border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Terminal A
                  </label>
                  <input
                    type="text"
                    value={newLineTerminalA}
                    onChange={(e) => setNewLineTerminalA(e.target.value)}
                    placeholder="Delhi Aerocity"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Terminal B
                  </label>
                  <input
                    type="text"
                    value={newLineTerminalB}
                    onChange={(e) => setNewLineTerminalB(e.target.value)}
                    placeholder="Tughlakabad"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Peak (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={newLinePeakMin}
                      onChange={(e) => setNewLinePeakMin(Number(e.target.value))}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Off-Peak
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={45}
                      value={newLineOffPeakMin}
                      onChange={(e) => setNewLineOffPeakMin(Number(e.target.value))}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create / Update Metro Corridor</span>
              </button>
            </form>
          )}

          {/* 9. MAP CONFIGURATION */}
          {activeSection === 'map_config' && (
            <form onSubmit={handleSaveMapConfig} className="space-y-5">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Interactive Map Configuration
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Configure default OpenStreetMap / Leaflet base layer style, zoom level, and destination POI pins.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Default Map View Mode
                  </label>
                  <select
                    value={settingsDraft.mapDefaults.defaultMode}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        mapDefaults: {
                          ...s.mapDefaults,
                          defaultMode: e.target.value as 'schematic' | 'geographic',
                        },
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  >
                    <option value="geographic">Geographic (OpenStreetMap + Leaflet)</option>
                    <option value="schematic">Schematic DMRC Network Map</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    OSM Tile Style
                  </label>
                  <select
                    value={settingsDraft.mapDefaults.mapStyle}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        mapDefaults: {
                          ...s.mapDefaults,
                          mapStyle: e.target.value as 'standard' | 'voyager' | 'dark_matter',
                        },
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  >
                    <option value="standard">Standard OpenStreetMap</option>
                    <option value="voyager">Voyager Clean Street Map</option>
                    <option value="dark_matter">Dark Transit Basemap</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Default Zoom Level (9–17)
                  </label>
                  <input
                    type="number"
                    min={9}
                    max={17}
                    value={settingsDraft.mapDefaults.defaultZoom}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        mapDefaults: {
                          ...s.mapDefaults,
                          defaultZoom: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={settingsDraft.mapDefaults.showDestinationPins}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      mapDefaults: {
                        ...s.mapDefaults,
                        showDestinationPins: e.target.checked,
                      },
                    }))
                  }
                />
                <span>Display NCR destination &amp; cinema pins on the public map by default</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Save Map Configuration</span>
              </button>
            </form>
          )}

          {/* 10. APP BRANDING & THEME */}
          {activeSection === 'branding' && (
            <form onSubmit={handleSaveBranding} className="space-y-6">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  App Branding &amp; Visual Theme
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Customize application title, tagline, logo, typography, and brand palette across public views.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Application Name
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.appName}
                    onChange={(e) => setSettingsDraft((s) => ({ ...s, appName: e.target.value }))}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Tagline
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.tagline}
                    onChange={(e) => setSettingsDraft((s) => ({ ...s, tagline: e.target.value }))}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Typography
                  </label>
                  <select
                    value={settingsDraft.fontFamily}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        fontFamily: e.target.value as AppSettings['fontFamily'],
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  >
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                    <option value="DM Sans">DM Sans</option>
                    <option value="System UI">System UI</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Custom Logo URL (optional)
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.logoUrl}
                    onChange={(e) => setSettingsDraft((s) => ({ ...s, logoUrl: e.target.value }))}
                    placeholder="https://... or /logo.png"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Favicon URL
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.faviconUrl}
                    onChange={(e) => setSettingsDraft((s) => ({ ...s, faviconUrl: e.target.value }))}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div className="flex items-center gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Primary
                    </label>
                    <input
                      type="color"
                      value={settingsDraft.primaryColor}
                      onChange={(e) => setSettingsDraft((s) => ({ ...s, primaryColor: e.target.value }))}
                      className="h-10 w-14 rounded-lg border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Secondary
                    </label>
                    <input
                      type="color"
                      value={settingsDraft.secondaryColor}
                      onChange={(e) => setSettingsDraft((s) => ({ ...s, secondaryColor: e.target.value }))}
                      className="h-10 w-14 rounded-lg border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Default Theme
                    </label>
                    <select
                      value={settingsDraft.defaultTheme}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          defaultTheme: e.target.value as 'light' | 'dark',
                        }))
                      }
                      className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                    >
                      <option value="light">Light</option>
                      <option value="dark">Dark</option>
                    </select>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Save Branding &amp; Theme</span>
              </button>
            </form>
          )}

          {/* 11. APPLICATION SETTINGS */}
          {activeSection === 'app_settings' && (
            <form onSubmit={handleSaveAppSettings} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Settings2 className="h-4 w-4 text-blue-600" />
                    <span>Application Settings &amp; Feature Flags</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Control homepage modules, multimodal features, OpenStreetMap API integrations, global announcements, and maintenance mode.
                  </p>
                </div>
                <div className="w-36">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    App Version
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.appVersion}
                    onChange={(e) => setSettingsDraft((s) => ({ ...s, appVersion: e.target.value }))}
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Homepage Sections
                  </h3>
                  {(
                    [
                      ['showNetworkOverview', 'Network Overview Cards'],
                      ['showServiceAlerts', 'Live Service Alerts'],
                      ['showPopularDestinations', 'Movie Theatres & Destinations'],
                      ['showNearbyStations', 'Nearby GPS Stations'],
                      ['showFavourites', 'Local Saved Favourites'],
                      ['showRecentJourneys', 'Local Recent Journeys'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={settingsDraft.homepageSections[key]}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            homepageSections: { ...s.homepageSections, [key]: e.target.checked },
                          }))
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Platform Feature Controls
                  </h3>
                  {(
                    [
                      ['doorToDoorPlanner', 'Door-to-Door Multimodal Planner'],
                      ['movieTheatresDiscovery', 'Movie Theatres & Category Discovery'],
                      ['multimodalEstimates', 'Walk / Auto / Cab Cost Estimates'],
                      ['liveGpsTrackingOptIn', 'Opt-In Live GPS Tracking on Map'],
                      ['interactiveMap', 'Interactive Metro Map'],
                      ['fareCalculator', 'Fare Calculator View'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={settingsDraft.features[key]}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            features: { ...s.features, [key]: e.target.checked },
                          }))
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                    <input
                      type="checkbox"
                      checked={settingsDraft.announcement.enabled}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          announcement: { ...s.announcement, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>Enable Global Announcement Banner</span>
                  </label>
                  <select
                    value={settingsDraft.announcement.severity}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        announcement: {
                          ...s.announcement,
                          severity: e.target.value as 'info' | 'advisory' | 'disruption',
                        },
                      }))
                    }
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                  >
                    <option value="info">Info Banner</option>
                    <option value="advisory">Advisory Banner</option>
                    <option value="disruption">Disruption Banner</option>
                  </select>
                  <input
                    type="text"
                    value={settingsDraft.announcement.text}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        announcement: { ...s.announcement, text: e.target.value },
                      }))
                    }
                    placeholder="Banner announcement text..."
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                  />
                </div>

                <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
                    <input
                      type="checkbox"
                      checked={settingsDraft.maintenanceMode.enabled}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          maintenanceMode: { ...s.maintenanceMode, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>Enable Public Maintenance Mode (Admins still bypass)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={settingsDraft.maintenanceMode.message}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        maintenanceMode: { ...s.maintenanceMode, message: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Save Application Settings</span>
              </button>
            </form>
          )}

          {/* 12. ADMINISTRATOR MANAGEMENT (SUPER ADMIN ONLY) */}
          {activeSection === 'admin_users' && (
            <AdminManagementPanel mode="users" onNotify={notify} onError={handleError} />
          )}

          {/* 13. SECURITY & AUDIT LOGS */}
          {activeSection === 'audit_security' && (
            <AdminManagementPanel mode="security" onNotify={notify} onError={handleError} />
          )}
        </section>
      </div>
    </div>
  );
};
