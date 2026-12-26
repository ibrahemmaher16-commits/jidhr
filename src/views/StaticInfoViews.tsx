import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Compass, Heart, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { checkResetActionCode, completeResetActionCode, verifyEmailActionCode } from '../firebase';

export function AboutView() {
  const { navigateTo } = useJidhr();
  return (
    <div className="stack" style={{ maxWidth: 820, margin: '0 auto' }}>
      <header className="hero-card stack" style={{ gap: 10 }}>
        <span className="pill pill-brand" style={{ alignSelf: 'flex-start' }}>
          <Compass size={14} /> عن منهج «جِذر» التأسيسي
        </span>
        <h1 className="h1" style={{ margin: 0 }}>من تشتّت السوشيال ميديا إلى عقلٍ منهجي ونفسٍ مطمئنة</h1>
        <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.85 }}>
          وُجدت منصة «جِذر» لحلّ أزمة القراءة العشوائية: أن يقرأ الإنسان عشرات الكتب المتفرقة ثم لا يجد في يده ملكةً راسخة، ولا لغةً فصيحة، ولا طمأنينةً في القلب.
        </p>
      </header>

      <section className="grid-2">
        <article className="card stack" style={{ gap: 8 }}>
          <div className="row-wrap" style={{ gap: 8 }}>
            <BookOpen size={18} color="var(--brand)" />
            <h2 className="h3" style={{ margin: 0 }}>١. التدرّج المنهجي المدروس</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.8 }}>
            كل مسار في «جِذر» يجيب قبل أن تبدأ عن ٤ أسئلة واضحة: لمن هذا المسار؟ ما الملكة التي يبنيها؟ لماذا جاء هذا الكتاب قبل ذاك؟ وكيف تقيس أثرك واستفادتك؟
          </p>
        </article>

        <article className="card stack" style={{ gap: 8 }}>
          <div className="row-wrap" style={{ gap: 8 }}>
            <Heart size={18} color="var(--accent)" />
            <h2 className="h3" style={{ margin: 0 }}>٢. فلسفة الإنسان المتوازن</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.8 }}>
            لا نكتفي بالمعرفة الجافة؛ نجمع بين أربع دوائر متكاملة: العقل والمنهج، فقه النفس والسكينة، اللسان والجمال الأدبي والشعري، والوعي بالتاريخ والواقع.
          </p>
        </article>

        <article className="card stack" style={{ gap: 8 }}>
          <div className="row-wrap" style={{ gap: 8 }}>
            <CheckCircle2 size={18} color="var(--brand)" />
            <h2 className="h3" style={{ margin: 0 }}>٣. الفهم النشط لا التصفّح السريع</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.8 }}>
            داخل كل كتاب: محطات قراءة قصيرة، معجم فوري للكلمات بلمسة، تظليل حيّ، خلاصات محطات، اختبارات فهم لكل محطة، وتثبيت متباعد للمصطلحات، ومناقشات حية ومجالس مدارسة.
          </p>
        </article>

        <article className="card stack" style={{ gap: 8 }}>
          <div className="row-wrap" style={{ gap: 8 }}>
            <ShieldCheck size={18} color="var(--brand)" />
            <h2 className="h3" style={{ margin: 0 }}>٤. مجانية التأسيس وشفافية النمو</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.8 }}>
            جميع المسارات والكتب والقارئ والاختبارات والخزانة مجانية بالكامل في مرحلة التأسيس، ومبنية على بنية ويب خفيفة تُحمّل الصفحات في مقاطع صغيرة حتى يبقى التصفح سريعًا على كل الأجهزة.
          </p>
        </article>
      </section>

      <div className="row-wrap">
        <button type="button" className="btn btn-primary" onClick={() => navigateTo('paths')}>
          استكشف المسارات التأسيسية
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => navigateTo('today')}>
          <ArrowRight size={16} /> العودة للرئيسية
        </button>
      </div>
    </div>
  );
}

export function PrivacyView() {
  const { navigateTo } = useJidhr();
  return (
    <div className="stack" style={{ maxWidth: 820, margin: '0 auto' }}>
      <header className="hero-card stack" style={{ gap: 10 }}>
        <span className="pill pill-brand" style={{ alignSelf: 'flex-start' }}>
          <Lock size={14} /> الخصوصية وشروط الاستخدام
        </span>
        <h1 className="h1" style={{ margin: 0 }}>بياناتك ملكك وحدك، وموثّقة بعزلٍ صارم</h1>
        <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.85 }}>
          نلتزم في منصة «جِذر» بالشفافية الكاملة في حفظ بيانات قراءتك وحماية خصوصيتك.
        </p>
      </header>

      <section className="card stack" style={{ gap: 14, lineHeight: 1.85, color: 'var(--ink-2)' }}>
        <div>
          <h2 className="h3" style={{ margin: '0 0 6px', color: 'var(--ink)' }}>١. ملكية خزانتك وفوائدك</h2>
          <p style={{ margin: 0 }}>
            تظليلاتك، فوائدك، مصطلحات التثبيت المتباعد، خلاصات المحطات، خططك المخصّصة، وتقدّمك في الكتب محصورة بحسابك وحدك؛ لا يستطيع أي مستخدم آخر الاطلاع عليها أو تعديلها، ويمكنك تصديرها بالكامل بصيغة Markdown في أي وقت.
          </p>
        </div>

        <div>
          <h2 className="h3" style={{ margin: '0 0 6px', color: 'var(--ink)' }}>٢. المناقشات ومجالس المدارسة</h2>
          <p style={{ margin: 0 }}>
            عندما تنشر مشاركة في ساحة مناقشة كتاب أو محطة، تظهر مشاركتك مع اسم العرض الخاص بك للقراء المسجلين لتعميم الفائدة. أما ملاحظات مجالس المدارسة الخاصة فلا يطّلع عليها إلا أعضاء المجلس المنضمّون برمز الدعوة فقط.
          </p>
        </div>

        <div>
          <h2 className="h3" style={{ margin: '0 0 6px', color: 'var(--ink)' }}>٣. أمان الحساب والمصادقة</h2>
          <p style={{ margin: 0 }}>
            نستخدم مصادقة موثّقة بحساب جوجل أو بالبريد الإلكتروني وكلمة المرور مع تأكيد البريد الإلكتروني، ولا نعرض بريدك الإلكتروني أبدًا لأي مستخدم آخر على المنصة.
          </p>
        </div>

        <div>
          <h2 className="h3" style={{ margin: '0 0 6px', color: 'var(--ink)' }}>٤. أدب الحوار والاستخدام</h2>
          <p style={{ margin: 0 }}>
            نرجو من جميع القراء التحلي بأدب العلم والإنصاف في المناقشات والمجالس، وتجنّب الإساءة أو النشر الترويجي، ويمكنك حذف أي مشاركة أو فائدة كتبتها في أي لحظة.
          </p>
        </div>
      </section>

      <div className="row-wrap">
        <button type="button" className="btn btn-primary" onClick={() => navigateTo('today')}>
          <ArrowRight size={16} /> العودة للرئيسية
        </button>
      </div>
    </div>
  );
}

export function AuthActionView() {
  const { navigateTo, openAuthModal } = useJidhr();
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode') || '';
  const oobCode = params.get('oobCode') || '';

  const [status, setStatus] = useState<'loading' | 'ready' | 'done' | 'error'>('loading');
  const [message, setMessage] = useState('جارٍ التحقق من الرابط…');
  const [email, setEmail] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!oobCode) {
      setStatus('error');
      setMessage('الرابط غير مكتمل أو منتهي الصلاحية.');
      return;
    }
    if (mode === 'verifyEmail') {
      void verifyEmailActionCode(oobCode).then((res) => {
        setStatus(res.ok ? 'done' : 'error');
        setMessage(res.message);
      });
    } else if (mode === 'resetPassword') {
      void checkResetActionCode(oobCode).then((res) => {
        if (res.ok) {
          setEmail(res.email || '');
          setStatus('ready');
          setMessage('أدخل كلمة المرور الجديدة لحسابك في «جِذر».');
        } else {
          setStatus('error');
          setMessage(res.message || 'تعذّر التحقق من رابط استعادة كلمة المرور.');
        }
      });
    } else {
      setStatus('error');
      setMessage('نوع الإجراء غير مدعوم.');
    }
  }, [mode, oobCode]);

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 6) {
      setMessage('كلمة المرور يجب أن تكون ٦ أحرف أو أرقام على الأقل.');
      return;
    }
    if (newPass !== confirmPass) {
      setMessage('كلمتا المرور غير متطابقتين.');
      return;
    }
    setBusy(true);
    const res = await completeResetActionCode(oobCode, newPass);
    setBusy(false);
    if (res.ok) {
      setStatus('done');
      setMessage(res.message);
    } else {
      setMessage(res.message);
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 480, margin: '24px auto' }}>
      <section className="card stack" style={{ gap: 14 }}>
        <span className="pill pill-brand" style={{ alignSelf: 'flex-start' }}>
          <KeyRound size={14} /> إدارة حساب «جِذر»
        </span>
        <h1 className="h2" style={{ margin: 0 }}>
          {mode === 'resetPassword' ? 'تعيين كلمة مرور جديدة' : 'تأكيد البريد الإلكتروني'}
        </h1>

        {status === 'loading' && <p className="muted">{message}</p>}

        {status === 'ready' && mode === 'resetPassword' && (
          <form className="stack" style={{ gap: 12 }} noValidate onSubmit={handleConfirmReset}>
            {email && <p className="muted" style={{ margin: 0 }}>الحساب: <strong dir="ltr">{email}</strong></p>}
            <div className="stack" style={{ gap: 5 }}>
              <label htmlFor="reset-new-pw" className="field-label">كلمة المرور الجديدة</label>
              <input
                id="reset-new-pw"
                type="password"
                dir="ltr"
                className="input"
                placeholder="٦ أحرف أو أرقام على الأقل"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
              />
            </div>
            <div className="stack" style={{ gap: 5 }}>
              <label htmlFor="reset-confirm-pw" className="field-label">تأكيد كلمة المرور</label>
              <input
                id="reset-confirm-pw"
                type="password"
                dir="ltr"
                className="input"
                placeholder="أعد كتابة كلمة المرور"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
              />
            </div>
            {message && <div className="auth-alert auth-alert-ok">{message}</div>}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور الجديدة'}
            </button>
          </form>
        )}

        {status === 'done' && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="auth-alert auth-alert-ok">{message}</div>
            <div className="row-wrap">
              <button type="button" className="btn btn-primary" onClick={() => { navigateTo('today'); openAuthModal('signin'); }}>
                تسجيل الدخول الآن
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => navigateTo('today')}>
                العودة للرئيسية
              </button>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="auth-alert auth-alert-error">{message}</div>
            <button type="button" className="btn btn-secondary" onClick={() => navigateTo('today')}>
              العودة للرئيسية
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
