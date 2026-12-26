import React, { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Brain,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  Compass,
  ExternalLink,
  LogIn,
  LogOut,
  MailWarning,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Sunrise,
  User as UserIcon,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useJidhr, type AppRoute } from '../context/JidhrContext';
import type { ThemeId } from '../types';
import { GlobalSearchModal } from './GlobalSearchModal';

const NAV_ITEMS: { id: AppRoute; label: string; icon: React.ReactNode }[] = [
  { id: 'today', label: 'الرئيسية', icon: <Sunrise size={17} /> },
  { id: 'paths', label: 'المسارات', icon: <Compass size={17} /> },
  { id: 'vault', label: 'الخزانة', icon: <BookMarked size={17} /> },
  { id: 'review', label: 'التثبيت', icon: <Brain size={17} /> },
  { id: 'circles', label: 'المجالس', icon: <Users size={17} /> },
  { id: 'plans', label: 'الخطط', icon: <CalendarRange size={17} /> },
];

const THEME_CYCLE: ThemeId[] = ['day', 'sepia', 'night', 'oled'];
const THEME_NAMES: Record<ThemeId, string> = {
  day: 'رقّ نقي',
  sepia: 'ورق عتيق',
  night: 'زمرد ليلي',
  oled: 'أسود ليلي',
};

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    user,
    authReady,
    isOffline,
    authFallbackUrl,
    clearAuthFallback,
    openAuthModal,
    resendVerification,
    logout,
    route,
    navigateTo,
    effectiveTheme,
    setTheme,
  } = useJidhr();

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  // Global Cmd/Ctrl + K cross-book search shortcut & Escape close for menus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK')) {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setAccountOpen(false);
        setConfirmLogout(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close account dropdown on outside click
  useEffect(() => {
    if (!accountOpen) return;
    const onClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
        setConfirmLogout(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [accountOpen]);

  // Close mobile drawer cleanly when viewport expands to desktop
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 960) setMenuOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(effectiveTheme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    void setTheme(next);
  };

  const handleNav = (id: AppRoute) => {
    setMenuOpen(false);
    setAccountOpen(false);
    setConfirmLogout(false);
    navigateTo(id);
  };

  const handleResendVerify = async () => {
    setSendingVerify(true);
    await resendVerification();
    setSendingVerify(false);
  };

  const handleConfirmedLogout = async () => {
    setConfirmLogout(false);
    setAccountOpen(false);
    setMenuOpen(false);
    await logout();
  };

  const firstName = user?.displayName?.trim().split(/\s+/)[0] || 'حسابي';

  return (
    <div className="site-shell">
      {/* World-Class Editorial Website Header */}
      <header className="site-header">
        <div className="site-header-inner">
          <button type="button" className="brand-mark" onClick={() => handleNav('today')}>
            <span className="brand-emblem">ج</span>
            <span style={{ textAlign: 'start' }}>
              <span className="brand-title">جِذر</span>
              <span className="brand-sub">تأسيس معرفي وقراءة منهجية</span>
            </span>
          </button>

          {/* Desktop Horizontal Website Navigation */}
          <nav className="site-nav" aria-label="التنقل الرئيسي">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`site-nav-link${route === item.id ? ' active' : ''}`}
                aria-current={route === item.id ? 'page' : undefined}
                onClick={() => handleNav(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Header Actions */}
          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label="بحث شامل في كل الكتب"
              title="بحث شامل في الكتب والمفاهيم (Ctrl+K)"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={18} />
            </button>

            <button
              type="button"
              className="icon-btn"
              aria-label={`تبديل المظهر (${THEME_NAMES[effectiveTheme]})`}
              title={`المظهر: ${THEME_NAMES[effectiveTheme]}`}
              onClick={cycleTheme}
            >
              {effectiveTheme === 'day' || effectiveTheme === 'sepia' ? <Moon size={18} /> : <Sun size={18} />}
            </button>

            {authReady && user ? (
              <div className="account-menu-wrap header-desktop-only" ref={accountRef}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  aria-haspopup="menu"
                  aria-expanded={accountOpen}
                  onClick={() => { setAccountOpen((o) => !o); setConfirmLogout(false); }}
                >
                  <UserIcon size={16} />
                  <span>{firstName}</span>
                  <ChevronDown size={14} />
                </button>

                {accountOpen && (
                  <div className="account-dropdown stack" role="menu" aria-label="قائمة الحساب">
                    <div className="account-dropdown-head">
                      <strong style={{ fontSize: 14.5 }}>{user.displayName || 'قارئ جِذر'}</strong>
                      {user.email && (
                        <span className="muted" dir="ltr" style={{ fontSize: 12, textAlign: 'start', wordBreak: 'break-all' }}>
                          {user.email}
                        </span>
                      )}
                      <div style={{ marginTop: 6 }}>
                        {user.emailVerified ? (
                          <span className="pill pill-brand" style={{ fontSize: 11.5 }}>
                            <CheckCircle2 size={12} /> بريد موثّق
                          </span>
                        ) : (
                          <div className="stack" style={{ gap: 6 }}>
                            <span className="pill pill-accent" style={{ fontSize: 11.5, alignSelf: 'flex-start' }}>
                              <MailWarning size={12} /> بانتظار تأكيد البريد
                            </span>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ minHeight: 34, fontSize: 12, paddingInline: 10 }}
                              disabled={sendingVerify}
                              onClick={() => void handleResendVerify()}
                            >
                              {sendingVerify ? 'جارٍ الإرسال…' : 'إعادة إرسال رابط التأكيد'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="account-dropdown-links">
                      <button type="button" role="menuitem" className="account-item-btn" onClick={() => handleNav('profile')}>
                        <UserIcon size={15} /> ملفي المعرفي وشهاداتي
                      </button>
                      <button type="button" role="menuitem" className="account-item-btn" onClick={() => handleNav('vault')}>
                        <BookMarked size={15} /> خزانتي وفوائدي
                      </button>
                      <button type="button" role="menuitem" className="account-item-btn" onClick={() => handleNav('plans')}>
                        <CalendarRange size={15} /> خطتي اليومية
                      </button>
                      <button type="button" role="menuitem" className="account-item-btn" onClick={() => handleNav('plus')}>
                        <ShieldCheck size={15} /> جِذر بلس (مجانًا الآن)
                      </button>
                    </div>

                    <div className="account-dropdown-foot">
                      {!confirmLogout ? (
                        <button
                          type="button"
                          role="menuitem"
                          className="account-item-btn danger"
                          onClick={() => setConfirmLogout(true)}
                        >
                          <LogOut size={15} /> تسجيل الخروج
                        </button>
                      ) : (
                        <div className="stack" style={{ gap: 6, padding: 6 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}>
                            هل تريد تسجيل الخروج من حسابك؟
                          </span>
                          <div className="row-wrap" style={{ gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ minHeight: 34, fontSize: 12.5, flex: 1, background: 'var(--danger)' }}
                              onClick={() => void handleConfirmedLogout()}
                            >
                              تأكيد الخروج
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ minHeight: 34, fontSize: 12.5, flex: 1 }}
                              onClick={() => setConfirmLogout(false)}
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : authReady ? (
              <button type="button" className="btn btn-primary header-desktop-only" onClick={() => openAuthModal('signin')}>
                <LogIn size={16} />
                تسجيل الدخول
              </button>
            ) : null}

            {/* Mobile Website Hamburger Toggle */}
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              aria-expanded={menuOpen}
              onClick={() => { setMenuOpen((o) => !o); setConfirmLogout(false); }}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Responsive Mobile Website Navigation Drawer */}
        {menuOpen && (
          <div className="mobile-web-drawer" role="region" aria-label="قائمة الموقع">
            <nav className="mobile-web-links">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`mobile-web-link${route === item.id ? ' active' : ''}`}
                  aria-current={route === item.id ? 'page' : undefined}
                  onClick={() => handleNav(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="mobile-web-actions">
              <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={() => handleNav('profile')}>
                <UserIcon size={16} />
                ملفي المعرفي وشهاداتي
              </button>
              <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={() => { setMenuOpen(false); setSearchOpen(true); }}>
                <Search size={16} />
                بحث شامل في كل الكتب
              </button>
              <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={cycleTheme}>
                {effectiveTheme === 'day' || effectiveTheme === 'sepia' ? <Moon size={16} /> : <Sun size={16} />}
                المظهر: {THEME_NAMES[effectiveTheme]}
              </button>
              {authReady && user ? (
                <div className="card-soft stack" style={{ gap: 8, padding: 12 }}>
                  <div className="row-between">
                    <div>
                      <strong style={{ fontSize: 14 }}>{user.displayName || 'قارئ جِذر'}</strong>
                      {user.email && (
                        <div className="muted" dir="ltr" style={{ fontSize: 12, textAlign: 'start' }}>
                          {user.email}
                        </div>
                      )}
                    </div>
                    {user.emailVerified && <span className="pill pill-brand" style={{ fontSize: 11 }}>موثّق</span>}
                  </div>
                  {!user.emailVerified && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ width: '100%', minHeight: 38, fontSize: 12.5 }}
                      disabled={sendingVerify}
                      onClick={() => void handleResendVerify()}
                    >
                      <MailWarning size={14} /> {sendingVerify ? 'جارٍ الإرسال…' : 'إعادة إرسال رابط تأكيد البريد'}
                    </button>
                  )}
                  {!confirmLogout ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ width: '100%', color: 'var(--danger)' }}
                      onClick={() => setConfirmLogout(true)}
                    >
                      <LogOut size={16} />
                      تسجيل الخروج
                    </button>
                  ) : (
                    <div className="row-wrap" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ flex: 1, background: 'var(--danger)' }}
                        onClick={() => void handleConfirmedLogout()}
                      >
                        تأكيد الخروج
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ flex: 1 }}
                        onClick={() => setConfirmLogout(false)}
                      >
                        إلغاء
                      </button>
                    </div>
                  )}
                </div>
              ) : authReady ? (
                <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => { setMenuOpen(false); openAuthModal('signin'); }}>
                  <LogIn size={16} />
                  تسجيل الدخول / إنشاء حساب
                </button>
              ) : null}
            </div>
          </div>
        )}
      </header>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      {isOffline && (
        <div style={{ maxWidth: 1180, width: '100%', margin: '10px auto 0', paddingInline: 20 }}>
          <div className="card-soft" role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderColor: 'var(--accent)' }}>
            <WifiOff size={16} color="var(--accent)" />
            <span style={{ fontSize: 13.5, color: 'var(--ink-2)' }}>
              انقطع الاتصال مؤقتًا — بياناتك محفوظة بأمان وستُستأنف المزامنة تلقائيًا فور عودة الإنترنت.
            </span>
          </div>
        </div>
      )}

      {authFallbackUrl && (
        <div style={{ maxWidth: 1180, width: '100%', margin: '14px auto 0', paddingInline: 20 }}>
          <div className="card-soft" role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span>لإتمام تسجيل الدخول بحساب جوجل، افتح المنصة في نافذة متصفح مستقلة:</span>
            <div className="row-wrap">
              <a href={authFallbackUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                <ExternalLink size={16} />
                افتح في متصفح مستقل
              </a>
              <button type="button" className="btn btn-ghost" onClick={clearAuthFallback}>إغلاق</button>
            </div>
          </div>
        </div>
      )}

      <main className="main-content">{children}</main>

      {/* Structured Multi-Column Website Footer */}
      <footer className="site-footer">
        <div className="site-footer-inner">
          <div className="site-footer-grid">
            <div className="stack" style={{ gap: 8 }}>
              <div className="row-wrap" style={{ gap: 10 }}>
                <span className="brand-emblem" style={{ width: 32, height: 32, fontSize: 18 }}>ج</span>
                <strong style={{ fontSize: 18 }}>منصة جِذر</strong>
              </div>
              <p className="muted" style={{ margin: 0, maxWidth: 360, lineHeight: 1.75 }}>
                منصة ويب عربية للتأسيس المعرفي والقراءة المنهجية المتصلة: مسارات مدروسة، قارئ عربي فاخر، خزانة فوائد، ومجالس مدارسة حية.
              </p>
            </div>

            <div className="stack" style={{ gap: 6 }}>
              <strong style={{ fontSize: 14, color: 'var(--ink)' }}>أقسام المنصة</strong>
              <div className="footer-links">
                {NAV_ITEMS.map((item) => (
                  <button key={item.id} type="button" className="footer-link-btn" onClick={() => handleNav(item.id)}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="stack" style={{ gap: 6 }}>
              <strong style={{ fontSize: 14, color: 'var(--ink)' }}>عن المنصة والثقة</strong>
              <div className="footer-links">
                <button type="button" className="footer-link-btn" onClick={() => handleNav('profile')}>
                  ملف القارئ المعرفي والشهادات
                </button>
                <button type="button" className="footer-link-btn" onClick={() => handleNav('plus')}>
                  جِذر بلس (التوسّع المستقبلي)
                </button>
                <button type="button" className="footer-link-btn" onClick={() => handleNav('about')}>
                  عن منهج جِذر التأسيسي
                </button>
                <button type="button" className="footer-link-btn" onClick={() => handleNav('privacy')}>
                  الخصوصية وشروط الاستخدام
                </button>
              </div>
              <div className="row-wrap muted" style={{ gap: 6, marginTop: 6, fontSize: 12.5 }}>
                <ShieldCheck size={15} color="var(--brand)" />
                <span>جميع حقوق المنهج والمنصة محفوظة © ٢٠٢٦ جِذر</span>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
