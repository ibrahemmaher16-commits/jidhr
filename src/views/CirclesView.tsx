import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { BookOpen, Copy, Pause, Play, Plus, RotateCcw, Send, Users } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { auth, db, logFirestoreListenerIssue, OperationType } from '../firebase';
import { toArNum } from '../lib/arabic';
import type { CircleNote, CircleNoteKind, ReadingCircle } from '../types';

const STAGES = [
  { label: '١. التثنية والاستحضار', minutes: 15 },
  { label: '٢. المدارسة والأسئلة', minutes: 30 },
  { label: '٣. الاتفاق والخلاصة', minutes: 15 },
];

const NOTE_KIND_LABELS: Record<CircleNoteKind, string> = {
  benefit: 'فائدة',
  question: 'سؤال للمدارسة',
  agreement: 'اتفاق عملي',
};

function generateSecureInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  window.crypto.getRandomValues(bytes);
  let out = 'JZ-';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function CirclesView() {
  const { user, openAuthModal, catalog, booksById, openReader, showToast } = useJidhr();

  const [circles, setCircles] = useState<ReadingCircle[]>([]);
  const [confirmedCircleIds, setConfirmedCircleIds] = useState<string[]>([]);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  const [notes, setNotes] = useState<CircleNote[]>([]);

  // Create circle form
  const [title, setTitle] = useState('');
  const [bookId, setBookId] = useState('B-14');
  const [stationNum, setStationNum] = useState(1);

  // Join by code
  const [joinCode, setJoinCode] = useState('');

  // Post note inside selected circle
  const [noteKind, setNoteKind] = useState<CircleNoteKind>('benefit');
  const [noteBody, setNoteBody] = useState('');

  // Built-in 60-minute Majlis session timer (15 / 30 / 15)
  const [stageIdx, setStageIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(STAGES[0].minutes * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Subscribe to user's reading circles (scoped strictly by memberIds array-contains uid!)
  useEffect(() => {
    if (!user) {
      setCircles([]);
      setConfirmedCircleIds([]);
      setSelectedCircleId(null);
      return;
    }
    const q = query(collection(db, 'readingCircles'), where('memberIds', 'array-contains', user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ReadingCircle, 'id'>) }))
          .sort((a, b) => b.updatedAt - a.updatedAt);
        const confirmed = snap.docs
          .filter((d) => !d.metadata.hasPendingWrites && Array.isArray(d.data().memberIds) && d.data().memberIds.includes(user.uid))
          .map((d) => d.id);
        setCircles(list);
        setConfirmedCircleIds(confirmed);
        setSelectedCircleId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list.length > 0 ? list[0].id : null;
        });
      },
      (err) => logFirestoreListenerIssue(err, OperationType.LIST, 'readingCircles')
    );
    return () => unsub();
  }, [user]);

  const isSelectedConfirmed = Boolean(selectedCircleId && confirmedCircleIds.includes(selectedCircleId));

  // Subscribe to notes ONLY after parent circle membership is server-confirmed (zero permission races!)
  useEffect(() => {
    if (!user || !selectedCircleId || !isSelectedConfirmed) {
      setNotes([]);
      return;
    }
    const q = query(
      collection(db, 'readingCircles', selectedCircleId, 'notes'),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setNotes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CircleNote, 'id'>) })));
      },
      (err) => logFirestoreListenerIssue(err, OperationType.LIST, `readingCircles/${selectedCircleId}/notes`)
    );
    return () => unsub();
  }, [user, selectedCircleId, isSelectedConfirmed]);

  // Countdown tick for Majlis 15/30/15 timer
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (stageIdx < STAGES.length - 1) {
            const next = stageIdx + 1;
            setStageIdx(next);
            showToast(`انتقل المجلس إلى المرحلة: ${STAGES[next].label}`);
            return STAGES[next].minutes * 60;
          }
          setTimerRunning(false);
          showToast('اكتملت جلسة المدارسة الأسبوعية بحمد الله!');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, stageIdx, showToast]);

  const handleCreateCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = auth.currentUser;
    if (!u) {
      openAuthModal('signin');
      return;
    }
    const bk = booksById[bookId];
    if (!title.trim() || !bk) return;
    const code = generateSecureInviteCode();
    const now = Date.now();
    try {
      const ref = await addDoc(collection(db, 'readingCircles'), {
        ownerId: u.uid,
        ownerName: (u.displayName || 'مؤسس المجلس').slice(0, 120),
        title: title.trim().slice(0, 160),
        bookId: bk.id,
        bookTitle: bk.title.slice(0, 200),
        stationNum: Math.max(1, Math.min(200, Math.round(Number(stationNum) || 1))),
        inviteCode: code,
        memberIds: [u.uid],
        isOpen: true,
        createdAt: now,
        updatedAt: now,
      });
      setTitle('');
      setSelectedCircleId(ref.id);
      showToast(`تم إنشاء المجلس! رمز الدعوة: ${code}`);
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.CREATE, 'readingCircles');
      showToast('تعذّر إنشاء المجلس الآن — تحقق من اتصالك وحاول مجددًا.');
    }
  };

  const handleJoinCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = auth.currentUser;
    if (!u) {
      openAuthModal('signin');
      return;
    }
    const cleanCode = joinCode.trim().toUpperCase();
    if (cleanCode.length < 6) {
      showToast('أدخل رمز الدعوة كاملًا للانضمام.');
      return;
    }
    try {
      const token = await u.getIdToken();
      const res = await fetch('/api/circles/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ inviteCode: cleanCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'تعذّر الانضمام للمجلس بهذا الرمز.');
        return;
      }
      setSelectedCircleId(data.circleId);
      setJoinCode('');
      showToast(data.alreadyMember ? 'أنت عضو بالفعل في هذا المجلس.' : `انضممت بنجاح إلى مجلس «${data.title}»!`);
    } catch {
      showToast('تعذّر الاتصال بالخادم للانضمام، حاول مجددًا.');
    }
  };

  const handlePostNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = auth.currentUser;
    if (!u || !selectedCircleId || noteBody.trim().length < 4) return;
    try {
      await addDoc(collection(db, 'readingCircles', selectedCircleId, 'notes'), {
        circleId: selectedCircleId,
        ownerId: u.uid,
        authorName: (u.displayName || 'عضو المجلس').slice(0, 120),
        kind: noteKind,
        body: noteBody.trim().slice(0, 2000),
        createdAt: Date.now(),
      });
      setNoteBody('');
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.CREATE, `readingCircles/${selectedCircleId}/notes`);
      showToast('تعذّر إرسال المشاركة الآن — تحقق من اتصالك وحاول مجددًا.');
    }
  };

  const activeCircle = circles.find((c) => c.id === selectedCircleId) || null;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  if (!user) {
    const sampleNotes = [
      { id: 'dn-1', author: 'طارق المنصور', kind: 'benefit' as CircleNoteKind, body: 'تحديد ١٠ دقائق ثابتة بعد الفجر ألغى تمامًا مقاومة فتح الكتاب في أول أسبوع.' },
      { id: 'dn-2', author: 'سارة عبد الرحمن', kind: 'question' as CircleNoteKind, body: 'كيف نفرّق عمليًا بين الاطلاع الأفقي المفيد وبين التشتّت في عدة كتب بلا عمق؟' },
      { id: 'dn-3', author: 'عمر الشافعي', kind: 'agreement' as CircleNoteKind, body: 'اتفقنا هذا الأسبوع أن يوثّق كل عضو ٣ فوائد في خزانته قبل لقاء الجمعة القادم.' },
    ];
    return (
      <div className="stack">
        <section className="hero-card row-between">
          <div className="stack" style={{ gap: 6, maxWidth: 620 }}>
            <span className="hero-kicker"><Users size={14} /> معاينة تفاعلية لمجالس المدارسة الحية</span>
            <h1 className="h1" style={{ margin: 0 }}>مجالس المدارسة الحية</h1>
            <p className="muted" style={{ margin: 0 }}>
              اقرأ نفس الكتاب ونفس المحطة مع أصدقائك، شارك فوائدك وأسئلتك لحظيًا، وأدر جلستك الأسبوعية بمؤقّت المنهج (١٥ د تثنية ← ٣٠ د مدارسة ← ١٥ د اتفاق).
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => openAuthModal('signin')}>
            سجّل الدخول لإنشاء أو الانضمام لمجلس
          </button>
        </section>

        <section className="card stack">
          <div className="row-between">
            <div>
              <div className="row-wrap" style={{ gap: 6, marginBottom: 6 }}>
                <span className="pill pill-brand">نموذج مجلس · الخروج من التيه</span>
                <span className="pill">المحطة ١</span>
                <span className="pill pill-accent">٥ أعضاء</span>
              </div>
              <h2 className="h2" style={{ margin: 0 }}>مجلس الجمعة — بناء عادة القراءة</h2>
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => openReader('B-00', 1)}>
              <BookOpen size={16} /> افتح الكتاب
            </button>
          </div>

          <div className="card-soft row-between">
            <div>
              <div className="muted" style={{ fontSize: 12.5 }}>مؤقّت جلسة المدارسة المنهجية (جرّبه الآن)</div>
              <strong style={{ fontSize: 16, color: 'var(--brand)' }}>{STAGES[stageIdx].label}</strong>
            </div>
            <div className="row-wrap">
              <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 22, fontWeight: 700, direction: 'ltr' }}>
                {toArNum(mm)}:{toArNum(ss)}
              </span>
              <button type="button" className="btn btn-primary" onClick={() => setTimerRunning((v) => !v)}>
                {timerRunning ? <><Pause size={16} /> إيقاف</> : <><Play size={16} /> ابدأ الجلسة</>}
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="إعادة ضبط المؤقت"
                onClick={() => {
                  setTimerRunning(false);
                  setStageIdx(0);
                  setSecondsLeft(STAGES[0].minutes * 60);
                }}
              >
                <RotateCcw size={17} />
              </button>
            </div>
          </div>

          <div className="stack" style={{ gap: 10 }}>
            {sampleNotes.map((n) => (
              <article key={n.id} className="card-soft stack" style={{ gap: 6 }}>
                <div className="row-between">
                  <strong>{n.author}</strong>
                  <span className="pill pill-brand">{NOTE_KIND_LABELS[n.kind]}</span>
                </div>
                <p style={{ margin: 0, lineHeight: 1.75 }}>{n.body}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="stack">
      <header>
        <h1 className="h1" style={{ marginBottom: 4 }}>مجالس المدارسة الحية</h1>
        <p className="muted" style={{ margin: 0 }}>
          حلقات قراءة منظّمة متزامنة أونلاين — تشاركون فيها محطة الأسبوع وتوثّقون محضر المدارسة معًا.
        </p>
      </header>

      {/* Create & Join Row */}
      <div className="grid-2">
        <form className="card stack" style={{ gap: 10 }} onSubmit={handleCreateCircle}>
          <h2 className="h3" style={{ margin: 0 }}>أنشئ مجلس مدارسة جديدًا</h2>
          <input className="input" placeholder="اسم المجلس (مثل: مجلس الجمعة — الفوائد)" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="row-wrap" style={{ gap: 8 }}>
            <select className="select" style={{ flex: 1 }} value={bookId} onChange={(e) => setBookId(e.target.value)} aria-label="اختر كتاب المجلس">
              {(catalog?.books || []).map((b) => (
                <option key={b.id} value={b.id}>{b.title}</option>
              ))}
            </select>
            <input
              type="number"
              className="input"
              style={{ width: 105 }}
              min={1}
              max={100}
              value={stationNum}
              onChange={(e) => setStationNum(Number(e.target.value) || 1)}
              aria-label="رقم المحطة"
              placeholder="المحطة"
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
            <Plus size={17} /> إنشاء المجلس وتوليد رمز الدعوة
          </button>
        </form>

        <form className="card stack" style={{ gap: 10 }} onSubmit={handleJoinCircle}>
          <h2 className="h3" style={{ margin: 0 }}>انضم إلى مجلس برمز الدعوة</h2>
          <p className="muted" style={{ margin: 0 }}>أدخل رمز المجلس الذي أرسله لك زميلك (مثل JZ-A4K9P) للدخول فورًا.</p>
          <input className="input" dir="ltr" placeholder="JZ-XXXXX" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} required />
          <button type="submit" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }}>
            <Users size={17} /> انضم للمجلس
          </button>
        </form>
      </div>

      {/* User's Circles List */}
      {circles.length > 0 && (
        <div className="chip-row">
          {circles.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip${activeCircle?.id === c.id ? ' active' : ''}`}
              onClick={() => setSelectedCircleId(c.id)}
            >
              <Users size={14} /> {c.title} ({toArNum(c.memberIds.length)})
            </button>
          ))}
        </div>
      )}

      {/* Active Circle Room */}
      {activeCircle && (
        <section className="card stack">
          <div className="row-between">
            <div>
              <div className="row-wrap" style={{ gap: 6, marginBottom: 6 }}>
                <span className="pill pill-brand">{activeCircle.bookTitle}</span>
                <span className="pill">المحطة {toArNum(activeCircle.stationNum)}</span>
                <span className="pill pill-accent">{toArNum(activeCircle.memberIds.length)} أعضاء</span>
              </div>
              <h2 className="h2" style={{ margin: 0 }}>{activeCircle.title}</h2>
            </div>

            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  void navigator.clipboard?.writeText(activeCircle.inviteCode);
                  showToast(`تم نسخ رمز الدعوة: ${activeCircle.inviteCode}`);
                }}
              >
                <Copy size={16} /> رمز الدعوة: {activeCircle.inviteCode}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => openReader(activeCircle.bookId, 1)}>
                <BookOpen size={16} /> افتح الكتاب
              </button>
            </div>
          </div>

          {/* 60-Minute Structured Majlis Timer (15 / 30 / 15) */}
          <div className="card-soft row-between">
            <div>
              <div className="muted" style={{ fontSize: 12.5 }}>مؤقّت جلسة المدارسة المنهجية</div>
              <strong style={{ fontSize: 16, color: 'var(--brand)' }}>{STAGES[stageIdx].label}</strong>
            </div>
            <div className="row-wrap">
              <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 22, fontWeight: 700, direction: 'ltr' }}>
                {toArNum(mm)}:{toArNum(ss)}
              </span>
              <button type="button" className="btn btn-primary" onClick={() => setTimerRunning((v) => !v)}>
                {timerRunning ? <><Pause size={16} /> إيقاف</> : <><Play size={16} /> ابدأ الجلسة</>}
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="إعادة ضبط المؤقت"
                onClick={() => {
                  setTimerRunning(false);
                  setStageIdx(0);
                  setSecondsLeft(STAGES[0].minutes * 60);
                }}
              >
                <RotateCcw size={17} />
              </button>
            </div>
          </div>

          {/* Post Contribution to Shared Board */}
          <form className="stack" style={{ gap: 10 }} onSubmit={handlePostNote}>
            <div className="chip-row">
              {(['benefit', 'question', 'agreement'] as CircleNoteKind[]).map((k) => (
                <button key={k} type="button" className={`chip${noteKind === k ? ' active' : ''}`} style={{ minHeight: 38 }} onClick={() => setNoteKind(k)}>
                  {NOTE_KIND_LABELS[k]}
                </button>
              ))}
            </div>
            <div className="row-wrap" style={{ gap: 8 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder="شارك فائدة استوقفتك أو سؤالًا للمدارسة مع أعضاء المجلس…"
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary">
                <Send size={16} /> طرح في المجلس
              </button>
            </div>
          </form>

          {/* Shared Notes Feed */}
          <div className="stack" style={{ gap: 10 }}>
            {notes.length === 0 ? (
              <p className="muted">ابدأ أول مشاركة في هذا المجلس — ستظهر فورًا لجميع الأعضاء.</p>
            ) : (
              notes.map((n) => (
                <article key={n.id} className="card-soft stack" style={{ gap: 6 }}>
                  <div className="row-between">
                    <strong>{n.authorName}</strong>
                    <span className="pill pill-brand">{NOTE_KIND_LABELS[n.kind]}</span>
                  </div>
                  <p style={{ margin: 0, lineHeight: 1.75 }}>{n.body}</p>
                </article>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
