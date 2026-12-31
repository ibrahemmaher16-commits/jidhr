import React, { useState } from 'react';
import { BookOpen, Compass, Sparkles, X } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { toArNum } from '../lib/arabic';
import { NativeModal } from './NativeModal';

interface PathQuizModalProps {
  onClose: () => void;
}

export function PathQuizModal({ onClose }: PathQuizModalProps) {
  const { pathsById, booksById, updatePreferences, openReader, showToast } = useJidhr();
  const [level, setLevel] = useState<'zero' | 'new' | 'mid' | 'adv' | null>(null);
  const [goal, setGoal] = useState<'focus' | 'method' | 'lang' | 'thought' | 'history' | 'usul' | 'calm' | 'adab' | null>(null);
  const [dailyMin, setDailyMin] = useState<10 | 15 | 30 | 60 | null>(null);

  const ready = Boolean(level && goal && dailyMin);

  const recommendedPathId = (() => {
    if (level === 'zero' || goal === 'focus') return 'P0';
    if (goal === 'calm') return 'P5';
    if (goal === 'adab') return 'P6';
    if (goal === 'history') return 'P7';
    if (goal === 'lang') return 'P2';
    if (goal === 'thought') return level === 'new' ? 'P1' : 'P3';
    if (goal === 'usul') return level === 'adv' ? 'P4' : 'P1';
    return 'P1';
  })();

  const recPath = pathsById[recommendedPathId];
  const recBook = recPath ? booksById[recPath.bookIds[0]] : null;
  const recPages = dailyMin === 10 ? 4 : dailyMin === 15 ? 6 : dailyMin === 60 ? 25 : 12;

  const handleApply = async () => {
    if (!recPath || !recBook || !dailyMin) return;
    await updatePreferences({
      activePathId: recPath.id,
      dailyMinutes: dailyMin,
      dailyPages: recPages,
    });
    showToast(`تم اعتماد «${recPath.title}» وخطة ${toArNum(dailyMin)} دقيقة يوميًا`);
    onClose();
    openReader(recBook.id, 1);
  };

  return (
    <NativeModal titleId="path-quiz-dialog-title" maxWidth={580} onClose={onClose}>
      <div className="native-dialog-body stack">
        <div className="row-between">
          <div className="row-wrap" style={{ gap: 8 }}>
            <Compass size={20} color="var(--brand)" />
            <h2 id="path-quiz-dialog-title" className="h2" style={{ margin: 0 }}>حدّد مسارك التأسيسي في ٦٠ ثانية</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="إغلاق" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="stack" style={{ gap: 14 }}>
          <div>
            <strong style={{ display: 'block', marginBottom: 8, fontSize: 14.5 }}>١. أين تقف الآن مع القراءة؟</strong>
            <div className="chip-row">
              <button type="button" className={`chip${level === 'zero' ? ' active' : ''}`} onClick={() => setLevel('zero')}>مشتّت بالسوشيال ميديا / لا أقرأ بعد</button>
              <button type="button" className={`chip${level === 'new' ? ' active' : ''}`} onClick={() => setLevel('new')}>أبدأ التأسيس المنهجي</button>
              <button type="button" className={`chip${level === 'mid' ? ' active' : ''}`} onClick={() => setLevel('mid')}>أقرأ بانتظام وأريد تعميقًا</button>
              <button type="button" className={`chip${level === 'adv' ? ' active' : ''}`} onClick={() => setLevel('adv')}>متمرّس في المتون المطوّلة</button>
            </div>
          </div>

          <div>
            <strong style={{ display: 'block', marginBottom: 8, fontSize: 14.5 }}>٢. ما الأولوية التي تريدها الآن؟</strong>
            <div className="chip-row">
              <button type="button" className={`chip${goal === 'focus' ? ' active' : ''}`} onClick={() => setGoal('focus')}>كسر التشتّت وبناء عادة القراءة</button>
              <button type="button" className={`chip${goal === 'method' ? ' active' : ''}`} onClick={() => setGoal('method')}>ضبط البوصلة والمنهج وطلب العلم</button>
              <button type="button" className={`chip${goal === 'calm' ? ' active' : ''}`} onClick={() => setGoal('calm')}>فقه النفس والسكينة والطمأنينة</button>
              <button type="button" className={`chip${goal === 'history' ? ' active' : ''}`} onClick={() => setGoal('history')}>التاريخ والسيرة والوعي الحضاري</button>
              <button type="button" className={`chip${goal === 'thought' ? ' active' : ''}`} onClick={() => setGoal('thought')}>الوعي الفكري والنقدي والاقتصاد</button>
              <button type="button" className={`chip${goal === 'lang' ? ' active' : ''}`} onClick={() => setGoal('lang')}>الذوق العربي وفقه اللغة</button>
              <button type="button" className={`chip${goal === 'adab' ? ' active' : ''}`} onClick={() => setGoal('adab')}>الشعر والأدب وفصاحة اللسان</button>
              <button type="button" className={`chip${goal === 'usul' ? ' active' : ''}`} onClick={() => setGoal('usul')}>الأصول والتزكية والتمحيص</button>
            </div>
          </div>

          <div>
            <strong style={{ display: 'block', marginBottom: 8, fontSize: 14.5 }}>٣. كم دقيقة تستطيع الالتزام بها يوميًا؟</strong>
            <div className="chip-row">
              <button type="button" className={`chip${dailyMin === 10 ? ' active' : ''}`} onClick={() => setDailyMin(10)}>١٠ دقائق (كسر التشتّت)</button>
              <button type="button" className={`chip${dailyMin === 15 ? ' active' : ''}`} onClick={() => setDailyMin(15)}>١٥ دقيقة (هادئة)</button>
              <button type="button" className={`chip${dailyMin === 30 ? ' active' : ''}`} onClick={() => setDailyMin(30)}>٣٠ دقيقة (متوازنة)</button>
              <button type="button" className={`chip${dailyMin === 60 ? ' active' : ''}`} onClick={() => setDailyMin(60)}>٦٠ دقيقة (مكثّفة)</button>
            </div>
          </div>
        </div>

        {ready && recPath && recBook && (
          <div className="card-soft stack" style={{ borderColor: 'var(--brand)', gap: 10 }}>
            <div className="row-wrap" style={{ gap: 6 }}>
              <Sparkles size={16} color="var(--brand)" />
              <strong style={{ color: 'var(--brand)' }}>توصية جِذر المنهجية لك:</strong>
            </div>
            <h3 className="h3" style={{ margin: 0 }}>{recPath.title}</h3>
            <p className="muted" style={{ margin: 0 }}>{recPath.sequenceRationale}</p>
            <div className="meta-row">
              <span>كتاب البداية: <strong style={{ color: 'var(--ink)' }}>{recBook.title}</strong></span>
              <span>•</span>
              <span>وِردك اليومي: {toArNum(dailyMin!)} دقيقة ({toArNum(recPages)} صفحة)</span>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => void handleApply()}>
              <BookOpen size={17} />
              اعتمد التوصية وابدأ القراءة الآن
            </button>
          </div>
        )}
      </div>
    </NativeModal>
  );
}
