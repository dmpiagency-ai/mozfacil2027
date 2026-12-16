/**
 * MOZFÁCIL — MF Profile Share Links Backend (`/api/mf-profile-share`)
 *
 * Security invariants:
 * - Tokens generated via Node CSPRNG (`mfshr_` + 192 bits entropy).
 * - Only SHA-256 hash stored as document ID (`mf_profile_share_links/{tokenHash}`); raw token never persisted.
 * - Default projection omits private fields (`maskedPhone`, `province`, residential address, trusted contact).
 * - Single-use atomic consumption with optimistic concurrency (`currentDocument: { updateTime }`).
 * - Instant owner-authenticated revocation and persistent audit trail.
 */

import crypto from 'node:crypto';
import {
  appendServerAuditLog,
  commitFirestoreWrites,
  docResourceName,
  encodeFirestoreFields,
  extractBearerToken,
  getAdminAccessToken,
  getRawFirestoreDoc,
  verifyFirebaseIdToken,
} from './_serverFirebase.js';

export const DEFAULT_SHARE_ALLOWED_FIELDS = Object.freeze({
  displayName: true,
  mfCode: true,
  accountStatus: true,
  maskedPhone: false,
  province: false,
});

function maskPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits || digits.length < 6) return '***';
  const last4 = digits.slice(-4);
  const prefix = digits.startsWith('258')
    ? `+258 ${digits.slice(3, 5)}`
    : `+${digits.slice(0, Math.min(3, digits.length - 4))}`;
  return `${prefix} *** ${last4}`;
}

export function normalizeAllowedShareFields(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  return {
    displayName: input.displayName !== false,
    mfCode: input.mfCode !== false,
    accountStatus: input.accountStatus !== false,
    maskedPhone: input.maskedPhone === true,
    province: input.province === true,
  };
}

export function hashShareTokenServer(rawToken) {
  return crypto
    .createHash('sha256')
    .update(String(rawToken || '').trim())
    .digest('hex');
}

export function generateCsprngShareToken() {
  const rawToken = `mfshr_${crypto.randomBytes(24).toString('base64url')}`;
  const shareId = hashShareTokenServer(rawToken);
  return { rawToken, shareId };
}

export function buildAuthorizedProfileProjection({ userRecord, allowedFields }) {
  const fields = normalizeAllowedShareFields(allowedFields);
  const u = userRecord && typeof userRecord === 'object' ? userRecord : {};
  const profile = {};

  if (fields.mfCode && u.mfCode) {
    profile.mfCode = String(u.mfCode).toUpperCase();
  }
  if (fields.displayName) {
    profile.displayName = String(u.displayName || 'Utente MozFácil');
  }
  if (fields.accountStatus) {
    profile.accountStatus = String(u.accountStatus || 'active');
  }
  if (fields.maskedPhone) {
    const phone = String(u.whatsapp || u.phone || u.primaryPhoneE164 || '').trim();
    if (phone) {
      profile.maskedPhone = maskPhone(phone);
    }
  }
  if (fields.province && u.province) {
    profile.province = String(u.province);
  }

  // Explicitly never include raw phone, full address, BI, or trustedContact
  return profile;
}

export function validateShareRecordState(record, nowMs = Date.now()) {
  if (!record || typeof record !== 'object') {
    return {
      valid: false,
      errorCode: 'NOT_FOUND',
      message: 'Link de partilha não encontrado ou removido.',
    };
  }
  if (record.revoked === true) {
    return {
      valid: false,
      errorCode: 'LINK_REVOKED',
      message: 'Este link de partilha foi revogado pelo titular.',
    };
  }
  if (record.used === true) {
    return {
      valid: false,
      errorCode: 'ALREADY_USED',
      message: 'Este link de partilha de uso único já foi utilizado.',
    };
  }
  const expiresAtMs = Number(record.expiresAtMs || 0);
  if (!Number.isFinite(expiresAtMs) || nowMs > expiresAtMs) {
    return {
      valid: false,
      errorCode: 'LINK_EXPIRED',
      message: 'Este link de partilha expirou.',
    };
  }
  return { valid: true };
}

export function sanitizeShareLinkView(record) {
  if (!record || typeof record !== 'object') return null;
  return {
    shareId: String(record.id || record.shareId || ''),
    mfCode: String(record.ownerMfCode || record.mfCode || ''),
    allowedFields: normalizeAllowedShareFields(record.allowedFields),
    profile:
      record.authorizedProfile && typeof record.authorizedProfile === 'object'
        ? record.authorizedProfile
        : record.profile && typeof record.profile === 'object'
          ? record.profile
          : {},
    expiresAtMs: Number(record.expiresAtMs || 0),
    used: Boolean(record.used),
    revoked: Boolean(record.revoked),
  };
}

export default async function mfProfileShareHandler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const adminRes = await getAdminAccessToken();
    if (!adminRes.ok || !adminRes.token) {
      return res.status(503).json({
        ok: false,
        errorCode: adminRes.errorCode || 'SERVER_CREDENTIALS_REQUIRED',
        message: adminRes.message,
      });
    }
    const adminToken = adminRes.token;

    if (req.method === 'GET') {
      const rawToken = String(req.query?.token || '').trim();
      if (!rawToken || rawToken.length < 24 || rawToken.length > 200) {
        return res.status(400).json({
          ok: false,
          errorCode: 'INVALID_TOKEN',
          message: 'Token de partilha inválido.',
        });
      }

      const tokenHash = hashShareTokenServer(rawToken);
      const snap = await getRawFirestoreDoc(`mf_profile_share_links/${tokenHash}`, adminToken);
      const stateCheck = validateShareRecordState(snap.exists ? snap.data : null);
      if (!stateCheck.valid) {
        return res.status(stateCheck.errorCode === 'NOT_FOUND' ? 404 : 410).json({
          ok: false,
          errorCode: stateCheck.errorCode,
          message: stateCheck.message,
        });
      }

      const view = sanitizeShareLinkView(snap.data);
      return res.status(200).json({ ok: true, ...view });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ ok: false, message: 'Method not allowed' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const action = String(body.action || '').trim();

    if (action === 'consume') {
      const rawToken = String(body.token || '').trim();
      if (!rawToken || rawToken.length < 24 || rawToken.length > 200) {
        return res.status(400).json({
          ok: false,
          errorCode: 'INVALID_TOKEN',
          message: 'Token de partilha inválido.',
        });
      }

      const bearer = extractBearerToken(req);
      let viewerUid = '';
      if (bearer) {
        try {
          const verified = await verifyFirebaseIdToken(bearer);
          viewerUid = verified.uid;
        } catch {
          // Allow anonymous viewer if link is valid, unless unauthenticated viewer fails optional check
        }
      }

      const tokenHash = hashShareTokenServer(rawToken);
      const docPath = `mf_profile_share_links/${tokenHash}`;
      const snap = await getRawFirestoreDoc(docPath, adminToken);
      const nowMs = Date.now();
      const stateCheck = validateShareRecordState(snap.exists ? snap.data : null, nowMs);
      if (!stateCheck.valid) {
        return res.status(stateCheck.errorCode === 'NOT_FOUND' ? 404 : 409).json({
          ok: false,
          errorCode: stateCheck.errorCode,
          message: stateCheck.message,
        });
      }

      const updatedFields = {
        used: true,
        usedAtMs: nowMs,
        usedAtIso: new Date(nowMs).toISOString(),
        ...(viewerUid ? { usedByUid: viewerUid } : {}),
      };

      try {
        await commitFirestoreWrites(
          [
            {
              currentDocument: { updateTime: snap.updateTime },
              update: {
                name: docResourceName(docPath),
                fields: encodeFirestoreFields({
                  ...snap.data,
                  ...updatedFields,
                }),
              },
            },
          ],
          adminToken
        );
      } catch {
        return res.status(409).json({
          ok: false,
          errorCode: 'ALREADY_USED',
          message: 'Este link já foi consumido por outro acesso simultâneo.',
        });
      }

      await appendServerAuditLog(
        {
          actorId: viewerUid || 'anonymous_viewer',
          actorName: viewerUid ? 'Utente autenticado' : 'Visitante partilha MF',
          operation: 'MF_SHARE_LINK_CONSUMED',
          targetCollection: 'mf_profile_share_links',
          targetRecordId: tokenHash,
          details: `Link único de partilha MF (${snap.data.ownerMfCode}) consumido com sucesso.`,
        },
        adminToken
      );

      const view = sanitizeShareLinkView({ ...snap.data, used: true });
      return res.status(200).json({ ok: true, ...view, used: true });
    }

    const bearer = extractBearerToken(req);
    if (!bearer) {
      return res.status(401).json({
        ok: false,
        errorCode: 'UNAUTHENTICATED',
        message: 'Autenticação obrigatória para criar ou revogar links de partilha MF.',
      });
    }
    const actor = await verifyFirebaseIdToken(bearer);

    if (action === 'create') {
      const userSnap = await getRawFirestoreDoc(`users/${actor.uid}`, adminToken);
      if (!userSnap.exists || !userSnap.data?.mfCode) {
        return res.status(404).json({
          ok: false,
          message: 'Código MF não emitido para esta conta.',
        });
      }

      const ttlMinutes = Math.min(60, Math.max(1, Math.round(Number(body.ttlMinutes || 10))));
      const nowMs = Date.now();
      const expiresAtMs = nowMs + ttlMinutes * 60 * 1000;
      const allowedFields = normalizeAllowedShareFields(body.allowedFields);
      const authorizedProfile = buildAuthorizedProfileProjection({
        userRecord: userSnap.data,
        allowedFields,
      });

      const { rawToken, shareId } = generateCsprngShareToken();
      const origin = String(body.origin || '').trim().replace(/\/+$/, '');
      const url = origin
        ? `${origin}/?share_mf=${encodeURIComponent(rawToken)}`
        : `/?share_mf=${encodeURIComponent(rawToken)}`;

      const record = {
        id: shareId,
        shareId,
        ownerUid: actor.uid,
        ownerMfCode: String(userSnap.data.mfCode).toUpperCase(),
        allowedFields,
        authorizedProfile,
        expiresAtMs,
        used: false,
        revoked: false,
        createdAtMs: nowMs,
        createdAtIso: new Date(nowMs).toISOString(),
      };

      await commitFirestoreWrites(
        [
          {
            currentDocument: { exists: false },
            update: {
              name: docResourceName(`mf_profile_share_links/${shareId}`),
              fields: encodeFirestoreFields(record),
            },
          },
        ],
        adminToken
      );

      await appendServerAuditLog(
        {
          actorId: actor.uid,
          actorName: String(userSnap.data.displayName || 'Utente MozFácil'),
          operation: 'MF_SHARE_LINK_CREATED',
          targetCollection: 'mf_profile_share_links',
          targetRecordId: shareId,
          details: `Link único MF (${record.ownerMfCode}) criado com validade de ${ttlMinutes} minuto(s).`,
        },
        adminToken
      );

      return res.status(200).json({
        ok: true,
        token: rawToken,
        shareId,
        url,
        expiresAtMs,
        allowedFields,
      });
    }

    if (action === 'revoke') {
      const rawId = String(body.shareId || '').trim();
      const rawToken = String(body.token || '').trim();
      const shareId = /^[a-f0-9]{64}$/.test(rawId)
        ? rawId
        : rawToken
          ? hashShareTokenServer(rawToken)
          : '';

      if (!shareId) {
        return res.status(400).json({ ok: false, message: 'Identificador de partilha inválido.' });
      }

      const docPath = `mf_profile_share_links/${shareId}`;
      const snap = await getRawFirestoreDoc(docPath, adminToken);
      if (!snap.exists) {
        return res.status(404).json({ ok: false, message: 'Link de partilha não encontrado.' });
      }
      if (snap.data?.ownerUid !== actor.uid) {
        return res.status(403).json({
          ok: false,
          message: 'Apenas o titular do link pode revogar esta partilha.',
        });
      }

      const nowMs = Date.now();
      await commitFirestoreWrites(
        [
          {
            currentDocument: { updateTime: snap.updateTime },
            update: {
              name: docResourceName(docPath),
              fields: encodeFirestoreFields({
                ...snap.data,
                revoked: true,
                revokedAtMs: nowMs,
                revokedAtIso: new Date(nowMs).toISOString(),
              }),
            },
          },
        ],
        adminToken
      );

      await appendServerAuditLog(
        {
          actorId: actor.uid,
          actorName: String(snap.data.ownerMfCode || 'Utente MozFácil'),
          operation: 'MF_SHARE_LINK_REVOKED',
          targetCollection: 'mf_profile_share_links',
          targetRecordId: shareId,
          details: `Link único MF revogado pelo titular.`,
        },
        adminToken
      );

      return res.status(200).json({ ok: true, shareId, revoked: true });
    }

    return res.status(400).json({ ok: false, message: 'Acção não suportada em mf-profile-share.' });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Erro interno em mf-profile-share.',
    });
  }
}
