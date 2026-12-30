import React, { useEffect, useRef, useState } from 'react';
import { Download, Sparkles, X } from 'lucide-react';
import { toArNum } from '../lib/arabic';
import { NativeModal } from './NativeModal';

type PosterTemplate = 'andalus' | 'modern' | 'emerald';

interface QuotePosterModalProps {
  quote: string;
  bookTitle: string;
  author?: string;
  printedPage?: string;
  kicker?: string;
  onClose: () => void;
}

const TEMPLATES: {
  id: PosterTemplate;
  name: string;
  bg: string;
  bg2: string;
  ink: string;
  muted: string;
  accent: string;
  frame: string;
}[] = [
  {
    id: 'andalus',
    name: 'مخطوطة أندلسية',
    bg: '#F7EFE0',
    bg2: '#ECE0C9',
    ink: '#221B14',
    muted: '#6E5E4D',
    accent: '#8E5722',
    frame: '#C9B48E',
  },
  {
    id: 'modern',
    name: 'رقّ عصري',
    bg: '#FFFFFF',
    bg2: '#F6F4EE',
    ink: '#181816',
    muted: '#6C6961',
    accent: '#0E4D3B',
    frame: '#DCD6C6',
  },
  {
    id: 'emerald',
    name: 'زمرد ليلي',
    bg: '#0E1F1B',
    bg2: '#07120F',
    ink: '#F3F1EA',
    muted: '#9AB0A6',
    accent: '#DFAA5D',
    frame: '#26443B',
  },
];

function wrapArabicText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 12);
}

export function QuotePosterModal({ quote, bookTitle, author, printedPage, kicker, onClose }: QuotePosterModalProps) {
  const [tpl, setTpl] = useState<PosterTemplate>('andalus');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = TEMPLATES.find((t) => t.id === tpl) || TEMPLATES[0];
    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, theme.bg);
    grad.addColorStop(1, theme.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle double editorial frame
    ctx.strokeStyle = theme.frame;
    ctx.lineWidth = 3;
    ctx.strokeRect(56, 56, W - 112, H - 112);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(72, 72, W - 144, H - 144);

    // Top emblem & Arabic kicker
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accent;
    ctx.font = '700 32px Cairo, sans-serif';
    ctx.fillText(kicker || 'فائدة من خزانة جِذر', W / 2, 168);

    // Decorative divider
    ctx.fillRect(W / 2 - 64, 196, 128, 3);

    // Opening quotation ornament
    ctx.font = '700 84px Amiri, serif';
    ctx.globalAlpha = 0.28;
    ctx.fillText('«', W - 135, 315);
    ctx.globalAlpha = 1;

    // Main Arabic quote text (auto-scaled by length)
    const cleanQuote = quote.trim().slice(0, 460);
    const fontSize = cleanQuote.length > 260 ? 44 : cleanQuote.length > 140 ? 52 : 60;
    ctx.fillStyle = theme.ink;
    ctx.font = `400 ${fontSize}px Amiri, serif`;
    const lines = wrapArabicText(ctx, `«${cleanQuote}»`, W - 220);
    const lineH = Math.round(fontSize * 1.72);
    const totalH = lines.length * lineH;
    let y = Math.max(330, Math.round((H - 280 - totalH) / 2) + 120);

    for (const line of lines) {
      ctx.fillText(line, W / 2, y);
      y += lineH;
    }

    // Bottom divider
    ctx.fillStyle = theme.frame;
    ctx.fillRect(140, H - 285, W - 280, 2);

    // Source book attribution
    ctx.fillStyle = theme.ink;
    ctx.font = '700 36px Cairo, sans-serif';
    ctx.fillText(bookTitle, W / 2, H - 220);

    ctx.fillStyle = theme.muted;
    ctx.font = '400 28px Cairo, sans-serif';
    const pagePart = printedPage
      ? (/^\d+$/.test(printedPage.trim()) || /^[٠-٩]+$/.test(printedPage.trim())
        ? `صفحة ${toArNum(printedPage)}`
        : printedPage)
      : '';
    const sub = [author, pagePart].filter(Boolean).join(' · ');
    if (sub) ctx.fillText(sub, W / 2, H - 170);

    // Jidhr brand signature
    const hostLabel = typeof window !== 'undefined' && window.location.host && window.location.host.length <= 28
      ? ` · ${window.location.host}`
      : '';
    ctx.fillStyle = theme.accent;
    ctx.font = '700 26px Cairo, sans-serif';
    ctx.fillText(`جِذر — منصة التأسيس المعرفي والقراءة المنهجية${hostLabel}`, W / 2, H - 102);
  }, [tpl, quote, bookTitle, author, printedPage, kicker]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `jidhr-quote-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <NativeModal titleId="quote-poster-dialog-title" maxWidth={500} onClose={onClose}>
      <div className="native-dialog-body stack">
        <div className="row-between">
          <div className="row-wrap" style={{ gap: 6 }}>
            <Sparkles size={18} color="var(--accent)" />
            <h2 id="quote-poster-dialog-title" className="h2" style={{ margin: 0 }}>بطاقة اقتباس عربية فاخرة</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="إغلاق" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="chip-row">
          {TEMPLATES.map((t) => (
            <button key={t.id} type="button" className={`chip${tpl === t.id ? ' active' : ''}`} onClick={() => setTpl(t.id)}>
              {t.name}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', background: 'var(--surface-2)', borderRadius: 14, padding: 10 }}>
          <canvas
            ref={canvasRef}
            style={{ width: '100%', maxWidth: 340, height: 'auto', borderRadius: 10, boxShadow: 'var(--shadow-md)' }}
          />
        </div>

        <button type="button" className="btn btn-primary" onClick={handleDownload}>
          <Download size={18} />
          تحميل البطاقة بدقة عالية (PNG)
        </button>
      </div>
    </NativeModal>
  );
}
