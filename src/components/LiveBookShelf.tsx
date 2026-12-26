import React, { useMemo, useState } from 'react';
import { BookOpen, Pause, Play, Sparkles } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { toArNum } from '../lib/arabic';

export function LiveBookShelf() {
  const { catalog, openReader, progressMap, navigateTo } = useJidhr();
  const [paused, setPaused] = useState(false);

  const books = useMemo(() => catalog?.books || [], [catalog?.books]);
  if (books.length === 0) return null;

  // Duplicate list once for seamless infinite CSS marquee loop
  const trackBooks = [...books, ...books];

  return (
    <section className="card shelf-showcase stack" style={{ gap: 14 }} aria-label="رفّ مكتبة جِذر الحيّ">
      <div className="row-between" style={{ gap: 10 }}>
        <div className="stack" style={{ gap: 2 }}>
          <div className="row-wrap" style={{ gap: 8 }}>
            <span className="pill pill-brand">
              <Sparkles size={13} /> رفّ المكتبة الحيّ
            </span>
            <span className="muted" style={{ fontSize: 12.5 }}>
              {toArNum(books.length)} كتابًا بأغلفتها الأصلية — اضغط على أي كتاب للقراءة فورًا
            </span>
          </div>
          <h2 className="h2" style={{ margin: '2px 0 0' }}>مكتبة التأسيس والسكينة والأدب</h2>
        </div>

        <div className="row-wrap" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: 38, paddingInline: 12, fontSize: 12.5 }}
            onClick={() => setPaused((v) => !v)}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
            <span>{paused ? 'تشغيل الحركة' : 'إيقاف الحركة'}</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 38, fontSize: 13 }}
            onClick={() => navigateTo('paths')}
          >
            كل المسارات
          </button>
        </div>
      </div>

      {/* Marquee viewport (LTR track for smooth infinite translateX, RTL content inside cards) */}
      <div className={`shelf-viewport${paused ? ' is-paused' : ''}`} dir="ltr">
        <div className="shelf-track">
          {trackBooks.map((book, i) => {
            const isDup = i >= books.length;
            const prog = progressMap[book.id];
            const pct = prog ? Math.min(100, Math.round((prog.currentPage / Math.max(1, book.pageCount)) * 100)) : 0;
            return (
              <button
                key={`${book.id}-${i}`}
                type="button"
                className="shelf-book-tile"
                dir="rtl"
                tabIndex={isDup ? -1 : 0}
                aria-hidden={isDup ? true : undefined}
                onClick={() => openReader(book.id, prog?.currentPage || 1)}
              >
                <div className="book-3d-frame">
                  <img
                    src={book.cover}
                    alt={isDup ? '' : book.title}
                    className="shelf-book-img"
                    width={180}
                    height={270}
                    loading={isDup ? 'lazy' : 'eager'}
                    decoding={isDup ? 'async' : 'sync'}
                  />
                  <span className="book-spine-sheen" aria-hidden="true" />
                  {pct > 0 && (
                    <span className="shelf-prog-badge">{toArNum(pct)}٪</span>
                  )}
                </div>
                <div className="shelf-book-meta">
                  <span className="shelf-book-title">{book.title}</span>
                  <span className="shelf-book-author">{book.author}</span>
                  <span className="shelf-book-cta">
                    <BookOpen size={12} /> {pct > 0 ? 'متابعة' : 'تصفّح'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
