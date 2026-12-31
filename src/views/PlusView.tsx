import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Compass, Crown, ShieldCheck, Sparkles } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';

const WAITLIST_KEY = 'jidhr_plus_waitlist_v1';

const FREE_FEATURES = [
  'الوصول الكامل لجميع المسارات التأسيسية الثمانية والمكتبة الكاملة (٣٠ كتابًا كاملًا وأكثر)',
  'القارئ العربي الفائق (٤ مظاهر، ٣ خطوط، وضع التركيز، مؤقت السكينة، وعارض الشعر)',
  'المعجم الفوري التراثي والمفاهيمي أثناء القراءة',
  'التظليل الحي داخل الصفحات وخزانة الفوائد والمحطات',
  'التثبيت المتباعد للمصطلحات واختبارات الفهم وشهادات الإتمام',
  'ساحة مناقشات الكتب والمحطات والمجالس الجماعية',
];

const PLUS_FEATURES = [
  'خرائط معرفية تفاعلية تربط فوائدك ومفاهيمك عبر كل الكتب تلقائيًا',
  'مجالس مدارسة خاصة غير محدودة للفرق والمجموعات والطلاب',
  'تقارير تحليل شهرية معمّقة لنمو دوائر وعيك الأربع وعادات السكينة',
  'تصدير احترافي متقدم لأوبسيديان ونوشن وملفات PDF منسّقة لخزانتك',
  'مكتبة صوتيات ومختصرات تمهيدية حصرية للكتب المعاصرة',
  'دعم مباشر لاستمرار منصة «جِذر» مستقلة وبلا إعلانات مزعجة أبدًا',
];

export function PlusView() {
  const { profile, navigateTo, showToast } = useJidhr();
  const [interested, setInterested] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(WAITLIST_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleInterest = () => {
    setInterested(true);
    try {
      window.localStorage.setItem(WAITLIST_KEY, '1');
    } catch { /* ignore */ }
    showToast('سُجّل اهتمامك بنجاح — وستبقى كل مزايا المرحلة التأسيسية مجانية لك!');
  };

  return (
    <div className="stack">
      <section className="hero-card stack" style={{ gap: 12 }}>
        <span className="pill pill-accent" style={{ alignSelf: 'flex-start' }}>
          <Crown size={14} /> نموذج التوسّع المستقبلي المحترم
        </span>
        <h1 className="h1" style={{ margin: 0 }}>جِذر بلس — استدامة بلا إعلانات ولا حجب للعلم</h1>
        <p className="muted" style={{ margin: 0, maxWidth: 720, fontSize: 15, lineHeight: 1.8 }}>
          في «جِذر» نؤمن أن <strong style={{ color: 'var(--ink)' }}>القراءة المنهجية والتأسيس المعرفي الأساسي حقٌّ مفتوح للجميع مجانًا دائمًا</strong>.
          وحاليًا خلال المرحلة التأسيسية، <strong style={{ color: 'var(--ink)' }}>جميع مزايا المنصة متاحة مجانًا بالكامل</strong> دون أي قيود أو بطاقات دفع.
        </p>
        <div className="card-soft row-wrap" style={{ gap: 10, padding: '10px 14px', borderColor: 'var(--brand)' }}>
          <ShieldCheck size={18} color="var(--brand)" />
          <span style={{ fontSize: 13.5, color: 'var(--ink-2)' }}>
            حالتك الحالية: <strong style={{ color: 'var(--brand)' }}>{profile?.planTier === 'pro' ? 'عضوية جِذر بلس مفعّلة' : 'الوصول التأسيسي المفتوح (١٠٠٪ مجاني الآن)'}</strong>
          </span>
        </div>
      </section>

      <section className="grid-2">
        {/* Free Forever Tier */}
        <article className="card stack" style={{ gap: 14, borderColor: 'var(--brand)' }}>
          <div className="row-between">
            <span className="pill pill-brand">مجاني دائمًا</span>
            <strong style={{ fontSize: 20, color: 'var(--brand)' }}>٠ ج.م</strong>
          </div>
          <div>
            <h2 className="h2" style={{ margin: '0 0 4px' }}>جِذر التأسيسي</h2>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>كل ما تحتاجه لبناء عادة القراءة والوعي والسكينة من الصفر.</p>
          </div>
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: 'none', gap: 10 }}>
            {FREE_FEATURES.map((f, i) => (
              <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, color: 'var(--ink-2)' }}>
                <CheckCircle2 size={17} color="var(--brand)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 'auto', paddingTop: 8 }}>
            <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={() => navigateTo('paths')}>
              <Compass size={16} /> ابدأ القراءة مجانًا الآن
            </button>
          </div>
        </article>

        {/* Future Plus Tier */}
        <article className="card stack" style={{ gap: 14, borderColor: 'var(--accent)' }}>
          <div className="row-between">
            <span className="pill pill-accent">
              <Sparkles size={13} /> عند الإطلاق الرسمي (اختياري)
            </span>
            <strong style={{ fontSize: 15, color: 'var(--accent)' }}>قريبًا</strong>
          </div>
          <div>
            <h2 className="h2" style={{ margin: '0 0 4px' }}>جِذر بلس (Pro)</h2>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>أدوات بحث وتنظيم متقدمة للقرّاء المتعمّقين والمجموعات، لدعم استمرار المنصة بلا إعلانات.</p>
          </div>
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: 'none', gap: 10 }}>
            {PLUS_FEATURES.map((f, i) => (
              <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, color: 'var(--ink-2)' }}>
                <Crown size={17} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 'auto', paddingTop: 8 }}>
            <button
              type="button"
              className={interested ? 'btn btn-secondary' : 'btn btn-primary'}
              style={{ width: '100%' }}
              onClick={handleInterest}
            >
              {interested ? <><CheckCircle2 size={16} /> تم تسجيل اهتمامك ضمن المؤسسين</> : <><Sparkles size={16} /> سجّل اهتمامك كقارئ مؤسّس</>}
            </button>
          </div>
        </article>
      </section>

      <section className="card-soft row-between" style={{ padding: 16 }}>
        <span className="muted" style={{ fontSize: 13.5 }}>هل تريد العودة لمسارك اليومي أو ملفك المعرفي؟</span>
        <div className="row-wrap" style={{ gap: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={() => navigateTo('profile')}>
            ملفي المعرفي
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigateTo('today')}>
            <BookOpen size={16} /> الرئيسية
          </button>
        </div>
      </section>
    </div>
  );
}
