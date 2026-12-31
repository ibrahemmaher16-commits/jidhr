import React, { useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  HelpCircle,
} from 'lucide-react';
import { CertificateModal } from '../components/CertificateModal';
import { PathQuizModal } from '../components/PathQuizModal';
import { QuizModal } from '../components/QuizModal';
import { quizKey, useJidhr } from '../context/JidhrContext';
import { formatMinutesAr, toArNum } from '../lib/arabic';
import type { BookSummary } from '../types';

const SHORT_PATH_LABELS: Record<string, string> = {
  P0: 'البداية · كسر التشتّت',
  P1: 'البناء المنهجي',
  P2: 'الذوق وفقه اللغة',
  P3: 'الوعي الفكري والسنن',
  P4: 'الأصول والتزكية',
  P5: 'فقه النفس والسكينة',
  P6: 'الشعر والأدب والفصاحة',
  P7: 'التاريخ والسيرة والحضارة',
};

const FOUNDATIONAL_GUIDE_IDS = new Set(['B-00', 'B-39', 'B-40']);

/** Calm 2-tone heritage palette: forest green for foundational/core paths, warm amber for language/calm/literature */
function getPathToneColor(pathId: string): string {
  return ['P2', 'P5', 'P6'].includes(pathId) ? 'var(--accent)' : 'var(--brand)';
}

function getBookTypeLabel(book: BookSummary): string {
  if (FOUNDATIONAL_GUIDE_IDS.has(book.id)) return 'دليل تأسيسي';
  return 'نص كامل';
}

export function PathsView() {
  const {
    user,
    catalog,
    catalogLoading,
    booksById,
    progressMap,
    quizResults,
    hasChosenPath,
    effectivePrefs,
    updatePreferences,
    openReader,
    showToast,
  } = useJidhr();

  const [selectedPathId, setSelectedPathId] = useState<string>(effectivePrefs.activePathId || 'P0');
  const [quizOpen, setQuizOpen] = useState(false);
  const [examBook, setExamBook] = useState<BookSummary | null>(null);
  const [certBook, setCertBook] = useState<BookSummary | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);

  const scrollMobilePaths = (dir: 'next' | 'prev') => {
    const el = sidebarRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'next' ? -230 : 230, behavior: 'smooth' });
  };

  if (catalogLoading || !catalog) {
    return (
      <div className="card">
        <p className="muted">جارٍ تحميل المسارات التأسيسية…</p>
      </div>
    );
  }

  const activePath = catalog.paths.find((p) => p.id === selectedPathId) || catalog.paths[0];
  const activePathIndex = Math.max(0, catalog.paths.findIndex((p) => p.id === activePath.id));
  const pathBooks = activePath.bookIds.map((id) => booksById[id]).filter(Boolean);
  const isActiveAdopted = hasChosenPath && effectivePrefs.activePathId === activePath.id;

  const handleAdoptPath = async (pathId: string, title: string) => {
    await updatePreferences({ activePathId: pathId });
    showToast(`تم اعتماد «${title}» مسارًا نشطًا لك`);
  };

  const certExamResult = certBook ? quizResults[quizKey(certBook.id, 'book', 0)] : null;

  return (
    <div className="stack" style={{ gap: 18 }}>
      {/* Clean Page Header */}
      <header className="row-between" style={{ gap: 12 }}>
        <div>
          <h1 className="h1" style={{ marginBottom: 4 }}>المسارات التأسيسية</h1>
          <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>
            ثمانية مسارات متدرّجة من الصفر إلى التأسيس؛ كل كتاب فيها كامل من الجلدة للجلدة.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => setQuizOpen(true)}>
          <Compass size={16} />
          حدّد مسارك في ٦٠ ثانية
        </button>
      </header>
      {quizOpen && <PathQuizModal onClose={() => setQuizOpen(false)} />}

      {/* 2-Column Editorial Master-Detail Layout (Sticky Sidebar on Desktop, Navigable Rail on Mobile) */}
      <div className="paths-master-layout">
        <div className="paths-rail-column">
          <div className="paths-mobile-hint">
            <span className="muted" style={{ fontSize: 12.5, fontWeight: 700 }}>
              المسار {toArNum(activePathIndex + 1)} من {toArNum(catalog.paths.length)} · اسحب للتنقّل
            </span>
            <div className="row-wrap" style={{ gap: 6 }}>
              <button
                type="button"
                className="icon-btn"
                aria-label="المسارات السابقة"
                onClick={() => scrollMobilePaths('prev')}
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="المسارات التالية"
                onClick={() => scrollMobilePaths('next')}
              >
                <ChevronLeft size={18} />
              </button>
            </div>
          </div>

          <div className="paths-sidebar-shell">
            <nav ref={sidebarRef} className="paths-sidebar" role="tablist" aria-label="المسارات التأسيسية">
              {catalog.paths.map((p) => {
                const selected = activePath.id === p.id;
                const isAdopted = hasChosenPath && effectivePrefs.activePathId === p.id;
                const totalCount = p.bookIds.length;
                const doneCount = p.bookIds.filter((id) => progressMap[id]?.status === 'completed').length;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`path-tile${selected ? ' active' : ''}`}
                    onClick={() => setSelectedPathId(p.id)}
                  >
                    <span className="path-tile-head">
                      <span className="path-tile-dot" style={{ background: getPathToneColor(p.id) }} aria-hidden="true" />
                      <span className="path-tile-title">{SHORT_PATH_LABELS[p.id] || p.title}</span>
                      {isAdopted && <span className="path-active-badge">نشط</span>}
                    </span>
                    <span className="path-tile-meta">
                      <span>{toArNum(totalCount)} كتب</span>
                      <span>·</span>
                      <span>{toArNum(p.estimatedWeeks)} أسابيع</span>
                      {doneCount > 0 && (
                        <>
                          <span>·</span>
                          <span style={{ color: 'var(--brand)', fontWeight: 700 }}>{toArNum(doneCount)} مكتمل</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Active Path Detail Pane */}
        <div className="paths-detail-pane">
          <section className="path-hero-clean" style={{ borderInlineStart: `5px solid ${getPathToneColor(activePath.id)}` }}>
            <div className="row-between" style={{ gap: 12 }}>
              <div className="stack" style={{ gap: 4 }}>
                <div className="row-wrap" style={{ gap: 6 }}>
                  <span className="pill pill-brand">{activePath.level}</span>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {toArNum(pathBooks.length)} كتب كاملة · {toArNum(activePath.estimatedWeeks)} أسابيع
                  </span>
                </div>
                <h2 className="h2" style={{ fontSize: 22, margin: '4px 0 0' }}>{activePath.title}</h2>
                <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>{activePath.subtitle}</p>
              </div>
              <button
                type="button"
                className={isActiveAdopted ? 'btn btn-secondary' : 'btn btn-primary'}
                onClick={() => void handleAdoptPath(activePath.id, activePath.title)}
              >
                <GraduationCap size={17} />
                {isActiveAdopted ? 'مسارك النشط حاليًا' : 'اعتمد هذا المسار'}
              </button>
            </div>

            <details className="path-study-details">
              <summary>
                <span>لماذا بُني هذا المسار بهذا الترتيب؟ (عرض الدراسة المنهجية)</span>
                <ChevronDown size={15} className="study-chev" />
              </summary>
              <p style={{ margin: '10px 0 4px', color: 'var(--ink-2)', fontSize: 14 }}>{activePath.description}</p>
              <div className="study-grid">
                {activePath.whoIsItFor && (
                  <div className="study-cell">
                    <strong>١. لمن هذا المسار؟</strong>
                    <p>{activePath.whoIsItFor}</p>
                  </div>
                )}
                {activePath.skillBuilt && (
                  <div className="study-cell">
                    <strong>٢. ما الملكة المعرفية التي يبنيها؟</strong>
                    <p>{activePath.skillBuilt}</p>
                  </div>
                )}
                {activePath.sequenceRationale && (
                  <div className="study-cell">
                    <strong>٣. لماذا هذا الترتيب بالذات؟</strong>
                    <p>{activePath.sequenceRationale}</p>
                  </div>
                )}
                {activePath.masteryOutcome && (
                  <div className="study-cell">
                    <strong>٤. كيف تقيس استفادتك وإتقانك؟</strong>
                    <p>{activePath.masteryOutcome}</p>
                  </div>
                )}
              </div>
            </details>
          </section>

          {/* Ordered Books in Reader */}
          <section className="stack" style={{ gap: 12 }}>
            <h3 className="h3" style={{ margin: 0 }}>كتب المسار بالترتيب المنهجي</h3>
            <div className="grid-2">
              {pathBooks.map((book, idx) => {
                const prog = progressMap[book.id];
                const curPage = prog?.currentPage || 0;
                const pct = curPage > 0 ? Math.min(100, Math.round((curPage / Math.max(1, book.pageCount)) * 100)) : 0;
                const isDone = prog?.status === 'completed';
                const bookExam = quizResults[quizKey(book.id, 'book', 0)];
                const typeLabel = getBookTypeLabel(book);

                return (
                  <article key={book.id} className="path-book-card">
                    <div className="path-book-cover-wrap">
                      <img
                        src={book.cover}
                        alt={book.title}
                        className="path-book-cover"
                        width={86}
                        height={126}
                        decoding="sync"
                      />
                      <span className="path-book-order" aria-label={`الكتاب رقم ${toArNum(idx + 1)}`}>
                        {toArNum(idx + 1)}
                      </span>
                    </div>
                    <div className="book-card-body">
                      <div className="row-between" style={{ gap: 6 }}>
                        <h4 className="h3" style={{ margin: 0, fontSize: 16, lineHeight: 1.4 }}>{book.title}</h4>
                        {isDone ? (
                          <span className="pill pill-brand"><CheckCircle2 size={13} /> مكتمل</span>
                        ) : pct > 0 ? (
                          <span className="pill pill-brand">{toArNum(pct)}٪</span>
                        ) : (
                          <span className="pill" style={{ fontSize: 11 }}>{typeLabel}</span>
                        )}
                      </div>
                      <div className="meta-row" style={{ fontSize: 12.5 }}>
                        <span>{book.author}</span>
                        <span>·</span>
                        <span>{toArNum(book.pageCount)} ص</span>
                        <span>·</span>
                        <span>{formatMinutesAr(book.estMinutes)}</span>
                      </div>

                      <p className="path-book-why">{book.whyOrder}</p>

                      {pct > 0 && (
                        <div className="prog-track" style={{ marginTop: 4 }}>
                          <div className="prog-fill" style={{ width: `${pct}%` }} />
                        </div>
                      )}

                      <div className="row-wrap" style={{ marginTop: 'auto', paddingTop: 8, gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: 38, fontSize: 13 }}
                          onClick={() => openReader(book.id, curPage || 1)}
                        >
                          <BookOpen size={15} />
                          {curPage > 0 ? `أكمل من ص ${toArNum(curPage)}` : 'ابدأ القراءة'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: 38, fontSize: 12.5 }}
                          onClick={() => setExamBook(book)}
                        >
                          <HelpCircle size={15} />
                          {bookExam?.passed ? `إتقان ${toArNum(bookExam.score)}/${toArNum(bookExam.total)}` : 'اختبار الفهم'}
                        </button>
                        {bookExam?.passed && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ minHeight: 38, fontSize: 12.5 }}
                            onClick={() => setCertBook(book)}
                          >
                            <Award size={15} color="var(--accent)" />
                            الشهادة
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {examBook && (
        <QuizModal
          bookId={examBook.id}
          bookTitle={examBook.title}
          author={examBook.author}
          pathTitle={activePath.title}
          scope="book"
          onClose={() => setExamBook(null)}
        />
      )}

      {certBook && certExamResult && (
        <CertificateModal
          readerDefaultName={user?.displayName || 'قارئ جِذر'}
          bookTitle={certBook.title}
          author={certBook.author}
          pathTitle={activePath.title}
          score={certExamResult.score}
          total={certExamResult.total}
          completedAt={certExamResult.updatedAt}
          onClose={() => setCertBook(null)}
        />
      )}
    </div>
  );
}
