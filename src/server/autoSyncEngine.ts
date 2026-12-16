import cron, { type ScheduledTask } from 'node-cron';
import { buildMetroNetworkDatabase } from '../data/metroDatabase.ts';
import { validateMetroNetworkDatabase } from '../shared/networkValidator.ts';
import type {
  AllowedSyncIntervalMinutes,
  DataSourceConfig,
  MetroLine,
  MetroStation,
  NetworkDataset,
  NetworkUpdateProposal,
  NetworkVersionSnapshot,
  ServiceAlert,
  SyncEngineStatus,
  SyncJobRecord,
  UpdateChangeCategory,
  UpdateEntityType,
} from '../shared/types.ts';

export const ALLOWED_SYNC_INTERVALS: readonly AllowedSyncIntervalMinutes[] = [
  15,
  30,
  60,
  360,
  1440,
];

export const DEFAULT_SYNC_INTERVAL_MINUTES: AllowedSyncIntervalMinutes = 60;

export function isAllowedSyncInterval(value: number): value is AllowedSyncIntervalMinutes {
  return ALLOWED_SYNC_INTERVALS.includes(value as AllowedSyncIntervalMinutes);
}

export function normalizeSyncIntervalMinutes(value: number): AllowedSyncIntervalMinutes {
  if (isAllowedSyncInterval(value)) return value;
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_SYNC_INTERVAL_MINUTES;
  let closest: AllowedSyncIntervalMinutes = DEFAULT_SYNC_INTERVAL_MINUTES;
  let bestDiff = Infinity;
  for (const option of ALLOWED_SYNC_INTERVALS) {
    const diff = Math.abs(option - value);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = option;
    }
  }
  return closest;
}

export function intervalMinutesToCronExpression(minutes: AllowedSyncIntervalMinutes): string {
  switch (minutes) {
    case 15:
      return '*/15 * * * *';
    case 30:
      return '*/30 * * * *';
    case 60:
      return '0 * * * *';
    case 360:
      return '0 */6 * * *';
    case 1440:
      return '0 0 * * *';
  }
}

export const DEFAULT_OFFICIAL_SOURCES: DataSourceConfig[] = [
  {
    id: 'dmrc-official',
    name: 'DMRC Official Website',
    operator: 'DMRC',
    url: 'https://www.delhimetrorail.com',
    adapterType: 'network_page',
    enabled: true,
    trustLevel: 'official_primary',
    health: 'idle',
    lastCheckedAt: null,
    lastStatusNote: 'Configured official DMRC primary source',
  },
  {
    id: 'dmrc-press-updates',
    name: 'DMRC Press Releases & Service Advisories',
    operator: 'DMRC',
    url: 'https://www.delhimetrorail.com/press-release',
    adapterType: 'html_press',
    enabled: true,
    trustLevel: 'official_primary',
    health: 'idle',
    lastCheckedAt: null,
    lastStatusNote: 'Monitors corridor openings, curtailments, and alerts',
  },
  {
    id: 'pib-mohua',
    name: 'Press Information Bureau (MoHUA)',
    operator: 'PIB',
    url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3',
    adapterType: 'rss_feed',
    enabled: true,
    trustLevel: 'official_government',
    health: 'idle',
    lastCheckedAt: null,
    lastStatusNote: 'Monitors Cabinet/MoHUA NCR Metro inaugurations & approvals',
  },
  {
    id: 'nmrc-official',
    name: 'Noida Metro Rail Corporation (NMRC)',
    operator: 'NMRC',
    url: 'https://www.nmrcnoida.com',
    adapterType: 'network_page',
    enabled: true,
    trustLevel: 'official_primary',
    health: 'idle',
    lastCheckedAt: null,
    lastStatusNote: 'Monitors Aqua Line stations, schedules, and extensions',
  },
  {
    id: 'rapid-metro-official',
    name: 'Rapid Metro Gurugram Official Updates',
    operator: 'RMGL',
    url: 'https://www.delhimetrorail.com/rapid-metro',
    adapterType: 'network_page',
    enabled: true,
    trustLevel: 'official_primary',
    health: 'idle',
    lastCheckedAt: null,
    lastStatusNote: 'Monitors Gurugram Rapid Metro loop operations',
  },
];

export interface AutoSyncEngineState {
  currentVersionNumber: string;
  lastSyncedAt: string | null;
  lastSuccessfulSyncAt: string | null;
  syncStatus: SyncEngineStatus;
  isSyncRunning: boolean;
  lastSyncError: string | null;
  retryAttempt: number;
  nextRetryAt: string | null;
  nextScheduledSyncAt: string;
  syncIntervalMinutes: AllowedSyncIntervalMinutes;
  cronExpression: string;
  sources: DataSourceConfig[];
  proposals: NetworkUpdateProposal[];
  versions: NetworkVersionSnapshot[];
  jobs: SyncJobRecord[];
  lastValidationValid: boolean;
  lastValidationErrors: string[];
}

function cloneDataset(ds: NetworkDataset): NetworkDataset {
  return JSON.parse(JSON.stringify(ds)) as NetworkDataset;
}

export function classifyUpdateCandidate(input: {
  title: string;
  summary: string;
  operationalStatusFlag?: string;
  entityType: UpdateEntityType;
  trustLevel?: DataSourceConfig['trustLevel'];
}): {
  category: UpdateChangeCategory;
  entersOperationalRouting: boolean;
  autoEligible: boolean;
  verificationStatus: NetworkUpdateProposal['verificationStatus'];
} {
  const text = `${input.title} ${input.summary}`.toLowerCase();

  // Category B: Announced future metro projects — MUST NEVER enter operational routing
  if (
    input.operationalStatusFlag === 'planned' ||
    input.operationalStatusFlag === 'under_construction' ||
    input.entityType === 'project' ||
    /\b(proposed|planned|under construction|approved cabinet|phase iv project|to be built|future corridor|dpr approved|foundation stone)\b/.test(
      text
    )
  ) {
    return {
      category: 'B_planned_future',
      entersOperationalRouting: false,
      autoEligible: false,
      verificationStatus: 'planned_only',
    };
  }

  // Category D: Temporary service disruptions
  if (
    input.entityType === 'disruption' ||
    /\b(delay|disruption|closed temporarily|short termination|suspended|curtailed|maintenance block|gate closed)\b/.test(
      text
    )
  ) {
    return {
      category: 'D_temporary_disruption',
      entersOperationalRouting: false,
      autoEligible: input.trustLevel === 'official_primary',
      verificationStatus: 'advisory_notice',
    };
  }

  // Category C: Construction, renovation, upgrades
  if (/\b(renovation|redevelopment|lift upgrade|escalator work|platform screen)\b/.test(text)) {
    return {
      category: 'C_construction_renovation',
      entersOperationalRouting: false,
      autoEligible: false,
      verificationStatus: 'advisory_notice',
    };
  }

  // Category E: Unverified or non-official source
  if (
    input.trustLevel === 'advisory' ||
    input.operationalStatusFlag === 'rumor' ||
    input.operationalStatusFlag === 'unverified' ||
    /\b(rumor|unverified|speculation|social media)\b/.test(text)
  ) {
    return {
      category: 'E_unverified_report',
      entersOperationalRouting: false,
      autoEligible: false,
      verificationStatus: 'unverified',
    };
  }

  // Category A: Officially confirmed operational changes
  return {
    category: 'A_operational_confirmed',
    entersOperationalRouting: true,
    autoEligible: true,
    verificationStatus: 'verified_official',
  };
}

async function fetchWithRetry(url: string, retries = 1): Promise<{ ok: boolean; status: number; text: string; note: string }> {
  let lastNote = 'Request failed';
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'DelhiMetroNavigator-AutoSync/2.0',
          Accept: 'text/html,application/rss+xml,application/json',
        },
      });
      const text = res.ok ? await res.text() : '';
      return {
        ok: res.ok,
        status: res.status,
        text: text.slice(0, 60_000),
        note: res.ok ? `HTTP ${res.status} fetched (${text.length} bytes)` : `HTTP ${res.status}`,
      };
    } catch (err) {
      lastNote = err instanceof Error ? err.message : 'Network timeout';
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: 0, text: '', note: lastNote };
}

export type SourceFetcher = (
  url: string
) => Promise<{ ok: boolean; status: number; text: string; note: string }>;

export class MetroAutoSyncEngine {
  private state: AutoSyncEngineState;
  private getDataset: () => NetworkDataset;
  private setDataset: (next: NetworkDataset) => void;
  private cronTask: ScheduledTask | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private activeSyncPromise: Promise<SyncJobRecord> | null = null;
  private stopped = false;
  private sourceFetcher: SourceFetcher;
  private retryDelayMs: number;

  constructor(
    getDataset: () => NetworkDataset,
    setDataset: (next: NetworkDataset) => void,
    syncIntervalMinutes: number = DEFAULT_SYNC_INTERVAL_MINUTES,
    options?: {
      sourceFetcher?: SourceFetcher;
      retryDelayMs?: number;
    }
  ) {
    this.getDataset = getDataset;
    this.setDataset = setDataset;
    this.sourceFetcher = options?.sourceFetcher ?? ((url) => fetchWithRetry(url, 1));
    this.retryDelayMs = options?.retryDelayMs ?? 30_000;

    const initial = cloneDataset(getDataset());
    const db = buildMetroNetworkDatabase(initial);
    const val = validateMetroNetworkDatabase(db);

    const safeInterval = normalizeSyncIntervalMinutes(syncIntervalMinutes);
    const nowIso = new Date().toISOString();
    const nextIso = new Date(Date.now() + safeInterval * 60_000).toISOString();

    this.state = {
      currentVersionNumber: '2026.04.1',
      lastSyncedAt: initial.lastSyncedAt ?? nowIso,
      lastSuccessfulSyncAt: initial.lastSyncedAt ?? nowIso,
      syncStatus: 'idle',
      isSyncRunning: false,
      lastSyncError: null,
      retryAttempt: 0,
      nextRetryAt: null,
      nextScheduledSyncAt: nextIso,
      syncIntervalMinutes: safeInterval,
      cronExpression: intervalMinutesToCronExpression(safeInterval),
      sources: DEFAULT_OFFICIAL_SOURCES.map((s) => ({ ...s })),
      proposals: [
        {
          id: 'prop-golden-line-planned',
          title: 'Phase IV Golden Line (Aerocity – Tughlakabad) Construction Update',
          summary:
            'Under-construction Phase IV corridor tracked strictly as Planned Future Project; excluded from operational commuter routing until CMRS inauguration.',
          category: 'B_planned_future',
          entityType: 'project',
          changeType: 'add',
          status: 'pending',
          autoEligible: false,
          entersOperationalRouting: false,
          sourceId: 'pib-mohua',
          sourceName: 'Press Information Bureau (MoHUA)',
          sourceUrl: 'https://pib.gov.in',
          collectionTimestamp: nowIso,
          publicationTimestamp: '2026-03-28T10:00:00.000Z',
          verificationStatus: 'planned_only',
          versionNumber: '2026.04.1',
          dedupeKey: 'project:golden-line-phase-4',
          previousValue: null,
          newValue: {
            corridorId: 'golden',
            name: 'Golden Line (Aerocity – Tughlakabad)',
            operationalStatus: 'under_construction',
            note: 'Excluded from operational passenger graph',
          },
          validationErrors: [],
        },
      ],
      versions: [
        {
          versionId: 'v-2026-04-1',
          versionNumber: '2026.04.1',
          createdAt: nowIso,
          createdBy: 'system@dmrc-seed',
          summary: 'Initial verified Delhi NCR 14-corridor operational baseline snapshot',
          stationsCount: initial.stations.length,
          linesCount: initial.lines.length,
          dataset: initial,
        },
      ],
      jobs: [],
      lastValidationValid: val.valid,
      lastValidationErrors: val.errors,
    };
  }

  public getState(): Omit<AutoSyncEngineState, 'versions'> & {
    versions: Array<Omit<NetworkVersionSnapshot, 'dataset'>>;
  } {
    return {
      ...this.state,
      versions: this.state.versions.map(({ dataset: _ds, ...meta }) => meta),
    };
  }

  public getProposals(): NetworkUpdateProposal[] {
    return this.state.proposals;
  }

  public startScheduler(): void {
    this.stopped = false;
    if (this.cronTask) {
      this.cronTask.stop();
      this.cronTask.destroy?.();
      this.cronTask = null;
    }

    const expr = intervalMinutesToCronExpression(this.state.syncIntervalMinutes);
    this.state.cronExpression = expr;

    this.cronTask = cron.schedule(expr, () => {
      if (this.stopped) return;
      void this.runSync('scheduled', 'node-cron@system');
    });
  }

  public stopScheduler(): void {
    this.stopped = true;
    if (this.cronTask) {
      this.cronTask.stop();
      this.cronTask.destroy?.();
      this.cronTask = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.state.nextRetryAt = null;
  }

  public setScheduleInterval(minutes: number): AllowedSyncIntervalMinutes {
    const safeMin = normalizeSyncIntervalMinutes(minutes);
    this.state.syncIntervalMinutes = safeMin;
    this.state.cronExpression = intervalMinutesToCronExpression(safeMin);
    this.state.nextScheduledSyncAt = new Date(Date.now() + safeMin * 60_000).toISOString();
    if (!this.stopped) {
      this.startScheduler();
    }
    return safeMin;
  }

  public hydrateSyncSettings(settings: {
    syncIntervalMinutes?: number;
    enabledSourceIds?: string[];
  }): void {
    if (typeof settings.syncIntervalMinutes === 'number') {
      this.setScheduleInterval(settings.syncIntervalMinutes);
    }
    if (Array.isArray(settings.enabledSourceIds)) {
      const enabledSet = new Set(settings.enabledSourceIds);
      for (const src of this.state.sources) {
        src.enabled = enabledSet.has(src.id);
      }
    }
  }

  public toggleSource(sourceId: string, enabled: boolean): DataSourceConfig | null {
    const src = this.state.sources.find((s) => s.id === sourceId);
    if (!src) return null;
    src.enabled = enabled;
    src.lastStatusNote = enabled ? 'Source enabled for sync' : 'Disabled by admin';
    return src;
  }

  public verifyCurrentNetwork(): { valid: boolean; errors: string[]; warnings: string[]; checkedAt: string } {
    const current = this.getDataset();
    const db = buildMetroNetworkDatabase(current);
    const result = validateMetroNetworkDatabase(db);
    this.state.lastValidationValid = result.valid;
    this.state.lastValidationErrors = result.errors;
    return {
      valid: result.valid,
      errors: result.errors,
      warnings: result.warnings,
      checkedAt: new Date().toISOString(),
    };
  }

  public stageProposal(input: {
    title: string;
    summary: string;
    entityType: UpdateEntityType;
    changeType: NetworkUpdateProposal['changeType'];
    sourceId?: string;
    sourceName?: string;
    sourceUrl?: string;
    operationalStatusFlag?: string;
    previousValue?: Record<string, unknown> | null;
    newValue: Record<string, unknown>;
  }): NetworkUpdateProposal {
    const src = this.state.sources.find((s) => s.id === input.sourceId) ?? this.state.sources[0];
    const classification = classifyUpdateCandidate({
      title: input.title,
      summary: input.summary,
      operationalStatusFlag: input.operationalStatusFlag,
      entityType: input.entityType,
      trustLevel: src?.trustLevel ?? 'official_primary',
    });

    const dedupeKey = `${input.entityType}:${input.changeType}:${String(
      input.newValue.id ?? input.title
    ).toLowerCase()}`;

    // Validate candidate impact if operational station/line payload
    const validationErrors: string[] = [];
    if (classification.category === 'A_operational_confirmed' && input.entityType === 'station') {
      const candidateDs = cloneDataset(this.getDataset());
      const stPayload = input.newValue as unknown as Partial<MetroStation>;
      if (!stPayload.id || !stPayload.name || !stPayload.lines?.length) {
        validationErrors.push('Operational station update requires id, name, and lines.');
      } else {
        const merged: MetroStation = {
          id: stPayload.id,
          name: stPayload.name,
          hindiName: stPayload.hindiName || stPayload.name,
          lines: stPayload.lines,
          sequences:
            stPayload.sequences ??
            stPayload.lines.map((lid) => ({
              lineId: lid,
              order: candidateDs.stations.filter((s) => s.lines.includes(lid)).length,
            })),
          isInterchange: stPayload.lines.length > 1,
          interchangeWalkMinutes: stPayload.interchangeWalkMinutes ?? 4,
          lat: Number(stPayload.lat ?? 28.6328),
          lng: Number(stPayload.lng ?? 77.2197),
          schematicX: Number(stPayload.schematicX ?? 760),
          schematicY: Number(stPayload.schematicY ?? 530),
          firstTrain: stPayload.firstTrain || '05:30',
          lastTrain: stPayload.lastTrain || '23:15',
          accessibility: stPayload.accessibility || 'Step-free access',
          facilities: stPayload.facilities ?? ['Helpdesk'],
          parking: stPayload.parking || 'Standard parking',
          nearbyLandmarks: stPayload.nearbyLandmarks ?? [],
          feederBus: stPayload.feederBus ?? [],
          aliases: stPayload.aliases ?? [],
          layout: stPayload.layout ?? 'Elevated',
          operationalStatus: 'operational',
        };
        const idx = candidateDs.stations.findIndex((s) => s.id === merged.id);
        if (idx >= 0) candidateDs.stations[idx] = merged;
        else candidateDs.stations.push(merged);
        const check = validateMetroNetworkDatabase(buildMetroNetworkDatabase(candidateDs));
        if (!check.valid) {
          validationErrors.push(...check.errors);
        }
      }
    }

    const nowIso = new Date().toISOString();
    const proposal: NetworkUpdateProposal = {
      id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title,
      summary: input.summary,
      category: classification.category,
      entityType: input.entityType,
      changeType: input.changeType,
      status: validationErrors.length > 0 ? 'blocked_validation' : 'pending',
      autoEligible: classification.autoEligible && validationErrors.length === 0,
      entersOperationalRouting:
        classification.entersOperationalRouting && validationErrors.length === 0,
      sourceId: src?.id ?? 'dmrc-official',
      sourceName: input.sourceName ?? src?.name ?? 'DMRC Official',
      sourceUrl: input.sourceUrl ?? src?.url ?? 'https://www.delhimetrorail.com',
      collectionTimestamp: nowIso,
      publicationTimestamp: nowIso,
      verificationStatus: classification.verificationStatus,
      versionNumber: this.state.currentVersionNumber,
      dedupeKey,
      previousValue: input.previousValue ?? null,
      newValue: input.newValue,
      validationErrors,
    };

    // Deduplicate identical pending proposals
    const existingIdx = this.state.proposals.findIndex(
      (p) => p.dedupeKey === dedupeKey && p.status === 'pending'
    );
    if (existingIdx >= 0) {
      this.state.proposals[existingIdx] = proposal;
    } else {
      this.state.proposals.unshift(proposal);
    }

    return proposal;
  }

  public async runSync(
    trigger: 'manual' | 'scheduled' | 'retry',
    triggeredBy: string,
    options?: { skipExternalFetch?: boolean }
  ): Promise<SyncJobRecord> {
    // Prevent duplicate concurrent synchronization jobs
    if (this.activeSyncPromise) {
      return this.activeSyncPromise;
    }

    if (this.retryTimer && trigger !== 'retry') {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
      this.state.nextRetryAt = null;
    }

    this.state.isSyncRunning = true;
    this.state.syncStatus = 'running';

    const execute = async (): Promise<SyncJobRecord> => {
      const startedAt = new Date().toISOString();
      const enabledSources = this.state.sources.filter((s) => s.enabled);
      let healthyCount = 0;
      const errors: string[] = [];
      let proposalsCreated = 0;

      for (const source of enabledSources) {
        source.lastCheckedAt = new Date().toISOString();
        if (options?.skipExternalFetch) {
          source.health = 'reachable';
          source.lastStatusNote = 'Checked local verified adapter (offline-safe mode)';
          healthyCount += 1;
          continue;
        }

        const result = await this.sourceFetcher(source.url);
        if (result.ok) {
          source.health = 'reachable';
          source.lastStatusNote = result.note;
          healthyCount += 1;

          const titleMatches = Array.from(
            result.text.matchAll(/<title[^>]*>([^<]{8,140})<\/title>/gi)
          ).slice(1, 3);
          for (const m of titleMatches) {
            const cleanTitle = m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim();
            if (cleanTitle && /metro|dmrc|nmrc|corridor|station|line/i.test(cleanTitle)) {
              const exists = this.state.proposals.some(
                (p) => p.title.toLowerCase() === cleanTitle.toLowerCase()
              );
              if (!exists) {
                this.stageProposal({
                  title: cleanTitle,
                  summary: `Detected bulletin headline from ${source.name}. Verify scope before operational rollout.`,
                  entityType: /delay|suspend|close/i.test(cleanTitle) ? 'disruption' : 'project',
                  changeType: 'advisory',
                  sourceId: source.id,
                  sourceName: source.name,
                  sourceUrl: source.url,
                  newValue: { headline: cleanTitle, detectedAt: source.lastCheckedAt },
                });
                proposalsCreated += 1;
              }
            }
          }
        } else {
          source.health = 'unavailable';
          source.lastStatusNote = `Preserved last verified dataset (${result.note})`;
          errors.push(`${source.name}: ${result.note}`);
        }
      }

      const finishedAt = new Date().toISOString();
      const jobStatus: SyncJobRecord['status'] =
        enabledSources.length === 0 || healthyCount === enabledSources.length
          ? 'success'
          : healthyCount > 0
          ? 'partial_failure'
          : 'failed';

      this.state.lastSyncedAt = finishedAt;
      this.state.syncStatus = jobStatus;
      this.state.nextScheduledSyncAt = new Date(
        Date.now() + this.state.syncIntervalMinutes * 60_000
      ).toISOString();

      if (jobStatus === 'success' || jobStatus === 'partial_failure') {
        this.state.lastSuccessfulSyncAt = finishedAt;
        this.state.retryAttempt = 0;
        this.state.nextRetryAt = null;
        this.state.lastSyncError = errors.length > 0 ? errors.join(' | ') : null;
      } else {
        this.state.lastSyncError =
          errors.length > 0 ? errors.join(' | ') : 'All enabled official sources were unreachable.';
      }

      const job: SyncJobRecord = {
        id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        trigger,
        triggeredBy,
        startedAt,
        finishedAt,
        status: jobStatus,
        sourcesChecked: enabledSources.length,
        sourcesHealthy: healthyCount,
        proposalsCreated,
        errors,
      };

      this.state.jobs.unshift(job);
      this.state.jobs = this.state.jobs.slice(0, 25);

      // Safe bounded automatic retry when a non-retry sync fails completely
      if (jobStatus === 'failed' && trigger !== 'retry' && this.state.retryAttempt === 0 && !this.stopped) {
        this.state.retryAttempt = 1;
        this.state.nextRetryAt = new Date(Date.now() + this.retryDelayMs).toISOString();
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          this.state.nextRetryAt = null;
          if (!this.stopped) {
            void this.runSync('retry', 'auto-retry@system', options);
          }
        }, this.retryDelayMs);
        if (typeof this.retryTimer.unref === 'function') {
          this.retryTimer.unref();
        }
      }

      return job;
    };

    this.activeSyncPromise = execute().finally(() => {
      this.state.isSyncRunning = false;
      this.activeSyncPromise = null;
    });

    return this.activeSyncPromise;
  }

  public approveProposal(
    proposalId: string,
    reviewerEmail: string
  ): { proposal: NetworkUpdateProposal; appliedToOperational: boolean; version?: string; error?: string } {
    const proposal = this.state.proposals.find((p) => p.id === proposalId);
    if (!proposal) {
      return { proposal: null as unknown as NetworkUpdateProposal, appliedToOperational: false, error: 'Proposal not found.' };
    }
    if (proposal.validationErrors.length > 0) {
      return {
        proposal,
        appliedToOperational: false,
        error: `Validation errors prevent approval: ${proposal.validationErrors.join('; ')}`,
      };
    }

    const nowIso = new Date().toISOString();
    proposal.status = 'approved';
    proposal.reviewedBy = reviewerEmail;
    proposal.reviewedAt = nowIso;

    // Category B / E must NEVER modify operational routing graph
    if (
      proposal.category === 'B_planned_future' ||
      proposal.category === 'E_unverified_report' ||
      !proposal.entersOperationalRouting
    ) {
      if (proposal.category === 'D_temporary_disruption') {
        const ds = cloneDataset(this.getDataset());
        const alert: ServiceAlert = {
          id: `sync-alert-${Date.now()}`,
          lineId: String(proposal.newValue.lineId ?? 'all'),
          severity: 'disruption',
          title: proposal.title,
          message: proposal.summary,
          active: true,
          updatedAt: nowIso,
          sourceUrl: proposal.sourceUrl,
          lastVerifiedDate: nowIso.slice(0, 10),
        };
        ds.alerts.unshift(alert);
        ds.lastSyncedAt = nowIso;
        this.setDataset(ds);
      }
      return { proposal, appliedToOperational: false };
    }

    // Apply verified Category A operational update and create a version snapshot
    const current = cloneDataset(this.getDataset());
    if (proposal.entityType === 'station') {
      const val = proposal.newValue as unknown as Partial<MetroStation>;
      if (val.id && val.name && Array.isArray(val.lines) && val.lines.length > 0) {
        const idx = current.stations.findIndex((s) => s.id === val.id);
        const nextStation: MetroStation = {
          id: val.id,
          name: val.name,
          hindiName: val.hindiName || val.name,
          lines: val.lines,
          sequences:
            val.sequences ??
            val.lines.map((lid) => ({
              lineId: lid,
              order: current.stations.filter((s) => s.lines.includes(lid)).length,
            })),
          isInterchange: val.lines.length > 1,
          interchangeWalkMinutes: val.interchangeWalkMinutes ?? 4,
          lat: Number(val.lat ?? 28.6328),
          lng: Number(val.lng ?? 77.2197),
          schematicX: Number(val.schematicX ?? 760),
          schematicY: Number(val.schematicY ?? 530),
          firstTrain: val.firstTrain || '05:30',
          lastTrain: val.lastTrain || '23:15',
          accessibility: val.accessibility || 'Step-free access',
          facilities: val.facilities ?? ['Helpdesk'],
          parking: val.parking || 'Standard parking',
          nearbyLandmarks: val.nearbyLandmarks ?? [],
          feederBus: val.feederBus ?? [],
          aliases: val.aliases ?? [],
          layout: val.layout ?? 'Elevated',
          operationalStatus: 'operational',
        };
        if (idx >= 0) current.stations[idx] = { ...current.stations[idx], ...nextStation };
        else current.stations.push(nextStation);
      }
    } else if (proposal.entityType === 'line') {
      const val = proposal.newValue as unknown as Partial<MetroLine>;
      if (val.id && val.name) {
        const idx = current.lines.findIndex((l) => l.id === val.id);
        if (idx >= 0) current.lines[idx] = { ...current.lines[idx], ...val };
        else {
          current.lines.push({
            id: val.id,
            code: val.code || val.id.slice(0, 2).toUpperCase(),
            name: val.name,
            hindiName: val.hindiName || val.name,
            color: val.color || '#0EA5E9',
            textColor: val.textColor || '#FFFFFF',
            terminals: val.terminals ?? [val.name, val.name],
            operator: val.operator ?? 'DMRC',
            status: val.status ?? 'operational',
            frequencyPeakMin: val.frequencyPeakMin ?? 6,
            frequencyOffPeakMin: val.frequencyOffPeakMin ?? 9,
          });
        }
      }
    }

    current.lastSyncedAt = nowIso;
    const nextPatch = this.state.versions.length + 1;
    const newVersion = `2026.04.${nextPatch}`;
    this.state.currentVersionNumber = newVersion;
    this.setDataset(current);

    this.state.versions.unshift({
      versionId: `v-${Date.now()}`,
      versionNumber: newVersion,
      createdAt: nowIso,
      createdBy: reviewerEmail,
      summary: `Approved operational update: ${proposal.title}`,
      stationsCount: current.stations.length,
      linesCount: current.lines.length,
      dataset: cloneDataset(current),
    });

    return { proposal, appliedToOperational: true, version: newVersion };
  }

  public rejectProposal(proposalId: string, reviewerEmail: string): NetworkUpdateProposal | null {
    const proposal = this.state.proposals.find((p) => p.id === proposalId);
    if (!proposal) return null;
    proposal.status = 'rejected';
    proposal.reviewedBy = reviewerEmail;
    proposal.reviewedAt = new Date().toISOString();
    return proposal;
  }

  public snapshotCurrentDataset(actorEmail: string, summary: string): NetworkVersionSnapshot {
    const current = cloneDataset(this.getDataset());
    const nowIso = new Date().toISOString();
    const nextPatch = this.state.versions.length + 1;
    const versionNumber = `2026.04.${nextPatch}`;
    this.state.currentVersionNumber = versionNumber;
    const snap: NetworkVersionSnapshot = {
      versionId: `v-${Date.now()}-${nextPatch}`,
      versionNumber,
      createdAt: nowIso,
      createdBy: actorEmail,
      summary,
      stationsCount: current.stations.length,
      linesCount: current.lines.length,
      dataset: current,
    };
    this.state.versions.unshift(snap);
    this.state.versions = this.state.versions.slice(0, 20);
    return snap;
  }

  public rollbackToVersion(
    versionId: string,
    actorEmail: string
  ): { restoredVersion: string; dataset: NetworkDataset } | null {
    const target = this.state.versions.find((v) => v.versionId === versionId);
    if (!target) return null;
    const restored = cloneDataset(target.dataset);
    restored.lastSyncedAt = new Date().toISOString();
    this.setDataset(restored);
    this.state.currentVersionNumber = target.versionNumber;

    // Record rollback point in version history without losing backup
    this.state.versions.unshift({
      versionId: `v-rb-${Date.now()}`,
      versionNumber: `${target.versionNumber}-restored`,
      createdAt: new Date().toISOString(),
      createdBy: actorEmail,
      summary: `Rolled back active network to snapshot ${target.versionNumber}`,
      stationsCount: restored.stations.length,
      linesCount: restored.lines.length,
      dataset: cloneDataset(restored),
    });

    return { restoredVersion: target.versionNumber, dataset: restored };
  }
}
