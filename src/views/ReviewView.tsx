import React, { useMemo, useState } from 'react';
import { BookOpen, Brain, CheckCircle2, Eye, RotateCcw, Sparkles } from 'lucide-react';
import { MusharrihPanel } from '../components/MusharrihPanel';
import { useJidhr } from '../context/JidhrContext';
import { toArNum } from '../lib/arabic';

export function ReviewView() {
  const { user, openAuthModal, terms, reviewTermCard, openReader, navigateTo } = useJidhr();
  const [section, setSection] = useState<'srs' | 'musharrih'>('srs');
  const [revealed, setRevealed] = useState(false);
  const [sessionDoneCount, setSessionDoneCount] = useState(0);

  const stats = useMemo(() => {
    const now = Date.now();
    const mastered = terms.filter((t) => t.srsState === 'mastered').length;
    const learning = terms.filter((t) => t.srsState === 'learning').length;
    const fresh = terms.filter((t) => t.srsState === 'new').length;
    const due = terms.filter((t) => t.srsDueAt <= now);
    return { mastered, learning, fresh, due, total: terms.length };
  }, [terms]);

  const currentCard = stats.due[0] || null;

  const handleGrade = async (rating: 1 | 2 | 3 | 4) => {
    if (!currentCard) return;
    await reviewTermCard(currentCard, rating);
    setRevealed(false);
    setSessionDoneCount((n) => n + 1);
  };

  const [demoIdx, setDemoIdx] = useState(0);
  const [demoRevealed, setDemoRevealed] = useState(false);

  const sectionSwitcher = (
    <div className="chip-row" role="tablist" aria-label="أقسام التثبيت والمُشرّح">
      <button
        type="button"
        role="tab"
        aria-selected={section === 'srs'}
        className={`chip${section === 'srs' ? ' active' : ''}`}
        onClick={() => setSection('srs')}
      >
        <Brain size={15} /> بطاقات التثبيت المتباعد
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={section === 'musharrih'}
        className={`chip${section === 'musharrih' ? ' active' : ''}`}
        onClick={() => setSection('musharrih')}
      >
        <Sparkles size={15} /> المُشرّح المعرفي (٤٠ مفهومًا ومصطلحًا)
      </button>
    </div>
  );

  if (section === 'musharrih') {
    return (
      <div className="stack">
        {sectionSwitcher}
        <MusharrihPanel />
      </div>
    );
  }

  if (!user) {
    const demoCards = [
      {
        term: 'المَلَكة العلمية',
        root: 'م-ل-ك',
        bookTitle: 'الخروج من التيه',
        definition: 'صفة راسخة في العقل تجعل صاحبه قادرًا على الفهم والتحليل والاستنباط بنفسه، لا مجرد حفظ معلومات عابرة.',
      },
      {
        term: 'الأفكار المطبوعة والموضوعة',
        root: 'ف-ك-ر',
        bookTitle: 'مشكلة الأفكار في العالم الإسلامي',
        definition: 'يميّز مالك بن نبي بين المبادئ الأصلية الثابتة التي تؤسس الحضارة (المطبوعة)، والأفكار التطبيقية التي ينتجها المجتمع في واقعه (الموضوعة).',
      },
      {
        term: 'السُّنَن الإلهية',
        root: 'س-ن-ن',
        bookTitle: 'السنن الإلهية في الأمم',
        definition: 'القوانين المطّردة الحاكمة لصعود المجتمعات وسقوطها، والتي لا تحابي أحدًا بل تجري وفق الأسباب والعمل.',
      },
    ];
    const card = demoCards[demoIdx % demoCards.length];
    return (
      <div className="stack">
        {sectionSwitcher}
        <section className="hero-card row-between">
          <div className="stack" style={{ gap: 6, maxWidth: 620 }}>
            <span className="hero-kicker">معاينة تفاعلية لمحرك التثبيت المتباعد</span>
            <h1 className="h1" style={{ margin: 0 }}>محرك التثبيت المتباعد الذكي</h1>
            <p className="muted" style={{ margin: 0 }}>
              جرّب البطاقة أدناه لترى كيف يثبّت «جِذر» المصطلحات والجذور في ذاكرتك طويلًا، أو استكشف «المُشرّح المعرفي» (٤٠ مفهومًا ومصطلحًا بفخاخ التلبيس).
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => openAuthModal('signin')}>
            سجّل الدخول أو أنشئ حسابًا
          </button>
        </section>

        <section className="srs-card stack" style={{ gap: 16 }}>
          <div className="row-between">
            <span className="pill">{card.bookTitle} · بطاقة تجريبية {toArNum(demoIdx + 1)} من {toArNum(demoCards.length)}</span>
            <span className="pill pill-accent">الجذر: {card.root}</span>
          </div>
          <div style={{ padding: '14px 0' }}>
            <div className="muted" style={{ marginBottom: 6 }}>استحضر معنى المصطلح في ذهنك ثم اكشف الإجابة:</div>
            <div style={{ fontFamily: 'var(--font-book)', fontSize: 30, fontWeight: 700 }}>{card.term}</div>
          </div>

          {!demoRevealed ? (
            <button type="button" className="btn btn-primary" style={{ alignSelf: 'center' }} onClick={() => setDemoRevealed(true)}>
              <Eye size={17} /> اكشف المعنى
            </button>
          ) : (
            <div className="stack" style={{ gap: 14 }}>
              <div className="card-soft" style={{ textAlign: 'start', fontSize: 16, lineHeight: 1.85 }}>
                {card.definition}
              </div>
              <div className="row-wrap" style={{ justifyContent: 'center' }}>
                {['صعب (أعده قريبًا)', 'جيد (بعد ٣ أيام)', 'سهل جدًا (بعد أسبوع)'].map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setDemoRevealed(false);
                      setDemoIdx((i) => (i + 1) % demoCards.length);
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="stack">
      {sectionSwitcher}
      <header>
        <h1 className="h1" style={{ marginBottom: 4 }}>التثبيت المتباعد</h1>
        <p className="muted" style={{ margin: 0 }}>
          مراجعة يومية هادئة تحوّل المفاهيم والمصطلحات التي تقرأها إلى ذاكرة طويلة المدى.
        </p>
      </header>

      {/* Memory Stability Dashboard */}
      <section className="card stack" style={{ gap: 12 }}>
        <div className="row-between">
          <strong style={{ fontSize: 15 }}>لوحة ثبات الذاكرة</strong>
          <span className="pill pill-brand">
            <Brain size={14} /> مستحق الآن: {toArNum(stats.due.length)} بطاقة
          </span>
        </div>

        <div className="grid-3">
          <div className="card-soft">
            <div className="muted">راسخة</div>
            <div className="h2" style={{ color: 'var(--success)', margin: 0 }}>{toArNum(stats.mastered)}</div>
          </div>
          <div className="card-soft">
            <div className="muted">قيد التثبيت</div>
            <div className="h2" style={{ color: 'var(--accent)', margin: 0 }}>{toArNum(stats.learning)}</div>
          </div>
          <div className="card-soft">
            <div className="muted">جديدة</div>
            <div className="h2" style={{ color: 'var(--brand)', margin: 0 }}>{toArNum(stats.fresh)}</div>
          </div>
        </div>

        {stats.total > 0 && (
          <div style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', background: 'var(--surface-2)' }}>
            <div style={{ width: `${(stats.mastered / stats.total) * 100}%`, background: 'var(--success)' }} />
            <div style={{ width: `${(stats.learning / stats.total) * 100}%`, background: 'var(--accent)' }} />
            <div style={{ width: `${(stats.fresh / stats.total) * 100}%`, background: 'var(--brand)' }} />
          </div>
        )}
      </section>

      {/* Active Recall Flashcard Area */}
      {stats.total === 0 ? (
        <section className="card stack" style={{ alignItems: 'center', textAlign: 'center', padding: 32 }}>
          <Brain size={36} color="var(--brand)" />
          <h2 className="h2">لا توجد بطاقات تثبيت بعد</h2>
          <p className="muted" style={{ maxWidth: 460, margin: 0 }}>
            افتح أي كتاب في المسار، حدّد أي مصطلح أو لفظ مهم واختر «اقتناص مصطلح» وسيظهر هنا تلقائيًا في جدول التثبيت المتباعد.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => navigateTo('paths')}>
            <BookOpen size={17} /> افتح المسارات والكتب
          </button>
        </section>
      ) : !currentCard ? (
        <section className="srs-card stack" style={{ alignItems: 'center' }}>
          <CheckCircle2 size={42} color="var(--success)" />
          <h2 className="h2" style={{ margin: 0 }}>أتممت مراجعتك اليوم بنجاح!</h2>
          <p className="muted" style={{ margin: 0 }}>
            {sessionDoneCount > 0
              ? `راجعت ${toArNum(sessionDoneCount)} بطاقة في هذه الجلسة، وستعود إليك كل بطاقة في موعدها المثالي.`
              : 'كل بطاقاتك محفوظة ومجدولة في موعدها القادم.'}
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => navigateTo('today')}>
            العودة إلى وِرد اليوم
          </button>
        </section>
      ) : (
        <section className="srs-card stack" style={{ gap: 18 }}>
          <div className="row-between">
            <span className="pill">{currentCard.bookTitle} · ص {toArNum(currentCard.page)}</span>
            {currentCard.root && <span className="pill pill-accent">الجذر: {currentCard.root}</span>}
          </div>

          <div style={{ padding: '18px 0' }}>
            <div className="muted" style={{ marginBottom: 8 }}>تذكّر معنى هذا المصطلح قبل الكشف:</div>
            <div style={{ fontFamily: 'var(--font-book)', fontSize: 32, fontWeight: 700, color: 'var(--ink)' }}>
              {currentCard.term}
            </div>
          </div>

          {!revealed ? (
            <button type="button" className="btn btn-primary" style={{ alignSelf: 'center', minWidth: 220 }} onClick={() => setRevealed(true)}>
              <Eye size={18} />
              اكشف التعريف
            </button>
          ) : (
            <div className="stack" style={{ gap: 14, textAlign: 'start' }}>
              <div className="card-soft">
                <strong style={{ color: 'var(--brand)', display: 'block', marginBottom: 4 }}>التعريف:</strong>
                <p style={{ margin: 0, fontSize: 16, lineHeight: 1.8 }}>{currentCard.definition}</p>
                {currentCard.excerpt && (
                  <p className="muted" style={{ margin: '10px 0 0', fontFamily: 'var(--font-book)', fontSize: 15.5 }}>
                    «{currentCard.excerpt.slice(0, 200)}…»
                  </p>
                )}
              </div>

              <div className="muted" style={{ textAlign: 'center' }}>كيف كان تذكّرك لهذه البطاقة؟</div>
              <div className="grid-2" style={{ gap: 10 }}>
                <button type="button" className="btn btn-danger" onClick={() => void handleGrade(1)}>
                  <RotateCcw size={16} /> نسيتها (خلال ١٢ ساعة)
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => void handleGrade(2)}>
                  صعبة (غدًا)
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void handleGrade(3)}>
                  جيدة (تباعد متدرّج)
                </button>
                <button type="button" className="btn btn-secondary" style={{ borderColor: 'var(--success)', color: 'var(--success)' }} onClick={() => void handleGrade(4)}>
                  سهلة جدًا (تباعد طويل)
                </button>
              </div>

              <button
                type="button"
                className="btn btn-ghost"
                style={{ alignSelf: 'center' }}
                onClick={() => openReader(currentCard.bookId, currentCard.page)}
              >
                افتح الموضع الأصلي في الكتاب
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
