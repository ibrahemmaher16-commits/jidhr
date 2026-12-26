import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookmarkPlus, BookOpen, Search, Sparkles } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { fetchMusharrihTerms } from '../lib/api';
import { toArNum } from '../lib/arabic';
import type { MusharrihTerm } from '../types';

function normAr(s: string): string {
  return String(s || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

export function MusharrihPanel() {
  const { booksById, openReader, addTermCard } = useJidhr();
  const [terms, setTerms] = useState<MusharrihTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'contemporary' | 'book_term'>('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    let alive = true;
    fetchMusharrihTerms()
      .then((list) => { if (alive) setTerms(list); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const filtered = useMemo(() => {
    const nq = normAr(q.trim());
    return terms.filter((t) => {
      if (filter !== 'all' && t.kind !== filter) return false;
      if (!nq) return true;
      return normAr(`${t.term} ${t.root} ${t.meaning} ${t.trap} ${t.alternative || ''}`).includes(nq);
    });
  }, [terms, filter, q]);

  const counts = useMemo(() => ({
    all: terms.length,
    contemporary: terms.filter((t) => t.kind === 'contemporary').length,
    book_term: terms.filter((t) => t.kind === 'book_term').length,
  }), [terms]);

  const handleSaveToSrs = async (item: MusharrihTerm) => {
    const book = item.bookId ? booksById[item.bookId] : undefined;
    const defText = item.trap
      ? `${item.meaning}\nفخّ التلبيس: ${item.trap}`
      : item.meaning;
    await addTermCard({
      term: item.term,
      root: item.root || '',
      definition: defText.slice(0, 2000),
      excerpt: (item.quote || item.alternative || '').slice(0, 1200),
      bookId: item.bookId || '',
      bookTitle: book?.title || 'المُشرّح المعرفي',
      page: item.page || 1,
    });
  };

  if (loading) {
    return (
      <div className="card">
        <p className="muted" style={{ margin: 0 }}>جارٍ تحميل موسوعة المُشرّح المعرفي…</p>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <section className="card stack" style={{ gap: 10 }}>
        <div className="row-between">
          <div>
            <span className="pill pill-accent">
              <Sparkles size={13} /> المُشرّح المعرفي
            </span>
            <h2 className="h2" style={{ margin: '6px 0 4px' }}>
              المفاهيم والمصطلحات التي يتكرر التلبيس فيها
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
              تفكيك هادئ للمفاهيم الكبرى: الجذر اللغوي، المعنى الدقيق، كيف يُلبَّس عليك في الخطاب المعاصر، وموضعها الموثّق في كتب «جِذر».
            </p>
          </div>
        </div>

        <div className="row-wrap" style={{ gap: 10, justifyContent: 'space-between' }}>
          <div className="chip-row" role="tablist" aria-label="تصنيف مصطلحات المُشرّح">
            <button type="button" role="tab" aria-selected={filter === 'all'} className={`chip${filter === 'all' ? ' active' : ''}`} onClick={() => setFilter('all')}>
              الكل ({toArNum(counts.all)})
            </button>
            <button type="button" role="tab" aria-selected={filter === 'contemporary'} className={`chip${filter === 'contemporary' ? ' active' : ''}`} onClick={() => setFilter('contemporary')}>
              مفاهيم معاصرة ({toArNum(counts.contemporary)})
            </button>
            <button type="button" role="tab" aria-selected={filter === 'book_term'} className={`chip${filter === 'book_term' ? ' active' : ''}`} onClick={() => setFilter('book_term')}>
              من متون الكتب ({toArNum(counts.book_term)})
            </button>
          </div>

          <div style={{ position: 'relative', minWidth: 220, flex: '1 1 240px', maxWidth: 340 }}>
            <input
              type="search"
              className="input"
              style={{ width: '100%' }}
              placeholder="ابحث بالمصطلح أو الجذر أو الفخ…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="card-soft" style={{ textAlign: 'center', padding: 20 }}>
          <Search size={22} color="var(--muted)" />
          <p className="muted" style={{ margin: '6px 0 0' }}>لا توجد مصطلحات مطابقة لـ «{q}».</p>
        </div>
      ) : (
        <div className="grid-2">
          {filtered.map((item) => {
            const book = item.bookId ? booksById[item.bookId] : undefined;
            return (
              <article key={item.id} className="card stack" style={{ gap: 10 }}>
                <div className="row-between">
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <h3 className="h3" style={{ margin: 0, fontFamily: 'var(--font-book)', fontSize: 22, color: 'var(--brand)' }}>
                      {item.term}
                    </h3>
                    {item.root && <span className="pill pill-accent">الجذر: {item.root}</span>}
                  </div>
                  <span className="pill">
                    {item.kind === 'contemporary' ? 'مفهوم معاصر' : book?.title || 'من المتون'}
                  </span>
                </div>

                <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.8, color: 'var(--ink)' }}>
                  {item.meaning}
                </p>

                {item.trap && (
                  <div className="musharrih-trap">
                    <AlertTriangle size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <strong style={{ color: 'var(--accent)', fontSize: 13 }}>كيف يُلبَّس عليك؟ </strong>
                      <span style={{ fontSize: 13.5, color: 'var(--ink-2)' }}>{item.trap}</span>
                    </div>
                  </div>
                )}

                {item.alternative && (
                  <div className="card-soft" style={{ padding: '8px 11px', fontSize: 13, color: 'var(--ink-2)' }}>
                    <strong style={{ color: 'var(--brand)' }}>البديل الواعي: </strong>
                    {item.alternative}
                  </div>
                )}

                {item.quote && (
                  <blockquote style={{ margin: 0, padding: '8px 12px', borderInlineStart: '3px solid var(--border-strong)', fontFamily: 'var(--font-book)', fontSize: 16, lineHeight: 1.8, color: 'var(--ink-2)' }}>
                    «{item.quote}»
                  </blockquote>
                )}

                <div className="row-wrap" style={{ marginTop: 'auto', paddingTop: 4, gap: 8 }}>
                  {item.bookId && item.page ? (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 38, fontSize: 13 }}
                      onClick={() => openReader(item.bookId!, item.page!)}
                    >
                      <BookOpen size={15} /> افتح في الكتاب (ص {toArNum(item.page)})
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ minHeight: 38, fontSize: 13 }}
                    onClick={() => void handleSaveToSrs(item)}
                  >
                    <BookmarkPlus size={15} /> أضف للتثبيت المتباعد
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
