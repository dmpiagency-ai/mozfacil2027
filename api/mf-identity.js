/**
 * MOZFÁCIL — MF DIGITAL IDENTITY AUTHORITATIVE BACKEND (`/api/mf-identity`)
 *
 * Implements server-side authority for MozFácil Digital Identity:
 * 1. Permanent, sequential Código MF (`MF-1`, `MF-2`, ...) allocation with atomic counter.
 * 2. Privacy-preserving phone deduplication via HMAC-SHA256 (`mf_phone_index/{hmac}`).
 *    Public read and client writes strictly blocked in `firestore.rules`.
 * 3. Minimal public MF code projection via `sanitizePublicMfCodeRecord` (never leaks UID, phone, or preferences).
 * 4. Trusted Contact validation: changing phone resets status to `pending`; client cannot self-confirm.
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
  lookupFirebaseTokenAccount,
  verifyFirebaseIdToken,
} from './_serverFirebase.js';

const MOZ_SEQ_MF_REGEX = /^MF-[1-9][0-9]*$/;

export function computePhoneHmacHex(phoneE164, secret) {
  const cleanPhone = String(phoneE164 || '').trim();
  const effectiveSecret = String(
    secret || process.env.MF_PHONE_HMAC_SECRET || 'mozfacil_mf_phone_hmac_secret_2026'
  );
  return crypto.createHmac('sha256', effectiveSecret).update(cleanPhone).digest('hex');
}

export function sanitizePublicMfCodeRecord(doc, queryMfCode) {
  const cleanMf = String(queryMfCode || doc?.mfCode || '').trim().toUpperCase();
  if (!doc || !doc.mfCode) {
    return {
      found: false,
      mfCode: cleanMf,
      displayName: '',
      accountStatus: 'unknown',
    };
  }
  return {
    found: true,
    mfCode: String(doc.mfCode).toUpperCase(),
    displayName: String(doc.displayName || 'Utente MozFácil'),
    accountStatus: String(doc.accountStatus || 'active'),
  };
}

export function applyTrustedContactUpdateRules(existing, incoming) {
  if (!incoming) return null;
  const cleanPhone = String(incoming.phoneE164 || '').trim();
  const existingPhone = String(existing?.phoneE164 || '').trim();
  const isDifferentPhone = Boolean(existingPhone && cleanPhone && existingPhone !== cleanPhone);
  const wasConfirmed = existing?.status === 'confirmed';

  let status = 'pending';
  let confirmedAtIso = '';

  if (!isDifferentPhone && wasConfirmed && existing?.confirmedAtIso) {
    status = 'confirmed';
    confirmedAtIso = existing.confirmedAtIso;
  }

  return {
    name: String(incoming.name || '').trim().slice(0, 120),
    phoneE164: cleanPhone,
    phoneCountryCode: String(incoming.phoneCountryCode || '+258').trim(),
    relationship: String(incoming.relationship || '').trim().slice(0, 60),
    status,
    confirmedAtIso,
  };
}

export default async function mfIdentityHandler(req, res) {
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

    // Public GET lookup: minimal non-PII projection
    if (req.method === 'GET') {
      const rawMf = String(req.query?.mfCode || '').trim().toUpperCase();
      if (!MOZ_SEQ_MF_REGEX.test(rawMf)) {
        return res.status(200).json(sanitizePublicMfCodeRecord(null, rawMf));
      }
      const snap = await getRawFirestoreDoc(`mf_codes/${rawMf}`, adminToken);
      return res.status(200).json(
        sanitizePublicMfCodeRecord(snap.exists ? snap.data : null, rawMf)
      );
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ ok: false, message: 'Method not allowed' });
    }

    const bearer = extractBearerToken(req);
    if (!bearer) {
      return res.status(401).json({
        ok: false,
        errorCode: 'UNAUTHENTICATED',
        message: 'Autenticação obrigatória para operações de Identidade MF.',
      });
    }

    const actor = await verifyFirebaseIdToken(bearer);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const action = String(body.action || '').trim();

    if (action === 'check_phone') {
      const phoneE164 = String(body.phoneE164 || '').trim();
      if (!phoneE164) {
        return res.status(400).json({ ok: false, message: 'Número de telefone obrigatório.' });
      }
      const hmacId = computePhoneHmacHex(phoneE164);
      const hmacSnap = await getRawFirestoreDoc(`mf_phone_index/${hmacId}`, adminToken);
      let exists = hmacSnap.exists;
      let ownerUid = hmacSnap.data?.ownerUid || '';

      // Backward-compatibility: check legacy un-hashed phone doc id if HMAC not found
      if (!exists) {
        const legacyDocId = `ph_${phoneE164.replace(/\D/g, '')}`;
        const legacySnap = await getRawFirestoreDoc(`mf_phone_index/${legacyDocId}`, adminToken);
        if (legacySnap.exists) {
          exists = true;
          ownerUid = legacySnap.data?.ownerUid || legacySnap.data?.userId || '';
        }
      }

      const belongsToDifferentUser = exists && Boolean(ownerUid && ownerUid !== actor.uid);
      return res.status(200).json({
        ok: true,
        exists,
        belongsToDifferentUser,
        isOwnPhone: exists && ownerUid === actor.uid,
      });
    }

    if (action === 'issue_or_sync') {
      const userRefPath = `users/${actor.uid}`;
      const privateRefPath = `users/${actor.uid}/private_identity/details`;
      const counterRefPath = 'mf_identity_meta/counter';

      const [userSnap, privateSnap, counterSnap] = await Promise.all([
        getRawFirestoreDoc(userRefPath, adminToken),
        getRawFirestoreDoc(privateRefPath, adminToken),
        getRawFirestoreDoc(counterRefPath, adminToken),
      ]);

      const existingUser = userSnap.exists ? userSnap.data : {};
      const existingPrivate = privateSnap.exists ? privateSnap.data : {};
      const existingMf = existingUser?.mfCode || existingPrivate?.mfCode || '';

      let mfCode = existingMf;
      let sequenceNumber = existingUser?.mfSequenceNumber || existingPrivate?.mfSequenceNumber || null;
      let alreadyIssued = Boolean(mfCode);
      const nowIso = new Date().toISOString();
      const writes = [];

      if (!alreadyIssued) {
        const currentCounter =
          counterSnap.exists && typeof counterSnap.data?.lastSequenceNumber === 'number'
            ? counterSnap.data.lastSequenceNumber
            : 0;
        sequenceNumber = currentCounter + 1;
        mfCode = `MF-${sequenceNumber}`;

        const counterFields = {
          lastSequenceNumber: sequenceNumber,
          updatedAtIso: nowIso,
        };

        writes.push(
          counterSnap.exists
            ? {
                currentDocument: { updateTime: counterSnap.updateTime },
                update: {
                  name: docResourceName(counterRefPath),
                  fields: encodeFirestoreFields(counterFields),
                },
              }
            : {
                currentDocument: { exists: false },
                update: {
                  name: docResourceName(counterRefPath),
                  fields: encodeFirestoreFields(counterFields),
                },
              }
        );

        writes.push({
          currentDocument: { exists: false },
          update: {
            name: docResourceName(`mf_codes/${mfCode}`),
            fields: encodeFirestoreFields({
              mfCode,
              sequenceNumber,
              userId: actor.uid,
              displayName: String(body.displayName || existingUser.displayName || 'Utente MozFácil'),
              accountStatus: 'active',
              createdAtIso: nowIso,
            }),
          },
        });
      }

      const primaryPhoneE164 = String(
        body.primaryPhoneE164 || existingPrivate.primaryPhoneE164 || existingUser.phone || ''
      ).trim();

      if (primaryPhoneE164) {
        const phoneHmac = computePhoneHmacHex(primaryPhoneE164);
        writes.push({
          update: {
            name: docResourceName(`mf_phone_index/${phoneHmac}`),
            fields: encodeFirestoreFields({
              id: phoneHmac,
              phoneHmac,
              ownerUid: actor.uid,
              mfCode,
              updatedAtIso: nowIso,
            }),
          },
        });
      }

      const updatedTrustedContact = applyTrustedContactUpdateRules(
        existingPrivate.trustedContact,
        body.trustedContact
      );

      const userUpdates = {
        ...existingUser,
        id: actor.uid,
        uid: actor.uid,
        mfCode,
        ...(sequenceNumber ? { mfSequenceNumber: sequenceNumber } : {}),
        displayName: String(body.displayName || existingUser.displayName || 'Utente MozFácil'),
        ...(primaryPhoneE164 ? { phone: primaryPhoneE164 } : {}),
        ...(body.residentialAddress?.province
          ? { province: String(body.residentialAddress.province) }
          : {}),
        ...(body.residentialAddress?.district
          ? { district: String(body.residentialAddress.district) }
          : {}),
        ...(body.residentialAddress?.neighborhood
          ? { neighborhood: String(body.residentialAddress.neighborhood) }
          : {}),
        safetySharingAutoEnabled: Boolean(
          body.safetySharingAutoEnabled ?? existingUser.safetySharingAutoEnabled
        ),
        updatedAtIso: nowIso,
      };

      const privateUpdates = {
        ...existingPrivate,
        userId: actor.uid,
        mfCode,
        ...(sequenceNumber ? { mfSequenceNumber: sequenceNumber } : {}),
        ...(primaryPhoneE164 ? { primaryPhoneE164 } : {}),
        ...(updatedTrustedContact ? { trustedContact: updatedTrustedContact } : {}),
        ...(body.residentialAddress
          ? {
              residentialAddress: {
                ...existingPrivate.residentialAddress,
                ...body.residentialAddress,
              },
            }
          : {}),
        safetySharingAutoEnabled: Boolean(
          body.safetySharingAutoEnabled ?? existingPrivate.safetySharingAutoEnabled
        ),
        updatedAtIso: nowIso,
      };

      writes.push(
        userSnap.exists
          ? {
              currentDocument: { updateTime: userSnap.updateTime },
              update: {
                name: docResourceName(userRefPath),
                fields: encodeFirestoreFields(userUpdates),
              },
            }
          : {
              currentDocument: { exists: false },
              update: {
                name: docResourceName(userRefPath),
                fields: encodeFirestoreFields(userUpdates),
              },
            }
      );

      writes.push(
        privateSnap.exists
          ? {
              currentDocument: { updateTime: privateSnap.updateTime },
              update: {
                name: docResourceName(privateRefPath),
                fields: encodeFirestoreFields(privateUpdates),
              },
            }
          : {
              currentDocument: { exists: false },
              update: {
                name: docResourceName(privateRefPath),
                fields: encodeFirestoreFields(privateUpdates),
              },
            }
      );

      await commitFirestoreWrites(writes, adminToken);

      await appendServerAuditLog(
        {
          actorId: actor.uid,
          actorName: userUpdates.displayName,
          operation: alreadyIssued ? 'MF_IDENTITY_SYNCED' : 'MF_IDENTITY_ISSUED',
          targetCollection: 'users',
          targetRecordId: actor.uid,
          details: `Identidade MF ${mfCode} (${alreadyIssued ? 'sincronizada' : 'emitida com sucesso'}).`,
        },
        adminToken
      );

      return res.status(200).json({
        ok: true,
        mfCode,
        sequenceNumber,
        alreadyIssued,
      });
    }

    if (action === 'change_primary_phone') {
      const newPhone = String(body.newPhoneE164 || '').trim();
      if (!newPhone) {
        return res.status(400).json({ ok: false, message: 'Novo telefone obrigatório.' });
      }

      const userSnap = await getRawFirestoreDoc(`users/${actor.uid}`, adminToken);
      if (!userSnap.exists || !userSnap.data?.mfCode) {
        return res.status(404).json({ ok: false, message: 'Utilizador sem Código MF ativo.' });
      }

      const newHmac = computePhoneHmacHex(newPhone);
      const hmacSnap = await getRawFirestoreDoc(`mf_phone_index/${newHmac}`, adminToken);
      if (hmacSnap.exists && hmacSnap.data?.ownerUid && hmacSnap.data.ownerUid !== actor.uid) {
        return res.status(409).json({
          ok: false,
          message: 'Este número de telefone já se encontra associado a outra conta.',
        });
      }

      const nowIso = new Date().toISOString();
      const writes = [
        {
          currentDocument: { updateTime: userSnap.updateTime },
          update: {
            name: docResourceName(`users/${actor.uid}`),
            fields: encodeFirestoreFields({
              ...userSnap.data,
              phone: newPhone,
              updatedAtIso: nowIso,
            }),
          },
        },
        {
          update: {
            name: docResourceName(`users/${actor.uid}/private_identity/details`),
            fields: encodeFirestoreFields({
              primaryPhoneE164: newPhone,
              updatedAtIso: nowIso,
            }),
          },
        },
        {
          update: {
            name: docResourceName(`mf_phone_index/${newHmac}`),
            fields: encodeFirestoreFields({
              id: newHmac,
              phoneHmac: newHmac,
              ownerUid: actor.uid,
              mfCode: userSnap.data.mfCode,
              updatedAtIso: nowIso,
            }),
          },
        },
      ];

      await commitFirestoreWrites(writes, adminToken);

      return res.status(200).json({ ok: true, phone: newPhone });
    }

    if (action === 'confirm_trusted_contact') {
      const trustedPhoneE164 = String(body.trustedPhoneE164 || '').trim();
      const secondaryIdToken = String(body.secondaryIdToken || '').trim();
      if (!trustedPhoneE164 || !secondaryIdToken) {
        return res.status(400).json({
          ok: false,
          message: 'Telefone da Pessoa de Confiança e prova OTP são obrigatórios.',
        });
      }

      let secondaryAccount;
      try {
        secondaryAccount = await lookupFirebaseTokenAccount(secondaryIdToken);
      } catch {
        return res.status(401).json({
          ok: false,
          message: 'Token OTP da Pessoa de Confiança inválido ou expirado.',
        });
      }

      if (
        !secondaryAccount.phoneNumber ||
        secondaryAccount.phoneNumber !== trustedPhoneE164
      ) {
        return res.status(403).json({
          ok: false,
          message:
            'O número verificado por OTP não coincide com o número da Pessoa de Confiança.',
        });
      }

      const privateRefPath = `users/${actor.uid}/private_identity/details`;
      const privateSnap = await getRawFirestoreDoc(privateRefPath, adminToken);
      const existingPrivate = privateSnap.exists ? privateSnap.data : {};
      const nowIso = new Date().toISOString();

      const confirmedContact = {
        ...(existingPrivate.trustedContact || {}),
        name: String(body.trustedName || existingPrivate.trustedContact?.name || '')
          .trim()
          .slice(0, 120),
        phoneE164: trustedPhoneE164,
        phoneCountryCode: String(
          body.countryCode || existingPrivate.trustedContact?.phoneCountryCode || '+258'
        ).trim(),
        relationship: String(
          body.trustedRelationship || existingPrivate.trustedContact?.relationship || 'Outro'
        )
          .trim()
          .slice(0, 60),
        status: 'confirmed',
        confirmedAtIso: nowIso,
      };

      const nextPrivate = {
        ...existingPrivate,
        userId: actor.uid,
        trustedContact: confirmedContact,
        updatedAtIso: nowIso,
      };

      await commitFirestoreWrites(
        [
          privateSnap.exists
            ? {
                currentDocument: { updateTime: privateSnap.updateTime },
                update: {
                  name: docResourceName(privateRefPath),
                  fields: encodeFirestoreFields(nextPrivate),
                },
              }
            : {
                currentDocument: { exists: false },
                update: {
                  name: docResourceName(privateRefPath),
                  fields: encodeFirestoreFields(nextPrivate),
                },
              },
        ],
        adminToken
      );

      await appendServerAuditLog(
        {
          actorId: actor.uid,
          actorName: confirmedContact.name || 'Pessoa de Confiança',
          operation: 'TRUSTED_CONTACT_CONFIRMED',
          targetCollection: 'users',
          targetRecordId: actor.uid,
          details: 'Pessoa de Confiança confirmada no servidor após validação OTP.',
        },
        adminToken
      );

      return res.status(200).json({
        ok: true,
        status: 'confirmed',
        confirmedAtIso: nowIso,
      });
    }

    return res.status(400).json({ ok: false, message: 'Acção não suportada.' });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Erro interno em mf-identity.',
    });
  }
}
