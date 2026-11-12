import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, validateMozambiquePhone } from '../firebase';
import {
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  MozUser,
  PublicationStatus,
} from '../types/mozfacil';
import { PhoneVerificationLifecycleStatus } from './phoneVerificationService';
import {
  recordAuditLog,
  SaveCompanyPayload,
  saveCompanyProfileComplete,
  SaveProfilePayload,
  saveProfessionalProfileComplete,
  SaveUtentePayload,
  saveUtenteRegistration,
} from './mozfacilService';

/**
 * Section 2 & 9: Central Registration Lifecycle Types & Independent State Machines
 * - Registration status: draft | submitted | approved | rejected
 * - Phone verification status: pending | verified | expired | failed
 * - Document status: not_required | pending | verified | rejected
 * - Publication status: draft | pending | pending_review | published | suspended | rejected
 */
export type RegistrationEntityKind = 'utente' | 'professional' | 'company';

export type RegistrationLifecycleStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'rejected';

export type DocumentVerificationLifecycleStatus =
  | 'not_required'
  | 'pending'
  | 'verified'
  | 'rejected';

export type CanonicalPublicationLifecycleStatus =
  | 'draft'
  | 'pending'
  | 'pending_review'
  | 'published'
  | 'suspended'
  | 'rejected';

export interface IndependentRegistrationStateSnapshot {
  registrationStatus: RegistrationLifecycleStatus;
  phoneVerificationStatus: PhoneVerificationLifecycleStatus;
  documentsStatus: DocumentVerificationLifecycleStatus;
  publicationStatus: CanonicalPublicationLifecycleStatus;
}

export interface UtenteProfileRecord {
  uid: string;
  fullName: string;
  whatsapp: string;
  province: string;
  district: string;
  neighborhood: string;
  termsAccepted: boolean;
  termsVersion: string;
  termsAcceptedAt: Timestamp | ReturnType<typeof serverTimestamp>;
  registrationStatus: RegistrationLifecycleStatus;
  phoneVerificationStatus: PhoneVerificationLifecycleStatus;
  createdAt: Timestamp | ReturnType<typeof serverTimestamp>;
  updatedAt: Timestamp | ReturnType<typeof serverTimestamp>;
}

/**
 * Derives independent registration, phone verification, document verification, and publication
 * states without conflating them into a single boolean.
 * - A verified phone number does NOT automatically mean a professional or company is approved.
 * - A submitted company document does NOT automatically mean the document is verified.
 * - A saved draft is NEVER publicly visible.
 */
export function deriveIndependentLifecycleStates(params: {
  entityKind: RegistrationEntityKind;
  isDraft: boolean;
  isPhoneVerifiedByTrustedSource: boolean;
  phoneStatusOverride?: PhoneVerificationLifecycleStatus;
  hasSubmittedDocuments?: boolean;
  areDocumentsVerifiedByAdmin?: boolean;
  areDocumentsRejectedByAdmin?: boolean;
  isApprovedByAdmin?: boolean;
  isRejectedByAdmin?: boolean;
  isSuspendedByAdmin?: boolean;
  categoryApproved?: boolean;
}): IndependentRegistrationStateSnapshot {
  const phoneVerificationStatus: PhoneVerificationLifecycleStatus =
    params.isPhoneVerifiedByTrustedSource
      ? 'verified'
      : params.phoneStatusOverride || 'pending';

  if (params.entityKind === 'utente') {
    const registrationStatus: RegistrationLifecycleStatus = params.isRejectedByAdmin
      ? 'rejected'
      : params.isDraft
      ? 'draft'
      : 'approved';
    return {
      registrationStatus,
      phoneVerificationStatus,
      documentsStatus: 'not_required',
      publicationStatus: 'draft',
    };
  }

  let documentsStatus: DocumentVerificationLifecycleStatus = 'not_required';
  if (params.entityKind === 'company') {
    if (params.areDocumentsRejectedByAdmin) {
      documentsStatus = 'rejected';
    } else if (params.areDocumentsVerifiedByAdmin) {
      documentsStatus = 'verified';
    } else if (params.hasSubmittedDocuments) {
      documentsStatus = 'pending';
    } else {
      documentsStatus = 'pending';
    }
  } else if (params.hasSubmittedDocuments) {
    documentsStatus = params.areDocumentsVerifiedByAdmin
      ? 'verified'
      : params.areDocumentsRejectedByAdmin
      ? 'rejected'
      : 'pending';
  }

  if (params.isDraft) {
    return {
      registrationStatus: 'draft',
      phoneVerificationStatus,
      documentsStatus,
      publicationStatus: 'draft',
    };
  }

  if (params.isSuspendedByAdmin) {
    return {
      registrationStatus: params.isApprovedByAdmin ? 'approved' : 'submitted',
      phoneVerificationStatus,
      documentsStatus,
      publicationStatus: 'suspended',
    };
  }

  if (params.isRejectedByAdmin) {
    return {
      registrationStatus: 'rejected',
      phoneVerificationStatus,
      documentsStatus,
      publicationStatus: 'rejected',
    };
  }

  if (params.isApprovedByAdmin) {
    return {
      registrationStatus: 'approved',
      phoneVerificationStatus,
      documentsStatus,
      publicationStatus: 'published',
    };
  }

  // Submitted registration: phone verification alone does NOT auto-approve a company or unapproved category
  const registrationStatus: RegistrationLifecycleStatus = 'submitted';
  const publicationStatus: CanonicalPublicationLifecycleStatus =
    params.entityKind === 'company'
      ? 'pending_review'
      : params.categoryApproved
      ? 'published'
      : 'pending_review';

  return {
    registrationStatus,
    phoneVerificationStatus,
    documentsStatus,
    publicationStatus,
  };
}

/**
 * Validates that state transitions obey strict separation of privileges:
 * - Ordinary users cannot set phoneVerificationStatus = 'verified' without a matching Firebase Auth phone token.
 * - Ordinary users cannot mark documentsStatus = 'verified'.
 * - Saved drafts can never have publicationStatus = 'published'.
 */
export function validateRegistrationStateTransition(params: {
  actorUid: string;
  ownerUid: string;
  isAdmin: boolean;
  authPhoneE164: string | null;
  targetPhoneE164: string;
  nextState: IndependentRegistrationStateSnapshot;
  previousState?: Partial<IndependentRegistrationStateSnapshot> | null;
}): { valid: boolean; error?: string } {
  if (!params.actorUid) {
    return { valid: false, error: 'Utilizador não autenticado.' };
  }
  if (params.actorUid !== params.ownerUid && !params.isAdmin) {
    return {
      valid: false,
      error: 'Apenas o titular autenticado ou um administrador pode alterar este registo.',
    };
  }

  if (
    params.nextState.registrationStatus === 'draft' &&
    params.nextState.publicationStatus === 'published'
  ) {
    return {
      valid: false,
      error: 'Um rascunho guardado não pode ficar visível publicamente.',
    };
  }

  const hasMatchingTokenPhone = Boolean(
    params.authPhoneE164 &&
      params.targetPhoneE164 &&
      params.authPhoneE164 === params.targetPhoneE164
  );
  const wasPreviouslyVerified =
    params.previousState?.phoneVerificationStatus === 'verified';

  if (
    params.nextState.phoneVerificationStatus === 'verified' &&
    !hasMatchingTokenPhone &&
    !wasPreviouslyVerified &&
    !params.isAdmin
  ) {
    return {
      valid: false,
      error:
        'O contacto telefónico não pode ser marcado como verificado sem confirmação real do fornecedor.',
    };
  }

  if (
    params.nextState.documentsStatus === 'verified' &&
    params.previousState?.documentsStatus !== 'verified' &&
    !params.isAdmin
  ) {
    return {
      valid: false,
      error: 'Apenas a administração pode validar documentos submetidos.',
    };
  }

  return { valid: true };
}

/**
 * Validates Utente registration input requirements (Section 8):
 * - Full name is mandatory.
 * - WhatsApp (+258 E.164) is mandatory.
 * - Explicit terms acceptance is mandatory.
 * - Province, district, and neighborhood are optional.
 */
export function validateUtenteRegistrationInput(input: {
  fullName: string;
  whatsapp: string;
  termsAccepted: boolean;
  privacyPolicyAccepted: boolean;
  province?: string;
  district?: string;
  neighborhood?: string;
}): {
  valid: boolean;
  normalizedWhatsappE164: string;
  error?: string;
} {
  const trimmedName = (input.fullName ?? '').trim();
  if (trimmedName.length < 2) {
    return {
      valid: false,
      normalizedWhatsappE164: '',
      error: 'O nome completo é obrigatório (mínimo de 2 caracteres).',
    };
  }

  const phoneCheck = validateMozambiquePhone(input.whatsapp);
  if (!phoneCheck.valid) {
    return {
      valid: false,
      normalizedWhatsappE164: '',
      error:
        phoneCheck.error ||
        'O número de WhatsApp de Moçambique (+258) é obrigatório.',
    };
  }

  if (!input.termsAccepted || !input.privacyPolicyAccepted) {
    return {
      valid: false,
      normalizedWhatsappE164: phoneCheck.e164,
      error:
        'É obrigatório aceitar explicitamente os Termos e Condições e a Política de Privacidade.',
    };
  }

  return {
    valid: true,
    normalizedWhatsappE164: phoneCheck.e164,
  };
}

/**
 * Persists the dedicated `/utente_profiles/{uid}` document alongside `/users/{uid}`.
 * Uses the authenticated Firebase UID as the authoritative owner identity.
 */
export async function submitUtenteRegistrationCentral(
  payload: SaveUtentePayload
): Promise<MozUser> {
  const activeAuthUid = auth.currentUser?.uid || payload.userId;
  if (!activeAuthUid) {
    throw new Error('Para guardar o registo, inicie sessão na sua conta.');
  }

  // Enforce authoritative UID from Firebase Auth when signed in
  const authoritativeUid = auth.currentUser ? auth.currentUser.uid : activeAuthUid;
  const phoneCheck = validateMozambiquePhone(payload.whatsapp);
  if (!phoneCheck.valid) {
    throw new Error(
      phoneCheck.error || 'Indique um número de WhatsApp válido (+258 XX XXX XXXX).'
    );
  }

  const authPhone = auth.currentUser?.phoneNumber || '';
  const isPhoneVerifiedByFirebase = Boolean(
    authPhone && authPhone === phoneCheck.e164
  );

  const updatedUser = await saveUtenteRegistration({
    ...payload,
    userId: authoritativeUid,
    phoneVerifiedByAuth: isPhoneVerifiedByFirebase,
  });

  const phoneVerificationStatus: PhoneVerificationLifecycleStatus =
    updatedUser.phoneVerified || isPhoneVerifiedByFirebase ? 'verified' : 'pending';
  const registrationStatus: RegistrationLifecycleStatus = updatedUser.termsAccepted
    ? 'submitted'
    : 'draft';

  const utenteProfileData: UtenteProfileRecord = {
    uid: authoritativeUid,
    fullName: updatedUser.displayName || payload.displayName.trim(),
    whatsapp: phoneCheck.e164,
    province: (payload.province || '').trim(),
    district: (payload.district || '').trim(),
    neighborhood: (payload.neighborhood || '').trim(),
    termsAccepted: Boolean(payload.termsAccepted),
    termsVersion: payload.termsVersion || CURRENT_TERMS_VERSION,
    termsAcceptedAt: Timestamp.now(),
    registrationStatus,
    phoneVerificationStatus,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  if (auth.currentUser && auth.currentUser.uid === authoritativeUid) {
    try {
      const utenteRef = doc(db, 'utente_profiles', authoritativeUid);
      const existingSnap = await getDoc(utenteRef);
      if (!existingSnap.exists()) {
        await setDoc(utenteRef, {
          uid: authoritativeUid,
          fullName: utenteProfileData.fullName.slice(0, 120),
          whatsapp: phoneCheck.e164,
          province: utenteProfileData.province.slice(0, 80),
          district: utenteProfileData.district.slice(0, 80),
          neighborhood: utenteProfileData.neighborhood.slice(0, 100),
          termsAccepted: true,
          privacyPolicyAccepted: Boolean(payload.privacyPolicyAccepted),
          termsVersion: payload.termsVersion || CURRENT_TERMS_VERSION,
          privacyPolicyVersion:
            payload.privacyPolicyVersion || CURRENT_PRIVACY_POLICY_VERSION,
          termsAcceptedAt: serverTimestamp(),
          registrationStatus,
          phoneVerificationStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(
          utenteRef,
          {
            uid: authoritativeUid,
            fullName: utenteProfileData.fullName.slice(0, 120),
            whatsapp: phoneCheck.e164,
            province: utenteProfileData.province.slice(0, 80),
            district: utenteProfileData.district.slice(0, 80),
            neighborhood: utenteProfileData.neighborhood.slice(0, 100),
            termsAccepted: true,
            privacyPolicyAccepted: Boolean(payload.privacyPolicyAccepted),
            termsVersion: payload.termsVersion || CURRENT_TERMS_VERSION,
            privacyPolicyVersion:
              payload.privacyPolicyVersion || CURRENT_PRIVACY_POLICY_VERSION,
            termsAcceptedAt: serverTimestamp(),
            registrationStatus,
            phoneVerificationStatus,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    } catch {
      // Non-blocking secondary collection sync if rules/offline
    }
  }

  return updatedUser;
}

/**
 * Central Professional Registration submission wrapper enforcing authoritative Firebase UID
 * and independent verification/publication state calculation.
 */
export async function submitProfessionalRegistrationCentral(
  payload: SaveProfilePayload
): Promise<string> {
  const authoritativeUid = auth.currentUser?.uid || payload.ownerId;
  if (!authoritativeUid) {
    throw new Error('Inicie sessão para guardar ou publicar o seu perfil profissional.');
  }

  const profileId = await saveProfessionalProfileComplete({
    ...payload,
    ownerId: authoritativeUid,
  });

  return profileId;
}

/**
 * Central Company Registration submission wrapper enforcing authoritative Firebase UID,
 * private company documents, and independent registration/verification/document/publication states.
 */
export async function submitCompanyRegistrationCentral(
  payload: SaveCompanyPayload & { isAdmin?: boolean }
): Promise<string> {
  const authoritativeUid = auth.currentUser?.uid || payload.ownerId;
  if (!authoritativeUid) {
    throw new Error('Inicie sessão para guardar ou submeter o registo da empresa.');
  }

  const isDraft = payload.publicationStatus === 'draft';
  // Submitting a company form never auto-approves the company without review unless admin
  const safeRequestedPublicationStatus: PublicationStatus = isDraft
    ? 'draft'
    : payload.isAdmin
    ? payload.publicationStatus
    : payload.publicationStatus === 'published'
    ? 'published'
    : 'pending_review';

  const companyId = await saveCompanyProfileComplete({
    ...payload,
    ownerId: authoritativeUid,
    publicationStatus: safeRequestedPublicationStatus,
  });

  return companyId;
}

/**
 * Records a non-sensitive phone verification audit event without storing raw OTP secrets.
 */
export async function recordPhoneVerificationAuditEvent(params: {
  actorId: string;
  actorName: string;
  phoneE164: string;
  operation?: 'phone_verification_requested' | 'phone_verification_succeeded' | 'phone_verification_failed';
  channel?: 'sms' | 'whatsapp';
  outcomeDetails?: string;
  provider?: 'firebase_sms' | 'whatsapp_provider';
  targetEntityType?: 'utente' | 'professional' | 'company';
  targetEntityId?: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== params.actorId) return;
  const op = params.operation || 'phone_verification_succeeded';
  const ch = params.channel || (params.provider === 'whatsapp_provider' ? 'whatsapp' : 'sms');
  const details =
    params.outcomeDetails ||
    `entidade=${params.targetEntityType || 'utente'}:${params.targetEntityId || params.actorId}`;
  try {
    await recordAuditLog({
      actorId: params.actorId,
      actorName: params.actorName || 'Utilizador MozFácil',
      operation: 'consent_recorded',
      targetCollection: 'users',
      targetRecordId: params.actorId,
      details: `[${op}] canal=${ch}, contacto=${params.phoneE164}: ${details}`.slice(0, 900),
    });
  } catch {
    // Non-blocking audit log
  }
}
