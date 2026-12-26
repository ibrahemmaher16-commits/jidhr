import { initializeApp } from 'firebase/app';
import {
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.languageCode = 'ar';

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OWNER_EMAIL = 'ibrahemmaher16@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

function buildErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const u = auth.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo: u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/** Non-throwing warning logger for real-time listeners during transient offline/network drops */
export function logFirestoreListenerIssue(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const code = (error as { code?: string })?.code || '';
  if (code === 'unavailable' || code === 'failed-precondition' || !navigator.onLine) {
    return;
  }
  const errInfo = buildErrorInfo(error, operationType, path);
  console.warn('Firestore listener notice:', errInfo.operationType, errInfo.path, code || errInfo.error);
}

export interface SignInOutcome {
  user: User | null;
  needsExternalBrowser?: boolean;
  standaloneUrl?: string;
  message?: string;
  verificationSent?: boolean;
}

export function getStandaloneAuthUrl(): string {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function mapFirebaseAuthErrorAr(code: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجّل بالفعل — جرّب تسجيل الدخول أو استعادة كلمة المرور.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة؛ اختر ٦ أحرف أو أرقام على الأقل.';
    case 'auth/too-many-requests':
      return 'محاولات متكررة كثيرة؛ انتظر دقيقة ثم حاول مجددًا.';
    case 'auth/operation-not-allowed':
      return 'الدخول بالبريد الإلكتروني غير مفعّل حاليًا؛ يمكنك الدخول بحساب جوجل.';
    case 'auth/network-request-failed':
      return 'تعذّر الاتصال بالشبكة؛ تحقق من اتصالك وحاول مجددًا.';
    case 'auth/expired-action-code':
      return 'انتهت صلاحية هذا الرابط. اطلب رابطًا جديدًا من المنصة.';
    case 'auth/invalid-action-code':
      return 'الرابط غير صالح أو استُخدم من قبل.';
    default:
      return 'تعذّر إتمام العملية حاليًا، حاول مرة أخرى.';
  }
}

export async function signInWithGoogleSafe(): Promise<SignInOutcome> {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return { user: null };
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { user: result.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {
        user: null,
        message: 'تم إغلاق نافذة تسجيل الدخول — يمكنك المحاولة مجددًا في أي وقت.',
      };
    }
    const isEmbeddedIssue =
      window.self !== window.top ||
      code === 'auth/popup-blocked' ||
      code === 'auth/unauthorized-domain';
    if (isEmbeddedIssue) {
      return {
        user: null,
        needsExternalBrowser: true,
        standaloneUrl: standaloneUrl.toString(),
        message: 'تعذّر فتح نافذة تسجيل الدخول داخل هذا المتصفح. افتح المنصة في نافذة مستقلة لإتمام الدخول.',
      };
    }
    return {
      user: null,
      message: mapFirebaseAuthErrorAr(code),
    };
  }
}

export async function signInWithEmailSafe(email: string, password: string): Promise<SignInOutcome> {
  try {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    return { user: result.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return { user: null, message: mapFirebaseAuthErrorAr(code) };
  }
}

export async function signUpWithEmailSafe(
  displayName: string,
  email: string,
  password: string
): Promise<SignInOutcome> {
  try {
    auth.languageCode = 'ar';
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = displayName.trim().slice(0, 120);
    if (cleanName) {
      try {
        await updateProfile(result.user, { displayName: cleanName });
      } catch {
        /* non-fatal profile name update */
      }
    }
    let verificationSent = false;
    try {
      await sendEmailVerification(result.user, {
        url: `${window.location.origin}/?verified=1`,
        handleCodeInApp: false,
      });
      verificationSent = true;
    } catch {
      /* non-fatal verification email error */
    }
    return { user: result.user, verificationSent };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return { user: null, message: mapFirebaseAuthErrorAr(code) };
  }
}

export async function resendVerificationEmailSafe(): Promise<{ ok: boolean; message: string }> {
  const u = auth.currentUser;
  if (!u) return { ok: false, message: 'سجّل دخولك أولًا.' };
  if (u.emailVerified) return { ok: true, message: 'بريدك الإلكتروني موثّق بالفعل.' };
  try {
    auth.languageCode = 'ar';
    await sendEmailVerification(u, {
      url: `${window.location.origin}/?verified=1`,
      handleCodeInApp: false,
    });
    return {
      ok: true,
      message: 'أُرسل رابط تأكيد الحساب إلى بريدك الإلكتروني (تفقّد البريد الوارد أو الرسائل غير المرغوب فيها).',
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return { ok: false, message: mapFirebaseAuthErrorAr(code) };
  }
}

export async function resetPasswordSafe(email: string): Promise<{ ok: boolean; message: string }> {
  try {
    auth.languageCode = 'ar';
    await sendPasswordResetEmail(auth, email.trim(), {
      url: `${window.location.origin}/?reset=1`,
      handleCodeInApp: false,
    });
    return {
      ok: true,
      message: 'أُرسل رابط استعادة كلمة المرور باللغة العربية إلى بريدك الإلكتروني (تفقّد البريد الوارد أو الرسائل غير المرغوب فيها).',
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return { ok: false, message: mapFirebaseAuthErrorAr(code) };
  }
}

export async function verifyEmailActionCode(oobCode: string): Promise<{ ok: boolean; message: string }> {
  try {
    await applyActionCode(auth, oobCode);
    await auth.currentUser?.reload().catch(() => {});
    return { ok: true, message: 'تم تأكيد بريدك الإلكتروني بنجاح! مرحبًا بك في منصة «جِذر».' };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return { ok: false, message: mapFirebaseAuthErrorAr(code) };
  }
}

export async function checkResetActionCode(oobCode: string): Promise<{ ok: boolean; email?: string; message?: string }> {
  try {
    const email = await verifyPasswordResetCode(auth, oobCode);
    return { ok: true, email };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return { ok: false, message: mapFirebaseAuthErrorAr(code) };
  }
}

export async function completeResetActionCode(oobCode: string, newPassword: string): Promise<{ ok: boolean; message: string }> {
  try {
    await confirmPasswordReset(auth, oobCode, newPassword);
    return { ok: true, message: 'تم تحديث كلمة المرور بنجاح! يمكنك تسجيل الدخول الآن بكلمتك الجديدة.' };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return { ok: false, message: mapFirebaseAuthErrorAr(code) };
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}
