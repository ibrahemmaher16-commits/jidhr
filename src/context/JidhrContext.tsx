import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  logFirestoreListenerIssue,
  OperationType,
  OWNER_EMAIL,
  resendVerificationEmailSafe,
  resetPasswordSafe,
  signInWithEmailSafe,
  signInWithGoogleSafe,
  signOutUser,
  signUpWithEmailSafe,
  type SignInOutcome,
} from '../firebase';
import { fetchCatalog } from '../lib/api';
import { scheduleSrsReview, todayYmd } from '../lib/arabic';
import type {
  BookSummary,
  CatalogResponse,
  CustomPlan,
  HighlightColor,
  HighlightItem,
  HighlightKind,
  PathItem,
  QuizResult,
  QuizScope,
  ReaderFontId,
  ReaderMode,
  ReadingProgress,
  ReflectionType,
  StationReflection,
  TermCard,
  ThemeId,
  UserProfile,
} from '../types';

export type AppRoute =
  | 'today'
  | 'paths'
  | 'vault'
  | 'review'
  | 'circles'
  | 'plans'
  | 'profile'
  | 'plus'
  | 'reader'
  | 'about'
  | 'privacy'
  | 'auth-action';

export const DEFAULT_READER_PREFS = {
  theme: 'day' as ThemeId,
  readerFont: 'amiri' as ReaderFontId,
  readerSize: 21,
  readerLineHeight: 2.05,
  readerFnScale: 0.84,
  readingWpm: 200,
  readingWpmSamples: 0,
};

const DEFAULT_PREFS = {
  ...DEFAULT_READER_PREFS,
  activePathId: 'P0',
  activeCustomPlanId: '',
  dailyMinutes: 15,
  dailyPages: 6,
  readerMode: 'pages' as ReaderMode,
  lastBookId: '',
};

const GUEST_PREFS_KEY = 'jidhr_guest_prefs_v1';
const GUEST_PROGRESS_KEY = 'jidhr_guest_progress_v1';
const GUEST_PLAN_CHOSEN_KEY = 'jidhr_guest_plan_chosen_v1';
const GUEST_PATH_CHOSEN_KEY = 'jidhr_guest_path_chosen_v1';
const GUEST_QUIZZES_KEY = 'jidhr_guest_quizzes_v1';
const ACTIVITY_DAYS_KEY = 'jidhr_activity_days_v1';
const SCROLL_POS_KEY = 'jidhr_scroll_v1';

interface CachedUserSnapshot {
  profile?: UserProfile | null;
  progressMap?: Record<string, ReadingProgress>;
  highlights?: HighlightItem[];
  terms?: TermCard[];
  stations?: StationReflection[];
  customPlans?: CustomPlan[];
  quizResults?: Record<string, QuizResult>;
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota/privacy errors */
  }
}

function userCacheKey(uid: string): string {
  return `jidhr_user_cache_${uid}_v1`;
}

function activityDaysKey(uid?: string | null): string {
  return `jidhr_activity_days_${uid || 'guest'}_v1`;
}

function userPlanChosenKey(uid: string): string {
  return `jidhr_plan_chosen_${uid}_v1`;
}

function shiftYmd(ymd: string, deltaDays: number): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

function epochToYmd(ms: number): string {
  try {
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  } catch {
    return '';
  }
}

export function quizKey(bookId: string, scope: QuizScope, stationNum = 0): string {
  return `${bookId}_${scope === 'book' ? 'book' : `s${Math.max(1, Math.round(stationNum))}`}`;
}

interface JidhrContextValue {
  user: User | null;
  authReady: boolean;
  isOwner: boolean;
  isOffline: boolean;
  syncLoading: boolean;
  authFallbackUrl: string | null;
  clearAuthFallback: () => void;
  authModalOpen: boolean;
  authModalMode: 'signin' | 'signup';
  openAuthModal: (mode?: 'signin' | 'signup') => void;
  closeAuthModal: () => void;
  loginWithGoogle: () => Promise<User | null>;
  loginWithEmail: (email: string, password: string) => Promise<SignInOutcome>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<SignInOutcome>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  resendVerification: () => Promise<{ ok: boolean; message: string }>;
  logout: () => Promise<void>;

  catalog: CatalogResponse | null;
  catalogLoading: boolean;
  reloadCatalog: () => Promise<void>;
  booksById: Record<string, BookSummary>;
  pathsById: Record<string, PathItem>;

  route: AppRoute;
  activeBookId: string | null;
  readerTargetPage: number | null;
  navigateTo: (route: AppRoute, opts?: { bookId?: string; page?: number }) => void;
  openReader: (bookId: string, page?: number) => void;

  profile: UserProfile | null;
  hasChosenPlan: boolean;
  hasChosenPath: boolean;
  effectiveTheme: ThemeId;
  effectivePrefs: typeof DEFAULT_PREFS;
  latestReadBookId: string;
  setTheme: (theme: ThemeId) => Promise<void>;
  updatePreferences: (patch: Partial<typeof DEFAULT_PREFS>) => Promise<void>;
  resetReaderPreferences: () => Promise<void>;

  progressMap: Record<string, ReadingProgress>;
  highlights: HighlightItem[];
  terms: TermCard[];
  stations: StationReflection[];
  customPlans: CustomPlan[];
  quizResults: Record<string, QuizResult>;
  activityDays: string[];

  saveReadingPosition: (
    bookId: string,
    page: number,
    totalPages: number,
    pagesDelta?: number,
    scrollRatio?: number
  ) => Promise<void>;
  saveScrollPosition: (bookId: string, page: number, ratio: number) => void;
  getScrollPosition: (bookId: string, page: number) => number;
  addHighlight: (input: {
    bookId: string;
    bookTitle: string;
    page: number;
    printedPage: string;
    quote: string;
    note: string;
    kind: HighlightKind;
    color: HighlightColor;
    conceptTag: string;
  }) => Promise<boolean>;
  removeHighlight: (id: string) => Promise<void>;
  addTermCard: (input: {
    term: string;
    root: string;
    definition: string;
    excerpt: string;
    bookId: string;
    bookTitle: string;
    page: number;
  }) => Promise<boolean>;
  reviewTermCard: (card: TermCard, rating: 1 | 2 | 3 | 4) => Promise<void>;
  removeTermCard: (id: string) => Promise<void>;
  saveStationReflection: (input: {
    bookId: string;
    bookTitle: string;
    stationNum: number;
    fromPage: number;
    toPage: number;
    reflectionType: ReflectionType;
    summary: string;
  }) => Promise<boolean>;
  saveQuizResult: (input: {
    bookId: string;
    bookTitle: string;
    scope: QuizScope;
    stationNum: number;
    score: number;
    total: number;
  }) => Promise<QuizResult>;
  createCustomPlan: (input: {
    title: string;
    goal: string;
    bookIds: string[];
    dailyMinutes: number;
    isPublic: boolean;
  }) => Promise<{ ok: boolean; id?: string; error?: string }>;
  activateCustomPlan: (plan: CustomPlan) => Promise<void>;
  deleteCustomPlan: (id: string) => Promise<void>;

  toastMsg: string | null;
  showToast: (msg: string) => void;
}

const JidhrContext = createContext<JidhrContextValue | null>(null);

function parseInitialUrl(): { route: AppRoute; bookId: string | null; page: number | null } {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const pg = Number(params.get('page')) || null;
  if (path.startsWith('/read/')) {
    const id = decodeURIComponent(path.slice(6).split('/')[0] || '');
    if (id) return { route: 'reader', bookId: id, page: pg };
  }
  if (path.startsWith('/auth-action') || (params.get('mode') && params.get('oobCode'))) {
    return { route: 'auth-action', bookId: null, page: null };
  }
  if (path.startsWith('/about')) return { route: 'about', bookId: null, page: null };
  if (path.startsWith('/privacy')) return { route: 'privacy', bookId: null, page: null };
  if (path.startsWith('/profile')) return { route: 'profile', bookId: null, page: null };
  if (path.startsWith('/plus')) return { route: 'plus', bookId: null, page: null };
  if (path.startsWith('/paths')) return { route: 'paths', bookId: null, page: null };
  if (path.startsWith('/vault')) return { route: 'vault', bookId: null, page: null };
  if (path.startsWith('/review')) return { route: 'review', bookId: null, page: null };
  if (path.startsWith('/circles')) return { route: 'circles', bookId: null, page: null };
  if (path.startsWith('/plans')) return { route: 'plans', bookId: null, page: null };
  return { route: 'today', bookId: null, page: null };
}

export function JidhrProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => parseInitialUrl(), []);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [syncLoading, setSyncLoading] = useState<boolean>(false);
  const [authFallbackUrl, setAuthFallbackUrl] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');

  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [activeBookId, setActiveBookId] = useState<string | null>(initial.bookId);
  const [readerTargetPage, setReaderTargetPage] = useState<number | null>(initial.page);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [visitorPrefs, setVisitorPrefs] = useState<typeof DEFAULT_PREFS>(() => ({
    ...DEFAULT_PREFS,
    ...readLocal<Partial<typeof DEFAULT_PREFS>>(GUEST_PREFS_KEY, {}),
  }));
  const [guestPlanChosen, setGuestPlanChosen] = useState<boolean>(() =>
    readLocal<boolean>(GUEST_PLAN_CHOSEN_KEY, false)
  );
  const [guestPathChosen, setGuestPathChosen] = useState<boolean>(() =>
    readLocal<boolean>(GUEST_PATH_CHOSEN_KEY, false)
  );
  const [guestProgressMap, setGuestProgressMap] = useState<Record<string, ReadingProgress>>(() =>
    readLocal<Record<string, ReadingProgress>>(GUEST_PROGRESS_KEY, {})
  );
  const [guestQuizResults, setGuestQuizResults] = useState<Record<string, QuizResult>>(() =>
    readLocal<Record<string, QuizResult>>(GUEST_QUIZZES_KEY, {})
  );
  const [localActivityDays, setLocalActivityDays] = useState<string[]>(() => {
    const guestDays = readLocal<string[]>(activityDaysKey(null), []);
    if (guestDays.length > 0) return guestDays;
    return readLocal<string[]>(ACTIVITY_DAYS_KEY, []);
  });
  const [userPlanChosen, setUserPlanChosen] = useState<boolean>(false);
  const [cloudProgressMap, setCloudProgressMap] = useState<Record<string, ReadingProgress>>({});
  const [cloudQuizResults, setCloudQuizResults] = useState<Record<string, QuizResult>>({});
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [terms, setTerms] = useState<TermCard[]>([]);
  const [stations, setStations] = useState<StationReflection[]>([]);
  const [customPlans, setCustomPlans] = useState<CustomPlan[]>([]);

  const bootstrappedUidsRef = useRef<Set<string>>(new Set());
  const migratedUidsRef = useRef<Set<string>>(new Set());
  const profileExistsRef = useRef<boolean>(false);

  // Refs prevent Firestore listener teardown on theme/font/WPM updates (B10) & avoid stale streak closures (B11)
  const visitorPrefsRef = useRef(visitorPrefs);
  visitorPrefsRef.current = visitorPrefs;
  const guestPathChosenRef = useRef(guestPathChosen);
  guestPathChosenRef.current = guestPathChosen;
  const guestPlanChosenRef = useRef(guestPlanChosen);
  guestPlanChosenRef.current = guestPlanChosen;
  const profileRef = useRef<UserProfile | null>(profile);
  profileRef.current = profile;
  const cloudProgressRef = useRef<Record<string, ReadingProgress>>(cloudProgressMap);
  cloudProgressRef.current = cloudProgressMap;
  const cloudQuizRef = useRef<Record<string, QuizResult>>(cloudQuizResults);
  cloudQuizRef.current = cloudQuizResults;

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 3800);
  }, []);

  // Track online/offline state transparently so reader never panics on network drop
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Show welcome toast when returning from verification or password reset link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('verified') === '1') {
      showToast('تم تأكيد بريدك الإلكتروني بنجاح! مرحبًا بك في «جِذر».');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (params.get('reset') === '1') {
      showToast('تم تحديث كلمة المرور بنجاح — يمكنك تسجيل الدخول الآن.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [showToast]);

  const recordActivityDay = useCallback((day = todayYmd()) => {
    if (!day) return;
    const key = activityDaysKey(auth.currentUser?.uid || null);
    setLocalActivityDays((prev) => {
      if (prev.includes(day)) return prev;
      const next = [...prev, day].sort().slice(-90);
      writeLocal(key, next);
      return next;
    });
  }, []);

  const persistUserCache = useCallback((uid: string, patch: Partial<CachedUserSnapshot>) => {
    const cur = readLocal<CachedUserSnapshot>(userCacheKey(uid), {});
    writeLocal(userCacheKey(uid), { ...cur, ...patch });
  }, []);

  const reloadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const data = await fetchCatalog();
      setCatalog(data);
    } catch {
      showToast('تعذّر تحميل المسارات والكتب، أعد المحاولة.');
    } finally {
      setCatalogLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void reloadCatalog();
  }, [reloadCatalog]);

  // Browser back/forward support for clean web URLs
  useEffect(() => {
    const onPop = () => {
      const parsed = parseInitialUrl();
      setRoute(parsed.route);
      setActiveBookId(parsed.bookId);
      setReaderTargetPage(parsed.page);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigateTo = useCallback((next: AppRoute, opts?: { bookId?: string; page?: number }) => {
    setRoute(next);
    if (opts?.bookId !== undefined) setActiveBookId(opts.bookId);
    if (opts?.page !== undefined) setReaderTargetPage(opts.page);
    else if (next !== 'reader') setReaderTargetPage(null);

    let url = '/';
    if (next === 'reader' && opts?.bookId) {
      url = `/read/${encodeURIComponent(opts.bookId)}${opts.page ? `?page=${opts.page}` : ''}`;
    } else if (next !== 'today') {
      url = `/${next}`;
    }
    if (window.location.pathname + window.location.search !== url) {
      window.history.pushState({}, '', url);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const openReader = useCallback((bookId: string, page?: number) => {
    navigateTo('reader', { bookId, page });
  }, [navigateTo]);

  // Ensure profile exists on server without racing, tearing down listeners, or falsely marking a path chosen (B10, B12)
  const ensureUserProfileDoc = useCallback(async (u: User): Promise<UserProfile | null> => {
    if (profileExistsRef.current && profileRef.current && profileRef.current.ownerId === u.uid) {
      return profileRef.current;
    }
    if (bootstrappedUidsRef.current.has(u.uid) || !navigator.onLine) {
      return profileRef.current?.ownerId === u.uid ? profileRef.current : null;
    }
    bootstrappedUidsRef.current.add(u.uid);
    const profRef = doc(db, 'userProfiles', u.uid);
    try {
      const serverSnap = await getDocFromServer(profRef);
      if (serverSnap.exists()) {
        profileExistsRef.current = true;
        const data = serverSnap.data() as UserProfile;
        profileRef.current = data;
        setProfile(data);
        persistUserCache(u.uid, { profile: data });
        return data;
      }
      const vp = visitorPrefsRef.current;
      const now = Date.now();
      const fresh: UserProfile = {
        ownerId: u.uid,
        displayName: (u.displayName || 'قارئ جِذر').slice(0, 120),
        email: u.emailVerified ? (u.email || '').slice(0, 200) : '',
        planTier: 'free',
        theme: vp.theme || DEFAULT_PREFS.theme,
        activePathId: guestPathChosenRef.current ? vp.activePathId : '',
        activeCustomPlanId: vp.activeCustomPlanId || '',
        dailyMinutes: vp.dailyMinutes || DEFAULT_PREFS.dailyMinutes,
        dailyPages: vp.dailyPages || DEFAULT_PREFS.dailyPages,
        readingWpm: vp.readingWpm || DEFAULT_PREFS.readingWpm,
        readingWpmSamples: vp.readingWpmSamples || 0,
        readerFont: vp.readerFont || DEFAULT_PREFS.readerFont,
        readerSize: vp.readerSize || DEFAULT_PREFS.readerSize,
        readerLineHeight: vp.readerLineHeight || DEFAULT_PREFS.readerLineHeight,
        readerFnScale: vp.readerFnScale || DEFAULT_PREFS.readerFnScale,
        readerMode: vp.readerMode || DEFAULT_PREFS.readerMode,
        streakDays: 0,
        lastReadDate: '',
        lastBookId: vp.lastBookId || '',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(profRef, fresh);
      profileExistsRef.current = true;
      profileRef.current = fresh;
      setProfile(fresh);
      persistUserCache(u.uid, { profile: fresh });
      if (guestPlanChosenRef.current) {
        writeLocal(userPlanChosenKey(u.uid), true);
        setUserPlanChosen(true);
      }
      return fresh;
    } catch (err) {
      bootstrappedUidsRef.current.delete(u.uid);
      logFirestoreListenerIssue(err, OperationType.CREATE, `userProfiles/${u.uid}`);
      return profileRef.current?.ownerId === u.uid ? profileRef.current : null;
    }
  }, [persistUserCache]);

  // One-time migration of guest progress & quiz results when signing in or creating an account (B13)
  const migrateGuestDataToCloud = useCallback(async (u: User): Promise<void> => {
    if (!navigator.onLine || migratedUidsRef.current.has(u.uid)) return;
    migratedUidsRef.current.add(u.uid);

    const guestProg = readLocal<Record<string, ReadingProgress>>(GUEST_PROGRESS_KEY, {});
    const progEntries = Object.entries(guestProg).filter(([, p]) => p && typeof p.bookId === 'string' && p.totalPages >= 1);
    if (progEntries.length > 0) {
      try {
        for (const [bId, gp] of progEntries) {
          const docId = `${u.uid}_${bId}`;
          const pRef = doc(db, 'readingProgress', docId);
          const snap = await getDocFromServer(pRef);
          const serverUpdated = snap.exists() ? Number((snap.data() as ReadingProgress).updatedAt || 0) : 0;
          if (!snap.exists() || serverUpdated < (gp.updatedAt || 0)) {
            const safeTotal = Math.max(1, Math.min(50000, Math.round(gp.totalPages)));
            const safePage = Math.max(1, Math.min(safeTotal, Math.round(gp.currentPage || 1)));
            const payload: Omit<ReadingProgress, 'id'> = {
              ownerId: u.uid,
              bookId: bId.slice(0, 64),
              currentPage: safePage,
              totalPages: safeTotal,
              ...(typeof gp.scrollRatio === 'number' && Number.isFinite(gp.scrollRatio)
                ? { scrollRatio: Math.max(0, Math.min(1, Number(gp.scrollRatio.toFixed(4)))) }
                : {}),
              status: safePage >= safeTotal ? 'completed' : 'reading',
              minutesSpent: Math.max(0, Math.min(1000000, Math.round(gp.minutesSpent || 0))),
              pagesReadToday: Math.max(0, Math.min(50000, Math.round(gp.pagesReadToday || 0))),
              lastReadDay: /^\d{4}-\d{2}-\d{2}$/.test(gp.lastReadDay || '') ? gp.lastReadDay : '',
              updatedAt: Math.max(Date.now(), gp.updatedAt || 0),
            };
            await setDoc(pRef, payload);
          }
        }
        writeLocal(GUEST_PROGRESS_KEY, {});
        setGuestProgressMap({});
      } catch (err) {
        logFirestoreListenerIssue(err, OperationType.WRITE, 'readingProgress:migrate');
      }
    }

    const guestQuizzes = readLocal<Record<string, QuizResult>>(GUEST_QUIZZES_KEY, {});
    const quizEntries = Object.entries(guestQuizzes).filter(([, q]) => q && typeof q.bookId === 'string' && q.total >= 1);
    if (quizEntries.length > 0) {
      try {
        for (const [k, gq] of quizEntries) {
          const safeBookId = gq.bookId.slice(0, 64);
          const safeScope: QuizScope = gq.scope === 'book' ? 'book' : 'station';
          const safeStation = safeScope === 'book' ? 0 : Math.max(1, Math.min(500, Math.round(gq.stationNum || 1)));
          const safeTotal = Math.max(1, Math.min(20, Math.round(gq.total)));
          const safeScore = Math.max(0, Math.min(safeTotal, Math.round(gq.score || 0)));
          const docId = `${u.uid}_${k}`;
          const qRef = doc(db, 'quizResults', docId);
          const snap = await getDocFromServer(qRef);
          if (!snap.exists()) {
            const createdAt = Math.max(0, Number(gq.createdAt || Date.now()));
            const payload: Omit<QuizResult, 'id'> = {
              ownerId: u.uid,
              bookId: safeBookId,
              bookTitle: String(gq.bookTitle || safeBookId).slice(0, 200),
              scope: safeScope,
              stationNum: safeStation,
              score: safeScore,
              total: safeTotal,
              passed: safeScore * 5 >= safeTotal * 3,
              attempts: 1, // firestore.rules requires attempts == 1 on create
              createdAt,
              updatedAt: Math.max(createdAt, Date.now()),
            };
            await setDoc(qRef, payload);
          }
        }
        writeLocal(GUEST_QUIZZES_KEY, {});
        setGuestQuizResults({});
      } catch (err) {
        logFirestoreListenerIssue(err, OperationType.WRITE, 'quizResults:migrate');
      }
    }
  }, []);

  // Auth + scoped Firestore real-time listeners (mounted once — never torn down by pref tweaks!)
  useEffect(() => {
    let unsubs: Unsubscribe[] = [];
    const clearSubs = () => {
      unsubs.forEach((u) => { try { u(); } catch { /* ignore */ } });
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      clearSubs();
      setUser(u);
      setAuthReady(true);
      profileExistsRef.current = false;

      if (!u) {
        setSyncLoading(false);
        profileRef.current = null;
        setProfile(null);
        setUserPlanChosen(false);
        cloudProgressRef.current = {};
        setCloudProgressMap({});
        cloudQuizRef.current = {};
        setCloudQuizResults({});
        setHighlights([]);
        setTerms([]);
        setStations([]);
        setCustomPlans([]);
        const gDays = readLocal<string[]>(activityDaysKey(null), []);
        setLocalActivityDays(gDays.length > 0 ? gDays : readLocal<string[]>(ACTIVITY_DAYS_KEY, []));
        return;
      }

      const uid = u.uid;
      setLocalActivityDays(readLocal<string[]>(activityDaysKey(uid), []));
      setUserPlanChosen(readLocal<boolean>(userPlanChosenKey(uid), false));

      // Immediately hydrate last-known snapshot for this UID so UI never flashes 0 during load/offline
      const cached = readLocal<CachedUserSnapshot>(userCacheKey(uid), {});
      if (cached.profile) {
        profileRef.current = cached.profile;
        setProfile(cached.profile);
      }
      if (cached.progressMap) {
        cloudProgressRef.current = cached.progressMap;
        setCloudProgressMap(cached.progressMap);
      }
      if (cached.highlights) setHighlights(cached.highlights);
      if (cached.terms) setTerms(cached.terms);
      if (cached.stations) setStations(cached.stations);
      if (cached.customPlans) setCustomPlans(cached.customPlans);
      if (cached.quizResults) {
        cloudQuizRef.current = cached.quizResults;
        setCloudQuizResults(cached.quizResults);
      }
      setSyncLoading(true);

      // Migrate any guest reading progress / quiz completions once authenticated
      void migrateGuestDataToCloud(u);

      // 1. User Profile listener + guarded server bootstrap
      const profRef = doc(db, 'userProfiles', uid);
      unsubs.push(
        onSnapshot(
          profRef,
          (snap) => {
            setSyncLoading(false);
            if (snap.exists()) {
              profileExistsRef.current = true;
              const data = snap.data() as UserProfile;
              profileRef.current = data;
              setProfile(data);
              persistUserCache(uid, { profile: data });
            } else if (!snap.metadata.fromCache) {
              void ensureUserProfileDoc(u);
            }
          },
          (err) => {
            setSyncLoading(false);
            logFirestoreListenerIssue(err, OperationType.GET, `userProfiles/${uid}`);
          }
        )
      );

      // 2. Reading Progress
      unsubs.push(
        onSnapshot(
          query(collection(db, 'readingProgress'), where('ownerId', '==', uid)),
          (snap) => {
            if (snap.metadata.fromCache && snap.empty && !navigator.onLine) return;
            const next: Record<string, ReadingProgress> = {};
            snap.docs.forEach((d) => {
              const item = { id: d.id, ...(d.data() as ReadingProgress) };
              next[item.bookId] = item;
            });
            cloudProgressRef.current = next;
            setCloudProgressMap(next);
            persistUserCache(uid, { progressMap: next });
          },
          (err) => logFirestoreListenerIssue(err, OperationType.LIST, 'readingProgress')
        )
      );

      // 3. Highlights (NEVER wiped by empty offline cache!)
      unsubs.push(
        onSnapshot(
          query(collection(db, 'highlights'), where('ownerId', '==', uid)),
          (snap) => {
            if (snap.metadata.fromCache && snap.empty && !navigator.onLine) return;
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<HighlightItem, 'id'>) }))
              .sort((a, b) => b.createdAt - a.createdAt);
            setHighlights(list);
            persistUserCache(uid, { highlights: list });
          },
          (err) => logFirestoreListenerIssue(err, OperationType.LIST, 'highlights')
        )
      );

      // 4. Terms & Spaced Repetition Cards
      unsubs.push(
        onSnapshot(
          query(collection(db, 'terms'), where('ownerId', '==', uid)),
          (snap) => {
            if (snap.metadata.fromCache && snap.empty && !navigator.onLine) return;
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<TermCard, 'id'>) }))
              .sort((a, b) => a.srsDueAt - b.srsDueAt);
            setTerms(list);
            persistUserCache(uid, { terms: list });
          },
          (err) => logFirestoreListenerIssue(err, OperationType.LIST, 'terms')
        )
      );

      // 5. Station Reflections
      unsubs.push(
        onSnapshot(
          query(collection(db, 'stations'), where('ownerId', '==', uid)),
          (snap) => {
            if (snap.metadata.fromCache && snap.empty && !navigator.onLine) return;
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<StationReflection, 'id'>) }))
              .sort((a, b) => b.createdAt - a.createdAt);
            setStations(list);
            persistUserCache(uid, { stations: list });
          },
          (err) => logFirestoreListenerIssue(err, OperationType.LIST, 'stations')
        )
      );

      // 6. Custom Plans
      unsubs.push(
        onSnapshot(
          query(collection(db, 'customPlans'), where('ownerId', '==', uid)),
          (snap) => {
            if (snap.metadata.fromCache && snap.empty && !navigator.onLine) return;
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<CustomPlan, 'id'>) }))
              .sort((a, b) => b.createdAt - a.createdAt);
            setCustomPlans(list);
            persistUserCache(uid, { customPlans: list });
          },
          (err) => logFirestoreListenerIssue(err, OperationType.LIST, 'customPlans')
        )
      );

      // 7. Quiz & Mastery Exam Results
      unsubs.push(
        onSnapshot(
          query(collection(db, 'quizResults'), where('ownerId', '==', uid)),
          (snap) => {
            if (snap.metadata.fromCache && snap.empty && !navigator.onLine) return;
            const next: Record<string, QuizResult> = {};
            snap.docs.forEach((d) => {
              const item = { id: d.id, ...(d.data() as Omit<QuizResult, 'id'>) };
              next[quizKey(item.bookId, item.scope, item.stationNum)] = item;
            });
            cloudQuizRef.current = next;
            setCloudQuizResults(next);
            persistUserCache(uid, { quizResults: next });
          },
          (err) => logFirestoreListenerIssue(err, OperationType.LIST, 'quizResults')
        )
      );
    });

    return () => {
      clearSubs();
      unsubAuth();
    };
  }, [ensureUserProfileDoc, migrateGuestDataToCloud, persistUserCache]);

  const progressMap = useMemo(
    () => (user ? cloudProgressMap : guestProgressMap),
    [user, cloudProgressMap, guestProgressMap]
  );

  const quizResults = useMemo(
    () => (user ? cloudQuizResults : guestQuizResults),
    [user, cloudQuizResults, guestQuizResults]
  );

  const activityDays = useMemo(() => {
    const set = new Set<string>(localActivityDays);
    if (profile?.lastReadDate) set.add(profile.lastReadDate);
    Object.values(progressMap).forEach((p) => { if (p.lastReadDay) set.add(p.lastReadDay); });
    highlights.forEach((h) => { const d = epochToYmd(h.createdAt); if (d) set.add(d); });
    terms.forEach((t) => { const d = epochToYmd(t.createdAt); if (d) set.add(d); });
    stations.forEach((s) => { const d = epochToYmd(s.createdAt); if (d) set.add(d); });
    Object.values(quizResults).forEach((q) => { const d = epochToYmd(q.updatedAt); if (d) set.add(d); });
    return Array.from(set).filter(Boolean).sort();
  }, [localActivityDays, profile, progressMap, highlights, terms, stations, quizResults]);

  const hasChosenPlan = Boolean(
    user
      ? userPlanChosen || profile?.activeCustomPlanId || (profile?.dailyMinutes && profile.dailyMinutes !== DEFAULT_PREFS.dailyMinutes)
      : guestPlanChosen
  );
  const hasChosenPath = Boolean(user ? profile?.activePathId : guestPathChosen);

  const effectivePrefs = useMemo(() => {
    if (!profile) return visitorPrefs;
    return {
      theme: profile.theme || DEFAULT_PREFS.theme,
      activePathId: profile.activePathId || DEFAULT_PREFS.activePathId,
      activeCustomPlanId: profile.activeCustomPlanId || visitorPrefs.activeCustomPlanId || '',
      dailyMinutes: profile.dailyMinutes || DEFAULT_PREFS.dailyMinutes,
      dailyPages: profile.dailyPages || DEFAULT_PREFS.dailyPages,
      readingWpm: profile.readingWpm || DEFAULT_PREFS.readingWpm,
      readingWpmSamples: profile.readingWpmSamples || 0,
      readerFont: profile.readerFont || DEFAULT_PREFS.readerFont,
      readerSize: profile.readerSize || DEFAULT_PREFS.readerSize,
      readerLineHeight: profile.readerLineHeight || DEFAULT_PREFS.readerLineHeight,
      readerFnScale: profile.readerFnScale || DEFAULT_PREFS.readerFnScale,
      readerMode: profile.readerMode || DEFAULT_PREFS.readerMode,
      lastBookId: profile.lastBookId || '',
    };
  }, [profile, visitorPrefs]);

  // True latest read book across devices: compares freshest progressMap.updatedAt vs profile.lastBookId
  const latestReadBookId = useMemo(() => {
    const entries = Object.values(progressMap).filter((p) => Boolean(p.bookId));
    if (entries.length > 0) {
      const freshest = entries.reduce((best, cur) => ((cur.updatedAt || 0) > (best.updatedAt || 0) ? cur : best));
      const profBookId = profile?.lastBookId || effectivePrefs.lastBookId;
      if (profBookId && progressMap[profBookId]) {
        const profProg = progressMap[profBookId];
        if ((profProg.updatedAt || 0) >= (freshest.updatedAt || 0)) {
          return profBookId;
        }
      }
      return freshest.bookId;
    }
    return profile?.lastBookId || effectivePrefs.lastBookId || '';
  }, [progressMap, profile?.lastBookId, effectivePrefs.lastBookId]);

  // Apply active theme + typography variables to <html>
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('data-theme', effectivePrefs.theme);
    const fontCss =
      effectivePrefs.readerFont === 'naskh'
        ? 'var(--font-naskh)'
        : effectivePrefs.readerFont === 'cairo'
          ? 'var(--font-ui)'
          : 'var(--font-book)';
    html.style.setProperty('--reading-font', fontCss);
    html.style.setProperty('--reading-size', `${effectivePrefs.readerSize}px`);
    html.style.setProperty('--reading-lh', String(effectivePrefs.readerLineHeight));
    html.style.setProperty('--reading-fn-scale', String(effectivePrefs.readerFnScale));
  }, [effectivePrefs]);

  const openAuthModal = useCallback((mode: 'signin' | 'signup' = 'signin') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthFallbackUrl(null);
    const outcome = await signInWithGoogleSafe();
    if (outcome.user) {
      setAuthFallbackUrl(null);
      setAuthModalOpen(false);
      showToast(`أهلًا بك يا ${outcome.user.displayName || 'قارئ جِذر'} — تم تفعيل المزامنة السحابية`);
      return outcome.user;
    }
    if (outcome.needsExternalBrowser && outcome.standaloneUrl) {
      setAuthFallbackUrl(outcome.standaloneUrl);
    }
    if (outcome.message) showToast(outcome.message);
    return null;
  }, [showToast]);

  const loginWithEmail = useCallback(async (email: string, password: string): Promise<SignInOutcome> => {
    const outcome = await signInWithEmailSafe(email, password);
    if (outcome.user) {
      setAuthModalOpen(false);
      showToast(`أهلًا بعودتك يا ${outcome.user.displayName || 'قارئ جِذر'}`);
    }
    return outcome;
  }, [showToast]);

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string): Promise<SignInOutcome> => {
      const outcome = await signUpWithEmailSafe(displayName, email, password);
      if (outcome.user) {
        setAuthModalOpen(false);
        showToast(
          outcome.verificationSent
            ? `مرحبًا بك يا ${displayName.trim() || 'قارئ جِذر'} — أرسلنا رسالة تأكيد إلى بريدك الإلكتروني.`
            : `مرحبًا بك يا ${displayName.trim() || 'قارئ جِذر'} — تم إنشاء حسابك بنجاح.`
        );
      }
      return outcome;
    },
    [showToast]
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    return resetPasswordSafe(email);
  }, []);

  const resendVerification = useCallback(async () => {
    const res = await resendVerificationEmailSafe();
    showToast(res.message);
    return res;
  }, [showToast]);

  const ensureSignedIn = useCallback(async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    openAuthModal('signin');
    showToast('سجّل دخولك أو أنشئ حسابًا أولًا لحفظ بياناتك في خزانتك السحابية');
    return null;
  }, [openAuthModal, showToast]);

  const logout = useCallback(async () => {
    await signOutUser();
    showToast('تم تسجيل الخروج بنجاح');
  }, [showToast]);

  const updatePreferences = useCallback(async (patch: Partial<typeof DEFAULT_PREFS>) => {
    setVisitorPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeLocal(GUEST_PREFS_KEY, next);
      return next;
    });
    const isPlanPatch =
      patch.dailyMinutes !== undefined ||
      patch.dailyPages !== undefined ||
      patch.activeCustomPlanId !== undefined;
    if (isPlanPatch) {
      setGuestPlanChosen(true);
      writeLocal(GUEST_PLAN_CHOSEN_KEY, true);
    }
    if (patch.activePathId !== undefined) {
      setGuestPathChosen(true);
      writeLocal(GUEST_PATH_CHOSEN_KEY, true);
    }
    const u = auth.currentUser;
    if (!u) return;
    if (isPlanPatch) {
      setUserPlanChosen(true);
      writeLocal(userPlanChosenKey(u.uid), true);
    }

    // Optimistic local profile update so UI reflects immediately even on slow/offline networks
    setProfile((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...patch, updatedAt: Date.now() };
      profileRef.current = updated;
      persistUserCache(u.uid, { profile: updated });
      return updated;
    });

    if (!navigator.onLine) return;
    try {
      const prof = await ensureUserProfileDoc(u);
      const ref = doc(db, 'userProfiles', u.uid);
      await updateDoc(ref, {
        ...patch,
        updatedAt: Math.max(prof?.createdAt || profileRef.current?.createdAt || 0, Date.now()),
      });
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.UPDATE, `userProfiles/${u.uid}`);
    }
  }, [ensureUserProfileDoc, persistUserCache]);

  const setTheme = useCallback(async (theme: ThemeId) => {
    await updatePreferences({ theme });
  }, [updatePreferences]);

  const resetReaderPreferences = useCallback(async () => {
    await updatePreferences({ ...DEFAULT_READER_PREFS });
  }, [updatePreferences]);

  // Exact scroll ratio persistence per (bookId, page)
  const saveScrollPosition = useCallback((bookId: string, page: number, ratio: number) => {
    const clamped = Math.max(0, Math.min(1, Number(ratio.toFixed(4))));
    const all = readLocal<Record<string, number>>(SCROLL_POS_KEY, {});
    all[`${bookId}:${page}`] = clamped;
    // Keep map compact (last 120 pages)
    const keys = Object.keys(all);
    if (keys.length > 120) {
      for (const k of keys.slice(0, keys.length - 120)) delete all[k];
    }
    writeLocal(SCROLL_POS_KEY, all);
  }, []);

  const getScrollPosition = useCallback((bookId: string, page: number): number => {
    const all = readLocal<Record<string, number>>(SCROLL_POS_KEY, {});
    const localRatio = all[`${bookId}:${page}`];
    if (typeof localRatio === 'number' && localRatio > 0) return localRatio;
    const prog = progressMap[bookId];
    if (prog && prog.currentPage === page && typeof prog.scrollRatio === 'number') {
      return prog.scrollRatio;
    }
    return 0;
  }, [progressMap]);

  const saveReadingPosition = useCallback(async (
    bookId: string,
    page: number,
    totalPages: number,
    pagesDelta = 0,
    scrollRatio?: number
  ) => {
    const today = todayYmd();
    recordActivityDay(today);
    const clampedPage = Math.max(1, Math.min(totalPages, Math.round(page)));
    const safeTotal = Math.max(1, Math.round(totalPages));
    const safeRatio =
      typeof scrollRatio === 'number' && Number.isFinite(scrollRatio)
        ? Math.max(0, Math.min(1, Number(scrollRatio.toFixed(4))))
        : undefined;

    const u = auth.currentUser;
    if (!u) {
      setGuestProgressMap((prev) => {
        const existing = prev[bookId];
        const prevToday = existing && existing.lastReadDay === today ? (existing.pagesReadToday || 0) : 0;
        const nextEntry: ReadingProgress = {
          id: `guest_${bookId}`,
          ownerId: 'guest',
          bookId,
          currentPage: clampedPage,
          totalPages: safeTotal,
          ...(safeRatio !== undefined ? { scrollRatio: safeRatio } : {}),
          status: clampedPage >= safeTotal ? 'completed' : 'reading',
          minutesSpent: (existing?.minutesSpent || 0) + (pagesDelta > 0 ? 1 : 0),
          pagesReadToday: prevToday + Math.max(0, pagesDelta),
          lastReadDay: today,
          updatedAt: Date.now(),
        };
        const merged = { ...prev, [bookId]: nextEntry };
        writeLocal(GUEST_PROGRESS_KEY, merged);
        return merged;
      });
      setVisitorPrefs((prev) => {
        const next = { ...prev, lastBookId: bookId };
        writeLocal(GUEST_PREFS_KEY, next);
        return next;
      });
      return;
    }

    const docId = `${u.uid}_${bookId}`;
    const existing = cloudProgressRef.current[bookId];
    const prevToday = existing && existing.lastReadDay === today ? (existing.pagesReadToday || 0) : 0;
    const pagesReadToday = prevToday + Math.max(0, pagesDelta);
    const status = clampedPage >= safeTotal ? 'completed' : 'reading';
    const now = Date.now();
    const payload: Omit<ReadingProgress, 'id'> = {
      ownerId: u.uid,
      bookId,
      currentPage: clampedPage,
      totalPages: safeTotal,
      ...(safeRatio !== undefined ? { scrollRatio: safeRatio } : {}),
      status,
      minutesSpent: (existing?.minutesSpent || 0) + (pagesDelta > 0 ? 1 : 0),
      pagesReadToday,
      lastReadDay: today,
      updatedAt: now,
    };

    // Optimistic update so Home "Continue" card and daily goal reflect immediately
    setCloudProgressMap((prev) => {
      const merged = { ...prev, [bookId]: { id: docId, ...payload } };
      cloudProgressRef.current = merged;
      persistUserCache(u.uid, { progressMap: merged });
      return merged;
    });

    if (!navigator.onLine) return;
    try {
      await setDoc(doc(db, 'readingProgress', docId), payload);
      const prof = profileRef.current || (await ensureUserProfileDoc(u));
      if (prof) {
        const yesterday = shiftYmd(today, -1);
        const twoDaysAgo = shiftYmd(today, -2);
        let nextStreak = 1;
        if (prof.lastReadDate === today) {
          nextStreak = Math.max(1, prof.streakDays || 1);
        } else if (prof.lastReadDate === yesterday || prof.lastReadDate === twoDaysAgo) {
          // 1-day Grace Shield (درع الرفق) preserves streak across a single missed day
          nextStreak = (prof.streakDays || 0) + 1;
        }
        const safeUpdated = Math.max(prof.createdAt || 0, now);
        const nextProf: UserProfile = {
          ...prof,
          lastBookId: bookId,
          lastReadDate: today,
          streakDays: nextStreak,
          updatedAt: safeUpdated,
        };
        profileRef.current = nextProf;
        setProfile(nextProf);
        persistUserCache(u.uid, { profile: nextProf });
        await updateDoc(doc(db, 'userProfiles', u.uid), {
          lastBookId: bookId,
          lastReadDate: today,
          streakDays: nextStreak,
          updatedAt: safeUpdated,
        });
      }
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.WRITE, `readingProgress/${docId}`);
    }
  }, [ensureUserProfileDoc, persistUserCache, recordActivityDay]);

  const addHighlight = useCallback(async (input: {
    bookId: string;
    bookTitle: string;
    page: number;
    printedPage: string;
    quote: string;
    note: string;
    kind: HighlightKind;
    color: HighlightColor;
    conceptTag: string;
  }): Promise<boolean> => {
    const u = await ensureSignedIn();
    if (!u) return false;
    const now = Date.now();
    try {
      await addDoc(collection(db, 'highlights'), {
        ownerId: u.uid,
        bookId: input.bookId.slice(0, 64),
        bookTitle: input.bookTitle.slice(0, 200),
        page: Math.max(1, Math.round(input.page)),
        printedPage: String(input.printedPage || input.page).slice(0, 32),
        quote: input.quote.trim().slice(0, 2500),
        note: input.note.trim().slice(0, 3000),
        kind: input.kind,
        color: input.color,
        conceptTag: input.conceptTag.trim().slice(0, 64),
        createdAt: now,
        updatedAt: now,
      });
      recordActivityDay();
      showToast('حُفظت الفائدة في خزانتك المعرفية');
      return true;
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.CREATE, 'highlights');
      showToast('تعذّر حفظ الفائدة الآن — تحقق من اتصالك وحاول مجددًا.');
      return false;
    }
  }, [ensureSignedIn, recordActivityDay, showToast]);

  const removeHighlight = useCallback(async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'highlights', id));
      showToast('تم حذف الفائدة');
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.DELETE, `highlights/${id}`);
      showToast('تعذّر حذف الفائدة الآن — تحقق من اتصالك وحاول مجددًا.');
    }
  }, [showToast]);

  const addTermCard = useCallback(async (input: {
    term: string;
    root: string;
    definition: string;
    excerpt: string;
    bookId: string;
    bookTitle: string;
    page: number;
  }): Promise<boolean> => {
    const u = await ensureSignedIn();
    if (!u) return false;
    const now = Date.now();
    try {
      await addDoc(collection(db, 'terms'), {
        ownerId: u.uid,
        term: input.term.trim().slice(0, 120),
        root: input.root.trim().slice(0, 48),
        definition: input.definition.trim().slice(0, 2000),
        excerpt: input.excerpt.trim().slice(0, 1200),
        bookId: input.bookId.slice(0, 64),
        bookTitle: input.bookTitle.slice(0, 200),
        page: Math.max(1, Math.round(input.page)),
        srsState: 'new',
        srsDueAt: now,
        srsIntervalDays: 0,
        srsEase: 2.5,
        srsReps: 0,
        createdAt: now,
        updatedAt: now,
      });
      recordActivityDay();
      showToast('أُضيف المصطلح إلى بطاقات التثبيت المتباعد');
      return true;
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.CREATE, 'terms');
      showToast('تعذّر حفظ المصطلح الآن — تحقق من اتصالك وحاول مجددًا.');
      return false;
    }
  }, [ensureSignedIn, recordActivityDay, showToast]);

  const reviewTermCard = useCallback(async (card: TermCard, rating: 1 | 2 | 3 | 4) => {
    if (!auth.currentUser) return;
    const next = scheduleSrsReview(card, rating);
    try {
      await updateDoc(doc(db, 'terms', card.id), {
        ...next,
        updatedAt: Date.now(),
      });
      recordActivityDay();
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.UPDATE, `terms/${card.id}`);
      showToast('تعذّر تسجيل المراجعة الآن — تحقق من اتصالك وحاول مجددًا.');
    }
  }, [recordActivityDay, showToast]);

  const removeTermCard = useCallback(async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'terms', id));
      showToast('تم حذف المصطلح');
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.DELETE, `terms/${id}`);
      showToast('تعذّر حذف المصطلح الآن — تحقق من اتصالك وحاول مجددًا.');
    }
  }, [showToast]);

  const saveStationReflection = useCallback(async (input: {
    bookId: string;
    bookTitle: string;
    stationNum: number;
    fromPage: number;
    toPage: number;
    reflectionType: ReflectionType;
    summary: string;
  }): Promise<boolean> => {
    const u = await ensureSignedIn();
    if (!u) return false;
    const now = Date.now();
    try {
      await addDoc(collection(db, 'stations'), {
        ownerId: u.uid,
        bookId: input.bookId.slice(0, 64),
        bookTitle: input.bookTitle.slice(0, 200),
        stationNum: Math.max(1, Math.round(input.stationNum)),
        fromPage: Math.max(1, Math.round(input.fromPage)),
        toPage: Math.max(1, Math.round(input.toPage)),
        reflectionType: input.reflectionType,
        summary: input.summary.trim().slice(0, 3500),
        createdAt: now,
        updatedAt: now,
      });
      recordActivityDay();
      showToast('تم توثيق خلاصة المحطة بنجاح');
      return true;
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.CREATE, 'stations');
      showToast('تعذّر حفظ خلاصة المحطة الآن — تحقق من اتصالك وحاول مجددًا.');
      return false;
    }
  }, [ensureSignedIn, recordActivityDay, showToast]);

  const saveQuizResult = useCallback(async (input: {
    bookId: string;
    bookTitle: string;
    scope: QuizScope;
    stationNum: number;
    score: number;
    total: number;
  }): Promise<QuizResult> => {
    const safeBookId = input.bookId.slice(0, 64);
    const safeTitle = input.bookTitle.slice(0, 200);
    const safeStation = input.scope === 'book' ? 0 : Math.max(1, Math.min(500, Math.round(input.stationNum)));
    const safeTotal = Math.max(1, Math.min(20, Math.round(input.total)));
    const safeScore = Math.max(0, Math.min(safeTotal, Math.round(input.score)));
    const key = quizKey(safeBookId, input.scope, safeStation);
    const now = Date.now();
    recordActivityDay();

    const u = auth.currentUser;
    if (!u) {
      const existing = guestQuizResults[key];
      const bestScore = existing && existing.total === safeTotal ? Math.max(existing.score, safeScore) : safeScore;
      const bestPassed = bestScore * 5 >= safeTotal * 3;
      const entry: QuizResult = {
        id: `guest_${key}`,
        ownerId: 'guest',
        bookId: safeBookId,
        bookTitle: safeTitle,
        scope: input.scope,
        stationNum: safeStation,
        score: bestScore,
        total: safeTotal,
        passed: bestPassed,
        attempts: Math.min(500, (existing?.attempts || 0) + 1),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      setGuestQuizResults((prev) => {
        const merged = { ...prev, [key]: entry };
        writeLocal(GUEST_QUIZZES_KEY, merged);
        return merged;
      });
      return entry;
    }

    const docId = `${u.uid}_${key}`;
    const existing = cloudQuizRef.current[key];
    const bestScore = existing && existing.total === safeTotal ? Math.max(existing.score, safeScore) : safeScore;
    const bestPassed = bestScore * 5 >= safeTotal * 3;
    const createdAt = existing?.createdAt || now;
    const attempts = Math.min(500, (existing?.attempts || 0) + 1);
    const payload: Omit<QuizResult, 'id'> = {
      ownerId: u.uid,
      bookId: safeBookId,
      bookTitle: safeTitle,
      scope: input.scope,
      stationNum: safeStation,
      score: bestScore,
      total: safeTotal,
      passed: bestPassed,
      attempts,
      createdAt,
      updatedAt: Math.max(createdAt, now),
    };
    try {
      await setDoc(doc(db, 'quizResults', docId), payload);
      return { id: docId, ...payload };
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.WRITE, `quizResults/${docId}`);
      showToast('تم عرض نتيجتك لكن تعذّر مزامنتها سحابيًا الآن.');
      return { id: docId, ...payload };
    }
  }, [guestQuizResults, recordActivityDay, showToast]);

  const createCustomPlan = useCallback(async (input: {
    title: string;
    goal: string;
    bookIds: string[];
    dailyMinutes: number;
    isPublic: boolean;
  }): Promise<{ ok: boolean; id?: string; error?: string }> => {
    const u = await ensureSignedIn();
    if (!u) return { ok: false, error: 'يلزم تسجيل الدخول لحفظ خطتك في حسابك.' };
    const uniqueBookIds = Array.from(new Set(input.bookIds.filter((b) => typeof b === 'string' && b.trim()))).slice(0, 40);
    if (uniqueBookIds.length === 0) {
      return { ok: false, error: 'اختر كتابًا واحدًا على الأقل.' };
    }
    const cleanTitle = input.title.trim().slice(0, 160);
    if (!cleanTitle) {
      return { ok: false, error: 'اكتب عنوانًا واضحًا للخطة.' };
    }
    const safeMinutes = Math.max(5, Math.min(240, Math.round(input.dailyMinutes || 20)));
    const estPages = Math.max(2, Math.min(80, Math.round(safeMinutes / 2.5)));
    const now = Date.now();
    try {
      const ref = await addDoc(collection(db, 'customPlans'), {
        ownerId: u.uid,
        title: cleanTitle,
        goal: input.goal.trim().slice(0, 500),
        bookIds: uniqueBookIds,
        dailyMinutes: safeMinutes,
        isPublic: Boolean(input.isPublic),
        createdAt: now,
        updatedAt: now,
      });
      await updatePreferences({
        dailyMinutes: safeMinutes,
        dailyPages: estPages,
        activeCustomPlanId: ref.id,
      });
      showToast(`تم حفظ وتفعيل خطتك «${cleanTitle}» في حسابك`);
      return { ok: true, id: ref.id };
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.CREATE, 'customPlans');
      showToast('تعذّر حفظ الخطة الآن — تأكد من اتصالك وحاول مجددًا.');
      return { ok: false, error: 'تعذّر حفظ الخطة الآن، حاول مجددًا.' };
    }
  }, [ensureSignedIn, showToast, updatePreferences]);

  const activateCustomPlan = useCallback(async (plan: CustomPlan) => {
    const estPages = Math.max(2, Math.min(80, Math.round((plan.dailyMinutes || 20) / 2.5)));
    await updatePreferences({
      dailyMinutes: plan.dailyMinutes,
      dailyPages: estPages,
      activeCustomPlanId: plan.id,
    });
    showToast(`تم تفعيل خطتك «${plan.title}»`);
  }, [showToast, updatePreferences]);

  const deleteCustomPlan = useCallback(async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'customPlans', id));
      if (effectivePrefs.activeCustomPlanId === id) {
        await updatePreferences({ activeCustomPlanId: '' });
      }
      showToast('تم حذف الخطة المخصصة');
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.DELETE, `customPlans/${id}`);
      showToast('تعذّر حذف الخطة الآن — تحقق من اتصالك وحاول مجددًا.');
    }
  }, [effectivePrefs.activeCustomPlanId, showToast, updatePreferences]);

  const booksById = useMemo(() => {
    const m: Record<string, BookSummary> = {};
    for (const b of catalog?.books || []) m[b.id] = b;
    return m;
  }, [catalog]);

  const pathsById = useMemo(() => {
    const m: Record<string, PathItem> = {};
    for (const p of catalog?.paths || []) m[p.id] = p;
    return m;
  }, [catalog]);

  const isOwner = Boolean(user?.emailVerified && user.email && user.email.toLowerCase() === OWNER_EMAIL);

  const value: JidhrContextValue = {
    user,
    authReady,
    isOwner,
    isOffline,
    syncLoading,
    authFallbackUrl,
    clearAuthFallback: () => setAuthFallbackUrl(null),
    authModalOpen,
    authModalMode,
    openAuthModal,
    closeAuthModal,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    resendVerification,
    logout,
    catalog,
    catalogLoading,
    reloadCatalog,
    booksById,
    pathsById,
    route,
    activeBookId,
    readerTargetPage,
    navigateTo,
    openReader,
    profile,
    hasChosenPlan,
    hasChosenPath,
    effectiveTheme: effectivePrefs.theme,
    effectivePrefs,
    latestReadBookId,
    setTheme,
    updatePreferences,
    resetReaderPreferences,
    progressMap,
    highlights,
    terms,
    stations,
    customPlans,
    quizResults,
    activityDays,
    saveReadingPosition,
    saveScrollPosition,
    getScrollPosition,
    addHighlight,
    removeHighlight,
    addTermCard,
    reviewTermCard,
    removeTermCard,
    saveStationReflection,
    saveQuizResult,
    createCustomPlan,
    activateCustomPlan,
    deleteCustomPlan,
    toastMsg,
    showToast,
  };

  return <JidhrContext.Provider value={value}>{children}</JidhrContext.Provider>;
}

export function useJidhr() {
  const ctx = useContext(JidhrContext);
  if (!ctx) throw new Error('useJidhr must be used inside JidhrProvider');
  return ctx;
}
