import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Search, Sparkles, X } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { fetchMusharrihTerms, searchAllBooksOnline } from '../lib/api';
import { toArNum } from '../lib/arabic';
import type { GlobalSearchHit, MusharrihTerm } from '../types';

function highlightMatch(text: string, query: string): React.ReactNode {
  const cleanQ = query.trim();
  if (cleanQ.length < 2) return text;
  const chars: string[] = [];
  const origIdx: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const raw = text[i];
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
  if (pos < 0) return text;
  const s = origIdx[pos] ?? 0;
  const e = (origIdx[Math.min(origIdx.length - 1, pos + normQ.length - 1)] ?? s) + 1;
  return (
    <>
      {text.slice(0, s)}
      <mark className="search-mark">{text.slice(s, e)}</mark>
      {text.slice(e)}
    </>
  );
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

const SUGGESTED_QUERIES = ['السنن', 'التزكية', 'الأفكار', 'الإنصاف', 'الانتباه', 'البيان'];

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const { openReader, catalog } = useJidhr();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<GlobalSearchHit[]>([]);
  const [conceptHits, setConceptHits] = useState<MusharrihTerm[]>([]);
  const [searchedOnce, setSearchedOnce] = useState(false);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      if (!dlg.open) dlg.showModal();
      setTimeout(() => inputRef.current?.focus(), 40);
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  // Progressive-enhancement fallback light-dismiss
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg || 'closedBy' in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => { pressedOutside = isOutside(e); };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dlg.close();
      pressedOutside = false;
    };
    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);
    return () => {
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    };
  }, [open]);

  const runSearch = async (raw: string) => {
    const clean = raw.trim();
    if (clean.length < 2) return;
    setBusy(true);
    setSearchedOnce(true);
    const norm = clean
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .toLowerCase();
    const [bookHits, allConcepts] = await Promise.all([
      searchAllBooksOnline(clean),
      fetchMusharrihTerms(),
    ]);
    const matchedConcepts = allConcepts.filter((c) => {
      const hay = `${c.term} ${c.root} ${c.meaning} ${c.trap}`
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .toLowerCase();
      return hay.includes(norm);
    });
    setHits(bookHits);
    setConceptHits(matchedConcepts.slice(0, 4));
    setBusy(false);
  };

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="native-dialog search-dialog"
      aria-labelledby="global-search-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      <div className="native-dialog-body stack" style={{ gap: 14 }}>
        <div className="row-between">
          <div>
            <span className="pill pill-brand">
              <Search size={13} /> البحث الشامل في المكتبة
            </span>
            <h1 id="global-search-title" className="h2" style={{ margin: '6px 0 0' }}>
              ابحث في جميع كتب ومفاهيم «جِذر»
            </h1>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="إغلاق البحث الشامل"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={18} />
          </button>
        </div>

        <form
          className="row-wrap"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
        >
          <input
            ref={inputRef}
            type="search"
            className="input"
            style={{ flex: 1 }}
            enterKeyHint="search"
            placeholder="اكتب كلمة أو فكرة أو مفهومًا (مثل: السنن، التزكية، الأفكار)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={busy || query.trim().length < 2}>
            <Search size={16} />
            {busy ? 'جارٍ البحث…' : 'ابحث'}
          </button>
        </form>

        {!searchedOnce && (
          <div className="stack" style={{ gap: 8 }}>
            <span className="muted" style={{ fontSize: 12.5 }}>اقتراحات سريعة للبحث عبر الـ {toArNum(catalog?.books.length || 21)} كتابًا:</span>
            <div className="chip-row">
              {SUGGESTED_QUERIES.map((sq) => (
                <button
                  key={sq}
                  type="button"
                  className="chip"
                  style={{ minHeight: 36, fontSize: 13 }}
                  onClick={() => {
                    setQuery(sq);
                    void runSearch(sq);
                  }}
                >
                  {sq}
                </button>
              ))}
            </div>
          </div>
        )}

        {conceptHits.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <strong style={{ fontSize: 13.5, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={14} /> من المُشرّح المعرفي ({toArNum(conceptHits.length)})
            </strong>
            {conceptHits.map((c) => (
              <article key={c.id} className="card-soft stack" style={{ gap: 5, padding: '10px 12px' }}>
                <div className="row-between">
                  <strong style={{ fontSize: 15, color: 'var(--brand)' }}>{c.term}</strong>
                  {c.bookId && c.page ? (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                      onClick={() => {
                        dialogRef.current?.close();
                        openReader(c.bookId!, c.page!);
                      }}
                    >
                      افتح موضعها (ص {toArNum(c.page)})
                    </button>
                  ) : null}
                </div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.7 }}>{c.meaning}</p>
                {c.trap && (
                  <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                    <strong style={{ color: 'var(--accent)' }}>فخّ التلبيس: </strong>
                    {c.trap}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}

        {hits.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <strong style={{ fontSize: 13.5, color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <BookOpen size={14} /> نتائج داخل متون الكتب ({toArNum(hits.length)})
            </strong>
            <div className="stack" style={{ gap: 8 }}>
              {hits.map((h, i) => (
                <article key={`${h.bookId}-${h.page}-${i}`} className="card-soft stack" style={{ gap: 6, padding: '11px 13px' }}>
                  <div className="row-between">
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <strong style={{ fontSize: 13.5, color: 'var(--ink)' }}>{h.bookTitle}</strong>
                      <span className="pill">
                        ص {toArNum(h.page)}
                        {h.printedPage && String(h.printedPage) !== String(h.page) ? ` (ترقيم الكتاب ${toArNum(h.printedPage)})` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                      onClick={() => {
                        dialogRef.current?.close();
                        openReader(h.bookId, h.page);
                      }}
                    >
                      افتح في الكتاب
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.8, color: 'var(--ink-2)' }}>
                    {highlightMatch(h.snippet, query)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        )}

        {searchedOnce && !busy && hits.length === 0 && conceptHits.length === 0 && (
          <div className="card-soft" style={{ textAlign: 'center', padding: 18 }}>
            <p className="muted" style={{ margin: 0 }}>
              لم نعثر على نتائج مطابقة لـ «{query}». جرّب كلمة أقصر أو جذر الكلمة بدون تشكيل.
            </p>
          </div>
        )}
      </div>
    </dialog>
  );
}
