import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, CheckCircle2, HelpCircle, RotateCcw, Sparkles, X, XCircle } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { getBookQuizQuestions, type QuizQuestion } from '../data/quizzes';
import { fetchStationQuiz } from '../lib/api';
import { toArNum } from '../lib/arabic';
import type { QuizResult, QuizScope } from '../types';
import { CertificateModal } from './CertificateModal';

interface QuizModalProps {
  bookId: string;
  bookTitle: string;
  author: string;
  pathTitle?: string;
  scope: QuizScope;
  stationNum?: number;
  onClose: () => void;
}

function shuffleQuestionOptions(list: QuizQuestion[], seed: number): QuizQuestion[] {
  return list.map((q, qIdx) => {
    if (!Array.isArray(q.options) || q.options.length !== 4) return q;
    const indices = [0, 1, 2, 3];
    // Deterministic seeded LCG Fisher-Yates shuffle per question + attempt
    let state = (seed * 2654435761 + (qIdx + 1) * 1597334677) >>> 0;
    for (let i = indices.length - 1; i > 0; i -= 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = state % (i + 1);
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const newOptions: [string, string, string, string] = [
      q.options[indices[0]],
      q.options[indices[1]],
      q.options[indices[2]],
      q.options[indices[3]],
    ];
    const newCorrectIndex = indices.indexOf(q.correctIndex);
    const safeCorrectIndex = (newCorrectIndex >= 0 && newCorrectIndex <= 3 ? newCorrectIndex : 0) as 0 | 1 | 2 | 3;
    return {
      ...q,
      options: newOptions,
      correctIndex: safeCorrectIndex,
    };
  });
}

export function QuizModal({
  bookId,
  bookTitle,
  author,
  pathTitle,
  scope,
  stationNum = 1,
  onClose,
}: QuizModalProps) {
  const { user, saveQuizResult, openAuthModal, showToast } = useJidhr();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [attemptSeed, setAttemptSeed] = useState<number>(() => Math.floor(Date.now() % 1_000_000) + 17);

  const fallbackQuestions = useMemo(
    () => getBookQuizQuestions(bookId, bookTitle, scope),
    [bookId, bookTitle, scope]
  );
  const [stationQuestions, setStationQuestions] = useState<QuizQuestion[] | null>(null);
  const [stationRangeLabel, setStationRangeLabel] = useState<string>('');
  const [loadingStation, setLoadingStation] = useState<boolean>(scope === 'station');

  useEffect(() => {
    if (scope !== 'station') {
      setStationQuestions(null);
      setStationRangeLabel('');
      setLoadingStation(false);
      return;
    }
    let alive = true;
    setLoadingStation(true);
    fetchStationQuiz(bookId, stationNum)
      .then((payload) => {
        if (!alive) return;
        if (payload && payload.questions.length > 0) {
          setStationQuestions(payload.questions);
          setStationRangeLabel(`ص ${toArNum(payload.printedFrom)}–${toArNum(payload.printedTo)}`);
        } else {
          setStationQuestions(null);
        }
      })
      .finally(() => {
        if (alive) setLoadingStation(false);
      });
    return () => { alive = false; };
  }, [bookId, scope, stationNum]);

  const rawQuestions = scope === 'station' && stationQuestions && stationQuestions.length > 0
    ? stationQuestions
    : fallbackQuestions;

  const questions = useMemo(
    () => shuffleQuestionOptions(rawQuestions, attemptSeed),
    [rawQuestions, attemptSeed]
  );

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [savedResult, setSavedResult] = useState<QuizResult | null>(null);
  const [showCertificate, setShowCertificate] = useState(false);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (dlg && !dlg.open) dlg.showModal();
  }, []);

  // Progressive-enhancement light-dismiss fallback when closedby is unsupported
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
  }, []);

  const currentQ = questions[idx] || questions[0];
  const answered = selected !== null;
  const isRight = answered && selected === currentQ.correctIndex;
  const passedNow = correctCount * 5 >= questions.length * 3;

  const handleChoose = (optIdx: number) => {
    if (answered) return;
    setSelected(optIdx);
    if (optIdx === currentQ.correctIndex) {
      setCorrectCount((c) => c + 1);
    }
  };

  const handleNext = async () => {
    if (idx < questions.length - 1) {
      setIdx((i) => i + 1);
      setSelected(null);
      return;
    }
    setFinished(true);
    try {
      const res = await saveQuizResult({
        bookId,
        bookTitle,
        scope,
        stationNum: scope === 'book' ? 0 : stationNum,
        score: correctCount,
        total: questions.length,
      });
      setSavedResult(res);
      if (correctCount * 5 >= questions.length * 3) {
        showToast(
          scope === 'book'
            ? 'مبارك! اجتزت اختبار إتقان الكتاب ويمكنك استخراج شهادتك الآن.'
            : 'أحسنت! اجتزت اختبار فهم المحطة بنجاح.'
        );
      }
    } catch {
      /* non-fatal save warning */
    }
  };

  const handleRetry = () => {
    setAttemptSeed((s) => s + 131);
    setIdx(0);
    setSelected(null);
    setCorrectCount(0);
    setFinished(false);
  };

  if (showCertificate) {
    return (
      <CertificateModal
        readerDefaultName={user?.displayName || 'قارئ جِذر'}
        bookTitle={bookTitle}
        author={author}
        pathTitle={pathTitle}
        score={savedResult?.score ?? correctCount}
        total={savedResult?.total ?? questions.length}
        completedAt={savedResult?.updatedAt ?? Date.now()}
        onClose={() => {
          setShowCertificate(false);
          onClose();
        }}
      />
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className="native-dialog quiz-dialog"
      aria-labelledby="quiz-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      <div className="native-dialog-body stack" style={{ gap: 14 }}>
        <div className="row-between">
          <div>
            <span className="pill pill-brand">
              <HelpCircle size={13} />
              {scope === 'book'
                ? 'اختبار إتقان الكتاب'
                : `اختبار فهم المحطة ${toArNum(stationNum)}${stationRangeLabel ? ` (${stationRangeLabel})` : ''}`}
            </span>
            <h1 id="quiz-dialog-title" className="h2" style={{ margin: '6px 0 0' }}>
              {bookTitle}
            </h1>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="إغلاق الاختبار"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={18} />
          </button>
        </div>

        {loadingStation ? (
          <div className="card-soft" style={{ padding: '20px 16px', textAlign: 'center' }}>
            <p className="muted" style={{ margin: 0 }}>جارٍ إعداد أسئلة خاصة بمضمون المحطة {toArNum(stationNum)}…</p>
          </div>
        ) : !finished ? (
          <>
            {/* Progress Step Bar */}
            <div className="stack" style={{ gap: 6 }}>
              <div className="row-between" style={{ fontSize: 13 }}>
                <span className="muted">
                  السؤال {toArNum(idx + 1)} من {toArNum(questions.length)}
                </span>
                <strong style={{ color: 'var(--brand)' }}>
                  النتيجة حتى الآن: {toArNum(correctCount)}
                </strong>
              </div>
              <div className="prog-track">
                <div
                  className="prog-fill"
                  style={{ width: `${Math.round(((idx + (answered ? 1 : 0)) / questions.length) * 100)}%` }}
                />
              </div>
            </div>

            {/* Question Prompt */}
            <div className="card-soft" style={{ padding: '14px 16px' }}>
              <p style={{ margin: 0, fontSize: 16.5, fontWeight: 700, lineHeight: 1.75, color: 'var(--ink)' }}>
                {currentQ.prompt}
              </p>
            </div>

            {/* Answer Choices */}
            <div className="stack" style={{ gap: 8 }}>
              {currentQ.options.map((opt, optIdx) => {
                const isThisSelected = selected === optIdx;
                const isCorrectOpt = optIdx === currentQ.correctIndex;
                let cls = 'quiz-option';
                if (answered) {
                  if (isCorrectOpt) cls += ' correct';
                  else if (isThisSelected) cls += ' wrong';
                }
                return (
                  <button
                    key={optIdx}
                    type="button"
                    className={cls}
                    disabled={answered}
                    onClick={() => handleChoose(optIdx)}
                  >
                    <span className="quiz-opt-index">{toArNum(optIdx + 1)}</span>
                    <span style={{ flex: 1, textAlign: 'start' }}>{opt}</span>
                    {answered && isCorrectOpt && <CheckCircle2 size={18} color="var(--brand)" />}
                    {answered && isThisSelected && !isCorrectOpt && <XCircle size={18} color="var(--danger)" />}
                  </button>
                );
              })}
            </div>

            {/* Instant Educational Feedback */}
            {answered && (
              <div
                className={`quiz-feedback ${isRight ? 'ok' : 'review'}`}
                role="status"
                aria-live="polite"
              >
                <strong>
                  {isRight ? 'إجابة موفّقة!' : 'ملاحظة للتثبيت:'}
                </strong>
                <p style={{ margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.75 }}>
                  {currentQ.explanation}
                </p>
              </div>
            )}

            {answered && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => void handleNext()}
              >
                {idx < questions.length - 1 ? 'السؤال التالي' : 'عرض النتيجة النهائية'}
              </button>
            )}
          </>
        ) : (
          <div className="stack" style={{ gap: 14, textAlign: 'center', padding: '8px 0' }}>
            <div className="quiz-result-badge">
              {passedNow ? <Award size={36} color="var(--brand)" /> : <Sparkles size={34} color="var(--accent)" />}
            </div>
            <div>
              <h2 className="h2" style={{ margin: '0 0 6px' }}>
                {passedNow
                  ? scope === 'book'
                    ? 'مبارك! أتقنت الكتاب واستحققت الشهادة'
                    : 'أحسنت! فهمك للمحطة راسخ'
                  : 'محاولة طيّبة — راجع الملاحظات وجرّب مجددًا'}
              </h2>
              <p className="muted" style={{ margin: 0, fontSize: 15 }}>
                نتيجتك: <strong style={{ color: 'var(--ink)' }}>{toArNum(correctCount)} من {toArNum(questions.length)}</strong>
                {' '}({toArNum(Math.round((correctCount / questions.length) * 100))}٪)
              </p>
            </div>

            {!user && (
              <div className="card-soft row-between" style={{ textAlign: 'start', gap: 10 }}>
                <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                  حُفظت نتيجتك على هذا الجهاز. سجّل دخولك لمزامنتها مع رصيدك وشهاداتك سحابيًا.
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 36, fontSize: 12.5 }}
                  onClick={() => {
                    dialogRef.current?.close();
                    openAuthModal('signup');
                  }}
                >
                  حفظ سحابي
                </button>
              </div>
            )}

            <div className="row-wrap" style={{ justifyContent: 'center', gap: 10 }}>
              {scope === 'book' && passedNow && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowCertificate(true)}
                >
                  <Award size={17} /> استخرج شهادة إتمام الكتاب
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={handleRetry}>
                <RotateCcw size={16} /> إعادة الاختبار
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => dialogRef.current?.close()}>
                إغلاق
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
