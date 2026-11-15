import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import { getInitialNetworkDataset } from '../data/dmrcNetwork.ts';
import { findMetroRoutes, type RouteSearchOutput } from '../shared/routeEngine.ts';
import type {
  FareConfig,
  FareRuleSlab,
  JourneyRecord,
  Language,
  MetroLine,
  MetroStation,
  RouteOption,
  ServiceAlert,
  UserFavourite,
} from '../shared/types.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';

export type ActiveTab = 'home' | 'planner' | 'map' | 'fare' | 'station' | 'admin';

interface MetroContextValue {
  // Navigation & UI state
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['en'];
  theme: 'light' | 'dark';
  toggleTheme: () => void;

  // Network data
  lines: MetroLine[];
  stations: MetroStation[];
  fareConfig: FareConfig;
  alerts: ServiceAlert[];
  networkLoading: boolean;
  getLineById: (id: string) => MetroLine | undefined;
  getStationById: (id: string) => MetroStation | undefined;

  // Route selection & calculation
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

  // Station details selection
  selectedStationId: string;
  openStationDetails: (stationId: string) => void;

  // Favourites & Recent Journeys
  favourites: UserFavourite[];
  isFavourite: (stationId: string) => boolean;
  toggleFavourite: (station: MetroStation) => Promise<void>;
  journeyHistory: JourneyRecord[];
  clearJourneyHistory: () => Promise<void>;

  // Auth & Admin
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;

  // Admin mutation helpers
  saveAdminStation: (station: Partial<MetroStation>) => Promise<void>;
  saveAdminLine: (line: Partial<MetroLine>) => Promise<void>;
  saveAdminFareRules: (fareConfig: FareConfig) => Promise<void>;
  publishServiceAlert: (alert: Omit<ServiceAlert, 'id' | 'updatedAt'>) => Promise<void>;
  removeServiceAlert: (alertId: string) => Promise<void>;
}

const MetroContext = createContext<MetroContextValue | null>(null);

const GUEST_FAVS_KEY = 'dmn_guest_favourites_v1';
const GUEST_HISTORY_KEY = 'dmn_guest_journeys_v1';
const THEME_KEY = 'dmn_theme_v1';
const LANG_KEY = 'dmn_lang_v1';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const MetroProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialData = useMemo(() => getInitialNetworkDataset(), []);

  const [lines, setLines] = useState<MetroLine[]>(initialData.lines);
  const [stations, setStations] = useState<MetroStation[]>(initialData.stations);
  const [fareConfig, setFareConfig] = useState<FareConfig>(initialData.fareConfig);
  const [alerts, setAlerts] = useState<ServiceAlert[]>(initialData.alerts);
  const [networkLoading, setNetworkLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [language, setLanguageState] = useState<Language>(() =>
    readLocalJson<Language>(LANG_KEY, 'en')
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = readLocalJson<'light' | 'dark'>(THEME_KEY, 'light');
    return saved;
  });

  const [fromStationId, setFromStationId] = useState<string>('kashmere-gate');
  const [toStationId, setToStationId] = useState<string>('rajiv-chowk');
  const [isHolidayFare, setIsHolidayFare] = useState<boolean>(false);
  const [routeResult, setRouteResult] = useState<RouteSearchOutput | null>(null);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number>(0);
  const [selectedStationId, setSelectedStationId] = useState<string>('rajiv-chowk');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [favourites, setFavourites] = useState<UserFavourite[]>(() =>
    readLocalJson<UserFavourite[]>(GUEST_FAVS_KEY, [
      { stationId: 'rajiv-chowk', stationName: 'Rajiv Chowk', addedAt: new Date().toISOString() },
      { stationId: 'kashmere-gate', stationName: 'Kashmere Gate', addedAt: new Date().toISOString() },
      { stationId: 'hauz-khas', stationName: 'Hauz Khas', addedAt: new Date().toISOString() },
    ])
  );
  const [journeyHistory, setJourneyHistory] = useState<JourneyRecord[]>(() =>
    readLocalJson<JourneyRecord[]>(GUEST_HISTORY_KEY, [])
  );

  // Sync HTML .dark class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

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

  // Hydrate from Express backend on mount
  useEffect(() => {
    let cancelled = false;
    setNetworkLoading(true);
    fetch('/api/network')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.stations && data?.lines) {
          setLines(data.lines);
          setStations(data.stations);
          if (data.fareConfig) setFareConfig(data.fareConfig);
          if (data.alerts) setAlerts(data.alerts);
        }
      })
      .catch(() => {
        // Offline PWA mode relies on bundled verified network dataset
      })
      .finally(() => {
        if (!cancelled) setNetworkLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Handle shared route URL parameters (?from=...&to=...)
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
      setActiveTab('planner');
    }
  }, [initialData]);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: firebaseUser.uid,
              email: firebaseUser.email ?? 'commuter@delhimetro.local',
              displayName: firebaseUser.displayName ?? 'Metro Commuter',
              preferredLanguage: language,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(userRef, {
              displayName: firebaseUser.displayName ?? 'Metro Commuter',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('User profile sync note:', err);
        }
      }
    });
    return () => unsubscribe();
  }, [language]);

  // Firestore real-time listeners for user favourites & journey history (when authenticated)
  useEffect(() => {
    if (!authReady || !user) return;

    const favPath = `users/${user.uid}/favourites`;
    const favQ = query(
      collection(db, favPath),
      where('userId', '==', user.uid)
    );
    const unsubFavs = onSnapshot(
      favQ,
      (snapshot) => {
        const list: UserFavourite[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            stationId: String(data.stationId),
            stationName: String(data.stationName),
            addedAt: data.addedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
          };
        });
        setFavourites(list);
      },
      (err) => {
        console.warn('Favourites listener fallback:', err);
      }
    );

    const journeyPath = `users/${user.uid}/journeys`;
    const journeyQ = query(
      collection(db, journeyPath),
      where('userId', '==', user.uid),
      orderBy('searchedAt', 'desc')
    );
    const unsubJourneys = onSnapshot(
      journeyQ,
      (snapshot) => {
        const list: JourneyRecord[] = snapshot.docs.slice(0, 15).map((d) => {
          const data = d.data();
          return {
            id: d.id,
            fromStationId: String(data.fromStationId),
            fromStationName: String(data.fromStationName),
            toStationId: String(data.toStationId),
            toStationName: String(data.toStationName),
            durationMinutes: Number(data.durationMinutes ?? 0),
            fareInr: Number(data.fareInr ?? 0),
            interchanges: Number(data.interchanges ?? 0),
            searchedAt: data.searchedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
          };
        });
        setJourneyHistory(list);
      },
      (err) => {
        console.warn('Journeys listener fallback:', err);
      }
    );

    return () => {
      unsubFavs();
      unsubJourneys();
    };
  }, [authReady, user]);

  // Public Firestore listeners for admin-published alerts, fare slabs, stations & lines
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
      () => {
        // Ignore offline listener warnings
      }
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
  const getStationById = useCallback(
    (id: string) => stationMap.get(id),
    [stationMap]
  );

  // Recalculate active route when holiday toggle or fare rules change
  useEffect(() => {
    if (routeResult && fromStationId && toStationId) {
      const updated = findMetroRoutes(
        fromStationId,
        toStationId,
        stations,
        lines,
        fareConfig,
        { isHoliday: isHolidayFare }
      );
      setRouteResult(updated);
    }
  }, [isHolidayFare, fareConfig, stations, lines]);

  const recordJourney = useCallback(
    async (route: RouteOption) => {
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

      if (user) {
        const path = `users/${user.uid}/journeys`;
        try {
          await setDoc(doc(db, path, entry.id), {
            userId: user.uid,
            fromStationId: entry.fromStationId,
            fromStationName: entry.fromStationName,
            toStationId: entry.toStationId,
            toStationName: entry.toStationName,
            durationMinutes: entry.durationMinutes,
            fareInr: entry.fareInr,
            interchanges: entry.interchanges,
            searchedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Could not persist journey to Firestore:', err);
        }
      } else {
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
            localStorage.setItem(GUEST_HISTORY_KEY, JSON.stringify(next));
          } catch {
            // Ignore
          }
          return next;
        });
      }
    },
    [user]
  );

  const calculateAndOpenRoute = useCallback(
    (overrideFrom?: string, overrideTo?: string) => {
      const fId = overrideFrom ?? fromStationId;
      const tId = overrideTo ?? toStationId;
      if (overrideFrom) setFromStationId(overrideFrom);
      if (overrideTo) setToStationId(overrideTo);

      const computed = findMetroRoutes(fId, tId, stations, lines, fareConfig, {
        isHoliday: isHolidayFare,
      });
      setRouteResult(computed);
      setSelectedRouteIndex(0);
      setActiveTab('planner');

      if (!computed.error && computed.routes.length > 0) {
        void recordJourney(computed.routes[0]);
      }
    },
    [
      fromStationId,
      toStationId,
      stations,
      lines,
      fareConfig,
      isHolidayFare,
      recordJourney,
    ]
  );

  const swapStations = useCallback(() => {
    setFromStationId((prevFrom) => {
      const nextFrom = toStationId;
      setToStationId(prevFrom);
      if (routeResult) {
        const computed = findMetroRoutes(
          nextFrom,
          prevFrom,
          stations,
          lines,
          fareConfig,
          { isHoliday: isHolidayFare }
        );
        setRouteResult(computed);
        setSelectedRouteIndex(0);
      }
      return nextFrom;
    });
  }, [toStationId, routeResult, stations, lines, fareConfig, isHolidayFare]);

  const openStationDetails = useCallback((stationId: string) => {
    setSelectedStationId(stationId);
    setActiveTab('station');
  }, []);

  const isFavourite = useCallback(
    (stationId: string) => favourites.some((f) => f.stationId === stationId),
    [favourites]
  );

  const toggleFavourite = useCallback(
    async (station: MetroStation) => {
      const exists = favourites.some((f) => f.stationId === station.id);
      if (user) {
        const path = `users/${user.uid}/favourites`;
        const ref = doc(db, path, station.id);
        try {
          if (exists) {
            await deleteDoc(ref);
          } else {
            await setDoc(ref, {
              userId: user.uid,
              stationId: station.id,
              stationName: station.name,
              addedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(
            err,
            exists ? OperationType.DELETE : OperationType.CREATE,
            `${path}/${station.id}`
          );
        }
      } else {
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
            localStorage.setItem(GUEST_FAVS_KEY, JSON.stringify(next));
          } catch {
            // Ignore
          }
          return next;
        });
      }
    },
    [favourites, user]
  );

  const clearJourneyHistory = useCallback(async () => {
    if (user) {
      const path = `users/${user.uid}/journeys`;
      for (const item of journeyHistory) {
        try {
          await deleteDoc(doc(db, path, item.id));
        } catch {
          // Continue
        }
      }
    } else {
      setJourneyHistory([]);
      try {
        localStorage.removeItem(GUEST_HISTORY_KEY);
      } catch {
        // Ignore
      }
    }
  }, [user, journeyHistory]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setAuthError(msg);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const isAdmin = Boolean(
    user?.emailVerified && user?.email === ADMIN_EMAIL
  );

  const getAuthHeaders = async () => {
    if (!user) throw new Error('Administrator sign-in required.');
    const token = await user.getIdToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  };

  const saveAdminStation = useCallback(
    async (stationData: Partial<MetroStation>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/stations', {
        method: 'POST',
        headers,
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
    },
    [isAdmin, user]
  );

  const saveAdminLine = useCallback(
    async (lineData: Partial<MetroLine>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/lines', {
        method: 'POST',
        headers,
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
      await setDoc(doc(db, 'networkLines', line.id), {
        id: line.id,
        name: line.name,
        hindiName: line.hindiName,
        color: line.color,
        status: line.status,
        updatedAt: serverTimestamp(),
      });
    },
    [isAdmin, user]
  );

  const saveAdminFareRules = useCallback(
    async (updatedConfig: FareConfig) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/fare-rules', {
        method: 'PUT',
        headers,
        body: JSON.stringify(updatedConfig),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to update fare rules.');
      }
      const data = (await res.json()) as { fareConfig: FareConfig };
      setFareConfig(data.fareConfig);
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
    },
    [isAdmin, user]
  );

  const publishServiceAlert = useCallback(
    async (alertInput: Omit<ServiceAlert, 'id' | 'updatedAt'>) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/alerts', {
        method: 'POST',
        headers,
        body: JSON.stringify(alertInput),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to publish alert.');
      }
      const { alert } = (await res.json()) as { alert: ServiceAlert };
      setAlerts((prev) => [alert, ...prev]);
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
    },
    [isAdmin, user]
  );

  const removeServiceAlert = useCallback(
    async (alertId: string) => {
      if (!isAdmin) throw new Error('Authorized administrator sign-in required.');
      const headers = await getAuthHeaders();
      await fetch(`/api/admin/alerts/${encodeURIComponent(alertId)}`, {
        method: 'DELETE',
        headers,
      });
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      try {
        await deleteDoc(doc(db, 'serviceAlerts', alertId));
      } catch {
        // Alert might be static seed alert not yet in Firestore
      }
    },
    [isAdmin, user]
  );

  const activeRoute = useMemo(() => {
    if (!routeResult?.routes?.length) return null;
    return routeResult.routes[selectedRouteIndex] ?? routeResult.routes[0];
  }, [routeResult, selectedRouteIndex]);

  const value: MetroContextValue = {
    activeTab,
    setActiveTab,
    language,
    setLanguage,
    t: TRANSLATIONS[language],
    theme,
    toggleTheme,
    lines,
    stations,
    fareConfig,
    alerts,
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
    selectedStationId,
    openStationDetails,
    favourites,
    isFavourite,
    toggleFavourite,
    journeyHistory,
    clearJourneyHistory,
    user,
    authReady,
    isAdmin,
    authError,
    signInWithGoogle,
    signOutUser,
    saveAdminStation,
    saveAdminLine,
    saveAdminFareRules,
    publishServiceAlert,
    removeServiceAlert,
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
