import { collection, doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

const COL = 'mf_profile_share_links';

function randomToken(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 32; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export interface ProfileShareLink {
  id: string;
  ownerUid: string;
  ownerMfCode: string;
  createdAt: string;
  expiresAt: string;
  used: boolean;
  usedByUid: string | null;
  usedAt: string | null;
  revoked: boolean;
  securityConfirmed: boolean;
}

export async function createProfileShareLink(params: {
  ownerUid: string;
  ownerMfCode: string;
  ttlHours?: number;
}): Promise<{ token: string; url: string }> {
  const token = randomToken();
  const ttl = (params.ttlHours || 24) * 60 * 60 * 1000;
  const now = Date.now();
  const payload: ProfileShareLink = {
    id: token,
    ownerUid: params.ownerUid,
    ownerMfCode: params.ownerMfCode,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttl).toISOString(),
    used: false,
    usedByUid: null,
    usedAt: null,
    revoked: false,
    securityConfirmed: false,
  };
  try {
    await setDoc(doc(db, COL, token), { ...payload, serverCreatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COL}/${token}`);
  }
  const base = typeof window !== 'undefined' ? window.location.origin : '';
  return { token, url: `${base}/?mf_share=${token}` };
}

export async function resolveProfileShareLink(token: string): Promise<{
  valid: boolean;
  expired: boolean;
  used: boolean;
  revoked: boolean;
  ownerMfCode: string;
  ownerUid: string;
}> {
  try {
    const snap = await getDoc(doc(db, COL, token));
    if (!snap.exists()) return { valid: false, expired: true, used: false, revoked: false, ownerMfCode: '', ownerUid: '' };
    const data = snap.data() as ProfileShareLink;
    const expired = new Date(data.expiresAt).getTime() < Date.now();
    if (data.revoked || data.used || expired) {
      return { valid: false, expired, used: data.used, revoked: data.revoked, ownerMfCode: data.ownerMfCode, ownerUid: data.ownerUid };
    }
    return { valid: true, expired: false, used: false, revoked: false, ownerMfCode: data.ownerMfCode, ownerUid: data.ownerUid };
  } catch {
    return { valid: false, expired: true, used: false, revoked: false, ownerMfCode: '', ownerUid: '' };
  }
}

export async function confirmProfileShareAccess(token: string, viewerUid: string): Promise<boolean> {
  try {
    const ref = doc(db, COL, token);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const data = snap.data() as ProfileShareLink;
    if (data.used || data.revoked || new Date(data.expiresAt).getTime() < Date.now()) return false;
    await updateDoc(ref, {
      used: true,
      usedByUid: viewerUid || auth.currentUser?.uid || '',
      usedAt: new Date().toISOString(),
      securityConfirmed: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL}/${token}`);
    return false;
  }
}

export async function revokeProfileShareLink(token: string): Promise<void> {
  try {
    await updateDoc(doc(db, COL, token), { revoked: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL}/${token}`);
  }
}
