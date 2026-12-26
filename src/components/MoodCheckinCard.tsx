import React, { useState } from 'react';
import { BookOpen, Feather, Heart, Sparkles, Wind } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import type { MoodState } from '../types';

const MOOD_KEY = 'jidhr_mood_today_v1';

interface MoodChoice {
  id: MoodState;
  label: string;
  desc: string;
  bookId: string;
  bookLabel: string;
  guidance: string;
  dose: string;
}

const MOOD_CHOICES: MoodChoice[] = [
  {
    id: 'heavy',
    label: 'مثقَل بالهمّ أو القلق',
    desc: 'أحتاج سكينة وهدوءًا للقلب',
    bookId: 'B-30',
    bookLabel: 'مداواة النفوس لابن حزم',
    guidance: 'لا تضغط على نفسك اليوم بقراءة ثقيلة؛ افتح صفحتين هادئتين من «مداواة النفوس» مع مؤقت ١٠ دقائق سكينة لتستردّ هدوء صدرك.',
    dose: 'جرعة مقترحة: صفحتان هادئتان (٧ دقائق)',
  },
  {
    id: 'distracted',
    label: 'مشتّت الذهن',
    desc: 'ضجيج الشاشات أضعف تركيزي',
    bookId: 'B-00',
    bookLabel: 'الخروج من التيه',
    guidance: 'ابدأ بخطوة صغيرة جدًا تُعيد لذهنك التماسك: أغلق الإشعارات، واقرأ صفحة واحدة من «الخروج من التيه» أو بضعة أبيات من واحة الشعر.',
    dose: 'جرعة مقترحة: ١٠ دقائق في وضع التركيز',
  },
  {
    id: 'calm',
    label: 'هادئ ومطمئن',
    desc: 'أريد متعة أدبية وذائقة راقية',
    bookId: 'B-32',
    bookLabel: 'واحة الشعر والحكمة',
    guidance: 'ما أجمل هذا الصفاء! دلّل ذائقتك اليوم بأبيات الشافعي والمتنبي في «واحة الشعر والحكمة»، أو تقدّم في وردك اليومي بتمهّل.',
    dose: 'جرعة مقترحة: ١٥ دقيقة قراءة وتذوّق',
  },
  {
    id: 'curious',
    label: 'متشوّق للتعمّق',
    desc: 'ذهني صافٍ لبناء فكري أعمق',
    bookId: 'B-23',
    bookLabel: 'مشكلة الأفكار لمالك بن نبي',
    guidance: 'استثمر صفاء ذهنك اليوم في محطة فكرية مركّزة، وظلّل قاعدة واحدة وشارك تأمّلك في ساحة نقاش المحطة.',
    dose: 'جرعة مقترحة: محطة كاملة (٢٠–٣٠ دقيقة)',
  },
];

function readTodayMood(): MoodState | null {
  try {
    const raw = window.localStorage.getItem(MOOD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { day?: string; mood?: MoodState };
    const today = new Date().toISOString().slice(0, 10);
    if (parsed.day === today && parsed.mood) return parsed.mood;
    return null;
  } catch {
    return null;
  }
}

export function MoodCheckinCard() {
  const { openReader, booksById } = useJidhr();
  const [selected, setSelected] = useState<MoodState | null>(() => readTodayMood());

  const choose = (mood: MoodState) => {
    setSelected(mood);
    try {
      const today = new Date().toISOString().slice(0, 10);
      window.localStorage.setItem(MOOD_KEY, JSON.stringify({ day: today, mood }));
    } catch { /* ignore */ }
  };

  const active = MOOD_CHOICES.find((m) => m.id === selected) || null;
  const targetBook = active ? booksById[active.bookId] : null;

  return (
    <section className="card mood-checkin-card stack" style={{ gap: 12 }}>
      <div className="row-between">
        <div className="row-wrap" style={{ gap: 8 }}>
          <span className="pill pill-brand">
            <Heart size={13} /> استقبال السكينة (اختياري)
          </span>
          <h2 className="h3" style={{ margin: 0 }}>كيف حال نفسك اليوم قبل القراءة؟</h2>
        </div>
        {active && (
          <button type="button" className="btn btn-ghost" style={{ minHeight: 34, fontSize: 12 }} onClick={() => setSelected(null)}>
            تغيير الحالة
          </button>
        )}
      </div>

      <div className="mood-grid">
        {MOOD_CHOICES.map((m) => {
          const isSel = selected === m.id;
          return (
            <button
              key={m.id}
              type="button"
              className={`mood-choice-btn${isSel ? ' active' : ''}`}
              aria-pressed={isSel}
              onClick={() => choose(m.id)}
            >
              <strong style={{ fontSize: 14 }}>{m.label}</strong>
              <span className="muted" style={{ fontSize: 12 }}>{m.desc}</span>
            </button>
          );
        })}
      </div>

      {active && (
        <div className="card-soft stack" style={{ gap: 8, borderColor: 'var(--brand)', padding: '12px 14px' }}>
          <div className="row-wrap" style={{ gap: 6 }}>
            <Wind size={15} color="var(--brand)" />
            <strong style={{ fontSize: 13.5, color: 'var(--brand)' }}>{active.dose}</strong>
          </div>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.75, color: 'var(--ink-2)' }}>{active.guidance}</p>
          <div className="row-wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 38, fontSize: 13 }}
              onClick={() => openReader(targetBook ? targetBook.id : 'B-00', 1)}
            >
              <BookOpen size={15} /> افتح «{targetBook?.title || active.bookLabel}»
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 38, fontSize: 13 }}
              onClick={() => openReader('B-32', 1)}
            >
              <Feather size={15} /> واحة الشعر والحكمة
            </button>
          </div>
        </div>
      )}

      {!active && (
        <p className="muted" style={{ margin: 0, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Sparkles size={13} color="var(--accent)" />
          اختر حالك اليوم لنقترح عليك جرعة قراءة هادئة تريح نفسك وتناسب طاقتك.
        </p>
      )}
    </section>
  );
}
