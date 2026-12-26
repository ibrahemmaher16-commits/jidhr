import { auth } from '../firebase';
import type {
  BookChunk,
  BookMeta,
  CatalogResponse,
  GlobalSearchHit,
  MusharrihTerm,
  SearchHit,
  WordDefinition,
} from '../types';

const metaCache = new Map<string, BookMeta>();
const chunkCache = new Map<string, BookChunk>();
const defineCache = new Map<string, WordDefinition>();
let musharrihCache: MusharrihTerm[] | null = null;

export async function fetchCatalog(): Promise<CatalogResponse> {
  const res = await fetch('/api/catalog');
  if (!res.ok) throw new Error('تعذر تحميل فهرس المسارات والكتب.');
  return res.json();
}

export async function fetchBookMeta(bookId: string): Promise<BookMeta> {
  const hit = metaCache.get(bookId);
  if (hit) return hit;
  const res = await fetch(`/api/books/${encodeURIComponent(bookId)}/meta`);
  if (!res.ok) throw new Error('تعذر تحميل بيانات الكتاب.');
  const data: BookMeta = await res.json();
  metaCache.set(bookId, data);
  return data;
}

export async function fetchBookChunk(bookId: string, chunkIndex: number): Promise<BookChunk> {
  const key = `${bookId}:${chunkIndex}`;
  const hit = chunkCache.get(key);
  if (hit) return hit;
  const res = await fetch(`/api/books/${encodeURIComponent(bookId)}/chunks/${chunkIndex}`);
  if (!res.ok) throw new Error('تعذر تحميل صفحات الكتاب.');
  const data: BookChunk = await res.json();
  chunkCache.set(key, data);
  // Keep memory footprint lean even during marathon reading sessions
  if (chunkCache.size > 24) {
    const firstKey = chunkCache.keys().next().value;
    if (firstKey) chunkCache.delete(firstKey);
  }
  return data;
}

export function prefetchBookChunk(bookId: string, chunkIndex: number, maxChunks: number): void {
  if (chunkIndex < 0 || chunkIndex >= maxChunks) return;
  const key = `${bookId}:${chunkIndex}`;
  if (chunkCache.has(key)) return;
  void fetchBookChunk(bookId, chunkIndex).catch(() => {});
}

export async function searchBookOnline(bookId: string, query: string): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const res = await fetch(`/api/books/${encodeURIComponent(bookId)}/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.hits) ? data.hits : [];
}

export async function searchAllBooksOnline(query: string): Promise<GlobalSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.hits) ? data.hits : [];
}

export async function fetchMusharrihTerms(): Promise<MusharrihTerm[]> {
  if (musharrihCache) return musharrihCache;
  const res = await fetch('/api/musharrih');
  if (!res.ok) return [];
  const data = await res.json();
  const list: MusharrihTerm[] = Array.isArray(data.terms) ? data.terms : [];
  musharrihCache = list;
  return list;
}

export async function defineArabicWord(word: string): Promise<WordDefinition> {
  const clean = word.trim().slice(0, 80);
  const cacheKey = clean.toLowerCase();
  const cached = defineCache.get(cacheKey);
  if (cached) return cached;
  const res = await fetch(`/api/define?word=${encodeURIComponent(clean)}`);
  if (!res.ok) {
    return {
      found: false,
      query: clean,
      word: clean,
      meaning: '',
      source: 'معجم جِذر',
      almaanyUrl: `https://www.almaany.com/ar/dict/ar-ar/${encodeURIComponent(clean)}/`,
      riyadhDictUrl: `https://dictionary.ksaa.gov.sa/search/${encodeURIComponent(clean)}`,
    };
  }
  const data: WordDefinition = await res.json();
  defineCache.set(cacheKey, data);
  if (defineCache.size > 200) {
    const first = defineCache.keys().next().value;
    if (first) defineCache.delete(first);
  }
  return data;
}

export async function publishDynamicBook(payload: {
  title: string;
  author: string;
  pathId: string;
  level: string;
  summary: string;
  whyOrder: string;
  stationInterval: number;
  content: string;
}): Promise<{ ok: boolean; book?: unknown; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'يلزم تسجيل الدخول أولًا.' };
  const token = await user.getIdToken();
  const res = await fetch('/api/admin/books', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) return { ok: false, error: data.error || 'تعذر نشر الكتاب.' };
  return { ok: true, book: data.book };
}

export interface StationQuizPayload {
  bookId: string;
  bookTitle: string;
  stationNum: number;
  fromPage: number;
  toPage: number;
  printedFrom: string;
  printedTo: string;
  questions: {
    id: string;
    prompt: string;
    options: [string, string, string, string];
    correctIndex: 0 | 1 | 2 | 3;
    explanation: string;
  }[];
}

const stationQuizCache = new Map<string, StationQuizPayload>();

export async function fetchStationQuiz(bookId: string, stationNum: number): Promise<StationQuizPayload | null> {
  const key = `${bookId}_s${stationNum}`;
  const cached = stationQuizCache.get(key);
  if (cached) return cached;
  try {
    const res = await fetch(`/api/books/${encodeURIComponent(bookId)}/station-quiz?station=${stationNum}`);
    if (!res.ok) return null;
    const data: StationQuizPayload = await res.json();
    if (Array.isArray(data.questions) && data.questions.length > 0) {
      stationQuizCache.set(key, data);
      return data;
    }
    return null;
  } catch {
    return null;
  }
}



