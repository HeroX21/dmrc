import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleAuthProvider,
} from '../lib/firebase.ts';
import { getInitialNetworkDataset } from '../data/dmrcNetwork.ts';
import { DEFAULT_APP_SETTINGS } from '../data/ncrDestinations.ts';
import {
  applyClosuresToNetwork,
  planDoorToDoorJourneys,
} from '../shared/multimodalEngine.ts';
import { findMetroRoutes, type RouteSearchOutput } from '../shared/routeEngine.ts';
import type {
  AdminAccountRecord,
  AdminAuditLog,
  AdminAuthStatus,
  AdminPermissionKey,
  AdminRoleDefinition,
  AdminRoleId,
  AdminSessionRecord,
  AllowedSyncIntervalMinutes,
  AppSettings,
  AuthenticatedAdminProfile,
  DataSourceConfig,
  DoorToDoorJourneyOption,
  FareConfig,
  FareRuleSlab,
  JourneyRecord,
  Language,
  MetroLine,
  MetroStation,
  NetworkUpdateProposal,
  NetworkVersionSnapshot,
  PlaceLocation,
  RouteOption,
  ServiceAlert,
  StationClosureRule,
  SyncEngineStatus,
  SyncJobRecord,
  UpdateEntityType,
  UserFavourite,
} from '../shared/types.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';

export type ActiveTab = 'home' | 'planner' | 'map' | 'fare' | 'station' | 'admin';

export interface AutoSyncOverview {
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
  versions: Array<Omit<NetworkVersionSnapshot, 'dataset'>>;
  jobs: SyncJobRecord[];
  lastValidationValid: boolean;
  lastValidationErrors: string[];
}

export interface MultimodalSearchResult {
  options: DoorToDoorJourneyOption[];
  closureNotices: string[];
  error?: string;
}

interface MetroContextValue {
  // Navigation & UI state
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['en'];
  theme: 'light' | 'dark';
  toggleTheme: () => void;

  // App Branding & Settings (live customizable via Admin)
  appSettings: AppSettings;
  networkVersion: string;

  // Network data
  lines: MetroLine[];
  stations: MetroStation[];
  fareConfig: FareConfig;
  alerts: ServiceAlert[];
  closures: StationClosureRule[];
  networkLoading: boolean;
  getLineById: (id: string) => MetroLine | undefined;
  getStationById: (id: string) => MetroStation | undefined;

  // Station-to-Station Route selection & calculation
  fromStationId: string;
  toStationId: string;
  setFromStationId: (id: string) => void;
  setToStationId: (id: string) => void;
  swapStations: () => void;
  isHolidayFare: boolean;
  setIsHolidayFare: (val: boolean) => void;
  routeResult: RouteSearchOutput | null;
  selectedRouteIndex: number;
  setSelectedRouteIndex: (idx: number) => void;
  activeRoute: RouteOption | null;
  calculateAndOpenRoute: (fromId?: string, toId?: string) => void;

  // Door-to-Door Multimodal Planner state
  originPlace: PlaceLocation | null;
  destinationPlace: PlaceLocation | null;
  setOriginPlace: (place: PlaceLocation | null) => void;
  setDestinationPlace: (place: PlaceLocation | null) => void;
  swapPlaces: () => void;
  savedHomeLocation: PlaceLocation | null;
  saveHomeLocation: (place: PlaceLocation | null) => void;
  multimodalResult: MultimodalSearchResult | null;
  selectedMultimodalIndex: number;
  setSelectedMultimodalIndex: (idx: number) => void;
  activeMultimodalRoute: DoorToDoorJourneyOption | null;
  calculateDoorToDoorRoute: (
    overrideOrigin?: PlaceLocation,
    overrideDestination?: PlaceLocation
  ) => void;
  clearMultimodalRoute: () => void;

  // Map pick mode & opt-in live GPS location
  mapPickTarget: 'origin' | 'destination' | null;
  setMapPickTarget: (target: 'origin' | 'destination' | null) => void;
  userGpsLocation: { lat: number; lng: number } | null;
  setUserGpsLocation: (coords: { lat: number; lng: number } | null) => void;
  liveTrackingEnabled: boolean;
  setLiveTrackingEnabled: (enabled: boolean) => void;

  // Station details selection
  selectedStationId: string;
  openStationDetails: (stationId: string) => void;

  // Local Preferences Only (No Public Auth / No Account PII)
  favourites: UserFavourite[];
  isFavourite: (stationId: string) => boolean;
  toggleFavourite: (station: MetroStation) => void;
  journeyHistory: JourneyRecord[];
  clearJourneyHistory: () => void;

  // Admin-Only Auth (strictly separated from public users)
  adminUser: User | null;
  adminProfile: AuthenticatedAdminProfile | null;
  adminAuthStatus: AdminAuthStatus | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  hasPermission: (perm: AdminPermissionKey) => boolean;
  refreshAdminAuthStatus: () => Promise<void>;
  loginWithPassword: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  bootstrapSuperAdmin: (email: string, name: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ accepted: boolean; message: string }>;
  completePasswordReset: (token: string, newPassword: string) => Promise<string>;
  signInAsAdminWithGoogle: () => Promise<void>;
  signOutAdmin: () => Promise<void>;
  logoutAllSessions: () => Promise<number>;

  // Admin Portal APIs, RBAC & Auto-Sync Control Center
  adminAccounts: AdminAccountRecord[];
  adminRoles: AdminRoleDefinition[];
  allAdminPermissions: AdminPermissionKey[];
  myAdminSessions: AdminSessionRecord[];
  adminAuditLogs: AdminAuditLog[];
  autoSyncState: AutoSyncOverview | null;
  refreshAdminOverview: () => Promise<void>;
  refreshAuditLogs: (actionFilter?: string) => Promise<AdminAuditLog[]>;
  createAdminUser: (payload: {
    email: string;
    name: string;
    password: string;
    role: AdminRoleId;
    permissions?: AdminPermissionKey[];
  }) => Promise<AdminAccountRecord>;
  updateAdminUser: (
    adminId: string,
    payload: {
      role: AdminRoleId;
      permissions: AdminPermissionKey[];
      isActive: boolean;
      unlockAccount?: boolean;
    }
  ) => Promise<AdminAccountRecord>;
  deleteAdminUser: (adminId: string) => Promise<void>;
  revokeAdminUserSessions: (adminId: string) => Promise<number>;
  issueUserResetToken: (
    adminId: string
  ) => Promise<{ resetToken: string; expiresAt: string; targetEmail: string }>;
  saveAppSettings: (next: Partial<AppSettings>) => Promise<void>;
  saveBrandingSettings: (next: Partial<AppSettings>) => Promise<void>;
  saveMapConfig: (next: Partial<AppSettings['mapDefaults']>) => Promise<void>;
  saveJourneyTimeConfig: (next: Partial<AppSettings['journeyTimeConfig']>) => Promise<void>;
  saveInterchangeStation: (payload: {
    stationId: string;
    walkMinutes: number;
    lines?: string[];
  }) => Promise<void>;
  saveAdminStation: (station: Partial<MetroStation>) => Promise<void>;
  saveAdminLine: (line: Partial<MetroLine>) => Promise<void>;
  saveAdminFareRules: (fareConfig: FareConfig) => Promise<void>;
  publishServiceAlert: (alert: Omit<ServiceAlert, 'id' | 'updatedAt'>) => Promise<void>;
  removeServiceAlert: (alertId: string) => Promise<void>;
  addStationClosure: (closure: {
    targetType: 'station' | 'line';
    targetId: string;
    targetName: string;
    reason: string;
  }) => Promise<void>;
  removeStationClosure: (closureId: string) => Promise<void>;
  triggerAutoSyncNow: (skipExternalFetch?: boolean) => Promise<SyncJobRecord>;
  verifyNetworkIntegrity: () => Promise<{ valid: boolean; errors: string[]; warnings: string[] }>;
  approveSyncProposal: (proposalId: string) => Promise<void>;
  rejectSyncProposal: (proposalId: string) => Promise<void>;
  rollbackNetworkVersion: (versionId: string) => Promise<void>;
  toggleSyncSource: (sourceId: string, enabled: boolean) => Promise<void>;
  updateSyncSchedule: (minutes: AllowedSyncIntervalMinutes) => Promise<void>;
  stageSyncProposal: (payload: {
    title: string;
    summary: string;
    entityType: UpdateEntityType;
    changeType: NetworkUpdateProposal['changeType'];
    sourceId?: string;
    operationalStatusFlag?: string;
    previousValue?: Record<string, unknown> | null;
    newValue: Record<string, unknown>;
  }) => Promise<NetworkUpdateProposal>;
}

const MetroContext = createContext<MetroContextValue | null>(null);

const LOCAL_FAVS_KEY = 'dmn_guest_favourites_v1';
const LOCAL_HISTORY_KEY = 'dmn_guest_journeys_v1';
const THEME_KEY = 'dmn_theme_v1';
const LANG_KEY = 'dmn_lang_v1';
const HOME_LOCATION_KEY = 'dmn_home_location_v1';
const OFFLINE_SNAPSHOT_KEY = 'dmn_offline_snapshot_v1';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const MetroProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialData = useMemo(() => {
    const cached = readLocalJson<{
      lines?: MetroLine[];
      stations?: MetroStation[];
      fareConfig?: FareConfig;
      alerts?: ServiceAlert[];
    } | null>(OFFLINE_SNAPSHOT_KEY, null);
    const base = getInitialNetworkDataset();
    if (cached?.stations?.length && cached?.lines?.length) {
      return {
        ...base,
        lines: cached.lines,
        stations: cached.stations,
        fareConfig: cached.fareConfig ?? base.fareConfig,
        alerts: cached.alerts ?? base.alerts,
      };
    }
    return base;
  }, []);

  const [lines, setLines] = useState<MetroLine[]>(initialData.lines);
  const [stations, setStations] = useState<MetroStation[]>(initialData.stations);
  const [fareConfig, setFareConfig] = useState<FareConfig>(initialData.fareConfig);
  const [alerts, setAlerts] = useState<ServiceAlert[]>(initialData.alerts);
  const [closures, setClosures] = useState<StationClosureRule[]>([]);
  const [networkLoading, setNetworkLoading] = useState(false);

  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [networkVersion, setNetworkVersion] = useState<string>('2026.04.1');

  const isControlPanelPath = useCallback(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname;
    return p === '/control-panel' || p === '/control-panel/';
  }, []);

  const [activeTab, setActiveTabState] = useState<ActiveTab>(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname === '/control-panel' ||
        window.location.pathname === '/control-panel/')
    ) {
      return 'admin';
    }
    return 'home';
  });

  const setActiveTab = useCallback(
    (tab: ActiveTab) => {
      setActiveTabState(tab);
      if (typeof window !== 'undefined' && tab !== 'admin' && isControlPanelPath()) {
        window.history.pushState(null, '', '/');
      }
    },
    [isControlPanelPath]
  );

  const [language, setLanguageState] = useState<Language>(() =>
    readLocalJson<Language>(LANG_KEY, 'en')
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    readLocalJson<'light' | 'dark'>(THEME_KEY, 'light')
  );

  const [fromStationId, setFromStationId] = useState<string>('kashmere-gate');
  const [toStationId, setToStationId] = useState<string>('rajiv-chowk');
  const [isHolidayFare, setIsHolidayFare] = useState<boolean>(false);
  const [routeResult, setRouteResult] = useState<RouteSearchOutput | null>(null);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number>(0);
  const [selectedStationId, setSelectedStationId] = useState<string>('rajiv-chowk');

  // Door-to-door multimodal state
  const [savedHomeLocation, setSavedHomeLocationState] = useState<PlaceLocation | null>(() =>
    readLocalJson<PlaceLocation | null>(HOME_LOCATION_KEY, null)
  );
  const [originPlace, setOriginPlace] = useState<PlaceLocation | null>(() => {
    const saved = readLocalJson<PlaceLocation | null>(HOME_LOCATION_KEY, null);
    if (saved) return saved;
    return {
      id: 'station:kashmere-gate',
      name: 'Kashmere Gate Metro Station',
      address: 'Kashmere Gate ISBT / Red-Yellow-Violet Interchange',
      category: 'metro_station',
      lat: 28.6675,
      lng: 77.2282,
      stationId: 'kashmere-gate',
      source: 'metro',
    };
  });
  const [destinationPlace, setDestinationPlace] = useState<PlaceLocation | null>({
    id: 'pvr-select-citywalk-saket',
    name: 'PVR IMAX Select Citywalk Mall',
    address: 'A-3, Saket District Centre, Sector 6, Pushp Vihar, New Delhi 110017',
    category: 'movie_theatre',
    lat: 28.5286,
    lng: 77.2192,
    source: 'curated',
  });
  const [multimodalResult, setMultimodalResult] = useState<MultimodalSearchResult | null>(null);
  const [selectedMultimodalIndex, setSelectedMultimodalIndex] = useState<number>(0);

  // Map picker & Opt-in GPS tracking
  const [mapPickTarget, setMapPickTarget] = useState<'origin' | 'destination' | null>(null);
  const [userGpsLocation, setUserGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [liveTrackingEnabled, setLiveTrackingEnabled] = useState<boolean>(false);

  // Admin-only authentication state
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AuthenticatedAdminProfile | null>(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [cookieAuthChecked, setCookieAuthChecked] = useState<boolean>(false);
  const [firebaseAuthChecked, setFirebaseAuthChecked] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountRecord[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleDefinition[]>([]);
  const [allAdminPermissions, setAllAdminPermissions] = useState<AdminPermissionKey[]>([]);
  const [myAdminSessions, setMyAdminSessions] = useState<AdminSessionRecord[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLog[]>([]);
  const [autoSyncState, setAutoSyncState] = useState<AutoSyncOverview | null>(null);
  const multimodalRequestSeqRef = useRef<number>(0);

  // Local device preferences (no public user accounts)
  const [favourites, setFavourites] = useState<UserFavourite[]>(() =>
    readLocalJson<UserFavourite[]>(LOCAL_FAVS_KEY, [
      { stationId: 'rajiv-chowk', stationName: 'Rajiv Chowk', addedAt: new Date().toISOString() },
      { stationId: 'kashmere-gate', stationName: 'Kashmere Gate', addedAt: new Date().toISOString() },
      { stationId: 'hauz-khas', stationName: 'Hauz Khas', addedAt: new Date().toISOString() },
    ])
  );
  const [journeyHistory, setJourneyHistory] = useState<JourneyRecord[]>(() =>
    readLocalJson<JourneyRecord[]>(LOCAL_HISTORY_KEY, [])
  );

  // Sync HTML .dark class & live Branding CSS variables from AppSettings
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand-primary', appSettings.primaryColor || '#0B2545');
    root.style.setProperty('--brand-secondary', appSettings.secondaryColor || '#2563EB');
    if (appSettings.fontFamily === 'DM Sans') {
      root.style.setProperty('--font-display', "'DM Sans', system-ui, sans-serif");
    } else if (appSettings.fontFamily === 'System UI') {
      root.style.setProperty('--font-display', 'system-ui, -apple-system, sans-serif');
    } else {
      root.style.setProperty('--font-display', "'Plus Jakarta Sans', system-ui, sans-serif");
    }
    document.title = `${appSettings.appName} — ${appSettings.tagline}`;

    if (appSettings.faviconUrl) {
      const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (iconEl) iconEl.href = appSettings.faviconUrl;
    }
  }, [appSettings]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANG_KEY, JSON.stringify(lang));
    } catch {
      // Ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const saveHomeLocation = useCallback((place: PlaceLocation | null) => {
    setSavedHomeLocationState(place);
    try {
      if (place) {
        localStorage.setItem(HOME_LOCATION_KEY, JSON.stringify(place));
      } else {
        localStorage.removeItem(HOME_LOCATION_KEY);
      }
    } catch {
      // Ignore
    }
  }, []);

  // Hydrate network & settings from Express backend on mount + cache offline snapshot
  useEffect(() => {
    let cancelled = false;
    setNetworkLoading(true);
    Promise.all([
      fetch('/api/network').then((res) => (res.ok ? res.json() : null)),
      fetch('/api/settings').then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([netData, settingsData]) => {
        if (cancelled) return;
        if (netData?.stations && netData?.lines) {
          setLines(netData.lines);
          setStations(netData.stations);
          if (netData.fareConfig) setFareConfig(netData.fareConfig);
          if (netData.alerts) setAlerts(netData.alerts);
          if (Array.isArray(netData.closures)) setClosures(netData.closures);
          if (netData.networkVersion) setNetworkVersion(netData.networkVersion);
          try {
            localStorage.setItem(
              OFFLINE_SNAPSHOT_KEY,
              JSON.stringify({
                lines: netData.lines,
                stations: netData.stations,
                fareConfig: netData.fareConfig,
                alerts: netData.alerts,
              })
            );
          } catch {
            // Ignore offline cache quota failures
          }
        }
        if (settingsData?.settings) {
          setAppSettings(settingsData.settings);
          if (!localStorage.getItem(THEME_KEY) && settingsData.settings.defaultTheme) {
            setTheme(settingsData.settings.defaultTheme);
          }
        }
        if (Array.isArray(settingsData?.closures)) {
          setClosures(settingsData.closures);
        }
        if (settingsData?.networkVersion) {
          setNetworkVersion(settingsData.networkVersion);
        }
      })
      .catch(() => {
        // Offline mode relies seamlessly on localStorage snapshot or bundled dataset
      })
      .finally(() => {
        if (!cancelled) setNetworkLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Handle shared route URL parameters (?from=...&to=...) & hash changes
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromParam = params.get('from');
    const toParam = params.get('to');
    if (fromParam && toParam) {
      setFromStationId(fromParam);
      setToStationId(toParam);
      const computed = findMetroRoutes(
        fromParam,
        toParam,
        initialData.stations,
        initialData.lines,
        initialData.fareConfig
      );
      setRouteResult(computed);
      setSelectedRouteIndex(0);
      setActiveTabState('planner');
    }

    const onPopState = () => {
      if (isControlPanelPath()) {
        setActiveTabState('admin');
      } else {
        setActiveTabState((prev) => (prev === 'admin' ? 'home' : prev));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [initialData, isControlPanelPath]);

  const refreshAdminAuthStatus = useCallback(async () => {
    try {
      const [statusRes, meRes] = await Promise.all([
        fetch('/api/admin/auth/status', { credentials: 'include' }),
        fetch('/api/admin/auth/me', { credentials: 'include' }),
      ]);
      if (statusRes.ok) {
        setAdminAuthStatus((await statusRes.json()) as AdminAuthStatus);
      }
      if (meRes.ok) {
        const meData = (await meRes.json()) as {
          authenticated: boolean;
          profile: AuthenticatedAdminProfile | null;
        };
        setAdminProfile(meData.authenticated && meData.profile ? meData.profile : null);
      }
    } catch {
      // Ignore network hiccups during bootstrap check
    } finally {
      setCookieAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'admin') {
      void refreshAdminAuthStatus();
    } else {
      setCookieAuthChecked(true);
    }
  }, [activeTab, refreshAdminAuthStatus]);

  // Admin-Only Firebase Auth listener (NO public user profiles created in Firestore!)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setAdminUser(firebaseUser);
      setFirebaseAuthChecked(true);
      if (firebaseUser && (!firebaseUser.emailVerified || firebaseUser.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase())) {
        setAuthError(
          `Signed-in account (${firebaseUser.email ?? 'unknown'}) is not on the authorized administrator allowlist.`
        );
      } else {
        setAuthError(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const authReady = cookieAuthChecked && firebaseAuthChecked;

  // Public read-only Firestore listeners for admin-published alerts, fare rules & settings
  useEffect(() => {
    const unsubAlerts = onSnapshot(
      collection(db, 'serviceAlerts'),
      (snap) => {
        if (snap.empty) return;
        const remoteAlerts: ServiceAlert[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            lineId: String(data.lineId ?? 'all'),
            severity: (data.severity as ServiceAlert['severity']) ?? 'info',
            title: String(data.title ?? ''),
            message: String(data.message ?? ''),
            active: Boolean(data.active ?? true),
            updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
          };
        });
        setAlerts((prev) => {
          const map = new Map<string, ServiceAlert>();
          prev.forEach((a) => map.set(a.id, a));
          remoteAlerts.forEach((a) => map.set(a.id, a));
          return Array.from(map.values()).filter((a) => a.active);
        });
      },
      () => {}
    );

    const unsubFares = onSnapshot(
      collection(db, 'fareRules'),
      (snap) => {
        if (snap.empty) return;
        const remoteSlabs: FareRuleSlab[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              label: String(data.label),
              maxKm: Number(data.maxKm),
              weekdayFare: Number(data.weekdayFare),
              holidayFare: Number(data.holidayFare),
              smartCardDiscountPct: Number(data.smartCardDiscountPct),
            };
          })
          .sort((a, b) => a.maxKm - b.maxKm);
        if (remoteSlabs.length > 0) {
          setFareConfig((prev) => ({
            ...prev,
            slabs: remoteSlabs,
            lastUpdated: new Date().toISOString().slice(0, 10),
          }));
        }
      },
      () => {}
    );

    return () => {
      unsubAlerts();
      unsubFares();
    };
  }, []);

  const firebaseGoogleIsAdmin = Boolean(
    adminUser?.emailVerified &&
      adminUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  const isAdmin = Boolean(adminProfile || firebaseGoogleIsAdmin);

  const effectiveAdminProfile = useMemo<AuthenticatedAdminProfile | null>(() => {
    if (adminProfile) return adminProfile;
    if (firebaseGoogleIsAdmin && adminUser?.email) {
      return {
        id: adminUser.uid,
        email: adminUser.email.toLowerCase(),
        name: adminUser.displayName || 'Primary Super Admin',
        role: 'super_admin',
        permissions: [
          'manage_lines',
          'manage_stations',
          'manage_interchanges',
          'manage_fares',
          'manage_journey_time',
          'manage_sync',
          'manage_map_config',
          'manage_branding',
          'manage_app_settings',
          'manage_admins',
          'view_audit_logs',
        ],
        authMethod: 'firebase_google',
      };
    }
    return null;
  }, [adminProfile, firebaseGoogleIsAdmin, adminUser]);

  const hasPermission = useCallback(
    (perm: AdminPermissionKey): boolean => {
      if (!effectiveAdminProfile) return false;
      if (effectiveAdminProfile.role === 'super_admin') return true;
      return effectiveAdminProfile.permissions.includes(perm);
    },
    [effectiveAdminProfile]
  );

  const isAdminRef = useRef(isAdmin);
  isAdminRef.current = isAdmin;
  const adminProfileRef = useRef(adminProfile);
  adminProfileRef.current = adminProfile;
  const adminUserRef = useRef(adminUser);
  adminUserRef.current = adminUser;
  const firebaseGoogleIsAdminRef = useRef(firebaseGoogleIsAdmin);
  firebaseGoogleIsAdminRef.current = firebaseGoogleIsAdmin;

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const profile = adminProfileRef.current;
    if (profile?.csrfToken) {
      return {
        'Content-Type': 'application/json',
        'X-CSRF-Token': profile.csrfToken,
      };
    }
    const fbUser = adminUserRef.current;
    if (fbUser && firebaseGoogleIsAdminRef.current) {
      const token = await fbUser.getIdToken();
      return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };
    }
    throw new Error('Administrator sign-in required.');
  }, []);

  const persistSyncSettingsToFirestore = useCallback(
    async (overview: AutoSyncOverview, actorEmail: string) => {
      if (!firebaseGoogleIsAdmin) return;
      try {
        await setDoc(doc(db, 'syncSettings', 'config'), {
          id: 'config',
          syncIntervalMinutes: overview.syncIntervalMinutes,
          cronExpression: overview.cronExpression,
          syncStatus: overview.syncStatus,
          lastSuccessfulSyncAt: String(overview.lastSuccessfulSyncAt ?? '').slice(0, 64),
          lastSyncError: String(overview.lastSyncError ?? '').slice(0, 400),
          updatedBy: actorEmail.slice(0, 160),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore transient Firestore connectivity errors; backend holds active cron schedule
      }
    },
    [firebaseGoogleIsAdmin]
  );

  const refreshAdminOverview = useCallback(async () => {
    if (!isAdminRef.current) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/overview', { headers, credentials: 'include' });
      if (!isAdminRef.current) return;
      if (res.status === 401) {
        setAdminProfile(null);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (!isAdminRef.current) return;
      if (data.adminProfile) {
        setAdminProfile((prev) => {
          if (
            prev &&
            prev.id === data.adminProfile.id &&
            prev.sessionId === data.adminProfile.sessionId &&
            prev.role === data.adminProfile.role &&
            prev.csrfToken === data.adminProfile.csrfToken &&
            JSON.stringify(prev.permissions) === JSON.stringify(data.adminProfile.permissions)
          ) {
            return prev;
          }
          return data.adminProfile as AuthenticatedAdminProfile;
        });
      }
      if (data.settings) setAppSettings(data.settings);
      if (Array.isArray(data.closures)) setClosures(data.closures);
      if (Array.isArray(data.auditLogs)) setAdminAuditLogs(data.auditLogs);
      if (Array.isArray(data.admins)) setAdminAccounts(data.admins);
      if (Array.isArray(data.roles)) setAdminRoles(data.roles);
      if (Array.isArray(data.allPermissions)) setAllAdminPermissions(data.allPermissions);
      if (Array.isArray(data.mySessions)) setMyAdminSessions(data.mySessions);
      if (data.autoSync) {
        let activeAutoSync = data.autoSync as AutoSyncOverview;
        if (firebaseGoogleIsAdminRef.current) {
          try {
            const snap = await getDoc(doc(db, 'syncSettings', 'config'));
            const persisted = snap.exists() ? snap.data() : null;
            const persistedInterval = Number(persisted?.syncIntervalMinutes);
            if (
              [15, 30, 60, 360, 1440].includes(persistedInterval) &&
              persistedInterval !== activeAutoSync.syncIntervalMinutes
            ) {
              const schedRes = await fetch('/api/admin/sync/schedule', {
                method: 'PUT',
                headers,
                credentials: 'include',
                body: JSON.stringify({ syncIntervalMinutes: persistedInterval }),
              });
              if (schedRes.ok) {
                const schedData = await schedRes.json();
                if (schedData.autoSync) activeAutoSync = schedData.autoSync as AutoSyncOverview;
              }
            }
          } catch {
            // Ignore if Firestore rules/doc not yet seeded
          }
        }
        setAutoSyncState(activeAutoSync);
        setNetworkVersion(activeAutoSync.currentVersionNumber);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    if (isAdmin) {
      void refreshAdminOverview();
    }
  }, [isAdmin, refreshAdminOverview]);

  const lineMap = useMemo(() => {
    const map = new Map<string, MetroLine>();
    for (const l of lines) map.set(l.id, l);
    return map;
  }, [lines]);

  const stationMap = useMemo(() => {
    const map = new Map<string, MetroStation>();
    for (const s of stations) map.set(s.id, s);
    return map;
  }, [stations]);

  const getLineById = useCallback((id: string) => lineMap.get(id), [lineMap]);
  const getStationById = useCallback((id: string) => stationMap.get(id), [stationMap]);

  // Closure-adjusted effective stations/lines for client-side fallback routing
  const { activeStations, activeLines } = useMemo(
    () => applyClosuresToNetwork(stations, lines, closures),
    [stations, lines, closures]
  );

  // Recalculate active routes when holiday toggle, closures, fare rules, or journey speed config change
  useEffect(() => {
    if (routeResult && fromStationId && toStationId) {
      const updated = findMetroRoutes(
        fromStationId,
        toStationId,
        activeStations,
        activeLines,
        fareConfig,
        { isHoliday: isHolidayFare, journeyTimeConfig: appSettings.journeyTimeConfig }
      );
      setRouteResult(updated);
    }
    if (multimodalResult && originPlace && destinationPlace) {
      const updatedMm = planDoorToDoorJourneys({
        origin: originPlace,
        destination: destinationPlace,
        stations,
        lines,
        fareConfig,
        closures,
        isHoliday: isHolidayFare,
      });
      setMultimodalResult(updatedMm);
    }
  }, [isHolidayFare, fareConfig, stations, lines, closures, appSettings.journeyTimeConfig]);

  const recordJourney = useCallback((route: RouteOption) => {
    const entry: JourneyRecord = {
      id: `j-${Date.now()}`,
      fromStationId: route.fromStation.id,
      fromStationName: route.fromStation.name,
      toStationId: route.toStation.id,
      toStationName: route.toStation.name,
      durationMinutes: route.totalMinutes,
      fareInr: route.fare.singleJourneyFare,
      interchanges: route.interchangeCount,
      searchedAt: new Date().toISOString(),
    };

    setJourneyHistory((prev) => {
      const filtered = prev.filter(
        (item) =>
          !(
            item.fromStationId === entry.fromStationId &&
            item.toStationId === entry.toStationId
          )
      );
      const next = [entry, ...filtered].slice(0, 10);
      try {
        localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const calculateAndOpenRoute = useCallback(
    (overrideFrom?: string, overrideTo?: string) => {
      const fId = overrideFrom ?? fromStationId;
      const tId = overrideTo ?? toStationId;
      if (overrideFrom) setFromStationId(overrideFrom);
      if (overrideTo) setToStationId(overrideTo);

      const computed = findMetroRoutes(fId, tId, activeStations, activeLines, fareConfig, {
        isHoliday: isHolidayFare,
        journeyTimeConfig: appSettings.journeyTimeConfig,
      });
      setRouteResult(computed);
      setSelectedRouteIndex(0);
      setMultimodalResult(null);
      setActiveTab('planner');

      if (!computed.error && computed.routes.length > 0) {
        recordJourney(computed.routes[0]);
      }
    },
    [
      fromStationId,
      toStationId,
      activeStations,
      activeLines,
      fareConfig,
      isHolidayFare,
      appSettings.journeyTimeConfig,
      recordJourney,
      setActiveTab,
    ]
  );

  const calculateDoorToDoorRoute = useCallback(
    (overrideOrigin?: PlaceLocation, overrideDestination?: PlaceLocation) => {
      const org = overrideOrigin ?? originPlace;
      const dest = overrideDestination ?? destinationPlace;
      if (overrideOrigin) setOriginPlace(overrideOrigin);
      if (overrideDestination) setDestinationPlace(overrideDestination);

      if (!org || !dest) {
        setMultimodalResult({
          options: [],
          closureNotices: [],
          error: 'Please select both an origin and a destination place.',
        });
        setActiveTab('planner');
        return;
      }

      const computed = planDoorToDoorJourneys({
        origin: org,
        destination: dest,
        stations,
        lines,
        fareConfig,
        closures,
        isHoliday: isHolidayFare,
      });

      setMultimodalResult(computed);
      setSelectedMultimodalIndex(0);
      const primary = computed.options[0];
      if (primary?.metroRoute) {
        setFromStationId(primary.metroRoute.fromStation.id);
        setToStationId(primary.metroRoute.toStation.id);
        setRouteResult({ routes: [primary.metroRoute] });
        setSelectedRouteIndex(0);
        recordJourney(primary.metroRoute);
      }
      setActiveTab('planner');

      // Asynchronously upgrade walking & road paths with OSRM geometry and timings
      if (computed.options.length > 0 && appSettings.apiIntegrations.osmOsrmEnabled) {
        const reqSeq = ++multimodalRequestSeqRef.current;
        fetch('/api/multimodal-route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin: org,
            destination: dest,
            isHoliday: isHolidayFare,
          }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((serverResult: MultimodalSearchResult | null) => {
            if (reqSeq !== multimodalRequestSeqRef.current || !serverResult?.options?.length) {
              return;
            }
            setMultimodalResult(serverResult);
          })
          .catch(() => {
            // Keep instant local multimodal calculation if network/OSRM unavailable
          });
      }
    },
    [
      originPlace,
      destinationPlace,
      stations,
      lines,
      fareConfig,
      closures,
      isHolidayFare,
      appSettings.apiIntegrations.osmOsrmEnabled,
      recordJourney,
      setActiveTab,
    ]
  );

  const clearMultimodalRoute = useCallback(() => {
    setMultimodalResult(null);
  }, []);

  const swapStations = useCallback(() => {
    setFromStationId((prevFrom) => {
      const nextFrom = toStationId;
      setToStationId(prevFrom);
      if (routeResult) {
        const computed = findMetroRoutes(
          nextFrom,
          prevFrom,
          activeStations,
          activeLines,
          fareConfig,
          { isHoliday: isHolidayFare }
        );
        setRouteResult(computed);
        setSelectedRouteIndex(0);
      }
      return nextFrom;
    });
  }, [toStationId, routeResult, activeStations, activeLines, fareConfig, isHolidayFare]);

  const swapPlaces = useCallback(() => {
    const prevOrigin = originPlace;
    const prevDest = destinationPlace;
    setOriginPlace(prevDest);
    setDestinationPlace(prevOrigin);
    if (multimodalResult && prevOrigin && prevDest) {
      const computed = planDoorToDoorJourneys({
        origin: prevDest,
        destination: prevOrigin,
        stations,
        lines,
        fareConfig,
        closures,
        isHoliday: isHolidayFare,
      });
      setMultimodalResult(computed);
      setSelectedMultimodalIndex(0);
    }
  }, [
    originPlace,
    destinationPlace,
    multimodalResult,
    stations,
    lines,
    fareConfig,
    closures,
    isHolidayFare,
  ]);

  const openStationDetails = useCallback(
    (stationId: string) => {
      setSelectedStationId(stationId);
      setActiveTab('station');
    },
    [setActiveTab]
  );

  const isFavourite = useCallback(
    (stationId: string) => favourites.some((f) => f.stationId === stationId),
    [favourites]
  );

  const toggleFavourite = useCallback(
    (station: MetroStation) => {
      const exists = favourites.some((f) => f.stationId === station.id);
      setFavourites((prev) => {
        const next = exists
          ? prev.filter((f) => f.stationId !== station.id)
          : [
              {
                stationId: station.id,
                stationName: station.name,
                addedAt: new Date().toISOString(),
              },
              ...prev,
            ];
        try {
          localStorage.setItem(LOCAL_FAVS_KEY, JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
    },
    [favourites]
  );

  const clearJourneyHistory = useCallback(() => {
    setJourneyHistory([]);
    try {
      localStorage.removeItem(LOCAL_HISTORY_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const loginWithPassword = useCallback(async (email: string, password: string, rememberMe: boolean) => {
    setAuthError(null);
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password, rememberMe }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error ?? 'Sign-in failed.';
      setAuthError(msg);
      throw new Error(msg);
    }
    const nextProfile = data.profile as AuthenticatedAdminProfile;
    isAdminRef.current = true;
    adminProfileRef.current = nextProfile;
    setAdminProfile(nextProfile);
    setAdminAuthStatus((prev) =>
      prev
        ? { ...prev, hasPasswordAdmin: true, allowBootstrap: false }
        : { hasPasswordAdmin: true, allowBootstrap: false, googleAdminSignInEnabled: true }
    );
  }, []);

  const bootstrapSuperAdmin = useCallback(async (email: string, name: string, password: string) => {
    setAuthError(null);
    const res = await fetch('/api/admin/auth/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, name, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error ?? 'Initial Super Admin setup failed.';
      setAuthError(msg);
      throw new Error(msg);
    }
    const nextProfile = data.profile as AuthenticatedAdminProfile;
    isAdminRef.current = true;
    adminProfileRef.current = nextProfile;
    setAdminProfile(nextProfile);
    setAdminAuthStatus((prev) =>
      prev
        ? { ...prev, hasPasswordAdmin: true, allowBootstrap: false }
        : { hasPasswordAdmin: true, allowBootstrap: false, googleAdminSignInEnabled: true }
    );
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const res = await fetch('/api/admin/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? 'Unable to process password reset request.');
    }
    return data as { accepted: boolean; message: string };
  }, []);

  const completePasswordReset = useCallback(async (token: string, newPassword: string) => {
    const res = await fetch('/api/admin/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ token, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? 'Password reset failed.');
    }
    setAdminProfile(null);
    return String(data.email ?? '');
  }, []);

  const signInAsAdminWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setAuthError(msg);
    }
  }, []);

  const signOutAdmin = useCallback(async () => {
    const profileSnap = adminProfileRef.current;
    isAdminRef.current = false;
    setAdminProfile(null);
    setAdminAccounts([]);
    setMyAdminSessions([]);
    setAdminAuditLogs([]);
    try {
      if (profileSnap?.csrfToken) {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': profileSnap.csrfToken,
          },
          credentials: 'include',
        });
      } else if (adminUser && firebaseGoogleIsAdmin) {
        const token = await adminUser.getIdToken();
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          credentials: 'include',
        });
      }
    } catch {
      // Always keep local signed-out state
    }
    if (adminUser) {
      await signOut(auth).catch(() => {});
    }
  }, [adminUser, firebaseGoogleIsAdmin]);

  const logoutAllSessions = useCallback(async () => {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/admin/auth/logout-all', {
      method: 'POST',
      headers,
      credentials: 'include',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? 'Failed to revoke all sessions.');
    }
    setAdminProfile(null);
    setAdminAccounts([]);
    setMyAdminSessions([]);
    setAdminAuditLogs([]);
    if (adminUser) {
      await signOut(auth).catch(() => {});
    }
    return Number(data.revokedCount ?? 0);
  }, [adminUser, getAuthHeaders]);

  // === Admin Actions ===

  const refreshAuditLogs = useCallback(
    async (actionFilter = 'all') => {
      if (!isAdmin) return [];
      const headers = await getAuthHeaders();
      const qs = actionFilter && actionFilter !== 'all' ? `?action=${encodeURIComponent(actionFilter)}` : '';
      const res = await fetch(`/api/admin/audit-logs${qs}`, {
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to load audit logs.');
      }
      const data = (await res.json()) as { logs: AdminAuditLog[] };
      setAdminAuditLogs(data.logs);
      return data.logs;
    },
    [isAdmin, getAuthHeaders]
  );

  const createAdminUser = useCallback(
    async (payload: {
      email: string;
      name: string;
      password: string;
      role: AdminRoleId;
      permissions?: AdminPermissionKey[];
    }) => {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to create administrator.');
      }
      await refreshAdminOverview();
      return data.admin as AdminAccountRecord;
    },
    [getAuthHeaders, refreshAdminOverview]
  );

  const updateAdminUser = useCallback(
    async (
      adminId: string,
      payload: {
        role: AdminRoleId;
        permissions: AdminPermissionKey[];
        isActive: boolean;
        unlockAccount?: boolean;
      }
    ) => {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/users/${encodeURIComponent(adminId)}`, {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to update administrator.');
      }
      await refreshAdminOverview();
      return data.admin as AdminAccountRecord;
    },
    [getAuthHeaders, refreshAdminOverview]
  );

  const deleteAdminUser = useCallback(
    async (adminId: string) => {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/users/${encodeURIComponent(adminId)}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to delete administrator.');
      }
      await refreshAdminOverview();
    },
    [getAuthHeaders, refreshAdminOverview]
  );

  const revokeAdminUserSessions = useCallback(
    async (adminId: string) => {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(adminId)}/revoke-sessions`,
        {
          method: 'POST',
          headers,
          credentials: 'include',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to revoke sessions.');
      }
      await refreshAdminOverview();
      return Number(data.revokedCount ?? 0);
    },
    [getAuthHeaders, refreshAdminOverview]
  );

  const issueUserResetToken = useCallback(
    async (adminId: string) => {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(adminId)}/reset-token`,
        {
          method: 'POST',
          headers,
          credentials: 'include',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to generate reset token.');
      }
      await refreshAdminOverview();
      return data as { resetToken: string; expiresAt: string; targetEmail: string };
    },
    [getAuthHeaders, refreshAdminOverview]
  );

  const saveAppSettings = useCallback(
    async (next: Partial<AppSettings>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to save app settings.');
      }
      const data = (await res.json()) as { settings: AppSettings };
      setAppSettings(data.settings);
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const saveBrandingSettings = useCallback(
    async (next: Partial<AppSettings>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/branding', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to save branding.');
      }
      const data = (await res.json()) as { settings: AppSettings };
      setAppSettings(data.settings);
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const saveMapConfig = useCallback(
    async (next: Partial<AppSettings['mapDefaults']>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/map-config', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to save map configuration.');
      }
      const data = (await res.json()) as { settings: AppSettings };
      setAppSettings(data.settings);
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const saveJourneyTimeConfig = useCallback(
    async (next: Partial<AppSettings['journeyTimeConfig']>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/journey-time', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to save journey time settings.');
      }
      const data = (await res.json()) as { settings: AppSettings };
      setAppSettings(data.settings);
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const saveInterchangeStation = useCallback(
    async (payload: { stationId: string; walkMinutes: number; lines?: string[] }) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/interchanges', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to update interchange.');
      }
      const { station } = (await res.json()) as { station: MetroStation };
      setStations((prev) => prev.map((s) => (s.id === station.id ? station : s)));
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const saveAdminStation = useCallback(
    async (stationData: Partial<MetroStation>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/stations', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(stationData),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to save station.');
      }
      const { station } = (await res.json()) as { station: MetroStation };
      setStations((prev) => {
        const idx = prev.findIndex((s) => s.id === station.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = station;
          return copy;
        }
        return [...prev, station];
      });
      if (firebaseGoogleIsAdmin) {
        try {
          await setDoc(doc(db, 'networkStations', station.id), {
            id: station.id,
            name: station.name,
            hindiName: station.hindiName,
            primaryLine: station.lines[0] ?? 'yellow',
            lat: station.lat,
            lng: station.lng,
            firstTrain: station.firstTrain,
            lastTrain: station.lastTrain,
            parking: station.parking,
            accessibility: station.accessibility,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore transient Firestore error
        }
      }
      void refreshAdminOverview();
    },
    [isAdmin, firebaseGoogleIsAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const saveAdminLine = useCallback(
    async (lineData: Partial<MetroLine>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/lines', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(lineData),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to save metro line.');
      }
      const { line } = (await res.json()) as { line: MetroLine };
      setLines((prev) => {
        const idx = prev.findIndex((l) => l.id === line.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = line;
          return copy;
        }
        return [...prev, line];
      });
      if (firebaseGoogleIsAdmin) {
        try {
          await setDoc(doc(db, 'networkLines', line.id), {
            id: line.id,
            name: line.name,
            hindiName: line.hindiName,
            color: line.color,
            status: line.status,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore
        }
      }
      void refreshAdminOverview();
    },
    [isAdmin, firebaseGoogleIsAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const saveAdminFareRules = useCallback(
    async (updatedConfig: FareConfig) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/fare-rules', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(updatedConfig),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to update fare rules.');
      }
      const data = (await res.json()) as { fareConfig: FareConfig };
      setFareConfig(data.fareConfig);
      if (firebaseGoogleIsAdmin) {
        try {
          for (const slab of data.fareConfig.slabs) {
            await setDoc(doc(db, 'fareRules', slab.id), {
              id: slab.id,
              label: slab.label,
              maxKm: slab.maxKm,
              weekdayFare: slab.weekdayFare,
              holidayFare: slab.holidayFare,
              smartCardDiscountPct: slab.smartCardDiscountPct,
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Ignore
        }
      }
      void refreshAdminOverview();
    },
    [isAdmin, firebaseGoogleIsAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const publishServiceAlert = useCallback(
    async (alertInput: Omit<ServiceAlert, 'id' | 'updatedAt'>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/alerts', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(alertInput),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to publish alert.');
      }
      const { alert } = (await res.json()) as { alert: ServiceAlert };
      setAlerts((prev) => [alert, ...prev]);
      if (firebaseGoogleIsAdmin) {
        try {
          await setDoc(doc(db, 'serviceAlerts', alert.id), {
            id: alert.id,
            lineId: alert.lineId,
            severity: alert.severity,
            title: alert.title,
            message: alert.message,
            active: alert.active,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore
        }
      }
      void refreshAdminOverview();
    },
    [isAdmin, firebaseGoogleIsAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const removeServiceAlert = useCallback(
    async (alertId: string) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/alerts/${encodeURIComponent(alertId)}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to delete alert.');
      }
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      if (firebaseGoogleIsAdmin) {
        try {
          await deleteDoc(doc(db, 'serviceAlerts', alertId));
        } catch {
          // Alert might be static seed alert not yet in Firestore
        }
      }
      void refreshAdminOverview();
    },
    [isAdmin, firebaseGoogleIsAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const addStationClosure = useCallback(
    async (closureInput: {
      targetType: 'station' | 'line';
      targetId: string;
      targetName: string;
      reason: string;
    }) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/closures', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(closureInput),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to activate temporary closure.');
      }
      const data = await res.json();
      setClosures(data.closures ?? []);
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const removeStationClosure = useCallback(
    async (closureId: string) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/closures/${encodeURIComponent(closureId)}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to lift closure.');
      }
      const data = await res.json();
      setClosures(data.closures ?? []);
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const triggerAutoSyncNow = useCallback(
    async (skipExternalFetch = false): Promise<SyncJobRecord> => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/sync/run', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ skipExternalFetch }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to execute network synchronization.');
      }
      const data = await res.json();
      if (data.autoSync) {
        setAutoSyncState(data.autoSync);
        await persistSyncSettingsToFirestore(
          data.autoSync as AutoSyncOverview,
          effectiveAdminProfile?.email ?? ADMIN_EMAIL
        );
      }
      void refreshAdminOverview();
      return data.job as SyncJobRecord;
    },
    [isAdmin, effectiveAdminProfile, getAuthHeaders, persistSyncSettingsToFirestore, refreshAdminOverview]
  );

  const verifyNetworkIntegrity = useCallback(async () => {
    if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
    const headers = await getAuthHeaders();
    const res = await fetch('/api/admin/sync/verify', {
      method: 'POST',
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error ?? 'Verification check failed.');
    }
    const data = await res.json();
    if (data.autoSync) setAutoSyncState(data.autoSync);
    void refreshAdminOverview();
    return data.verification as { valid: boolean; errors: string[]; warnings: string[] };
  }, [isAdmin, getAuthHeaders, refreshAdminOverview]);

  const approveSyncProposal = useCallback(
    async (proposalId: string) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/sync/proposals/${encodeURIComponent(proposalId)}/approve`,
        { method: 'POST', headers, credentials: 'include' }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Approval blocked.');
      }
      const data = await res.json();
      if (data.autoSync) {
        setAutoSyncState(data.autoSync);
        setNetworkVersion(data.autoSync.currentVersionNumber);
      }
      if (data.network?.stations) {
        setStations(data.network.stations);
        setLines(data.network.lines);
        setAlerts(data.network.alerts);
      }
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const rejectSyncProposal = useCallback(
    async (proposalId: string) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/sync/proposals/${encodeURIComponent(proposalId)}/reject`,
        { method: 'POST', headers, credentials: 'include' }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Reject failed.');
      }
      const data = await res.json();
      if (data.autoSync) setAutoSyncState(data.autoSync);
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const rollbackNetworkVersion = useCallback(
    async (versionId: string) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/sync/rollback/${encodeURIComponent(versionId)}`,
        { method: 'POST', headers, credentials: 'include' }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Rollback failed.');
      }
      const data = await res.json();
      if (data.autoSync) {
        setAutoSyncState(data.autoSync);
        setNetworkVersion(data.autoSync.currentVersionNumber);
      }
      if (data.network?.stations) {
        setStations(data.network.stations);
        setLines(data.network.lines);
        setFareConfig(data.network.fareConfig);
        setAlerts(data.network.alerts);
      }
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const toggleSyncSource = useCallback(
    async (sourceId: string, enabled: boolean) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/sync/sources/${encodeURIComponent(sourceId)}`,
        {
          method: 'PUT',
          headers,
          credentials: 'include',
          body: JSON.stringify({ enabled }),
        }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to toggle sync source.');
      }
      const data = await res.json();
      if (data.autoSync) setAutoSyncState(data.autoSync);
      void refreshAdminOverview();
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const updateSyncSchedule = useCallback(
    async (minutes: AllowedSyncIntervalMinutes) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/sync/schedule', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify({ syncIntervalMinutes: minutes }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to update synchronization schedule.');
      }
      const data = await res.json();
      if (data.autoSync) {
        setAutoSyncState(data.autoSync);
        await persistSyncSettingsToFirestore(
          data.autoSync as AutoSyncOverview,
          effectiveAdminProfile?.email ?? ADMIN_EMAIL
        );
      }
      void refreshAdminOverview();
    },
    [isAdmin, effectiveAdminProfile, getAuthHeaders, persistSyncSettingsToFirestore, refreshAdminOverview]
  );

  const stageSyncProposal = useCallback(
    async (payload: {
      title: string;
      summary: string;
      entityType: UpdateEntityType;
      changeType: NetworkUpdateProposal['changeType'];
      sourceId?: string;
      operationalStatusFlag?: string;
      previousValue?: Record<string, unknown> | null;
      newValue: Record<string, unknown>;
    }) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/sync/proposals', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to stage proposal.');
      }
      const data = await res.json();
      if (data.autoSync) setAutoSyncState(data.autoSync);
      void refreshAdminOverview();
      return data.proposal as NetworkUpdateProposal;
    },
    [isAdmin, getAuthHeaders, refreshAdminOverview]
  );

  const activeRoute = useMemo(() => {
    if (!routeResult?.routes?.length) return null;
    return routeResult.routes[selectedRouteIndex] ?? routeResult.routes[0];
  }, [routeResult, selectedRouteIndex]);

  const activeMultimodalRoute = useMemo(() => {
    if (!multimodalResult?.options?.length) return null;
    return multimodalResult.options[selectedMultimodalIndex] ?? multimodalResult.options[0];
  }, [multimodalResult, selectedMultimodalIndex]);

  const translatedCopy = useMemo(() => {
    const base = TRANSLATIONS[language];
    if (language === 'en') {
      return {
        ...base,
        appName: appSettings.appName || base.appName,
        tagline: appSettings.tagline || base.tagline,
      };
    }
    return base;
  }, [language, appSettings]);

  const value: MetroContextValue = {
    activeTab,
    setActiveTab,
    language,
    setLanguage,
    t: translatedCopy,
    theme,
    toggleTheme,
    appSettings,
    networkVersion,
    lines,
    stations,
    fareConfig,
    alerts,
    closures,
    networkLoading,
    getLineById,
    getStationById,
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
    savedHomeLocation,
    saveHomeLocation,
    multimodalResult,
    selectedMultimodalIndex,
    setSelectedMultimodalIndex,
    activeMultimodalRoute,
    calculateDoorToDoorRoute,
    clearMultimodalRoute,
    mapPickTarget,
    setMapPickTarget,
    userGpsLocation,
    setUserGpsLocation,
    liveTrackingEnabled,
    setLiveTrackingEnabled,
    selectedStationId,
    openStationDetails,
    favourites,
    isFavourite,
    toggleFavourite,
    journeyHistory,
    clearJourneyHistory,
    adminUser,
    adminProfile: effectiveAdminProfile,
    adminAuthStatus,
    authReady,
    isAdmin,
    authError,
    hasPermission,
    refreshAdminAuthStatus,
    loginWithPassword,
    bootstrapSuperAdmin,
    requestPasswordReset,
    completePasswordReset,
    signInAsAdminWithGoogle,
    signOutAdmin,
    logoutAllSessions,
    adminAccounts,
    adminRoles,
    allAdminPermissions,
    myAdminSessions,
    adminAuditLogs,
    autoSyncState,
    refreshAdminOverview,
    refreshAuditLogs,
    createAdminUser,
    updateAdminUser,
    deleteAdminUser,
    revokeAdminUserSessions,
    issueUserResetToken,
    saveAppSettings,
    saveBrandingSettings,
    saveMapConfig,
    saveJourneyTimeConfig,
    saveInterchangeStation,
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
  };

  return <MetroContext.Provider value={value}>{children}</MetroContext.Provider>;
};

export function useMetro() {
  const ctx = useContext(MetroContext);
  if (!ctx) {
    throw new Error('useMetro must be used within a MetroProvider');
  }
  return ctx;
}
