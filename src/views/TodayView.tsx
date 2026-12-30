import React, { useState } from 'react';
import { Award, BookOpen, Brain, Compass, Feather, Flame, RefreshCw, ArrowLeft } from 'lucide-react';
import { LiveBookShelf } from '../components/LiveBookShelf';
import { MoodCheckinCard } from '../components/MoodCheckinCard';
import { PathQuizModal } from '../components/PathQuizModal';
import { useJidhr } from '../context/JidhrContext';
import { formatMinutesAr, toArNum, todayYmd } from '../lib/arabic';

const DAILY_GEMS = [
  {
    kind: 'شعر وحكمة',
    text: 'تعلّم فليس المرءُ يُولَدُ عالِمًا — وليس أخو عِلمٍ كمن هو جاهلُ',
    source: 'الإمام الشافعي',
    note: 'البداية المتواضعة كل يوم بعشر دقائق تصنع خلال عام فرقًا لا يصنعه الحماس المنقطع.',
  },
  {
    kind: 'سكينة ونفس',
    text: 'اطمئنانُ النفس يبدأ حين تكفّ عن ملاحقة الضجيج العاجل، وتخلو بصفحةٍ هادئةٍ تُعيد لقلبك ترتيبه.',
    source: 'منهج السكينة في جِذر',
    note: 'جرّب اليوم جلسة قراءة هادئة مدتها ١٠ دقائق بعيدًا عن إشعارات الهاتف.',
  },
  {
    kind: 'وعي ومنهج',
    text: 'القراءة ليست هواية لملء الفراغ؛ إنما هي وسيلة لإطالة عمرك المعنوي وفهم العالم بنظارة واعية.',
    source: 'دليل الخروج من التيه',
    note: 'قبل كل كتاب اسأل: لماذا أقرؤه؟ وما الأثر الذي أريده بعد إتمامه؟',
  },
  {
    kind: 'فصاحة وبيان',
    text: 'اللغة هي ذراع العقل؛ فبقدر رهافة لسانك العربي تلتقط المعاني الدقيقة في كل علمٍ تقرؤه.',
    source: 'بوابة الذوق العربي',
    note: 'اقرأ صفحتين بصوت مسموع أسبوعيًا من الأدب الفصيح لترى أثرها في سلاسة كلامك.',
  },
  {
    kind: 'عالم الأفكار',
    text: 'لا تنهض الأمم بتكديس الأشياء، بل حين تُصلح عالم أفكارها وتُميّز بين الفكرة الحية والفكرة الميتة.',
    source: 'من روح فكر مالك بن نبي',
    note: 'دوّن فائدة واحدة اليوم بأسلوبك الخاص؛ فالكتابة هي ما يثبّت الفكرة في العقل.',
  },
];

export function TodayView() {
  const {
    user,
    openAuthModal,
    catalog,
    booksById,
    pathsById,
    profile,
    effectivePrefs,
    latestReadBookId,
    progressMap,
    highlights,
    terms,
    stations,
    openReader,
    navigateTo,
  } = useJidhr();
  const [quizOpen, setQuizOpen] = useState(false);
  const daySeed = new Date().getDate() % DAILY_GEMS.length;
  const [gemIdx, setGemIdx] = useState(daySeed);
  const dailyGem = DAILY_GEMS[gemIdx % DAILY_GEMS.length];

  const today = todayYmd();
  const activePath = pathsById[effectivePrefs.activePathId] || catalog?.paths[0];
  const lastBook = (latestReadBookId && booksById[latestReadBookId]) ||
    (activePath && booksById[activePath.bookIds[0]]) ||
    catalog?.books[0];

  const lastProg = lastBook ? progressMap[lastBook.id] : undefined;
  const currentPage = lastProg?.currentPage || 1;
  const hasStartedLastBook = Boolean(lastProg && (lastProg.currentPage > 1 || lastProg.status === 'completed'));

  const pagesToday = Object.values(progressMap).reduce(
    (sum, p) => sum + (p.lastReadDay === today ? p.pagesReadToday || 0 : 0),
    0
  );
  const dailyTarget = effectivePrefs.dailyPages || 6;
  const dailyPct = Math.min(100, Math.round((pagesToday / Math.max(1, dailyTarget)) * 100));

  const dueTerms = terms.filter((t) => t.srsDueAt <= Date.now());
  const morningHighlights = highlights.slice(0, 3);
  const hasReaderActivity =
    pagesToday > 0 ||
    Object.values(progressMap).some((p) => p.currentPage > 1 || p.status === 'completed') ||
    highlights.length > 0 ||
    terms.length > 0 ||
    stations.length > 0 ||
    (profile?.streakDays || 0) > 0;

  // Featured 3D covers for the editorial Hero stage
  const heroShowcaseBooks = ['B-00', 'B-32', 'B-24']
    .map((id) => booksById[id])
    .filter(Boolean);

  return (
    <div className="stack" style={{ gap: 20 }}>
      {/* 1. Calm Editorial Hero Stage */}
      <section className="hero-card hero-stage">
        <div className="hero-aurora hero-aurora-1" aria-hidden="true" />
        <div className="hero-aurora hero-aurora-2" aria-hidden="true" />

        <div className="hero-stage-grid">
          <div className="hero-stage-copy">
            <span className="hero-kicker">منصة القراءة المنهجية العربية</span>
            <h1 className="h1">
              {user
                ? `أهلًا بك يا ${user.displayName?.split(' ')[0] || 'قارئ جِذر'}`
                : 'مكتبةٌ منهجية للقارئ العربي لبناء الوعي والسكينة'}
            </h1>
            <p className="muted" style={{ maxWidth: 560, margin: '0 0 18px', fontSize: 15.5, lineHeight: 1.8 }}>
              لمن يريد البدء من الصفر أو استعادة تركيزه: سبعة مسارات متدرّجة من الكتب الكاملة، مع تظليلٍ حيّ ومعجمٍ فوري ومراجعةٍ تُثبّت ما تقرأ.
            </p>
            <div className="row-wrap">
              {lastBook && (
                <button type="button" className="btn btn-primary" onClick={() => openReader(lastBook.id, currentPage)}>
                  <BookOpen size={18} />
                  {hasStartedLastBook
                    ? `أكمل «${lastBook.title}» من ص ${toArNum(currentPage)}`
                    : `ابدأ «${lastBook.title}» من الصفحة الأولى`}
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setQuizOpen(true)}>
                <Compass size={17} />
                حدّد مسارك في ٦٠ ثانية
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => navigateTo('paths')}>
                استكشف المسارات السبعة
              </button>
              {!user && (
                <button type="button" className="btn btn-ghost" onClick={() => openAuthModal('signup')}>
                  أنشئ حسابًا مجانيًا لحفظ تقدّمك
                </button>
              )}
            </div>
          </div>

          {heroShowcaseBooks.length > 0 && (
            <div className="hero-floating-stack" aria-label="كتب مختارة من مكتبة جِذر">
              {heroShowcaseBooks.map((bk, idx) => (
                <button
                  key={bk.id}
                  type="button"
                  className={`hero-float-book hero-float-${idx}`}
                  title={`افتح «${bk.title}»`}
                  onClick={() => openReader(bk.id, progressMap[bk.id]?.currentPage || 1)}
                >
                  <img
                    src={bk.cover}
                    alt={bk.title}
                    width={220}
                    height={330}
                    fetchPriority={idx === 0 ? 'high' : 'auto'}
                    decoding="sync"
                  />
                  <span className="book-spine-sheen" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
      {quizOpen && <PathQuizModal onClose={() => setQuizOpen(false)} />}

      {/* 2. Daily Focus Strip — Real Data Only (No Zero Cards for New Visitors) */}
      {hasReaderActivity ? (
        <section className="grid-3">
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="row-between">
              <span className="muted">وِرد اليوم</span>
              <span className="muted" style={{ fontSize: 13, fontWeight: 700, color: 'var(--brand)' }}>{toArNum(dailyPct)}٪</span>
            </div>
            <div className="h2" style={{ margin: 0 }}>
              {toArNum(pagesToday)} <span className="muted">/ {toArNum(dailyTarget)} صفحة</span>
            </div>
            <div className="prog-track">
              <div className="prog-fill" style={{ width: `${dailyPct}%` }} />
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
              هدفك اليومي: نحو {formatMinutesAr(effectivePrefs.dailyMinutes)}
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', marginTop: 'auto' }}
              onClick={() => navigateTo('plans')}
            >
              ضبط خطتي اليومية
            </button>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="row-between">
              <span className="muted">جلسة التثبيت المتباعد</span>
              <Brain size={18} color="var(--brand)" />
            </div>
            <div className="h2" style={{ margin: 0 }}>
              {toArNum(dueTerms.length)} <span className="muted">بطاقة مستحقة</span>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
              {terms.length > 0
                ? `إجمالي مصطلحاتك: ${toArNum(terms.length)} مصطلح محفوظ`
                : 'اقتنص أول مصطلح من القارئ لتبدأ التثبيت الذكي.'}
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', marginTop: 'auto' }}
              onClick={() => navigateTo('review')}
            >
              ابدأ مراجعة ٥ دقائق
            </button>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="row-between">
              <span className="muted">حصادك المعرفي</span>
              <Flame size={18} color="var(--accent)" />
            </div>
            <div className="h2" style={{ margin: 0 }}>
              {toArNum(highlights.length + stations.length)} <span className="muted">فائدة وخلاصة</span>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
              سلسلة الانتظام: {toArNum(profile?.streakDays || 0)} يوم · {toArNum(stations.length)} محطة موثّقة
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', marginTop: 'auto' }}
              onClick={() => navigateTo('vault')}
            >
              افتح الخزانة المعرفية
            </button>
          </div>
        </section>
      ) : (
        <section className="card sample-vault-strip" aria-label="نموذج فائدة حقيقية من الخزانة">
          <div className="stack" style={{ gap: 6, flex: '1 1 320px' }}>
            <span className="section-eyebrow">نموذج من الخزانة المعرفية · الأخلاق والسير لابن حزم</span>
            <blockquote style={{ margin: '2px 0', fontFamily: 'var(--font-book)', fontSize: 19, lineHeight: 1.75, color: 'var(--ink)' }}>
              «طردُ الهمِّ هو المقصدُ الذي اتّفق عليه جميعُ الناس؛ ولا سبيلَ إليه إلّا بالعملِ لما يبقى وتصحيحِ الوجهة.»
            </blockquote>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.7 }}>
              عند قراءتك لأي كتاب في «جِذر»، يمكنك تظليل أي عبارة لتحفظها في خزانتك وتظهر إحصائيات وِردك وتثبيتك هنا تلقائيًا.
            </p>
          </div>
          <div className="row-wrap" style={{ gap: 8, alignSelf: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={() => openReader('B-30', 1)}>
              <BookOpen size={16} /> اقرأ «الأخلاق والسير»
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigateTo('plans')}>
              اضبط وردك اليومي
            </button>
          </div>
        </section>
      )}

      {/* 3. Interactive Editorial Book Shelf */}
      <LiveBookShelf />

      {/* 4. Balanced 2-Column Calm Ritual Row: Daily Gem + Mood Check-in */}
      <section className="calm-ritual-grid">
        <div className="card daily-gem-card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <div className="row-wrap" style={{ gap: 8 }}>
              <span className="section-eyebrow" style={{ color: 'var(--accent)' }}>
                <Feather size={13} /> شذرة اليوم · {dailyGem.kind}
              </span>
              <span className="muted" style={{ fontSize: 12.5 }}>— {dailyGem.source}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 40, fontSize: 12.5 }}
              onClick={() => setGemIdx((i) => (i + 1) % DAILY_GEMS.length)}
            >
              <RefreshCw size={14} /> شذرة أخرى
            </button>
          </div>
          <div key={gemIdx} className="gem-fade-in">
            <blockquote style={{ margin: '6px 0 10px', fontFamily: 'var(--font-book)', fontSize: 20, lineHeight: 1.75, color: 'var(--ink)' }}>
              «{dailyGem.text}»
            </blockquote>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.7 }}>{dailyGem.note}</p>
          </div>
        </div>

        <MoodCheckinCard />
      </section>

      {/* 5. Morning Highlights (Only shown once reader has highlights — zero empty noise!) */}
      {morningHighlights.length > 0 && (
        <section className="card">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="h2" style={{ margin: 0 }}>خلاصة الصباح (تذكير بما حصدت)</h2>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>استحضار سريع لفوائدك السابقة يرسّخها في ذهنك قبل قراءة الجديد.</p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => navigateTo('vault')}>
              كل الفوائد <ArrowLeft size={16} />
            </button>
          </div>
          <div className="grid-3">
            {morningHighlights.map((h) => (
              <article key={h.id} className={`card-soft hl-${h.color}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="meta-row">
                  <strong style={{ color: 'var(--ink)' }}>{h.bookTitle}</strong>
                  <span>ص {toArNum(h.printedPage || h.page)}</span>
                </div>
                <p style={{ margin: 0, fontFamily: 'var(--font-book)', fontSize: 17, lineHeight: 1.8 }}>
                  «{h.quote.slice(0, 140)}{h.quote.length > 140 ? '…' : ''}»
                </p>
                {h.note && <p className="muted" style={{ margin: 0 }}>{h.note.slice(0, 100)}</p>}
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ alignSelf: 'flex-start', paddingInline: 8, marginTop: 'auto' }}
                  onClick={() => openReader(h.bookId, h.page)}
                >
                  افتح في موضعه <ArrowLeft size={15} />
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 6. Sleek Profile & Awareness Compass Gateway (Compass, Heatmap, Certificates, Challenges live cleanly in /profile) */}
      <section className="profile-teaser-strip">
        <div className="stack" style={{ gap: 3 }}>
          <div className="row-wrap" style={{ gap: 8 }}>
            <Award size={18} color="var(--brand)" />
            <strong style={{ fontSize: 16, color: 'var(--ink)' }}>ملفك المعرفي وبوصلة الوعي</strong>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            تابع توازنك في الدوائر الأربع، خريطة المداومة اليومية، التحديات الموسمية، وشهادات الإتمام في مكان واحد هادئ.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => navigateTo('profile')}>
          افتح ملفي المعرفي <ArrowLeft size={15} />
        </button>
      </section>
    </div>
  );
}
