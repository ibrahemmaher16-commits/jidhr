import React, { useEffect, useRef, useState } from 'react';
import { Award, Check, Copy, Download, X } from 'lucide-react';
import { toArNum } from '../lib/arabic';

interface CertificateModalProps {
  readerDefaultName: string;
  bookTitle: string;
  author: string;
  pathTitle?: string;
  score: number;
  total: number;
  completedAt: number;
  onClose: () => void;
}

function formatArabicDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '٢٠٢٦';
  }
}

function getGradeAr(score: number, total: number): string {
  const ratio = score / Math.max(1, total);
  if (ratio >= 0.95) return 'امتياز مع مرتبة الإتقان';
  if (ratio >= 0.8) return 'جيد جدًا';
  return 'إتمام منهجي ناجح';
}

function wrapArabicLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function CertificateModal({
  readerDefaultName,
  bookTitle,
  author,
  pathTitle,
  score,
  total,
  completedAt,
  onClose,
}: CertificateModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [readerName, setReaderName] = useState(readerDefaultName || 'قارئ جِذر');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (dlg && !dlg.open) dlg.showModal();
  }, []);

  // Fallback light-dismiss when closedby is unsupported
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1200;
    const H = 900;
    canvas.width = W;
    canvas.height = H;

    // 1. Warm Ivory Parchment Gradient Background
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#FCF9F2');
    bgGrad.addColorStop(0.5, '#F7F1E3');
    bgGrad.addColorStop(1, '#F1E7D2');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle geometric watermark pattern
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 81, 50, 0.045)';
    ctx.lineWidth = 1.5;
    for (let r = 110; r <= 310; r += 50) {
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Double Luxury Emerald & Gold Frame
    ctx.strokeStyle = '#0F5132';
    ctx.lineWidth = 8;
    ctx.strokeRect(34, 34, W - 68, H - 68);

    ctx.strokeStyle = '#B07D3B';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(50, 50, W - 100, H - 100);

    // Ornamental gold corners
    const cornerOffsets = [
      [50, 50, 1, 1],
      [W - 50, 50, -1, 1],
      [50, H - 50, 1, -1],
      [W - 50, H - 50, -1, -1],
    ];
    ctx.strokeStyle = '#0F5132';
    ctx.lineWidth = 3;
    for (const [cx, cy, dx, dy] of cornerOffsets) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * 38);
      ctx.lineTo(cx + dx * 38, cy + dy * 38);
      ctx.lineTo(cx + dx * 38, cy);
      ctx.stroke();
    }

    // 3. Top Emblem ("ج")
    ctx.fillStyle = '#0F5132';
    ctx.beginPath();
    ctx.arc(W / 2, 132, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#C9974A';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FCF9F2';
    ctx.font = '700 40px Amiri, serif';
    ctx.fillText('ج', W / 2, 134);

    // Platform subtitle
    ctx.fillStyle = '#0F5132';
    ctx.font = '700 22px Cairo, sans-serif';
    ctx.fillText('منصة جِذر للتأسيس المعرفي والقراءة المنهجية', W / 2, 198);

    // Main Certificate Heading
    ctx.fillStyle = '#18211C';
    ctx.font = '700 56px Amiri, serif';
    ctx.fillText('شهادة إتمام منهجي', W / 2, 272);

    // Decorative gold divider
    ctx.strokeStyle = '#C9974A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 170, 316);
    ctx.lineTo(W / 2 + 170, 316);
    ctx.stroke();

    // Certifies line
    ctx.fillStyle = '#536058';
    ctx.font = '500 23px Cairo, sans-serif';
    ctx.fillText('تشهد منصة «جِذر» بأن القارئ الفاضل:', W / 2, 366);

    // Reader Name
    ctx.fillStyle = '#0F5132';
    ctx.font = '700 50px Amiri, serif';
    const cleanReader = (readerName.trim() || 'قارئ جِذر').slice(0, 60);
    ctx.fillText(cleanReader, W / 2, 434);

    // Achievement statement
    ctx.fillStyle = '#334039';
    ctx.font = '500 24px Cairo, sans-serif';
    ctx.fillText('قد أتمّ قراءة وفهم واجتياز اختبار الإتقان لكتاب:', W / 2, 502);

    // Book Title (wrapped cleanly if long)
    ctx.fillStyle = '#18211C';
    ctx.font = '700 40px Amiri, serif';
    const titleLines = wrapArabicLines(ctx, `«${bookTitle}»`, 920).slice(0, 2);
    titleLines.forEach((line, i) => {
      ctx.fillText(line, W / 2, 566 + i * 50);
    });

    const afterTitleY = 566 + titleLines.length * 46;
    ctx.fillStyle = '#6B563A';
    ctx.font = '600 22px Cairo, sans-serif';
    ctx.fillText(`تأليف: ${author}${pathTitle ? `  •  ${pathTitle}` : ''}`, W / 2, afterTitleY + 14);

    // Score & Grade Ribbon
    const ribbonY = afterTitleY + 72;
    ctx.fillStyle = 'rgba(15, 81, 50, 0.09)';
    ctx.strokeStyle = 'rgba(15, 81, 50, 0.35)';
    ctx.lineWidth = 1.5;
    const rx = W / 2 - 270;
    const rw = 540;
    const rh = 54;
    ctx.beginPath();
    ctx.roundRect(rx, ribbonY - rh / 2, rw, rh, 27);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F5132';
    ctx.font = '700 22px Cairo, sans-serif';
    ctx.fillText(
      `${getGradeAr(score, total)}  ·  الدرجة: ${toArNum(score)} من ${toArNum(total)}`,
      W / 2,
      ribbonY + 1
    );

    // Footer metadata (Date & Seal)
    const footerY = H - 108;
    ctx.fillStyle = '#536058';
    ctx.font = '600 19px Cairo, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`تاريخ الإتمام: ${formatArabicDate(completedAt)}`, W - 96, footerY);

    ctx.textAlign = 'left';
    const hostLabel = typeof window !== 'undefined' && window.location.host && window.location.host.length <= 28
      ? window.location.host
      : 'منصة جِذر المعرفية';
    ctx.direction = hostLabel === 'منصة جِذر المعرفية' ? 'rtl' : 'ltr';
    ctx.fillStyle = '#0F5132';
    ctx.font = '700 19px Cairo, sans-serif';
    ctx.fillText(hostLabel, 96, footerY);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8C5A2B';
    ctx.font = '700 18px Amiri, serif';
    ctx.fillText('«اقرأ بمنهجٍ يُثمر، لا تصفّحٍ يُنسى»', W / 2, footerY);
  }, [readerName, bookTitle, author, pathTitle, score, total, completedAt]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `jidhr-certificate-${Date.now()}.png`;
    a.click();
  };

  const handleCopyText = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://jidhr-web-693542605153.europe-west2.run.app';
    const shareMsg = `أتممت بحمد الله قراءة واجتياز اختبار كتاب «${bookTitle}» (${author}) بدرجة ${toArNum(score)} من ${toArNum(total)} على منصة جِذر للتأسيس المعرفي.\n${origin}`;
    try {
      await navigator.clipboard.writeText(shareMsg);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="native-dialog cert-dialog"
      aria-labelledby="cert-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      <div className="native-dialog-body stack" style={{ gap: 14 }}>
        <div className="row-between">
          <div>
            <span className="pill pill-accent">
              <Award size={14} /> إنجاز معرفي موثّق
            </span>
            <h1 id="cert-dialog-title" className="h2" style={{ margin: '6px 0 0' }}>
              شهادة إتمام الكتاب
            </h1>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="إغلاق نافذة الشهادة"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={18} />
          </button>
        </div>

        <div className="stack" style={{ gap: 5 }}>
          <label htmlFor="cert-reader-name" className="field-label">
            الاسم الظاهر على الشهادة (يمكنك تعديله فورًا):
          </label>
          <input
            id="cert-reader-name"
            type="text"
            className="input"
            maxLength={60}
            value={readerName}
            onChange={(e) => setReaderName(e.target.value)}
            placeholder="اكتب اسمك كما تحب أن يظهر على الشهادة…"
          />
        </div>

        <div className="cert-preview-wrap">
          <canvas
            ref={canvasRef}
            className="cert-canvas"
            aria-label={`شهادة إتمام كتاب ${bookTitle}`}
          />
        </div>

        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div className="row-wrap">
            <button type="button" className="btn btn-primary" onClick={handleDownload}>
              <Download size={17} /> تحميل الشهادة (PNG)
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void handleCopyText()}>
              {copied ? <><Check size={16} /> تم نسخ نص الإنجاز</> : <><Copy size={16} /> نسخ نص المشاركة</>}
            </button>
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => dialogRef.current?.close()}>
            إغلاق
          </button>
        </div>
      </div>
    </dialog>
  );
}
