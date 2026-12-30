import React, { useMemo, useState } from 'react';
import { Award, BookMarked, BookOpen, Brain, CheckCircle2, Compass, Crown, User as UserIcon } from 'lucide-react';
import { AwarenessDashboard } from '../components/AwarenessDashboard';
import { CertificateModal } from '../components/CertificateModal';
import { SeasonalChallengesSection } from '../components/SeasonalChallengesSection';
import { useJidhr } from '../context/JidhrContext';
import { toArNum } from '../lib/arabic';
import type { BookSummary } from '../types';

export function ProfileView() {
  const {
    user,
    profile,
    catalog,
    booksById,
    pathsById,
    progressMap,
    highlights,
    terms,
    stations,
    quizResults,
    openAuthModal,
    openReader,
    navigateTo,
  } = useJidhr();

  const [certBook, setCertBook] = useState<{ book: BookSummary; score: number; total: number; updatedAt: number } | null>(null);

  const summary = useMemo(() => {
    const allProgs = Object.values(progressMap);
    const activeBooks = allProgs
      .map((p) => {
        const book = booksById[p.bookId];
        if (!book) return null;
        const pct = Math.min(100, Math.round((p.currentPage / Math.max(1, book.pageCount)) * 100));
        return { book, prog: p, pct };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => (b.prog.updatedAt || 0) - (a.prog.updatedAt || 0));

    const earnedCerts = Object.values(quizResults)
      .filter((q) => q.scope === 'book' && q.passed)
      .map((q) => {
        const book = booksById[q.bookId];
        if (!book) return null;
        return { book, score: q.score, total: q.total, updatedAt: q.updatedAt };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const totalPages = allProgs.reduce((acc, p) => acc + Math.max(0, p.currentPage - 1), 0);
    return { activeBooks, earnedCerts, totalPages };
  }, [progressMap, booksById, quizResults]);

  const planLabel = profile?.planTier === 'pro' ? 'جِذر بلس' : 'الباقة التأسيسية (كل المزايا مجانية الآن)';
  const hasProfileActivity =
    summary.totalPages > 0 ||
    highlights.length > 0 ||
    terms.length > 0 ||
    stations.length > 0 ||
    summary.earnedCerts.length > 0;

  return (
    <div className="stack">
      {/* Reader Identity Header */}
      <section className="hero-card stack" style={{ gap: 14 }}>
        <div className="row-between" style={{ gap: 12 }}>
          <div className="row-wrap" style={{ gap: 14 }}>
            <div
              style={{
                width: 62,
                height: 62,
                borderRadius: 18,
                background: 'var(--brand)',
                color: 'var(--on-brand)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 26,
                fontWeight: 700,
                fontFamily: 'var(--font-book)',
                flexShrink: 0,
              }}
            >
              {user?.displayName?.trim()?.[0] || <UserIcon size={28} />}
            </div>
            <div className="stack" style={{ gap: 4 }}>
              <div className="row-wrap" style={{ gap: 10 }}>
                <span className="hero-kicker" style={{ marginBottom: 0 }}>ملف القارئ المعرفي</span>
                <span className="muted" style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Crown size={13} color="var(--accent)" /> {planLabel}
                </span>
              </div>
              <h1 className="h1" style={{ margin: '2px 0 0', fontSize: 26 }}>
                {user ? user.displayName || 'قارئ جِذر' : 'معاينة ملف القارئ المعرفي'}
              </h1>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                {user
                  ? 'خريطتك التراكمية في القراءة المنهجية، شهادات الإتقان، وبوصلة الدوائر الأربع للوعي.'
                  : 'سجّل حسابًا مجانيًا ليُحفظ ملفك المعرفي وشهاداتك وتقدّمك عبر كل أجهزتك.'}
              </p>
            </div>
          </div>

          <div className="row-wrap" style={{ gap: 8 }}>
            {!user && (
              <button type="button" className="btn btn-primary" onClick={() => openAuthModal('signup')}>
                أنشئ ملفك المجاني
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => navigateTo('plus')}>
              <Crown size={16} color="var(--accent)" />
              عن جِذر بلس
            </button>
          </div>
        </div>

        {/* Summary KPI Strip — Only Shown Once Reader Has Real Activity */}
        {hasProfileActivity ? (
          <div className="grid-3">
            <div className="card-soft" style={{ padding: 14 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>الصفحات المقروءة</span>
              <div className="h2" style={{ margin: '4px 0 0' }}>{toArNum(summary.totalPages)} صفحة</div>
            </div>
            <div className="card-soft" style={{ padding: 14 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>حصاد الخزانة والتثبيت</span>
              <div className="h2" style={{ margin: '4px 0 0' }}>
                {toArNum(highlights.length)} فائدة · {toArNum(terms.length)} مصطلح
              </div>
            </div>
            <div className="card-soft" style={{ padding: 14 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>الشهادات والمحطات</span>
              <div className="h2" style={{ margin: '4px 0 0' }}>
                {toArNum(summary.earnedCerts.length)} شهادة · {toArNum(stations.length)} محطة
              </div>
            </div>
          </div>
        ) : (
          <div className="card-soft row-between" style={{ padding: '14px 16px', gap: 12 }}>
            <span className="muted" style={{ fontSize: 13.5 }}>
              ستظهر هنا إحصائيات صفحاتك وفوائدك وشهاداتك تلقائيًا بمجرد قراءة أول صفحة أو حفظ أول فائدة.
            </span>
            <button type="button" className="btn btn-primary" onClick={() => openReader('B-00', 1)}>
              <BookOpen size={16} /> ابدأ أول صفحة
            </button>
          </div>
        )}
      </section>

      {/* Awareness Compass + Mastery Rank + 28-Day Heatmap */}
      <AwarenessDashboard />

      {/* Earned Certificates Gallery */}
      <section className="card stack" style={{ gap: 14 }}>
        <div className="row-between">
          <div>
            <span className="section-eyebrow" style={{ color: 'var(--accent)', marginBottom: 4 }}>
              <Award size={13} /> معرض شهادات الإتقان
            </span>
            <h2 className="h2" style={{ margin: 0 }}>الشهادات التي نِلتَها</h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => navigateTo('paths')}>
            <Compass size={16} /> اختبر فهمك في كتاب جديد
          </button>
        </div>

        {summary.earnedCerts.length > 0 ? (
          <div className="grid-2">
            {summary.earnedCerts.map((c) => (
              <article key={c.book.id} className="book-card" style={{ borderColor: 'var(--accent)' }}>
                <img src={c.book.cover} alt={c.book.title} className="book-cover" decoding="async" />
                <div className="book-card-body">
                  <span className="pill pill-brand" style={{ alignSelf: 'flex-start' }}>
                    <Award size={13} /> إتقان {toArNum(c.score)} / {toArNum(c.total)}
                  </span>
                  <h3 className="h3" style={{ margin: '2px 0' }}>{c.book.title}</h3>
                  <span className="muted" style={{ fontSize: 13 }}>{c.book.author}</span>
                  <div className="row-wrap" style={{ marginTop: 'auto', paddingTop: 8 }}>
                    <button type="button" className="btn btn-primary" onClick={() => setCertBook(c)}>
                      <Award size={15} /> عرض وتحميل الشهادة
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="card-soft row-between" style={{ padding: 16 }}>
            <div className="row-wrap" style={{ gap: 10 }}>
              <Award size={20} color="var(--accent)" />
              <span className="muted">
                أكمل أي كتاب واجتز «اختبار الفهم» الخاص به لتصدر لك شهادة إتمام عربية فاخرة قابلة للتحميل هنا.
              </span>
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => navigateTo('paths')}>
              استعرض الكتب ({toArNum(catalog?.books.length || 21)})
            </button>
          </div>
        )}
      </section>

      {/* Books In Progress & Completed */}
      <section className="card stack" style={{ gap: 14 }}>
        <div className="row-between">
          <div>
            <h2 className="h2" style={{ margin: 0 }}>مكتبتك المقروءة والجارية</h2>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>كل كتاب فتحته وتقدّمك الحالي فيه.</p>
          </div>
          <div className="row-wrap" style={{ gap: 6 }}>
            <button type="button" className="btn btn-ghost" onClick={() => navigateTo('vault')}>
              <BookMarked size={15} /> الخزانة
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => navigateTo('review')}>
              <Brain size={15} /> التثبيت
            </button>
          </div>
        </div>

        {summary.activeBooks.length > 0 ? (
          <div className="grid-2">
            {summary.activeBooks.map(({ book, prog, pct }) => (
              <article key={book.id} className="book-card">
                <img src={book.cover} alt={book.title} className="book-cover" decoding="async" />
                <div className="book-card-body">
                  <div className="row-between">
                    <h3 className="h3" style={{ margin: 0 }}>{book.title}</h3>
                    <span className="pill pill-brand">
                      {prog.status === 'completed' ? <><CheckCircle2 size={12} /> مكتمل</> : `${toArNum(pct)}٪`}
                    </span>
                  </div>
                  <span className="muted" style={{ fontSize: 13 }}>{book.author}</span>
                  <div className="prog-track" style={{ margin: '6px 0' }}>
                    <div className="prog-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ alignSelf: 'flex-start', marginTop: 'auto' }}
                    onClick={() => openReader(book.id, prog.currentPage || 1)}
                  >
                    <BookOpen size={15} /> متابعة من ص {toArNum(prog.currentPage || 1)}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="card-soft row-between" style={{ padding: 16 }}>
            <span className="muted">لم تبدأ كتابًا بعد — افتح «الخروج من التيه» لتبدأ أول خطوة في رحلتك المعرفية.</span>
            <button type="button" className="btn btn-primary" onClick={() => openReader('B-00', 1)}>
              <BookOpen size={16} /> ابدأ الآن
            </button>
          </div>
        )}
      </section>

      {/* Seasonal Challenges */}
      <SeasonalChallengesSection />

      {certBook && (
        <CertificateModal
          readerDefaultName={user?.displayName || 'قارئ جِذر'}
          bookTitle={certBook.book.title}
          author={certBook.book.author}
          pathTitle={pathsById[certBook.book.pathId]?.title || 'مسار تأسيسي في جِذر'}
          score={certBook.score}
          total={certBook.total}
          completedAt={certBook.updatedAt}
          onClose={() => setCertBook(null)}
        />
      )}
    </div>
  );
}
