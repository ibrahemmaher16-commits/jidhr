import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Feather, Flame, Sparkles, Trophy } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { toArNum } from '../lib/arabic';

const LEGACY_JOINED_KEY = 'jidhr_joined_challenges_v1';
const getJoinedKey = (uid?: string | null) => `jidhr_joined_challenges_${uid || 'guest'}_v1`;

function loadJoined(uid?: string | null): string[] {
  try {
    const raw = window.localStorage.getItem(getJoinedKey(uid));
    if (raw) return JSON.parse(raw) as string[];
    if (!uid) {
      const legacy = window.localStorage.getItem(LEGACY_JOINED_KEY);
      if (legacy) return JSON.parse(legacy) as string[];
    }
    return ['ch-14-focus'];
  } catch {
    return ['ch-14-focus'];
  }
}

export function SeasonalChallengesSection() {
  const { user, activityDays, progressMap, booksById, highlights, terms, openReader, navigateTo, showToast } = useJidhr();
  const uid = user?.uid || null;
  const [joined, setJoined] = useState<string[]>(() => loadJoined(uid));

  useEffect(() => {
    setJoined(loadJoined(uid));
  }, [uid]);

  const toggleJoin = (id: string, title: string) => {
    const exists = joined.includes(id);
    const next = exists ? joined.filter((x) => x !== id) : [...joined, id];
    setJoined(next);
    try {
      window.localStorage.setItem(getJoinedKey(uid), JSON.stringify(next));
    } catch { /* ignore */ }
    showToast(exists ? `تم إيقاف متابعة «${title}»` : `انضممت بنجاح إلى «${title}» — بارك الله في همّتك!`);
  };

  const stats = useMemo(() => {
    // 1. Active days in last 14 days
    const now = new Date();
    const last14 = new Set<string>();
    for (let i = 0; i < 14; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      last14.add(ymd);
    }
    const active14 = activityDays.filter((d) => last14.has(d)).length;

    // 2. Book completion challenge (best active book progress or completed count)
    const progs = Object.values(progressMap);
    const completedCount = progs.filter((p) => p.status === 'completed').length;
    let bestPct = completedCount > 0 ? 100 : 0;
    let bestBookId = 'B-00';
    for (const p of progs) {
      const bk = booksById[p.bookId];
      if (!bk) continue;
      const pct = Math.min(100, Math.round((p.currentPage / Math.max(1, bk.pageCount)) * 100));
      if (pct > bestPct) {
        bestPct = pct;
        bestBookId = bk.id;
      }
    }

    // 3. Eloquence & Retention challenge: 10 terms + 5 highlights = 15 items
    const eloquenceScore = Math.min(15, terms.length + highlights.length);
    const eloquencePct = Math.round((eloquenceScore / 15) * 100);

    return {
      active14,
      pct14: Math.min(100, Math.round((active14 / 14) * 100)),
      completedCount,
      bestPct,
      bestBookId,
      eloquenceScore,
      eloquencePct,
    };
  }, [activityDays, progressMap, booksById, highlights.length, terms.length]);

  const challenges = [
    {
      id: 'ch-14-focus',
      badge: 'تحدي التركيز والسكينة',
      title: '١٤ يومًا لكسر التشتّت',
      desc: '١٠ دقائق قراءة هادئة يوميًا بعيدًا عن ضجيج الشاشات لإعادة تأهيل عضلة الانتباه العميق.',
      progressLabel: `${toArNum(stats.active14)} / ١٤ يومًا`,
      pct: stats.pct14,
      icon: <Flame size={17} color="var(--brand)" />,
      actionLabel: 'ابدأ ورد اليوم',
      onAction: () => openReader(stats.bestBookId, progressMap[stats.bestBookId]?.currentPage || 1),
    },
    {
      id: 'ch-month-book',
      badge: 'تحدي الإتمام الشهري',
      title: 'أتمم كتابًا واحدًا هذا الشهر',
      desc: 'اختر كتابًا قصيرًا أو متوسطًا من مسارك، وأكمله بالمحطات واختبار الفهم لتنال شهادته.',
      progressLabel: stats.completedCount > 0 ? `أتممت ${toArNum(stats.completedCount)} كتاب ✓` : `${toArNum(stats.bestPct)}٪ من أقرب كتاب`,
      pct: stats.bestPct,
      icon: <Trophy size={17} color="var(--accent)" />,
      actionLabel: 'اختر كتابك',
      onAction: () => navigateTo('paths'),
    },
    {
      id: 'ch-eloquence',
      badge: 'تحدي اللسان والخزانة',
      title: '١٥ فائدة ومصطلحًا حيًّا',
      desc: 'اقتنص مصطلحات جديدة من القارئ ودوّن فوائدك لترسخ المعرفة وتقوى سليقتك العربية.',
      progressLabel: `${toArNum(stats.eloquenceScore)} / ١٥ أثرًا`,
      pct: stats.eloquencePct,
      icon: <Feather size={17} color="var(--brand)" />,
      actionLabel: 'افتح الخزانة',
      onAction: () => navigateTo('vault'),
    },
  ];

  return (
    <section className="card stack scroll-reveal" style={{ gap: 14 }} aria-label="التحديات الموسمية الجماعية">
      <div className="row-between" style={{ gap: 10 }}>
        <div className="stack" style={{ gap: 3 }}>
          <span className="pill pill-brand" style={{ alignSelf: 'flex-start' }}>
            <Sparkles size={13} /> التحديات الموسمية الوقورة
          </span>
          <h2 className="h2" style={{ margin: '2px 0 0' }}>مواسم الانتظام وبناء العادة</h2>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            تحديات هادئة تُقاس فيها همّتك بتقدّمك الحقيقي بلا ضغط ولا سباق مصطنع.
          </p>
        </div>
      </div>

      <div className="grid-3">
        {challenges.map((ch) => {
          const isJoined = joined.includes(ch.id);
          const isDone = ch.pct >= 100;
          return (
            <article
              key={ch.id}
              className="card-soft stack"
              style={{
                gap: 10,
                padding: 16,
                borderColor: isDone ? 'var(--brand)' : isJoined ? 'var(--border-strong)' : undefined,
              }}
            >
              <div className="row-between" style={{ gap: 6 }}>
                <span className="pill" style={{ fontSize: 11.5 }}>{ch.badge}</span>
                {ch.icon}
              </div>

              <h3 className="h3" style={{ margin: 0 }}>{ch.title}</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.65 }}>{ch.desc}</p>

              <div className="stack" style={{ gap: 5, marginTop: 'auto' }}>
                <div className="row-between" style={{ fontSize: 12.5 }}>
                  <strong style={{ color: isDone ? 'var(--brand)' : 'var(--ink)' }}>{ch.progressLabel}</strong>
                  <span className="muted">{toArNum(ch.pct)}٪</span>
                </div>
                <div className="prog-track" style={{ height: 7 }}>
                  <div className="prog-fill" style={{ width: `${Math.max(ch.pct, 4)}%` }} />
                </div>
              </div>

              <div className="row-wrap" style={{ gap: 6, paddingTop: 4 }}>
                <button
                  type="button"
                  className={isJoined ? 'btn btn-secondary' : 'btn btn-primary'}
                  style={{ minHeight: 36, fontSize: 12.5, flex: 1 }}
                  onClick={() => toggleJoin(ch.id, ch.title)}
                >
                  <CheckCircle2 size={14} />
                  {isJoined ? 'مشارك في التحدي' : 'انضم للتحدي'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ minHeight: 36, fontSize: 12.5, paddingInline: 10 }}
                  onClick={ch.onAction}
                >
                  <BookOpen size={14} />
                  {ch.actionLabel}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
