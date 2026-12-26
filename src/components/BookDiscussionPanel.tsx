import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { MessageSquare, Send, Sparkles, Trash2, Users } from 'lucide-react';
import { useJidhr } from '../context/JidhrContext';
import { auth, db, logFirestoreListenerIssue, OperationType } from '../firebase';
import { toArNum } from '../lib/arabic';
import type { BookDiscussionPost, DiscussionKind } from '../types';

interface BookDiscussionPanelProps {
  bookId: string;
  bookTitle: string;
  stationNum: number;
  stationRangeLabel?: string;
}

const KIND_LABELS: Record<DiscussionKind, string> = {
  insight: 'فائدة وتأمل',
  question: 'سؤال للمناقشة',
  reflection: 'أثر وتطبيق',
};

function formatPostTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function BookDiscussionPanel({
  bookId,
  bookTitle,
  stationNum,
  stationRangeLabel,
}: BookDiscussionPanelProps) {
  const { user, openAuthModal, navigateTo, showToast } = useJidhr();
  const [scope, setScope] = useState<'station' | 'book'>('station');
  const [posts, setPosts] = useState<BookDiscussionPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const [kind, setKind] = useState<DiscussionKind>('insight');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState('');

  // Subscribe ONLY when authenticated (never fires unauthenticated Firestore reads)
  useEffect(() => {
    if (!user || !bookId) {
      setPosts([]);
      setLoadingPosts(false);
      return;
    }
    setLoadingPosts(true);
    const q = query(
      collection(db, 'bookDiscussions'),
      where('bookId', '==', bookId),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setLoadingPosts(false);
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<BookDiscussionPost, 'id'>) }))
          .sort((a, b) => b.createdAt - a.createdAt);
        setPosts(list);
      },
      (err) => {
        setLoadingPosts(false);
        logFirestoreListenerIssue(err, OperationType.LIST, `bookDiscussions(${bookId})`);
      }
    );
    return () => unsub();
  }, [user, bookId]);

  const filteredPosts = useMemo(() => {
    if (scope === 'book') return posts;
    return posts.filter((p) => p.stationNum === stationNum);
  }, [posts, scope, stationNum]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const u = auth.currentUser;
    if (!u) {
      openAuthModal('signin');
      return;
    }
    const clean = body.trim();
    if (clean.length < 6) {
      setFormErr('اكتب مشاركة واضحة من ٦ أحرف على الأقل ليستفيد القراء.');
      return;
    }
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'bookDiscussions'), {
        ownerId: u.uid,
        authorName: (u.displayName || 'قارئ جِذر').slice(0, 120),
        bookId: bookId.slice(0, 64),
        bookTitle: bookTitle.slice(0, 200),
        stationNum: scope === 'station' ? Math.max(1, Math.min(500, Math.round(stationNum))) : 0,
        kind,
        body: clean.slice(0, 1800),
        createdAt: Date.now(),
      });
      setBody('');
      showToast('نُشرت مشاركتك في ساحة مناقشة الكتاب بنجاح');
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.CREATE, 'bookDiscussions');
      setFormErr('تعذّر نشر المشاركة الآن — تأكد من اتصالك وحاول مجددًا.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'bookDiscussions', id));
      showToast('تم حذف مشاركتك');
    } catch (err) {
      logFirestoreListenerIssue(err, OperationType.DELETE, `bookDiscussions/${id}`);
    }
  };

  const samplePreviewPosts = [
    {
      id: 'sample-1',
      authorName: 'أحمد المنصور',
      kind: 'insight' as DiscussionKind,
      body: `أكثر ما استوقفني في المحطة ${toArNum(stationNum)} من «${bookTitle}» هو ربط المؤلف بين الفهم المنهجي وبين أثره العملي في تهذيب النفس.`,
    },
    {
      id: 'sample-2',
      authorName: 'مريم عبد الله',
      kind: 'question' as DiscussionKind,
      body: 'ما القاعدة العملية التي خرجتم بها من هذه الصفحات وتصلح للتطبيق اليومي المباشر؟',
    },
  ];

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="card-soft stack" style={{ gap: 8, padding: 12 }}>
        <div className="row-between">
          <span className="pill pill-brand">
            <MessageSquare size={12} /> ساحة النقاش
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 32, padding: '0 8px', fontSize: 12 }}
            onClick={() => navigateTo('circles')}
          >
            <Users size={13} /> افتح مجلس مدارسة
          </button>
        </div>

        <div className="chip-row" style={{ gap: 6 }}>
          <button
            type="button"
            className={`chip${scope === 'station' ? ' active' : ''}`}
            style={{ minHeight: 34, padding: '0 10px', fontSize: 12, flex: 1, justifyContent: 'center' }}
            onClick={() => setScope('station')}
          >
            المحطة {toArNum(stationNum)}{stationRangeLabel ? ` (${stationRangeLabel})` : ''}
          </button>
          <button
            type="button"
            className={`chip${scope === 'book' ? ' active' : ''}`}
            style={{ minHeight: 34, padding: '0 10px', fontSize: 12, flex: 1, justifyContent: 'center' }}
            onClick={() => setScope('book')}
          >
            الكتاب كاملًا ({toArNum(posts.length)})
          </button>
        </div>
      </div>

      {!user ? (
        <div className="stack" style={{ gap: 8 }}>
          <div className="card-soft stack" style={{ gap: 8, borderColor: 'var(--brand)' }}>
            <div className="row-wrap" style={{ gap: 6 }}>
              <Sparkles size={14} color="var(--brand)" />
              <strong style={{ fontSize: 13 }}>معاينة ساحة مناقشة المحطة</strong>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.7 }}>
              سجّل دخولك لتشارك سؤالك أو فائدتك على هذه المحطة، وتطّلع على تأملات قراء «جِذر».
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 36, fontSize: 12.5, alignSelf: 'flex-start' }}
              onClick={() => openAuthModal('signin')}
            >
              سجّل دخولك للمشاركة
            </button>
          </div>
          {samplePreviewPosts.map((sp) => (
            <article key={sp.id} className="card-soft stack" style={{ gap: 6, padding: 12, opacity: 0.88 }}>
              <div className="row-between">
                <strong style={{ fontSize: 12.5 }}>{sp.authorName}</strong>
                <span className="pill" style={{ fontSize: 11 }}>{KIND_LABELS[sp.kind]}</span>
              </div>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.75, color: 'var(--ink-2)' }}>{sp.body}</p>
            </article>
          ))}
        </div>
      ) : (
        <>
          <form className="card-soft stack" style={{ gap: 8, padding: 12 }} noValidate onSubmit={handlePublish}>
            <div className="chip-row" style={{ gap: 5 }}>
              {(['insight', 'question', 'reflection'] as DiscussionKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`chip${kind === k ? ' active' : ''}`}
                  style={{ minHeight: 32, padding: '0 9px', fontSize: 11.5 }}
                  onClick={() => setKind(k)}
                >
                  {KIND_LABELS[k]}
                </button>
              ))}
            </div>
            <textarea
              className="textarea"
              style={{ minHeight: 74, fontSize: 13.5 }}
              placeholder={
                scope === 'station'
                  ? `شارك فائدتك أو سؤالك حول المحطة ${toArNum(stationNum)}…`
                  : `شارك تأمّلك أو سؤالك حول «${bookTitle}»…`
              }
              maxLength={1800}
              value={body}
              onChange={(e) => { setBody(e.target.value); if (formErr) setFormErr(''); }}
            />
            {formErr && (
              <div role="alert" className="auth-alert auth-alert-error" style={{ fontSize: 12.5, padding: '8px 10px' }}>
                {formErr}
              </div>
            )}
            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ minHeight: 36, fontSize: 12.5, alignSelf: 'flex-start' }}>
              <Send size={14} /> {submitting ? 'جارٍ النشر…' : 'انشر في ساحة النقاش'}
            </button>
          </form>

          {loadingPosts ? (
            <p className="muted" style={{ fontSize: 13 }}>جارٍ تحميل المشاركات…</p>
          ) : filteredPosts.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>
              لا توجد مشاركات هنا بعد — كن أول من يفتح النقاش حول {scope === 'station' ? `المحطة ${toArNum(stationNum)}` : 'هذا الكتاب'}.
            </p>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {filteredPosts.map((p) => (
                <article key={p.id} className="card-soft stack" style={{ gap: 6, padding: 12 }}>
                  <div className="row-between" style={{ gap: 6 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <strong style={{ fontSize: 13 }}>{p.authorName}</strong>
                      <span className="pill" style={{ fontSize: 11 }}>{KIND_LABELS[p.kind]}</span>
                      {scope === 'book' && p.stationNum > 0 && (
                        <span className="muted" style={{ fontSize: 11 }}>المحطة {toArNum(p.stationNum)}</span>
                      )}
                    </div>
                    {p.ownerId === user.uid && (
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 30, height: 30, minWidth: 30, minHeight: 30 }}
                        aria-label="حذف المشاركة"
                        onClick={() => void handleDelete(p.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.8, color: 'var(--ink)' }}>{p.body}</p>
                  <span className="muted" style={{ fontSize: 11 }}>{formatPostTime(p.createdAt)}</span>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
