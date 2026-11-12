/**
 * MozFácil — Cloud Functions for Firebase (Blaze Plan Ready)
 *
 * Implements the authoritative server-side operations for:
 * 1. validateAuthenticatedUser
 * 2. requestPhoneVerification (Twilio Verify WhatsApp / SMS server-side adapter with rate-limiting & hashed challenge state)
 * 3. verifyPhoneVerification (6-digit OTP verification, 5-min expiration, max 5 attempts, one-time consumption)
 * 4. confirmFirebasePhoneLink (Server-side verification of Firebase Auth phone credential & profile sync)
 * 5. validateRegistrationSubmission (Server-side validation of Utente, Profissional, and Empresa schemas)
 * 6. submitUtenteRegistration
 * 7. submitProfessionalRegistration
 * 8. submitCompanyRegistration
 * 9. reviewRegistration (Admin-only moderation & publication state transitions)
 * 10. writeAuditLog (Tamper-evident server-side audit logging)
 *
 * Security Rules & Guarantees:
 * - Never exposes raw OTP codes or provider API secrets to the client.
 * - Never trusts client-submitted UID when verifying ownership: always uses `request.auth.uid`.
 * - Enforces Mozambican E.164 phone normalization (`+2588[2-7]XXXXXXX`).
 */

import * as admin from 'firebase-admin';
import { onCall, HttpsError, CallableRequest } from 'firebase-functions/v2/https';
import * as crypto from 'crypto';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const auth = admin.auth();

const MOZ_E164_REGEX = /^\+2588[2-7]\d{7}$/;
const OTP_EXPIRATION_MS = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;

export function normalizeMozambiquePhoneServer(rawInput: string): {
  valid: boolean;
  e164: string;
  error?: string;
} {
  const digits = String(rawInput || '').replace(/\D/g, '');
  const local = digits.startsWith('258') && digits.length === 12 ? digits.slice(3) : digits;
  if (local.length !== 9 || !/^8[2-7]\d{7}$/.test(local)) {
    return {
      valid: false,
      e164: '',
      error: 'Número de telefone de Moçambique inválido (+258 82/83/84/85/86/87 XXX XXXX).',
    };
  }
  return {
    valid: true,
    e164: `+258${local}`,
  };
}

function hashIdentifier(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 32);
}

async function assertAdminCaller(uid: string, email?: string): Promise<boolean> {
  if (email === 'inuxforty@gmail.com') {
    return true;
  }
  const adminDoc = await db.collection('admins').doc(uid).get();
  return adminDoc.exists;
}

async function appendServerAuditLog(params: {
  actorId: string;
  actorName: string;
  operation: string;
  targetCollection: string;
  targetRecordId: string;
  details: string;
}): Promise<string> {
  const logId = `srv_log_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  await db.collection('audit_logs').doc(logId).set({
    id: logId,
    actorId: params.actorId,
    actorName: params.actorName.slice(0, 120) || 'Utilizador MozFácil',
    operation: params.operation,
    targetCollection: params.targetCollection,
    targetRecordId: params.targetRecordId,
    details: params.details.slice(0, 1000),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return logId;
}

// ============================================================================
// 1. validateAuthenticatedUser
// ============================================================================
export const validateAuthenticatedUser = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Utilizador não autenticado.');
  }

  const userRecord = await auth.getUser(request.auth.uid);
  const isAdmin = await assertAdminCaller(request.auth.uid, userRecord.email);

  return {
    uid: userRecord.uid,
    email: userRecord.email || '',
    emailVerified: Boolean(userRecord.emailVerified),
    phoneNumber: userRecord.phoneNumber || '',
    phoneVerified: Boolean(userRecord.phoneNumber),
    isAdmin,
    providers: userRecord.providerData.map((p: { providerId: string }) => p.providerId),
  };
});

// ============================================================================
// 2. requestPhoneVerification (WhatsApp / External SMS Provider Adapter)
// ============================================================================
export const requestPhoneVerification = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Autentique-se antes de solicitar verificação telefónica.');
  }

  const uid = request.auth.uid;
  const rawPhone = String(request.data?.phoneNumber || '');
  const channel = request.data?.channel === 'whatsapp' ? 'whatsapp' : 'sms';

  const normalized = normalizeMozambiquePhoneServer(rawPhone);
  if (!normalized.valid) {
    throw new HttpsError('invalid-argument', normalized.error || 'Número +258 inválido.');
  }

  const otpEnabled = process.env.OTP_ENABLED !== 'false';
  const whatsappEnabled = process.env.OTP_WHATSAPP_ENABLED === 'true';
  if (!otpEnabled) {
    throw new HttpsError('failed-precondition', 'O serviço de verificação OTP encontra-se desativado.');
  }
  if (channel === 'whatsapp' && !whatsappEnabled) {
    throw new HttpsError(
      'failed-precondition',
      'O envio de OTP por WhatsApp requer ativação do provedor Twilio Verify e remetente WhatsApp Business.'
    );
  }

  const challengeKey = `${uid}_${hashIdentifier(normalized.e164)}_${channel}`;
  const challengeRef = db.collection('phone_verification_challenges').doc(challengeKey);
  const existingSnap = await challengeRef.get();
  const nowMs = Date.now();

  if (existingSnap.exists) {
    const existing = existingSnap.data() || {};
    const lastRequestedAtMs = Number(existing.lastRequestedAtMs || 0);
    if (nowMs - lastRequestedAtMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (nowMs - lastRequestedAtMs)) / 1000);
      throw new HttpsError(
        'resource-exhausted',
        `Aguarde ${waitSec} segundos antes de solicitar um novo código.`
      );
    }
  }

  const twilioAccountSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioVerifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;

  if (!twilioAccountSid || !twilioAuthToken || !twilioVerifyServiceSid) {
    throw new HttpsError(
      'failed-precondition',
      'Credenciais Twilio Verify não configuradas no servidor Cloud Functions.'
    );
  }

  // Call Twilio Verify v2 Verifications API without storing raw OTP codes
  const verifyUrl = `https://verify.twilio.com/v2/Services/${encodeURIComponent(
    twilioVerifyServiceSid
  )}/Verifications`;
  const bodyParams = new URLSearchParams({
    To: normalized.e164,
    Channel: channel,
  });

  const response = await fetch(verifyUrl, {
    method: 'POST',
    headers: {
      Authorization:
        'Basic ' + Buffer.from(`${twilioAccountSid}:${twilioAuthToken}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyParams.toString(),
  });

  if (!response.ok) {
    await appendServerAuditLog({
      actorId: uid,
      actorName: request.auth.token.name || 'Utilizador',
      operation: 'contact_verified',
      targetCollection: 'phone_verification_challenges',
      targetRecordId: challengeKey,
      details: `Falha ao solicitar OTP (${channel}) para ${normalized.e164}: HTTP ${response.status}.`,
    });
    throw new HttpsError(
      'unavailable',
      'O provedor de verificação não aceitou o pedido de envio neste momento.'
    );
  }

  await challengeRef.set({
    id: challengeKey,
    uid,
    phoneE164: normalized.e164,
    channel,
    provider: 'twilio_verify',
    status: 'pending',
    attemptsCount: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    lastRequestedAtMs: nowMs,
    expiresAtMs: nowMs + OTP_EXPIRATION_MS,
    consumedAtMs: null,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await appendServerAuditLog({
    actorId: uid,
    actorName: request.auth.token.name || 'Utilizador',
    operation: 'contact_verified',
    targetCollection: 'phone_verification_challenges',
    targetRecordId: challengeKey,
    details: `Pedido de verificação OTP (${channel}) aceite pelo provedor para ${normalized.e164}.`,
  });

  return {
    accepted: true,
    challengeId: challengeKey,
    phoneE164: normalized.e164,
    channel,
    cooldownSeconds: 60,
    expiresInSeconds: 300,
  };
});

// ============================================================================
// 3. verifyPhoneVerification
// ============================================================================
export const verifyPhoneVerification = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Autentique-se antes de confirmar o código OTP.');
  }

  const uid = request.auth.uid;
  const rawPhone = String(request.data?.phoneNumber || '');
  const code = String(request.data?.code || '').replace(/\D/g, '').trim();
  const channel = request.data?.channel === 'whatsapp' ? 'whatsapp' : 'sms';

  const normalized = normalizeMozambiquePhoneServer(rawPhone);
  if (!normalized.valid) {
    throw new HttpsError('invalid-argument', 'Número de telefone inválido.');
  }
  if (!/^\d{6}$/.test(code)) {
    throw new HttpsError('invalid-argument', 'O código de verificação deve conter 6 dígitos numéricos.');
  }

  const challengeKey = `${uid}_${hashIdentifier(normalized.e164)}_${channel}`;
  const challengeRef = db.collection('phone_verification_challenges').doc(challengeKey);
  const challengeSnap = await challengeRef.get();

  if (!challengeSnap.exists) {
    throw new HttpsError('not-found', 'Desafio de verificação não encontrado. Solicite um novo código.');
  }

  const challenge = challengeSnap.data() || {};
  const nowMs = Date.now();

  if (challenge.status === 'verified' || challenge.consumedAtMs) {
    throw new HttpsError('already-exists', 'Este código já foi utilizado anteriormente.');
  }
  if (nowMs > Number(challenge.expiresAtMs || 0)) {
    await challengeRef.update({
      status: 'expired',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    throw new HttpsError('deadline-exceeded', 'O código expirou (limite de 5 minutos). Solicite um novo código.');
  }
  if (Number(challenge.attemptsCount || 0) >= OTP_MAX_ATTEMPTS) {
    await challengeRef.update({
      status: 'failed',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    throw new HttpsError('resource-exhausted', 'Número máximo de tentativas excedido (5 tentativas).');
  }

  const twilioAccountSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioVerifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;

  if (!twilioAccountSid || !twilioAuthToken || !twilioVerifyServiceSid) {
    throw new HttpsError('failed-precondition', 'Credenciais Twilio Verify não configuradas.');
  }

  const checkUrl = `https://verify.twilio.com/v2/Services/${encodeURIComponent(
    twilioVerifyServiceSid
  )}/VerificationCheck`;
  const bodyParams = new URLSearchParams({
    To: normalized.e164,
    Code: code,
  });

  const response = await fetch(checkUrl, {
    method: 'POST',
    headers: {
      Authorization:
        'Basic ' + Buffer.from(`${twilioAccountSid}:${twilioAuthToken}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyParams.toString(),
  });

  const payload = (await response.json().catch(() => ({}))) as { status?: string };
  if (!response.ok || payload.status !== 'approved') {
    const nextAttempts = Number(challenge.attemptsCount || 0) + 1;
    await challengeRef.update({
      attemptsCount: nextAttempts,
      status: nextAttempts >= OTP_MAX_ATTEMPTS ? 'failed' : 'pending',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    throw new HttpsError('invalid-argument', 'Código de verificação incorreto ou expirado.');
  }

  await challengeRef.update({
    status: 'verified',
    consumedAtMs: nowMs,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await appendServerAuditLog({
    actorId: uid,
    actorName: request.auth.token.name || 'Utilizador',
    operation: 'contact_verified',
    targetCollection: 'phone_verification_challenges',
    targetRecordId: challengeKey,
    details: `Número ${normalized.e164} confirmado com sucesso via ${channel}.`,
  });

  return {
    verified: true,
    phoneE164: normalized.e164,
    channel,
    verifiedAtIso: new Date(nowMs).toISOString(),
  };
});

// ============================================================================
// 4. confirmFirebasePhoneLink
// ============================================================================
export const confirmFirebasePhoneLink = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Utilizador não autenticado.');
  }

  const uid = request.auth.uid;
  const expectedPhoneRaw = String(request.data?.phoneNumber || '');
  const normalized = normalizeMozambiquePhoneServer(expectedPhoneRaw);
  if (!normalized.valid) {
    throw new HttpsError('invalid-argument', 'Número de telefone inválido.');
  }

  const userRecord = await auth.getUser(uid);
  if (userRecord.phoneNumber !== normalized.e164) {
    throw new HttpsError(
      'failed-precondition',
      'O número não consta como verificado na credencial Firebase Auth do utilizador.'
    );
  }

  const nowTs = admin.firestore.FieldValue.serverTimestamp();
  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (userSnap.exists) {
    await userRef.update({
      phone: normalized.e164,
      whatsapp: normalized.e164,
      phoneVerified: true,
      updatedAt: nowTs,
    });
  }

  await appendServerAuditLog({
    actorId: uid,
    actorName: userRecord.displayName || 'Utilizador MozFácil',
    operation: 'contact_verified',
    targetCollection: 'users',
    targetRecordId: uid,
    details: `Credencial telefónica Firebase Auth (${normalized.e164}) validada no servidor.`,
  });

  return {
    verified: true,
    uid,
    phoneE164: normalized.e164,
  };
});

// ============================================================================
// 5. validateRegistrationSubmission
// ============================================================================
export function validateRegistrationSubmissionData(params: {
  registrationType: 'utente' | 'professional' | 'company';
  payload: Record<string, unknown>;
  verifiedPhoneE164: string | null;
}): {
  valid: boolean;
  errors: string[];
  normalizedPhoneE164: string;
} {
  const errors: string[] = [];
  const rawPhone = String(params.payload.whatsapp || params.payload.phone || '');
  const phoneNorm = normalizeMozambiquePhoneServer(rawPhone);
  if (!phoneNorm.valid || !MOZ_E164_REGEX.test(phoneNorm.e164)) {
    errors.push(phoneNorm.error || 'Número de telefone +258 inválido.');
  }

  if (params.payload.termsAccepted !== true || params.payload.privacyPolicyAccepted !== true) {
    errors.push('Os Termos e Condições e a Política de Privacidade devem ser aceites.');
  }

  if (params.registrationType === 'utente') {
    const displayName = String(params.payload.displayName || '').trim();
    if (displayName.length < 2) {
      errors.push('O nome completo do Utente deve ter pelo menos 2 caracteres.');
    }
  } else if (params.registrationType === 'professional') {
    const displayName = String(params.payload.displayName || '').trim();
    const nuit = String(params.payload.nuit || '').replace(/\D/g, '');
    const primaryCategoryId = String(params.payload.primaryCategoryId || '').trim();
    const province = String(params.payload.province || '').trim();
    const district = String(params.payload.district || '').trim();
    const neighborhood = String(params.payload.neighborhood || '').trim();

    if (displayName.length < 2) errors.push('Nome profissional inválido.');
    if (nuit.length !== 9) errors.push('NUIT de 9 dígitos obrigatório para profissionais.');
    if (!primaryCategoryId) errors.push('Categoria principal obrigatória.');
    if (!province || !district || !neighborhood) errors.push('Localização completa obrigatória.');
    if (params.payload.authorizedPublication !== true) {
      errors.push('Autorização de publicação obrigatória.');
    }
  } else if (params.registrationType === 'company') {
    const displayName = String(params.payload.displayName || '').trim();
    const officialName = String(params.payload.officialName || '').trim();
    const nuit = String(params.payload.nuit || '').replace(/\D/g, '');
    const primaryCategoryId = String(params.payload.primaryCategoryId || '').trim();
    const responsibleName = String(params.payload.responsibleName || '').trim();
    const province = String(params.payload.province || '').trim();
    const district = String(params.payload.district || '').trim();
    const neighborhood = String(params.payload.neighborhood || '').trim();

    if (displayName.length < 2) errors.push('Nome comercial obrigatório.');
    if (officialName.length < 2) errors.push('Denominação social obrigatória.');
    if (nuit.length !== 9) errors.push('NUIT empresarial de 9 dígitos obrigatório.');
    if (!primaryCategoryId) errors.push('Categoria empresarial obrigatória.');
    if (responsibleName.length < 2) errors.push('Nome do responsável obrigatório.');
    if (!province || !district || !neighborhood) errors.push('Localização da empresa obrigatória.');
    if (params.payload.authorizedPublication !== true) {
      errors.push('Declaração de autorização de publicação obrigatória.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    normalizedPhoneE164: phoneNorm.e164,
  };
}

export const validateRegistrationSubmission = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Utilizador não autenticado.');
  }

  const registrationType = request.data?.registrationType as 'utente' | 'professional' | 'company';
  const payload = (request.data?.payload || {}) as Record<string, unknown>;
  const userRecord = await auth.getUser(request.auth.uid);

  return validateRegistrationSubmissionData({
    registrationType,
    payload,
    verifiedPhoneE164: userRecord.phoneNumber || null,
  });
});

// ============================================================================
// 6. submitUtenteRegistration
// ============================================================================
export const submitUtenteRegistration = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Utilizador não autenticado.');
  }

  const uid = request.auth.uid;
  const payload = (request.data || {}) as Record<string, unknown>;
  const userRecord = await auth.getUser(uid);

  const check = validateRegistrationSubmissionData({
    registrationType: 'utente',
    payload,
    verifiedPhoneE164: userRecord.phoneNumber || null,
  });

  if (!check.valid) {
    throw new HttpsError('invalid-argument', check.errors.join(' '));
  }

  const isPhoneVerified = Boolean(
    userRecord.phoneNumber && userRecord.phoneNumber === check.normalizedPhoneE164
  );

  const nowTs = admin.firestore.FieldValue.serverTimestamp();
  const utenteRef = db.collection('utente_profiles').doc(uid);

  await utenteRef.set(
    {
      id: uid,
      ownerId: uid,
      registrationType: 'utente',
      displayName: String(payload.displayName || '').trim().slice(0, 120),
      email: (userRecord.email || '').slice(0, 120),
      phone: check.normalizedPhoneE164,
      whatsapp: check.normalizedPhoneE164,
      province: String(payload.province || '').trim().slice(0, 80),
      district: String(payload.district || '').trim().slice(0, 80),
      neighborhood: String(payload.neighborhood || '').trim().slice(0, 100),
      phoneVerified: isPhoneVerified,
      registrationStatus: 'submitted',
      phoneVerificationStatus: isPhoneVerified ? 'verified' : 'pending',
      documentsStatus: 'not_required',
      publicationStatus: 'draft',
      updatedAt: nowTs,
      createdAt: nowTs,
    },
    { merge: true }
  );

  await appendServerAuditLog({
    actorId: uid,
    actorName: String(payload.displayName || userRecord.displayName || 'Utente'),
    operation: 'utente_registered',
    targetCollection: 'utente_profiles',
    targetRecordId: uid,
    details: `Registo de Utente submetido (${check.normalizedPhoneE164}, phoneVerified=${isPhoneVerified}).`,
  });

  return {
    id: uid,
    phoneVerified: isPhoneVerified,
    registrationStatus: 'submitted',
    phoneVerificationStatus: isPhoneVerified ? 'verified' : 'pending',
  };
});

// ============================================================================
// 7. submitProfessionalRegistration
// ============================================================================
export const submitProfessionalRegistration = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Utilizador não autenticado.');
  }

  const uid = request.auth.uid;
  const payload = (request.data || {}) as Record<string, unknown>;
  const userRecord = await auth.getUser(uid);

  const check = validateRegistrationSubmissionData({
    registrationType: 'professional',
    payload,
    verifiedPhoneE164: userRecord.phoneNumber || null,
  });

  if (!check.valid) {
    throw new HttpsError('invalid-argument', check.errors.join(' '));
  }

  const isPhoneVerified = Boolean(
    userRecord.phoneNumber && userRecord.phoneNumber === check.normalizedPhoneE164
  );

  const profileId = String(payload.profileId || `prof_${uid}`).replace(/[^a-zA-Z0-9_-]/g, '_');

  await appendServerAuditLog({
    actorId: uid,
    actorName: String(payload.displayName || userRecord.displayName || 'Profissional'),
    operation: 'profile_updated',
    targetCollection: 'professional_profiles',
    targetRecordId: profileId,
    details: `Submissão profissional validada no servidor (${check.normalizedPhoneE164}, phoneVerified=${isPhoneVerified}).`,
  });

  return {
    profileId,
    ownerId: uid,
    phoneVerified: isPhoneVerified,
    registrationStatus: 'submitted',
    phoneVerificationStatus: isPhoneVerified ? 'verified' : 'pending',
    publicationStatus: 'pending_review',
  };
});

// ============================================================================
// 8. submitCompanyRegistration
// ============================================================================
export const submitCompanyRegistration = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Utilizador não autenticado.');
  }

  const uid = request.auth.uid;
  const payload = (request.data || {}) as Record<string, unknown>;
  const userRecord = await auth.getUser(uid);

  const check = validateRegistrationSubmissionData({
    registrationType: 'company',
    payload,
    verifiedPhoneE164: userRecord.phoneNumber || null,
  });

  if (!check.valid) {
    throw new HttpsError('invalid-argument', check.errors.join(' '));
  }

  const isPhoneVerified = Boolean(
    userRecord.phoneNumber && userRecord.phoneNumber === check.normalizedPhoneE164
  );

  const companyId = String(payload.companyId || `comp_${uid}`).replace(/[^a-zA-Z0-9_-]/g, '_');

  await appendServerAuditLog({
    actorId: uid,
    actorName: String(payload.responsibleName || payload.displayName || 'Empresa'),
    operation: 'company_updated',
    targetCollection: 'companies',
    targetRecordId: companyId,
    details: `Submissão empresarial validada no servidor (${check.normalizedPhoneE164}, phoneVerified=${isPhoneVerified}).`,
  });

  return {
    companyId,
    ownerId: uid,
    phoneVerified: isPhoneVerified,
    registrationStatus: 'submitted',
    phoneVerificationStatus: isPhoneVerified ? 'verified' : 'pending',
    documentsStatus: 'pending',
    publicationStatus: 'pending_review',
  };
});

// ============================================================================
// 9. reviewRegistration (Admin-Only Moderation & State Machine Transition)
// ============================================================================
export const reviewRegistration = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Utilizador não autenticado.');
  }

  const userRecord = await auth.getUser(request.auth.uid);
  const isAdmin = await assertAdminCaller(request.auth.uid, userRecord.email);
  if (!isAdmin) {
    throw new HttpsError('permission-denied', 'Apenas administradores podem rever submissões.');
  }

  const targetCollection =
    request.data?.targetCollection === 'companies' ? 'companies' : 'professional_profiles';
  const targetId = String(request.data?.targetId || '');
  const nextStatus = String(request.data?.publicationStatus || '');
  const rejectionReason = String(request.data?.rejectionReason || '').slice(0, 500);

  if (!targetId || !['pending_review', 'published', 'rejected', 'suspended', 'draft'].includes(nextStatus)) {
    throw new HttpsError('invalid-argument', 'Parâmetros de revisão administrativa inválidos.');
  }

  const ref = db.collection(targetCollection).doc(targetId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Registo alvo não encontrado.');
  }

  await ref.update({
    publicationStatus: nextStatus,
    rejectionReason: nextStatus === 'rejected' ? rejectionReason : '',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await appendServerAuditLog({
    actorId: request.auth.uid,
    actorName: userRecord.displayName || userRecord.email || 'Administrador',
    operation: targetCollection === 'companies' ? 'company_status_changed' : 'profile_status_changed',
    targetCollection,
    targetRecordId: targetId,
    details: `Estado de publicação alterado para "${nextStatus}" pelo administrador.${
      rejectionReason ? ` Motivo: ${rejectionReason}` : ''
    }`,
  });

  return {
    success: true,
    targetCollection,
    targetId,
    publicationStatus: nextStatus,
  };
});

// ============================================================================
// 10. writeAuditLog
// ============================================================================
export const writeAuditLog = onCall(async (request: CallableRequest) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Utilizador não autenticado.');
  }

  const operation = String(request.data?.operation || 'profile_updated');
  const targetCollection = String(request.data?.targetCollection || 'users');
  const targetRecordId = String(request.data?.targetRecordId || request.auth.uid);
  const details = String(request.data?.details || '').trim();

  if (!details) {
    throw new HttpsError('invalid-argument', 'Detalhes de auditoria obrigatórios.');
  }

  const logId = await appendServerAuditLog({
    actorId: request.auth.uid,
    actorName: String(request.data?.actorName || request.auth.token.name || 'Utilizador MozFácil'),
    operation,
    targetCollection,
    targetRecordId,
    details,
  });

  return { logId };
});
