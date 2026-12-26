import React, { useEffect, useState } from 'react';
import { BookMarked, CheckCircle2, Clock, Compass, HelpCircle, NotebookPen, Sparkles } from 'lucide-react';
import { CONTEMPORARY_STATIONS, type ContemporaryBookStation } from '../data/contemporaryBooks';
import { useJidhr } from '../context/JidhrContext';
import { toArNum } from '../lib/arabic';

type StationStatus = 'planned' | 'reading' | 'done';

interface SavedStationState {
  status: StationStatus;
  note: string;
}

const LEGACY_STORAGE_KEY = 'jidhr_contemporary_stations_v1';
const getStorageKey = (uid?: string | null) => `jidhr_contemporary_stations_${uid || 'guest'}_v1`;

const FIELDS: ('الكل' | ContemporaryBookStation['field'])[] = [
  'الكل',
  'فقه النفس',
  'الاقتصاد والوعي',
  'علم النفس',
  'التاريخ والفكر',
  'الأدب والرواية',
];

function loadSaved(uid?: string | null): Record<string, SavedStationState> {
  try {
    const key = getStorageKey(uid);
    const raw = window.localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as Record<string, SavedStationState>;
    if (!uid) {
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) return JSON.parse(legacy) as Record<string, SavedStationState>;
    }
    return {};
  } catch {
    return {};
  }
}

export function ContemporaryStationsSection() {
  const { user, showToast } = useJidhr();
  const uid = user?.uid || null;
  const [selectedField, setSelectedField] = useState<'الكل' | ContemporaryBookStation['field']>('الكل');
  const [saved, setSaved] = useState<Record<string, SavedStationState>>(() => loadSaved(uid));
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  useEffect(() => {
    setSaved(loadSaved(uid));
    setExpandedId(null);
    setDraftNote('');
  }, [uid]);

  const persist = (next: Record<string, SavedStationState>) => {
    setSaved(next);
    try {
      window.localStorage.setItem(getStorageKey(uid), JSON.stringify(next));
    } catch { /* ignore */ }
  };

  const setStatus = (id: string, status: StationStatus) => {
    const prev = saved[id] || { status: 'planned', note: '' };
    const next = { ...saved, [id]: { ...prev, status } };
    persist(next);
    const label = status === 'done' ? 'مكتمل ✓' : status === 'reading' ? 'قيد القراءة الآن' : 'في قائمتي';
    showToast(`تم تحديث حالة المحطة إلى: ${label}`);
  };

  const openNote = (book: ContemporaryBookStation) => {
    if (expandedId === book.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(book.id);
    setDraftNote(saved[book.id]?.note || '');
  };

  const saveNote = (id: string) => {
    const prev = saved[id] || { status: 'reading', note: '' };
    const next = { ...saved, [id]: { ...prev, note: draftNote.trim() } };
    persist(next);
    showToast('حُفظت فائدتك على هذه المحطة المعاصرة');
  };

  const visible = selectedField === 'الكل'
    ? CONTEMPORARY_STATIONS
    : CONTEMPORARY_STATIONS.filter((b) => b.field === selectedField);

  const doneCount = Object.values(saved).filter((s) => s.status === 'done').length;

  return (
    <section className="card stack scroll-reveal" style={{ gap: 16 }} aria-label="محطات الكتب المعاصرة الموصى بها">
      <div className="row-between" style={{ gap: 10 }}>
        <div className="stack" style={{ gap: 4 }}>
          <div className="row-wrap" style={{ gap: 8 }}>
            <span className="pill pill-accent">
              <Sparkles size={13} /> محطات الكتب المعاصرة الموصى بها
            </span>
            <span className="pill">
              {toArNum(CONTEMPORARY_STATIONS.length)} محطات · أتممت {toArNum(doneCount)}
            </span>
          </div>
          <h2 className="h2" style={{ margin: '2px 0 0' }}>الثقافة العامة والاطلاع الأفقي (باحترام حقوق النشر)</h2>
          <p className="muted" style={{ margin: 0, fontSize: 13.5, maxWidth: 740 }}>
            كتب معاصرة مهمّة في الاقتصاد وعلم النفس والتاريخ والأدب وفقه النفس: تقرؤها ورقيًا أو من ناشرها الرسمي، وتستخدم «جِذر» هنا لبطاقة التمهيد، جدول الوتيرة، أسئلة الاستيعاب، وتدوين فوائدك.
          </p>
        </div>
      </div>

      {/* Field Filter Chips */}
      <div className="chip-row" role="tablist" aria-label="تصفية الكتب المعاصرة حسب المجال">
        {FIELDS.map((field) => (
          <button
            key={field}
            type="button"
            role="tab"
            aria-selected={selectedField === field}
            className={`chip${selectedField === field ? ' active' : ''}`}
            onClick={() => setSelectedField(field)}
          >
            <Compass size={14} />
            {field}
          </button>
        ))}
      </div>

      {/* Contemporary Station Cards */}
      <div className="grid-2">
        {visible.map((book) => {
          const st = saved[book.id] || { status: 'planned' as StationStatus, note: '' };
          const isOpen = expandedId === book.id;
          return (
            <article key={book.id} className="card-soft stack" style={{ gap: 10, padding: 16, borderColor: st.status === 'done' ? 'var(--brand)' : undefined }}>
              <div className="row-between" style={{ gap: 8 }}>
                <div className="row-wrap" style={{ gap: 6 }}>
                  <span className="pill pill-brand">{book.field}</span>
                  <span className="pill">{book.level}</span>
                </div>
                <span className="muted" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={13} /> نحو {toArNum(book.estDays)} أيام
                </span>
              </div>

              <div>
                <h3 className="h3" style={{ margin: '0 0 2px' }}>{book.title}</h3>
                <span className="muted" style={{ fontSize: 13 }}>{book.author}</span>
              </div>

              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.7, color: 'var(--ink-2)' }}>
                <strong style={{ color: 'var(--brand)' }}>لماذا تقرؤه؟ </strong>
                {book.whyRead}
              </p>

              <div className="card" style={{ padding: '10px 12px', fontSize: 12.5, background: 'var(--surface)' }}>
                <div style={{ marginBottom: 4 }}>
                  <strong style={{ color: 'var(--ink)' }}>كيف تقرؤه: </strong>
                  <span className="muted">{book.howToRead}</span>
                </div>
                <div>
                  <strong style={{ color: 'var(--accent)' }}>الوتيرة المقترحة: </strong>
                  <span className="muted">{book.recommendedPace}</span>
                </div>
              </div>

              {/* Status Controls + Reflection Toggle */}
              <div className="row-wrap" style={{ gap: 6, marginTop: 'auto', paddingTop: 4 }}>
                <button
                  type="button"
                  className={st.status === 'reading' ? 'btn btn-primary' : 'btn btn-secondary'}
                  style={{ minHeight: 36, fontSize: 12.5, paddingInline: 10 }}
                  onClick={() => setStatus(book.id, st.status === 'reading' ? 'planned' : 'reading')}
                >
                  <BookMarked size={14} />
                  {st.status === 'reading' ? 'أقرؤه الآن' : 'سأبدأ قراءته'}
                </button>
                <button
                  type="button"
                  className={st.status === 'done' ? 'btn btn-primary' : 'btn btn-secondary'}
                  style={{ minHeight: 36, fontSize: 12.5, paddingInline: 10 }}
                  onClick={() => setStatus(book.id, st.status === 'done' ? 'planned' : 'done')}
                >
                  <CheckCircle2 size={14} />
                  {st.status === 'done' ? 'أتممته ✓' : 'تمّت القراءة'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ minHeight: 36, fontSize: 12.5, paddingInline: 10 }}
                  onClick={() => openNote(book)}
                >
                  <NotebookPen size={14} />
                  {st.note ? 'فائدتي المحفوظة' : 'أسئلة وتدوين'}
                </button>
              </div>

              {isOpen && (
                <div className="card stack" style={{ gap: 10, padding: 12, background: 'var(--surface)' }}>
                  <div className="stack" style={{ gap: 4 }}>
                    <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--brand)' }}>
                      <HelpCircle size={14} /> أسئلة الاستيعاب بعد القراءة:
                    </strong>
                    <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.7 }}>
                      {book.keyQuestions.map((q, idx) => (
                        <li key={idx}>{q}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="stack" style={{ gap: 6 }}>
                    <label htmlFor={`cnote-${book.id}`} style={{ fontSize: 12.5, fontWeight: 700 }}>
                      خلاصتك وفائدتك من الكتاب:
                    </label>
                    <textarea
                      id={`cnote-${book.id}`}
                      className="input"
                      rows={3}
                      placeholder="دوّن أهم فكرة غيّرت نظرتك أو قاعدة تريد تطبيقها…"
                      value={draftNote}
                      onChange={(e) => setDraftNote(e.target.value)}
                    />
                    <div className="row-wrap" style={{ gap: 8 }}>
                      <button type="button" className="btn btn-primary" style={{ minHeight: 36, fontSize: 12.5 }} onClick={() => saveNote(book.id)}>
                        حفظ الفائدة
                      </button>
                      <button type="button" className="btn btn-ghost" style={{ minHeight: 36, fontSize: 12.5 }} onClick={() => setExpandedId(null)}>
                        إغلاق
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
