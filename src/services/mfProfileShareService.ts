import { auth } from '../firebase';
import type {
  MfProfileShareAllowedFields,
  MfProfileShareAuthorizedView,
} from '../types/mfIdentity';

export const DEFAULT_MF_SHARE_ALLOWED_FIELDS: MfProfileShareAllowedFields = {
  displayName: true,
  mfCode: true,
  accountStatus: true,
  maskedPhone: false,
  province: false,
};

async function getBearerHeaders(): Promise<Record<string, string>> {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  if (!token) {
    throw new Error('Autenticação obrigatória para gerir links de partilha MF.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function createProfileShareLink(params: {
  ownerUid: string;
  ownerMfCode: string;
  ttlMinutes?: number;
  ttlHours?: number;
  allowedFields?: Partial<MfProfileShareAllowedFields>;
}): Promise<{
  token: string;
  shareId: string;
  url: string;
  expiresAtMs: number;
  allowedFields: MfProfileShareAllowedFields;
}> {
  const headers = await getBearerHeaders();
  const origin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const ttlMinutes =
    typeof params.ttlMinutes === 'number'
      ? params.ttlMinutes
      : typeof params.ttlHours === 'number'
        ? Math.min(30, Math.max(1, Math.round(params.ttlHours * 60)))
        : 10;

  const resp = await fetch('/api/mf-profile-share', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'create',
      ttlMinutes,
      origin,
      allowedFields: {
        ...DEFAULT_MF_SHARE_ALLOWED_FIELDS,
        ...(params.allowedFields || {}),
      },
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    token?: string;
    shareId?: string;
    url?: string;
    expiresAtMs?: number;
    allowedFields?: MfProfileShareAllowedFields;
    message?: string;
  };

  if (!resp.ok || !data.ok || !data.token || !data.shareId) {
    throw new Error(data.message || 'Não foi possível gerar o link seguro de partilha MF.');
  }

  return {
    token: data.token,
    shareId: data.shareId,
    url: data.url || `${origin}/?share_mf=${encodeURIComponent(data.token)}`,
    expiresAtMs: Number(data.expiresAtMs || Date.now() + 10 * 60 * 1000),
    allowedFields: data.allowedFields || DEFAULT_MF_SHARE_ALLOWED_FIELDS,
  };
}

export async function resolveProfileShareLink(token: string): Promise<{
  valid: boolean;
  expired: boolean;
  used: boolean;
  revoked: boolean;
  errorCode?: string;
  message?: string;
  view?: MfProfileShareAuthorizedView;
}> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    return {
      valid: false,
      expired: false,
      used: false,
      revoked: false,
      errorCode: 'INVALID_TOKEN',
      message: 'Token de partilha inválido.',
    };
  }

  try {
    const resp = await fetch(
      `/api/mf-profile-share?token=${encodeURIComponent(cleanToken)}`,
      { method: 'GET' }
    );
    const data = (await resp.json().catch(() => ({}))) as Partial<MfProfileShareAuthorizedView> & {
      ok?: boolean;
      errorCode?: string;
      message?: string;
    };

    if (!resp.ok || !data.ok) {
      return {
        valid: false,
        expired: data.errorCode === 'LINK_EXPIRED' || data.errorCode === 'NOT_FOUND',
        used: data.errorCode === 'ALREADY_USED',
        revoked: data.errorCode === 'LINK_REVOKED',
        errorCode: data.errorCode,
        message: data.message,
      };
    }

    return {
      valid: true,
      expired: false,
      used: Boolean(data.used),
      revoked: Boolean(data.revoked),
      view: {
        shareId: String(data.shareId || ''),
        mfCode: String(data.mfCode || ''),
        allowedFields: data.allowedFields || DEFAULT_MF_SHARE_ALLOWED_FIELDS,
        profile: data.profile || {},
        expiresAtMs: Number(data.expiresAtMs || 0),
        used: Boolean(data.used),
        revoked: Boolean(data.revoked),
      },
    };
  } catch {
    return {
      valid: false,
      expired: true,
      used: false,
      revoked: false,
      errorCode: 'NETWORK_ERROR',
      message: 'Falha ao validar o link de partilha no servidor.',
    };
  }
}

export async function confirmProfileShareAccess(
  token: string,
  _viewerUid?: string
): Promise<{
  ok: boolean;
  message?: string;
  view?: MfProfileShareAuthorizedView;
}> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    return { ok: false, message: 'Token de partilha inválido.' };
  }

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    const resp = await fetch('/api/mf-profile-share', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        action: 'consume',
        token: cleanToken,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as Partial<MfProfileShareAuthorizedView> & {
      ok?: boolean;
      message?: string;
    };

    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        message: data.message || 'Este link já foi utilizado, expirou ou foi revogado.',
      };
    }

    return {
      ok: true,
      view: {
        shareId: String(data.shareId || ''),
        mfCode: String(data.mfCode || ''),
        allowedFields: data.allowedFields || DEFAULT_MF_SHARE_ALLOWED_FIELDS,
        profile: data.profile || {},
        expiresAtMs: Number(data.expiresAtMs || 0),
        used: true,
        revoked: false,
      },
    };
  } catch {
    return { ok: false, message: 'Erro de rede ao confirmar acesso ao perfil MF.' };
  }
}

export async function revokeProfileShareLink(shareIdOrToken: string): Promise<void> {
  const clean = (shareIdOrToken || '').trim();
  if (!clean) {
    throw new Error('Identificador de partilha inválido.');
  }
  const headers = await getBearerHeaders();
  const isShaHash = /^[a-f0-9]{64}$/.test(clean);
  const resp = await fetch('/api/mf-profile-share', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'revoke',
      ...(isShaHash ? { shareId: clean } : { token: clean }),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; message?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.message || 'Não foi possível revogar o link de partilha.');
  }
}
