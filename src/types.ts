export type ThemeId = 'day' | 'sepia' | 'night' | 'oled';
export type ReaderFontId = 'amiri' | 'naskh' | 'cairo';
export type ReaderMode = 'pages' | 'scroll';
export type HighlightKind = 'benefit' | 'principle' | 'question' | 'quote';
export type HighlightColor = 'gold' | 'emerald' | 'sky' | 'rose';
export type ReflectionType = 'core_idea' | 'question' | 'connection' | 'application';
export type SrsState = 'new' | 'learning' | 'mastered';

export interface PathItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  level: string;
  accent: string;
  order: number;
  estimatedWeeks: number;
  description: string;
  whoIsItFor?: string;
  skillBuilt?: string;
  sequenceRationale?: string;
  masteryOutcome?: string;
  bookIds: string[];
}

export interface BookSummary {
  id: string;
  slug: string;
  title: string;
  author: string;
  cover: string;
  pathId: string;
  orderInPath: number;
  level: string;
  summary: string;
  whyOrder: string;
  pageCount: number;
  chapterCount: number;
  stationInterval: number;
  totalChars: number;
  estMinutes: number;
  chunkSize: number;
  chunkCount: number;
  isDynamic?: boolean;
  isPoetry?: boolean;
}

export interface PlanTemplate {
  id: string;
  title: string;
  dailyMinutes: number;
  dailyPages: number;
  description: string;
}

export interface CatalogResponse {
  version: number;
  paths: PathItem[];
  books: BookSummary[];
  plans: PlanTemplate[];
}

export interface ChapterItem {
  title: string;
  from: number;
  to: number;
}

export interface BookMeta {
  id: string;
  slug: string;
  title: string;
  author: string;
  cover: string;
  pathId: string;
  level: string;
  pageCount: number;
  chunkSize: number;
  chunkCount: number;
  stationInterval: number;
  totalChars: number;
  estMinutes: number;
  chapters: ChapterItem[];
  pageLabels: (string | number)[];
  printedRange: (string | number)[];
  charCounts: number[];
  isPoetry?: boolean;
}

export interface BookChunk {
  bookId: string;
  chunkIndex: number;
  fromPage: number;
  toPage: number;
  pages: string[];
}

export interface SearchHit {
  page: number;
  printedPage: string;
  snippet: string;
}

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email: string;
  planTier: 'free' | 'pro';
  activePathId: string;
  activeCustomPlanId?: string;
  dailyMinutes: number;
  dailyPages: number;
  theme: ThemeId;
  readingWpm: number;
  readingWpmSamples: number;
  readerFont: ReaderFontId;
  readerSize: number;
  readerLineHeight: number;
  readerFnScale: number;
  readerMode: ReaderMode;
  streakDays: number;
  lastReadDate: string;
  lastBookId: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReadingProgress {
  id?: string;
  ownerId: string;
  bookId: string;
  currentPage: number;
  totalPages: number;
  scrollRatio?: number;
  status: 'reading' | 'completed';
  minutesSpent: number;
  pagesReadToday: number;
  lastReadDay: string;
  updatedAt: number;
}

export interface HighlightItem {
  id: string;
  ownerId: string;
  bookId: string;
  bookTitle: string;
  page: number;
  printedPage: string;
  quote: string;
  note: string;
  kind: HighlightKind;
  color: HighlightColor;
  conceptTag: string;
  createdAt: number;
  updatedAt: number;
}

export interface TermCard {
  id: string;
  ownerId: string;
  term: string;
  root: string;
  definition: string;
  excerpt: string;
  bookId: string;
  bookTitle: string;
  page: number;
  srsState: SrsState;
  srsDueAt: number;
  srsIntervalDays: number;
  srsEase: number;
  srsReps: number;
  createdAt: number;
  updatedAt: number;
}

export interface StationReflection {
  id: string;
  ownerId: string;
  bookId: string;
  bookTitle: string;
  stationNum: number;
  fromPage: number;
  toPage: number;
  reflectionType: ReflectionType;
  summary: string;
  createdAt: number;
  updatedAt: number;
}

export interface CustomPlan {
  id: string;
  ownerId: string;
  title: string;
  goal: string;
  bookIds: string[];
  dailyMinutes: number;
  isPublic: boolean;
  createdAt: number;
  updatedAt: number;
}

export type CircleNoteKind = 'benefit' | 'question' | 'agreement';

export interface ReadingCircle {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  bookId: string;
  bookTitle: string;
  stationNum: number;
  inviteCode: string;
  memberIds: string[];
  isOpen: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CircleNote {
  id: string;
  circleId: string;
  ownerId: string;
  authorName: string;
  kind: CircleNoteKind;
  body: string;
  createdAt: number;
}

export type QuizScope = 'station' | 'book';

export interface QuizResult {
  id: string;
  ownerId: string;
  bookId: string;
  bookTitle: string;
  scope: QuizScope;
  stationNum: number;
  score: number;
  total: number;
  passed: boolean;
  attempts: number;
  createdAt: number;
  updatedAt: number;
}

export interface WordDefinition {
  found: boolean;
  query: string;
  word: string;
  root?: string;
  field?: string;
  meaning: string;
  nuance?: string;
  trap?: string;
  source: string;
  almaanyUrl: string;
  riyadhDictUrl: string;
}

export interface MusharrihTerm {
  id: string;
  kind: 'contemporary' | 'book_term';
  term: string;
  root: string;
  meaning: string;
  trap: string;
  alternative?: string;
  history?: string;
  refLabel?: string;
  bookId?: string;
  page?: number;
  quote?: string;
}

export interface GlobalSearchHit {
  bookId: string;
  bookTitle: string;
  author: string;
  page: number;
  printedPage: string;
  snippet: string;
}

export type TashkeelMode = 'full' | 'soft' | 'none';

export type DiscussionKind = 'insight' | 'question' | 'reflection';

export interface BookDiscussionPost {
  id: string;
  ownerId: string;
  authorName: string;
  bookId: string;
  bookTitle: string;
  stationNum: number; // 0 = general book discussion, >= 1 = specific station
  kind: DiscussionKind;
  body: string;
  circleInviteCode?: string;
  createdAt: number;
}

export type MoodState = 'distracted' | 'heavy' | 'calm' | 'curious';




