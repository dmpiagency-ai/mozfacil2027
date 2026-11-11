import { MozUser } from '../types/mozfacil';

export type AccountVerificationStage =
  | 'guest'
  | 'basic_account'
  | 'phone_verified'
  | 'profile_completed'
  | 'admin_verified';

export interface ProfileFieldStatusItem {
  key: 'phone' | 'fullName' | 'province' | 'district' | 'neighborhood' | 'profilePhoto';
  label: string;
  completed: boolean;
  optional: boolean;
  statusText: string;
  helperReason: string;
}

export interface UserProfileCompletenessSummary {
  phoneVerified: boolean;
  fullNameCompleted: boolean;
  provinceCompleted: boolean;
  districtCompleted: boolean;
  neighborhoodCompleted: boolean;
  profilePhotoCompleted: boolean;
  hasIncompleteOptionalFields: boolean;
  missingFieldKeys: Array<'phone' | 'fullName' | 'province' | 'district' | 'neighborhood'>;
  fields: ProfileFieldStatusItem[];
  accountVerificationStage: AccountVerificationStage;
  accountVerificationBadgeLabel: string;
  accountVerificationDescription: string;
  /** Explicitly false at the basic account level: phone SMS verification does NOT mean civil ID or admin review */
  civilIdentityVerifiedBySmsAlone: false;
  professionalOrBusinessApprovedBySmsAlone: false;
  bannerTitle: string;
  bannerMessage: string;
  bannerCtaLabel: string;
}

export type MozfacilContextualActionType =
  | 'browse_public'
  | 'save_favorite'
  | 'unlock_contact'
  | 'create_professional'
  | 'create_company'
  | 'create_public_place'
  | 'customer_line'
  | 'admin_panel';

export interface ContextualActionGateResult {
  allowed: boolean;
  action: MozfacilContextualActionType;
  requiresAuth: boolean;
  requiresPhoneVerification: boolean;
  requiresTermsConsent: boolean;
  requiresProgressiveProfileFields: boolean;
  missingFields: string[];
  title: string;
  contextualMessage: string;
  primaryActionLabel: string;
  secondaryActionLabel: string;
}

const DEFAULT_FALLBACK_NAMES = new Set([
  '',
  'utente',
  'utente mozfacil',
  'utente mozfácil',
  'utilizador',
  'utilizador mozfacil',
  'utilizador mozfácil',
]);

export function isDefaultOrMissingDisplayName(displayName?: string | null): boolean {
  if (!displayName) return true;
  const normalized = displayName.trim().toLowerCase();
  if (normalized.length < 2) return true;
  return DEFAULT_FALLBACK_NAMES.has(normalized);
}

export function resolveEffectiveDisplayNameForStorage(
  enteredDisplayName?: string | null,
  existingDisplayName?: string | null,
  firebaseDisplayName?: string | null
): string {
  const trimmedEntered = (enteredDisplayName ?? '').trim();
  if (trimmedEntered.length >= 2) {
    return trimmedEntered;
  }
  const trimmedExisting = (existingDisplayName ?? '').trim();
  if (trimmedExisting.length >= 2 && !isDefaultOrMissingDisplayName(trimmedExisting)) {
    return trimmedExisting;
  }
  const trimmedFirebase = (firebaseDisplayName ?? '').trim();
  if (trimmedFirebase.length >= 2 && !isDefaultOrMissingDisplayName(trimmedFirebase)) {
    return trimmedFirebase;
  }
  return 'Utente MozFácil';
}

export function evaluateUserProfileCompleteness(
  user?: Partial<MozUser> | null,
  firebaseUser?: {
    uid?: string;
    phoneNumber?: string | null;
    photoURL?: string | null;
    displayName?: string | null;
  } | null
): UserProfileCompletenessSummary {
  const isAuthenticated = Boolean(user?.id || firebaseUser?.uid);
  const phoneVerified = Boolean(
    user?.phoneVerified ||
      firebaseUser?.phoneNumber ||
      (isAuthenticated &&
        user?.termsAccepted &&
        user?.whatsapp &&
        user.whatsapp.trim().length >= 8)
  );
  const fullNameCompleted = !isDefaultOrMissingDisplayName(
    user?.displayName || firebaseUser?.displayName
  );
  const provinceCompleted = Boolean(user?.province && user.province.trim().length > 0);
  const districtCompleted = Boolean(user?.district && user.district.trim().length > 0);
  const neighborhoodCompleted = Boolean(user?.neighborhood && user.neighborhood.trim().length > 0);
  const profilePhotoCompleted = Boolean(firebaseUser?.photoURL);

  const fields: ProfileFieldStatusItem[] = [
    {
      key: 'phone',
      label: 'Número de telefone',
      completed: phoneVerified,
      optional: false,
      statusText: phoneVerified ? 'Confirmado' : 'Por confirmar',
      helperReason: 'Necessário para proteger a tua conta e recuperar o acesso por SMS.',
    },
    {
      key: 'fullName',
      label: 'Nome completo',
      completed: fullNameCompleted,
      optional: true,
      statusText: fullNameCompleted ? 'Preenchido' : 'Por completar',
      helperReason: 'Pedido quando criares um perfil profissional, empresa ou emitires documentos.',
    },
    {
      key: 'province',
      label: 'Província',
      completed: provinceCompleted,
      optional: true,
      statusText: provinceCompleted ? 'Preenchida' : 'Por completar',
      helperReason: 'Ajuda a mostrar serviços e profissionais mais próximos da tua localização.',
    },
    {
      key: 'district',
      label: 'Distrito',
      completed: districtCompleted,
      optional: true,
      statusText: districtCompleted ? 'Preenchido' : 'Por completar',
      helperReason: 'Melhora as recomendações locais no teu distrito.',
    },
    {
      key: 'neighborhood',
      label: 'Bairro',
      completed: neighborhoodCompleted,
      optional: true,
      statusText: neighborhoodCompleted ? 'Preenchido' : 'Por completar',
      helperReason: 'Permite localizar serviços ao domicílio e oficinas no teu bairro.',
    },
    {
      key: 'profilePhoto',
      label: 'Fotografia de perfil',
      completed: profilePhotoCompleted,
      optional: true,
      statusText: profilePhotoCompleted ? 'Preenchida' : 'Opcional',
      helperReason: 'Opcional para utentes; recomendada apenas ao publicar perfil profissional.',
    },
  ];

  const missingFieldKeys: Array<'phone' | 'fullName' | 'province' | 'district' | 'neighborhood'> = [];
  if (!phoneVerified) missingFieldKeys.push('phone');
  if (!fullNameCompleted) missingFieldKeys.push('fullName');
  if (!provinceCompleted) missingFieldKeys.push('province');
  if (!districtCompleted) missingFieldKeys.push('district');
  if (!neighborhoodCompleted) missingFieldKeys.push('neighborhood');

  const hasIncompleteOptionalFields =
    !fullNameCompleted || !provinceCompleted || !neighborhoodCompleted;

  let accountVerificationStage: AccountVerificationStage = 'guest';
  let accountVerificationBadgeLabel = 'Visitante (Explorar sem conta)';
  let accountVerificationDescription =
    'A navegar livremente nos conteúdos públicos da MozFácil.';

  if (isAuthenticated) {
    if (user?.role === 'admin') {
      accountVerificationStage = 'admin_verified';
      accountVerificationBadgeLabel = 'Conta Administrativa Autorizada';
      accountVerificationDescription =
        'Conta com telefone/email validado e permissões administrativas verificadas.';
    } else if (phoneVerified && !hasIncompleteOptionalFields) {
      accountVerificationStage = 'profile_completed';
      accountVerificationBadgeLabel = 'Telefone Confirmado · Perfil de Utente Completo';
      accountVerificationDescription =
        'Número confirmado por SMS e dados de perfil preenchidos. Nota: a verificação de telefone confirma a conta, mas não substitui a revisão administrativa de perfis profissionais ou documentos empresariais.';
    } else if (phoneVerified) {
      accountVerificationStage = 'phone_verified';
      accountVerificationBadgeLabel = 'Conta Básica · Telefone Confirmado por SMS';
      accountVerificationDescription =
        'Número de telefone confirmado por SMS. Podes usar a aplicação e completar o nome e localização progressivamente.';
    } else {
      accountVerificationStage = 'basic_account';
      accountVerificationBadgeLabel = 'Conta Básica Iniciada · Telefone por Confirmar';
      accountVerificationDescription =
        'Sessão iniciada. Confirma o teu número de telefone por SMS e os Termos para desbloquear todas as funcionalidades.';
    }
  }

  return {
    phoneVerified,
    fullNameCompleted,
    provinceCompleted,
    districtCompleted,
    neighborhoodCompleted,
    profilePhotoCompleted,
    hasIncompleteOptionalFields,
    missingFieldKeys,
    fields,
    accountVerificationStage,
    accountVerificationBadgeLabel,
    accountVerificationDescription,
    civilIdentityVerifiedBySmsAlone: false,
    professionalOrBusinessApprovedBySmsAlone: false,
    bannerTitle: 'O teu perfil',
    bannerMessage:
      'Há informações que ainda podes completar no teu perfil. Podes fazê-lo agora ou continuar mais tarde.',
    bannerCtaLabel: 'Completar perfil',
  };
}

export function evaluateContextualActionGate(params: {
  action: MozfacilContextualActionType;
  isAuthenticated: boolean;
  isPhoneVerified: boolean;
  isTermsAccepted: boolean;
  fullNameCompleted: boolean;
  locationCompleted: boolean;
  isAdmin?: boolean;
}): ContextualActionGateResult {
  const {
    action,
    isAuthenticated,
    isPhoneVerified,
    isTermsAccepted,
    fullNameCompleted,
    locationCompleted,
    isAdmin = false,
  } = params;

  if (action === 'browse_public') {
    return {
      allowed: true,
      action,
      requiresAuth: false,
      requiresPhoneVerification: false,
      requiresTermsConsent: false,
      requiresProgressiveProfileFields: false,
      missingFields: [],
      title: 'Explorar sem criar conta',
      contextualMessage: 'Navegação pública disponível sem necessidade de registo.',
      primaryActionLabel: 'Continuar a explorar',
      secondaryActionLabel: 'Entrar ou criar conta',
    };
  }

  if (action === 'save_favorite') {
    if (!isAuthenticated || !isPhoneVerified) {
      return {
        allowed: false,
        action,
        requiresAuth: !isAuthenticated,
        requiresPhoneVerification: true,
        requiresTermsConsent: true,
        requiresProgressiveProfileFields: false,
        missingFields: ['Número de telefone confirmado por SMS'],
        title: 'Guardar nos favoritos',
        contextualMessage: 'Para guardar os teus favoritos, confirma o teu número de telefone.',
        primaryActionLabel: 'Entrar ou criar conta',
        secondaryActionLabel: 'Explorar sem criar conta',
      };
    }
    return {
      allowed: true,
      action,
      requiresAuth: false,
      requiresPhoneVerification: false,
      requiresTermsConsent: false,
      requiresProgressiveProfileFields: false,
      missingFields: [],
      title: 'Guardar nos favoritos',
      contextualMessage: 'Conta verificada.',
      primaryActionLabel: 'Guardar favorito',
      secondaryActionLabel: 'Voltar',
    };
  }

  if (action === 'create_professional') {
    if (!isAuthenticated) {
      return {
        allowed: false,
        action,
        requiresAuth: true,
        requiresPhoneVerification: true,
        requiresTermsConsent: true,
        requiresProgressiveProfileFields: true,
        missingFields: ['Conta confirmada por telefone', 'Nome', 'Localização da atividade'],
        title: 'Publicar perfil profissional',
        contextualMessage: 'Para publicar o teu perfil, primeiro precisamos de confirmar a tua conta.',
        primaryActionLabel: 'Entrar ou criar conta',
        secondaryActionLabel: 'Explorar sem criar conta',
      };
    }

    const missingProfFields: string[] = [];
    if (!fullNameCompleted) missingProfFields.push('Nome completo ou profissional');
    if (!locationCompleted) missingProfFields.push('Localização da atividade (Província / Distrito / Bairro)');

    if (missingProfFields.length > 0) {
      return {
        allowed: true,
        action,
        requiresAuth: false,
        requiresPhoneVerification: !isPhoneVerified,
        requiresTermsConsent: false,
        requiresProgressiveProfileFields: true,
        missingFields: missingProfFields,
        title: 'Informação necessária para o perfil profissional',
        contextualMessage:
          'Para criares o teu perfil profissional, precisamos do teu nome e da localização da tua atividade.',
        primaryActionLabel: 'Preencher agora',
        secondaryActionLabel: 'Voltar a navegar',
      };
    }

    return {
      allowed: true,
      action,
      requiresAuth: false,
      requiresPhoneVerification: false,
      requiresTermsConsent: false,
      requiresProgressiveProfileFields: false,
      missingFields: [],
      title: 'Publicar perfil profissional',
      contextualMessage: 'Dados base prontos para criar o teu perfil profissional.',
      primaryActionLabel: 'Continuar',
      secondaryActionLabel: 'Voltar',
    };
  }

  if (action === 'create_company') {
    if (!isAuthenticated) {
      return {
        allowed: false,
        action,
        requiresAuth: true,
        requiresPhoneVerification: true,
        requiresTermsConsent: true,
        requiresProgressiveProfileFields: true,
        missingFields: ['Conta confirmada', 'Dados da empresa', 'Documentos empresariais'],
        title: 'Registar empresa ou instituição',
        contextualMessage: 'Para publicar o teu perfil, primeiro precisamos de confirmar a tua conta.',
        primaryActionLabel: 'Entrar ou criar conta',
        secondaryActionLabel: 'Explorar sem criar conta',
      };
    }

    return {
      allowed: true,
      action,
      requiresAuth: false,
      requiresPhoneVerification: false,
      requiresTermsConsent: false,
      requiresProgressiveProfileFields: true,
      missingFields: ['Denominação da empresa', 'Categoria empresarial', 'Localização e contactos'],
      title: 'Registar empresa ou instituição',
      contextualMessage:
        'Para registares a tua empresa, preenche apenas os dados e documentos específicos da atividade empresarial.',
      primaryActionLabel: 'Preencher agora',
      secondaryActionLabel: 'Voltar a navegar',
    };
  }

  if (action === 'admin_panel') {
    if (!isAuthenticated || !isAdmin) {
      return {
        allowed: false,
        action,
        requiresAuth: !isAuthenticated,
        requiresPhoneVerification: false,
        requiresTermsConsent: false,
        requiresProgressiveProfileFields: false,
        missingFields: ['Credenciais de Administrador'],
        title: 'Acesso Restrito à Administração',
        contextualMessage: 'Esta área é exclusiva para administradores autorizados da MozFácil.',
        primaryActionLabel: 'Voltar a explorar',
        secondaryActionLabel: 'Fechar',
      };
    }
    return {
      allowed: true,
      action,
      requiresAuth: false,
      requiresPhoneVerification: false,
      requiresTermsConsent: false,
      requiresProgressiveProfileFields: false,
      missingFields: [],
      title: 'Painel Administrativo',
      contextualMessage: 'Acesso administrativo autorizado.',
      primaryActionLabel: 'Abrir Painel',
      secondaryActionLabel: 'Voltar',
    };
  }

  // Default for 'unlock_contact', 'customer_line', 'create_public_place'
  if (!isAuthenticated || !isTermsAccepted) {
    return {
      allowed: false,
      action,
      requiresAuth: !isAuthenticated,
      requiresPhoneVerification: true,
      requiresTermsConsent: !isTermsAccepted,
      requiresProgressiveProfileFields: false,
      missingFields: ['Número de telefone (+258)', 'Aceitação dos Termos e Política de Privacidade'],
      title: 'Confirmação de conta necessária',
      contextualMessage: 'Para continuar com esta operação, entra ou cria uma conta.',
      primaryActionLabel: 'Entrar ou criar conta',
      secondaryActionLabel: 'Explorar sem criar conta',
    };
  }

  return {
    allowed: true,
    action,
    requiresAuth: false,
    requiresPhoneVerification: false,
    requiresTermsConsent: false,
    requiresProgressiveProfileFields: false,
    missingFields: [],
    title: 'Operação autorizada',
    contextualMessage: 'Conta pronta para continuar.',
    primaryActionLabel: 'Continuar',
    secondaryActionLabel: 'Voltar',
  };
}

/**
 * Pure validator enforcing the MozFácil core rule for Professional / Employee profiles:
 * - "Cadastro simples não é cadastro incompleto da atividade."
 * - 'draft' allows progressive saving with partial fields (requires displayName >= 2).
 * - 'published' / 'pending_review' strictly requires displayName, photoUrl, primaryCategoryId/Name,
 *   phone, province, district, neighborhood, and responsibleName for service_provider.
 */
export function validateProfessionalActivityRequirements(payload: {
  profileType?: string;
  displayName?: string;
  responsibleName?: string;
  photoUrl?: string;
  primaryCategoryId?: string;
  primaryCategoryName?: string;
  phone?: string;
  province?: string;
  district?: string;
  neighborhood?: string;
  publicationStatus?: string;
}): { valid: boolean; missingFields: string[]; error?: string } {
  const missingFields: string[] = [];

  if (!payload.displayName || payload.displayName.trim().length < 2) {
    missingFields.push('Nome profissional ou comercial');
  }
  if (!payload.photoUrl || payload.photoUrl.trim().length < 50) {
    missingFields.push('Fotografia do profissional / serviço');
  }
  if (
    !payload.primaryCategoryId ||
    payload.primaryCategoryId.trim().length < 2 ||
    !payload.primaryCategoryName ||
    payload.primaryCategoryName.trim().length < 2
  ) {
    missingFields.push('Profissão ou categoria principal');
  }
  if (
    payload.profileType === 'service_provider' &&
    (!payload.responsibleName || payload.responsibleName.trim().length < 2)
  ) {
    missingFields.push('Nome do responsável (Prestador / Oficina)');
  }
  if (!payload.phone || payload.phone.trim().length < 6) {
    missingFields.push('Contacto telefónico');
  }
  if (
    !payload.province ||
    payload.province.trim().length < 2 ||
    !payload.district ||
    payload.district.trim().length < 2 ||
    !payload.neighborhood ||
    payload.neighborhood.trim().length < 1
  ) {
    missingFields.push('Localização (Província, Distrito e Bairro)');
  }

  if (payload.publicationStatus === 'draft') {
    if (!payload.displayName || payload.displayName.trim().length < 2) {
      return {
        valid: false,
        missingFields,
        error:
          'Para guardar o rascunho profissional, indique pelo menos o nome profissional ou comercial (mín. 2 caracteres).',
      };
    }
    return { valid: true, missingFields };
  }

  if (missingFields.length > 0) {
    return {
      valid: false,
      missingFields,
      error: `Cadastro da atividade profissional incompleto para publicação. Preencha os dados obrigatórios: ${missingFields.join(', ')}. Pode guardar como rascunho e continuar mais tarde.`,
    };
  }

  return { valid: true, missingFields: [] };
}

/**
 * Pure validator enforcing the MozFácil core rule for Company / Entity profiles:
 * - "A pessoa pode começar a preencher, guardar e regressar. Mas a MozFácil continua a exigir NUIT,
 *   categoria, identificação empresarial e os restantes dados quando esses dados forem necessários."
 * - 'draft' allows progressive saving with partial fields (requires displayName or officialName >= 2;
 *   if NUIT is entered, it must be 9 numeric digits).
 * - 'published' / 'pending_review' strictly requires displayName, officialName, 9-digit NUIT,
 *   primaryCategoryId (!== 'comp_cat_rascunho'), primaryCategoryName, responsibleName, phone,
 *   province, district, and neighborhood.
 */
export function validateCompanyActivityRequirements(payload: {
  displayName?: string;
  officialName?: string;
  nuit?: string;
  primaryCategoryId?: string;
  primaryCategoryName?: string;
  responsibleName?: string;
  phone?: string;
  province?: string;
  district?: string;
  neighborhood?: string;
  publicationStatus?: string;
}): { valid: boolean; missingFields: string[]; error?: string } {
  const missingFields: string[] = [];
  const cleanDisplayName = (payload.displayName || '').trim();
  const cleanOfficialName = (payload.officialName || '').trim();
  const cleanNuit = (payload.nuit || '').trim();
  const cleanCategoryId = (payload.primaryCategoryId || '').trim();
  const cleanCategoryName = (payload.primaryCategoryName || '').trim();
  const cleanResponsibleName = (payload.responsibleName || '').trim();
  const cleanPhone = (payload.phone || '').trim();
  const cleanProvince = (payload.province || '').trim();
  const cleanDistrict = (payload.district || '').trim();
  const cleanNeighborhood = (payload.neighborhood || '').trim();

  if (cleanDisplayName.length < 2 || cleanOfficialName.length < 2) {
    missingFields.push(
      'Identificação empresarial (Nome comercial e Denominação social)'
    );
  }
  if (!/^[0-9]{9}$/.test(cleanNuit)) {
    missingFields.push('NUIT empresarial válido (9 dígitos)');
  }
  if (
    cleanCategoryId.length < 2 ||
    cleanCategoryId === 'comp_cat_rascunho' ||
    cleanCategoryName.length < 2
  ) {
    missingFields.push('Categoria empresarial principal');
  }
  if (cleanResponsibleName.length < 2) {
    missingFields.push('Nome do responsável legal / representante');
  }
  if (cleanPhone.length < 6) {
    missingFields.push('Contacto telefónico oficial da empresa');
  }
  if (
    cleanProvince.length < 2 ||
    cleanDistrict.length < 2 ||
    cleanNeighborhood.length < 1
  ) {
    missingFields.push('Localização completa (Província, Distrito e Bairro)');
  }

  if (payload.publicationStatus === 'draft') {
    if (cleanDisplayName.length < 2 && cleanOfficialName.length < 2) {
      return {
        valid: false,
        missingFields,
        error:
          'Para guardar o rascunho empresarial, indique pelo menos o Nome Comercial ou a Denominação Social (mín. 2 caracteres).',
      };
    }
    if (cleanNuit.length > 0 && !/^[0-9]{9}$/.test(cleanNuit)) {
      return {
        valid: false,
        missingFields,
        error:
          'Se preencher o NUIT no rascunho, deve conter exatamente 9 dígitos numéricos (ou deixe em branco para preencher depois).',
      };
    }
    return { valid: true, missingFields };
  }

  if (missingFields.length > 0) {
    return {
      valid: false,
      missingFields,
      error: `Cadastro empresarial incompleto para publicação. Preencha os dados obrigatórios da atividade: ${missingFields.join(', ')}. Pode guardar o rascunho e regressar mais tarde.`,
    };
  }

  return { valid: true, missingFields: [] };
}

/**
 * Pure validator enforcing the MozFácil core rule for Public Institutions (9 sections):
 * - 'draft' allows saving an institutional draft with at least placeName >= 2.
 * - 'published' strictly requires all mandatory sections (1. Denominação, 2. Categoria,
 *   4. Localização completa, 5. Rua/Avenida, 6. Pontos de Referência).
 */
export function validatePublicPlaceActivityRequirements(payload: {
  placeName?: string;
  placeCategory?: string;
  customCategoryName?: string;
  province?: string;
  district?: string;
  locality?: string;
  neighborhood?: string;
  streetOrAvenue?: string;
  nearestChapaStop?: string;
  nearbyInstitutions?: string;
  secretaryPhone?: string;
  publicationStatus?: string;
}): { valid: boolean; missingFields: string[]; error?: string } {
  const status = payload.publicationStatus || 'published';
  const missingFields: string[] = [];
  const cleanName = (payload.placeName || '').trim();
  const cleanProvince = (payload.province || '').trim();
  const cleanDistrict = (payload.district || '').trim();
  const cleanLocality = (payload.locality || '').trim();
  const cleanNeighborhood = (payload.neighborhood || '').trim();
  const cleanStreet = (payload.streetOrAvenue || '').trim();
  const cleanChapaStop = (payload.nearestChapaStop || '').trim();
  const cleanNearby = (payload.nearbyInstitutions || '').trim();
  const cleanSecretaryPhone = (payload.secretaryPhone || '').trim();

  if (cleanName.length < 2) {
    missingFields.push('1. Denominação oficial da instituição');
  }
  if (!payload.placeCategory) {
    missingFields.push('2. Categoria da instituição pública');
  } else if (
    payload.placeCategory === 'outro' &&
    (!payload.customCategoryName || payload.customCategoryName.trim().length < 2)
  ) {
    missingFields.push('2. Especificação da categoria (Outro)');
  }
  if (cleanProvince.length < 2) {
    missingFields.push('4. Província');
  }
  if (cleanDistrict.length < 2) {
    missingFields.push('4. Distrito');
  }
  if (cleanLocality.length < 1) {
    missingFields.push('4. Localidade');
  }
  if (cleanNeighborhood.length < 1) {
    missingFields.push('4. Bairro');
  }
  if (cleanStreet.length < 2) {
    missingFields.push('5. Rua / Avenida (ou "Rua sem nome")');
  }
  if (cleanChapaStop.length < 1) {
    missingFields.push('6. Paragem de chapa mais próxima');
  }
  if (cleanNearby.length < 1) {
    missingFields.push('6. Instituições ou pontos próximos');
  }

  if (cleanSecretaryPhone.length > 0 && !/^[0-9+\-\s()]{6,40}$/.test(cleanSecretaryPhone)) {
    return {
      valid: false,
      missingFields,
      error:
        '7. Contactos da Secretaria: Indique um número de telefone válido ou deixe em branco.',
    };
  }

  if (status === 'draft') {
    if (cleanName.length < 2) {
      return {
        valid: false,
        missingFields,
        error:
          'Para guardar o rascunho da instituição pública, indique pelo menos a 1. Denominação (mín. 2 caracteres).',
      };
    }
    return { valid: true, missingFields };
  }

  if (missingFields.length > 0) {
    return {
      valid: false,
      missingFields,
      error: `Cadastro institucional incompleto para publicação: ${missingFields.join(', ')}. Pode guardar o rascunho e continuar mais tarde.`,
    };
  }

  return { valid: true, missingFields: [] };
}
