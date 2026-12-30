import React, { useMemo, useRef } from 'react';
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { toArNum } from '../lib/arabic';

export function LiveBookShelf() {
  const { catalog, openReader, progressMap, navigateTo } = useJidhr();
  const railRef = useRef<HTMLDivElement | null>(null);

  const books = useMemo(() => catalog?.books || [], [catalog?.books]);
  if (books.length === 0) return null;

  const scrollShelf = (direction: 'next' | 'prev') => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.72));
    // In RTL horizontal scroll containers, negative scrollLeft moves forward (left)
    el.scrollBy({
      left: direction === 'next' ? -step : step,
      behavior: 'smooth',
    });
  };

  return (
    <section className="card shelf-showcase stack" style={{ gap: 14 }} aria-label="رفّ مكتبة جِذر">
      <div className="row-between" style={{ gap: 10 }}>
        <div className="stack" style={{ gap: 2 }}>
          <h2 className="h2" style={{ margin: 0 }}>مكتبة التأسيس والسكينة والأدب</h2>
          <span className="muted" style={{ fontSize: 13 }}>
            {toArNum(books.length)} كتابًا بأغلفتها الأصلية — اسحب الرفّ أو استخدم الأسهم، واضغط على أي كتاب للقراءة فورًا
          </span>
        </div>

        <div className="row-wrap" style={{ gap: 6 }}>
          <button
            type="button"
            className="icon-btn"
            aria-label="الكتب السابقة في الرفّ"
            title="السابق"
            onClick={() => scrollShelf('prev')}
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="الكتب التالية في الرفّ"
            title="التالي"
            onClick={() => scrollShelf('next')}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 44, fontSize: 13 }}
            onClick={() => navigateTo('paths')}
          >
            كل المسارات
          </button>
        </div>
      </div>

      {/* User-controlled smooth RTL book rail */}
      <div ref={railRef} className="shelf-viewport" dir="rtl">
        <div className="shelf-track">
          {books.map((book) => {
            const prog = progressMap[book.id];
            const hasStarted = Boolean(prog && (prog.currentPage > 1 || prog.status === 'completed'));
            const pct = hasStarted && prog
              ? Math.min(100, Math.round((prog.currentPage / Math.max(1, book.pageCount)) * 100))
              : 0;
            return (
              <button
                key={book.id}
                type="button"
                className="shelf-book-tile"
                onClick={() => openReader(book.id, prog?.currentPage || 1)}
              >
                <div className="book-3d-frame">
                  <img
                    src={book.cover}
                    alt={book.title}
                    className="shelf-book-img"
                    width={180}
                    height={270}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="book-spine-sheen" aria-hidden="true" />
                </div>
                {pct > 0 && (
                  <div className="shelf-prog-bar" aria-label={`نسبة التقدّم ${toArNum(pct)}٪`}>
                    <div className="shelf-prog-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                )}
                <div className="shelf-book-meta">
                  <span className="shelf-book-title">{book.title}</span>
                  <span className="shelf-book-author">{book.author}</span>
                  <span className="shelf-book-cta">
                    <BookOpen size={12} /> {hasStarted ? `متابعة · ص ${toArNum(prog?.currentPage || 1)}` : 'اقرأ الآن'}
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

