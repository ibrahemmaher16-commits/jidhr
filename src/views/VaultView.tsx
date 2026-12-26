import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Download, Hash, Image as ImageIcon, Trash2 } from 'lucide-react';
import { QuotePosterModal } from '../components/QuotePosterModal';
import { useJidhr } from '../context/JidhrContext';
import { buildVaultMarkdown, toArNum } from '../lib/arabic';
import type { HighlightItem } from '../types';

const KIND_LABELS: Record<string, string> = {
  benefit: 'فائدة',
  principle: 'قاعدة',
  question: 'سؤال',
  quote: 'اقتباس',
};

const REFLECTION_LABELS: Record<string, string> = {
  core_idea: 'فكرة محورية',
  question: 'سؤال إشكالي',
  connection: 'ربط معرفي',
  application: 'تطبيق عملي',
};

export function VaultView() {
  const {
    user,
    openAuthModal,
    booksById,
    highlights,
    terms,
    stations,
    removeHighlight,
    removeTermCard,
    openReader,
    showToast,
  } = useJidhr();

  const [tab, setTab] = useState<'highlights' | 'stations' | 'terms' | 'links'>('highlights');
  const [filterBook, setFilterBook] = useState<string>('all');
  const [selectedConcept, setSelectedConcept] = useState<string>('');
  const [posterTarget, setPosterTarget] = useState<HighlightItem | null>(null);

  const allBooksInVault = useMemo(() => {
    const map = new Map<string, string>();
    highlights.forEach((h) => map.set(h.bookId, h.bookTitle));
    stations.forEach((s) => map.set(s.bookId, s.bookTitle));
    terms.forEach((t) => map.set(t.bookId, t.bookTitle));
    return Array.from(map.entries());
  }, [highlights, stations, terms]);

  // Concept & Root Knowledge Graph index
  const conceptIndex = useMemo(() => {
    const m = new Map<string, { tag: string; highlights: typeof highlights; terms: typeof terms }>();
    const add = (rawTag: string) => {
      const tag = rawTag.trim();
      if (!tag) return null;
      if (!m.has(tag)) m.set(tag, { tag, highlights: [], terms: [] });
      return m.get(tag)!;
    };
    highlights.forEach((h) => {
      if (h.conceptTag) add(h.conceptTag)?.highlights.push(h);
    });
    terms.forEach((t) => {
      if (t.root) add(t.root)?.terms.push(t);
      add(t.term)?.terms.push(t);
    });
    return Array.from(m.values()).sort((a, b) => (b.highlights.length + b.terms.length) - (a.highlights.length + a.terms.length));
  }, [highlights, terms]);

  const filteredHighlights = filterBook === 'all' ? highlights : highlights.filter((h) => h.bookId === filterBook);
  const filteredStations = filterBook === 'all' ? stations : stations.filter((s) => s.bookId === filterBook);
  const filteredTerms = filterBook === 'all' ? terms : terms.filter((t) => t.bookId === filterBook);

  const handleExportMd = () => {
    const md = buildVaultMarkdown(filteredHighlights, filteredTerms, filteredStations);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jidhr-vault-${filterBook}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير خزانتك المعرفية بصيغة Markdown الجاهزة لـ Obsidian');
  };

  if (!user) {
    const sampleHighlights: HighlightItem[] = [
      {
        id: 'demo-1',
        ownerId: 'demo',
        bookId: 'B-00',
        bookTitle: 'الخروج من التيه: كيف تقرأ وتبني وعيك من الصفر؟',
        page: 1,
        printedPage: '١',
        quote: 'الانتباه عضلة تُدرَّب وتُستعاد! لا تحتاج إلى أن تقرأ مئة صفحة في اليوم الأول، بل تحتاج فقط إلى أن تُزيل المزاج من المعادلة وتبدأ بعشر دقائق ثابتة.',
        note: 'قاعدة عملية لكسر تشتّت السوشيال ميديا.',
        kind: 'principle',
        color: 'emerald',
        conceptTag: 'الانتباه',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      {
        id: 'demo-2',
        ownerId: 'demo',
        bookId: 'B-23',
        bookTitle: 'مشكلة الأفكار في العالم الإسلامي',
        page: 12,
        printedPage: '١٢',
        quote: 'لا تنهض الأمم بتكديس الأشياء، بل حين تُصلح عالم أفكارها وتُميّز بين الفكرة الحية الفاعلة والفكرة الميتة.',
        note: 'الفرق الجوهري بين التراكم المادي والنهضة المعرفية.',
        kind: 'benefit',
        color: 'gold',
        conceptTag: 'عالم_الأفكار',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      {
        id: 'demo-3',
        ownerId: 'demo',
        bookId: 'B-18',
        bookTitle: 'كليلة ودمنة',
        page: 5,
        printedPage: '٥',
        quote: 'العاقل لا يغترّ بظاهر الأمور قبل أن يمتحن عواقبها ويزنها بميزان الحكمة والتجربة.',
        note: 'مدخل أدبي راقٍ يجمع بين الفصاحة والوعي.',
        kind: 'quote',
        color: 'sky',
        conceptTag: 'الحكمة',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    return (
      <div className="stack">
        <section className="hero-card row-between">
          <div className="stack" style={{ gap: 6, maxWidth: 640 }}>
            <span className="hero-kicker">معاينة تفاعلية للخزانة المعرفية</span>
            <h1 className="h1" style={{ margin: 0 }}>الخزانة المعرفية وشبكة الروابط</h1>
            <p className="muted" style={{ margin: 0 }}>
              هكذا تتجمع فوائدك وتظليلاتك الملوّنة وروابط مفاهيمك — ويمكنك تحويل أي فائدة إلى بطاقة صورة فاخرة أو تصديرها لـ Obsidian بضغطة واحدة. سجّل دخولك لحفظ خزانتك الخاصة.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => openAuthModal('signin')}>
            سجّل الدخول أو أنشئ حسابًا
          </button>
        </section>

        <div className="grid-2">
          {sampleHighlights.map((h) => (
            <article key={h.id} className={`card hl-${h.color}`} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="row-between">
                <div className="row-wrap" style={{ gap: 6 }}>
                  <span className="pill pill-brand">{KIND_LABELS[h.kind]}</span>
                  <span className="pill pill-accent">#{h.conceptTag}</span>
                </div>
                <span className="muted" style={{ fontSize: 12.5 }}>{h.bookTitle} · ص {toArNum(h.printedPage)}</span>
              </div>
              <blockquote style={{ margin: 0, fontFamily: 'var(--font-book)', fontSize: 18.5, lineHeight: 1.85 }}>
                «{h.quote}»
              </blockquote>
              <p className="muted" style={{ margin: 0, color: 'var(--ink-2)' }}>{h.note}</p>
              <div className="row-wrap" style={{ marginTop: 'auto', paddingTop: 4, gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => openReader(h.bookId, h.page)}>
                  <BookOpen size={15} /> افتح في القارئ
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setPosterTarget(h)}>
                  <ImageIcon size={15} /> جرّب بطاقة الصورة
                </button>
              </div>
            </article>
          ))}
        </div>

        {posterTarget && (
          <QuotePosterModal
            quote={posterTarget.quote}
            bookTitle={posterTarget.bookTitle}
            author={booksById[posterTarget.bookId]?.author}
            printedPage={posterTarget.printedPage || String(posterTarget.page)}
            onClose={() => setPosterTarget(null)}
          />
        )}
      </div>
    );
  }

  const activeNode = conceptIndex.find((c) => c.tag === selectedConcept) || conceptIndex[0];

  return (
    <div className="stack">
      <header className="row-between">
        <div>
          <h1 className="h1" style={{ marginBottom: 4 }}>الخزانة المعرفية</h1>
          <p className="muted" style={{ margin: 0 }}>
            كل ما استخرجته من كتبك من فوائد وقواعد وخلاصات ومصطلحات، مرتبطة بالجذور والمفاهيم.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={highlights.length + terms.length + stations.length === 0}
          onClick={handleExportMd}
        >
          <Download size={17} />
          تصدير Markdown / Obsidian
        </button>
      </header>

      {/* Tabs + Book Filter */}
      <div className="row-between">
        <div className="chip-row" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'highlights'} className={`chip${tab === 'highlights' ? ' active' : ''}`} onClick={() => setTab('highlights')}>
            الفوائد ({toArNum(filteredHighlights.length)})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'stations'} className={`chip${tab === 'stations' ? ' active' : ''}`} onClick={() => setTab('stations')}>
            خلاصات المحطات ({toArNum(filteredStations.length)})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'terms'} className={`chip${tab === 'terms' ? ' active' : ''}`} onClick={() => setTab('terms')}>
            المصطلحات ({toArNum(filteredTerms.length)})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'links'} className={`chip${tab === 'links' ? ' active' : ''}`} onClick={() => setTab('links')}>
            <Hash size={15} /> شبكة الروابط ({toArNum(conceptIndex.length)})
          </button>
        </div>

        {allBooksInVault.length > 0 && tab !== 'links' && (
          <select
            className="select"
            style={{ width: 'auto', minWidth: 190 }}
            aria-label="تصفية حسب الكتاب"
            value={filterBook}
            onChange={(e) => setFilterBook(e.target.value)}
          >
            <option value="all">كل الكتب</option>
            {allBooksInVault.map(([id, title]) => (
              <option key={id} value={id}>{title}</option>
            ))}
          </select>
        )}
      </div>

      {/* Highlights Tab */}
      {tab === 'highlights' && (
        filteredHighlights.length === 0 ? (
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>لا توجد فوائد محفوظة بعد. افتح أي كتاب في القارئ وظلّل أي جملة مهمّة لتبدأ بناء خزانتك.</p>
          </div>
        ) : (
          <div className="grid-2">
            {filteredHighlights.map((h) => (
              <article key={h.id} className={`card hl-${h.color}`} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="row-between">
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <span className="pill pill-brand">{KIND_LABELS[h.kind] || 'فائدة'}</span>
                    {h.conceptTag && (
                      <button
                        type="button"
                        className="pill pill-accent"
                        style={{ cursor: 'pointer' }}
                        onClick={() => { setSelectedConcept(h.conceptTag); setTab('links'); }}
                      >
                        #{h.conceptTag}
                      </button>
                    )}
                  </div>
                  <span className="muted" style={{ fontSize: 12.5 }}>{h.bookTitle} · ص {toArNum(h.printedPage || h.page)}</span>
                </div>
                <blockquote style={{ margin: 0, fontFamily: 'var(--font-book)', fontSize: 18.5, lineHeight: 1.85 }}>
                  «{h.quote}»
                </blockquote>
                {h.note && <p className="muted" style={{ margin: 0, color: 'var(--ink-2)' }}>{h.note}</p>}
                <div className="row-between" style={{ marginTop: 'auto', paddingTop: 4 }}>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    <button type="button" className="btn btn-secondary" onClick={() => openReader(h.bookId, h.page)}>
                      <BookOpen size={15} /> افتح في القارئ
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setPosterTarget(h)}>
                      <ImageIcon size={15} /> بطاقة صورة
                    </button>
                  </div>
                  <button type="button" className="btn btn-ghost" aria-label="حذف الفائدة" onClick={() => void removeHighlight(h.id)}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {/* Stations Tab */}
      {tab === 'stations' && (
        filteredStations.length === 0 ? (
          <div className="card"><p className="muted" style={{ margin: 0 }}>لم توثّق أي محطة بعد. عند إنهاء محطة داخل القارئ اضغط «وثّق خلاصة المحطة».</p></div>
        ) : (
          <div className="grid-2">
            {filteredStations.map((s) => (
              <article key={s.id} className="card stack" style={{ gap: 10 }}>
                <div className="row-between">
                  <span className="pill pill-brand">{REFLECTION_LABELS[s.reflectionType] || 'خلاصة'}</span>
                  <span className="muted">المحطة {toArNum(s.stationNum)} · ص {toArNum(s.fromPage)}–{toArNum(s.toPage)}</span>
                </div>
                <strong style={{ fontSize: 15 }}>{s.bookTitle}</strong>
                <p style={{ margin: 0, lineHeight: 1.8, color: 'var(--ink-2)' }}>{s.summary}</p>
                <button type="button" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => openReader(s.bookId, s.fromPage)}>
                  ارجع لبداية المحطة <ArrowLeft size={15} />
                </button>
              </article>
            ))}
          </div>
        )
      )}

      {/* Terms Tab */}
      {tab === 'terms' && (
        filteredTerms.length === 0 ? (
          <div className="card"><p className="muted" style={{ margin: 0 }}>لا توجد مصطلحات مقتنصة بعد. حدّد أي مصطلح في القارئ واختر «اقتناص مصطلح».</p></div>
        ) : (
          <div className="grid-2">
            {filteredTerms.map((t) => (
              <article key={t.id} className="card stack" style={{ gap: 8 }}>
                <div className="row-between">
                  <h3 className="h3" style={{ margin: 0 }}>{t.term}</h3>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {t.root && <span className="pill pill-accent">{t.root}</span>}
                    <span className="pill pill-brand">
                      {t.srsState === 'mastered' ? 'راسخ' : t.srsState === 'learning' ? 'قيد التثبيت' : 'جديد'}
                    </span>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--ink-2)' }}>{t.definition}</p>
                <div className="row-between" style={{ marginTop: 'auto' }}>
                  <button type="button" className="btn btn-ghost" style={{ paddingInline: 6 }} onClick={() => openReader(t.bookId, t.page)}>
                    {t.bookTitle} · ص {toArNum(t.page)}
                  </button>
                  <button type="button" className="btn btn-ghost" aria-label="حذف المصطلح" onClick={() => void removeTermCard(t.id)}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {/* Knowledge Graph Concept Links Tab */}
      {tab === 'links' && (
        conceptIndex.length === 0 ? (
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>
              أضف وسم مفهوم أو جذر عند حفظ فوائدك ومصطلحاتك لتتشكّل هنا شبكة روابط معرفية تربط الكتب ببعضها.
            </p>
          </div>
        ) : (
          <div className="stack">
            <div className="card">
              <div className="muted" style={{ marginBottom: 10 }}>اختر مفهومًا أو جذرًا لعرض كل الكتب والفوائد المرتبطة به:</div>
              <div className="chip-row">
                {conceptIndex.map((c) => (
                  <button
                    key={c.tag}
                    type="button"
                    className={`chip${activeNode?.tag === c.tag ? ' active' : ''}`}
                    onClick={() => setSelectedConcept(c.tag)}
                  >
                    #{c.tag} ({toArNum(c.highlights.length + c.terms.length)})
                  </button>
                ))}
              </div>
            </div>

            {activeNode && (
              <div className="card stack">
                <h2 className="h2" style={{ margin: 0 }}>روابط المفهوم: #{activeNode.tag}</h2>
                {activeNode.terms.map((t) => (
                  <div key={t.id} className="card-soft row-between">
                    <div>
                      <strong>{t.term}</strong> — <span className="muted">{t.definition}</span>
                    </div>
                    <button type="button" className="btn btn-secondary" onClick={() => openReader(t.bookId, t.page)}>
                      {t.bookTitle} ص {toArNum(t.page)}
                    </button>
                  </div>
                ))}
                {activeNode.highlights.map((h) => (
                  <div key={h.id} className={`card-soft hl-${h.color}`}>
                    <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-book)', fontSize: 17.5 }}>«{h.quote}»</p>
                    <div className="row-between">
                      <span className="muted">{h.bookTitle} · ص {toArNum(h.printedPage || h.page)}</span>
                      <button type="button" className="btn btn-ghost" onClick={() => openReader(h.bookId, h.page)}>
                        افتح في القارئ <ArrowLeft size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      )}
      {posterTarget && (
        <QuotePosterModal
          quote={posterTarget.quote}
          bookTitle={posterTarget.bookTitle}
          author={booksById[posterTarget.bookId]?.author}
          printedPage={posterTarget.printedPage || String(posterTarget.page)}
          onClose={() => setPosterTarget(null)}
        />
      )}
    </div>
  );
}
