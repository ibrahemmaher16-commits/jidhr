import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, LogIn, Mail, UserPlus, X } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function EyeSvg({ hidden }: { hidden: boolean }) {
  return hidden ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    closeAuthModal,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
  } = useJidhr();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(authModalMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [invalidField, setInvalidField] = useState<'' | 'name' | 'email' | 'password'>('');

  useEffect(() => {
    setMode(authModalMode);
    setErrorMsg('');
    setInfoMsg('');
    setInvalidField('');
  }, [authModalMode, authModalOpen]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (authModalOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [authModalOpen]);

  // Progressive-enhancement fallback for light-dismiss when dialog.closedBy is unsupported
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg || 'closedBy' in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => { pressedOutside = isOutside(e); };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dlg.close();
      pressedOutside = false;
    };
    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);
    return () => {
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    };
  }, [authModalOpen]);

  if (!authModalOpen) return null;

  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    setInvalidField('');
    const u = await loginWithGoogle();
    setBusy(false);
    if (u) closeAuthModal();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setInvalidField('');

    const cleanEmail = email.trim();

    if (mode === 'reset') {
      if (!cleanEmail) {
        setInvalidField('email');
        setErrorMsg('أدخل بريدك الإلكتروني أولًا.');
        return;
      }
      if (!EMAIL_RE.test(cleanEmail)) {
        setInvalidField('email');
        setErrorMsg('صيغة البريد الإلكتروني غير صحيحة (مثال: name@example.com).');
        return;
      }
      setBusy(true);
      const res = await requestPasswordReset(cleanEmail);
      setBusy(false);
      if (res.ok) setInfoMsg(res.message);
      else setErrorMsg(res.message);
      return;
    }

    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        setInvalidField('name');
        setErrorMsg('اكتب اسمك الكامل (حرفين على الأقل).');
        return;
      }
      if (!cleanEmail) {
        setInvalidField('email');
        setErrorMsg('أدخل بريدك الإلكتروني.');
        return;
      }
      if (!EMAIL_RE.test(cleanEmail)) {
        setInvalidField('email');
        setErrorMsg('صيغة البريد الإلكتروني غير صحيحة (مثال: name@example.com).');
        return;
      }
      if (password.length < 6) {
        setInvalidField('password');
        setErrorMsg('كلمة المرور يجب أن تكون ٦ أحرف أو أرقام على الأقل.');
        return;
      }
      setBusy(true);
      const outcome = await registerWithEmail(fullName, cleanEmail, password);
      setBusy(false);
      if (outcome.user) {
        setPassword('');
        closeAuthModal();
      } else if (outcome.message) {
        setErrorMsg(outcome.message);
      }
      return;
    }

    // Sign-in validation (100% Arabic, no English browser bubbles)
    if (!cleanEmail) {
      setInvalidField('email');
      setErrorMsg('أدخل بريدك الإلكتروني لتسجيل الدخول.');
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setInvalidField('email');
      setErrorMsg('صيغة البريد الإلكتروني غير صحيحة (مثال: name@example.com).');
      return;
    }
    if (!password) {
      setInvalidField('password');
      setErrorMsg('أدخل كلمة المرور.');
      return;
    }

    setBusy(true);
    const outcome = await loginWithEmail(cleanEmail, password);
    setBusy(false);
    if (outcome.user) {
      setPassword('');
      closeAuthModal();
    } else if (outcome.message) {
      setErrorMsg(outcome.message);
    }
  };

  const switchMode = (next: 'signin' | 'signup' | 'reset') => {
    setMode(next);
    setErrorMsg('');
    setInfoMsg('');
    setInvalidField('');
  };

  const headingTitle =
    mode === 'signup'
      ? 'إنشاء حساب قارئ في «جِذر»'
      : mode === 'reset'
        ? 'استعادة كلمة المرور'
        : 'تسجيل الدخول إلى «جِذر»';

  return (
    <dialog
      ref={dialogRef}
      className="native-dialog auth-dialog"
      aria-labelledby="auth-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        closeAuthModal();
      }}
    >
      <div className="native-dialog-body stack" style={{ gap: 14 }}>
        <div className="row-between">
          <div>
            <span className="pill pill-brand">مزامنة سحابية آمنة</span>
            <h1 id="auth-dialog-title" className="h2" style={{ margin: '6px 0 0' }}>
              {headingTitle}
            </h1>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="إغلاق نافذة تسجيل الدخول"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={18} />
          </button>
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
          احفظ تقدّمك في المسارات، فوائدك في الخزانة، بطاقات التثبيت، وشهادات إتمام الكتب على كل أجهزتك.
        </p>

        {/* Mode Switcher */}
        <div className="chip-row" role="tablist" aria-label="طريقة المصادقة">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            className={`chip${mode === 'signin' ? ' active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => switchMode('signin')}
          >
            <LogIn size={15} /> تسجيل الدخول
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`chip${mode === 'signup' ? ' active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => switchMode('signup')}
          >
            <UserPlus size={15} /> حساب جديد
          </button>
        </div>

        {/* Federated Google Login */}
        {mode !== 'reset' && (
          <>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', justifyContent: 'center', fontWeight: 700 }}
              disabled={busy}
              onClick={() => void handleGoogle()}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.85z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.09A12 12 0 0 0 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.09z" />
                <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09C6.23 6.87 8.88 4.76 12 4.76z" />
              </svg>
              المتابعة بحساب جوجل
            </button>

            <div className="auth-divider" aria-hidden="true">
              <span>أو بالبريد الإلكتروني وكلمة المرور</span>
            </div>
          </>
        )}

        {/* Email & Password Form (noValidate for 100% Arabic custom validation) */}
        <form className="stack" style={{ gap: 12 }} noValidate onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <div className="stack" style={{ gap: 5 }}>
              <label htmlFor="full-name" className="field-label">الاسم الكامل</label>
              <input
                id="full-name"
                name="full-name"
                type="text"
                className="input"
                aria-invalid={invalidField === 'name'}
                autoComplete="name"
                enterKeyHint="next"
                maxLength={120}
                placeholder="مثال: إبراهيم ماهر"
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); if (invalidField === 'name') setInvalidField(''); }}
              />
            </div>
          )}

          <div className="stack" style={{ gap: 5 }}>
            <label htmlFor="auth-email" className="field-label">البريد الإلكتروني</label>
            <input
              id="auth-email"
              name="email"
              type="email"
              dir="ltr"
              className="input"
              style={{ textAlign: 'start' }}
              aria-invalid={invalidField === 'email'}
              autoComplete="username"
              spellCheck={false}
              enterKeyHint={mode === 'reset' ? 'done' : 'next'}
              autoFocus={mode === 'signin'}
              placeholder="name@example.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (invalidField === 'email') setInvalidField(''); }}
            />
          </div>

          {mode !== 'reset' && (
            <div className="stack" style={{ gap: 5 }}>
              <div className="row-between">
                <label htmlFor={mode === 'signup' ? 'new-password' : 'current-password'} className="field-label">
                  كلمة المرور
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    className="footer-link-btn"
                    style={{ fontSize: 12.5, padding: '2px 4px', minHeight: 28 }}
                    onClick={() => switchMode('reset')}
                  >
                    نسيت كلمة المرور؟
                  </button>
                )}
              </div>
              <div className="password-field-wrap">
                <input
                  id={mode === 'signup' ? 'new-password' : 'current-password'}
                  name="password"
                  type={showPw ? 'text' : 'password'}
                  dir="ltr"
                  className="input pw-input"
                  aria-invalid={invalidField === 'password'}
                  style={{ width: '100%', paddingLeft: 48, paddingRight: 12, textAlign: 'right' }}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  enterKeyHint="done"
                  placeholder={mode === 'signup' ? '٦ أحرف أو أرقام على الأقل' : 'أدخل كلمة المرور'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); if (invalidField === 'password') setInvalidField(''); }}
                />
                <button
                  type="button"
                  className="pw-toggle-btn"
                  aria-label={showPw ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  title={showPw ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  onClick={() => setShowPw((v) => !v)}
                >
                  <EyeSvg hidden={showPw} />
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="auth-alert auth-alert-error">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div role="status" className="auth-alert auth-alert-ok">
              {infoMsg}
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>
            {mode === 'signup' ? (
              <><UserPlus size={17} /> {busy ? 'جارٍ إنشاء الحساب…' : 'إنشاء حساب جديد'}</>
            ) : mode === 'reset' ? (
              <><KeyRound size={17} /> {busy ? 'جارٍ الإرسال…' : 'إرسال رابط استعادة كلمة المرور'}</>
            ) : (
              <><Mail size={17} /> {busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول بالبريد'}</>
            )}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%' }}
              onClick={() => switchMode('signin')}
            >
              العودة لتسجيل الدخول
            </button>
          )}
        </form>
      </div>
    </dialog>
  );
}
