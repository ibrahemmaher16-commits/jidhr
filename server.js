import express from 'express';
import compression from 'compression';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp as initializeAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore as getAdminFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OWNER_EMAIL = 'ibrahemmaher16@gmail.com';
const SAFE_ID_RE = /^[A-Za-z0-9_-]{2,64}$/;
const CHUNK_SIZE = 15;

// Load Firebase project config for Admin SDK
const fbCfgPath = path.join(__dirname, 'firebase-applet-config.json');
const fbConfig = fs.existsSync(fbCfgPath)
  ? JSON.parse(fs.readFileSync(fbCfgPath, 'utf8'))
  : { projectId: process.env.GOOGLE_CLOUD_PROJECT || 'hip-bot-1vg3r', firestoreDatabaseId: 'jidhr-db' };

let adminAuth = null;
let adminDb = null;
try {
  const adminApp = getAdminApps().length
    ? getAdminApps()[0]
    : initializeAdminApp({ projectId: fbConfig.projectId });
  adminAuth = getAdminAuth(adminApp);
  adminDb = getAdminFirestore(adminApp, fbConfig.firestoreDatabaseId || 'jidhr-db');
} catch (err) {
  console.warn('Firebase Admin init warning:', err instanceof Error ? err.message : String(err));
}

const DATA_DIR = path.join(__dirname, 'data');
const DIST_DIR = path.join(__dirname, 'dist');
const STATIC_CATALOG_PATH = path.join(DATA_DIR, 'catalog.json');
const staticCatalog = JSON.parse(fs.readFileSync(STATIC_CATALOG_PATH, 'utf8'));

// Lightweight in-memory TTL cache for dynamic Firestore books so catalog stays ultra-fast
let dynamicBooksCache = { at: 0, items: [] };
const CACHE_TTL_MS = 30_000;

async function getDynamicBooks() {
  if (!adminDb) return [];
  const now = Date.now();
  if (now - dynamicBooksCache.at < CACHE_TTL_MS) return dynamicBooksCache.items;
  try {
    const snap = await adminDb.collection('catalogBooks').orderBy('createdAt', 'desc').limit(200).get();
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id, isDynamic: true }));
    dynamicBooksCache = { at: now, items };
    return items;
  } catch (err) {
    console.warn('Dynamic catalog fetch fallback:', err instanceof Error ? err.message : String(err));
    return dynamicBooksCache.items;
  }
}

function normalizeArabic(text) {
  return String(text || '')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// Lightweight sliding-window rate limiter per IP (protects against abuse/scraping)
const rateBuckets = new Map();
function rateLimit(maxReqs, windowMs) {
  return (req, res, next) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
    const key = `${ip}:${req.route?.path || req.path}:${maxReqs}`;
    const now = Date.now();
    let entry = rateBuckets.get(key);
    if (!entry || now - entry.start > windowMs) {
      entry = { start: now, count: 1 };
      rateBuckets.set(key, entry);
      if (rateBuckets.size > 5000) rateBuckets.clear();
    } else {
      entry.count += 1;
    }
    if (entry.count > maxReqs) {
      return res.status(429).json({ error: 'طلبات كثيرة في وقت قصير، يرجى المحاولة بعد قليل.' });
    }
    return next();
  };
}

// Verify Firebase ID Token cryptographically for protected endpoints
async function requireVerifiedUser(req, res, next) {
  if (!adminAuth) return res.status(503).json({ error: 'خدمة التحقق غير متاحة حاليًا.' });
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'يلزم تسجيل الدخول أولًا.' });
  }
  const token = header.slice(7).trim();
  if (!token) return res.status(401).json({ error: 'رمز دخول غير صالح.' });
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'انتهت جلسة الدخول أو الرمز غير صالح.' });
  }
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression());
app.use(express.json({ limit: '2mb' }));

// Enterprise HTTP Security Headers (XSS, clickjacking, MIME sniffing, referrer leak protection)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "img-src 'self' data: https://*.googleusercontent.com https://lh3.googleusercontent.com",
      "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com wss://*.firebaseio.com",
      "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
      "object-src 'none'",
      "base-uri 'self'"
    ].join('; ')
  );
  next();
});

// 1. Lightweight Catalog API (~12 KB + dynamic Firestore books metadata — ZERO book text downloaded!)
app.get('/api/catalog', rateLimit(120, 60_000), async (_req, res) => {
  try {
    const dynBooks = await getDynamicBooks();
    const existingIds = new Set(staticCatalog.books.map((b) => b.id));
    const mergedBooks = [
      ...staticCatalog.books,
      ...dynBooks.filter((b) => !existingIds.has(b.id)).map((b) => ({
        id: b.id,
        slug: b.slug || b.id.toLowerCase(),
        title: b.title,
        author: b.author,
        cover: b.cover || '/covers/b14-hath.webp',
        pathId: b.pathId || 'P1',
        orderInPath: 99,
        level: b.level || 'تأسيسي',
        summary: b.summary || '',
        whyOrder: b.whyOrder || 'كتاب مضاف حديثًا لإثراء المسار.',
        pageCount: Number(b.pageCount) || 1,
        chapterCount: Number(b.chapterCount) || 1,
        stationInterval: Number(b.stationInterval) || 15,
        totalChars: Number(b.totalChars) || 0,
        estMinutes: Number(b.estMinutes) || 15,
        chunkSize: Number(b.chunkSize) || CHUNK_SIZE,
        chunkCount: Number(b.chunkCount) || 1,
        isDynamic: true
      }))
    ];
    // Attach dynamic book IDs to their paths cleanly
    const mergedPaths = staticCatalog.paths.map((p) => {
      const extraIds = dynBooks.filter((b) => b.pathId === p.id && !p.bookIds.includes(b.id)).map((b) => b.id);
      return extraIds.length ? { ...p, bookIds: [...p.bookIds, ...extraIds] } : p;
    });
    res.setHeader('Cache-Control', 'public, max-age=30');
    return res.json({
      version: staticCatalog.version,
      paths: mergedPaths,
      books: mergedBooks,
      plans: staticCatalog.plans
    });
  } catch (err) {
    return res.status(500).json({ error: 'تعذر تحميل فهرس الكتب.' });
  }
});

// 2. Book Metadata API (TOC + page labels + chunkCount ONLY, ~4 KB)
app.get('/api/books/:bookId/meta', rateLimit(120, 60_000), async (req, res) => {
  const { bookId } = req.params;
  if (!SAFE_ID_RE.test(bookId)) return res.status(400).json({ error: 'معرّف كتاب غير صالح.' });

  const localMeta = path.join(DATA_DIR, 'books', bookId, 'meta.json');
  if (fs.existsSync(localMeta)) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.type('application/json').sendFile(localMeta);
  }

  if (adminDb) {
    try {
      const snap = await adminDb.collection('catalogBooks').doc(bookId).get();
      if (snap.exists) {
        const d = snap.data();
        res.setHeader('Cache-Control', 'public, max-age=300');
        return res.json({
          id: snap.id,
          slug: d.slug || snap.id,
          title: d.title,
          author: d.author,
          cover: d.cover || '/covers/b14-hath.webp',
          pathId: d.pathId || 'P1',
          level: d.level || 'تأسيسي',
          pageCount: d.pageCount,
          chunkSize: d.chunkSize || CHUNK_SIZE,
          chunkCount: d.chunkCount || 1,
          stationInterval: d.stationInterval || 15,
          totalChars: d.totalChars || 0,
          estMinutes: d.estMinutes || 15,
          chapters: d.chapters || [],
          pageLabels: [],
          printedRange: [],
          charCounts: []
        });
      }
    } catch (err) {
      console.warn('Firestore book meta error:', err instanceof Error ? err.message : String(err));
    }
  }
  return res.status(404).json({ error: 'الكتاب غير موجود.' });
});

// 3. On-Demand Chunked Book Streaming API (ONLY 15 pages / ~22 KB per request!)
app.get('/api/books/:bookId/chunks/:chunkIndex', rateLimit(240, 60_000), async (req, res) => {
  const { bookId, chunkIndex } = req.params;
  if (!SAFE_ID_RE.test(bookId)) return res.status(400).json({ error: 'معرّف كتاب غير صالح.' });
  const idx = Number(chunkIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx > 500) {
    return res.status(400).json({ error: 'رقم المقطع غير صالح.' });
  }

  const localChunk = path.join(DATA_DIR, 'books', bookId, `chunk-${idx}.json`);
  if (fs.existsSync(localChunk)) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.type('application/json').sendFile(localChunk);
  }

  if (adminDb) {
    try {
      const snap = await adminDb.collection('catalogChunks').doc(`${bookId}_${idx}`).get();
      if (snap.exists) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.json(snap.data());
      }
    } catch (err) {
      console.warn('Firestore chunk error:', err instanceof Error ? err.message : String(err));
    }
  }
  return res.status(404).json({ error: 'المقطع غير موجود.' });
});

function extractSearchSnippet(pageText, normQ) {
  // Build normalized string with exact original character index mapping
  const chars = [];
  const origIdx = [];
  for (let i = 0; i < pageText.length; i++) {
    const rawCh = pageText[i];
    if (/[\u064B-\u065F\u0670\u0640]/.test(rawCh)) continue;
    let ch = rawCh;
    if (ch === 'أ' || ch === 'إ' || ch === 'آ') ch = 'ا';
    else if (ch === 'ى') ch = 'ي';
    else if (ch === 'ة') ch = 'ه';
    else if (ch === 'ؤ') ch = 'و';
    else if (ch === 'ئ') ch = 'ي';
    else ch = ch.toLowerCase();
    chars.push(ch);
    origIdx.push(i);
  }
  const norm = chars.join('');
  const pos = norm.indexOf(normQ);
  if (pos < 0) return null;

  const matchStart = origIdx[pos] ?? 0;
  const matchEnd = (origIdx[Math.min(origIdx.length - 1, pos + normQ.length - 1)] ?? matchStart) + 1;

  // Expand to clean word boundaries around the match
  let start = Math.max(0, matchStart - 55);
  if (start > 0) {
    const sp = pageText.indexOf(' ', start);
    if (sp !== -1 && sp < matchStart) start = sp + 1;
  }
  let end = Math.min(pageText.length, matchEnd + 95);
  if (end < pageText.length) {
    const sp = pageText.lastIndexOf(' ', end);
    if (sp > matchEnd) end = sp;
  }

  const rawSlice = pageText.slice(start, end).replace(/\s+/g, ' ').trim();
  return (start > 0 ? '… ' : '') + rawSlice + (end < pageText.length ? ' …' : '');
}

// 4. Fast Server-Side Normalized Arabic Search inside a Book (Client never downloads whole book!)
app.get('/api/books/:bookId/search', rateLimit(60, 60_000), async (req, res) => {
  const { bookId } = req.params;
  const rawQ = String(req.query.q || '').trim();
  if (!SAFE_ID_RE.test(bookId)) return res.status(400).json({ error: 'معرّف كتاب غير صالح.' });
  const q = normalizeArabic(rawQ);
  if (q.length < 2 || q.length > 80) return res.json({ hits: [] });

  const hits = [];
  const bookDir = path.join(DATA_DIR, 'books', bookId);
  if (fs.existsSync(bookDir)) {
    const meta = JSON.parse(fs.readFileSync(path.join(bookDir, 'meta.json'), 'utf8'));
    const labels = meta.pageLabels || meta.printedPages || [];
    for (let ci = 0; ci < (meta.chunkCount || 1) && hits.length < 40; ci++) {
      const cf = path.join(bookDir, `chunk-${ci}.json`);
      if (!fs.existsSync(cf)) continue;
      const chunk = JSON.parse(fs.readFileSync(cf, 'utf8'));
      for (let i = 0; i < chunk.pages.length && hits.length < 40; i++) {
        const pageText = String(chunk.pages[i] || '');
        const snippet = extractSearchSnippet(pageText, q);
        if (snippet) {
          const pageNum = chunk.fromPage + i;
          hits.push({
            page: pageNum,
            printedPage: cleanPrintedLabel(labels, pageNum),
            snippet
          });
        }
      }
    }
    return res.json({ hits, query: rawQ });
  }

  // Fallback for dynamically added Firestore books
  if (adminDb) {
    try {
      const snaps = await adminDb.collection('catalogChunks').where('bookId', '==', bookId).limit(60).get();
      for (const doc of snaps.docs) {
        const chunk = doc.data();
        for (let i = 0; i < (chunk.pages || []).length && hits.length < 40; i++) {
          const pageText = String(chunk.pages[i] || '');
          const snippet = extractSearchSnippet(pageText, q);
          if (snippet) {
            const pageNum = (chunk.fromPage || 1) + i;
            hits.push({
              page: pageNum,
              printedPage: String(pageNum),
              snippet
            });
          }
        }
      }
      hits.sort((a, b) => a.page - b.page);
      return res.json({ hits, query: rawQ });
    } catch {
      return res.json({ hits: [] });
    }
  }
  return res.status(404).json({ error: 'الكتاب غير موجود.' });
});

// 5. Authenticated Invite-Code Reading Circle Join (prevents circle enumeration & unverified self-join)
app.post('/api/circles/join', rateLimit(12, 60_000), requireVerifiedUser, async (req, res) => {
  if (!adminDb) return res.status(503).json({ error: 'قاعدة البيانات غير جاهزة.' });
  const code = String(req.body?.inviteCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{6,24}$/.test(code)) {
    return res.status(400).json({ error: 'صيغة رمز الدعوة غير صالحة.' });
  }
  try {
    const snap = await adminDb
      .collection('readingCircles')
      .where('isOpen', '==', true)
      .where('inviteCode', '==', code)
      .limit(1)
      .get();
    if (snap.empty) {
      return res.status(404).json({ error: 'لم يُعثر على مجلس مفتوح بهذا الرمز.' });
    }
    const docSnap = snap.docs[0];
    const data = docSnap.data() || {};
    const members = Array.isArray(data.memberIds) ? data.memberIds : [];
    if (members.includes(req.user.uid)) {
      return res.json({ ok: true, alreadyMember: true, circleId: docSnap.id, title: String(data.title || '') });
    }
    if (members.length >= 40) {
      return res.status(409).json({ error: 'اكتمل العدد الأقصى لأعضاء هذا المجلس (٤٠ عضوًا).' });
    }
    const nextUpdatedAt = Math.max(Date.now(), Number(data.createdAt || 0));
    await docSnap.ref.update({
      memberIds: FieldValue.arrayUnion(req.user.uid),
      updatedAt: nextUpdatedAt,
    });
    return res.json({ ok: true, alreadyMember: false, circleId: docSnap.id, title: String(data.title || '') });
  } catch (err) {
    console.error('Circle join error:', err instanceof Error ? err.message : String(err));
    return res.status(500).json({ error: 'تعذّر الانضمام للمجلس الآن، حاول مجددًا.' });
  }
});

// 6. Protected Owner Publisher Endpoint — Add New Books Continuously without Bloating App!
app.post('/api/admin/books', rateLimit(15, 60_000), requireVerifiedUser, async (req, res) => {
  if (!adminDb) return res.status(503).json({ error: 'قاعدة البيانات غير جاهزة.' });
  const email = String(req.user?.email || '').toLowerCase();
  if (req.user?.email_verified !== true || email !== OWNER_EMAIL) {
    return res.status(403).json({ error: 'صلاحية نشر الكتب مخصّصة لإدارة المنصة الموثّقة فقط.' });
  }

  const title = String(req.body?.title || '').trim().slice(0, 180);
  const author = String(req.body?.author || '').trim().slice(0, 140);
  const pathId = String(req.body?.pathId || 'P1').trim();
  const level = String(req.body?.level || 'تأسيسي').trim().slice(0, 40);
  const summary = String(req.body?.summary || '').trim().slice(0, 900);
  const whyOrder = String(req.body?.whyOrder || '').trim().slice(0, 900);
  const rawText = String(req.body?.content || '').trim();
  const stationInterval = Math.max(5, Math.min(50, Number(req.body?.stationInterval) || 15));

  if (title.length < 2 || author.length < 2 || rawText.length < 120) {
    return res.status(400).json({ error: 'أدخل العنوان والمؤلف ونص الكتاب (١٢٠ حرفًا على الأقل).' });
  }
  const validPathIds = (staticCatalog.paths || []).map((p) => p.id);
  if (!validPathIds.includes(pathId)) {
    return res.status(400).json({ error: 'معرّف المسار غير صالح.' });
  }

  // Split text cleanly into ~1600-char readable Arabic pages on paragraph boundaries
  const paragraphs = rawText.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
  const pages = [];
  const chapters = [];
  let buf = '';
  for (const para of paragraphs) {
    const isHeading = para.length < 90 && /^(الباب|الفصل|المبحث|المقدمة|المقالة|##?\s)/.test(para);
    if (isHeading) {
      if (buf.trim()) {
        pages.push(buf.trim());
        buf = '';
      }
      chapters.push({ title: para.replace(/^##?\s*/, ''), from: pages.length + 1, to: pages.length + 1 });
      buf = para + '\n\n';
      continue;
    }
    if ((buf.length + para.length) > 1700 && buf.trim()) {
      pages.push(buf.trim());
      buf = para;
    } else {
      buf = buf ? `${buf}\n\n${para}` : para;
    }
  }
  if (buf.trim()) pages.push(buf.trim());
  if (!pages.length) pages.push(rawText);

  // Close chapter ranges
  for (let i = 0; i < chapters.length; i++) {
    chapters[i].to = i + 1 < chapters.length ? Math.max(chapters[i].from, chapters[i + 1].from - 1) : pages.length;
  }
  if (!chapters.length) {
    chapters.push({ title: title, from: 1, to: pages.length });
  }

  const bookId = `CB-${Date.now().toString(36)}`;
  const chunkCount = Math.max(1, Math.ceil(pages.length / CHUNK_SIZE));
  const totalChars = pages.reduce((acc, p) => acc + p.length, 0);
  const estMinutes = Math.max(5, Math.round((totalChars / 5.5) / 200));

  try {
    const batch = adminDb.batch();
    const bookDoc = {
      id: bookId,
      slug: bookId.toLowerCase(),
      title,
      author,
      pathId,
      level,
      summary,
      whyOrder: whyOrder || 'كتاب مضاف حديثًا لإثراء هذا المسار التأسيسي.',
      pageCount: pages.length,
      chapterCount: chapters.length,
      stationInterval,
      totalChars,
      estMinutes,
      chunkSize: CHUNK_SIZE,
      chunkCount,
      chapters,
      publishedBy: req.user.uid,
      createdAt: Date.now()
    };
    batch.set(adminDb.collection('catalogBooks').doc(bookId), bookDoc);
    for (let ci = 0; ci < chunkCount; ci++) {
      const lo = ci * CHUNK_SIZE;
      const hi = Math.min(pages.length, lo + CHUNK_SIZE);
      batch.set(adminDb.collection('catalogChunks').doc(`${bookId}_${ci}`), {
        bookId,
        chunkIndex: ci,
        fromPage: lo + 1,
        toPage: hi,
        pages: pages.slice(lo, hi)
      });
    }
    await batch.commit();
    dynamicBooksCache = { at: 0, items: [] };
    return res.status(201).json({ ok: true, book: bookDoc });
  } catch (err) {
    console.error('Publish book error:', err);
    return res.status(500).json({ error: 'تعذر نشر الكتاب حاليًا.' });
  }
});

// ---------------------------------------------------------------------------
// 7. Instant Arabic Dictionary API (3-Tier Kindle-style Word Lookup)
//    Tier 1: Curated local lexicon (data/lexicon.json, ~0ms)
//    Tier 2: Arabic Wiktionary & Wikipedia live extract (24h LRU cache, 3s timeout)
//    Tier 3: Verified deep links to Almaany & Riyadh Arabic Dictionary
// ---------------------------------------------------------------------------
const LEXICON_PATH = path.join(DATA_DIR, 'lexicon.json');
const lexiconList = fs.existsSync(LEXICON_PATH)
  ? JSON.parse(fs.readFileSync(LEXICON_PATH, 'utf8'))
  : [];
const lexiconIndex = new Map();
for (const entry of lexiconList) {
  const norm = normalizeArabic(entry.word);
  if (norm) lexiconIndex.set(norm, entry);
  if (norm.startsWith('ال') && norm.length > 4) {
    lexiconIndex.set(norm.slice(2), entry);
  }
}

const remoteDefineCache = new Map();
const DEFINE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function stripArabicPunct(raw) {
  return String(raw || '')
    .replace(/[«»""''()[\]{}.,،؛:؟!?\-—–…0-9٠-٩]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function generateArabicLookupCandidates(cleanWord) {
  const norm = normalizeArabic(cleanWord);
  if (!norm) return [];
  const out = new Set([norm]);

  const prefixes = ['وبال', 'فبال', 'وال', 'فال', 'بال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل', 'ك'];
  const suffixes = ['هما', 'كما', 'هم', 'هن', 'كم', 'كن', 'ها', 'نا', 'ات', 'ون', 'ين', 'ان', 'يه', 'ه', 'ي', 'ك'];

  // Single-word morphological stripping
  if (!norm.includes(' ')) {
    const bases = new Set([norm]);
    for (const pre of prefixes) {
      if (norm.startsWith(pre) && norm.length - pre.length >= 3) {
        bases.add(norm.slice(pre.length));
      }
    }
    for (const base of Array.from(bases)) {
      out.add(base);
      if (!base.startsWith('ال') && base.length >= 3) out.add(`ال${base}`);
      for (const suf of suffixes) {
        if (base.endsWith(suf) && base.length - suf.length >= 3) {
          const stem = base.slice(0, -suf.length);
          out.add(stem);
          if (!stem.startsWith('ال')) out.add(`ال${stem}`);
          // Also check feminine taa-marbuta restored (normalizeArabic maps ة -> ه)
          out.add(`${stem}ه`);
          out.add(`ال${stem}ه`);
        }
      }
    }
  } else {
    // For short 2-3 word phrases, also allow stripping leading ال on first word
    if (norm.startsWith('ال') && norm.length > 5) out.add(norm.slice(2));
  }
  return Array.from(out);
}

function cleanWiktionaryExtract(rawExtract) {
  if (!rawExtract) return '';
  const lines = String(rawExtract).split('\n');
  const kept = [];
  let inSkippedSection = false;
  const skipHeadingRe = /(الترجمات|ترجمات|مراجع|المراجع|مصادر|انظر|كلمات ذات|المترادفات|الأضداد|تصريف|النطق|الجذر نفسه)/;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^={2,}.*={2,}$/.test(line)) {
      const heading = line.replace(/=/g, '').trim();
      inSkippedSection = skipHeadingRe.test(heading);
      continue;
    }
    if (inSkippedSection) continue;
    if (/على ويكيبيديا|^[=*#\-]+$|^اَلْمَعَانِي$|^المعاني$|^إسم$|^اسم$|^فعل$/.test(line)) continue;
    const cleaned = line.replace(/^[*#•\-]+\s*/, '').trim();
    if (cleaned.length < 6) continue;
    kept.push(cleaned);
    if (kept.join(' — ').length >= 360 || kept.length >= 4) break;
  }
  return kept.join(' — ').slice(0, 420);
}

async function fetchJsonWithTimeout(url, timeoutMs = 3000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'JidhrPlatform/2.0 (https://jidhr-read.cloud.run)' },
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function lookupLiveArabicDictionary(cleanWord, candidates) {
  const normMain = normalizeArabic(cleanWord);
  const candidateSet = new Set(candidates);
  const searchTerms = [cleanWord];
  if (candidates[1] && candidates[1] !== normMain) searchTerms.push(candidates[1]);

  // 2A. Arabic Wiktionary search -> diacritized exact Arabic page extract
  for (const q of searchTerms.slice(0, 2)) {
    const searchUrl =
      `https://ar.wiktionary.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=6&format=json`;
    const sData = await fetchJsonWithTimeout(searchUrl, 2800);
    const hits = sData?.query?.search || [];
    const best = hits.find((h) => {
      const t = String(h.title || '');
      if (!/[\u0600-\u06FF]/.test(t) || /[A-Za-z]/.test(t)) return false;
      const nt = normalizeArabic(t);
      return candidateSet.has(nt) || (nt.startsWith('ال') && candidateSet.has(nt.slice(2)));
    });
    if (best?.title) {
      const extUrl =
        `https://ar.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(best.title)}&format=json`;
      const eData = await fetchJsonWithTimeout(extUrl, 2800);
      const pages = eData?.query?.pages || {};
      const firstPage = Object.values(pages)[0];
      const meaning = cleanWiktionaryExtract(firstPage?.extract || '');
      if (meaning && meaning.length >= 12) {
        return {
          found: true,
          word: best.title,
          meaning,
          source: 'المعجم الحر (ويكاموس العربي)',
        };
      }
    }
  }

  // 2B. Arabic Wikipedia intro extract fallback for conceptual / historical terms
  const wikiCandidates = [cleanWord];
  if (!cleanWord.startsWith('ال') && !cleanWord.includes(' ')) wikiCandidates.push(`ال${cleanWord}`);
  for (const title of wikiCandidates) {
    const wUrl =
      `https://ar.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=2&redirects=1&titles=${encodeURIComponent(title)}&format=json`;
    const wData = await fetchJsonWithTimeout(wUrl, 2800);
    const pages = wData?.query?.pages || {};
    const firstPage = Object.values(pages)[0];
    const ext = String(firstPage?.extract || '').replace(/\s+/g, ' ').trim();
    if (
      ext &&
      ext.length >= 25 &&
      !firstPage?.missing &&
      !String(firstPage?.title || '').includes('(توضيح)') &&
      !/قد يشير|قد يقصد/.test(ext.slice(0, 80))
    ) {
      return {
        found: true,
        word: String(firstPage.title || cleanWord),
        meaning: ext.slice(0, 420),
        source: 'الموسوعة العربية (ويكيبيديا)',
      };
    }
  }

  return null;
}

app.get('/api/define', rateLimit(90, 60_000), async (req, res) => {
  const raw = String(req.query.word || '').trim().slice(0, 80);
  const clean = stripArabicPunct(raw);
  if (clean.length < 2) {
    return res.status(400).json({ error: 'اختر كلمة عربية واضحة للبحث عن معناها.' });
  }

  const baseLinks = {
    almaanyUrl: `https://www.almaany.com/ar/dict/ar-ar/${encodeURIComponent(clean)}/`,
    riyadhDictUrl: `https://dictionary.ksaa.gov.sa/search/${encodeURIComponent(clean)}`,
  };

  const candidates = generateArabicLookupCandidates(clean);

  // Tier 1: Local curated classical/conceptual lexicon (~0ms)
  for (const cand of candidates) {
    const hit = lexiconIndex.get(cand);
    if (hit) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.json({
        found: true,
        query: clean,
        word: hit.word,
        root: hit.root || '',
        field: hit.field || '',
        meaning: hit.meaning,
        nuance: hit.nuance || '',
        trap: hit.trap || '',
        source: 'معجم جِذر المنهجي',
        ...baseLinks,
      });
    }
  }

  // Tier 2: Cached live Wiktionary / Wikipedia Arabic lookup
  const cacheKey = normalizeArabic(clean);
  const cached = remoteDefineCache.get(cacheKey);
  if (cached && Date.now() - cached.at < DEFINE_CACHE_TTL_MS) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.json({ ...cached.data, query: clean, ...baseLinks });
  }

  const liveHit = await lookupLiveArabicDictionary(clean, candidates);
  if (liveHit) {
    const payload = {
      found: true,
      query: clean,
      word: liveHit.word,
      root: '',
      field: '',
      meaning: liveHit.meaning,
      nuance: '',
      trap: '',
      source: liveHit.source,
      ...baseLinks,
    };
    remoteDefineCache.set(cacheKey, { at: Date.now(), data: payload });
    if (remoteDefineCache.size > 1500) {
      const firstKey = remoteDefineCache.keys().next().value;
      if (firstKey) remoteDefineCache.delete(firstKey);
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.json(payload);
  }

  // Tier 3: Clean fallback with direct authoritative Arabic dictionary deep-links
  const notFoundPayload = {
    found: false,
    query: clean,
    word: clean,
    root: '',
    field: '',
    meaning: '',
    nuance: '',
    trap: '',
    source: 'معجم جِذر',
    ...baseLinks,
  };
  return res.json(notFoundPayload);
});

// 8. Musharrih Concept & Trap Encyclopedia API (40 curated foundational concepts)
const MUSHARRIH_PATH = path.join(DATA_DIR, 'musharrih.json');
const musharrihTerms = fs.existsSync(MUSHARRIH_PATH)
  ? JSON.parse(fs.readFileSync(MUSHARRIH_PATH, 'utf8'))
  : [];

app.get('/api/musharrih', rateLimit(120, 60_000), (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.json({ terms: musharrihTerms, count: musharrihTerms.length });
});

// 9. Fast Global Cross-Book Search API (searches across all platform books server-side!)
app.get('/api/search', rateLimit(45, 60_000), (req, res) => {
  const rawQ = String(req.query.q || '').trim();
  const q = normalizeArabic(rawQ);
  if (q.length < 2 || q.length > 80) return res.json({ hits: [], query: rawQ });

  const hits = [];
  const MAX_TOTAL = 28;
  const MAX_PER_BOOK = 3;

  for (const book of staticCatalog.books) {
    if (hits.length >= MAX_TOTAL) break;
    const bookDir = path.join(DATA_DIR, 'books', book.id);
    if (!fs.existsSync(bookDir)) continue;
    const metaFile = path.join(bookDir, 'meta.json');
    if (!fs.existsSync(metaFile)) continue;
    const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    const labels = meta.pageLabels || meta.printedPages || [];
    let bookMatches = 0;

    for (let ci = 0; ci < (meta.chunkCount || 1) && bookMatches < MAX_PER_BOOK && hits.length < MAX_TOTAL; ci++) {
      const cf = path.join(bookDir, `chunk-${ci}.json`);
      if (!fs.existsSync(cf)) continue;
      const chunk = JSON.parse(fs.readFileSync(cf, 'utf8'));
      for (let i = 0; i < (chunk.pages || []).length && bookMatches < MAX_PER_BOOK && hits.length < MAX_TOTAL; i++) {
        const snippet = extractSearchSnippet(String(chunk.pages[i] || ''), q);
        if (snippet) {
          const pageNum = (chunk.fromPage || 1) + i;
          const rawLbl = labels[pageNum - 1];
          const numLbl = Number(rawLbl);
          const validPrinted = rawLbl && String(rawLbl).trim() !== '' && (!Number.isFinite(numLbl) || numLbl > 0)
            ? String(rawLbl)
            : String(pageNum);
          hits.push({
            bookId: book.id,
            bookTitle: book.title,
            author: book.author,
            page: pageNum,
            printedPage: validPrinted,
            snippet,
          });
          bookMatches += 1;
        }
      }
    }
  }

  res.setHeader('Cache-Control', 'public, max-age=60');
  return res.json({ hits, query: rawQ });
});

// 10. Station-Specific Comprehension Quiz API (grounded in the exact pages of station N)
function cleanPrintedLabel(labels, pageNum) {
  const raw = labels?.[pageNum - 1];
  const n = Number(raw);
  if (raw !== undefined && raw !== null && String(raw).trim() !== '' && (!Number.isFinite(n) || n > 0)) {
    return String(raw).trim();
  }
  return String(pageNum);
}

function stripFootnotesAndClean(txt) {
  return String(txt || '')
    .split(/\n\s*(?:─{3,}|_{3,}|={3,})\s*\n/)[0]
    .replace(/\([٠-٩0-9]{1,2}\)|\[[٠-٩0-9]{1,2}\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractGoodSentences(text) {
  const cleaned = stripFootnotesAndClean(text);
  const parts = cleaned.split(/(?<=[.؟!؛])\s+|\n+/).map((s) => s.trim());
  return parts.filter((s) => {
    if (s.length < 62 || s.length > 175) return false;
    if (/^[٠-٩0-9\-–—()[\]]+$/.test(s)) return false;
    if (/^(ص|صفحة|انظر|رواه|أخرجه|المصدر|المرجع)/.test(s)) return false;
    const arChars = (s.match(/[\u0621-\u064A]/g) || []).length;
    return arChars >= 38;
  });
}

function deterministicShuffle(arr, seed) {
  const out = arr.slice();
  let s = (seed * 1103515245 + 12345) >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function readBookPagesRange(bookId, meta, fromPage, toPage) {
  const bookDir = path.join(DATA_DIR, 'books', bookId);
  const chunkSize = meta.chunkSize || CHUNK_SIZE;
  const startChunk = Math.floor((fromPage - 1) / chunkSize);
  const endChunk = Math.floor((toPage - 1) / chunkSize);
  const pages = [];
  for (let ci = startChunk; ci <= endChunk; ci++) {
    const cf = path.join(bookDir, `chunk-${ci}.json`);
    if (!fs.existsSync(cf)) continue;
    const chunk = JSON.parse(fs.readFileSync(cf, 'utf8'));
    for (let i = 0; i < (chunk.pages || []).length; i++) {
      const pNum = (chunk.fromPage || 1) + i;
      if (pNum >= fromPage && pNum <= toPage) {
        pages.push({ page: pNum, text: String(chunk.pages[i] || '') });
      }
    }
  }
  return pages;
}

function toArDigits(v) {
  return String(v).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

app.get('/api/books/:bookId/station-quiz', rateLimit(90, 60_000), (req, res) => {
  const { bookId } = req.params;
  if (!SAFE_ID_RE.test(bookId)) return res.status(400).json({ error: 'معرّف كتاب غير صالح.' });
  const stationNum = Math.max(1, Math.min(500, Math.round(Number(req.query.station) || 1)));

  const bookDir = path.join(DATA_DIR, 'books', bookId);
  const metaFile = path.join(bookDir, 'meta.json');
  if (!fs.existsSync(metaFile)) return res.status(404).json({ error: 'الكتاب غير موجود.' });

  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  const interval = meta.stationInterval || 15;
  const totalPages = meta.pageCount || 1;
  const maxStation = Math.max(1, Math.ceil(totalPages / interval));
  const safeStation = Math.min(stationNum, maxStation);
  const fromPage = (safeStation - 1) * interval + 1;
  const toPage = Math.min(totalPages, safeStation * interval);
  const labels = meta.pageLabels || [];
  const printedFrom = cleanPrintedLabel(labels, fromPage);
  const printedTo = cleanPrintedLabel(labels, toPage);
  const arSt = toArDigits(safeStation);
  const arRange = `${toArDigits(printedFrom)}–${toArDigits(printedTo)}`;
  const seed = safeStation * 37 + bookId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);

  const stationPages = readBookPagesRange(bookId, meta, fromPage, toPage);
  const stationFullNorm = ` ${normalizeArabic(stationPages.map((p) => p.text).join(' '))} `;
  const questions = [];

  // Q1: Exact chapter / topic covered in THIS station
  const chapters = Array.isArray(meta.chapters) ? meta.chapters : [];
  const overlapping = chapters.filter((c) => c.from <= toPage && c.to >= fromPage && c.title && c.title.trim().length >= 3);
  const otherChapters = chapters.filter((c) => (c.to < fromPage || c.from > toPage) && c.title && c.title.trim().length >= 3);
  if (overlapping.length > 0) {
    const primary = overlapping[overlapping.length > 1 ? Math.floor(overlapping.length / 2) : 0];
    const distractorPool = [];
    for (const oc of deterministicShuffle(otherChapters, seed + 1)) {
      const cleanT = oc.title.trim();
      if (cleanT !== primary.title.trim() && !distractorPool.includes(cleanT)) {
        distractorPool.push(cleanT);
      }
      if (distractorPool.length >= 3) break;
    }
    const fallbackTopics = [
      'مقدمة في تاريخ الطباعة العربية الحديثة',
      'فصل في قواعد العَروض وأوزان الشعر الجاهلي',
      'ملحق الجداول الإحصائية للاقتصاد الدولي',
      'خاتمة في مناهج الترجمة الآلية المعاصرة',
    ];
    for (const ft of fallbackTopics) {
      if (distractorPool.length >= 3) break;
      if (!distractorPool.includes(ft) && ft !== primary.title.trim()) distractorPool.push(ft);
    }
    const opts = deterministicShuffle([primary.title.trim(), ...distractorPool.slice(0, 3)], seed + 2);
    questions.push({
      id: `${bookId}-s${safeStation}-ch`,
      prompt: `أيّ موضوع أو فصل رئيس عالجته المحطة ${arSt} (ص ${arRange}) من «${meta.title}»؟`,
      options: opts,
      correctIndex: opts.indexOf(primary.title.trim()),
      explanation: `تتناول هذه المحطة (ص ${arRange}) محور «${primary.title.trim()}» ضمن التسلسل المنهجي للكتاب.`,
    });
  }

  // Q2: Concept or term that ACTUALLY appears in this station's text
  const matchedLex = [];
  for (const entry of lexiconList) {
    const w = String(entry.word || entry.w || '').trim();
    const m = String(entry.meaning || entry.m || '').trim();
    if (!w || !m || w.length < 3 || m.length < 18) continue;
    const normW = normalizeArabic(w);
    const bareW = normW.startsWith('ال') && normW.length >= 5 ? normW.slice(2) : normW;
    if (bareW.length < 3) continue;
    if (stationFullNorm.includes(` ${normW} `) || stationFullNorm.includes(` ${bareW} `) || stationFullNorm.includes(` ال${bareW} `)) {
      const foundPageObj = stationPages.find((p) => {
        const nt = normalizeArabic(p.text);
        return nt.includes(normW) || nt.includes(bareW);
      });
      matchedLex.push({
        word: w,
        meaning: m.length > 135 ? `${m.slice(0, 132)}…` : m,
        root: String(entry.root || entry.r || '').trim(),
        page: toArDigits(foundPageObj ? cleanPrintedLabel(labels, foundPageObj.page) : printedFrom),
      });
    }
  }
  if (matchedLex.length > 0) {
    const chosen = matchedLex[seed % matchedLex.length];
    const wrongLex = deterministicShuffle(
      lexiconList.filter((e) => {
        const ew = String(e.word || e.w || '').trim();
        const em = String(e.meaning || e.m || '').trim();
        return ew !== chosen.word && em.length >= 22;
      }),
      seed + 5
    )
      .slice(0, 3)
      .map((e) => {
        const m = String(e.meaning || e.m || '').trim();
        return m.length > 135 ? `${m.slice(0, 132)}…` : m;
      });
    if (wrongLex.length === 3) {
      const opts = deterministicShuffle([chosen.meaning, ...wrongLex], seed + 7);
      questions.push({
        id: `${bookId}-s${safeStation}-term`,
        prompt: `ورد في نصوص المحطة ${arSt} (نحو ص ${chosen.page}) لفظ «${chosen.word}»؛ ما معناه الدقيق في سياق القراءة؟`,
        options: opts,
        correctIndex: opts.indexOf(chosen.meaning),
        explanation: `«${chosen.word}»${chosen.root ? ` (من الجذر: ${chosen.root})` : ''}: ${chosen.meaning}`,
      });
    }
  }

  // Q3: Genuine passage-comprehension question from THIS station vs OTHER stations
  const stationSentences = [];
  for (const sp of stationPages) {
    for (const s of extractGoodSentences(sp.text)) {
      stationSentences.push({ text: s, page: toArDigits(cleanPrintedLabel(labels, sp.page)) });
    }
  }
  if (stationSentences.length > 0) {
    const picked = stationSentences[(seed + 3) % stationSentences.length];
    const outsideDistractors = [];
    const candidateStarts = [
      Math.max(1, fromPage - interval * 2),
      Math.min(totalPages, toPage + interval),
      Math.max(1, Math.floor(totalPages * 0.25)),
      Math.max(1, Math.floor(totalPages * 0.75)),
    ];
    for (const st of candidateStarts) {
      if (outsideDistractors.length >= 3) break;
      if (st >= fromPage && st <= toPage) continue;
      const otherPages = readBookPagesRange(bookId, meta, st, Math.min(totalPages, st + 3));
      for (const op of otherPages) {
        if (op.page >= fromPage && op.page <= toPage) continue;
        const sents = extractGoodSentences(op.text);
        if (sents.length > 0) {
          const cand = sents[(seed + op.page) % sents.length];
          if (cand !== picked.text && !outsideDistractors.includes(cand)) {
            outsideDistractors.push(cand);
            break;
          }
        }
      }
    }
    const genericDistractors = [
      'يُشترط لفهم هذا الباب الاستغناء عن سائر مقدمات الكتاب والبدء مباشرة من فهرس الأعلام.',
      'ينصبّ الحديث هنا حصريًا على تفاصيل الصناعة المعدنية وتجارة البحار في القرن التاسع عشر.',
      'يقرّر المؤلف أن التصفّح السريع بلا تقييد ولا مراجعة كافٍ لرسوخ الملكة العلمية.',
    ];
    for (const gd of genericDistractors) {
      if (outsideDistractors.length >= 3) break;
      if (!outsideDistractors.includes(gd)) outsideDistractors.push(gd);
    }
    const opts = deterministicShuffle([picked.text, ...outsideDistractors.slice(0, 3)], seed + 11);
    questions.push({
      id: `${bookId}-s${safeStation}-passage`,
      prompt: `أيّ عبارة من الآتية وردت بالفعل وناقشها المؤلف ضمن صفحات المحطة ${arSt} (ص ${arRange})؟`,
      options: opts,
      correctIndex: opts.indexOf(picked.text),
      explanation: `هذه العبارة وردت نصًا في المحطة ${arSt} (ص ${picked.page}) من «${meta.title}»، بينما بقية العبارات من مواضع أخرى خارج هذه المحطة.`,
    });
  }

  // Ensure 3 rich station-grounded questions always
  if (questions.length < 3 && matchedLex.length > 1) {
    const second = matchedLex[(seed + 1) % matchedLex.length];
    const wrongLex = deterministicShuffle(
      lexiconList.filter((e) => {
        const ew = String(e.word || e.w || '').trim();
        const em = String(e.meaning || e.m || '').trim();
        return ew !== second.word && em.length >= 22;
      }),
      seed + 13
    )
      .slice(0, 3)
      .map((e) => {
        const m = String(e.meaning || e.m || '').trim();
        return m.length > 135 ? `${m.slice(0, 132)}…` : m;
      });
    if (wrongLex.length === 3) {
      const opts = deterministicShuffle([second.meaning, ...wrongLex], seed + 17);
      questions.push({
        id: `${bookId}-s${safeStation}-term2`,
        prompt: `من الألفاظ المحورية في المحطة ${arSt} لفظ «${second.word}»؛ أيّ تعريف يطابق معناه الصحيح؟`,
        options: opts,
        correctIndex: opts.indexOf(second.meaning),
        explanation: `«${second.word}»: ${second.meaning}`,
      });
    }
  }
  if (questions.length < 3 && stationSentences.length > 1) {
    const picked2 = stationSentences[(seed + 7) % stationSentences.length];
    const fallbackOpts = [
      'يُعدّ إلغاء القراءة المتأنية واستبدالها بالعناوين العاجلة هو الغاية من هذا الفصل.',
      'يقتصر هذا الجزء على سرد الأرقام القياسية للملاحة البحرية دون صلة بموضوع الكتاب.',
      'يدعو النص في هذه الصفحات إلى ترك التدوين والمراجعة والاعتماد على الحفظ العابر فقط.',
    ];
    const opts = deterministicShuffle([picked2.text, ...fallbackOpts], seed + 19);
    questions.push({
      id: `${bookId}-s${safeStation}-passage2`,
      prompt: `أيّ جملة من الآتية تنتمي فعليًا لنص المحطة ${arSt} (ص ${arRange})؟`,
      options: opts,
      correctIndex: opts.indexOf(picked2.text),
      explanation: `وردت هذه الجملة في ص ${picked2.page} ضمن صفحات المحطة ${arSt} من «${meta.title}».`,
    });
  }

  res.setHeader('Cache-Control', 'public, max-age=1800');
  return res.json({
    bookId,
    bookTitle: meta.title,
    stationNum: safeStation,
    fromPage,
    toPage,
    printedFrom,
    printedTo,
    questions,
  });
});

// Health endpoint for Cloud Run readiness
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'jidhr-web', books: staticCatalog.books.length });
});

// Serve static built SPA assets with smart caching per resource type
app.use(express.static(DIST_DIR, {
  maxAge: '1h',
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (filePath.includes('/assets/') || filePath.endsWith('.woff2')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (filePath.includes('/covers/') || filePath.endsWith('.webp')) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
  }
}));

// SPA History fallback for clean web URLs (/paths, /read/B-18, /vault, /review, /plans)
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'المسار غير موجود.' });
  const indexHtml = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexHtml)) {
    return res.status(503).send('Build not ready. Run npm run build.');
  }
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  return res.sendFile(indexHtml);
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`Jidhr 2.0 web server running at http://localhost:${port}`);
});
