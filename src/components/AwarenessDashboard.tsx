import React, { useMemo } from 'react';
import { Award, CalendarDays, Compass, ShieldCheck } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { toArNum, todayYmd } from '../lib/arabic';

interface RankTier {
  id: string;
  title: string;
  minPoints: number;
  subtitle: string;
}

const RANKS: RankTier[] = [
  { id: 'r1', title: 'خطوة البداية', minPoints: 0, subtitle: 'تكسر التشتّت وتؤسّس أول ورد يومي هادئ' },
  { id: 'r2', title: 'مستعيد التركيز', minPoints: 25, subtitle: 'ثبّتّ عادة القراءة وبدأت تقطف أولى فوائدك' },
  { id: 'r3', title: 'طالب منهجي', minPoints: 80, subtitle: 'تقرأ بتدرّج واعٍ وتُوثّق المحطات وتختبر فهمك' },
  { id: 'r4', title: 'صاحب خزانة', minPoints: 180, subtitle: 'تُراكم شبكة فوائد ومصطلحات وكتب متقنة' },
  { id: 'r5', title: 'متأصّل الوعي', minPoints: 350, subtitle: 'تجمع بين عمق المنهج ورهافة اللسان وبصيرة الفكر' },
];

const CIRCLES = [
  { id: 'c1', label: 'القلب والمنهج', pathIds: ['P0', 'P1'], color: '#0F5132' },
  { id: 'c2', label: 'اللسان والأدب', pathIds: ['P2', 'P6'], color: '#8C5A2B' },
  { id: 'c3', label: 'الفكر والتاريخ والحضارة', pathIds: ['P3', 'P7'], color: '#1E4B6E' },
  { id: 'c4', label: 'الأصول والسكينة', pathIds: ['P4', 'P5'], color: '#6E2E42' },
];

function getLast28Days(): { ymd: string; label: string; isToday: boolean }[] {
  const days: { ymd: string; label: string; isToday: boolean }[] = [];
  const todayStr = todayYmd();
  const fmt = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' });
  const now = new Date();
  for (let i = 27; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const ymd = `${y}-${m}-${day}`;
    days.push({ ymd, label: fmt.format(d), isToday: ymd === todayStr });
  }
  return days;
}

export function AwarenessDashboard() {
  const {
    catalog,
    progressMap,
    highlights,
    terms,
    stations,
    quizResults,
    activityDays,
    profile,
    navigateTo,
  } = useJidhr();

  const metrics = useMemo(() => {
    const progressList = Object.values(progressMap);
    const totalPagesRead = progressList.reduce((sum, p) => sum + Math.max(0, p.currentPage - 1), 0);
    const completedBooks = progressList.filter((p) => p.status === 'completed').length;
    const passedQuizzes = Object.values(quizResults).filter((q) => q.passed);
    const passedBookExams = passedQuizzes.filter((q) => q.scope === 'book').length;

    const points =
      totalPagesRead +
      highlights.length * 4 +
      terms.length * 4 +
      stations.length * 8 +
      passedQuizzes.length * 15 +
      completedBooks * 25;

    let rankIdx = 0;
    for (let i = 0; i < RANKS.length; i++) {
      if (points >= RANKS[i].minPoints) rankIdx = i;
    }
    const currentRank = RANKS[rankIdx];
    const nextRank = RANKS[rankIdx + 1] || null;
    const rankPct = nextRank
      ? Math.min(
          100,
          Math.max(
            4,
            Math.round(((points - currentRank.minPoints) / Math.max(1, nextRank.minPoints - currentRank.minPoints)) * 100)
          )
        )
      : 100;

    // 4-Circle Awareness Compass scores (0..100 per circle)
    const books = catalog?.books || [];
    const circleStats = CIRCLES.map((circle) => {
      const circleBooks = books.filter((b) => circle.pathIds.includes(b.pathId));
      if (!circleBooks.length) return { ...circle, pct: 0, touched: 0, total: 0 };
      let sumPct = 0;
      let touched = 0;
      for (const b of circleBooks) {
        const prog = progressMap[b.id];
        const bookExam = quizResults[`${b.id}_book`];
        let bScore = 0;
        if (prog) {
          bScore = Math.min(100, Math.round((prog.currentPage / Math.max(1, b.pageCount)) * 100));
          if (prog.currentPage > 1 || prog.status === 'completed') touched += 1;
        }
        if (bookExam?.passed) {
          bScore = Math.max(bScore, 100);
          if (touched === 0) touched += 1;
        }
        sumPct += bScore;
      }
      return {
        ...circle,
        pct: Math.min(100, Math.round(sumPct / circleBooks.length)),
        touched,
        total: circleBooks.length,
      };
    });

    const leastExplored = [...circleStats].sort((a, b) => a.pct - b.pct)[0];
    return {
      points,
      currentRank,
      nextRank,
      rankIdx,
      rankPct,
      passedBookExams,
      completedBooks,
      circleStats,
      leastExplored,
    };
  }, [catalog, progressMap, highlights, terms, stations, quizResults]);

  const heatmap = useMemo(() => {
    const activeSet = new Set(activityDays);
    const days = getLast28Days().map((d) => ({ ...d, active: activeSet.has(d.ymd) }));
    const activeCount = days.filter((d) => d.active).length;
    // Compute compassionate streak with 1 weekly Grace Shield (درع الرّفق)
    let streak = 0;
    let graceCandidate = false;
    let graceUsed = false;
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i].active) {
        if (graceCandidate) graceUsed = true;
        streak += 1;
      } else if (i === days.length - 1) {
        // Today not read yet doesn't break yesterday's streak
        continue;
      } else if (!graceCandidate) {
        graceCandidate = true;
      } else {
        break;
      }
    }
    const effectiveStreak = Math.max(streak, profile?.streakDays || 0);
    return { days, activeCount, effectiveStreak, graceUsed };
  }, [activityDays, profile]);

  // SVG Diamond Compass Coordinates (center 70,70; radius 54)
  const compassPoints = useMemo(() => {
    const vals = metrics.circleStats.map((c) => Math.max(0.16, c.pct / 100));
    const cx = 70;
    const cy = 70;
    const R = 52;
    const pts = [
      [cx, cy - R * vals[0]], // Top: القلب والمنهج
      [cx + R * vals[1], cy], // Right: اللسان والذوق
      [cx, cy + R * vals[2]], // Bottom: الفكر والسنن
      [cx - R * vals[3], cy], // Left: الأصول والتزكية
    ];
    return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  }, [metrics.circleStats]);

  return (
    <section className="awareness-grid" aria-label="بوصلة الوعي والترقّي المعرفي">
      {/* 1. Intellectual Mastery Rank & Weekly Grace Shield */}
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row-between">
          <span className="section-eyebrow">درجة الترقّي المعرفي</span>
          <span className="muted" style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Award size={13} color="var(--accent)" /> {toArNum(metrics.passedBookExams)} شهادة إتقان
          </span>
        </div>

        <div className="row-between" style={{ alignItems: 'flex-end' }}>
          <div>
            <div className="muted" style={{ fontSize: 12.5 }}>رتبتك الحالية ({toArNum(metrics.rankIdx + 1)} من {toArNum(RANKS.length)})</div>
            <h2 className="h2" style={{ margin: '2px 0 4px', fontSize: 22, color: 'var(--brand)' }}>
              {metrics.currentRank.title}
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>{metrics.currentRank.subtitle}</p>
          </div>
          <div style={{ textAlign: 'end' }}>
            <strong style={{ fontSize: 22, color: 'var(--ink)' }}>{toArNum(metrics.points)}</strong>
            <div className="muted" style={{ fontSize: 12 }}>نقطة بناء</div>
          </div>
        </div>

        <div className="stack" style={{ gap: 6 }}>
          <div className="prog-track">
            <div className="prog-fill" style={{ width: `${metrics.rankPct}%` }} />
          </div>
          <div className="row-between muted" style={{ fontSize: 12.5 }}>
            {metrics.nextRank ? (
              <>
                <span>الرتبة التالية: <strong style={{ color: 'var(--ink)' }}>{metrics.nextRank.title}</strong></span>
                <span>باقي {toArNum(Math.max(0, metrics.nextRank.minPoints - metrics.points))} نقطة</span>
              </>
            ) : (
              <span>بلغت أعلى رتب التأسيس المعرفي في «جِذر» — بارك الله في علمك!</span>
            )}
          </div>
        </div>

        {/* Humane Weekly Grace Shield */}
        <div className="grace-shield-box">
          <ShieldCheck size={20} color="var(--brand)" style={{ flexShrink: 0 }} />
          <div>
            <strong style={{ fontSize: 13.5, color: 'var(--ink)', display: 'block' }}>
              درع الرّفق الأسبوعي {heatmap.graceUsed ? '(استُخدم هذا الأسبوع لحماية سلسلتك)' : '(جاهز لحمايتك)'}
            </strong>
            <span className="muted" style={{ fontSize: 12.5 }}>
              في «جِذر» نُقدّر الاستمرار الهادئ لا الضغط: يوم راحة واحد أسبوعيًا لا يكسر سلسلة مداومتك ({toArNum(heatmap.effectiveStreak)} يوم).
            </span>
          </div>
        </div>

        {/* 28-Day Activity Heatmap */}
        <div className="stack" style={{ gap: 8, paddingTop: 4 }}>
          <div className="row-between">
            <span style={{ fontWeight: 700, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CalendarDays size={15} color="var(--brand)" /> خريطة المداومة (٢٨ يومًا)
            </span>
            <span className="muted" style={{ fontSize: 12.5 }}>
              {toArNum(heatmap.activeCount)} يوم قراءة نشط
            </span>
          </div>
          <div className="heatmap-grid" role="grid" aria-label="نشاط القراءة خلال آخر ٢٨ يومًا">
            {heatmap.days.map((d) => (
              <div
                key={d.ymd}
                role="gridcell"
                className={`heatmap-cell${d.active ? ' active' : ''}${d.isToday ? ' today' : ''}`}
                title={`${d.label}: ${d.active ? 'يوم قراءة نشط' : 'بدون نشاط مسجّل'}`}
                aria-label={`${d.label}: ${d.active ? 'يوم قراءة نشط' : 'بدون نشاط مسجّل'}`}
              />
            ))}
          </div>
          <div className="row-between muted" style={{ fontSize: 11.5 }}>
            <span>قبل ٤ أسابيع</span>
            <span className="row-wrap" style={{ gap: 8 }}>
              <span className="row-wrap" style={{ gap: 4 }}>
                <span className="heatmap-legend-dot" /> راحة
              </span>
              <span className="row-wrap" style={{ gap: 4 }}>
                <span className="heatmap-legend-dot active" /> يوم نشط
              </span>
            </span>
            <span>اليوم</span>
          </div>
        </div>
      </div>

      {/* 2. Four-Circle Awareness Compass */}
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row-between">
          <span className="section-eyebrow" style={{ color: 'var(--accent)' }}>
            <Compass size={13} /> بوصلة الدوائر الأربع للوعي
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 34, padding: '0 8px', fontSize: 12.5 }}
            onClick={() => navigateTo('paths')}
          >
            تصفّح المسارات
          </button>
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          تُقيس توازنك بين دوائر المعرفة الأربع لبناء عقلٍ منضبط، ولسانٍ فصيح، وبصيرةٍ حضارية، وقلبٍ مطمئن.
        </p>

        <div className="compass-layout">
          <svg
            className="compass-svg"
            viewBox="0 0 140 140"
            role="img"
            aria-label="رسم توازن الدوائر الأربع للوعي"
          >
            {/* Concentric guide diamonds */}
            {[18, 35, 52].map((r) => (
              <polygon
                key={r}
                points={`70,${70 - r} ${70 + r},70 70,${70 + r} ${70 - r},70`}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="1"
                strokeDasharray={r === 52 ? undefined : '2 2'}
              />
            ))}
            <line x1="70" y1="16" x2="70" y2="124" stroke="var(--border)" strokeWidth="1" />
            <line x1="16" y1="70" x2="124" y2="70" stroke="var(--border)" strokeWidth="1" />
            <polygon
              points={compassPoints}
              fill="rgba(15, 81, 50, 0.22)"
              stroke="var(--brand)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="70" cy="70" r="3" fill="var(--accent)" />
          </svg>

          <div className="stack" style={{ flex: 1, gap: 10, minWidth: 0 }}>
            {metrics.circleStats.map((c) => (
              <div key={c.id} className="stack" style={{ gap: 4 }}>
                <div className="row-between" style={{ fontSize: 13 }}>
                  <strong style={{ color: 'var(--ink)' }}>{c.label}</strong>
                  <span className="muted">{toArNum(c.pct)}٪</span>
                </div>
                <div className="prog-track" style={{ height: 7 }}>
                  <div className="prog-fill" style={{ width: `${Math.max(c.pct, 3)}%`, background: c.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {metrics.leastExplored && (
          <div className="card-soft" style={{ padding: '10px 12px', fontSize: 13, color: 'var(--ink-2)' }}>
            <strong style={{ color: 'var(--brand)' }}>توصية التوازن: </strong>
            دائرة <strong>«{metrics.leastExplored.label}»</strong> بانتظار لمستك التالية لتحقيق نموٍ معرفي متكامل.
          </div>
        )}
      </div>
    </section>
  );
}
