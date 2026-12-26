import type { HighlightItem, SrsState, StationReflection, TermCard } from '../types';

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArNum(n: number | string): string {
  return String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)] ?? d);
}

export function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeArabic(text: string): string {
  return String(text || '')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function formatMinutesAr(mins: number): string {
  const m = Math.max(1, Math.round(mins));
  if (m < 60) {
    if (m === 1) return 'دقيقة واحدة';
    if (m === 2) return 'دقيقتان';
    if (m <= 10) return `${toArNum(m)} دقائق`;
    return `${toArNum(m)} دقيقة`;
  }
  const h = Math.floor(m / 60);
  const rem = Math.round((m % 60) / 5) * 5;
  const hh = rem >= 60 ? h + 1 : h;
  const mm = rem >= 60 ? 0 : rem;
  const hWord = hh === 1 ? 'ساعة' : hh === 2 ? 'ساعتان' : hh <= 10 ? `${toArNum(hh)} ساعات` : `${toArNum(hh)} ساعة`;
  if (!mm) return hWord;
  const mWord = mm <= 10 ? `${toArNum(mm)} دقائق` : `${toArNum(mm)} دقيقة`;
  return `${hWord} و${mWord}`;
}

export function estimateMinutesForChars(chars: number, wpm = 200): number {
  const effWpm = wpm >= 85 && wpm <= 440 ? wpm : 200;
  if (chars <= 0) return 0;
  return Math.max(1, Math.round((chars / 5.5) / effWpm));
}

export interface ParsedFootnote {
  num: string;
  text: string;
}

export interface ParsedPageContent {
  bodyParagraphs: string[];
  footnotes: ParsedFootnote[];
}

const FN_LINE_RE = /^\s*(?:\((\d+|[٠-٩]+)\)|\[(\d+|[٠-٩]+)\]|(\d+|[٠-٩]+)\s*[-–.)])\s+(.+)$/;

export function parsePageFootnotes(rawPage: string): ParsedPageContent {
  const POETRY_SEP = '\uE000';
  const cleaned = String(rawPage || '')
    .replace(/\s*\/\/\/\s*/g, ` ${POETRY_SEP} `)
    .replace(/\[\s*\d{1,2}:\d{2}(?::\d{2})?\s*\]/g, '')
    .replace(/\s*\/{2,}\s*/g, ' ')
    .trim();

  if (!cleaned) return { bodyParagraphs: [], footnotes: [] };

  const rawLines = cleaned
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Group consecutive poetry lines (containing POETRY_SEP) into single stanzas
  const blocks: string[] = [];
  for (const line of rawLines) {
    const restored = line.replace(new RegExp(`\\s*${POETRY_SEP}\\s*`, 'g'), ' /// ');
    if (restored.includes(' /// ') && blocks.length > 0 && blocks[blocks.length - 1].includes(' /// ')) {
      blocks[blocks.length - 1] += `\n${restored}`;
    } else {
      blocks.push(restored);
    }
  }

  // Scan from the bottom to find trailing footnote blocks
  let fnStart = blocks.length;
  for (let i = blocks.length - 1; i >= 1; i--) {
    const line = blocks[i];
    if (FN_LINE_RE.test(line) || /^(انظر|راجع|تفسير|رواه|أخرجه|صحيح|سورة)\s/.test(line)) {
      fnStart = i;
    } else {
      break;
    }
  }

  const bodyParagraphs = blocks.slice(0, fnStart);
  const fnRaw = blocks.slice(fnStart);
  const footnotes: ParsedFootnote[] = fnRaw.map((line, idx) => {
    const m = line.match(FN_LINE_RE);
    if (m) {
      const num = m[1] || m[2] || m[3] || String(idx + 1);
      return { num: toArNum(num), text: m[4].trim() };
    }
    return { num: toArNum(idx + 1), text: line };
  });

  return { bodyParagraphs, footnotes };
}

/**
 * FSRS-inspired Spaced Repetition scheduler (100% deterministic, local + synced to Firestore).
 * rating: 1 (نسيتها / Again), 2 (صعبة / Hard), 3 (جيدة / Good), 4 (سهلة / Easy)
 */
export function scheduleSrsReview(
  card: Pick<TermCard, 'srsIntervalDays' | 'srsEase' | 'srsReps' | 'srsState'>,
  rating: 1 | 2 | 3 | 4
): { srsDueAt: number; srsIntervalDays: number; srsEase: number; srsReps: number; srsState: SrsState } {
  const now = Date.now();
  const DAY = 86_400_000;
  let ease = Number(card.srsEase) || 2.5;
  let ivl = Number(card.srsIntervalDays) || 0;
  let reps = Number(card.srsReps) || 0;

  if (rating === 1) {
    reps = 0;
    ivl = 0.5; // 12 hours re-check
    ease = Math.max(1.3, ease - 0.2);
  } else if (rating === 2) {
    reps += 1;
    ivl = ivl < 1 ? 1 : Math.round(ivl * 1.25 * 10) / 10;
    ease = Math.max(1.3, ease - 0.12);
  } else if (rating === 3) {
    reps += 1;
    if (reps === 1) ivl = 1;
    else if (reps === 2) ivl = 4;
    else ivl = Math.round(ivl * ease);
  } else {
    reps += 1;
    if (reps === 1) ivl = 3;
    else if (reps === 2) ivl = 8;
    else ivl = Math.round(ivl * ease * 1.3);
    ease = Math.min(3.0, ease + 0.12);
  }

  ivl = Math.min(180, Math.max(0.5, ivl));
  const srsState: SrsState = ivl >= 14 && reps >= 3 ? 'mastered' : 'learning';
  return {
    srsDueAt: now + Math.round(ivl * DAY),
    srsIntervalDays: ivl,
    srsEase: Math.round(ease * 100) / 100,
    srsReps: reps,
    srsState,
  };
}

export function buildVaultMarkdown(
  highlights: HighlightItem[],
  terms: TermCard[],
  stations: StationReflection[],
  scopeTitle = 'خزانة جِذر المعرفية'
): string {
  const lines: string[] = [`# ${scopeTitle}`, `> صُدّرت من منصة جِذر بتاريخ ${todayYmd()}`, ''];
  if (highlights.length) {
    lines.push('## الفوائد والتظليلات', '');
    for (const h of highlights) {
      const kindMap = { benefit: 'فائدة', principle: 'قاعدة', question: 'سؤال', quote: 'اقتباس' };
      lines.push(`### ${h.bookTitle} — ص ${toArNum(h.printedPage || h.page)} (${kindMap[h.kind]})`);
      lines.push(`> ${h.quote}`);
      if (h.note) lines.push('', `- **تعليقي:** ${h.note}`);
      if (h.conceptTag) lines.push(`- **الجذر / المفهوم:** #${h.conceptTag.replace(/\s+/g, '_')}`);
      lines.push('');
    }
  }
  if (stations.length) {
    lines.push('## خلاصات المحطات', '');
    for (const s of stations) {
      lines.push(`### ${s.bookTitle} — المحطة ${toArNum(s.stationNum)} (ص ${toArNum(s.fromPage)}–${toArNum(s.toPage)})`);
      lines.push(s.summary, '');
    }
  }
  if (terms.length) {
    lines.push('## المصطلحات والجذور', '');
    for (const t of terms) {
      lines.push(`- **${t.term}**${t.root ? ` (الجذر: ${t.root})` : ''}: ${t.definition} — *${t.bookTitle}، ص ${toArNum(t.page)}*`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
