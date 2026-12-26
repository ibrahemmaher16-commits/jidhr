import React, { useEffect, useMemo, useState } from 'react';
import { BookPlus, Calendar, CheckCircle2, Compass, Crown, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { publishDynamicBook } from '../lib/api';
import { toArNum } from '../lib/arabic';

export function PlansView() {
  const {
    user,
    isOwner,
    catalog,
    booksById,
    pathsById,
    hasChosenPlan,
    hasChosenPath,
    effectivePrefs,
    updatePreferences,
    customPlans,
    createCustomPlan,
    activateCustomPlan,
    deleteCustomPlan,
    reloadCatalog,
    openReader,
    showToast,
  } = useJidhr();

  const [dailyMinutes, setDailyMinutes] = useState(effectivePrefs.dailyMinutes || 15);
  const [dailyPages, setDailyPages] = useState(effectivePrefs.dailyPages || 6);

  useEffect(() => {
    setDailyMinutes(effectivePrefs.dailyMinutes || 15);
    setDailyPages(effectivePrefs.dailyPages || 6);
  }, [effectivePrefs.dailyMinutes, effectivePrefs.dailyPages]);

  // Custom Plan Builder
  const [planTitle, setPlanTitle] = useState('');
  const [planGoal, setPlanGoal] = useState('');
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>(['B-14', 'B-18']);
  const [planDailyMin, setPlanDailyMin] = useState(25);
  const [savingPlan, setSavingPlan] = useState(false);
  const [planFeedback, setPlanFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Owner Dynamic Book Publisher
  const [pubTitle, setPubTitle] = useState('');
  const [pubAuthor, setPubAuthor] = useState('');
  const [pubPathId, setPubPathId] = useState('P1');
  const [pubLevel, setPubLevel] = useState('تأسيسي');
  const [pubSummary, setPubSummary] = useState('');
  const [pubWhyOrder, setPubWhyOrder] = useState('');
  const [pubInterval, setPubInterval] = useState(15);
  const [pubContent, setPubContent] = useState('');
  const [publishing, setPublishing] = useState(false);

  const selectedBooksMinutes = useMemo(() => {
    return selectedBookIds.reduce((acc, id) => acc + (booksById[id]?.estMinutes || 0), 0);
  }, [selectedBookIds, booksById]);

  const estimatedDays = Math.max(1, Math.ceil(selectedBooksMinutes / Math.max(5, planDailyMin)));
  const activePath = hasChosenPath ? pathsById[effectivePrefs.activePathId] : null;
  const activeCustomPlan = useMemo(
    () => customPlans.find((cp) => cp.id === effectivePrefs.activeCustomPlanId) || null,
    [customPlans, effectivePrefs.activeCustomPlanId]
  );
  const matchedTemplate = useMemo(
    () =>
      !activeCustomPlan && hasChosenPlan
        ? (catalog?.plans || []).find(
            (t) => t.dailyMinutes === effectivePrefs.dailyMinutes && t.dailyPages === effectivePrefs.dailyPages
          ) || null
        : null,
    [activeCustomPlan, hasChosenPlan, catalog?.plans, effectivePrefs.dailyMinutes, effectivePrefs.dailyPages]
  );

  const handleApplyTemplate = async (mins: number, pages: number, title: string) => {
    setDailyMinutes(mins);
    setDailyPages(pages);
    await updatePreferences({ dailyMinutes: mins, dailyPages: pages, activeCustomPlanId: '' });
    showToast(`تم تفعيل «${title}» (${toArNum(mins)} دقيقة / ${toArNum(pages)} صفحة يوميًا)`);
  };

  const toggleBookInPlan = (id: string) => {
    setSelectedBookIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanFeedback(null);
    if (!planTitle.trim()) {
      setPlanFeedback({ kind: 'error', text: 'اكتب اسمًا واضحًا للخطة أولًا.' });
      return;
    }
    if (selectedBookIds.length === 0) {
      setPlanFeedback({ kind: 'error', text: 'اختر كتابًا واحدًا على الأقل لخطتك.' });
      return;
    }
    setSavingPlan(true);
    const res = await createCustomPlan({
      title: planTitle,
      goal: planGoal,
      bookIds: selectedBookIds,
      dailyMinutes: planDailyMin,
      isPublic: false,
    });
    setSavingPlan(false);
    if (res.ok) {
      setPlanFeedback({
        kind: 'ok',
        text: `تم حفظ وتفعيل خطة «${planTitle.trim()}» في حسابك (${toArNum(selectedBookIds.length)} كتب · ${toArNum(planDailyMin)} دقيقة يوميًا).`,
      });
      setPlanTitle('');
      setPlanGoal('');
    } else if (res.error) {
      setPlanFeedback({ kind: 'error', text: res.error });
    }
  };

  const handlePublishBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    const res = await publishDynamicBook({
      title: pubTitle,
      author: pubAuthor,
      pathId: pubPathId,
      level: pubLevel,
      summary: pubSummary,
      whyOrder: pubWhyOrder,
      stationInterval: pubInterval,
      content: pubContent,
    });
    setPublishing(false);
    if (!res.ok) {
      showToast(res.error || 'تعذر نشر الكتاب.');
      return;
    }
    showToast('تم تقسيم الكتاب لمقاطع خفيفة ونشره فورًا في المسار!');
    setPubTitle('');
    setPubAuthor('');
    setPubSummary('');
    setPubWhyOrder('');
    setPubContent('');
    await reloadCatalog();
  };

  return (
    <div className="stack">
      <header className="row-between">
        <div>
          <h1 className="h1" style={{ marginBottom: 4 }}>الخطط اليومية وتنظيم القراءة</h1>
          <p className="muted" style={{ margin: 0 }}>
            اختر وتيرة يومية واقعية تناسب يومك، أو ابنِ مسارًا مخصّصًا لنفسك بحساب دقيق لأيام الختم.
          </p>
        </div>
        {activePath && (
          <span className="pill pill-brand">
            <Compass size={14} /> المسار النشط: {activePath.title}
          </span>
        )}
      </header>

      {/* Active Plan Banner (always reflects active preset, custom pace, OR custom plan after reload!) */}
      {hasChosenPlan && (
        <section className="card-soft row-between" style={{ borderColor: 'var(--brand)', padding: '14px 16px' }}>
          <div className="stack" style={{ gap: 4 }}>
            <div className="row-wrap" style={{ gap: 8 }}>
              <span className="pill pill-brand"><CheckCircle2 size={13} /> خطتك المفعّلة الآن</span>
              <strong>
                {activeCustomPlan
                  ? activeCustomPlan.title
                  : matchedTemplate
                    ? matchedTemplate.title
                    : 'وتيرة يومية مخصّصة'}
              </strong>
            </div>
            <span className="muted" style={{ fontSize: 13.5 }}>
              {toArNum(effectivePrefs.dailyMinutes)} دقيقة يوميًا · نحو {toArNum(effectivePrefs.dailyPages)} صفحة
              {activeCustomPlan ? ` · ${toArNum(activeCustomPlan.bookIds.length)} كتب مختارة` : ''}
            </span>
          </div>
        </section>
      )}

      {/* Prebuilt Smart Pace Plans */}
      <section className="grid-2">
        {(catalog?.plans || []).map((tpl) => {
          const isActive = Boolean(matchedTemplate && matchedTemplate.id === tpl.id);
          const isSuggested = !hasChosenPlan && tpl.id === 'rehab';
          return (
            <article key={tpl.id} className="card stack" style={{ gap: 10, borderColor: isActive ? 'var(--brand)' : 'var(--border)' }}>
              <div className="row-between">
                <h2 className="h3" style={{ margin: 0 }}>{tpl.title}</h2>
                {isActive ? (
                  <span className="pill pill-brand"><CheckCircle2 size={13} /> مفعّلة</span>
                ) : isSuggested ? (
                  <span className="pill pill-accent">مقترحة للبداية</span>
                ) : null}
              </div>
              <div className="meta-row">
                <Calendar size={14} />
                <span>{toArNum(tpl.dailyMinutes)} دقيقة يوميًا · نحو {toArNum(tpl.dailyPages)} صفحة</span>
              </div>
              <p className="muted" style={{ margin: 0 }}>{tpl.description}</p>
              <button
                type="button"
                className={isActive ? 'btn btn-secondary' : 'btn btn-primary'}
                style={{ marginTop: 'auto' }}
                onClick={() => void handleApplyTemplate(tpl.dailyMinutes, tpl.dailyPages, tpl.title)}
              >
                {isActive ? 'خطتك الحالية' : 'اعتمد هذه الخطة'}
              </button>
            </article>
          );
        })}
      </section>

      {/* Custom Pace Fine-Tuner */}
      <section className="card stack">
        <h2 className="h2" style={{ margin: 0 }}>ضبط دقيق لوِردك اليومي</h2>
        <div className="grid-2">
          <div>
            <div className="row-between" style={{ marginBottom: 4 }}>
              <span className="muted">الدقائق اليومية</span>
              <strong>{toArNum(dailyMinutes)} دقيقة</strong>
            </div>
            <input type="range" min={10} max={120} step={5} value={dailyMinutes} style={{ width: '100%' }} onChange={(e) => setDailyMinutes(Number(e.target.value))} />
          </div>
          <div>
            <div className="row-between" style={{ marginBottom: 4 }}>
              <span className="muted">الصفحات اليومية</span>
              <strong>{toArNum(dailyPages)} صفحة</strong>
            </div>
            <input type="range" min={3} max={60} step={1} value={dailyPages} style={{ width: '100%' }} onChange={(e) => setDailyPages(Number(e.target.value))} />
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => void handleApplyTemplate(dailyMinutes, dailyPages, 'وتيرتك المخصّصة')}
        >
          حفظ وتيرتي اليومية
        </button>
      </section>

      {/* Custom Path / Plan Builder */}
      <section className="card stack">
        <div>
          <h2 className="h2" style={{ margin: 0 }}>اصنع خطة قراءة مخصّصة</h2>
          <p className="muted" style={{ margin: 0 }}>اجمع الكتب التي تريد إنجازها واحسب موعد ختمها تلقائيًا حسب وقتك اليومي.</p>
        </div>

        <form className="stack" noValidate onSubmit={handleCreatePlan}>
          <div className="grid-2">
            <input className="input" placeholder="اسم الخطة (مثل: خطة الصيف في البيان والفكر)" value={planTitle} onChange={(e) => { setPlanTitle(e.target.value); if (planFeedback) setPlanFeedback(null); }} />
            <input className="input" placeholder="الهدف من الخطة (اختياري)…" value={planGoal} onChange={(e) => setPlanGoal(e.target.value)} />
          </div>

          <div>
            <div className="muted" style={{ marginBottom: 8 }}>اختر كتب الخطة ({toArNum(selectedBookIds.length)} كتب مختارة):</div>
            <div className="chip-row">
              {(catalog?.books || []).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`chip${selectedBookIds.includes(b.id) ? ' active' : ''}`}
                  onClick={() => toggleBookInPlan(b.id)}
                >
                  {b.title}
                </button>
              ))}
            </div>
          </div>

          <div className="card-soft row-between">
            <div className="row-wrap">
              <span className="muted">وقتك اليومي لهذه الخطة:</span>
              <input
                type="number"
                className="input"
                style={{ width: 84 }}
                min={5}
                max={240}
                value={planDailyMin}
                onChange={(e) => setPlanDailyMin(Number(e.target.value) || 20)}
              />
              <span className="muted">دقيقة</span>
            </div>
            <strong>الختم المتوقع: خلال {toArNum(estimatedDays)} يومًا</strong>
          </div>

          {planFeedback && (
            <div
              role={planFeedback.kind === 'error' ? 'alert' : 'status'}
              className={`auth-alert ${planFeedback.kind === 'error' ? 'auth-alert-error' : 'auth-alert-ok'}`}
            >
              {planFeedback.text}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={savingPlan} style={{ alignSelf: 'flex-start' }}>
            <Plus size={17} /> {savingPlan ? 'جارٍ حفظ الخطة…' : 'حفظ الخطة وتفعيلها في حسابي'}
          </button>
        </form>

        {customPlans.length > 0 && (
          <div className="stack" style={{ marginTop: 8 }}>
            <h3 className="h3">خططك المحفوظة ({toArNum(customPlans.length)})</h3>
            <div className="grid-2">
              {customPlans.map((cp) => {
                const isPlanActive = effectivePrefs.activeCustomPlanId === cp.id;
                return (
                  <article
                    key={cp.id}
                    className="card-soft stack"
                    style={{ gap: 8, borderColor: isPlanActive ? 'var(--brand)' : 'var(--border)' }}
                  >
                    <div className="row-between">
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <strong>{cp.title}</strong>
                        {isPlanActive && <span className="pill pill-brand"><CheckCircle2 size={12} /> مفعّلة</span>}
                      </div>
                      <button type="button" className="btn btn-ghost" aria-label="حذف الخطة" onClick={() => void deleteCustomPlan(cp.id)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                    {cp.goal && <p className="muted" style={{ margin: 0 }}>{cp.goal}</p>}
                    <div className="meta-row">
                      <span>{toArNum(cp.bookIds.length)} كتب</span>
                      <span>•</span>
                      <span>{toArNum(cp.dailyMinutes)} دقيقة/يوم</span>
                    </div>
                    <div className="chip-row">
                      {cp.bookIds.map((bid) => booksById[bid] && (
                        <button key={bid} type="button" className="chip" style={{ minHeight: 34, fontSize: 12 }} onClick={() => openReader(bid, 1)}>
                          {booksById[bid].title}
                        </button>
                      ))}
                    </div>
                    {!isPlanActive && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ alignSelf: 'flex-start', minHeight: 36, fontSize: 13 }}
                        onClick={() => void activateCustomPlan(cp)}
                      >
                        تفعيل هذه الخطة
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Transparent Freemium Platform Roadmap */}
      <section className="card-soft stack" style={{ gap: 10 }}>
        <div className="row-between">
          <div className="row-wrap">
            <Crown size={20} color="var(--accent)" />
            <h2 className="h3" style={{ margin: 0 }}>باقة العضوية الحالية: مجانية بالكامل في مرحلة التأسيس</h2>
          </div>
          <span className="pill pill-accent">جِذر بلس — قريبًا</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          جميع المسارات والقارئ والخزانة والتثبيت المتباعد متاحة مجانًا الآن. ومع توسّع المنصة ستُضاف باقة اختيارية متقدمة تشمل: مجالس مدارسة حية جماعية، مكتبة سحابية خاصة غير محدودة، ومحاور تأسيس ذكي للأسئلة العميقة.
        </p>
      </section>

      {/* Owner-Only Dynamic Book Publisher */}
      {user && isOwner && (
        <section className="card stack" style={{ borderColor: 'var(--brand)' }}>
          <div className="row-between">
            <div className="row-wrap">
              <ShieldCheck size={20} color="var(--brand)" />
              <h2 className="h2" style={{ margin: 0 }}>لوحة إدارة المحتوى — إضافة كتاب جديد للمنصة</h2>
            </div>
            <span className="pill pill-brand">إدارة المنصة</span>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            أي كتاب تنشره هنا يُقسّم تلقائيًا إلى مقاطع خفيفة (١٥ صفحة للمقطع) ويُضاف للمسار فورًا دون أي تأثير على سرعة تحميل الموقع.
          </p>

          <form className="stack" noValidate onSubmit={handlePublishBook}>
            <div className="grid-2">
              <input className="input" placeholder="عنوان الكتاب" value={pubTitle} onChange={(e) => setPubTitle(e.target.value)} />
              <input className="input" placeholder="اسم المؤلف" value={pubAuthor} onChange={(e) => setPubAuthor(e.target.value)} />
            </div>
            <div className="grid-3">
              <select className="select" value={pubPathId} onChange={(e) => setPubPathId(e.target.value)} aria-label="المسار">
                {(catalog?.paths || []).map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
              <select className="select" value={pubLevel} onChange={(e) => setPubLevel(e.target.value)} aria-label="المستوى">
                <option value="تأسيسي">تأسيسي</option>
                <option value="متوسط">متوسط</option>
                <option value="متقدم">متقدم</option>
              </select>
              <input type="number" className="input" min={5} max={50} value={pubInterval} onChange={(e) => setPubInterval(Number(e.target.value) || 15)} placeholder="صفحات كل محطة" />
            </div>
            <input className="input" placeholder="وصف موجز للكتاب…" value={pubSummary} onChange={(e) => setPubSummary(e.target.value)} />
            <input className="input" placeholder="لماذا وُضع هذا الكتاب في هذا المسار؟" value={pubWhyOrder} onChange={(e) => setPubWhyOrder(e.target.value)} />
            <textarea
              className="textarea"
              style={{ minHeight: 150 }}
              placeholder="الصق نص الكتاب هنا (استخدم سطرًا فارغًا بين الفقرات، وابدأ العناوين بـ «الباب» أو «الفصل» أو «## » ليُبنى الفهرس تلقائيًا)…"
              value={pubContent}
              onChange={(e) => setPubContent(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={publishing} style={{ alignSelf: 'flex-start' }}>
              <BookPlus size={17} />
              {publishing ? 'جارٍ التقسيم والنشر…' : 'انشر الكتاب في المسار فورًا'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
