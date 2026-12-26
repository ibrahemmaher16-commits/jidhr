import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookA,
  Bookmark,
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  Highlighter,
  Image as ImageIcon,
  Keyboard,
  List,
  Maximize2,
  MessageSquare,
  Minimize2,
  PanelLeft,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Timer,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { BookDiscussionPanel } from '../components/BookDiscussionPanel';
import { CertificateModal } from '../components/CertificateModal';
import { NativeModal } from '../components/NativeModal';
import { QuizModal } from '../components/QuizModal';
import { QuotePosterModal } from '../components/QuotePosterModal';
import { quizKey, useJidhr } from '../context/JidhrContext';
import { defineArabicWord, fetchBookChunk, fetchBookMeta, prefetchBookChunk, searchBookOnline } from '../lib/api';
import { estimateMinutesForChars, formatMinutesAr, parsePageFootnotes, toArNum } from '../lib/arabic';
import type {
  BookMeta,
  HighlightColor,
  HighlightKind,
  QuizScope,
  ReaderFontId,
  ReflectionType,
  SearchHit,
  TashkeelMode,
  ThemeId,
  WordDefinition,
} from '../types';

type StudyTab = 'toc' | 'brief' | 'highlights' | 'discuss' | 'search' | 'terms';

/** Returns a positive, valid printed page label (never '0' or empty) or null */
function getValidPrintedLabel(meta: BookMeta | null, pageNum: number): string | null {
  const raw = meta?.pageLabels?.[pageNum - 1];
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (!str) return null;
  const num = Number(str);
  if (Number.isFinite(num) && num <= 0) return null;
  return str;
}

function normHeadingText(raw: string): string {
  return String(raw || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\[\](){}:«»"'\-–—.,،؛!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHeadingPrefix(norm: string): string {
  return norm
    .replace(/^[٠-٩0-9]+\s+/, '')
    .replace(/^(الباب|الفصل|المبحث|المحور|القاعده|المقدمه|تمهيد|الكتاب|القسم|المقاله|الوصيه|الرساله|المقامه)\s+([٠-٩0-9]+\s+)?(الاول|الاولي|الثاني|الثانيه|الثالث|الثالثه|الرابع|الرابعه|الخامس|الخامسه|السادس|السادسه|السابع|السابعه|الثامن|الثامنه|التاسع|التاسعه|العاشر|العاشره)?\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Suppress first paragraph when it merely repeats the active chapter kicker heading (B8) */
function stripRedundantLeadingHeading(paragraphs: string[], chapterTitle?: string | null): string[] {
  if (!chapterTitle || paragraphs.length <= 1) return paragraphs;
  const first = paragraphs[0].trim();
  if (!first || first.length > 130 || first.includes('///')) return paragraphs;
  const pNorm = normHeadingText(first);
  const cNorm = normHeadingText(chapterTitle);
  if (!pNorm || !cNorm) return paragraphs;
  if (pNorm === cNorm) return paragraphs.slice(1);
  const pCore = stripHeadingPrefix(pNorm);
  const cCore = stripHeadingPrefix(cNorm);
  if (
    pCore.length >= 4 &&
    cCore.length >= 4 &&
    first.length <= Math.max(95, chapterTitle.length + 28)
  ) {
    if (pCore === cCore || cNorm.includes(pCore) || pNorm.includes(cCore)) {
      return paragraphs.slice(1);
    }
    const cWords = cCore.split(' ').filter((w) => w.length >= 2);
    const pWords = new Set(pCore.split(' ').filter((w) => w.length >= 2));
    if (cWords.length >= 2) {
      const matched = cWords.filter((w) => pWords.has(w)).length;
      if (matched / cWords.length >= 0.75) {
        return paragraphs.slice(1);
      }
    }
  }
  return paragraphs;
}

function renderHighlightedSnippet(snippet: string, queryText: string): React.ReactNode {
  const cleanQ = queryText.trim();
  if (cleanQ.length < 2) return snippet;
  const chars: string[] = [];
  const origIdx: number[] = [];
  for (let i = 0; i < snippet.length; i++) {
    const raw = snippet[i];
    if (/[\u064B-\u065F\u0670\u0640]/.test(raw)) continue;
    let ch = raw;
    if (ch === 'أ' || ch === 'إ' || ch === 'آ') ch = 'ا';
    else if (ch === 'ى') ch = 'ي';
    else if (ch === 'ة') ch = 'ه';
    else if (ch === 'ؤ') ch = 'و';
    else if (ch === 'ئ') ch = 'ي';
    else ch = ch.toLowerCase();
    chars.push(ch);
    origIdx.push(i);
  }
  const normSnip = chars.join('');
  const normQ = cleanQ
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase();
  const pos = normSnip.indexOf(normQ);
  if (pos < 0) return snippet;
  const s = origIdx[pos] ?? 0;
  const e = (origIdx[Math.min(origIdx.length - 1, pos + normQ.length - 1)] ?? s) + 1;
  return (
    <>
      {snippet.slice(0, s)}
      <mark className="search-mark">{snippet.slice(s, e)}</mark>
      {snippet.slice(e)}
    </>
  );
}

export function ReaderView() {
  const {
    user,
    isOffline,
    syncLoading,
    openAuthModal,
    activeBookId,
    readerTargetPage,
    booksById,
    pathsById,
    progressMap,
    highlights,
    terms,
    stations,
    quizResults,
    effectivePrefs,
    updatePreferences,
    resetReaderPreferences,
    saveReadingPosition,
    saveScrollPosition,
    getScrollPosition,
    addHighlight,
    addTermCard,
    saveStationReflection,
    navigateTo,
    showToast,
  } = useJidhr();

  const bookId = activeBookId || 'B-00';
  const bookSummary = booksById[bookId];
  const bookPathTitle = bookSummary?.pathId ? pathsById[bookSummary.pathId]?.title : undefined;
  const bookExamResult = quizResults[quizKey(bookId, 'book', 0)];

  const [meta, setMeta] = useState<BookMeta | null>(null);
  const [pageText, setPageText] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<number>(readerTargetPage || progressMap[bookId]?.currentPage || 1);
  const [pageInput, setPageInput] = useState<string>(() => String(readerTargetPage || progressMap[bookId]?.currentPage || 1));

  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  const [focusMode, setFocusMode] = useState(false);
  const [studyOpen, setStudyOpen] = useState<boolean>(() => window.innerWidth >= 1140);
  const [studyTab, setStudyTab] = useState<StudyTab>('toc');
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [activeFootnote, setActiveFootnote] = useState<{ num: string; text: string } | null>(null);

  // Calm Focus Session Timer (10-min default quiet reading ritual)
  const [calmSeconds, setCalmSeconds] = useState<number | null>(null);

  // Selection, Instant Word Lookup & Quick Highlight / Term Capture
  const [selectedQuote, setSelectedQuote] = useState('');
  const [posterQuote, setPosterQuote] = useState<string | null>(null);
  const [hlNote, setHlNote] = useState('');
  const [hlKind, setHlKind] = useState<HighlightKind>('benefit');
  const [hlColor, setHlColor] = useState<HighlightColor>('gold');
  const [hlTag, setHlTag] = useState('');
  const [captureMode, setCaptureMode] = useState<'define' | 'highlight' | 'term'>('define');
  const [termRoot, setTermRoot] = useState('');
  const [termDef, setTermDef] = useState('');
  const [wordDef, setWordDef] = useState<WordDefinition | null>(null);
  const [defLoading, setDefLoading] = useState(false);

  // Online Server Search
  const [searchQ, setSearchQ] = useState('');
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Station Comprehension Gate Modal
  const [stationModalOpen, setStationModalOpen] = useState(false);
  const [reflectionType, setReflectionType] = useState<ReflectionType>('core_idea');
  const [reflectionText, setReflectionText] = useState('');
  const [stationError, setStationError] = useState('');

  // Station & Book Mastery Quizzes + Certificate Modal
  const [quizScope, setQuizScope] = useState<QuizScope | null>(null);
  const [certOpen, setCertOpen] = useState(false);

  // Adaptive WPM timer + scroll restore + mobile swipe refs
  const pageLandedAt = useRef<number>(Date.now());
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const readerTextRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; lastX: number; lastY: number } | null>(null);
  const skipNextScrollRestoreRef = useRef<boolean>(false);

  const dismissSelection = useCallback(() => {
    setSelectedQuote('');
    try { window.getSelection()?.removeAllRanges(); } catch { /* ignore */ }
  }, []);

  // 3-Mode Smart Arabic Diacritics Control (full / soft / none)
  const [tashkeelMode, setTashkeelMode] = useState<TashkeelMode>(() => {
    try {
      const saved = window.localStorage.getItem('jidhr_tashkeel_v1');
      if (saved === 'full' || saved === 'soft' || saved === 'none') return saved;
    } catch { /* ignore */ }
    return 'full';
  });

  const changeTashkeelMode = useCallback((mode: TashkeelMode) => {
    setTashkeelMode(mode);
    try { window.localStorage.setItem('jidhr_tashkeel_v1', mode); } catch { /* ignore */ }
  }, []);

  // Per-book Page Bookmarks scoped by UID (instant local persistence + keyboard 'B')
  const bookmarksKey = `jidhr_bookmarks_${user?.uid || 'guest'}_v1`;
  const loadBookmarksForUid = useCallback((uid?: string | null): Record<string, number[]> => {
    try {
      const key = `jidhr_bookmarks_${uid || 'guest'}_v1`;
      const raw = window.localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as Record<string, number[]>;
      if (!uid) {
        const legacy = window.localStorage.getItem('jidhr_bookmarks_v1');
        if (legacy) return JSON.parse(legacy) as Record<string, number[]>;
      }
      return {};
    } catch { return {}; }
  }, []);

  const [bookmarksMap, setBookmarksMap] = useState<Record<string, number[]>>(() =>
    loadBookmarksForUid(user?.uid || null)
  );

  useEffect(() => {
    setBookmarksMap(loadBookmarksForUid(user?.uid || null));
  }, [user?.uid, loadBookmarksForUid]);

  const bookBookmarks = useMemo(() => (bookmarksMap[bookId] || []).slice().sort((a, b) => a - b), [bookmarksMap, bookId]);
  const isCurrentBookmarked = bookBookmarks.includes(page);

  const toggleBookmark = useCallback((targetPg = page) => {
    setBookmarksMap((prev) => {
      const list = prev[bookId] || [];
      const exists = list.includes(targetPg);
      const nextList = exists ? list.filter((p) => p !== targetPg) : [...list, targetPg].sort((a, b) => a - b);
      const merged = { ...prev, [bookId]: nextList };
      try { window.localStorage.setItem(bookmarksKey, JSON.stringify(merged)); } catch { /* ignore */ }
      showToast(exists ? `أُزيلت الإشارة المرجعية من ص ${toArNum(targetPg)}` : `تم حفظ إشارة مرجعية في ص ${toArNum(targetPg)}`);
      return merged;
    });
  }, [bookId, bookmarksKey, page, showToast]);

  // Arabic Audio Reader (Web Speech TTS with speed selector)
  const [speaking, setSpeaking] = useState(false);
  const [ttsRate, setTtsRate] = useState<number>(1);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

  const stopAudio = useCallback(() => {
    if (ttsSupported) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
    setSpeaking(false);
  }, [ttsSupported]);

  // Stop speech cleanly on page turn or unmount
  useEffect(() => {
    stopAudio();
    return () => { stopAudio(); };
  }, [page, bookId, stopAudio]);

  const startAudio = useCallback((rateOverride?: number) => {
    if (!ttsSupported) {
      showToast('القراءة الصوتية غير مدعومة في هذا المتصفح.');
      return;
    }
    const cleanText = pageText.replace(/\([٠-٩0-9]{1,2}\)|\[[٠-٩0-9]{1,2}\]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanText) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new window.SpeechSynthesisUtterance(cleanText);
      utter.lang = 'ar-EG';
      utter.rate = rateOverride ?? ttsRate;
      const voices = window.speechSynthesis.getVoices();
      const arVoice =
        voices.find((v) => /^ar-EG/i.test(v.lang)) ||
        voices.find((v) => /^ar-SA/i.test(v.lang)) ||
        voices.find((v) => /^ar/i.test(v.lang));
      if (arVoice) utter.voice = arVoice;
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeaking(false);
      showToast('تعذّر تشغيل القراءة الصوتية الآن.');
    }
  }, [ttsSupported, pageText, ttsRate, showToast]);

  // Calm reading session countdown
  useEffect(() => {
    if (calmSeconds === null) return;
    if (calmSeconds <= 0) {
      setCalmSeconds(null);
      showToast('أتممت جلسة السكينة بنجاح — خذ نفسًا هادئًا واحفظ فائدتك.');
      return;
    }
    const id = window.setInterval(() => setCalmSeconds((s) => (s !== null ? s - 1 : null)), 1000);
    return () => window.clearInterval(id);
  }, [calmSeconds, showToast]);

  // Load book metadata (~4 KB) — clear previous book's meta immediately to prevent stale station intervals
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setMeta(null);
    setPageText('');
    dismissSelection();
    fetchBookMeta(bookId)
      .then((m) => {
        if (!alive) return;
        setMeta(m);
        const start = readerTargetPage || progressMap[bookId]?.currentPage || 1;
        const clamped = Math.max(1, Math.min(m.pageCount, start));
        setPage(clamped);
        const url = `/read/${encodeURIComponent(bookId)}?page=${clamped}`;
        if (window.location.pathname + window.location.search !== url) {
          window.history.replaceState({}, '', url);
        }
        // Always update lastBookId & progress timestamp on book open so Home "Continue" card stays fresh
        void saveReadingPosition(bookId, clamped, m.pageCount, 0);
      })
      .catch(() => showToast('تعذر تحميل بيانات الكتاب.'))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [bookId, readerTargetPage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stream ONLY the 15-page chunk needed for current page (~22 KB) + prefetch next chunk!
  useEffect(() => {
    if (!meta || meta.id !== bookId) return;
    let alive = true;
    const chunkSize = meta.chunkSize || 15;
    const chunkIdx = Math.floor((page - 1) / chunkSize);
    setActiveFootnote(null);

    fetchBookChunk(meta.id, chunkIdx)
      .then((chunk) => {
        if (!alive) return;
        const offset = page - chunk.fromPage;
        setPageText(chunk.pages[offset] || '');
        pageLandedAt.current = Date.now();
        // Prefetch next chunk silently for zero-wait page turning
        prefetchBookChunk(meta.id, chunkIdx + 1, meta.chunkCount);
      })
      .catch(() => {
        if (alive) showToast('تعذر تحميل هذه الصفحة.');
      });
    return () => { alive = false; };
  }, [meta, bookId, page, showToast]);

  // Restore exact scroll line/offset when returning to the SAME (bookId, page)
  useEffect(() => {
    if (!pageText || loading) return;
    if (skipNextScrollRestoreRef.current) {
      skipNextScrollRestoreRef.current = false;
      return;
    }
    const savedRatio = getScrollPosition(bookId, page);
    if (savedRatio > 0.02) {
      const timer = window.setTimeout(() => {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (maxScroll > 60) {
          window.scrollTo({ top: Math.round(maxScroll * savedRatio), behavior: 'instant' as ScrollBehavior });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [bookId, page, pageText, loading, getScrollPosition]);

  // Continuously save exact scroll position (debounced + on unmount/pagehide)
  useEffect(() => {
    if (!meta || meta.id !== bookId || loading) return;
    let saveTimer: number | null = null;
    const computeRatio = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };
    const flushScroll = (syncCloud = false) => {
      const ratio = computeRatio();
      saveScrollPosition(bookId, page, ratio);
      if (syncCloud && ratio > 0.02) {
        void saveReadingPosition(bookId, page, meta.pageCount, 0, ratio);
      }
    };
    const onScroll = () => {
      if (saveTimer) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => flushScroll(false), 350);
    };
    const onHide = () => flushScroll(true);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', onHide);
    return () => {
      if (saveTimer) window.clearTimeout(saveTimer);
      flushScroll(true);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', onHide);
    };
  }, [meta, bookId, page, loading, saveScrollPosition, saveReadingPosition]);

  const activeMeta = meta && meta.id === bookId ? meta : null;
  const totalPages = activeMeta?.pageCount || bookSummary?.pageCount || 1;
  const pct = Math.min(100, Math.round((page / Math.max(1, totalPages)) * 100));
  const validPrintedLabel = getValidPrintedLabel(activeMeta, page);
  const printedLabel = validPrintedLabel || String(page);

  const formatPageLabel = useCallback((pNum: number): string => {
    return getValidPrintedLabel(activeMeta, pNum) || String(pNum);
  }, [activeMeta]);

  const currentChapter = useMemo(() => {
    if (!activeMeta?.chapters?.length) return null;
    return activeMeta.chapters.find((c) => page >= c.from && page <= c.to) || activeMeta.chapters[0];
  }, [activeMeta, page]);

  const stationInterval = activeMeta?.stationInterval || bookSummary?.stationInterval || 15;
  const currentStationNum = Math.floor((page - 1) / stationInterval) + 1;
  const stationFrom = (currentStationNum - 1) * stationInterval + 1;
  const stationTo = Math.min(totalPages, currentStationNum * stationInterval);
  const stationPrintedFrom = formatPageLabel(stationFrom);
  const stationPrintedTo = formatPageLabel(stationTo);
  const stationRangeText = `${toArNum(stationPrintedFrom)}–${toArNum(stationPrintedTo)}`;

  const bookHighlights = useMemo(
    () => highlights.filter((h) => h.bookId === bookId),
    [highlights, bookId]
  );
  const bookTerms = useMemo(
    () => terms.filter((t) => t.bookId === bookId),
    [terms, bookId]
  );
  const stationDone = useMemo(
    () => stations.some((s) => s.bookId === bookId && s.stationNum === currentStationNum),
    [stations, bookId, currentStationNum]
  );

  // Adaptive remaining time calculations
  const remainingMinutes = useMemo(() => {
    const wpm = effectivePrefs.readingWpm || 200;
    if (activeMeta?.charCounts?.length) {
      let chRem = 0;
      const chEnd = currentChapter ? Math.min(totalPages, currentChapter.to) : totalPages;
      for (let i = page - 1; i < chEnd; i++) chRem += activeMeta.charCounts[i] || 0;
      let stRem = 0;
      for (let i = page - 1; i < stationTo; i++) stRem += activeMeta.charCounts[i] || 0;
      let bkRem = 0;
      for (let i = page - 1; i < totalPages; i++) bkRem += activeMeta.charCounts[i] || 0;
      return {
        chapter: estimateMinutesForChars(chRem, wpm),
        station: estimateMinutesForChars(stRem, wpm),
        book: estimateMinutesForChars(bkRem, wpm),
      };
    }
    return { chapter: 5, station: 10, book: Math.max(1, Math.round((totalPages - page) * 1.4)) };
  }, [activeMeta, page, currentChapter, stationTo, totalPages, effectivePrefs.readingWpm]);

  const goToPage = useCallback((nextPage: number, isNaturalTurn = false) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === page) return;

    // Adaptive WPM calibration on natural single-page forward turns
    if (isNaturalTurn && clamped === page + 1 && pageText.length >= 200) {
      const elapsedMin = (Date.now() - pageLandedAt.current) / 60_000;
      if (elapsedMin >= 0.12 && elapsedMin <= 6) {
        const sampleWpm = (pageText.length / 5.5) / elapsedMin;
        if (sampleWpm >= 80 && sampleWpm <= 440) {
          const prev = effectivePrefs.readingWpm || 200;
          const blended = Math.round(prev * 0.72 + sampleWpm * 0.28);
          void updatePreferences({
            readingWpm: blended,
            readingWpmSamples: (effectivePrefs.readingWpmSamples || 0) + 1,
          });
        }
      }
    }

    skipNextScrollRestoreRef.current = true;
    saveScrollPosition(bookId, clamped, 0);
    setPage(clamped);
    dismissSelection();
    const nextUrl = `/read/${encodeURIComponent(bookId)}?page=${clamped}`;
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState({}, '', nextUrl);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void saveReadingPosition(bookId, clamped, totalPages, clamped > page ? 1 : 0, 0);
  }, [totalPages, page, pageText, effectivePrefs, updatePreferences, saveScrollPosition, saveReadingPosition, bookId, dismissSelection]);

  // Keyboard Shortcuts (Arabic & English layout agnostic via e.code!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const inField = Boolean(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable));

      if (e.key === 'Escape') {
        if (quizScope || certOpen || posterQuote || shortcutsOpen || prefsOpen || stationModalOpen) return;
        if (inField && t) t.blur();
        if (selectedQuote) { setSelectedQuote(''); return; }
        if (activeFootnote) { setActiveFootnote(null); return; }
        if (focusMode) { setFocusMode(false); return; }
        if (studyOpen) { setStudyOpen(false); return; }
        return;
      }

      if (inField) return;
      if (prefsOpen || stationModalOpen || shortcutsOpen || posterQuote || quizScope || certOpen) return;

      const code = e.code || '';
      if (e.key === 'ArrowLeft') { e.preventDefault(); goToPage(page + 1, true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goToPage(page - 1, false); }
      else if (!e.shiftKey && (code === 'KeyF' || e.key === 'f' || e.key === 'F' || e.key === 'ب')) {
        e.preventDefault();
        setFocusMode((v) => !v);
      } else if (e.key === '?' || e.key === '؟' || (e.shiftKey && code === 'Slash')) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (!e.shiftKey && (e.key === '/' || code === 'Slash')) {
        e.preventDefault();
        setFocusMode(false);
        setStudyOpen(true);
        setStudyTab('search');
        setTimeout(() => searchInputRef.current?.focus(), 60);
      } else if (!e.shiftKey && code === 'KeyI') {
        e.preventDefault();
        setFocusMode(false);
        setStudyOpen((v) => !v);
        setStudyTab('toc');
      } else if (!e.shiftKey && code === 'KeyA') {
        e.preventDefault();
        setPrefsOpen((v) => !v);
      } else if (!e.shiftKey && (code === 'KeyB' || e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        toggleBookmark(page);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        void updatePreferences({ readerSize: Math.min(32, effectivePrefs.readerSize + 1) });
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        void updatePreferences({ readerSize: Math.max(16, effectivePrefs.readerSize - 1) });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, goToPage, toggleBookmark, focusMode, prefsOpen, stationModalOpen, shortcutsOpen, posterQuote, quizScope, certOpen, selectedQuote, activeFootnote, studyOpen, effectivePrefs.readerSize, updatePreferences]);

  const parsed = useMemo(() => parsePageFootnotes(pageText), [pageText]);
  const displayParagraphs = useMemo(
    () => stripRedundantLeadingHeading(parsed.bodyParagraphs, currentChapter?.title),
    [parsed.bodyParagraphs, currentChapter?.title]
  );
  const commitPageInput = useCallback(() => {
    const normalized = pageInput.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim();
    const v = Number(normalized);
    if (normalized && Number.isFinite(v) && v >= 1 && v <= totalPages) {
      goToPage(Math.round(v), false);
    } else {
      setPageInput(String(page));
    }
  }, [pageInput, totalPages, goToPage, page]);
  const pageHighlights = useMemo(
    () => bookHighlights.filter((h) => h.page === page && h.quote.trim().length >= 4),
    [bookHighlights, page]
  );

  const captureActiveSelection = useCallback(() => {
    const selObj = window.getSelection();
    if (!selObj || selObj.isCollapsed) return;
    if (readerTextRef.current && selObj.anchorNode && !readerTextRef.current.contains(selObj.anchorNode)) {
      return;
    }
    const sel = selObj.toString().trim();
    if (sel.length >= 2) {
      const clipped = sel.slice(0, 1200);
      setSelectedQuote(clipped);
      const wordCount = clipped.split(/\s+/).filter(Boolean).length;
      setCaptureMode(wordCount <= 4 ? 'define' : 'highlight');
    }
  }, []);

  // Support mobile touch selection seamlessly via debounced selectionchange
  useEffect(() => {
    let timer: number | null = null;
    const onSelChange = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const selObj = window.getSelection();
        if (!selObj || selObj.isCollapsed) return;
        if (!readerTextRef.current || !selObj.anchorNode || !readerTextRef.current.contains(selObj.anchorNode)) {
          return;
        }
        const sel = selObj.toString().trim();
        if (sel.length >= 2 && sel !== selectedQuote) {
          const clipped = sel.slice(0, 1200);
          setSelectedQuote(clipped);
          const wordCount = clipped.split(/\s+/).filter(Boolean).length;
          setCaptureMode(wordCount <= 4 ? 'define' : 'highlight');
        }
      }, 280);
    };
    document.addEventListener('selectionchange', onSelChange);
    return () => {
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('selectionchange', onSelChange);
    };
  }, [selectedQuote]);

  // Automatic Instant Dictionary Lookup whenever 'define' mode is active
  useEffect(() => {
    if (captureMode !== 'define' || !selectedQuote.trim()) return;
    let alive = true;
    const queryWord = selectedQuote.trim().split(/\s+/).slice(0, 3).join(' ');
    setDefLoading(true);
    setWordDef(null);
    defineArabicWord(queryWord)
      .then((res) => {
        if (!alive) return;
        setWordDef(res);
        if (res.found) {
          setTermRoot(res.root || '');
          setTermDef(res.meaning);
        }
      })
      .finally(() => {
        if (alive) setDefLoading(false);
      });
    return () => { alive = false; };
  }, [selectedQuote, captureMode]);

  const handleQuickSaveWordDef = async () => {
    if (!meta || !wordDef?.found || !wordDef.meaning) return;
    const ok = await addTermCard({
      term: wordDef.word.slice(0, 100),
      root: wordDef.root || '',
      definition: wordDef.meaning,
      excerpt: pageText.slice(0, 260),
      bookId: meta.id,
      bookTitle: meta.title,
      page,
    });
    if (ok) {
      setSelectedQuote('');
      setWordDef(null);
      setTermRoot('');
      setTermDef('');
    }
  };

  const handleSaveCapture = async () => {
    if (!selectedQuote.trim() || !meta) return;
    if (captureMode === 'highlight') {
      const ok = await addHighlight({
        bookId: meta.id,
        bookTitle: meta.title,
        page,
        printedPage: printedLabel,
        quote: selectedQuote,
        note: hlNote,
        kind: hlKind,
        color: hlColor,
        conceptTag: hlTag,
      });
      if (ok) {
        setSelectedQuote('');
        setHlNote('');
        setHlTag('');
      }
    } else {
      if (!termDef.trim()) {
        showToast('اكتب معنى أو شرح المصطلح باختصار قبل الحفظ.');
        return;
      }
      const ok = await addTermCard({
        term: selectedQuote.slice(0, 100),
        root: termRoot,
        definition: termDef,
        excerpt: pageText.slice(0, 260),
        bookId: meta.id,
        bookTitle: meta.title,
        page,
      });
      if (ok) {
        setSelectedQuote('');
        setWordDef(null);
        setTermRoot('');
        setTermDef('');
      }
    }
  };

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQ.trim().length < 2) return;
    setSearching(true);
    const hits = await searchBookOnline(bookId, searchQ);
    setSearchHits(hits);
    setSearching(false);
  };

  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reflectionText.trim().length < 10) {
      const msg = 'اكتب خلاصة واضحة (١٠ أحرف على الأقل) بأسلوبك قبل الحفظ.';
      setStationError(msg);
      showToast(msg);
      return;
    }
    setStationError('');
    if (!meta) return;
    const ok = await saveStationReflection({
      bookId: meta.id,
      bookTitle: meta.title,
      stationNum: currentStationNum,
      fromPage: stationFrom,
      toPage: stationTo,
      reflectionType,
      summary: reflectionText,
    });
    if (ok) {
      setReflectionText('');
      setStationError('');
      setStationModalOpen(false);
    } else if (!user) {
      setStationError('سجّل دخولك أو أنشئ حسابًا مجانيًا لحفظ خلاصة المحطة في خزانتك.');
    }
  };

  const renderTashkeelSegment = (text: string, keyPrefix: string): React.ReactNode => {
    if (tashkeelMode === 'full') return text;
    if (tashkeelMode === 'none') return text.replace(/[\u064B-\u065F\u0670]/g, '');
    // Soft mode: dim harakat while keeping Shadda (\u0651) crisp!
    const parts = text.split(/([\u064B-\u0650\u0652-\u065F\u0670]+)/g);
    return parts.map((chunk, i) =>
      i % 2 === 1 ? <span key={`${keyPrefix}-h-${i}`} className="hrk-soft">{chunk}</span> : chunk
    );
  };

  const renderTextWithHighlights = (segment: string, keyPrefix: string): React.ReactNode => {
    if (!pageHighlights.length || !segment) return renderTashkeelSegment(segment, keyPrefix);
    const matches: { start: number; end: number; color: HighlightColor; note: string }[] = [];
    for (const h of pageHighlights) {
      const q = h.quote.trim();
      if (!q) continue;
      let searchFrom = 0;
      while (searchFrom < segment.length) {
        const idx = segment.indexOf(q, searchFrom);
        if (idx < 0) break;
        matches.push({
          start: idx,
          end: idx + q.length,
          color: h.color,
          note: h.note || 'فائدة محفوظة في خزانتك',
        });
        searchFrom = idx + q.length;
      }
    }
    if (matches.length === 0) return renderTashkeelSegment(segment, keyPrefix);
    // Sort by start ascending, longer match first on ties, then drop overlapping intervals
    matches.sort((a, b) => (a.start !== b.start ? a.start - b.start : (b.end - b.start) - (a.end - a.start)));
    const nonOverlapping: typeof matches = [];
    let lastEnd = 0;
    for (const m of matches) {
      if (m.start >= lastEnd) {
        nonOverlapping.push(m);
        lastEnd = m.end;
      }
    }
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    nonOverlapping.forEach((m, i) => {
      if (m.start > cursor) {
        nodes.push(
          <React.Fragment key={`${keyPrefix}-g-${i}`}>
            {renderTashkeelSegment(segment.slice(cursor, m.start), `${keyPrefix}-g-${i}`)}
          </React.Fragment>
        );
      }
      nodes.push(
        <mark key={`${keyPrefix}-m-${i}`} className={`live-hl live-hl-${m.color}`} title={m.note}>
          {renderTashkeelSegment(segment.slice(m.start, m.end), `${keyPrefix}-m-${i}`)}
        </mark>
      );
      cursor = m.end;
    });
    if (cursor < segment.length) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-tail`}>
          {renderTashkeelSegment(segment.slice(cursor), `${keyPrefix}-tail`)}
        </React.Fragment>
      );
    }
    return nodes;
  };

  // Render paragraph with classic poetry hemistich (صدر وعجز) support, footnotes & live highlights
  const renderParagraphWithFootnotes = (para: string, pIdx: number) => {
    // Classic Arabic poetry verse marker: lines containing '///' split cleanly into صدر وعجز
    if (para.includes('///')) {
      const verseLines = para.split('\n').map((l) => l.trim()).filter(Boolean);
      return (
        <div key={pIdx} className="poetry-stanza" role="group" aria-label="أبيات شعرية">
          {verseLines.map((line, lIdx) => {
            if (line.includes('///')) {
              const [sadr, ajuz] = line.split('///').map((s) => s.trim());
              return (
                <div key={lIdx} className="poetry-bayt">
                  <span className="poetry-hemistich poetry-sadr">{renderTextWithHighlights(sadr, `v-${pIdx}-${lIdx}-s`)}</span>
                  <span className="poetry-hemistich poetry-ajuz">{renderTextWithHighlights(ajuz || '', `v-${pIdx}-${lIdx}-a`)}</span>
                </div>
              );
            }
            return <p key={lIdx} className="poetry-heading">{renderTextWithHighlights(line, `v-${pIdx}-${lIdx}-h`)}</p>;
          })}
        </div>
      );
    }

    if (!parsed.footnotes.length) {
      return <p key={pIdx}>{renderTextWithHighlights(para, `p-${pIdx}`)}</p>;
    }
    const parts = para.split(/(\([٠-٩0-9]{1,2}\)|\[[٠-٩0-9]{1,2}\])/g);
    return (
      <p key={pIdx}>
        {parts.map((part, i) => {
          const m = part.match(/^[(\[]([٠-٩0-9]{1,2})[)\]]$/);
          if (m) {
            const numAr = toArNum(m[1]);
            const fn = parsed.footnotes.find((f) => f.num === numAr);
            if (fn) {
              return (
                <button
                  key={i}
                  type="button"
                  className="fn-ref-btn"
                  aria-label={`عرض الحاشية ${numAr}`}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setActiveFootnote((prev) => (prev?.num === fn.num ? null : fn));
                  }}
                >
                  {numAr}
                </button>
              );
            }
          }
          return <React.Fragment key={i}>{renderTextWithHighlights(part, `p-${pIdx}-${i}`)}</React.Fragment>;
        })}
      </p>
    );
  };

  const hasDistinctPrintedPage = Boolean(validPrintedLabel && String(validPrintedLabel) !== String(page));
  const calmMM = calmSeconds !== null ? String(Math.floor(calmSeconds / 60)).padStart(2, '0') : '';
  const calmSS = calmSeconds !== null ? String(calmSeconds % 60).padStart(2, '0') : '';

  const finishSwipeGesture = (endX?: number, endY?: number) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
    if (prefsOpen || stationModalOpen || shortcutsOpen || posterQuote || quizScope || certOpen) return;
    const fx = endX ?? start.lastX;
    const fy = endY ?? start.lastY;
    const dx = fx - start.x;
    const dy = fy - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      // RTL book: swipe left-to-right (dx > 0) turns to next page; right-to-left (dx < 0) goes previous
      if (dx > 0) goToPage(page + 1, true);
      else goToPage(page - 1, false);
    }
  };

  return (
    <div className={`reader-shell${focusMode ? ' focus-mode' : ''}`}>
      {/* Sticky Single-Row Top Reader Toolbar */}
      <header className="reader-header">
        <div className="reader-header-left">
          <button
            type="button"
            className="icon-btn"
            aria-label="العودة للمسارات"
            onClick={() => navigateTo('paths')}
          >
            <ArrowRight size={19} />
          </button>
          <div className="reader-title-wrap">
            <div className="reader-book-title">
              {activeMeta?.title || bookSummary?.title || 'القارئ'}
            </div>
            <div className="reader-page-meta">
              ص {toArNum(page)} من {toArNum(totalPages)}
              {hasDistinctPrintedPage ? ` · ترقيم الكتاب ${toArNum(printedLabel)}` : ''}
              {' '}· {toArNum(pct)}٪
            </div>
          </div>
        </div>

        <div className="reader-header-actions">
          <button
            type="button"
            className={`icon-btn${studyOpen ? ' active' : ''}`}
            aria-label="عمود الدراسة والفهرس"
            title="عمود الدراسة (I)"
            onClick={() => setStudyOpen((v) => !v)}
          >
            <PanelLeft size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="بحث داخل الكتاب"
            title="بحث (/)"
            onClick={() => {
              dismissSelection();
              setStudyOpen(true);
              setStudyTab('search');
              setTimeout(() => searchInputRef.current?.focus(), 60);
            }}
          >
            <Search size={18} />
          </button>
          <button
            type="button"
            className={`icon-btn${prefsOpen ? ' active' : ''}`}
            aria-label="الخط والمظهر"
            title="الخط والمظهر (A)"
            onClick={() => {
              dismissSelection();
              setPrefsOpen((v) => !v);
            }}
          >
            <Type size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="وضع التركيز الغامر"
            title="وضع التركيز (F)"
            onClick={() => { dismissSelection(); setFocusMode(true); }}
          >
            <Maximize2 size={17} />
          </button>
          <button
            type="button"
            className="icon-btn desktop-only"
            aria-label="اختصارات لوحة المفاتيح"
            title="اختصارات (؟)"
            onClick={() => { dismissSelection(); setShortcutsOpen(true); }}
          >
            <Keyboard size={18} />
          </button>
        </div>
      </header>

      {/* Compact Station + Calm Session Subbar */}
      <div className="reader-subbar">
        <div className="reader-subbar-info">
          <span className="pill pill-brand">
            المحطة {toArNum(currentStationNum)} ({stationRangeText})
          </span>
          <span className="reader-time-pill">باقي في الفصل: {formatMinutesAr(remainingMinutes.chapter)}</span>
          <span className="desktop-only" style={{ gap: 6, alignItems: 'center' }}>
            <span>•</span>
            <span>في المحطة: {formatMinutesAr(remainingMinutes.station)}</span>
          </span>
        </div>
        <div className="row-wrap" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <button
            type="button"
            className={`btn ${calmSeconds !== null ? 'btn-primary' : 'btn-secondary'}`}
            style={{ minHeight: 36, paddingInline: 10, fontSize: 12.5 }}
            title="مؤقت جلسة سكينة هادئة (١٠ دقائق)"
            onClick={() => setCalmSeconds((s) => (s === null ? 10 * 60 : null))}
          >
            <Timer size={14} />
            {calmSeconds !== null ? `${toArNum(calmMM)}:${toArNum(calmSS)}` : '١٠ د سكينة'}
          </button>
          <button
            type="button"
            className={stationDone ? 'btn btn-secondary' : 'btn btn-primary'}
            style={{ minHeight: 36, paddingInline: 11, fontSize: 12.5 }}
            onClick={() => {
              dismissSelection();
              setStationError('');
              setStationModalOpen(true);
            }}
          >
            {stationDone ? <><CheckCircle2 size={14} /> موثّقة</> : <><Sparkles size={14} /> وثّق المحطة</>}
          </button>
        </div>
      </div>

      {/* Main Split-Pane Workspace */}
      <div className="reader-workspace">
        {/* Reading Paper Column (full touch target for smooth RTL mobile swipe!) */}
        <main
          className="reader-column"
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            const t = e.touches[0];
            touchStartRef.current = { x: t.clientX, y: t.clientY, lastX: t.clientX, lastY: t.clientY };
          }}
          onTouchMove={(e) => {
            if (!touchStartRef.current || e.touches.length !== 1) return;
            const t = e.touches[0];
            touchStartRef.current.lastX = t.clientX;
            touchStartRef.current.lastY = t.clientY;
          }}
          onTouchEnd={(e) => {
            const t = e.changedTouches[0];
            finishSwipeGesture(t?.clientX, t?.clientY);
          }}
          onTouchCancel={() => {
            finishSwipeGesture();
          }}
        >
          <article
            className="reader-paper"
            onMouseUp={captureActiveSelection}
            onDoubleClick={captureActiveSelection}
            onClick={(e) => {
              const sel = window.getSelection()?.toString().trim();
              if (sel) return;
              const target = e.target as HTMLElement;
              if (target.closest('button, a, input, textarea')) return;
              if (focusMode) setFocusMode(false);
            }}
          >
            <div className="row-between" style={{ gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
              {currentChapter ? (
                <div className="reader-chapter-kicker" style={{ marginBottom: 0 }}>{currentChapter.title}</div>
              ) : (
                <span />
              )}
              <div className="reader-paper-tools">
                <button
                  type="button"
                  className={`paper-mini-btn${isCurrentBookmarked ? ' active' : ''}`}
                  aria-pressed={isCurrentBookmarked}
                  aria-label={isCurrentBookmarked ? 'إزالة الإشارة المرجعية' : 'إضافة إشارة مرجعية'}
                  title="إشارة مرجعية (B)"
                  onClick={() => toggleBookmark(page)}
                >
                  <Bookmark size={14} fill={isCurrentBookmarked ? 'currentColor' : 'none'} />
                  <span>{isCurrentBookmarked ? 'مُعلّمة' : 'علامة'}</span>
                </button>
                <button
                  type="button"
                  className={`paper-mini-btn${speaking ? ' active' : ''}`}
                  aria-label={speaking ? 'إيقاف القراءة الصوتية' : 'استمع للصفحة صوتيًا'}
                  onClick={() => (speaking ? stopAudio() : startAudio())}
                >
                  {speaking ? <Square size={13} /> : <Volume2 size={14} />}
                  <span>{speaking ? 'إيقاف' : 'استماع'}</span>
                </button>
              </div>
            </div>

            {speaking && (
              <div className="audio-bar" role="region" aria-label="التحكم في القراءة الصوتية">
                <div className="row-wrap" style={{ gap: 8 }}>
                  <Volume2 size={16} color="var(--brand)" />
                  <strong>القراءة الصوتية نشطة (ص {toArNum(page)})</strong>
                </div>
                <div className="row-wrap" style={{ gap: 6 }}>
                  {[0.85, 1, 1.25, 1.5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`chip${Math.abs(ttsRate - r) < 0.01 ? ' active' : ''}`}
                      style={{ minHeight: 32, padding: '0 9px', fontSize: 12 }}
                      onClick={() => {
                        setTtsRate(r);
                        startAudio(r);
                      }}
                    >
                      {toArNum(r)}×
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                    onClick={stopAudio}
                  >
                    <Square size={12} /> إيقاف
                  </button>
                </div>
              </div>
            )}

            <div className="muted" style={{ fontSize: 11.5, marginBottom: 12 }}>
              حدّد أي كلمة أو اضغط عليها مرتين لمعرفة معناها فورًا
            </div>

            {activeFootnote && (
              <div className="fn-popover" role="note">
                <div>
                  <strong style={{ color: 'var(--accent)' }}>الحاشية ({activeFootnote.num}): </strong>
                  {activeFootnote.text}
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 34, height: 34, minWidth: 34, minHeight: 34 }}
                  aria-label="إغلاق الحاشية"
                  onClick={() => setActiveFootnote(null)}
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {loading ? (
              <p className="muted" style={{ textAlign: 'center', padding: '48px 0' }}>
                جارٍ تحميل الصفحة بخفّة…
              </p>
            ) : (
              <div key={`${bookId}-${page}`} ref={readerTextRef} className="reader-text reader-text-animated" dir="rtl">
                {displayParagraphs.length > 0 ? (
                  displayParagraphs.map((para, idx) => renderParagraphWithFootnotes(para, idx))
                ) : (
                  <p className="muted">لا يوجد نص في هذه الصفحة.</p>
                )}
              </div>
            )}

            {parsed.footnotes.length > 0 && (
              <section className="reader-footnotes" aria-label="حواشي الصفحة">
                {parsed.footnotes.map((fn, i) => (
                  <p key={i} className="reader-fn-item">
                    <strong>({fn.num})</strong>
                    <span>{fn.text}</span>
                  </p>
                ))}
              </section>
            )}
          </article>

          {/* Bottom Page Turning Navigation */}
          <nav className="reader-footer-nav" aria-label="التنقل بين الصفحات">
            <button
              type="button"
              className="btn btn-secondary reader-turn-btn"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1, false)}
            >
              <ChevronRight size={18} />
              <span>السابق</span>
            </button>

            <form
              className="reader-page-jump"
              onSubmit={(e) => {
                e.preventDefault();
                commitPageInput();
                (document.activeElement as HTMLElement | null)?.blur?.();
              }}
            >
              <input
                type="text"
                inputMode="numeric"
                className="input"
                style={{ width: 64, textAlign: 'center', padding: '0 6px' }}
                value={pageInput}
                aria-label="الانتقال إلى صفحة"
                onChange={(e) => {
                  const clean = e.target.value
                    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
                    .replace(/[^\d]/g, '');
                  setPageInput(clean);
                }}
                onBlur={commitPageInput}
              />
              <span className="muted" style={{ whiteSpace: 'nowrap' }}>من {toArNum(totalPages)}</span>
            </form>

            <button
              type="button"
              className="btn btn-primary reader-turn-btn"
              disabled={page >= totalPages}
              onClick={() => goToPage(page + 1, true)}
            >
              <span>التالي</span>
              <ChevronLeft size={18} />
            </button>
          </nav>
        </main>

        {/* Split-Pane Study Sidebar (Desktop inline / Mobile drawer) */}
        {studyOpen && !focusMode && (
          <aside className="study-pane" onClick={(e) => { if (e.target === e.currentTarget) setStudyOpen(false); }}>
            <div className="study-pane-inner">
              <div className="row-between">
                <strong style={{ fontSize: 15 }}>عمود الدراسة</strong>
                <button type="button" className="icon-btn" aria-label="إغلاق عمود الدراسة" onClick={() => setStudyOpen(false)}>
                  <X size={18} />
                </button>
              </div>

              <div className="chip-row" style={{ gap: 6 }}>
                <button type="button" className={`chip${studyTab === 'toc' ? ' active' : ''}`} style={{ minHeight: 38, padding: '0 10px', fontSize: 12.5 }} onClick={() => setStudyTab('toc')}>
                  <List size={14} /> الفهرس
                </button>
                <button type="button" className={`chip${studyTab === 'brief' ? ' active' : ''}`} style={{ minHeight: 38, padding: '0 10px', fontSize: 12.5 }} onClick={() => setStudyTab('brief')}>
                  <BookOpen size={14} /> بطاقة الكتاب
                </button>
                <button type="button" className={`chip${studyTab === 'highlights' ? ' active' : ''}`} style={{ minHeight: 38, padding: '0 10px', fontSize: 12.5 }} onClick={() => setStudyTab('highlights')}>
                  <Highlighter size={14} /> الفوائد ({toArNum(bookHighlights.length)})
                </button>
                <button type="button" className={`chip${studyTab === 'discuss' ? ' active' : ''}`} style={{ minHeight: 38, padding: '0 10px', fontSize: 12.5 }} onClick={() => setStudyTab('discuss')}>
                  <MessageSquare size={14} /> النقاش
                </button>
                <button type="button" className={`chip${studyTab === 'search' ? ' active' : ''}`} style={{ minHeight: 38, padding: '0 10px', fontSize: 12.5 }} onClick={() => setStudyTab('search')}>
                  <Search size={14} /> بحث
                </button>
                <button type="button" className={`chip${studyTab === 'terms' ? ' active' : ''}`} style={{ minHeight: 38, padding: '0 10px', fontSize: 12.5 }} onClick={() => setStudyTab('terms')}>
                  <BookmarkPlus size={14} /> مصطلحات ({toArNum(bookTerms.length)})
                </button>
              </div>

              {(isOffline || syncLoading) && user && (
                <div className="card-soft" role="status" style={{ padding: '8px 10px', fontSize: 12.5, borderColor: 'var(--accent)', color: 'var(--ink-2)' }}>
                  {isOffline
                    ? 'انقطع الاتصال مؤقتًا — نعرض آخر نسخة محفوظة من فوائدك ومصطلحاتك، ولن يضيع شيء.'
                    : 'جارٍ مزامنة فوائدك ومصطلحاتك السحابية…'}
                </div>
              )}

              {studyTab === 'toc' && (
                <div className="stack" style={{ gap: 6 }}>
                  {(activeMeta?.chapters || []).map((ch, idx) => {
                    const isCurrent = page >= ch.from && page <= ch.to;
                    const chFromLbl = formatPageLabel(ch.from);
                    const chToLbl = formatPageLabel(ch.to);
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="card-soft"
                        style={{
                          textAlign: 'start',
                          cursor: 'pointer',
                          padding: '10px 12px',
                          borderColor: isCurrent ? 'var(--brand)' : 'var(--border)',
                          background: isCurrent ? 'var(--brand-soft)' : 'var(--surface-2)',
                        }}
                        onClick={() => {
                          goToPage(ch.from, false);
                          if (window.innerWidth < 1080) setStudyOpen(false);
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--ink)' }}>{ch.title}</div>
                        <div className="muted" style={{ fontSize: 12 }}>ص {toArNum(chFromLbl)} – {toArNum(chToLbl)}</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {studyTab === 'brief' && (
                <div className="stack" style={{ gap: 10 }}>
                  <div className="card-soft stack" style={{ gap: 6 }}>
                    <span className="pill pill-brand" style={{ alignSelf: 'flex-start' }}>بطاقة ما قبل القراءة</span>
                    <strong>{activeMeta?.title || bookSummary?.title}</strong>
                    <div className="muted" style={{ fontSize: 13 }}>المؤلف: {activeMeta?.author || bookSummary?.author}</div>
                    <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.75, color: 'var(--ink-2)' }}>
                      {bookSummary?.summary || 'كتاب تأسيسي مختار بعناية ضمن المسار المنهجي.'}
                    </p>
                  </div>
                  {bookSummary?.whyOrder && (
                    <div className="card-soft stack" style={{ gap: 4 }}>
                      <strong style={{ fontSize: 13, color: 'var(--brand)' }}>لماذا هذا الكتاب في هذا الترتيب؟</strong>
                      <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.75, color: 'var(--ink-2)' }}>{bookSummary.whyOrder}</p>
                    </div>
                  )}
                  <div className="card-soft stack" style={{ gap: 4 }}>
                    <strong style={{ fontSize: 13, color: 'var(--accent)' }}>كيف تستفيد منه أقصى استفادة؟</strong>
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.75, color: 'var(--ink-2)' }}>
                      اقرأه على محطات قصيرة ({toArNum(stationInterval)} صفحة)، ظلّل القواعد المهمة، واكتب خلاصة سطرين بأسلوبك عند نهاية كل محطة.
                    </p>
                  </div>
                  <div className="card-soft stack" style={{ gap: 8, borderColor: 'var(--brand)' }}>
                    <strong style={{ fontSize: 13.5, color: 'var(--brand)' }}>اختبارات الفهم وشهادة الإتقان</strong>
                    <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.7, color: 'var(--ink-2)' }}>
                      ثبّت استيعابك باختبار خاص بمضمون المحطة أو خُض اختبار إتقان الكتاب كاملًا لاستخراج شهادتك.
                    </p>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ width: '100%' }}
                      onClick={() => { dismissSelection(); setQuizScope('station'); }}
                    >
                      <HelpCircle size={15} /> اختبار فهم المحطة {toArNum(currentStationNum)} ({stationRangeText})
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ width: '100%' }}
                      onClick={() => { dismissSelection(); setQuizScope('book'); }}
                    >
                      <Award size={15} /> {bookExamResult?.passed ? `أعد اختبار الكتاب (${toArNum(bookExamResult.score)}/${toArNum(bookExamResult.total)})` : 'اختبار إتقان الكتاب والشهادة'}
                    </button>
                    {bookExamResult?.passed && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: '100%' }}
                        onClick={() => { dismissSelection(); setCertOpen(true); }}
                      >
                        <Award size={15} color="var(--accent)" /> عرض وتحميل شهادة الإتمام
                      </button>
                    )}
                  </div>
                </div>
              )}

              {studyTab === 'highlights' && (
                <div className="stack" style={{ gap: 10 }}>
                  {bookHighlights.length === 0 ? (
                    <p className="muted">ظلّل أي جملة في المتن لتسجيل فائدة أو قاعدة أو سؤال هنا فورًا.</p>
                  ) : (
                    bookHighlights.map((h) => (
                      <div key={h.id} className={`card-soft hl-${h.color}`} style={{ padding: 12 }}>
                        <div className="row-between" style={{ marginBottom: 4 }}>
                          <span className="muted" style={{ fontSize: 12 }}>ص {toArNum(formatPageLabel(h.page))}</span>
                          <button type="button" className="btn btn-ghost" style={{ minHeight: 32, padding: '0 8px', fontSize: 12 }} onClick={() => goToPage(h.page, false)}>
                            انتقل
                          </button>
                        </div>
                        <p style={{ margin: 0, fontFamily: 'var(--font-book)', fontSize: 16 }}>«{h.quote}»</p>
                        {h.note && <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>{h.note}</p>}
                      </div>
                    ))
                  )}
                </div>
              )}

              {studyTab === 'discuss' && (
                <BookDiscussionPanel
                  bookId={bookId}
                  bookTitle={activeMeta?.title || bookSummary?.title || 'الكتاب'}
                  stationNum={currentStationNum}
                  stationRangeLabel={`ص ${stationRangeText}`}
                />
              )}

              {studyTab === 'search' && (
                <div className="stack" style={{ gap: 10 }}>
                  <form onSubmit={handleRunSearch} className="row-wrap" style={{ gap: 6 }}>
                    <input
                      ref={searchInputRef}
                      type="search"
                      className="input"
                      style={{ flex: 1 }}
                      placeholder="ابحث داخل الكتاب (بدون تشكيل)…"
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary" disabled={searching}>
                      {searching ? '…' : 'بحث'}
                    </button>
                  </form>
                  {searchHits.map((hit, idx) => {
                    const hitPrinted = getValidPrintedLabel(activeMeta, hit.page);
                    return (
                      <article key={idx} className="card-soft stack" style={{ gap: 6, padding: 12 }}>
                        <div className="row-between">
                          <span style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--brand)' }}>
                            ص {toArNum(hitPrinted || hit.page)}
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                            onClick={() => {
                              goToPage(hit.page, false);
                              if (window.innerWidth < 1080) setStudyOpen(false);
                            }}
                          >
                            انتقل للصفحة
                          </button>
                        </div>
                        <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.75, color: 'var(--ink-2)' }}>
                          {renderHighlightedSnippet(hit.snippet, searchQ)}
                        </p>
                      </article>
                    );
                  })}
                  {!searching && searchQ.length >= 2 && searchHits.length === 0 && (
                    <p className="muted">لا توجد نتائج مطابقة لهذا البحث.</p>
                  )}
                </div>
              )}

              {studyTab === 'terms' && (
                <div className="stack" style={{ gap: 10 }}>
                  {bookTerms.length === 0 ? (
                    <p className="muted">حدّد أي مصطلح في النص واختر «اقتناص مصطلح» لإضافته لبطاقات التثبيت المتباعد.</p>
                  ) : (
                    bookTerms.map((t) => (
                      <div key={t.id} className="card-soft" style={{ padding: 12 }}>
                        <div className="row-between">
                          <strong>{t.term}</strong>
                          {t.root && <span className="pill">{t.root}</span>}
                        </div>
                        <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>{t.definition}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Focus Mode Slim Bottom Progress Line + Whisper Footer */}
      <div className="focus-progress-line" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
      {focusMode && (
        <>
          <div className="focus-whisper">
            <span>ص {toArNum(page)} من {toArNum(totalPages)} · {toArNum(pct)}٪</span>
            <span>باقي في الفصل: {formatMinutesAr(remainingMinutes.chapter)}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="إظهار أدوات القراءة"
            onClick={() => setFocusMode(false)}
            style={{ position: 'fixed', top: 14, insetInlineEnd: 14, zIndex: 55, opacity: 0.72 }}
          >
            <Minimize2 size={18} />
          </button>
        </>
      )}

      {/* Selection Floating Action Sheet (Instant Word Meaning / Highlight / Term / Poster) */}
      {selectedQuote && (
        <div className="sel-bar" role="dialog" aria-modal="false" aria-label="معنى الكلمة أو حفظ فائدة">
          <div className="row-between">
            <div className="chip-row" style={{ gap: 6 }}>
              <button
                type="button"
                className={`chip${captureMode === 'define' ? ' active' : ''}`}
                style={{ minHeight: 36, fontSize: 12.5 }}
                onClick={() => setCaptureMode('define')}
              >
                <BookA size={14} /> معنى الكلمة
              </button>
              <button
                type="button"
                className={`chip${captureMode === 'highlight' ? ' active' : ''}`}
                style={{ minHeight: 36, fontSize: 12.5 }}
                onClick={() => setCaptureMode('highlight')}
              >
                <Highlighter size={14} /> تظليل وفائدة
              </button>
              <button
                type="button"
                className={`chip${captureMode === 'term' ? ' active' : ''}`}
                style={{ minHeight: 36, fontSize: 12.5 }}
                onClick={() => setCaptureMode('term')}
              >
                <BookmarkPlus size={14} /> حفظ كمصطلح
              </button>
              <button
                type="button"
                className="chip"
                style={{ minHeight: 36, fontSize: 12.5 }}
                onClick={() => { setPosterQuote(selectedQuote); setSelectedQuote(''); }}
              >
                <ImageIcon size={14} /> بطاقة صورة
              </button>
            </div>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 36, height: 36, minWidth: 36, minHeight: 36 }}
              onClick={() => { setSelectedQuote(''); setWordDef(null); }}
              aria-label="إغلاق"
            >
              <X size={16} />
            </button>
          </div>

          {captureMode === 'define' ? (
            <div className="stack" style={{ gap: 10 }}>
              {defLoading ? (
                <div className="card-soft" style={{ padding: '14px 12px', textAlign: 'center', fontSize: 14 }}>
                  جارٍ البحث عن معنى «{selectedQuote.split(/\s+/).slice(0, 3).join(' ')}» في المعجم…
                </div>
              ) : wordDef?.found ? (
                <div className="card-soft stack" style={{ gap: 8, padding: '12px 14px', borderColor: 'var(--brand)' }}>
                  <div className="row-between" style={{ gap: 8 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <strong style={{ fontFamily: 'var(--font-book)', fontSize: 22, color: 'var(--brand)' }}>
                        {wordDef.word}
                      </strong>
                      {wordDef.root && <span className="pill pill-accent">الجذر: {wordDef.root}</span>}
                      {wordDef.field && <span className="pill">{wordDef.field}</span>}
                    </div>
                    <span className="muted" style={{ fontSize: 11.5 }}>{wordDef.source}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.85, color: 'var(--ink)' }}>
                    {wordDef.meaning}
                  </p>
                  {wordDef.nuance && (
                    <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.7 }}>
                      <strong style={{ color: 'var(--accent)' }}>فائدة سياقية: </strong>
                      {wordDef.nuance}
                    </p>
                  )}
                  {wordDef.trap && (
                    <div className="musharrih-trap">
                      <AlertTriangle size={14} aria-hidden="true" /> <strong>فخّ التلبيس: </strong>{wordDef.trap}
                    </div>
                  )}
                  <div className="row-wrap" style={{ gap: 8, paddingTop: 4 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ minHeight: 40, fontSize: 13 }}
                      onClick={() => void handleQuickSaveWordDef()}
                    >
                      <BookmarkPlus size={15} /> احفظها في بطاقات التثبيت
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 40, fontSize: 12.5 }}
                      onClick={() => setCaptureMode('term')}
                    >
                      عدّل الشرح قبل الحفظ
                    </button>
                  </div>
                  <div className="row-wrap muted" style={{ gap: 12, fontSize: 12 }}>
                    <a href={wordDef.almaanyUrl} target="_blank" rel="noopener noreferrer" className="dict-ext-link">
                      استزادة في معجم المعاني <ExternalLink size={12} />
                    </a>
                    <a href={wordDef.riyadhDictUrl} target="_blank" rel="noopener noreferrer" className="dict-ext-link">
                      معجم الرياض <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="card-soft stack" style={{ gap: 10, padding: '12px 14px' }}>
                  <div>
                    <strong style={{ fontFamily: 'var(--font-book)', fontSize: 20 }}>
                      «{selectedQuote.split(/\s+/).slice(0, 3).join(' ')}»
                    </strong>
                    <p className="muted" style={{ margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.7 }}>
                      لم نجد تعريفًا مباشرًا جاهزًا لهذه الكلمة الآن — يمكنك الاطلاع على معناها الكامل بضغطة واحدة في المعاجم العربية المعتمدة:
                    </p>
                  </div>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    <a
                      href={wordDef?.almaanyUrl || `https://www.almaany.com/ar/dict/ar-ar/${encodeURIComponent(selectedQuote.split(/\s+/).slice(0, 3).join(' '))}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary"
                      style={{ minHeight: 40, fontSize: 13 }}
                    >
                      افتح في معجم المعاني <ExternalLink size={14} />
                    </a>
                    <a
                      href={wordDef?.riyadhDictUrl || `https://dictionary.ksaa.gov.sa/search/${encodeURIComponent(selectedQuote.split(/\s+/).slice(0, 3).join(' '))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary"
                      style={{ minHeight: 40, fontSize: 13 }}
                    >
                      معجم الرياض <ExternalLink size={14} />
                    </a>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ minHeight: 40, fontSize: 12.5 }}
                      onClick={() => setCaptureMode('term')}
                    >
                      أضف شرحك الخاص
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : captureMode === 'highlight' ? (
            <div className="stack" style={{ gap: 8 }}>
              <div className="card-soft" style={{ padding: '8px 10px', fontFamily: 'var(--font-book)', fontSize: 15.5, maxHeight: 74, overflowY: 'auto' }}>
                «{selectedQuote}»
              </div>
              <div className="row-wrap" style={{ gap: 6 }}>
                {([['benefit', 'فائدة'], ['principle', 'قاعدة'], ['question', 'سؤال'], ['quote', 'اقتباس']] as [HighlightKind, string][]).map(([k, lbl]) => (
                  <button key={k} type="button" className={`chip${hlKind === k ? ' active' : ''}`} style={{ minHeight: 34, fontSize: 12, padding: '0 10px' }} onClick={() => setHlKind(k)}>
                    {lbl}
                  </button>
                ))}
                {(['gold', 'emerald', 'sky', 'rose'] as HighlightColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`لون ${c}`}
                    onClick={() => setHlColor(c)}
                    style={{
                      width: 28, height: 28, borderRadius: '50%', cursor: 'pointer',
                      border: hlColor === c ? '2px solid var(--ink)' : '1px solid var(--border-strong)',
                      background: c === 'gold' ? '#E5B842' : c === 'emerald' ? '#209E6B' : c === 'sky' ? '#3898EC' : '#D94F70',
                    }}
                  />
                ))}
              </div>
              <input className="input" placeholder="ملاحظتك أو ربطك الشخصي (اختياري)…" value={hlNote} onChange={(e) => setHlNote(e.target.value)} />
              <div className="row-wrap" style={{ gap: 8 }}>
                <input className="input" style={{ flex: 1 }} placeholder="مفهوم أو جذر للربط (مثل: العقل، الخلاف)…" value={hlTag} onChange={(e) => setHlTag(e.target.value)} />
                <button type="button" className="btn btn-primary" onClick={() => void handleSaveCapture()}>
                  احفظ الفائدة
                </button>
              </div>
            </div>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              <div className="card-soft" style={{ padding: '8px 10px', fontFamily: 'var(--font-book)', fontSize: 15.5, maxHeight: 64, overflowY: 'auto' }}>
                «{selectedQuote}»
              </div>
              <input className="input" placeholder="الجذر اللغوي أو الحقل (اختياري، مثل: ع-ق-ل)…" value={termRoot} onChange={(e) => setTermRoot(e.target.value)} />
              <textarea className="textarea" style={{ minHeight: 68 }} placeholder="معنى المصطلح أو تعريفه بأسلوبك…" value={termDef} onChange={(e) => setTermDef(e.target.value)} />
              <button type="button" className="btn btn-primary" onClick={() => void handleSaveCapture()}>
                أضف لبطاقات التثبيت المتباعد
              </button>
            </div>
          )}
        </div>
      )}

      {/* Typography & Comfort Preferences Modal (Aa) */}
      {prefsOpen && (
        <NativeModal titleId="reader-prefs-dialog-title" maxWidth={540} onClose={() => setPrefsOpen(false)}>
          <div className="native-dialog-body stack">
            <div className="row-between">
              <h2 id="reader-prefs-dialog-title" className="h2" style={{ margin: 0 }}>إعدادات القراءة والمظهر</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setPrefsOpen(false)}>إغلاق</button>
            </div>

            <div>
              <div className="muted" style={{ marginBottom: 6 }}>المظهر</div>
              <div className="chip-row">
                {([['day', 'رقّ نقي'], ['sepia', 'ورق عتيق'], ['night', 'زمرد ليلي'], ['oled', 'أسود ليلي']] as [ThemeId, string][]).map(([id, label]) => (
                  <button key={id} type="button" className={`chip${effectivePrefs.theme === id ? ' active' : ''}`} onClick={() => void updatePreferences({ theme: id })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="muted" style={{ marginBottom: 6 }}>التشكيل</div>
              <div className="chip-row">
                {([['full', 'كامل'], ['soft', 'خفيف'], ['none', 'بدون']] as [TashkeelMode, string][]).map(([id, label]) => (
                  <button key={id} type="button" className={`chip${tashkeelMode === id ? ' active' : ''}`} onClick={() => changeTashkeelMode(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {bookBookmarks.length > 0 && (
              <div>
                <div className="muted" style={{ marginBottom: 6 }}>علاماتي في هذا الكتاب</div>
                <div className="chip-row">
                  {bookBookmarks.map((p) => {
                    const pLbl = formatPageLabel(p);
                    return (
                      <button key={p} type="button" className="chip" onClick={() => { goToPage(p); setPrefsOpen(false); }}>
                        ص {toArNum(p)}{pLbl !== String(p) ? ` (ترقيم الكتاب ${toArNum(pLbl)})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="muted" style={{ marginBottom: 6 }}>الخط العربي</div>
              <div className="chip-row">
                {([['amiri', 'أميري تراثي'], ['naskh', 'نسخ حديث'], ['cairo', 'قاهرة عصري']] as [ReaderFontId, string][]).map(([id, label]) => (
                  <button key={id} type="button" className={`chip${effectivePrefs.readerFont === id ? ' active' : ''}`} onClick={() => void updatePreferences({ readerFont: id })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="row-between" style={{ marginBottom: 4 }}>
                <span className="muted">حجم خط المتن</span>
                <strong>{toArNum(effectivePrefs.readerSize)}</strong>
              </div>
              <input
                type="range"
                min={16}
                max={32}
                value={effectivePrefs.readerSize}
                style={{ width: '100%' }}
                onChange={(e) => void updatePreferences({ readerSize: Number(e.target.value) })}
              />
            </div>

            <div>
              <div className="muted" style={{ marginBottom: 6 }}>تباعد الأسطر</div>
              <div className="chip-row">
                {([[1.75, 'مضغوط'], [2.05, 'متوازن'], [2.3, 'فسيح']] as [number, string][]).map(([val, lbl]) => (
                  <button key={val} type="button" className={`chip${Math.abs(effectivePrefs.readerLineHeight - val) < 0.05 ? ' active' : ''}`} onClick={() => void updatePreferences({ readerLineHeight: val })}>
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="muted" style={{ marginBottom: 6 }}>حجم الحواشي</div>
              <div className="chip-row">
                {([[0.74, 'صغيرة'], [0.84, 'متوازنة'], [0.95, 'واضحة']] as [number, string][]).map(([val, lbl]) => (
                  <button key={val} type="button" className={`chip${Math.abs(effectivePrefs.readerFnScale - val) < 0.03 ? ' active' : ''}`} onClick={() => void updatePreferences({ readerFnScale: val })}>
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="card-soft row-between">
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>سرعتك المقدّرة: {toArNum(effectivePrefs.readingWpm)} كلمة/دقيقة</div>
                <div className="muted" style={{ fontSize: 12 }}>تتكيّف تلقائيًا مع قراءتك لحساب وقت الفصل والمحطة بدقة.</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 38, fontSize: 13 }}
                onClick={() => {
                  changeTashkeelMode('full');
                  void resetReaderPreferences();
                  showToast('تمت إعادة إعدادات القراءة والمظهر للوضع الافتراضي');
                }}
              >
                <RotateCcw size={14} /> إعادة للافتراضي
              </button>
            </div>
          </div>
        </NativeModal>
      )}

      {/* Station Comprehension Gate Modal */}
      {stationModalOpen && (
        <NativeModal titleId="reader-station-dialog-title" maxWidth={560} onClose={() => setStationModalOpen(false)}>
          <form className="native-dialog-body stack" noValidate onSubmit={handleSaveStation}>
            <div className="row-between">
              <div>
                <span className="pill pill-brand">بوابة الفهم النشط</span>
                <h2 id="reader-station-dialog-title" className="h2" style={{ margin: '6px 0 0' }}>
                  خلاصة المحطة {toArNum(currentStationNum)} (ص {stationRangeText})
                </h2>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => setStationModalOpen(false)}>إغلاق</button>
            </div>

            {!user && (
              <div className="card-soft row-between" style={{ borderColor: 'var(--accent)', padding: '10px 12px' }}>
                <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>لحفظ خلاصات المحطات في خزانتك السحابية سجّل دخولك أو أنشئ حسابًا مجانيًا أولًا.</span>
                <button type="button" className="btn btn-secondary" style={{ minHeight: 36, fontSize: 12.5 }} onClick={() => { setStationModalOpen(false); openAuthModal('signin'); }}>
                  تسجيل الدخول
                </button>
              </div>
            )}

            <div className="chip-row">
              {([
                ['core_idea', 'فكرة محورية'],
                ['question', 'سؤال إشكالي'],
                ['connection', 'ربط بكتاب آخر'],
                ['application', 'تطبيق عملي'],
              ] as [ReflectionType, string][]).map(([t, lbl]) => (
                <button key={t} type="button" className={`chip${reflectionType === t ? ' active' : ''}`} onClick={() => setReflectionType(t)}>
                  {lbl}
                </button>
              ))}
            </div>

            <textarea
              className="textarea"
              placeholder="لخّص بأسلوبك أهم ما استوعبته وما الأثر العملي الذي خرجتَ به من هذه المحطة (١٠ أحرف على الأقل)…"
              value={reflectionText}
              onChange={(e) => { setReflectionText(e.target.value); if (stationError) setStationError(''); }}
            />

            {stationError && (
              <div role="alert" style={{ color: 'var(--danger)', fontSize: 13.5, fontWeight: 600 }}>
                {stationError}
              </div>
            )}

            <div className="row-wrap" style={{ gap: 8 }}>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                <BookOpen size={17} />
                حفظ خلاصة المحطة في خزانتك
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setStationModalOpen(false);
                  setQuizScope('station');
                }}
              >
                <HelpCircle size={16} /> اختبر فهمك للمحطة
              </button>
            </div>
          </form>
        </NativeModal>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <NativeModal titleId="reader-shortcuts-dialog-title" maxWidth={480} onClose={() => setShortcutsOpen(false)}>
          <div className="native-dialog-body stack">
            <div className="row-between">
              <h2 id="reader-shortcuts-dialog-title" className="h2" style={{ margin: 0 }}>اختصارات القارئ</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setShortcutsOpen(false)}>إغلاق</button>
            </div>
            <p className="muted" style={{ margin: 0 }}>تعمل مباشرة على لوحة المفاتيح سواء كانت بالعربية أو الإنجليزية.</p>
            <div className="stack" style={{ gap: 8 }}>
              {[
                ['الصفحة التالية', '←'],
                ['الصفحة السابقة', '→'],
                ['وضع التركيز الغامر', 'F'],
                ['عمود الدراسة والفهرس', 'I'],
                ['بحث داخل الكتاب', '/'],
                ['لوحة الخط والمظهر', 'A'],
                ['علامة على الصفحة', 'B'],
                ['تكبير / تصغير الخط', '+ / -'],
                ['إغلاق أي نافذة أو لوحة', 'Esc'],
              ].map(([label, key]) => (
                <div key={label} className="card-soft row-between" style={{ padding: '8px 12px' }}>
                  <span>{label}</span>
                  <kbd className="kbd">{key}</kbd>
                </div>
              ))}
            </div>
          </div>
        </NativeModal>
      )}

      {posterQuote && (
        <QuotePosterModal
          quote={posterQuote}
          bookTitle={meta?.title || bookSummary?.title || 'كتاب في جِذر'}
          author={meta?.author || bookSummary?.author}
          printedPage={printedLabel}
          onClose={() => setPosterQuote(null)}
        />
      )}

      {quizScope && (
        <QuizModal
          bookId={bookId}
          bookTitle={meta?.title || bookSummary?.title || 'كتاب في جِذر'}
          author={meta?.author || bookSummary?.author || 'فريق جِذر'}
          pathTitle={bookPathTitle}
          scope={quizScope}
          stationNum={currentStationNum}
          onClose={() => setQuizScope(null)}
        />
      )}

      {certOpen && bookExamResult && (
        <CertificateModal
          readerDefaultName={user?.displayName || 'قارئ جِذر'}
          bookTitle={meta?.title || bookSummary?.title || 'كتاب في جِذر'}
          author={meta?.author || bookSummary?.author || 'فريق جِذر'}
          pathTitle={bookPathTitle}
          score={bookExamResult.score}
          total={bookExamResult.total}
          completedAt={bookExamResult.updatedAt}
          onClose={() => setCertOpen(false)}
        />
      )}
    </div>
  );
}
