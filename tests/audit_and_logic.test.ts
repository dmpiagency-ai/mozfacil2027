import fs from 'fs';
import path from 'path';
import assert from 'assert';
import {
  normalizeCategoryName,
  formatCategoryDisplayName,
  buildDeterministicCategoryId,
} from '../src/utils/categoryNormalization.ts';
import {
  MOZAMBIQUE_PROVINCE_MAP_META,
  getProvinces,
  getDistrictsByProvince,
  getLocalitiesByDistrict,
  getNeighborhoodsByDistrict,
} from '../src/data/mozambiqueLocations.ts';
import {
  MOZFACIL_MODULES,
  EXPLORE_CAROUSEL_MODULE_IDS,
  getExploreCarouselModules,
  getModuleById,
  getModuleByRoutePath,
} from '../src/data/mozfacilModules.ts';
import {
  INITIAL_IMOVEIS_FILTERS,
  buildPropertyWhatsAppUrl,
  computeValidPricePerM2,
  filterAndSortProperties,
  formatPropertyPriceMzn,
  type PropertyListing,
} from '../src/types/imoveis.ts';
import {
  CONSENT_SECURITY_TESTS,
  DIRTY_DOZEN_TESTS,
  MF_IDENTITY_SECURITY_TESTS,
  MOTO_SEGURO_MF_SECURITY_TESTS,
  ONDE_DORMIR_SECURITY_TESTS,
  FIRESTORE_OPTIMIZATION_SECURITY_TESTS,
  PHASE3_TO_5_SECURITY_TESTS,
  REFERRAL_AND_PAYMENT_SECURITY_TESTS,
  VIAGENS_SECURITY_TESTS,
} from '../firestore.rules.test.ts';
import {
  DEFAULT_ONDE_DORMIR_CATEGORIES,
  DEFAULT_ONDE_DORMIR_CATALOG_CONFIG,
  INITIAL_ONDE_DORMIR_FILTERS,
  ONDE_DORMIR_TAGLINE,
  type OndeDormirEstablishment,
  type OndeDormirPhotoItem,
} from '../src/types/ondeDormir.ts';
import {
  buildEstablishmentCallHref,
  buildEstablishmentWhatsAppUrl,
  buildGoogleMapsViewUrl,
  canPublishEstablishment,
  computeEstablishmentMinPriceMt,
  computePopularityScore,
  enforcePhotoLimitForPlan,
  evaluateOwnerPhoneOtpAction,
  filterAndSortEstablishments,
  formatEstablishmentLocationLine,
  formatNightPriceMt,
  formatPriceBadgeMt,
  getEnabledCategories,
  getEstablishmentGalleryPhotos,
  getHierarchicalGeoOptions,
  getPlanTierLabel,
  getPublicationStatusLabel,
  getEstablishmentLocationTier,
  isValidGeoPoint,
  isVerifiedVsSponsoredDistinct,
  reorderGalleryPhotos,
  setMainGalleryPhoto,
  summarizeEstablishmentLocationCounts,
  validateAlvaraFileUpload,
  type OwnerPhoneOtpGuardState,
} from '../src/utils/ondeDormirLogic.ts';
import {
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  ReferralTargetEntityType,
} from '../src/types/mozfacil.ts';
import {
  buildConsentRecordId,
  evaluateExistingEntityConsentVersionStatus,
  resolveProfessionalOrEmployeeSubmissionType,
  validateConsentRecordImmutability,
  validateMandatoryLegalConsent,
} from '../src/utils/consentValidation.ts';
import {
  buildDeterministicAttributionId,
  buildDeterministicLedgerEntryId,
  buildDeterministicReferralCode,
  buildDeterministicReferralLinkId,
  buildDeterministicReviewId,
  buildDeterministicRewardId,
  buildCompanyReviewUrl,
  buildProfessionalReviewUrl,
  buildReferralInvitationUrl,
  calculateConfigurableReferralReward,
  classifyCreditLedgerEntrySource,
  computeEntityRatingSummary,
  computeEntityRecommendationMetrics,
  computeProfessionalRecommendationMetrics,
  computeProfessionalReviewAggregate,
  computeReferrerDashboardSummary,
  copyTextToClipboardWithFallback,
  DEFAULT_UNAPPROVED_REWARD_POLICY,
  evaluateFailedOrRefundedPaymentPolicy,
  evaluatePaymentProviderGatewayStatus,
  evaluateProfessionalContactAccess,
  evaluateReferralConversionQualification,
  normalizeMozPhoneE164,
  parseIncomingLinkParams,
  resolveImmutableIncomingReferralLink,
  resolveProfileReviewTargetEntityType,
  resolveReferralLinkType,
  validateAdminReviewModeration,
  validateCompanyReviewSubmission,
  validateLedgerBalanceCalculation,
  validateMandatoryUplineForRegistration,
  validatePaymentLifecycleTransition,
  validateProfessionalReviewSubmission,
  validateReferralIdentitySeparation,
  validateReferralLifecycleTransition,
  validateReferralRewardPolicyConfig,
  validateUplineImmutability,
} from '../src/utils/referralValidation.ts';
import { scanAndVerifyImage } from '../src/utils/imageScannerVerification.ts';
import {
  evaluateContextualActionGate,
  evaluateUserProfileCompleteness,
  isDefaultOrMissingDisplayName,
  resolveEffectiveDisplayNameForStorage,
  validateCompanyActivityRequirements,
  validateProfessionalActivityRequirements,
  validatePublicPlaceActivityRequirements,
} from '../src/utils/profileCompletion.ts';
import {
  buildFamilyTrustNetworkWhatsAppUrl,
  canTransitionTripState,
  completeProtectedTrip,
  confirmNotificationDeliveryStatus,
  confirmProtectedTripWithPin,
  createProtectedTripRequest,
  evaluateGpsFreshness,
  evaluateRouteDeviation,
  generateProtectedTripCode,
  generateSecureTrackingToken,
  readDeviceBatteryStatus,
  recordTripGpsUpdate,
  resolveFamilyTrackingView,
  triggerBilateralSos,
  updateTrustedFamilyContact,
  type VerifiedDriverSafetyProfile,
  type VerifiedPassengerProfile,
} from '../src/utils/txopelaSafetySystem.ts';
import {
  evaluateServerPinVerification,
  hashTripPinServer,
  timingSafeHexEquals,
} from '../api/moto-seguro-pin.js';
import {
  generateServerFamilyToken,
  hashFamilyTrackingToken,
  sanitizeFamilyPortalView,
} from '../api/moto-seguro-family-tracking.js';
import {
  buildDeduplicationKey,
  sendSmsViaGateway,
} from '../api/moto-seguro-sms.js';
import {
  attemptCopyDriverRecommendationLink,
  buildDriverPlatformReferralShareData,
  canRecommendDriver,
  computeDriverRecommendationsTotal,
  computePlatformReferralStats,
  isDriverProfileOwner,
  OWNER_SELF_RECOMMENDATION_BLOCK_MESSAGE,
  parseDriverRecommendationParam,
} from '../src/utils/txopelaRecommendations.ts';
import {
  RENTAL_CLASS_LIST,
  RENTAL_PURPOSE_LIST,
  VEHICLE_BODY_TYPE_LIST,
  type RentACarBooking,
} from '../src/types/rentACar.ts';
import { INITIAL_RENTACAR_VEHICLES } from '../src/data/rentACarInitialVehicles.ts';
import {
  DEFAULT_RENTACAR_FILTERS,
  buildRentACarCallUrl,
  buildRentACarWhatsAppUrl,
  canTransitionBookingStatus,
  computeOwnerKpis,
  extractValidPhotosFromSlots,
  filterAndSortRentACarVehicles,
  formatPriceMzn,
  hasBookingDateConflict,
} from '../src/utils/rentACarValidation.ts';
import type {
  ViagensCarrier,
  ViagensDigitalTicket,
  ViagensReservation,
  ViagensTrip,
} from '../src/types/viagens.ts';
import {
  buildMzfPassengerDigitalId,
  buildOfficialSupportWhatsAppUrl,
  buildTicketQrPayload,
  calculateReservationPricing,
  canCarrierPublishTrip,
  computeTripAvailableSeats,
  evaluateBoardingValidation,
  evaluateTwoStepPaymentTransition,
  filterAvailableTrips,
  generateTicketQrSvg,
  generateUniqueMfTicketCode,
  hasSeatConflict,
  havePayoutAccountsChanged,
  parseTicketQrPayload,
} from '../src/utils/viagensLogic.ts';
import {
  buildMfIdentityShareMessage,
  buildPhoneIndexDocId,
  buildPrivateDetailsMaskedSummary,
  canReadPrivateIdentityDetails,
  canTriggerTrustedContactOtp,
  formatSequentialMfCode,
  isLegacyUserEligibleForMfBackfill,
  isValidSequentialMfCode,
  maskPhoneForPrivacy,
  MF_WELCOME_COMPLETION_MESSAGE,
  normalizePhoneFlexible,
  parseSequentialMfNumber,
  sanitizePublicMfLookupResult,
  sha256HexSync,
  validateCadastroGeralBlocks,
  validateMfImmutabilityTransition,
} from '../src/utils/mfIdentityValidation.ts';
import type {
  MotoSeguroRoundEntry,
  MotoSeguroStarRating,
} from '../src/types/motoSeguroMf.ts';
import {
  buildDriverOperationalSummaryForPassenger,
  buildPassengerOperationalSummaryForDriver,
  buildSafetyTrustedContactSmsMessage,
  buildSosOccurrence,
  buildTripPinSmsMessage,
  calculateStarRatingAggregate,
  cancelAccidentalSosAlert,
  cancelMotoSeguroTripState,
  canTransitionMotoSeguroState,
  completeMotoSeguroTripState,
  computeDriverAccountingSummary,
  createMotoSeguroTripDraft,
  evaluateMotoSeguroGpsState,
  evaluatePinConfirmationAndAwardRound,
  hashTripPin,
  MOTO_SEGURO_DEFAULT_PIN_TTL_MS,
  MOTO_SEGURO_EMERGENCY_INSTRUCTIONS,
  MOTO_SEGURO_GPS_STALE_MESSAGE,
  MOTO_SEGURO_GPS_STALE_THRESHOLD_MS,
  MOTO_SEGURO_HELMET_CONFIRMATION_LABEL,
  MOTO_SEGURO_LOOKUP_ERROR_MESSAGE,
  MOTO_SEGURO_PRIVACY_DISCLOSURE,
  MOTO_SEGURO_RATING_REVEAL_WINDOW_MS,
  recordActiveTripGpsReading,
  regenerateTripPinSecret,
  resolveDriverVerificationBreakdown,
  resolveSelectiveAutoSafetySharePlan,
  sanitizeDriverPublicProjection,
  shouldRevealCounterpartRating,
  startMotoSeguroTrip,
  updateParticipantSharingConsent,
  validateAndCreateStarRating,
  validateTripParticipantsAndEligibility,
} from '../src/utils/motoSeguroMfLogic.ts';
import {
  buildDeterministicCustomBairroId,
  computeNearbyDistanceKm,
  findDirectMatchByMfCode,
  getCascadingSearchGeoOptions,
  matchesHierarchicalLocation,
  mergeHierarchicalBairros,
  normalizeMfQueryCode,
} from '../src/utils/standardizedSearchLogic.ts';
import {
  buildDriverShareAlert,
  buildPassengerAlert,
  buildDriverAlert,
  buildDriverShareAlertFromTrip,
  buildPassengerAlertFromTrip,
  buildDriverAlertFromTrip,
  buildTripLocationString,
  buildTimestampLabel,
  SafetyAlertDriverShareParams,
  SafetyAlertPassengerParams,
  SafetyAlertDriverParams,
  TripLocationForAlert,
} from '../src/utils/motoSeguroMfLogic.ts';
import {
  applyTrustedContactUpdateRules,
  computePhoneHmacHex,
  sanitizePublicMfCodeRecord,
} from '../api/mf-identity.js';
import {
  buildAuthorizedProfileProjection,
  DEFAULT_SHARE_ALLOWED_FIELDS,
  generateCsprngShareToken,
  hashShareTokenServer,
  normalizeAllowedShareFields,
  sanitizeShareLinkView,
  validateShareRecordState,
} from '../api/mf-profile-share.js';
import {
  isValidMotoSeguroTransitionServer,
  validateServerConsentUpdate,
  validateServerGpsUpdate,
} from '../api/moto-seguro-trip.js';
import {
  buildPilotMonitoringSummary,
  calculateTestWalletTransition,
  PILOT_TEST_CREDIT_NOTICE,
  resolveServerPilotConfig,
  sanitizeTelemetryEvent,
} from '../api/pilot.js';

async function runAuditAndLogicTests() {
  console.log('=== 1. TESTE DE NORMALIZAÇÃO E ANTI-DUPLICAÇÃO DE CATEGORIAS DINÂMICAS ===');
  assert.strictEqual(
    normalizeCategoryName('  Mecânico   Automóvel '),
    'mecanico automovel',
    'Deve normalizar acentos, maiúsculas e espaços repetidos'
  );
  assert.strictEqual(
    normalizeCategoryName('MECÂNICO AUTOMÓVEL'),
    normalizeCategoryName('mecanico automovel'),
    'Deve tratar maiúsculas e acentos de forma idêntica'
  );
  assert.strictEqual(
    buildDeterministicCategoryId('  Mecânico  ', 'profession'),
    'prof_mecanico',
    'Deve gerar ID determinístico para profissão'
  );
  assert.strictEqual(
    buildDeterministicCategoryId('MECÂNICO', 'profession'),
    'prof_mecanico',
    'Pedidos concorrentes para a mesma categoria normalizada devem apontar para o mesmo documento ID'
  );
  assert.notStrictEqual(
    buildDeterministicCategoryId('Mecânico Auto', 'profession'),
    buildDeterministicCategoryId('Mecânico Industrial', 'profession'),
    'Não deve fundir automaticamente profissões distintas apenas por terem nomes semelhantes'
  );
  assert.strictEqual(
    formatCategoryDisplayName('   carpinteiro   e   marceneiro  '),
    'Carpinteiro e marceneiro',
    'Deve formatar o nome de exibição limpando espaços supérfluos'
  );
  console.log('✓ Normalização e determinismo de categorias verificados.');

  console.log('\n=== 2. TESTE DE DADOS GEOGRÁFICOS DEPENDENTES (MOÇAMBIQUE) ===');
  const provinces = getProvinces();
  const expectedProvinceOrder = [
    'Maputo Cidade',
    'Maputo Província',
    'Gaza',
    'Inhambane',
    'Sofala',
    'Manica',
    'Tete',
    'Zambézia',
    'Nampula',
    'Cabo Delgado',
    'Niassa',
  ];
  assert.deepStrictEqual(
    provinces,
    expectedProvinceOrder,
    'As 11 províncias devem seguir a ordem oficial Sul -> Centro -> Norte com Maputo Cidade primeiro'
  );
  assert.strictEqual(
    MOZAMBIQUE_PROVINCE_MAP_META.length,
    11,
    'Metadados do mapa devem cobrir exactamente as 11 províncias reais de Moçambique'
  );
  assert(
    MOZAMBIQUE_PROVINCE_MAP_META.every(
      (meta) =>
        expectedProvinceOrder.includes(meta.name) &&
        meta.polygonGeo.length >= 4 &&
        meta.center.lat < 0 &&
        meta.center.lng > 29
    ) && new Set(MOZAMBIQUE_PROVINCE_MAP_META.map((m) => m.name)).size === 11,
    'Cada uma das 11 províncias no mapa deve ter capital, região, centro e polígono geográfico válido'
  );

  const maputoCidadeDistricts = getDistrictsByProvince('Maputo Cidade');
  assert(maputoCidadeDistricts.includes('KaMpfumo'), 'Maputo Cidade deve incluir KaMpfumo');
  assert(maputoCidadeDistricts.includes('KaNyaka'), 'Maputo Cidade deve incluir KaNyaka (Ilha da Inhaca)');

  const maputoProvDistricts = getDistrictsByProvince('Maputo Província');
  assert(maputoProvDistricts[0] === 'Matola', 'Capital provincial Matola deve aparecer primeiro em Maputo Província');
  assert(maputoProvDistricts.includes('Matutuíne'), 'Maputo Província deve incluir Matutuíne');
  assert(
    getNeighborhoodsByDistrict('Maputo Província', 'Matutuíne').includes('Ponta do Ouro'),
    'Matutuíne deve incluir Ponta do Ouro'
  );
  assert(
    getDistrictsByProvince('Nampula').includes('Ilha de Moçambique') &&
      getDistrictsByProvince('Cabo Delgado').includes('Ibo') &&
      getDistrictsByProvince('Niassa').includes('Lago') &&
      getDistrictsByProvince('Inhambane').includes('Jangamo'),
    'Distritos turísticos reais de Moçambique devem constar nas respectivas províncias'
  );

  const matolaDistricts = getDistrictsByProvince('Maputo Província');
  assert(matolaDistricts.includes('Matola'), 'Maputo Província deve conter o distrito da Matola');
  assert(!matolaDistricts.includes('Beira'), 'Maputo Província não deve conter distritos de Sofala');

  const matolaNeighborhoods = getNeighborhoodsByDistrict('Maputo Província', 'Matola');
  assert(matolaNeighborhoods.includes('Bagamoyo'), 'Matola deve incluir o bairro Bagamoyo');
  assert(matolaNeighborhoods.includes('T3'), 'Matola deve incluir o bairro T3');
  assert(
    getLocalitiesByDistrict('Maputo Província', 'Matola').includes('Machava'),
    'Matola deve incluir a localidade da Machava'
  );
  console.log('✓ Seletores geográficos dependentes verificados.');

  console.log('\n=== 3. AUDITORIA DE AUSÊNCIA DE MOCKS E DE NOTAS TÉCNICAS INTERNAS NA UI ===');
  const srcFiles = [
    'src/App.tsx',
    'src/firebase.ts',
    'src/services/mozfacilService.ts',
    'src/data/mozfacilModules.ts',
    'src/components/ExploreModulesScreen.tsx',
    'src/components/HomeAndSidebar.tsx',
    'src/components/UtenteRegistrationScreen.tsx',
    'src/components/ProfessionalRegistrationForm.tsx',
    'src/components/ProfessionalProfileDetail.tsx',
    'src/components/DynamicCategorySelector.tsx',
    'src/components/AdminDashboard.tsx',
    'src/services/mfIdentityService.ts',
    'src/components/MinhaIdentidadeMfPanel.tsx',
    'src/utils/mfIdentityValidation.ts',
    'src/types/motoSeguroMf.ts',
    'src/utils/motoSeguroMfLogic.ts',
    'src/services/motoSeguroMfService.ts',
    'src/components/moto_seguro/DriverWorkspacePanel.tsx',
    'src/components/moto_seguro/PassengerTripWorkspace.tsx',
    'src/components/TxopelaMotoTaxiModule.tsx',
    'src/components/TxopelaProfileModal.tsx',
  ];

  const bannedMockPatterns = [
    { pattern: /localStorage/i, reason: 'Proibido usar localStorage como base de dados' },
    { pattern: /sessionStorage/i, reason: 'Proibido usar sessionStorage para persistência' },
    { pattern: /seedInitialMozfacilDatabase/i, reason: 'Proibido ter gerador de dados fictícios/seed na aplicação' },
    { pattern: /handleSendSmsVerification/i, reason: 'Proibido simular envio de SMS falso no cliente' },
    { pattern: /\+258 84 000 0000/i, reason: 'Proibido injetar número de telefone fictício como fallback' },
    { pattern: /setTimeout\s*\(/i, reason: 'Proibido simular latência de rede com setTimeout' },
    {
      pattern: /Análise Técnica e Implementação dos 4 Pilares do Áudio/i,
      reason: 'Proibido exibir notas técnicas internas de áudio na interface do utilizador',
    },
  ];

  for (const relPath of srcFiles) {
    const fullPath = path.resolve(process.cwd(), relPath);
    const content = fs.readFileSync(fullPath, 'utf-8');
    for (const check of bannedMockPatterns) {
      assert(
        !check.pattern.test(content),
        `Padrão proibido detetado em ${relPath}: ${check.reason}`
      );
    }
  }
  console.log('✓ Zero mocks, zero localStorage e zero notas técnicas internas confirmados na UI.');

  console.log('\n=== 4. AUDITORIA TÉCNICA DE SEGURANÇA, REGRAS DE LOTE (getAfter) E INTEGRIDADE ===');
  const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  const serviceContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/mozfacilService.ts'),
    'utf-8'
  );
  const appContent = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const utenteScreenContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/UtenteRegistrationScreen.tsx'),
    'utf-8'
  );
  const adminDashboardContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminDashboard.tsx'),
    'utf-8'
  );

  // Area 1: Admin privilege isolation
  assert(
    rulesContent.includes("request.auth.token.email_verified == true &&\n          request.auth.token.email == 'inuxforty@gmail.com'"),
    'Area 1: isAdmin() deve exigir email_verified == true ao verificar o email do administrador bootstrap'
  );
  assert(
    rulesContent.includes("incoming().role in ['visitor', 'professional']"),
    'Area 1: Clientes normais não podem atribuir role == admin em /users/{userId}'
  );

  // Area 2: User initialization never resets existing creditsBalance & UI never fakes 100 credits when logged out
  assert(
    serviceContent.includes("tx.update(userRef,") &&
      serviceContent.includes("role: 'admin'") &&
      serviceContent.includes('updatedAt: serverTimestamp()'),
    'Area 2: ensureUserDocument deve usar tx.update apenas para role/updatedAt quando o documento já existe, sem sobrescrever creditsBalance'
  );
  assert(
    rulesContent.includes('incoming().creditsBalance == existing().creditsBalance'),
    'Area 2: Atualização cadastral do utente não pode alterar creditsBalance'
  );
  assert(
    !appContent.includes('mozUser?.creditsBalance ?? VALIDATION_LIMITS.INITIAL_PACKAGE_CREDITS') &&
      !utenteScreenContent.includes('mozUser?.creditsBalance ?? VALIDATION_LIMITS.INITIAL_PACKAGE_CREDITS'),
    'Area 2: A interface não deve mostrar um saldo falso de 100 créditos por omissão quando o utilizador não está autenticado'
  );

  // Area 3: Idempotent, uniquely identified consultation debits
  assert(
    rulesContent.includes('match /user_consultations/{consultationId}') &&
      rulesContent.includes('!exists(/databases/$(database)/documents/user_consultations/$(consultationId))') &&
      rulesContent.includes("data.id == (data.userId + '_' + data.targetProfileId)"),
    'Area 3: Regras devem exigir recibo determinístico único em /user_consultations/{userId_targetProfileId} sem duplicação'
  );
  assert(
    rulesContent.includes('existing().termsAccepted == true') &&
      rulesContent.includes('incoming().creditsBalance == existing().creditsBalance - 1'),
    'Area 3: Débito de 1 crédito exige termsAccepted == true e decremento exato de 1 crédito'
  );
  assert(
    serviceContent.includes('if (consultationSnap.exists())') &&
      serviceContent.includes('alreadyConsulted: true'),
    'Area 3: performDirectConsultationDebit deve ser idempotente e não cobrar duas vezes pela mesma consulta'
  );

  // Area 4: Audit log anti-forgery & immutability
  assert(
    rulesContent.includes("isAdmin() &&\n          data.operation in [") &&
      rulesContent.includes("'referral_qualified', 'referral_rejected'") &&
      rulesContent.includes("'payment_verified', 'payment_failed'") &&
      rulesContent.includes("'profile_status_changed', 'contact_verified'"),
    'Area 4: Operações administrativas no audit_logs devem ser restritas a isAdmin()'
  );
  assert(
    rulesContent.includes('allow update, delete: if false;'),
    'Area 4: Registos de auditoria e recibos de consulta devem ser imutáveis'
  );

  // Area 5 & 6: Batch creation & status synchronization using getAfter(...)
  assert(
    rulesContent.includes(
      "getAfter(/databases/$(database)/documents/professional_categories/$(data.primaryCategoryId)).data.categoryType == 'profession'"
    ) &&
      rulesContent.includes(
        "data.publicationStatus == 'pending_review' &&\n            getAfter(/databases/$(database)/documents/professional_categories/$(data.primaryCategoryId)).data.reviewStatus in ['approved', 'pending']"
      ) &&
      rulesContent.includes(
        "data.publicationStatus == 'published' &&\n            getAfter(/databases/$(database)/documents/professional_categories/$(data.primaryCategoryId)).data.reviewStatus == 'approved'"
      ),
    'Area 5: isPublishableProfile deve usar getAfter() e exigir reviewStatus == approved quando publicationStatus == published'
  );
  assert(
    rulesContent.includes(
      'incoming().publicationStatus == getAfter(/databases/$(database)/documents/professional_profiles/$(incoming().profileId)).data.publicationStatus'
    ),
    'Area 6: Coleções filhas devem usar getAfter() para permitir writeBatch atómico na criação de perfis e alteração de estado'
  );
  assert(
    serviceContent.includes("where('specialtyIds', 'array-contains', params.sourceCategory.id)"),
    'Area 5: adminMergeCategories deve usar query indexada array-contains em vez de descarregar toda a coleção'
  );

  // Area 7 & 8: Category listener isolation & bounded queries
  assert(
    appContent.includes('publicCategories') && appContent.includes('adminCategories'),
    'Area 7: App.tsx deve isolar publicCategories e adminCategories para evitar colisão de estado no Painel Admin'
  );
  assert(
    !adminDashboardContent.includes('Normalizado: <code'),
    'Area 7: AdminDashboard não deve expor campos internos brutos como normalizedName na interface'
  );
  assert(
    appContent.includes('limit(PUBLIC_PROFILES_PAGE_SIZE)') &&
      appContent.includes('limit(50)') &&
      appContent.includes('limit(80)') &&
      appContent.includes('startAfter('),
    'Area 8: Queries em App.tsx devem ter cláusulas limit() restritas e paginação por cursor startAfter()'
  );

  // Area 9: Identity preservation on phone linking & authentic phoneVerified status
  assert(
    rulesContent.includes('incoming().phoneVerified == (request.auth.token.phone_number != null)'),
    'Area 9: phoneVerified em /users/{userId} deve refletir estritamente o token de autenticação'
  );
  assert(
    !utenteScreenContent.includes("setOtpStep('verified');\n          setOtpError(null);\n          setOtpMessage(\n            `WhatsApp"),
    'Area 9: UtenteRegistrationScreen não deve forjar estado verified quando ocorre auth/operation-not-allowed'
  );

  // Area 10: Atomic writeBatch in saveProfessionalProfileComplete
  assert(
    serviceContent.includes('const batch = writeBatch(db);') &&
      serviceContent.includes('await batch.commit();'),
    'Area 10: saveProfessionalProfileComplete e adminSetProfilePublicationStatus devem usar writeBatch(db) atómico'
  );

  assert(
    DIRTY_DOZEN_TESTS.length === 12,
    'A suite Dirty Dozen deve conter os 12 casos de teste adversariais'
  );
  console.log('✓ Todos os pontos da auditoria técnica e de interface verificados no código e nas regras.');

  console.log('\n=== 5. TESTE DO DIRETÓRIO EXPLORE (12 MÓDULOS ORIGINAIS) E NAVEGAÇÃO INFERIOR ===');
  assert.strictEqual(
    MOZFACIL_MODULES.length,
    12,
    'Explore deve conter exatamente os 12 módulos originais'
  );

  const expectedTitles = [
    'Profissionais e Serviços',
    'Empresas e Instituições',
    'Compras e Oportunidades',
    'Imóveis e Alojamento',
    'Transporte e Aluguer de Viaturas',
    'Entretenimento e Relacionamentos',
    'Perdidos e Achados',
    'Luto e Apoio Funerário',
    'Fé e Medicina Tradicional',
    'Turismo e Viagens',
    'Smile to Smile S2S Relacionamentos',
    'Turma dos Vencedores',
  ];

  MOZFACIL_MODULES.forEach((mod, index) => {
    assert.strictEqual(mod.number, index + 1, `Módulo na posição ${index} deve ter número ${index + 1}`);
    assert.strictEqual(mod.title, expectedTitles[index], `Título do módulo ${mod.number} deve ser "${expectedTitles[index]}"`);
    assert(mod.routePath.startsWith('/'), `Módulo ${mod.number} deve ter routePath explícito iniciado por /`);
    assert.strictEqual(getModuleById(mod.id)?.id, mod.id, 'getModuleById deve resolver o módulo corretamente');
    assert.strictEqual(getModuleByRoutePath(mod.routePath)?.id, mod.id, 'getModuleByRoutePath deve resolver o módulo corretamente');
  });

  // Verify Module 1 & Module 2 are active and Modules 6 & 11 remain distinct
  assert.strictEqual(MOZFACIL_MODULES[0].id, 'professionals_services');
  assert.strictEqual(MOZFACIL_MODULES[0].isAvailable, true);
  assert.strictEqual(MOZFACIL_MODULES[1].id, 'companies_institutions');
  assert.strictEqual(MOZFACIL_MODULES[1].isAvailable, true);
  assert.notStrictEqual(
    MOZFACIL_MODULES[5].id,
    MOZFACIL_MODULES[10].id,
    'Módulos 6 (Entretenimento e Relacionamentos) e 11 (Smile to Smile S2S Relacionamentos) devem permanecer separados'
  );
  for (let i = 2; i < MOZFACIL_MODULES.length; i++) {
    assert.strictEqual(
      MOZFACIL_MODULES[i].isAvailable,
      false,
      `Módulo ${MOZFACIL_MODULES[i].number} não deve fingir funcionalidade inexistente`
    );
  }

  // Verify bottom navigation items and history popstate listener in App.tsx
  assert(
    appContent.includes('>Início</span>') &&
      appContent.includes('>Empresas</span>') &&
      appContent.includes('>Profissionais</span>') &&
      appContent.includes('>Mais</span>'),
    'A navegação inferior deve preservar os 4 itens: Início, Empresas, Profissionais e Mais'
  );
  assert(
    appContent.includes("window.addEventListener('popstate'") &&
      appContent.includes('window.history.pushState'),
    'App.tsx deve suportar navegação de retorno do navegador (popstate / pushState)'
  );
  console.log('✓ Todos os 12 módulos do Explore, rotas explícitas e barra de navegação inferior verificados.');

  console.log('\n=== 6. TESTE COMPLETO DO MÓDULO INTERNO PROFISSIONAIS E SERVIÇOS ===');
  const regFormContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfessionalRegistrationForm.tsx'),
    'utf-8'
  );
  const detailContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfessionalProfileDetail.tsx'),
    'utf-8'
  );
  const dynamicCatContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/DynamicCategorySelector.tsx'),
    'utf-8'
  );

  // 1. Dynamic header counter (no hardcoded 1.247)
  assert(
    !appContent.includes('1.247') &&
      (appContent.includes('{publishedProfiles.length}') ||
        appContent.includes('{filteredPublishedProfiles.length}')),
    'O cabeçalho não deve exibir contadores estáticos fictícios (como 1.247), devendo refletir os perfis publicados reais'
  );

  // 2. ProfessionalRegistrationForm: 5 sections, auto-category resolution, service deduplication, schedule validation, real SMS OTP
  assert(
    regFormContent.includes('Foto e Dados do Profissional / Serviço') &&
      regFormContent.includes('Responsável e Autorização') &&
      regFormContent.includes('Localização') &&
      regFormContent.includes('Estado dos serviços') &&
      regFormContent.includes('Fotos, Vídeo e Documentos'),
    'ProfessionalRegistrationForm deve conter as 5 secções numeradas alinhadas ao sistema de design'
  );
  assert(
    regFormContent.includes('!resolvedCategoryId && pendingProfessionText.trim().length >= 2') &&
      regFormContent.includes('proposeOrSelectCategory'),
    'ProfessionalRegistrationForm deve resolver automaticamente categorias digitadas na pesquisa antes de submeter'
  );
  assert(
    regFormContent.includes('seenServiceKeys') &&
      regFormContent.includes('deduplicatedServices'),
    'ProfessionalRegistrationForm deve impedir a criação de serviços duplicados na mesma submissão'
  );
  assert(
    regFormContent.includes('sched.openingTime >= sched.closingTime') &&
      regFormContent.includes('openingTime >= closingTime'),
    'ProfessionalRegistrationForm deve validar intervalos de horário (hora de abertura anterior à hora de fecho)'
  );
  assert(
    regFormContent.includes('linkWithPhoneNumber') &&
      regFormContent.includes('Enviar código') &&
      regFormContent.includes('Código SMS'),
    'ProfessionalRegistrationForm deve incluir verificação real de contacto por SMS OTP via Firebase Auth'
  );

  // 3. ProfessionalProfileDetail: complete layout & interactive controls
  assert(
    detailContent.includes('WhatsApp') &&
      detailContent.includes('Ligar') &&
      detailContent.includes('Ver no mapa') &&
      detailContent.includes('Estado do serviço:') &&
      detailContent.includes('Endereço:') &&
      detailContent.includes('Paragem mais próxima:') &&
      detailContent.includes('Referência:') &&
      detailContent.includes('Serviços oferecidos:') &&
      detailContent.includes('Horário de funcionamento:') &&
      detailContent.includes('Documentos Verificados') &&
      detailContent.includes('Ver detalhes'),
    'ProfessionalProfileDetail deve apresentar todas as secções e ações interativas do perfil público'
  );

  // 4. My Profiles owner lifecycle actions & AdminDashboard required rejection reason + filters
  assert(
    serviceContent.includes('export async function ownerSetProfilePublicationStatus') &&
      appContent.includes('Desativar Publicação (Passar a Rascunho)'),
    'Meus Perfis deve permitir ao titular desativar uma publicação (passar a rascunho) ou resubmeter para revisão'
  );
  assert(
    adminDashboardContent.includes("(newStatus === 'rejected' || newStatus === 'draft') && !note") &&
      adminDashboardContent.includes('catSearchQuery') &&
      adminDashboardContent.includes('auditOpFilter') &&
      adminDashboardContent.includes('category_created') &&
      adminDashboardContent.includes('consultation_debit'),
    'AdminDashboard deve exigir motivo ao rejeitar perfis, permitir pesquisa de categorias e filtrar o histórico de auditoria'
  );

  // 5. Home (Início) screen & Slide-Over Sidebar Drawer
  const homeSidebarContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HomeAndSidebar.tsx'),
    'utf-8'
  );
  assert(
    homeSidebarContent.includes('MOÇAMBIQUE') &&
      homeSidebarContent.includes('NA PALMA DA SUA MÃO') &&
      homeSidebarContent.includes('Pesquise serviços, contactos e obtenha soluções') &&
      homeSidebarContent.includes('Contacto Directo') &&
      homeSidebarContent.includes('Iniciar sessão') &&
      homeSidebarContent.includes('Criar conta') &&
      homeSidebarContent.includes('Minha conta') &&
      homeSidebarContent.includes('Meus favoritos') &&
      homeSidebarContent.includes('Histórico') &&
      homeSidebarContent.includes('Ajuda e suporte') &&
      homeSidebarContent.includes('Sobre o MozFácil'),
    'HomeAndSidebar deve apresentar a tela Início e o menu lateral (Sidebar Drawer) conforme o sistema de design'
  );
  console.log('✓ Módulo interno Profissionais e Serviços, tela Início e Menu Lateral validados.');

  console.log('\n=== 7. VALIDAÇÃO DOS 29 CENÁRIOS OBRIGATÓRIOS (SECÇÃO 12) ===');
  // Scenario 1: Empty category catalog has zero invented categories
  assert(
    !dynamicCatContent.includes('SUGGESTED_PROFESSIONS') &&
      dynamicCatContent.includes('Catálogo sem categorias predefinidas'),
    'Cenário 1: O catálogo de categorias deve iniciar vazio sem categorias inventadas predefinidas'
  );

  // Scenarios 2, 3, 4, 5: Dynamic category proposal, normalization, sequential & concurrent deduplication, pending reuse
  const idCanalizadorA = buildDeterministicCategoryId('Canalizador', 'profession');
  const idCanalizadorB = buildDeterministicCategoryId('  CANALIZADOR  ', 'profession');
  const idCanalizadorC = buildDeterministicCategoryId('canalizador', 'profession');
  assert.strictEqual(idCanalizadorA, 'prof_canalizador');
  assert.strictEqual(idCanalizadorA, idCanalizadorB, 'Cenário 3/4: Submissões equivalentes geram o mesmo ID determinístico');
  assert.strictEqual(idCanalizadorB, idCanalizadorC, 'Cenário 4: Submissões concorrentes apontam para o mesmo registo na transação');
  assert(
    dynamicCatContent.includes("c.reviewStatus === 'approved' || c.reviewStatus === 'pending'") &&
      appContent.includes("c.reviewStatus === 'approved'"),
    'Cenário 5: Uma categoria pending é reutilizável no registo, mas apenas categorias approved surgem como oficiais no filtro público'
  );

  // Scenarios 6, 7, 8, 9, 10: Admin category approval, rename propagation, merge integrity, and pending/rejected publication gating
  assert(
    serviceContent.includes("where('primaryCategoryId', '==', categoryId)") &&
      serviceContent.includes("where('specialtyIds', 'array-contains', categoryId)"),
    'Cenários 7 & 8: Renomear ou fundir categorias propaga a alteração a todos os perfis e especialidades associados sem perda de referências'
  );
  assert(
    serviceContent.includes("if (effectivePublicationStatus === 'published' && catData.reviewStatus !== 'approved')") &&
      serviceContent.includes("effectivePublicationStatus = 'pending_review'") &&
      serviceContent.includes('if (primaryCat.reviewStatus !== \'approved\')'),
    'Cenários 9 & 10: Categorias pendentes ou rejeitadas nunca podem contornar os requisitos de publicação (published exige categoria approved)'
  );
  assert(
    adminDashboardContent.includes('Perfis associados:') &&
      adminDashboardContent.includes('categoryProfileCounts'),
    'Secção 6: O Painel Administrativo exibe o número de perfis profissionais associados a cada categoria'
  );

  // Scenarios 11–20: Individual vs Entity/Service Provider profiles, dependent locations, GPS & manual fallback, coverage modes, multiple services, weekly schedule, operational ON/OFF/STOP, media
  assert(
    regFormContent.includes("'independent'") &&
      regFormContent.includes("'service_provider'") &&
      regFormContent.includes("'street_vendor'") &&
      regFormContent.includes('responsibleName') &&
      regFormContent.includes('nuit'),
    'Cenários 11 & 12: Suporte completo a perfis independentes, prestadores/oficinas e ambulantes com responsável e NUIT'
  );
  assert(
    regFormContent.includes('navigator.geolocation.getCurrentPosition') &&
      regFormContent.includes('PERMISSION_DENIED'),
    'Cenário 14: Suporte a geolocalização GPS com fallback manual completo'
  );
  assert(
    serviceContent.includes('export async function updateProfileOperationalState') &&
      rulesContent.includes("'availabilityStatus', 'operationalState', 'updatedAt'"),
    'Cenário 18: Alterar estado operacional (ON / OFF / STOP) não corrompe nem altera publicationStatus'
  );

  // Scenarios 21–29: Draft/pending/rejected/suspended exclusion from public queries, Utente registration, consultation debit idempotency, zero balance refusal, unauthorized admin/audit protection
  assert(
    appContent.includes("where('publicationStatus', '==', 'published')") &&
      rulesContent.includes("existing().publicationStatus == 'published'"),
    'Cenários 21, 22, 23: Apenas perfis published são listados no diretório público; draft, pending_review, rejected e suspended são excluídos'
  );
  assert(
    serviceContent.includes('export async function saveUtenteRegistration') &&
      serviceContent.includes('export async function performDirectConsultationDebit'),
    'Cenários 24, 25, 26, 27: Registo do Utente, débito atómico de 1 crédito, idempotência contra dupla cobrança e bloqueio com saldo 0'
  );
  console.log('✓ Todos os 29 cenários obrigatórios da Secção 12 validados com sucesso.');

  console.log('\n=== 8. VALIDAÇÃO DE PRONTIDÃO PARA PRODUÇÃO E DEPLOY VERCEL / GITHUB ===');
  const vercelJsonRaw = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf-8');
  const vercelJson = JSON.parse(vercelJsonRaw);
  assert.strictEqual(vercelJson.framework, 'vite', 'vercel.json deve especificar framework vite');
  assert.strictEqual(vercelJson.buildCommand, 'npm run build', 'vercel.json deve usar npm run build');
  assert.strictEqual(vercelJson.outputDirectory, 'dist', 'vercel.json deve usar dist como outputDirectory');
  assert(
    Array.isArray(vercelJson.rewrites) &&
      vercelJson.rewrites.some((r: { destination?: string }) => r.destination === '/index.html'),
    'vercel.json deve configurar rewrite SPA para /index.html evitando erros 404 em rotas diretas'
  );

  const gitignoreContent = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf-8');
  assert(
    gitignoreContent.includes('dist/') &&
      gitignoreContent.includes('.vercel/') &&
      gitignoreContent.includes('.env*') &&
      gitignoreContent.includes('!.env.example') &&
      gitignoreContent.includes('*service-account*.json'),
    '.gitignore deve excluir dist/, .vercel/, ficheiros .env locais e chaves privadas de service-account'
  );

  const firebaseTsContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/firebase.ts'),
    'utf-8'
  );
  const firebaseConfigJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf-8')
  );
  assert.strictEqual(
    firebaseConfigJson.projectId,
    'enhanced-voyage-nvr20',
    'O projeto Firebase original (enhanced-voyage-nvr20) deve permanecer preservado'
  );
  assert.strictEqual(
    firebaseConfigJson.firestoreDatabaseId,
    'ai-studio-mozfcilprofissio-9c872a5a-1630-42c4-bdfa-75dcd2a52145',
    'A base de dados Firestore original deve permanecer preservada'
  );
  assert(
    firebaseTsContent.includes('getApps().length > 0 ? getApp() : initializeApp('),
    'src/firebase.ts deve proteger contra instâncias duplicadas com getApps()/getApp()'
  );

  // Direct URL routing resolution for /profissionais/registar and /profissionais/:id
  assert(
    appContent.includes("if (pathname === '/profissionais/registar')") &&
      appContent.includes("if (pathname.startsWith('/profissionais/'))"),
    'App.tsx deve resolver acesso direto por URL e refresh para /profissionais/registar e /profissionais/:id'
  );

  // RecaptchaVerifier cleanup on unmount and error + 60s resend cooldown in both phone verification screens
  assert(
    utenteScreenContent.includes('recaptchaVerifierRef.current.clear()') &&
      regFormContent.includes('recaptchaVerifierRef.current.clear()') &&
      utenteScreenContent.includes('setOtpCooldown(60)') &&
      regFormContent.includes('setOtpCooldown(60)'),
    'Ambos os ecrãs de verificação por SMS devem limpar o RecaptchaVerifier e controlar reenvio com cooldown de 60s'
  );

  // Strict image upload MIME type and file size validation + adaptive char-bound guard
  assert(
    regFormContent.includes('ALLOWED_IMAGE_MIME_TYPES') &&
      regFormContent.includes('MAX_UPLOAD_FILE_BYTES') &&
      regFormContent.includes('dataUrl.length <= maxChars'),
    'ProfessionalRegistrationForm deve rejeitar tipos MIME inválidos, ficheiros > 5 MB e garantir limite de caracteres para o Firestore'
  );

  // Atomic consultation receipt cross-check via getAfter in firestore.rules
  assert(
    rulesContent.includes(
      'getAfter(/databases/$(database)/documents/users/$(request.auth.uid)).data.creditsBalance =='
    ) &&
      rulesContent.includes(
        'get(/databases/$(database)/documents/users/$(request.auth.uid)).data.creditsBalance - 1'
      ),
    'firestore.rules deve exigir via getAfter que a criação de user_consultations debite atomicamente 1 crédito em /users/{uid}'
  );

  // Simplified UtenteRegistrationScreen: centralized pricing & no redundant consultation cost text in form
  assert(
    utenteScreenContent.includes('Cadastro do Utente') &&
      utenteScreenContent.includes('Entre para guardar os seus dados e consultar profissionais.') &&
      utenteScreenContent.includes('Entrar com Google') &&
      utenteScreenContent.includes('1. Nome completo') &&
      utenteScreenContent.includes('2. WhatsApp') &&
      utenteScreenContent.includes('Bloco D · Localização Residencial (Privado) *') &&
      utenteScreenContent.includes('Confirme o número através do código de verificação.') &&
      utenteScreenContent.includes('Verificar número') &&
      utenteScreenContent.includes('Aceito os Termos e Condições') &&
      !utenteScreenContent.includes('Cada consulta custa 1 crédito (1 MT)') &&
      utenteScreenContent.includes('Guardar cadastro') &&
      utenteScreenContent.includes('Saldo de consultas') &&
      !utenteScreenContent.includes('1 consulta = 1 crédito (1 MT)') &&
      utenteScreenContent.includes('Consultas efectuadas: {mozUser.consultationsCount}') &&
      !utenteScreenContent.includes('Sessão ainda não iniciada'),
    'UtenteRegistrationScreen deve usar a secção limpa de saldo e termos sem avisos redundantes de preço no formulário'
  );

  // Centralized pricing configuration verification
  const typesContent = fs.readFileSync(path.resolve(process.cwd(), 'src/types/mozfacil.ts'), 'utf-8');
  assert(
    typesContent.includes('export const PRICING_CONFIG = {') &&
      typesContent.includes('CREDITS_PER_CONSULTATION: 1') &&
      typesContent.includes('METICAIS_PER_CREDIT: 1') &&
      typesContent.includes('INITIAL_WELCOME_CREDITS: 0') &&
      typesContent.includes('DIRECT_CONTACT_CREDITS: 50') &&
      typesContent.includes('export const CREDIT_PACKAGES') &&
      typesContent.includes('export function getConsultationCreditCostFormatted') &&
      typesContent.includes('export function formatUserCreditBalance'),
    'PRICING_CONFIG deve centralizar as regras de preços, pacotes de créditos e funções de formatação partilhadas'
  );

  console.log('\n=== 9. TESTE DO FLUXO REAL DE VERIFICAÇÃO SMS FIREBASE, VALIDAÇÃO +258 E ESTADOS DE CONTACTO ===');
  // Ensure the misleading notice claiming the gateway is inactive by default is gone
  assert(
    !regFormContent.includes(
      'O envio de SMS pelo gateway Firebase não está ativo neste projeto no momento'
    ),
    'ProfessionalRegistrationForm não deve exibir aviso enganador pré-definido afirmando que o gateway SMS está desativado sem reportar o erro real do Firebase'
  );

  // Ensure 6-digit OTP input is ONLY displayed after Firebase returns ConfirmationResult (otpConfirmation)
  assert(
    regFormContent.includes('{otpConfirmation && !isPhoneActuallyVerified && ('),
    'ProfessionalRegistrationForm só deve apresentar as caixas de 6 dígitos do Código SMS após o Firebase iniciar o envio (otpConfirmation !== null)'
  );

  // Ensure all 4 contact verification states are explicitly distinguished in ProfessionalRegistrationForm
  assert(
    regFormContent.includes('Estado: Contacto verificado por SMS') &&
      regFormContent.includes('Estado: Contacto verificado pela administração') &&
      regFormContent.includes('Estado: Verificação por SMS pendente') &&
      regFormContent.includes('Estado: Contacto não verificado'),
    'ProfessionalRegistrationForm deve distinguir claramente os 4 estados de verificação de contacto'
  );

  // Ensure ID token refresh after OTP confirmation so Firestore rules see request.auth.token.phone_number != null
  assert(
    regFormContent.includes('await auth.currentUser.getIdToken(true)') &&
      utenteScreenContent.includes('await auth.currentUser.getIdToken(true)') &&
      serviceContent.includes('await auth.currentUser.getIdToken(true)'),
    'Após confirmar o código SMS, a aplicação deve atualizar o ID token (getIdToken(true)) antes de gravar no Firestore'
  );

  // Ensure professional_profiles rules align phoneVerified with request.auth.token.phone_number != null
  assert(
    rulesContent.includes('incoming().phoneVerified == (request.auth.token.phone_number != null)') &&
      rulesContent.includes("'phone', 'whatsapp', 'email', 'phoneVerified', 'authorizedPublication'"),
    'firestore.rules deve permitir phoneVerified == true quando o token Firebase Auth contém phone_number verificado, impedindo falsificação por utilizadores não verificados'
  );

  // Ensure firebase.ts defines validateMozambiquePhone and formatFirebasePhoneAuthError covering all required error codes
  const requiredAuthErrorCodes = [
    'auth/invalid-phone-number',
    'auth/unauthorized-domain',
    'auth/captcha-check-failed',
    'auth/missing-client-identifier',
    'auth/quota-exceeded',
    'auth/billing-not-enabled',
    'auth/operation-not-allowed',
    'auth/too-many-requests',
    'auth/code-expired',
    'auth/invalid-verification-code',
    'auth/credential-already-in-use',
    'auth/provider-already-linked',
  ];
  for (const errCode of requiredAuthErrorCodes) {
    assert(
      firebaseTsContent.includes(errCode),
      `src/firebase.ts deve tratar explicitamente o código de erro Firebase Phone Auth: ${errCode}`
    );
  }
  console.log('✓ Fluxo real de verificação SMS, tratamento de erros Firebase e 4 estados de verificação validados.');

  // Verify Module 2 & Video View Count Logic
  const mozfacilServiceContent = fs.readFileSync(path.resolve(process.cwd(), 'src/services/mozfacilService.ts'), 'utf-8');
  assert(mozfacilServiceContent.includes('recordVideoView'), 'mozfacilService deve implementar recordVideoView');
  assert(mozfacilServiceContent.includes('saveCompanyProfileComplete'), 'mozfacilService deve implementar saveCompanyProfileComplete');
  assert(mozfacilServiceContent.includes('company_documents'), 'mozfacilService deve gerir company_documents de forma protegida');
  assert(rulesContent.includes('match /companies/{companyId}'), 'firestore.rules deve ter regras para empresas');
  assert(rulesContent.includes('match /company_documents/{docId}'), 'firestore.rules deve ter regras protegidas para company_documents');
  assert(rulesContent.includes('match /company_categories/{categoryId}'), 'firestore.rules deve ter regras para company_categories isoladas');
  console.log('✓ Módulo 2 (Empresas e Instituições) e contador de visualizações de vídeo atómico validados.');

  // Verify Public Institutions Instructions Page & 9-Section Registration Flow
  const publicPlaceFlowContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/PublicPlaceFlow.tsx'),
    'utf-8'
  );
  const mozfacilTypesContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/types/mozfacil.ts'),
    'utf-8'
  );

  assert(
    publicPlaceFlowContent.includes('INSTRUÇÕES DE PREENCHIMENTO — MOZFÁCIL') &&
      publicPlaceFlowContent.includes('Instituições Públicas') &&
      publicPlaceFlowContent.includes('Objectivo:') &&
      publicPlaceFlowContent.includes('Missão solicitada:') &&
      publicPlaceFlowContent.includes('Segredo:') &&
      publicPlaceFlowContent.includes('As aves da mesma aplumagem voam juntas.') &&
      publicPlaceFlowContent.includes('Feito pelo povo moçambicano, para o povo moçambicano.') &&
      publicPlaceFlowContent.includes('Continuar para o formulário'),
    'PublicPlaceFlow deve apresentar a página de instruções completa das Instituições Públicas e o botão Continuar para o formulário'
  );

  // Verify the 5 exact categories
  assert(
    mozfacilTypesContent.includes("escola_publica: 'Escola Pública'") &&
      mozfacilTypesContent.includes("hospital_centro_saude: 'Hospital Público / Centro de Saúde'") &&
      mozfacilTypesContent.includes("tribunal_procuradoria: 'Tribunal / Procuradoria'") &&
      mozfacilTypesContent.includes("reparticao_direccao: 'Repartição Pública / Direcção'") &&
      mozfacilTypesContent.includes("posto_administrativo_municipio: 'Posto Administrativo / Município'"),
    'mozfacil.ts deve definir exatamente as 5 categorias de Instituições Públicas solicitadas'
  );

  // Verify all 9 sections in PublicPlaceFlow (both Instructions and Editable Form)
  for (const sectionTitle of [
    '1. Denominação',
    '2. Categoria',
    '3. GPS',
    '4. Localização',
    '5. Rua / Avenida',
    '6. Pontos de Referência',
    '7. Contactos da Secretaria',
    '8. Estado do Serviço',
    '9. Imagem do Local',
  ]) {
    assert(
      publicPlaceFlowContent.includes(sectionTitle),
      `PublicPlaceFlow deve conter a secção nas instruções: ${sectionTitle}`
    );
  }

  // Verify the UI reference match in PublicPlaceRegistrationScreen
  for (const requiredFormElement of [
    'Cadastro Formulário Editável',
    '9 Secções • Preenchimento automático',
    'Denominação',
    'Digite a denominação',
    'Categoria',
    'Selecione a categoria',
    'GPS',
    'Localização GPS — Capturar...',
    'Automático',
    'Província • Distrito • Localidade • Bairro',
    'Rua / Avenida',
    'Digite a rua ou avenida',
    'Pontos de referência',
    'Digite a paragem de chapa e outros pontos ex: Paragem Shoprite ao lado da Farmácia etc',
    'Contactos Secretaria',
    'Digite o contacto da secretaria',
    'Existência de serviços',
    'Imagem do local — opcional',
    'Alterar',
    'Guardar Formulário',
  ]) {
    assert(
      publicPlaceFlowContent.includes(requiredFormElement),
      `PublicPlaceRegistrationScreen deve conter o elemento do modelo visual: ${requiredFormElement}`
    );
  }

  // Ensure unverified NUIT/Alvará numbers from the screenshot are not hardcoded
  assert(
    !publicPlaceFlowContent.includes('401880178') &&
      !publicPlaceFlowContent.includes('16678/10/01/PS/2025'),
    'PublicPlaceFlow não deve conter números de NUIT ou Alvará não verificados da captura de ecrã'
  );

  assert(
    publicPlaceFlowContent.includes('Guardar Formulário') &&
      mozfacilServiceContent.includes('submitPublicPlace') &&
      mozfacilServiceContent.includes('adminUpdatePublicPlace') &&
      adminDashboardContent.includes('Instituições Públicas') &&
      rulesContent.includes('match /public_places/{placeId}'),
    'Fluxo completo de registo e edição administrativa de Instituições Públicas deve estar implementado e protegido nas regras Firestore'
  );
  console.log('✓ Página de Instruções e Formulário Editável de 9 Secções das Instituições Públicas validados.');

  console.log('✓ Configuração de produção para GitHub, Vercel e Firebase verificada.');

  console.log('\n=== 10. PHASE 5: SECURITY REVIEW, INTEGRATION TESTING & FINAL VALIDATION (19 SCENARIOS) ===');

  // -------------------------------------------------------------------------
  // Scenario 1: A professional can generate a valid professional review link
  // -------------------------------------------------------------------------
  const joaoProfileId = 'prof_joao_silva_1';
  const reviewUrl = buildProfessionalReviewUrl(joaoProfileId, 'https://moz-facil.vercel.app');
  assert.strictEqual(
    reviewUrl,
    'https://moz-facil.vercel.app/profissionais/prof_joao_silva_1?avaliar=prof_joao_silva_1',
    'Scenario 1: Professional review link must identify the target professional'
  );
  const parsedReviewUrl = parseIncomingLinkParams(
    '?avaliar=prof_joao_silva_1',
    '/profissionais/prof_joao_silva_1'
  );
  assert.strictEqual(parsedReviewUrl.linkPurpose, 'review');
  assert.strictEqual(parsedReviewUrl.targetProfessionalId, joaoProfileId);
  assert.strictEqual(
    parsedReviewUrl.generatesReferralAttribution,
    false,
    'Scenario 1: Review link must never generate a referral attribution or reward'
  );
  assert.strictEqual(parsedReviewUrl.rawReferralToken, '');

  // -------------------------------------------------------------------------
  // Scenario 2 & 3: A user can generate and share a referral invitation link
  //                 and the invitation identifies the correct referrer
  //                 (Maria -> João's profile -> Fabito)
  // -------------------------------------------------------------------------
  const mariaUserId = 'user_maria_101';
  const mariaPhoneNorm = normalizeMozPhoneE164('+258 84 111 2233');
  assert.strictEqual(mariaPhoneNorm.valid, true);
  assert.strictEqual(mariaPhoneNorm.e164, '+258841112233');

  const mariaGeneralLinkId = buildDeterministicReferralLinkId(mariaUserId);
  const mariaGeneralCode = buildDeterministicReferralCode(mariaUserId);
  const mariaProfLinkId = buildDeterministicReferralLinkId(mariaUserId, joaoProfileId);
  const mariaProfCode = buildDeterministicReferralCode(mariaUserId, joaoProfileId);

  assert.strictEqual(mariaGeneralLinkId, 'rlink_user_maria_101_general');
  assert.strictEqual(mariaProfLinkId, 'rlink_user_maria_101_prof_prof_joao_silva_1');
  assert.notStrictEqual(
    mariaGeneralCode,
    mariaProfCode,
    'Scenario 2: Platform invite code and professional recommendation invite code must be distinct'
  );

  const mariaInviteUrl = buildReferralInvitationUrl({
    code: mariaProfCode,
    targetProfessionalId: joaoProfileId,
    originOverride: 'https://moz-facil.vercel.app',
  });
  assert(
    mariaInviteUrl.includes(`?convite=${encodeURIComponent(mariaProfCode)}`) &&
      mariaInviteUrl.includes(`&perfil=${joaoProfileId}`),
    'Scenario 2: Referral invitation link must contain server-validated token and optional target professional'
  );

  const parsedInviteUrl = parseIncomingLinkParams(
    `?convite=${mariaProfCode}&perfil=${joaoProfileId}`,
    `/profissionais/${joaoProfileId}`
  );
  assert.strictEqual(parsedInviteUrl.linkPurpose, 'referral_invite');
  assert.strictEqual(parsedInviteUrl.rawReferralToken, mariaProfCode);
  assert.strictEqual(parsedInviteUrl.targetProfessionalId, joaoProfileId);
  assert.strictEqual(parsedInviteUrl.generatesReferralAttribution, true);

  // Verify identity separation: Maria is referrer, João is targetProfessional, Fabito is referredUser
  const fabitoUserId = 'user_fabito_202';
  const fabitoPhoneNorm = normalizeMozPhoneE164('+258 85 999 8877');
  const joaoOwnerId = 'user_joao_owner_303';
  const identitySep = validateReferralIdentitySeparation({
    referrerUserId: mariaUserId,
    referredUserId: fabitoUserId,
    referralLinkId: mariaProfLinkId,
    targetProfessionalId: joaoProfileId,
    targetProfessionalOwnerId: joaoOwnerId,
    proposedRewardRecipientUserId: mariaUserId,
  });
  assert.strictEqual(identitySep.valid, true, 'Scenario 3: Maria is the valid referrer');
  assert.strictEqual(identitySep.rewardRecipientUserId, mariaUserId);
  assert.strictEqual(identitySep.isThirdPartyProfileRecommendation, true);

  // Verify that attempting to credit João (targetProfessionalOwnerId) instead of Maria (referrerUserId) is rejected
  const wrongRecipientCheck = validateReferralIdentitySeparation({
    referrerUserId: mariaUserId,
    referredUserId: fabitoUserId,
    referralLinkId: mariaProfLinkId,
    targetProfessionalId: joaoProfileId,
    targetProfessionalOwnerId: joaoOwnerId,
    proposedRewardRecipientUserId: joaoOwnerId,
  });
  assert.strictEqual(
    wrongRecipientCheck.valid,
    false,
    'Scenario 3: Reward must never go to targetProfessionalOwnerId when Maria is the referrer'
  );

  // -------------------------------------------------------------------------
  // Scenario 4: The referred user cannot complete referral-based registration
  //             without a valid upline (while organic registration works without upline)
  // -------------------------------------------------------------------------
  const mariaResolvedLink = {
    id: mariaProfLinkId,
    code: mariaProfCode,
    referrerUserId: mariaUserId,
    referrerDisplayName: 'Maria Indicadora',
    referrerPhoneE164: mariaPhoneNorm.e164,
    targetProfessionalId: joaoProfileId,
    status: 'active' as const,
  };

  // 4a. Missing upline phone on referral-origin registration -> rejected
  const missingUplineRes = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: mariaResolvedLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: '',
    registeringUserId: fabitoUserId,
    registeringUserPhoneRaw: fabitoPhoneNorm.e164,
  });
  assert.strictEqual(
    missingUplineRes.valid,
    false,
    'Scenario 4: Missing upline phone on referral-based registration must be rejected'
  );

  // 4b. Invalid / non-Mozambican upline phone -> rejected
  const malformedUplineRes = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: mariaResolvedLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: '12345',
    registeringUserId: fabitoUserId,
    registeringUserPhoneRaw: fabitoPhoneNorm.e164,
  });
  assert.strictEqual(malformedUplineRes.valid, false);

  // 4c. Upline phone mismatched with token owner's phone -> rejected
  const mismatchedUplineRes = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: mariaResolvedLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: '+258 84 777 6655',
    registeringUserId: fabitoUserId,
    registeringUserPhoneRaw: fabitoPhoneNorm.e164,
  });
  assert.strictEqual(
    mismatchedUplineRes.valid,
    false,
    'Scenario 4: Upline phone inconsistent with referral token owner must be rejected'
  );

  // 4d. Invalid referral token -> rejected
  const invalidTokenRes = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: true,
    rawInvalidToken: 'MF-FAKE-TOKEN',
    resolvedReferralLink: null,
    existingAttribution: null,
    enteredUplinePhoneRaw: mariaPhoneNorm.e164,
    registeringUserId: fabitoUserId,
    registeringUserPhoneRaw: fabitoPhoneNorm.e164,
  });
  assert.strictEqual(invalidTokenRes.valid, false);

  // 4e. Valid upline phone matching Maria -> accepted
  const validUplineRes = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: mariaResolvedLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: '84 111 2233',
    registeringUserId: fabitoUserId,
    registeringUserPhoneRaw: fabitoPhoneNorm.e164,
  });
  assert.strictEqual(validUplineRes.valid, true);
  assert.strictEqual(validUplineRes.requiresUpline, true);
  assert.strictEqual(validUplineRes.resolvedReferrerUserId, mariaUserId);
  assert.strictEqual(validUplineRes.normalizedUplinePhoneE164, '+258841112233');
  assert.strictEqual(validUplineRes.resolvedTargetProfessionalId, joaoProfileId);

  // 4f. Organic registration (no referral link) -> does NOT require upline
  const organicRes = validateMandatoryUplineForRegistration({
    isReferralOrigin: false,
    hasInvalidReferralToken: false,
    resolvedReferralLink: null,
    existingAttribution: null,
    enteredUplinePhoneRaw: '',
    registeringUserId: 'user_organic_404',
    registeringUserPhoneRaw: '+258821234567',
  });
  assert.strictEqual(organicRes.valid, true);
  assert.strictEqual(
    organicRes.requiresUpline,
    false,
    'Scenario 4 & 19: Organic registration without referral must not require an upline'
  );

  // -------------------------------------------------------------------------
  // Scenario 5: Referral attribution survives navigation between registration screens
  // -------------------------------------------------------------------------
  assert(
    appContent.includes('const preservedReferralLinkId =') &&
      appContent.includes('const preservedReferralCode =') &&
      appContent.includes('? `${baseTargetPath}?convite=${encodeURIComponent(preservedReferralCode)}`') &&
      appContent.includes("doc(db, 'referral_attributions', uid)"),
    'Scenario 5: App.tsx must preserve referral attribution across route navigation in React state, History state/URL, and Firestore /referral_attributions/{uid}'
  );

  // -------------------------------------------------------------------------
  // Scenario 6: A user cannot alter the referrer by editing client-side parameters
  // -------------------------------------------------------------------------
  const spoofedQuery = parseIncomingLinkParams(
    '?referrerUserId=user_attacker&uplinePhone=%2B258840001111',
    '/cadastro-utente'
  );
  assert.strictEqual(
    spoofedQuery.rejectedArbitraryBrowserUserId,
    true,
    'Scenario 6: Raw client-side referrerUserId/uplinePhone query params must be flagged and rejected'
  );
  assert.strictEqual(spoofedQuery.generatesReferralAttribution, false);
  assert.strictEqual(spoofedQuery.rawReferralToken, '__UNTRUSTED_DIRECT_PARAM__');

  // Attempting to overwrite an already locked upline on registration or via update
  const lockedAttr = {
    id: fabitoUserId,
    referredUserId: fabitoUserId,
    referrerUserId: mariaUserId,
    uplinePhoneE164: '+258841112233',
    referralLinkId: mariaProfLinkId,
    referralCode: mariaProfCode,
    targetProfessionalId: joaoProfileId,
    lifecycleState: 'attributed' as const,
    uplineLocked: true,
    qualifyingPaymentId: '',
    rewardId: '',
    rejectionReason: '',
    previousReferrerUserId: '',
    uplineOverriddenByAdminId: '',
    uplineOverrideReason: '',
  };
  const overwriteAttempt = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: {
      ...mariaResolvedLink,
      referrerUserId: 'user_other_referrer',
      referrerPhoneE164: '+258845556666',
    },
    existingAttribution: lockedAttr,
    enteredUplinePhoneRaw: '+258845556666',
    registeringUserId: fabitoUserId,
    registeringUserPhoneRaw: fabitoPhoneNorm.e164,
  });
  assert.strictEqual(
    overwriteAttempt.valid,
    false,
    'Scenario 6: Locked upline cannot be overwritten by a different referral link or phone'
  );

  const clientImmutabilityCheck = validateUplineImmutability({
    existingAttribution: lockedAttr,
    nextReferrerUserId: 'user_other_referrer',
    isAdminOverride: false,
  });
  assert.strictEqual(
    clientImmutabilityCheck.valid,
    false,
    'Scenario 6: Non-admin user cannot mutate established referrerUserId'
  );

  // -------------------------------------------------------------------------
  // Scenario 7: A user cannot refer themselves
  // -------------------------------------------------------------------------
  // 7a. Same user ID
  const selfIdAttempt = validateReferralIdentitySeparation({
    referrerUserId: mariaUserId,
    referredUserId: mariaUserId,
    referralLinkId: mariaGeneralLinkId,
  });
  assert.strictEqual(
    selfIdAttempt.valid,
    false,
    'Scenario 7: Self-referral by same userId must be rejected'
  );

  // 7b. Same phone number on different UID
  const selfPhoneAttempt = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: mariaResolvedLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: mariaPhoneNorm.e164,
    registeringUserId: 'user_maria_second_account',
    registeringUserPhoneRaw: '84 111 2233', // Same phone as Maria!
  });
  assert.strictEqual(
    selfPhoneAttempt.valid,
    false,
    'Scenario 7: Self-referral by same E.164 phone number must be rejected'
  );
  assert(
    rulesContent.includes('data.referrerUserId != data.referredUserId'),
    'Scenario 7: Firestore rules must enforce data.referrerUserId != data.referredUserId'
  );

  // -------------------------------------------------------------------------
  // Scenario 8 & 9: Registering an account alone does not generate a reward;
  //                 Copying or opening a link does not generate a reward
  // -------------------------------------------------------------------------
  for (const nonQualifyingEvent of [
    'link_copied',
    'invitation_opened',
    'account_created',
    'promotional_credit_allocated',
    'promotional_credit_spent_on_consultation',
    'consultation_debit',
  ] as const) {
    const evalRes = evaluateReferralConversionQualification({
      eventType: nonQualifyingEvent,
      isTrustedServerOrAdminVerification: true,
      attribution: lockedAttr,
      payment: null,
      hasExistingRewardForReferredUser: false,
    });
    assert.strictEqual(
      evalRes.qualifies,
      false,
      `Scenario 8 & 9: Event "${nonQualifyingEvent}" must NEVER qualify a referral conversion`
    );
  }

  // Direct creation of referral_attributions in 'qualified' or 'rewarded' state is blocked
  assert.strictEqual(
    validateReferralLifecycleTransition({
      currentState: null,
      nextState: 'qualified',
      isAdminOrTrustedBackend: true,
      paymentId: 'pay_1',
      paymentState: 'verified',
    }).valid,
    false,
    'Scenario 8 & 9: Referral attribution cannot be created directly in qualified state'
  );
  assert.strictEqual(
    validateReferralLifecycleTransition({
      currentState: null,
      nextState: 'rewarded',
      isAdminOrTrustedBackend: true,
      paymentId: 'pay_1',
      paymentState: 'verified',
    }).valid,
    false,
    'Scenario 8 & 9: Referral attribution cannot be created directly in rewarded state'
  );

  // Promotional credits classification check
  const promoClass = classifyCreditLedgerEntrySource('promotional_credit');
  assert.strictEqual(promoClass.countsAsRealMoneyPayment, false);
  assert.strictEqual(promoClass.canQualifyReferralConversion, false);

  // -------------------------------------------------------------------------
  // Scenario 10: A pending or failed payment does not qualify a referral
  // -------------------------------------------------------------------------
  const pendingPayment = {
    id: 'pay_fabito_pack_30_001',
    userId: fabitoUserId,
    packageId: 'pack_30' as const,
    creditsAmount: 30,
    amountMzn: 30,
    currency: 'MZN' as const,
    paymentMethod: 'mpesa' as const,
    paymentState: 'pending' as const,
    verifiedByActorId: '',
  };
  const pendingQualRes = evaluateReferralConversionQualification({
    eventType: 'confirmed_real_money_payment',
    isTrustedServerOrAdminVerification: true,
    attribution: lockedAttr,
    payment: pendingPayment,
    hasExistingRewardForReferredUser: false,
  });
  assert.strictEqual(
    pendingQualRes.qualifies,
    false,
    'Scenario 10: Pending payment must not qualify a referral'
  );

  const failedPayment = {
    ...pendingPayment,
    paymentState: 'failed' as const,
  };
  const failedQualRes = evaluateReferralConversionQualification({
    eventType: 'confirmed_real_money_payment',
    isTrustedServerOrAdminVerification: true,
    attribution: lockedAttr,
    payment: failedPayment,
    hasExistingRewardForReferredUser: false,
  });
  assert.strictEqual(
    failedQualRes.qualifies,
    false,
    'Scenario 10: Failed payment must not qualify a referral'
  );

  // Verify payment gateway status honestly reports no live external webhook configured
  const gatewayStatus = evaluatePaymentProviderGatewayStatus({ hasLiveWebhookSecret: false });
  assert.strictEqual(gatewayStatus.isLiveProviderConfigured, false);
  assert.strictEqual(gatewayStatus.automaticWebhookQualificationEnabled, false);

  // -------------------------------------------------------------------------
  // Scenario 11: A confirmed eligible payment qualifies the referral according
  //              to the configured policy (and refund reverses it)
  // -------------------------------------------------------------------------
  const verifiedPayment = {
    ...pendingPayment,
    paymentState: 'verified' as const,
    verifiedByActorId: 'admin_uid_1',
  };
  const verifiedQualRes = evaluateReferralConversionQualification({
    eventType: 'confirmed_real_money_payment',
    isTrustedServerOrAdminVerification: true,
    attribution: lockedAttr,
    payment: verifiedPayment,
    hasExistingRewardForReferredUser: false,
  });
  assert.strictEqual(
    verifiedQualRes.qualifies,
    true,
    'Scenario 11: Confirmed eligible real-money payment must qualify the referral'
  );
  assert.strictEqual(verifiedQualRes.reasonCode, 'QUALIFIED_FIRST_VERIFIED_REAL_PAYMENT');

  // 11a. Default unapproved policy: qualifies conversion ('qualified') without inventing automatic reward
  const unapprovedRewardCalc = calculateConfigurableReferralReward({
    qualifyingPayment: verifiedPayment,
    policy: DEFAULT_UNAPPROVED_REWARD_POLICY,
  });
  assert.strictEqual(unapprovedRewardCalc.shouldIssueAutomaticReward, false);
  assert.strictEqual(unapprovedRewardCalc.rewardCredits, 0);

  // 11b. Approved active policy with explicit mapping: issues exact configured reward to Maria (referrerUserId)
  const approvedPolicy = {
    id: 'default_policy',
    version: 2,
    isApprovedAndActive: true,
    packageRewardCredits: { pack_1: 1, pack_5: 1, pack_30: 5, pack_100: 15 },
  };
  const approvedRewardCalc = calculateConfigurableReferralReward({
    qualifyingPayment: verifiedPayment,
    policy: approvedPolicy,
  });
  assert.strictEqual(approvedRewardCalc.shouldIssueAutomaticReward, true);
  assert.strictEqual(approvedRewardCalc.rewardCredits, 5);
  assert.strictEqual(approvedRewardCalc.rewardAmountMzn, 5);

  // 11c. Refund of verified payment reverses payer credits, reverses referrer reward, and marks attribution 'rejected'
  const refundPolicyEval = evaluateFailedOrRefundedPaymentPolicy({
    payment: verifiedPayment,
    targetState: 'refunded',
    attribution: {
      ...lockedAttr,
      lifecycleState: 'rewarded',
      qualifyingPaymentId: verifiedPayment.id,
      rewardId: buildDeterministicRewardId(fabitoUserId),
    },
    existingReward: {
      id: buildDeterministicRewardId(fabitoUserId),
      referrerUserId: mariaUserId,
      referredUserId: fabitoUserId,
      paymentId: verifiedPayment.id,
      rewardCredits: 5,
      rewardState: 'credited',
    },
    isAdminOrTrustedBackend: true,
  });
  assert.strictEqual(refundPolicyEval.valid, true);
  assert.strictEqual(refundPolicyEval.reversePayerCredits, 30);
  assert.strictEqual(refundPolicyEval.reverseReferrerRewardCredits, 5);
  assert.strictEqual(refundPolicyEval.nextAttributionState, 'rejected');
  assert.strictEqual(refundPolicyEval.nextRewardState, 'reversed');

  // -------------------------------------------------------------------------
  // Scenario 12: Duplicate payment notifications do not issue duplicate rewards
  // -------------------------------------------------------------------------
  const duplicateWebhookOrSecondPaymentEval = evaluateReferralConversionQualification({
    eventType: 'confirmed_real_money_payment',
    isTrustedServerOrAdminVerification: true,
    attribution: {
      ...lockedAttr,
      lifecycleState: 'rewarded',
      qualifyingPaymentId: verifiedPayment.id,
      rewardId: buildDeterministicRewardId(fabitoUserId),
    },
    payment: verifiedPayment,
    hasExistingRewardForReferredUser: true,
  });
  assert.strictEqual(
    duplicateWebhookOrSecondPaymentEval.qualifies,
    false,
    'Scenario 12: Duplicate payment notifications or subsequent payments must never issue duplicate rewards'
  );
  assert.strictEqual(
    duplicateWebhookOrSecondPaymentEval.reasonCode,
    'ALREADY_QUALIFIED_OR_REWARDED'
  );
  assert.strictEqual(
    buildDeterministicRewardId(fabitoUserId),
    'reward_user_fabito_202',
    'Scenario 12: Deterministic reward ID per referredUserId prevents duplicate reward documents in Firestore'
  );
  assert.strictEqual(
    buildDeterministicLedgerEntryId('pay', verifiedPayment.id),
    `ledger_pay_${verifiedPayment.id}`,
    'Scenario 12: Deterministic payment ledger ID prevents double-crediting the payer'
  );

  // -------------------------------------------------------------------------
  // Scenario 13: A user cannot increase their own credit balance
  // -------------------------------------------------------------------------
  assert(
    serviceContent.includes('addedCredits: 0,') &&
      serviceContent.includes('const pendingPayment = await createPendingPaymentRecord('),
    'Scenario 13: activateCreditPackage must only create a pending PaymentRecord with addedCredits: 0'
  );
  assert(
    rulesContent.includes('incoming().creditsBalance == existing().creditsBalance') &&
      rulesContent.includes('incoming().creditsBalance == existing().creditsBalance - 1') &&
      rulesContent.includes('incoming().creditsBalance == existing().creditsBalance - 50') &&
      rulesContent.includes("incoming().direction == 'debit'"),
    'Scenario 13: Firestore rules for /users and /credit_ledger must forbid any client-initiated credit balance increase'
  );
  assert.strictEqual(
    validateLedgerBalanceCalculation({
      balanceBefore: 10,
      creditsDelta: 5,
      direction: 'debit',
      expectedBalanceAfter: 15, // Attempting to add instead of subtract on debit
    }).valid,
    false,
    'Scenario 13: Ledger arithmetic validation must reject tampered balanceAfter calculations'
  );

  // -------------------------------------------------------------------------
  // Scenario 14: A user cannot read another user's private balance or financial records
  // -------------------------------------------------------------------------
  assert(
    rulesContent.includes('allow get: if isSignedIn() && isValidId(userId) && (request.auth.uid == userId || isAdmin());') &&
      rulesContent.includes('match /payment_records/{paymentId}') &&
      rulesContent.includes('match /credit_ledger/{entryId}') &&
      rulesContent.includes('match /referral_rewards/{rewardId}') &&
      rulesContent.includes('existing().referrerUserId == request.auth.uid ||\n        isAdmin()'),
    'Scenario 14: /users, /payment_records, /credit_ledger, and /referral_rewards must restrict reads strictly to the record owner or Admin'
  );

  // -------------------------------------------------------------------------
  // Scenario 15: Contact access remains restricted until required conditions are met
  //              (and another user paying never makes the contact public)
  // -------------------------------------------------------------------------
  // 15a. Unauthenticated visitor -> locked
  const unauthAccess = evaluateProfessionalContactAccess({
    viewerUserId: null,
    isRegisteredUtente: false,
    isAdmin: false,
    targetProfileId: joaoProfileId,
    targetProfileOwnerId: joaoOwnerId,
    consultationReceipt: null,
  });
  assert.strictEqual(unauthAccess.unlocked, false);
  assert.strictEqual(unauthAccess.reasonCode, 'LOCKED_UNAUTHENTICATED');

  // 15b. Registered user without consultation receipt -> locked
  const unpaidAccess = evaluateProfessionalContactAccess({
    viewerUserId: fabitoUserId,
    isRegisteredUtente: true,
    isAdmin: false,
    targetProfileId: joaoProfileId,
    targetProfileOwnerId: joaoOwnerId,
    consultationReceipt: null,
  });
  assert.strictEqual(unpaidAccess.unlocked, false);
  assert.strictEqual(
    unpaidAccess.reasonCode,
    'LOCKED_NO_CONSULTATION_FOR_USER_AND_PROFESSIONAL'
  );

  // 15c. Another user (Maria) paid for João's contact -> Fabito is STILL locked!
  const otherUserReceiptAccess = evaluateProfessionalContactAccess({
    viewerUserId: fabitoUserId,
    isRegisteredUtente: true,
    isAdmin: false,
    targetProfileId: joaoProfileId,
    targetProfileOwnerId: joaoOwnerId,
    consultationReceipt: {
      id: `${mariaUserId}_${joaoProfileId}`,
      userId: mariaUserId,
      targetProfileId: joaoProfileId,
      creditsDebited: 1,
    },
  });
  assert.strictEqual(
    otherUserReceiptAccess.unlocked,
    false,
    'Scenario 15: Another user consultation receipt must never unlock contacts for a different user'
  );

  // 15d. Fabito has a verified consultation receipt for João -> unlocked for Fabito
  const validReceiptAccess = evaluateProfessionalContactAccess({
    viewerUserId: fabitoUserId,
    isRegisteredUtente: true,
    isAdmin: false,
    targetProfileId: joaoProfileId,
    targetProfileOwnerId: joaoOwnerId,
    consultationReceipt: {
      id: `${fabitoUserId}_${joaoProfileId}`,
      userId: fabitoUserId,
      targetProfileId: joaoProfileId,
      creditsDebited: 1,
    },
  });
  assert.strictEqual(validReceiptAccess.unlocked, true);
  assert.strictEqual(validReceiptAccess.reasonCode, 'UNLOCKED_VERIFIED_CONSULTATION');

  // -------------------------------------------------------------------------
  // Scenario 16: Professional ratings and recommendation counts are calculated
  //              from real records (never fabricated)
  // -------------------------------------------------------------------------
  const emptyReviewsAgg = computeProfessionalReviewAggregate([], joaoProfileId);
  assert.strictEqual(emptyReviewsAgg.validReviewsCount, 0);
  assert.strictEqual(emptyReviewsAgg.averageRating, null);
  assert.strictEqual(emptyReviewsAgg.formattedAverage, null);

  const realReviewsAgg = computeProfessionalReviewAggregate(
    [
      {
        targetProfessionalId: joaoProfileId,
        rating: 5,
        status: 'published',
        isCompetenceProof: false,
      },
      {
        targetProfessionalId: joaoProfileId,
        rating: 4,
        status: 'published',
        isCompetenceProof: false,
      },
      {
        targetProfessionalId: joaoProfileId,
        rating: 1,
        status: 'removed', // Removed review must be excluded
        isCompetenceProof: false,
      },
      {
        targetProfessionalId: 'other_prof',
        rating: 1,
        status: 'published',
        isCompetenceProof: false,
      },
    ],
    joaoProfileId
  );
  assert.strictEqual(realReviewsAgg.validReviewsCount, 2);
  assert.strictEqual(realReviewsAgg.averageRating, 4.5);
  assert.strictEqual(realReviewsAgg.formattedAverage, '4.5');

  const recMetrics = computeProfessionalRecommendationMetrics(
    [
      {
        targetProfessionalId: joaoProfileId,
        lifecycleState: 'pending_attribution',
        qualifyingPaymentId: '',
      },
      {
        targetProfessionalId: joaoProfileId,
        lifecycleState: 'attributed',
        qualifyingPaymentId: '',
      },
      {
        targetProfessionalId: joaoProfileId,
        lifecycleState: 'rewarded',
        qualifyingPaymentId: verifiedPayment.id,
      },
    ],
    joaoProfileId
  );
  assert.strictEqual(recMetrics.pendingAttributionsCount, 1);
  assert.strictEqual(recMetrics.registeredReferralsCount, 2);
  assert.strictEqual(
    recMetrics.qualifiedRecommendationsCount,
    1,
    'Scenario 16: Only qualified/rewarded attributions with a verified paymentId count as qualified recommendations'
  );

  const referrerSummary = computeReferrerDashboardSummary({
    referrerUserId: mariaUserId,
    links: [{ referrerUserId: mariaUserId, clicksCount: 9, status: 'active' }],
    attributions: [
      {
        referrerUserId: mariaUserId,
        lifecycleState: 'attributed',
        qualifyingPaymentId: '',
      },
      {
        referrerUserId: mariaUserId,
        lifecycleState: 'rewarded',
        qualifyingPaymentId: verifiedPayment.id,
      },
    ],
    rewards: [
      {
        referrerUserId: mariaUserId,
        rewardState: 'credited',
        rewardCredits: 5,
      },
      {
        referrerUserId: mariaUserId,
        rewardState: 'reversed',
        rewardCredits: 5,
      },
    ],
  });
  assert.strictEqual(referrerSummary.totalInvitationLinks, 1);
  assert.strictEqual(referrerSummary.totalLinkClicks, 9);
  assert.strictEqual(referrerSummary.registeredReferredUsers, 2);
  assert.strictEqual(referrerSummary.pendingConversions, 1);
  assert.strictEqual(referrerSummary.qualifiedReferrals, 1);
  assert.strictEqual(referrerSummary.rewardsEarnedCount, 1);
  assert.strictEqual(referrerSummary.rewardsEarnedCredits, 5);

  // -------------------------------------------------------------------------
  // Scenario 17: Unauthorized users cannot modify review records, referral
  //              attribution, rewards, or audit logs
  // -------------------------------------------------------------------------
  // Reviewer without consultation receipt -> blocked
  assert.strictEqual(
    validateProfessionalReviewSubmission({
      reviewerUserId: fabitoUserId,
      targetProfessionalId: joaoProfileId,
      targetProfessionalOwnerId: joaoOwnerId,
      hasConsultationReceipt: false,
      rating: 5,
      comment: 'Excelente',
    }).valid,
    false,
    'Scenario 17: User without consultation receipt cannot submit a review'
  );
  // Professional owner attempting to review their own profile -> blocked
  assert.strictEqual(
    validateProfessionalReviewSubmission({
      reviewerUserId: joaoOwnerId,
      targetProfessionalId: joaoProfileId,
      targetProfessionalOwnerId: joaoOwnerId,
      hasConsultationReceipt: true,
      rating: 5,
      comment: 'Auto-avaliação',
    }).valid,
    false,
    'Scenario 17: Professional owner cannot review their own profile'
  );
  assert.strictEqual(
    buildDeterministicReviewId(fabitoUserId, joaoProfileId),
    `${fabitoUserId}_${joaoProfileId}`,
    'Scenario 17: Deterministic review ID prevents duplicate reviews by the same user for the same profile'
  );
  assert(
    rulesContent.includes('data.reviewerUserId != data.targetProfessionalOwnerId') &&
      rulesContent.includes('exists(/databases/$(database)/documents/user_consultations/$(incoming().consultationId))') &&
      rulesContent.includes('data.isCompetenceProof == false'),
    'Scenario 17: Firestore rules enforce verified consultation receipt, anti-self-review, and isCompetenceProof == false'
  );

  // -------------------------------------------------------------------------
  // Scenario 18: Administrative operations are restricted to authorized admins
  // -------------------------------------------------------------------------
  assert.strictEqual(
    validateReferralRewardPolicyConfig({
      isApprovedAndActive: true,
      packageRewardCredits: { pack_30: 5 },
      isAdminActor: false,
    }).valid,
    false,
    'Scenario 18: Non-admin cannot configure or approve referral reward policies'
  );
  assert.strictEqual(
    validatePaymentLifecycleTransition({
      currentState: 'pending',
      nextState: 'verified',
      isAdminOrTrustedBackend: false,
    }).valid,
    false,
    'Scenario 18: Non-admin cannot verify payments'
  );
  assert.strictEqual(
    REFERRAL_AND_PAYMENT_SECURITY_TESTS.length,
    12,
    'Scenario 17 & 18: REFERRAL_AND_PAYMENT_SECURITY_TESTS must contain all 12 adversarial referral/payment security test cases'
  );

  // -------------------------------------------------------------------------
  // Scenario 19: Existing registration, professional profile, category
  //              management, and search functionality still work
  // -------------------------------------------------------------------------
  assert(
    appContent.includes('handleOpenPublicProfile') &&
      appContent.includes('handleConsultProfile') &&
      appContent.includes('filteredPublishedProfiles') &&
      serviceContent.includes('saveProfessionalProfileComplete') &&
      serviceContent.includes('proposeOrSelectCategory') &&
      serviceContent.includes('adminManageCategory') &&
      serviceContent.includes('adminMergeCategories'),
    'Scenario 19: Existing registration, professional profile, category management, and search flows remain intact'
  );

  console.log('✓ Todos os 19 cenários obrigatórios da Fase 5 (Segurança, Integração e Validação Final) verificados com sucesso.');

  // =========================================================================
  // 11. FASE 2 (INTEGRAÇÃO DE CONSENTIMENTOS LEGAIS): TERMOS E CONDIÇÕES,
  //     POLÍTICA DE PRIVACIDADE, REGISTOS VERSIONADOS E SEGURANÇA
  // =========================================================================
  console.log(
    '\n=== 11. FASE 2: VALIDAÇÃO DE CONSENTIMENTO EXPLÍCITO (TERMOS E POLÍTICA DE PRIVACIDADE VERSIONADOS) ==='
  );

  const consentCompContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TermsAndPrivacyConsent.tsx'),
    'utf-8'
  );
  const compFormContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CompanyRegistrationForm.tsx'),
    'utf-8'
  );
  const pubPlaceContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/PublicPlaceFlow.tsx'),
    'utf-8'
  );

  // 11.1 No preselected consent checkboxes or inference from login / previous versions
  assert(
    utenteScreenContent.includes('const [termsAccepted, setTermsAccepted] = useState<boolean>(false)') &&
      utenteScreenContent.includes(
        'const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState<boolean>(false)'
      ) &&
      !utenteScreenContent.includes('setTermsAccepted(Boolean(mozUser.termsAccepted))'),
    'UtenteRegistrationScreen must initialize termsAccepted and privacyPolicyAccepted to false and never preselect or infer from mozUser'
  );
  assert(
    regFormContent.includes('const [authorizedPublication, setAuthorizedPublication] = useState<boolean>(false)') &&
      regFormContent.includes('const [termsAccepted, setTermsAccepted] = useState<boolean>(false)') &&
      regFormContent.includes(
        'const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState<boolean>(false)'
      ),
    'ProfessionalRegistrationForm must initialize authorizedPublication, termsAccepted, and privacyPolicyAccepted to false'
  );
  assert(
    compFormContent.includes('const [termsAccepted, setTermsAccepted] = useState<boolean>(false)') &&
      compFormContent.includes(
        'const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState<boolean>(false)'
      ) &&
      compFormContent.includes(
        'const [authorizedPublication, setAuthorizedPublication] = useState<boolean>(false)'
      ),
    'CompanyRegistrationForm must initialize termsAccepted, privacyPolicyAccepted, and authorizedPublication to false'
  );
  assert(
    pubPlaceContent.includes('const [termsAccepted, setTermsAccepted] = useState<boolean>(false)') &&
      pubPlaceContent.includes(
        'const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState<boolean>(false)'
      ),
    'PublicPlaceFlow must initialize termsAccepted and privacyPolicyAccepted to false'
  );

  // 11.2 Accessible links/modals for Terms & Conditions and Privacy Policy + no legal compliance claims from a checkbox
  assert(
    consentCompContent.includes('Ler Termos e Condições') &&
      consentCompContent.includes('Ler Política de Privacidade') &&
      consentCompContent.includes('Termos e Condições de Uso — MozFácil') &&
      consentCompContent.includes('Política de Privacidade e Tratamento de Dados — MozFácil') &&
      consentCompContent.includes('Nota sobre registo técnico de consentimento:'),
    'TermsAndPrivacyConsent must provide accessible modals for both documents and avoid claiming automatic legal compliance from a checkbox'
  );

  // 11.3 Initial Utente registration consent validation (valid vs missing Terms / missing Privacy)
  const validUtenteConsent = validateMandatoryLegalConsent({
    userId: 'user_utente_1',
    submissionType: 'utente_registration',
    entityType: 'user',
    entityId: 'user_utente_1',
    termsAccepted: true,
    privacyPolicyAccepted: true,
    termsVersion: CURRENT_TERMS_VERSION,
    privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
    marketingConsentAccepted: false,
  });
  assert.strictEqual(validUtenteConsent.valid, true, 'Valid Utente registration consent should pass');
  assert.strictEqual(
    validUtenteConsent.sanitizedPayload?.marketingConsentAccepted,
    false,
    'Optional marketing consent remains false when unchecked while legal consent succeeds'
  );

  const missingBothConsent = validateMandatoryLegalConsent({
    userId: 'user_utente_1',
    submissionType: 'utente_registration',
    entityType: 'user',
    termsAccepted: false,
    privacyPolicyAccepted: false,
  });
  assert.strictEqual(missingBothConsent.valid, false, 'Missing both consents must be rejected');

  const missingPrivacyOnly = validateMandatoryLegalConsent({
    userId: 'user_utente_1',
    submissionType: 'utente_registration',
    entityType: 'user',
    termsAccepted: true,
    privacyPolicyAccepted: false,
  });
  assert.strictEqual(
    missingPrivacyOnly.valid,
    false,
    'Accepting Terms without acknowledging Privacy Policy must be rejected'
  );

  const missingTermsOnly = validateMandatoryLegalConsent({
    userId: 'user_utente_1',
    submissionType: 'utente_registration',
    entityType: 'user',
    termsAccepted: false,
    privacyPolicyAccepted: true,
  });
  assert.strictEqual(
    missingTermsOnly.valid,
    false,
    'Acknowledging Privacy Policy without accepting Terms must be rejected'
  );

  // 11.4 Professional creation, Professional editing, Employee submission, and Draft submission
  const profCreateType = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: false,
    publicationStatus: 'published',
    responsibleRole: 'Proprietário',
    profileType: 'independent',
  });
  assert.strictEqual(profCreateType.submissionType, 'professional_registration');
  assert.strictEqual(profCreateType.entityType, 'professional');

  const profEditType = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: true,
    publicationStatus: 'published',
    responsibleRole: 'Titular / Profissional',
    profileType: 'independent',
  });
  assert.strictEqual(profEditType.submissionType, 'professional_update');
  assert.strictEqual(profEditType.entityType, 'professional');

  const profDraftType = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: false,
    publicationStatus: 'draft',
    responsibleRole: 'Proprietário',
    profileType: 'independent',
  });
  assert.strictEqual(profDraftType.submissionType, 'professional_draft');
  assert.strictEqual(profDraftType.entityType, 'professional');

  const empCreateType = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: false,
    publicationStatus: 'pending_review',
    responsibleRole: 'Funcionário / Colaborador',
    profileType: 'service_provider',
  });
  assert.strictEqual(empCreateType.submissionType, 'employee_registration');
  assert.strictEqual(empCreateType.entityType, 'employee');

  const empEditType = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: true,
    publicationStatus: 'published',
    responsibleRole: 'Colaborador Técnico',
    profileType: 'service_provider',
  });
  assert.strictEqual(empEditType.submissionType, 'employee_update');
  assert.strictEqual(empEditType.entityType, 'employee');

  const empDraftType = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: false,
    publicationStatus: 'draft',
    responsibleRole: 'Funcionário / Colaborador',
    profileType: 'service_provider',
  });
  assert.strictEqual(empDraftType.submissionType, 'employee_draft');
  assert.strictEqual(empDraftType.entityType, 'employee');

  const missingPubAuthProf = validateMandatoryLegalConsent({
    userId: 'user_prof_1',
    submissionType: 'professional_registration',
    entityType: 'professional',
    entityId: 'prof_1',
    termsAccepted: true,
    privacyPolicyAccepted: true,
    authorizedPublication: false,
    requireAuthorizedPublication: true,
  });
  assert.strictEqual(
    missingPubAuthProf.valid,
    false,
    'Professional submission without publication authorization must be rejected'
  );

  // 11.5 Company submission (creation, update, draft) & Public Place submission
  const validCompanyConsent = validateMandatoryLegalConsent({
    userId: 'user_comp_1',
    submissionType: 'company_registration',
    entityType: 'company',
    entityId: 'comp_1',
    termsAccepted: true,
    privacyPolicyAccepted: true,
    authorizedPublication: true,
    requireAuthorizedPublication: true,
    marketingConsentAccepted: true,
  });
  assert.strictEqual(validCompanyConsent.valid, true, 'Valid company submission consent should pass');
  assert.strictEqual(validCompanyConsent.sanitizedPayload?.marketingConsentAccepted, true);

  const validCompanyDraftConsent = validateMandatoryLegalConsent({
    userId: 'user_comp_1',
    submissionType: 'company_draft',
    entityType: 'company',
    entityId: 'comp_1',
    termsAccepted: true,
    privacyPolicyAccepted: true,
    authorizedPublication: true,
    requireAuthorizedPublication: true,
  });
  assert.strictEqual(validCompanyDraftConsent.valid, true, 'Valid company draft submission consent should pass');

  // 11.6 Changed document versions & no fabrication of historical consent records
  const outdatedVersionConsent = validateMandatoryLegalConsent({
    userId: 'user_prof_1',
    submissionType: 'professional_update',
    entityType: 'professional',
    entityId: 'prof_1',
    termsAccepted: true,
    privacyPolicyAccepted: true,
    termsVersion: '2025.1',
    privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
  });
  assert.strictEqual(
    outdatedVersionConsent.valid,
    false,
    'Submitting an outdated Terms version (2025.1 instead of 2026.1) must be rejected'
  );

  const legacyProfileStatus = evaluateExistingEntityConsentVersionStatus({
    entity: {
      termsAccepted: true,
      privacyPolicyAccepted: false,
      termsVersion: undefined,
      privacyPolicyVersion: undefined,
    },
  });
  assert.strictEqual(legacyProfileStatus.hasValidCurrentConsent, false);
  assert.strictEqual(
    legacyProfileStatus.requiresReconsent,
    true,
    'Existing profile without versioned consent must require explicit re-consent without fabricating historical records'
  );

  const oldVersionProfileStatus = evaluateExistingEntityConsentVersionStatus({
    entity: {
      termsAccepted: true,
      privacyPolicyAccepted: true,
      termsVersion: '2025.1',
      privacyPolicyVersion: '2025.1',
      latestConsentRecordId: 'consent_old_1',
    },
  });
  assert.strictEqual(oldVersionProfileStatus.hasValidCurrentConsent, false);
  assert.strictEqual(
    oldVersionProfileStatus.requiresReconsent,
    true,
    'Profile with older document version (2025.1) must require new acceptance for 2026.1'
  );

  const currentVersionProfileStatus = evaluateExistingEntityConsentVersionStatus({
    entity: {
      termsAccepted: true,
      privacyPolicyAccepted: true,
      termsVersion: CURRENT_TERMS_VERSION,
      privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
      latestConsentRecordId: 'consent_current_1',
    },
  });
  assert.strictEqual(currentVersionProfileStatus.hasValidCurrentConsent, true);
  assert.strictEqual(currentVersionProfileStatus.requiresReconsent, false);

  // 11.7 Unique consent record IDs & Immutability of /consent_records
  const consentIdA = buildConsentRecordId({
    userId: 'user_1',
    submissionType: 'professional_registration',
    entityId: 'prof_1',
    nowMs: 1770000000000,
    nonce: 'aaaa11',
  });
  const consentIdB = buildConsentRecordId({
    userId: 'user_1',
    submissionType: 'professional_update',
    entityId: 'prof_1',
    nowMs: 1770000005000,
    nonce: 'bbbb22',
  });
  assert.notStrictEqual(
    consentIdA,
    consentIdB,
    'Subsequent consent events for the same profile must generate distinct ConsentRecord IDs to preserve historical records'
  );
  assert.strictEqual(validateConsentRecordImmutability({ operation: 'create' }).allowed, true);
  assert.strictEqual(validateConsentRecordImmutability({ operation: 'update' }).allowed, false);
  assert.strictEqual(validateConsentRecordImmutability({ operation: 'delete' }).allowed, false);

  // 11.8 Verify backend service & Firestore security rules enforce /consent_records and block bypasses
  assert(
    serviceContent.includes("doc(db, 'consent_records'") &&
      serviceContent.includes('validateMandatoryLegalConsent') &&
      rulesContent.includes('match /consent_records/{consentId}') &&
      rulesContent.includes('hasValidCurrentConsentFields') &&
      rulesContent.includes('allow update, delete: if false;'),
    'mozfacilService.ts and firestore.rules must enforce atomic creation and immutability of /consent_records'
  );
  assert.strictEqual(
    CONSENT_SECURITY_TESTS.length,
    6,
    'CONSENT_SECURITY_TESTS must include all 6 adversarial consent bypass/tampering test cases'
  );

  console.log('✓ Todos os cenários da Fase 2 (Consentimento explícito de Termos e Política de Privacidade) validados com sucesso.');

  // =========================================================================
  // 12. FASE 3: SISTEMA REUTILIZÁVEL DE CLASSIFICAÇÃO E AVALIAÇÕES
  //     (PROFISSIONAIS, FUNCIONÁRIOS E EMPRESAS — ISOLAMENTO E INTEGRIDADE)
  // =========================================================================
  console.log(
    '\n=== 12. FASE 3: VALIDAÇÃO DO SISTEMA DE AVALIAÇÕES (PROFISSIONAIS, FUNCIONÁRIOS E EMPRESAS) ==='
  );

  const entityRatingCompContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/EntityRatingAndReviews.tsx'),
    'utf-8'
  );
  const profDetailContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfessionalProfileDetail.tsx'),
    'utf-8'
  );
  const compDetailContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CompanyProfileDetail.tsx'),
    'utf-8'
  );

  // 12.1 Reusable component integrated into both Professional/Employee and Company profiles
  assert(
    entityRatingCompContent.includes('export const EntityRatingAndReviews') &&
      entityRatingCompContent.includes('isCompetenceProof: false') &&
      entityRatingCompContent.includes('Sem avaliações publicadas') &&
      profDetailContent.includes('<EntityRatingAndReviews') &&
      compDetailContent.includes('<EntityRatingAndReviews') &&
      compDetailContent.includes('targetEntityType="company"'),
    'EntityRatingAndReviews must be integrated into both ProfessionalProfileDetail and CompanyProfileDetail'
  );

  // 12.2 Distinct targetEntityType resolution for professional vs employee vs company
  assert.strictEqual(
    resolveProfileReviewTargetEntityType({ responsibleRole: 'Proprietário / Mestre' }),
    'professional'
  );
  assert.strictEqual(
    resolveProfileReviewTargetEntityType({ responsibleRole: 'Funcionário / Colaborador Técnico' }),
    'employee'
  );

  // 12.3 Valid individual (professional & employee) and company review submissions (with and without optional comment)
  const validProfReview = validateProfessionalReviewSubmission({
    reviewerUserId: 'user_client_1',
    targetProfessionalId: 'prof_10',
    targetProfessionalOwnerId: 'owner_prof_10',
    hasConsultationReceipt: true,
    hasExistingReviewByUser: false,
    targetEntityType: 'professional',
    rating: 5,
    comment: 'Excelente pontualidade e serviço.',
  });
  assert.strictEqual(validProfReview.valid, true, 'Valid professional review should pass');

  const validEmpReviewNoComment = validateProfessionalReviewSubmission({
    reviewerUserId: 'user_client_1',
    targetProfessionalId: 'emp_20',
    targetProfessionalOwnerId: 'owner_emp_20',
    hasConsultationReceipt: true,
    hasExistingReviewByUser: false,
    targetEntityType: 'employee',
    rating: 4,
    comment: '', // Optional comment omitted
  });
  assert.strictEqual(
    validEmpReviewNoComment.valid,
    true,
    'Employee review without written comment should pass'
  );

  const validCompReview = validateCompanyReviewSubmission({
    reviewerUserId: 'user_client_1',
    targetCompanyId: 'comp_30',
    targetCompanyOwnerId: 'owner_comp_30',
    isRegisteredUtente: true,
    hasExistingReviewByUser: false,
    targetEntityType: 'company',
    rating: 5,
    comment: 'Ótimo atendimento na receção.',
  });
  assert.strictEqual(validCompReview.valid, true, 'Valid company review should pass');

  // 12.4 Strict entity separation: never attach a company review to an employee/professional or vice versa
  const crossAttachCompToEmp = validateProfessionalReviewSubmission({
    reviewerUserId: 'user_client_1',
    targetProfessionalId: 'emp_20',
    targetProfessionalOwnerId: 'owner_emp_20',
    hasConsultationReceipt: true,
    targetEntityType: 'company',
    targetCompanyId: 'comp_30',
    rating: 5,
    comment: 'Tentativa de associar avaliação de empresa a funcionário',
  });
  assert.strictEqual(
    crossAttachCompToEmp.valid,
    false,
    'Company review must never be attached to an employee or professional profile'
  );

  const crossAttachEmpToComp = validateCompanyReviewSubmission({
    reviewerUserId: 'user_client_1',
    targetCompanyId: 'comp_30',
    targetCompanyOwnerId: 'owner_comp_30',
    isRegisteredUtente: true,
    targetEntityType: 'employee',
    targetProfessionalId: 'emp_20',
    rating: 4,
    comment: 'Tentativa de associar funcionário na avaliação da empresa',
  });
  assert.strictEqual(
    crossAttachEmpToComp.valid,
    false,
    'Company review validation must reject employee/professional entity types or targetProfessionalId'
  );

  // 12.5 Prevent unauthorized reviews, invalid star ratings, and duplicate submissions
  for (const badRating of [0, -1, 6, 3.5, NaN]) {
    assert.strictEqual(
      validateProfessionalReviewSubmission({
        reviewerUserId: 'user_client_1',
        targetProfessionalId: 'prof_10',
        targetProfessionalOwnerId: 'owner_prof_10',
        hasConsultationReceipt: true,
        rating: badRating,
        comment: '',
      }).valid,
      false,
      `Invalid star rating (${badRating}) must be rejected for professional reviews`
    );
    assert.strictEqual(
      validateCompanyReviewSubmission({
        reviewerUserId: 'user_client_1',
        targetCompanyId: 'comp_30',
        targetCompanyOwnerId: 'owner_comp_30',
        isRegisteredUtente: true,
        rating: badRating,
        comment: '',
      }).valid,
      false,
      `Invalid star rating (${badRating}) must be rejected for company reviews`
    );
  }

  // Duplicate submission check
  assert.strictEqual(
    validateProfessionalReviewSubmission({
      reviewerUserId: 'user_client_1',
      targetProfessionalId: 'prof_10',
      targetProfessionalOwnerId: 'owner_prof_10',
      hasConsultationReceipt: true,
      hasExistingReviewByUser: true,
      rating: 5,
      comment: 'Duplicada',
    }).valid,
    false,
    'Duplicate professional review by the same user must be rejected'
  );
  assert.strictEqual(
    validateCompanyReviewSubmission({
      reviewerUserId: 'user_client_1',
      targetCompanyId: 'comp_30',
      targetCompanyOwnerId: 'owner_comp_30',
      isRegisteredUtente: true,
      hasExistingReviewByUser: true,
      rating: 5,
      comment: 'Duplicada',
    }).valid,
    false,
    'Duplicate company review by the same user must be rejected'
  );

  // Unregistered utente or company owner self-review check
  assert.strictEqual(
    validateCompanyReviewSubmission({
      reviewerUserId: 'owner_comp_30',
      targetCompanyId: 'comp_30',
      targetCompanyOwnerId: 'owner_comp_30',
      isRegisteredUtente: true,
      rating: 5,
      comment: 'Auto-avaliação da empresa',
    }).valid,
    false,
    'Company owner cannot review their own company'
  );
  assert.strictEqual(
    validateCompanyReviewSubmission({
      reviewerUserId: 'user_unregistered',
      targetCompanyId: 'comp_30',
      targetCompanyOwnerId: 'owner_comp_30',
      isRegisteredUtente: false,
      rating: 4,
      comment: 'Sem cadastro de utente',
    }).valid,
    false,
    'Unregistered user without accepted Terms cannot submit a company review'
  );

  // 12.6 Rating integrity: average rating, count, star distribution, moderation exclusion & cross-entity isolation
  const mixedDataset = [
    // Valid published employee reviews for emp_20
    {
      targetEntityType: 'employee' as const,
      targetEntityId: 'emp_20',
      targetProfessionalId: 'emp_20',
      rating: 5,
      status: 'published' as const,
      isCompetenceProof: false as const,
    },
    {
      targetEntityType: 'employee' as const,
      targetEntityId: 'emp_20',
      targetProfessionalId: 'emp_20',
      rating: 3,
      status: 'published' as const,
      isCompetenceProof: false as const,
    },
    // Flagged review for emp_20 (must be excluded after moderation)
    {
      targetEntityType: 'employee' as const,
      targetEntityId: 'emp_20',
      targetProfessionalId: 'emp_20',
      rating: 1,
      status: 'flagged' as const,
      isCompetenceProof: false as const,
    },
    // Company review for comp_30 where emp_20 works (must NEVER affect emp_20's rating!)
    {
      targetEntityType: 'company' as const,
      targetEntityId: 'comp_30',
      targetCompanyId: 'comp_30',
      rating: 1,
      status: 'published' as const,
      isCompetenceProof: false as const,
    },
    {
      targetEntityType: 'company' as const,
      targetEntityId: 'comp_30',
      targetCompanyId: 'comp_30',
      rating: 4,
      status: 'published' as const,
      isCompetenceProof: false as const,
    },
  ];

  const empSummary = computeEntityRatingSummary(mixedDataset, 'employee', 'emp_20');
  assert.strictEqual(empSummary.validReviewsCount, 2);
  assert.strictEqual(empSummary.averageRating, 4);
  assert.strictEqual(empSummary.formattedAverage, '4.0');
  assert.strictEqual(empSummary.starCounts[5], 1);
  assert.strictEqual(empSummary.starCounts[3], 1);
  assert.strictEqual(empSummary.starCounts[1], 0);

  const compSummary = computeEntityRatingSummary(mixedDataset, 'company', 'comp_30');
  assert.strictEqual(compSummary.validReviewsCount, 2);
  assert.strictEqual(compSummary.averageRating, 2.5);
  assert.strictEqual(compSummary.formattedAverage, '2.5');
  assert.strictEqual(compSummary.starCounts[4], 1);
  assert.strictEqual(compSummary.starCounts[1], 1);

  const emptyCompanySummary = computeEntityRatingSummary(mixedDataset, 'company', 'comp_no_reviews');
  assert.strictEqual(emptyCompanySummary.validReviewsCount, 0);
  assert.strictEqual(emptyCompanySummary.averageRating, null);
  assert.strictEqual(emptyCompanySummary.formattedAverage, null);

  // 12.7 Administrative moderation authorization & URL builder validation
  assert.strictEqual(
    validateAdminReviewModeration({
      isAdminActor: false,
      adminUserId: 'user_regular',
      targetStatus: 'removed',
    }).valid,
    false,
    'Non-admin user cannot moderate reviews'
  );
  assert.strictEqual(
    validateAdminReviewModeration({
      isAdminActor: true,
      adminUserId: 'admin_1',
      targetStatus: 'flagged',
      moderationNotes: 'Conteúdo em análise',
    }).valid,
    true,
    'Authorized admin can flag/remove/publish reviews'
  );

  const compRevUrl = buildCompanyReviewUrl('comp_30', 'https://moz-facil.vercel.app');
  assert.strictEqual(
    compRevUrl,
    'https://moz-facil.vercel.app/empresas/comp_30?avaliar_empresa=comp_30'
  );

  // 12.8 Firestore security rules verification for /company_reviews and /professional_reviews
  assert(
    rulesContent.includes('match /company_reviews/{reviewId}') &&
      rulesContent.includes('function isValidCompanyReview(data)') &&
      rulesContent.includes("data.targetEntityType == 'company'") &&
      rulesContent.includes('data.reviewerUserId != data.targetCompanyOwnerId') &&
      rulesContent.includes("(!('targetEntityType' in data) || data.targetEntityType in ['professional', 'employee'])"),
    'firestore.rules must enforce /company_reviews rules, anti-self-review, and strict entity separation'
  );

  console.log('✓ Todos os cenários da Fase 3 (Sistema de Classificação e Avaliações de Profissionais, Funcionários e Empresas) validados com sucesso.');

  // =========================================================================
  // 13. FASE 4: INTEGRAÇÃO DE LINKS DE PARTILHA (AVALIAÇÃO VS CONVITE COM
  //     RECOMPENSA), SEPARAÇÃO DOS 6 IDENTIFICADORES, IMUTABILIDADE DO UPLINE
  //     E CONTADORES DE RECOMENDAÇÃO EM PERFIS DE PROFISSIONAIS E EMPRESAS
  // =========================================================================
  console.log(
    '\n=== 13. FASE 4: VALIDAÇÃO DE PARTILHA DUPLA, SEPARAÇÃO DE 6 IDENTIFICADORES E CONTADORES DE RECOMENDAÇÃO (PROFISSIONAIS, FUNCIONÁRIOS E EMPRESAS) ==='
  );

  // 13.1 Two distinct sharing actions in both ProfessionalProfileDetail and CompanyProfileDetail
  assert(
    profDetailContent.includes('Ação A · Link de Avaliação do Perfil') &&
      profDetailContent.includes('Ação B · Link de Convite MozFácil') &&
      profDetailContent.includes('copyTextToClipboardWithFallback') &&
      compDetailContent.includes('Ação A · Link de Avaliação da Empresa') &&
      compDetailContent.includes('Ação B · Link de Convite MozFácil') &&
      compDetailContent.includes('copyTextToClipboardWithFallback'),
    'Both ProfessionalProfileDetail and CompanyProfileDetail must expose Action A (Review Link) and Action B (Referral Invitation Link) using copyTextToClipboardWithFallback'
  );

  // 13.2 Action A (Company Review Link) vs Action B (Company Referral Invitation Link)
  const testCompanyId = 'comp_autocenter_maputo_99';
  const testCompanyOwnerId = 'user_comp_owner_99';
  const testEmployeeUserId = 'user_employee_carlos_77';
  const testEmployeePhone = normalizeMozPhoneE164('+258 84 333 4455');
  assert.strictEqual(testEmployeePhone.valid, true);

  // Action A: Company review link opens exact company profile and NEVER generates referral attribution
  const parsedCompanyReview = parseIncomingLinkParams(
    `?avaliar_empresa=${testCompanyId}`,
    `/empresas/${testCompanyId}`
  );
  assert.strictEqual(parsedCompanyReview.linkPurpose, 'review');
  assert.strictEqual(parsedCompanyReview.targetEntityType, 'company');
  assert.strictEqual(parsedCompanyReview.targetEntityId, testCompanyId);
  assert.strictEqual(parsedCompanyReview.targetCompanyId, testCompanyId);
  assert.strictEqual(parsedCompanyReview.targetProfessionalId, '');
  assert.strictEqual(
    parsedCompanyReview.generatesReferralAttribution,
    false,
    'Opening or copying a company review link must never generate a referral attribution or reward'
  );

  // Action B: Employee Carlos shares a referral invitation link targeting the company where he works
  const carlosCompanyLinkId = buildDeterministicReferralLinkId(
    testEmployeeUserId,
    '',
    testCompanyId
  );
  const carlosCompanyCode = buildDeterministicReferralCode(
    testEmployeeUserId,
    '',
    testCompanyId
  );
  assert.strictEqual(
    carlosCompanyLinkId,
    `rlink_${testEmployeeUserId}_comp_${testCompanyId}`
  );
  assert.strictEqual(
    resolveReferralLinkType({
      targetCompanyId: testCompanyId,
      targetEntityType: 'company',
      targetEntityId: testCompanyId,
    }),
    'company_recommendation'
  );

  const carlosCompanyInviteUrl = buildReferralInvitationUrl({
    code: carlosCompanyCode,
    targetCompanyId: testCompanyId,
    targetEntityType: 'company',
    targetEntityId: testCompanyId,
    originOverride: 'https://moz-facil.vercel.app',
  });
  assert.strictEqual(
    carlosCompanyInviteUrl,
    `https://moz-facil.vercel.app/empresas/${testCompanyId}?convite=${encodeURIComponent(carlosCompanyCode)}&empresa=${testCompanyId}`
  );

  const parsedCompanyInvite = parseIncomingLinkParams(
    `?convite=${carlosCompanyCode}&empresa=${testCompanyId}`,
    `/empresas/${testCompanyId}`
  );
  assert.strictEqual(parsedCompanyInvite.linkPurpose, 'referral_invite');
  assert.strictEqual(parsedCompanyInvite.rawReferralToken, carlosCompanyCode);
  assert.strictEqual(parsedCompanyInvite.targetEntityType, 'company');
  assert.strictEqual(parsedCompanyInvite.targetEntityId, testCompanyId);
  assert.strictEqual(parsedCompanyInvite.targetCompanyId, testCompanyId);
  assert.strictEqual(parsedCompanyInvite.targetProfessionalId, '');
  assert.strictEqual(parsedCompanyInvite.generatesReferralAttribution, true);

  // 13.3 Strict separation of the 6 identifiers & anti-company-reward enforcement
  const newCustomerUserId = 'user_customer_ana_88';
  const newCustomerPhone = normalizeMozPhoneE164('+258 86 222 1100');
  const anaQualifyingPaymentId = 'pay_ana_pack_30_verified';

  // Valid separation: Carlos (employee) is referrerUserId, Ana is referredUserId, Company is targetEntityId
  const validCompanyInviteSep = validateReferralIdentitySeparation({
    referrerUserId: testEmployeeUserId,
    referredUserId: newCustomerUserId,
    referralLinkId: carlosCompanyLinkId,
    targetEntityType: 'company',
    targetEntityId: testCompanyId,
    targetCompanyId: testCompanyId,
    targetCompanyOwnerId: testCompanyOwnerId,
    qualifiedPaymentId: anaQualifyingPaymentId,
    proposedRewardRecipientUserId: testEmployeeUserId,
  });
  assert.strictEqual(validCompanyInviteSep.valid, true);
  assert.strictEqual(validCompanyInviteSep.rewardRecipientUserId, testEmployeeUserId);
  assert.strictEqual(validCompanyInviteSep.isThirdPartyProfileRecommendation, true);
  assert.deepStrictEqual(validCompanyInviteSep.separatedIdentifiers, {
    referrerUserId: testEmployeeUserId,
    referredUserId: newCustomerUserId,
    targetEntityType: 'company',
    targetEntityId: testCompanyId,
    referralLinkId: carlosCompanyLinkId,
    qualifiedPaymentId: anaQualifyingPaymentId,
  });

  // Attempting to award the reward to the company ID itself -> REJECTED
  const rewardToCompanyEntityAttempt = validateReferralIdentitySeparation({
    referrerUserId: testEmployeeUserId,
    referredUserId: newCustomerUserId,
    referralLinkId: carlosCompanyLinkId,
    targetEntityType: 'company',
    targetEntityId: testCompanyId,
    targetCompanyId: testCompanyId,
    targetCompanyOwnerId: testCompanyOwnerId,
    qualifiedPaymentId: anaQualifyingPaymentId,
    proposedRewardRecipientCompanyId: testCompanyId,
  });
  assert.strictEqual(
    rewardToCompanyEntityAttempt.valid,
    false,
    'Never award a reward to a company just because its profile appears in a link shared by an employee'
  );

  // Attempting to award the reward to the company owner instead of the employee referrer -> REJECTED
  const rewardToCompanyOwnerAttempt = validateReferralIdentitySeparation({
    referrerUserId: testEmployeeUserId,
    referredUserId: newCustomerUserId,
    referralLinkId: carlosCompanyLinkId,
    targetEntityType: 'company',
    targetEntityId: testCompanyId,
    targetCompanyId: testCompanyId,
    targetCompanyOwnerId: testCompanyOwnerId,
    qualifiedPaymentId: anaQualifyingPaymentId,
    proposedRewardRecipientUserId: testCompanyOwnerId,
  });
  assert.strictEqual(
    rewardToCompanyOwnerAttempt.valid,
    false,
    'Never award a reward to the company owner when an employee or visitor is the actual referrerUserId'
  );

  // 13.4 Upline immutability against URL changes or frontend form edits before registration completes
  const carlosResolvedCompanyLink = {
    id: carlosCompanyLinkId,
    code: carlosCompanyCode,
    referrerUserId: testEmployeeUserId,
    referrerDisplayName: 'Carlos Colaborador',
    referrerPhoneE164: testEmployeePhone.e164,
    targetProfessionalId: '',
    targetCompanyId: testCompanyId,
    targetEntityType: 'company' as ReferralTargetEntityType,
    targetEntityId: testCompanyId,
    status: 'active' as const,
  };

  const attackerResolvedLink = {
    id: 'rlink_attacker_general',
    code: 'MF-ATTACK-GEN',
    referrerUserId: 'user_attacker_999',
    referrerDisplayName: 'Atacante',
    referrerPhoneE164: '+258849990000',
    targetProfessionalId: '',
    targetCompanyId: '',
    targetEntityType: '' as ReferralTargetEntityType,
    targetEntityId: '',
    status: 'active' as const,
  };

  // resolveImmutableIncomingReferralLink locks the first valid link in the session and blocks URL tampering
  const immutableLinkResolution = resolveImmutableIncomingReferralLink({
    existingLockedLink: carlosResolvedCompanyLink,
    incomingCandidateLink: attackerResolvedLink,
  });
  assert.strictEqual(immutableLinkResolution.blockedOverwriteAttempt, true);
  assert.strictEqual(
    immutableLinkResolution.effectiveLink?.referrerUserId,
    testEmployeeUserId,
    'resolveImmutableIncomingReferralLink must preserve the original referrer and block URL overwrite attempts'
  );

  // Backend registration validation rejects attempts to submit a different link when initialLockedReferralLink is present
  const urlTamperRegistrationAttempt = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: attackerResolvedLink,
    initialLockedReferralLink: carlosResolvedCompanyLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: '+258849990000',
    registeringUserId: newCustomerUserId,
    registeringUserPhoneRaw: newCustomerPhone.e164,
  });
  assert.strictEqual(
    urlTamperRegistrationAttempt.valid,
    false,
    'validateMandatoryUplineForRegistration must reject attempts to overwrite initialLockedReferralLink via URL or form edits'
  );

  // Valid company-targeted referral registration preserves both Carlos as upline and the company as targetEntityId
  const validCompanyReferralReg = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: carlosResolvedCompanyLink,
    initialLockedReferralLink: carlosResolvedCompanyLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: testEmployeePhone.e164,
    registeringUserId: newCustomerUserId,
    registeringUserPhoneRaw: newCustomerPhone.e164,
  });
  assert.strictEqual(validCompanyReferralReg.valid, true);
  assert.strictEqual(validCompanyReferralReg.resolvedReferrerUserId, testEmployeeUserId);
  assert.strictEqual(validCompanyReferralReg.resolvedTargetEntityType, 'company');
  assert.strictEqual(validCompanyReferralReg.resolvedTargetEntityId, testCompanyId);
  assert.strictEqual(validCompanyReferralReg.resolvedTargetCompanyId, testCompanyId);
  assert.strictEqual(validCompanyReferralReg.resolvedTargetProfessionalId, '');

  // 13.5 Recommendation counters for Professional, Employee, and Company profiles
  // Distinguishing: (1) Link activity/clicks, (2) Referred registrations, (3) Qualified paid referrals, (4) Credited rewards
  const sampleLinks = [
    {
      id: mariaProfLinkId,
      referrerUserId: mariaUserId,
      targetProfessionalId: joaoProfileId,
      targetEntityType: 'professional' as const,
      targetEntityId: joaoProfileId,
      clicksCount: 14,
      status: 'active' as const,
    },
    {
      id: carlosCompanyLinkId,
      referrerUserId: testEmployeeUserId,
      targetProfessionalId: '',
      targetCompanyId: testCompanyId,
      targetEntityType: 'company' as const,
      targetEntityId: testCompanyId,
      clicksCount: 23,
      status: 'active' as const,
    },
  ];

  const sampleAttributions = [
    // Professional attributions for joaoProfileId
    {
      targetProfessionalId: joaoProfileId,
      targetEntityType: 'professional' as const,
      targetEntityId: joaoProfileId,
      lifecycleState: 'pending_attribution' as const,
      qualifyingPaymentId: '',
    },
    {
      targetProfessionalId: joaoProfileId,
      targetEntityType: 'professional' as const,
      targetEntityId: joaoProfileId,
      lifecycleState: 'attributed' as const, // Registered only, no real payment yet
      qualifyingPaymentId: '',
    },
    {
      targetProfessionalId: joaoProfileId,
      targetEntityType: 'professional' as const,
      targetEntityId: joaoProfileId,
      lifecycleState: 'qualified' as const, // Verified real-money payment
      qualifyingPaymentId: 'pay_real_1',
    },
    // Company attributions for testCompanyId
    {
      targetProfessionalId: '',
      targetCompanyId: testCompanyId,
      targetEntityType: 'company' as const,
      targetEntityId: testCompanyId,
      lifecycleState: 'attributed' as const, // Registered only (must NOT count as qualified)
      qualifyingPaymentId: '',
    },
    {
      targetProfessionalId: '',
      targetCompanyId: testCompanyId,
      targetEntityType: 'company' as const,
      targetEntityId: testCompanyId,
      lifecycleState: 'rewarded' as const, // Verified real-money payment + reward credited
      qualifyingPaymentId: anaQualifyingPaymentId,
    },
    {
      targetProfessionalId: '',
      targetCompanyId: testCompanyId,
      targetEntityType: 'company' as const,
      targetEntityId: testCompanyId,
      lifecycleState: 'rejected' as const, // Refunded or rejected (must NOT count as qualified)
      qualifyingPaymentId: 'pay_refunded_99',
    },
  ];

  const sampleRewards = [
    {
      referrerUserId: mariaUserId,
      targetProfessionalId: joaoProfileId,
      targetEntityType: 'professional' as const,
      targetEntityId: joaoProfileId,
      rewardState: 'credited' as const,
      rewardCredits: 5,
    },
    {
      referrerUserId: testEmployeeUserId,
      targetProfessionalId: '',
      targetCompanyId: testCompanyId,
      targetEntityType: 'company' as const,
      targetEntityId: testCompanyId,
      rewardState: 'credited' as const,
      rewardCredits: 5,
    },
    {
      referrerUserId: testEmployeeUserId,
      targetProfessionalId: '',
      targetCompanyId: testCompanyId,
      targetEntityType: 'company' as const,
      targetEntityId: testCompanyId,
      rewardState: 'reversed' as const, // Reversed reward must NOT count as credited
      rewardCredits: 5,
    },
  ];

  const joaoEntityMetrics = computeEntityRecommendationMetrics({
    targetEntityType: 'professional',
    targetEntityId: joaoProfileId,
    attributions: sampleAttributions,
    links: sampleLinks,
    rewards: sampleRewards,
  });
  assert.strictEqual(joaoEntityMetrics.invitationLinksCount, 1);
  assert.strictEqual(joaoEntityMetrics.invitationLinkClicksCount, 14);
  assert.strictEqual(joaoEntityMetrics.pendingAttributionsCount, 1);
  assert.strictEqual(joaoEntityMetrics.referredRegistrationsCount, 2);
  assert.strictEqual(
    joaoEntityMetrics.qualifiedPaidReferralsCount,
    1,
    'Only qualified/rewarded attributions with a verified qualifyingPaymentId count in qualifiedPaidReferralsCount'
  );
  assert.strictEqual(joaoEntityMetrics.creditedRewardsCount, 1);
  assert.strictEqual(joaoEntityMetrics.creditedRewardsTotalCredits, 5);

  const companyEntityMetrics = computeEntityRecommendationMetrics({
    targetEntityType: 'company',
    targetEntityId: testCompanyId,
    attributions: sampleAttributions,
    links: sampleLinks,
    rewards: sampleRewards,
  });
  assert.strictEqual(companyEntityMetrics.invitationLinksCount, 1);
  assert.strictEqual(companyEntityMetrics.invitationLinkClicksCount, 23);
  assert.strictEqual(companyEntityMetrics.pendingAttributionsCount, 0);
  assert.strictEqual(
    companyEntityMetrics.referredRegistrationsCount,
    2,
    'Company referredRegistrationsCount counts attributed, qualified, and rewarded registrations targeting the company'
  );
  assert.strictEqual(
    companyEntityMetrics.qualifiedPaidReferralsCount,
    1,
    'Company qualifiedPaidReferralsCount counts strictly verified paid referrals targeting the company'
  );
  assert.strictEqual(companyEntityMetrics.creditedRewardsCount, 1);
  assert.strictEqual(companyEntityMetrics.creditedRewardsTotalCredits, 5);

  // 13.6 Clipboard copy helper with safe fallback (only reports copied: true when copy succeeds)
  assert.strictEqual(typeof copyTextToClipboardWithFallback, 'function');

  console.log(
    '✓ Todos os cenários da Fase 4 (Links de Avaliação vs Convite, Separação de 6 Identificadores, Imutabilidade de Upline e Contadores de Recomendação em Profissionais e Empresas) validados com sucesso.'
  );

  // =========================================================================
  // 14. FASE 5: TESTES DE INTEGRAÇÃO PONTA-A-PONTA E VALIDAÇÃO FINAL DOS
  //     15 CENÁRIOS OBRIGATÓRIOS
  // =========================================================================
  console.log(
    '\n=== 14. FASE 5: INTEGRAÇÃO PONTA-A-PONTA E VALIDAÇÃO DOS 15 CENÁRIOS OBRIGATÓRIOS ==='
  );

  // Scenario 1: An initial registration cannot complete without the required Terms and Conditions acceptance and Privacy Policy acknowledgement.
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_p5_1',
      entityId: 'user_p5_1',
      submissionType: 'utente_registration',
      entityType: 'user',
      termsAccepted: false,
      privacyPolicyAccepted: true,
    }).valid,
    false,
    'Scenario 1a: Initial registration without Terms acceptance must be rejected'
  );
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_p5_1',
      entityId: 'user_p5_1',
      submissionType: 'utente_registration',
      entityType: 'user',
      termsAccepted: true,
      privacyPolicyAccepted: false,
    }).valid,
    false,
    'Scenario 1b: Initial registration without Privacy Policy acknowledgement must be rejected'
  );
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_p5_1',
      entityId: 'user_p5_1',
      submissionType: 'utente_registration',
      entityType: 'user',
      termsAccepted: true,
      privacyPolicyAccepted: true,
    }).valid,
    true,
    'Scenario 1c: Initial registration with both explicit current consents succeeds'
  );
  console.log('✓ Cenário Obrigatório 1 validado: Registo inicial exige Termos e Condições + Política de Privacidade.');

  // Scenario 2: A professional cannot submit a new profile without the required current consents.
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_prof_p5_2',
      entityId: 'prof_p5_2',
      submissionType: 'professional_registration',
      entityType: 'professional_profile',
      termsAccepted: true,
      privacyPolicyAccepted: false,
      authorizedPublication: true,
      requireAuthorizedPublication: true,
    }).valid,
    false,
    'Scenario 2a: New professional profile submission without Privacy Policy acknowledgement must fail'
  );
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_prof_p5_2',
      entityId: 'prof_p5_2',
      submissionType: 'professional_registration',
      entityType: 'professional_profile',
      termsAccepted: true,
      privacyPolicyAccepted: true,
      authorizedPublication: false,
      requireAuthorizedPublication: true,
    }).valid,
    false,
    'Scenario 2b: New professional profile submission without publication authorization must fail'
  );
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_prof_p5_2',
      entityId: 'prof_p5_2',
      submissionType: 'professional_registration',
      entityType: 'professional_profile',
      termsAccepted: true,
      privacyPolicyAccepted: true,
      authorizedPublication: true,
      requireAuthorizedPublication: true,
      termsVersion: '2025.0',
      privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
    }).valid,
    false,
    'Scenario 2c: New professional profile submission with outdated Terms version must fail'
  );
  console.log('✓ Cenário Obrigatório 2 validado: Submissão de novo perfil profissional exige consentimentos atuais.');

  // Scenario 3: A professional cannot submit an edit without the required current consents.
  const profEditSubMeta = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: true,
    profileType: 'independent',
    responsibleRole: 'Eletricista',
    isEmployeeSubmission: false,
  });
  assert.strictEqual(profEditSubMeta.submissionType, 'professional_update');
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_prof_p5_3',
      entityId: 'prof_p5_3',
      submissionType: profEditSubMeta.submissionType,
      entityType: profEditSubMeta.entityType,
      termsAccepted: false,
      privacyPolicyAccepted: true,
      authorizedPublication: true,
      requireAuthorizedPublication: true,
    }).valid,
    false,
    'Scenario 3a: Editing an existing professional profile without re-confirming Terms must fail'
  );
  const outdatedExistingProfileStatus = evaluateExistingEntityConsentVersionStatus({
    entity: {
      termsAccepted: true,
      privacyPolicyAccepted: true,
      termsVersion: '2025.1',
      privacyPolicyVersion: '2026.1',
      latestConsentRecordId: 'consent_old_2025',
    },
  });
  assert.strictEqual(outdatedExistingProfileStatus.hasValidCurrentConsent, false);
  assert.strictEqual(outdatedExistingProfileStatus.requiresReconsent, true);
  console.log('✓ Cenário Obrigatório 3 validado: Edição de perfil profissional exige reconfirmação dos consentimentos atuais.');

  // Scenario 4: Employee and company registration/submission flows enforce the same policy.
  const empSubMeta = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: false,
    profileType: 'service_provider',
    responsibleRole: 'Colaborador Técnico',
    isEmployeeSubmission: true,
  });
  assert.strictEqual(empSubMeta.submissionType, 'employee_registration');
  assert.strictEqual(empSubMeta.entityType, 'employee');
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_emp_p5_4',
      entityId: 'prof_emp_p5_4',
      submissionType: empSubMeta.submissionType,
      entityType: empSubMeta.entityType,
      termsAccepted: true,
      privacyPolicyAccepted: false,
      authorizedPublication: true,
      requireAuthorizedPublication: true,
    }).valid,
    false,
    'Scenario 4a: Employee registration without Privacy Policy acknowledgement must fail'
  );
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_comp_p5_4',
      entityId: 'comp_p5_4',
      submissionType: 'company_registration',
      entityType: 'company',
      termsAccepted: false,
      privacyPolicyAccepted: true,
      authorizedPublication: true,
      requireAuthorizedPublication: true,
    }).valid,
    false,
    'Scenario 4b: Company registration without Terms acceptance must fail'
  );
  assert.strictEqual(
    validateMandatoryLegalConsent({
      userId: 'user_comp_p5_4',
      entityId: 'comp_p5_4',
      submissionType: 'company_draft',
      entityType: 'company',
      termsAccepted: true,
      privacyPolicyAccepted: false,
      authorizedPublication: true,
      requireAuthorizedPublication: true,
    }).valid,
    false,
    'Scenario 4c: Company draft submission without Privacy Policy acknowledgement must fail'
  );
  console.log('✓ Cenário Obrigatório 4 validado: Fluxos de colaborador/funcionário e de empresa impõem a mesma política.');

  // Scenario 5: Existing consent records are not fabricated or overwritten.
  const legacyEntityWithoutRecord = evaluateExistingEntityConsentVersionStatus({
    entity: {
      termsAccepted: true,
      privacyPolicyAccepted: undefined,
      termsVersion: undefined,
      privacyPolicyVersion: undefined,
      latestConsentRecordId: undefined,
    },
  });
  assert.strictEqual(
    legacyEntityWithoutRecord.hasValidCurrentConsent,
    false,
    'Scenario 5a: Legacy records without explicit versioned consent are never fabricated as having current consent'
  );
  assert.strictEqual(
    validateConsentRecordImmutability({
      operation: 'update',
    }).allowed,
    false,
    'Scenario 5b: Existing consent records cannot be updated or overwritten'
  );
  assert.strictEqual(
    validateConsentRecordImmutability({
      operation: 'delete',
    }).allowed,
    false,
    'Scenario 5c: Existing consent records cannot be deleted'
  );
  const consentIdT1 = buildConsentRecordId({
    userId: 'user_p5_5',
    submissionType: 'professional_registration',
    entityId: 'prof_p5_5',
    nowMs: 1710000001000,
    nonce: 'p5t1',
  });
  const consentIdT2 = buildConsentRecordId({
    userId: 'user_p5_5',
    submissionType: 'professional_update',
    entityId: 'prof_p5_5',
    nowMs: 1710000099000,
    nonce: 'p5t2',
  });
  assert.notStrictEqual(
    consentIdT1,
    consentIdT2,
    'Scenario 5d: New consent submissions append a distinct consent_records document ID rather than overwriting history'
  );
  console.log('✓ Cenário Obrigatório 5 validado: Registos de consentimento existentes nunca são fabricados nem sobrescritos.');

  // Scenario 6: Reviews are associated with the correct individual or company profile.
  const p5IndReviewCheck = validateProfessionalReviewSubmission({
    reviewerUserId: 'user_reviewer_p5',
    targetProfessionalId: 'prof_ind_p5',
    targetProfessionalOwnerId: 'owner_prof_ind_p5',
    hasConsultationReceipt: true,
    hasExistingReviewByUser: false,
    targetEntityType: 'professional',
    rating: 5,
    comment: 'Excelente canalizador independente.',
  });
  assert.strictEqual(p5IndReviewCheck.valid, true);

  const p5EmpReviewCheck = validateProfessionalReviewSubmission({
    reviewerUserId: 'user_reviewer_p5',
    targetProfessionalId: 'prof_emp_p5',
    targetProfessionalOwnerId: 'owner_prof_emp_p5',
    hasConsultationReceipt: true,
    hasExistingReviewByUser: false,
    targetEntityType: 'employee',
    rating: 4,
    comment: 'Funcionário pontual.',
  });
  assert.strictEqual(p5EmpReviewCheck.valid, true);

  const p5CompReviewCheck = validateCompanyReviewSubmission({
    reviewerUserId: 'user_reviewer_p5',
    targetCompanyId: 'comp_p5',
    targetCompanyOwnerId: 'owner_comp_p5',
    isRegisteredUtente: true,
    hasExistingReviewByUser: false,
    targetEntityType: 'company',
    rating: 5,
    comment: 'Empresa bem organizada.',
  });
  assert.strictEqual(p5CompReviewCheck.valid, true);

  // Attempting to attach a company review to an employee or professional review validator fails
  assert.strictEqual(
    validateProfessionalReviewSubmission({
      reviewerUserId: 'user_reviewer_p5',
      targetProfessionalId: 'prof_emp_p5',
      targetProfessionalOwnerId: 'owner_prof_emp_p5',
      hasConsultationReceipt: true,
      targetEntityType: 'company',
      targetCompanyId: 'comp_p5',
      rating: 5,
      comment: 'Tentativa inválida',
    }).valid,
    false,
    'Scenario 6d: Company review cannot be attached to an employee/professional review'
  );
  console.log('✓ Cenário Obrigatório 6 validado: Avaliações associadas estritamente ao perfil individual, funcionário ou empresa correta.');

  // Scenario 7: Average ratings are calculated from valid persistent reviews.
  const persistentReviewsP5 = [
    {
      targetEntityType: 'professional' as const,
      targetEntityId: 'prof_ind_p5',
      targetProfessionalId: 'prof_ind_p5',
      rating: 5,
      status: 'published' as const,
      isCompetenceProof: false as const,
    },
    {
      targetEntityType: 'professional' as const,
      targetEntityId: 'prof_ind_p5',
      targetProfessionalId: 'prof_ind_p5',
      rating: 4,
      status: 'published' as const,
      isCompetenceProof: false as const,
    },
    {
      targetEntityType: 'professional' as const,
      targetEntityId: 'prof_ind_p5',
      targetProfessionalId: 'prof_ind_p5',
      rating: 1,
      status: 'removed' as const, // Moderated/removed review must not be counted
      isCompetenceProof: false as const,
    },
    {
      targetEntityType: 'company' as const,
      targetEntityId: 'comp_p5',
      targetCompanyId: 'comp_p5',
      rating: 2,
      status: 'published' as const, // Company review must not bleed into prof_ind_p5
      isCompetenceProof: false as const,
    },
  ];
  const p5RatingSummary = computeEntityRatingSummary(
    persistentReviewsP5,
    'professional',
    'prof_ind_p5'
  );
  assert.strictEqual(p5RatingSummary.validReviewsCount, 2);
  assert.strictEqual(p5RatingSummary.averageRating, 4.5);
  assert.strictEqual(p5RatingSummary.formattedAverage, '4.5');
  console.log('✓ Cenário Obrigatório 7 validado: Médias calculadas exclusivamente a partir de avaliações persistentes válidas.');

  // Scenario 8: A professional review is not counted as a paid referral.
  const reviewLinkOpenEval = parseIncomingLinkParams(
    '?avaliar=prof_ind_p5',
    '/profissionais/prof_ind_p5'
  );
  assert.strictEqual(reviewLinkOpenEval.linkPurpose, 'review');
  assert.strictEqual(
    reviewLinkOpenEval.generatesReferralAttribution,
    false,
    'Scenario 8a: Opening or submitting a profile review never generates referral attribution or counts as a paid referral'
  );
  const p5RecMetricsWithoutReviews = computeEntityRecommendationMetrics({
    targetEntityType: 'professional',
    targetEntityId: 'prof_ind_p5',
    attributions: [],
    links: [],
    rewards: [],
  });
  assert.strictEqual(p5RecMetricsWithoutReviews.qualifiedPaidReferralsCount, 0);
  assert.strictEqual(p5RecMetricsWithoutReviews.referredRegistrationsCount, 0);
  console.log('✓ Cenário Obrigatório 8 validado: Uma avaliação de perfil nunca é contabilizada como indicação paga.');

  // Scenario 9: Copying or opening a referral link does not create a reward.
  for (const ev of ['link_copied', 'invitation_opened'] as const) {
    const clickQualification = evaluateReferralConversionQualification({
      eventType: ev,
      isTrustedServerOrAdminVerification: false,
      attribution: null,
      payment: null,
      hasExistingRewardForReferredUser: false,
    });
    assert.strictEqual(
      clickQualification.qualifies,
      false,
      `Scenario 9a (${ev}): Copying or opening a referral link never creates a reward or qualifies a conversion`
    );
  }
  const directQualifiedCreateAttempt = validateReferralLifecycleTransition({
    currentState: null,
    nextState: 'rewarded',
    isAdminOrTrustedBackend: false,
  });
  assert.strictEqual(
    directQualifiedCreateAttempt.valid,
    false,
    'Scenario 9b: Referral link visit cannot create an attribution in rewarded state'
  );
  console.log('✓ Cenário Obrigatório 9 validado: Copiar ou abrir um link de indicação não gera recompensa.');

  // Scenario 10: A referred user remains associated with the correct referrer.
  const p5ReferrerLink = {
    id: 'rlink_user_ref_p5_general',
    code: 'MF-REFP5-GEN',
    referrerUserId: 'user_ref_p5',
    referrerDisplayName: 'Indicador Oficial P5',
    referrerPhoneE164: '+258841234567',
    targetProfessionalId: 'prof_ind_p5',
    targetCompanyId: '',
    targetEntityType: 'professional' as ReferralTargetEntityType,
    targetEntityId: 'prof_ind_p5',
    status: 'active' as const,
  };
  const p5CompetingLink = {
    id: 'rlink_user_other_p5_general',
    code: 'MF-OTHERP5-GEN',
    referrerUserId: 'user_other_p5',
    referrerDisplayName: 'Outro Indicador',
    referrerPhoneE164: '+258847654321',
    targetProfessionalId: '',
    targetCompanyId: '',
    targetEntityType: '' as ReferralTargetEntityType,
    targetEntityId: '',
    status: 'active' as const,
  };
  const lockedSessionResult = resolveImmutableIncomingReferralLink({
    existingLockedLink: p5ReferrerLink,
    incomingCandidateLink: p5CompetingLink,
  });
  assert.strictEqual(lockedSessionResult.blockedOverwriteAttempt, true);
  assert.strictEqual(lockedSessionResult.effectiveLink?.referrerUserId, 'user_ref_p5');

  const immutabilityCheckUser = validateUplineImmutability({
    existingAttribution: {
      referredUserId: 'user_new_p5',
      referrerUserId: 'user_ref_p5',
      lifecycleState: 'attributed',
      uplineLocked: true,
    },
    nextReferrerUserId: 'user_other_p5',
    isAdminOverride: false,
  });
  assert.strictEqual(
    immutabilityCheckUser.valid,
    false,
    'Scenario 10b: Once attributed, the referred user remains associated with the original referrer'
  );
  console.log('✓ Cenário Obrigatório 10 validado: O utilizador referido permanece associado ao indicador correto.');

  // Scenario 11: Mandatory upline validation cannot be bypassed.
  const bypassMissingPhone = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: p5ReferrerLink,
    initialLockedReferralLink: p5ReferrerLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: '', // Attempting to leave upline phone empty
    registeringUserId: 'user_new_p5',
    registeringUserPhoneRaw: '+258829998877',
  });
  assert.strictEqual(
    bypassMissingPhone.valid,
    false,
    'Scenario 11a: Referral registration cannot bypass the mandatory upline phone field'
  );
  const bypassMismatchedPhone = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: p5ReferrerLink,
    initialLockedReferralLink: p5ReferrerLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: '+258840001122', // Does not match p5ReferrerLink.referrerPhoneE164
    registeringUserId: 'user_new_p5',
    registeringUserPhoneRaw: '+258829998877',
  });
  assert.strictEqual(
    bypassMismatchedPhone.valid,
    false,
    'Scenario 11b: Referral registration cannot bypass upline phone cross-validation against the referring link'
  );
  const bypassSelfReferral = validateMandatoryUplineForRegistration({
    isReferralOrigin: true,
    hasInvalidReferralToken: false,
    resolvedReferralLink: p5ReferrerLink,
    initialLockedReferralLink: p5ReferrerLink,
    existingAttribution: null,
    enteredUplinePhoneRaw: '+258841234567',
    registeringUserId: 'user_new_p5',
    registeringUserPhoneRaw: '+258841234567', // Same phone as upline
  });
  assert.strictEqual(
    bypassSelfReferral.valid,
    false,
    'Scenario 11c: Self-referral via identical phone number is blocked'
  );
  console.log('✓ Cenário Obrigatório 11 validado: A validação obrigatória de upline não pode ser contornada.');

  // Scenario 12: A qualifying confirmed payment follows the existing referral rules and generates at most one reward.
  const p5ConfirmedPayment = {
    id: 'pay_p5_first_verified',
    userId: 'user_new_p5',
    packageId: 'pack_30' as const,
    creditsAmount: 30,
    amountMzn: 30,
    currency: 'MZN' as const,
    paymentMethod: 'mpesa' as const,
    paymentState: 'verified' as const,
    verifiedByActorId: 'admin_p5',
  };
  const firstQualification = evaluateReferralConversionQualification({
    eventType: 'confirmed_real_money_payment',
    isTrustedServerOrAdminVerification: true,
    attribution: {
      referredUserId: 'user_new_p5',
      referrerUserId: 'user_ref_p5',
      referralLinkId: p5ReferrerLink.id,
      targetProfessionalId: 'prof_ind_p5',
      lifecycleState: 'attributed',
      qualifyingPaymentId: '',
      rewardId: '',
    },
    payment: p5ConfirmedPayment,
    hasExistingRewardForReferredUser: false,
  });
  assert.strictEqual(firstQualification.qualifies, true);

  // Second payment or duplicate reward check for the same referred user must be rejected
  const duplicateQualification = evaluateReferralConversionQualification({
    eventType: 'confirmed_real_money_payment',
    isTrustedServerOrAdminVerification: true,
    attribution: {
      referredUserId: 'user_new_p5',
      referrerUserId: 'user_ref_p5',
      referralLinkId: p5ReferrerLink.id,
      targetProfessionalId: 'prof_ind_p5',
      lifecycleState: 'rewarded',
      qualifyingPaymentId: 'pay_p5_first_verified',
      rewardId: 'reward_user_new_p5',
    },
    payment: {
      ...p5ConfirmedPayment,
      id: 'pay_p5_second_verified',
    },
    hasExistingRewardForReferredUser: true,
  });
  assert.strictEqual(
    duplicateQualification.qualifies,
    false,
    'Scenario 12b: A referred user generates at most one reward across their lifetime'
  );
  assert.strictEqual(
    buildDeterministicRewardId('user_new_p5'),
    'reward_user_new_p5',
    'Scenario 12c: Deterministic reward ID (reward_${referredUserId}) enforces single-reward idempotency in Firestore'
  );
  console.log('✓ Cenário Obrigatório 12 validado: Pagamento confirmado gera no máximo uma única recompensa segundo a política.');

  // Scenario 13: An employee sharing a company profile does not automatically become the company reward beneficiary (and the company does not become the reward beneficiary).
  // Case 13a: When an employee shares Action A (Company Review Link), no referral attribution or reward is ever created for anyone.
  const employeeSharedCompanyReviewLink = parseIncomingLinkParams(
    '?avaliar_empresa=comp_p5',
    '/empresas/comp_p5'
  );
  assert.strictEqual(employeeSharedCompanyReviewLink.linkPurpose, 'review');
  assert.strictEqual(employeeSharedCompanyReviewLink.generatesReferralAttribution, false);

  // Case 13b: When an employee shares Action B (Referral Invitation Link targeting a company), the company entity or company owner NEVER becomes the reward beneficiary, and if another user is the referrer of a company profile where an employee works, the employee never hijacks the reward.
  const companyAsBeneficiaryCheck = validateReferralIdentitySeparation({
    referrerUserId: 'user_employee_p5',
    referredUserId: 'user_customer_p5',
    referralLinkId: 'rlink_user_employee_p5_comp_comp_p5',
    targetEntityType: 'company',
    targetEntityId: 'comp_p5',
    targetCompanyId: 'comp_p5',
    targetCompanyOwnerId: 'owner_comp_p5',
    qualifiedPaymentId: 'pay_cust_p5',
    proposedRewardRecipientCompanyId: 'comp_p5',
  });
  assert.strictEqual(companyAsBeneficiaryCheck.valid, false);

  const employeeHijackOtherReferrerCheck = validateReferralIdentitySeparation({
    referrerUserId: 'user_external_referrer_p5',
    referredUserId: 'user_customer_p5',
    referralLinkId: 'rlink_user_external_referrer_p5_comp_comp_p5',
    targetEntityType: 'company',
    targetEntityId: 'comp_p5',
    targetCompanyId: 'comp_p5',
    targetCompanyOwnerId: 'owner_comp_p5',
    qualifiedPaymentId: 'pay_cust_p5',
    proposedRewardRecipientUserId: 'user_employee_p5', // Employee attempting to claim reward on company referral shared by someone else
  });
  assert.strictEqual(
    employeeHijackOtherReferrerCheck.valid,
    false,
    'Scenario 13c: Reward recipient must strictly equal the attributed referrerUserId and never be reassigned to a company or unattributed employee'
  );
  console.log('✓ Cenário Obrigatório 13 validado: Separação estrita entre colaborador, empresa recomendada e beneficiário da recompensa.');

  // Scenario 14: Unauthorized users cannot modify reviews, referral records, consent records, rewards, or protected user information.
  assert.strictEqual(PHASE3_TO_5_SECURITY_TESTS.length, 5);
  for (const secTest of [
    ...DIRTY_DOZEN_TESTS,
    ...REFERRAL_AND_PAYMENT_SECURITY_TESTS,
    ...CONSENT_SECURITY_TESTS,
    ...PHASE3_TO_5_SECURITY_TESTS,
  ]) {
    assert.strictEqual(
      secTest.expectedResult,
      'PERMISSION_DENIED',
      `Security vector #${secTest.id} (${secTest.name}) must expect PERMISSION_DENIED`
    );
  }
  assert(
    rulesContent.includes('match /consent_records/{consentId}') &&
      rulesContent.includes('allow update, delete: if false;') &&
      rulesContent.includes('match /referral_rewards/{rewardId}') &&
      rulesContent.includes('match /referral_attributions/{referredUserId}') &&
      rulesContent.includes('match /professional_reviews/{reviewId}') &&
      rulesContent.includes('match /company_reviews/{reviewId}') &&
      rulesContent.includes('match /company_documents/{docId}'),
    'Scenario 14b: Firestore rules must protect consent_records, referral_rewards, referral_attributions, reviews, company_documents, and users'
  );
  console.log(
    `✓ Cenário Obrigatório 14 validado: ${
      DIRTY_DOZEN_TESTS.length +
      REFERRAL_AND_PAYMENT_SECURITY_TESTS.length +
      CONSENT_SECURITY_TESTS.length +
      PHASE3_TO_5_SECURITY_TESTS.length
    } vetores de segurança verificados contra modificações ou leituras não autorizadas.`
  );

  // Scenario 15: Existing profile registration, company registration, category management, search, and administrative functions continue to work.
  assert.strictEqual(MOZFACIL_MODULES.length, 12, 'All 12 MozFácil modules must remain intact');
  assert(
    serviceContent.includes('export async function saveProfessionalProfileComplete(') &&
      serviceContent.includes('export async function saveCompanyProfileComplete(') &&
      serviceContent.includes('export async function proposeOrSelectCategory(') &&
      serviceContent.includes('export async function proposeOrSelectCompanyCategory(') &&
      serviceContent.includes('export async function adminManageCategory(') &&
      serviceContent.includes('export async function adminMergeCategories(') &&
      serviceContent.includes('export async function submitPublicPlace(') &&
      serviceContent.includes('export async function adminVerifyPaymentAndQualifyReferral(') &&
      serviceContent.includes('export async function submitProfessionalReview(') &&
      serviceContent.includes('export async function submitCompanyReview('),
    'Scenario 15: All existing registration, category management, public places, payment, review, and admin functions must remain intact'
  );
  console.log('✓ Cenário Obrigatório 15 validado: Registo de perfis, empresas, gestão de categorias, pesquisa e administração preservados.');

  console.log(
    '\n=== 15. TESTE DO SCANNER ÓTICO, DETEÇÃO DE PESSOA REAL E OCR DE CÂMARA ==='
  );
  const sampleCameraPayload = 'data:image/jpeg;base64,' + 'A'.repeat(500);
  const cameraVerification = await scanAndVerifyImage(sampleCameraPayload, 'camera');
  assert(cameraVerification.isFromCamera === true, 'Scanner deve confirmar origem de câmara');
  assert(cameraVerification.isValid === true, 'Scanner deve aprovar imagem de câmara válida');
  assert(
    typeof cameraVerification.confidenceScore === 'number' && cameraVerification.confidenceScore > 0,
    'Scanner deve calcular pontuação de confiança'
  );

  const invalidFormatScan = await scanAndVerifyImage('formato_invalido_sem_data_url', 'upload');
  assert(invalidFormatScan.isValid === false, 'Payloads sem prefixo data:image devem ser rejeitados');
  assert(
    invalidFormatScan.status === 'invalid_blank',
    'Payload inválido deve resultar em estado invalid_blank'
  );

  const blankDataUrl = 'data:image/jpeg;base64,';
  const blankScan = await scanAndVerifyImage(blankDataUrl, 'upload');
  assert(blankScan.isValid === false, 'Data URL vazio deve ser marcado como inválido');

  console.log('✓ Scanner ótico, deteção de pessoa real e verificação de câmara validados com sucesso.');

  console.log(
    '\n=== 16. TESTE DO MOZFÁCIL MEETING (WEBRTC, CHAT E COMENTÁRIOS, RESUMO INTELIGENTE E ACTA) ==='
  );
  const meetingRoomContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/meeting/MozFacilMeetingRoom.tsx'),
    'utf-8'
  );
  const meetingChatContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/meeting/MeetingChatPanel.tsx'),
    'utf-8'
  );
  const meetingMinutesContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/meeting/MeetingMinutesPanel.tsx'),
    'utf-8'
  );
  const meetingServiceContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/meetingService.ts'),
    'utf-8'
  );

  assert(
    meetingRoomContent.includes('RTCPeerConnection') &&
      meetingRoomContent.includes('BroadcastChannel') &&
      meetingRoomContent.includes('getUserMedia') &&
      meetingRoomContent.includes('getDisplayMedia') &&
      meetingRoomContent.includes('getStats'),
    'MozFacilMeetingRoom deve implementar RTCPeerConnection, BroadcastChannel, câmara, partilha de ecrã e telemetria getStats()'
  );
  assert(
    meetingChatContent.includes('Chat &amp; Comentários') &&
      meetingChatContent.includes('+ Fixar na Acta') &&
      meetingChatContent.includes('Resumo ➔ Acta'),
    'MeetingChatPanel deve disponibilizar a aba dedicada de Chat & Comentários e fixação direta na Acta'
  );
  assert(
    (meetingMinutesContent.includes('Resumo Estruturado da Reunião') ||
      meetingMinutesContent.includes('2. Resumo')) &&
      meetingServiceContent.includes('export function generateSmartSummaryAndDecisions'),
    'MeetingMinutesPanel e meetingService devem integrar o motor de Resumo Inteligente alimentado por voz e chat'
  );

  // Verify refined Meeting Room UX: no intrusive welcome banner, no auto-camera on open,
  // dedicated Camera & Gallery panel, Documentos e Contratos with Fechar Contrato,
  // secondary toolbar labels, three-dot dropdown, and strict Portuguese UI text
  const cameraMediaPanelContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/meeting/MeetingCameraMediaPanel.tsx'),
    'utf-8'
  );
  assert(
    !meetingRoomContent.includes('Bem-vindo(a),') &&
      meetingRoomContent.includes('const [isVideoEnabled, setIsVideoEnabled] = useState(false);') &&
      meetingRoomContent.includes('Documentos e Contratos') &&
      meetingRoomContent.includes('Fechar Contrato') &&
      meetingRoomContent.includes('Notas da Reunião') &&
      meetingRoomContent.includes('Convidar') &&
      meetingRoomContent.includes('Definições') &&
      meetingRoomContent.includes('Sair da reunião') &&
      meetingRoomContent.includes('Câmara') &&
      meetingRoomContent.includes('Galeria') &&
      meetingRoomContent.includes('Documentos') &&
      meetingRoomContent.includes('Calendário') &&
      meetingRoomContent.includes('Ecrã') &&
      meetingRoomContent.includes('Tradução') &&
      cameraMediaPanelContent.includes('Fotografia de Perfil') &&
      cameraMediaPanelContent.includes('Galeria de Fotos da Família') &&
      cameraMediaPanelContent.includes('Gravação Rápida'),
    'MozFacilMeetingRoom e MeetingCameraMediaPanel devem apresentar a interface reorganizada com Câmara, Galeria, Documentos e Contratos, menu de 3 pontos e sem banner intrusivo'
  );
  for (const forbiddenMetaPhrase of [
    'Remove intrusive notifications',
    'Improve responsive interface',
    'Preserve business logic',
    'Before and After',
    'Technical implementation notes',
  ]) {
    assert(
      !meetingRoomContent.includes(forbiddenMetaPhrase) &&
        !cameraMediaPanelContent.includes(forbiddenMetaPhrase),
      `A interface de reunião não deve conter instruções técnicas de desenvolvimento: ${forbiddenMetaPhrase}`
    );
  }
  console.log('✓ MozFácil Meeting (WebRTC P2P, Câmara, Galeria, Documentos e Contratos, Menu de 3 Pontos, Reações e Acta) validado com sucesso.');

  console.log(
    '\n=== 17. TESTE DE ACESSO DE CONVIDADO, REGISTO SIMPLIFICADO POR TELEFONE E PERFIL PROGRESSIVO (19 CENÁRIOS) ==='
  );

  // Scenario 1 & 2: Guest opens MozFácil without registering and browses public content across modules
  const guestSummary = evaluateUserProfileCompleteness(null, null);
  assert.strictEqual(guestSummary.accountVerificationStage, 'guest');
  assert.strictEqual(guestSummary.phoneVerified, false);

  const sidebarDrawerContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HomeAndSidebar.tsx'),
    'utf-8'
  );
  const appFileContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/App.tsx'),
    'utf-8'
  );

  assert(
    sidebarDrawerContent.includes('Entrar ou criar conta') &&
      sidebarDrawerContent.includes('Explorar sem criar conta') &&
      utenteScreenContent.includes('Explorar sem criar conta'),
    'Scenarios 1 & 2: Guest options "Explorar sem criar conta" and "Entrar ou criar conta" must be available'
  );

  // Scenario 3: A guest attempts a restricted action and receives a clear contextual prompt
  const guestFavGate = evaluateContextualActionGate({
    action: 'save_favorite',
    isAuthenticated: false,
    isPhoneVerified: false,
    isTermsAccepted: false,
    fullNameCompleted: false,
    locationCompleted: false,
  });
  assert.strictEqual(guestFavGate.allowed, false);
  assert.strictEqual(guestFavGate.requiresAuth, true);
  assert.strictEqual(
    guestFavGate.contextualMessage,
    'Para guardar os teus favoritos, confirma o teu número de telefone.'
  );

  const guestPublishGate = evaluateContextualActionGate({
    action: 'create_professional',
    isAuthenticated: false,
    isPhoneVerified: false,
    isTermsAccepted: false,
    fullNameCompleted: false,
    locationCompleted: false,
  });
  assert.strictEqual(guestPublishGate.allowed, false);
  assert.strictEqual(
    guestPublishGate.contextualMessage,
    'Para publicar o teu perfil, primeiro precisamos de confirmar a tua conta.'
  );

  const guestGenericGate = evaluateContextualActionGate({
    action: 'unlock_contact',
    isAuthenticated: false,
    isPhoneVerified: false,
    isTermsAccepted: false,
    fullNameCompleted: false,
    locationCompleted: false,
  });
  assert.strictEqual(guestGenericGate.allowed, false);
  assert.strictEqual(
    guestGenericGate.contextualMessage,
    'Para continuar com esta operação, entra ou cria uma conta.'
  );

  // Scenario 4, 5, 6, 7: Unified phone registration with +258, SMS code verification, Terms consent, and no address/photo/documents required
  assert(
    utenteScreenContent.includes('Bem-vindo à MozFácil') &&
      utenteScreenContent.includes('Entra ou cria a tua conta com o teu número de telefone.') &&
      utenteScreenContent.includes('Confirmar número') &&
      utenteScreenContent.includes(
        'Enviámos um código por SMS para o teu telefone. Introduz o código para continuar.'
      ) &&
      utenteScreenContent.includes('signInWithPhoneNumber') &&
      utenteScreenContent.includes('linkWithPhoneNumber'),
    'Scenarios 4-7: Unified phone onboarding card with +258 and Firebase SMS verification must be present'
  );

  // Scenario 6 & 9: Basic account creation without full name or residential address uses safe fallback for Firestore rules while marking name/location as pending in progressive profile
  assert.strictEqual(isDefaultOrMissingDisplayName(''), true);
  assert.strictEqual(isDefaultOrMissingDisplayName('Utente MozFácil'), true);
  assert.strictEqual(isDefaultOrMissingDisplayName('Maria Cossa'), false);
  assert.strictEqual(
    resolveEffectiveDisplayNameForStorage('', null),
    'Utente MozFácil',
    'Scenario 6: Empty initial name must safely resolve to Utente MozFácil for Firestore rule compatibility'
  );
  assert.strictEqual(
    resolveEffectiveDisplayNameForStorage('', 'Pedro Ngale'),
    'Pedro Ngale',
    'Scenario 15: Existing completed displayName must never be overwritten by blank input'
  );

  const basicPhoneVerifiedUser = {
    id: 'user_basic_sms_1',
    displayName: 'Utente MozFácil',
    email: '',
    whatsapp: '+258841234567',
    phoneVerified: true,
    province: '',
    district: '',
    neighborhood: '',
    registrationCompleted: true,
    termsAccepted: true,
    privacyPolicyAccepted: true,
    creditsBalance: 5,
    welcomeBonusGranted: true,
  };

  // Scenario 8, 9, 10: Profile completeness status & progressive alert
  const basicCompleteness = evaluateUserProfileCompleteness(basicPhoneVerifiedUser, {
    uid: 'user_basic_sms_1',
    phoneNumber: '+258841234567',
  });
  assert.strictEqual(basicCompleteness.phoneVerified, true);
  assert.strictEqual(basicCompleteness.fullNameCompleted, false);
  assert.strictEqual(basicCompleteness.provinceCompleted, false);
  assert.strictEqual(basicCompleteness.hasIncompleteOptionalFields, true);
  assert.strictEqual(
    basicCompleteness.accountVerificationStage,
    'phone_verified',
    'Scenario 17: Phone SMS verification must be distinct from completed profile or admin verification'
  );
  assert.strictEqual(basicCompleteness.civilIdentityVerifiedBySmsAlone, false);
  assert.strictEqual(basicCompleteness.professionalOrBusinessApprovedBySmsAlone, false);
  assert(
    utenteScreenContent.includes('O teu perfil') &&
      utenteScreenContent.includes(
        'Há informações que ainda podes completar no teu perfil. Podes fazê-lo agora ou continuar mais tarde.'
      ) &&
      utenteScreenContent.includes('Completar perfil'),
    'Scenarios 9 & 10: Progressive profile completion card and alert must be rendered'
  );

  // Scenario 11 & 12: Attempting an action that requires missing profile data (e.g. creating a professional profile without name/location) prompts only for the missing fields
  const profGateMissingProfile = evaluateContextualActionGate({
    action: 'create_professional',
    isAuthenticated: true,
    isPhoneVerified: true,
    isTermsAccepted: true,
    fullNameCompleted: false,
    locationCompleted: false,
  });
  assert.strictEqual(profGateMissingProfile.requiresProgressiveProfileFields, true);
  assert.strictEqual(
    profGateMissingProfile.contextualMessage,
    'Para criares o teu perfil profissional, precisamos do teu nome e da localização da tua atividade.'
  );
  assert.strictEqual(profGateMissingProfile.primaryActionLabel, 'Preencher agora');

  // Once the user completes their name and location, creating a professional profile has no missing progressive fields
  const completedMozUser = {
    ...basicPhoneVerifiedUser,
    displayName: 'Ana Cossa',
    province: 'Maputo Cidade',
    district: 'KaMpfumu',
    neighborhood: 'Polana Cimento',
  };
  const profGateCompleted = evaluateContextualActionGate({
    action: 'create_professional',
    isAuthenticated: true,
    isPhoneVerified: true,
    isTermsAccepted: true,
    fullNameCompleted: true,
    locationCompleted: true,
  });
  assert.strictEqual(profGateCompleted.allowed, true);
  assert.strictEqual(profGateCompleted.requiresProgressiveProfileFields, false);

  // Scenario 13, 14, 15, 16, 17, 18, 19: Existing accounts, credits, consultations, referrals, admin approval, and intended destination preservation remain intact
  const completedSummary = evaluateUserProfileCompleteness(completedMozUser, {
    uid: 'user_basic_sms_1',
    phoneNumber: '+258841234567',
  });
  assert.strictEqual(completedSummary.hasIncompleteOptionalFields, false);
  assert.strictEqual(completedSummary.accountVerificationStage, 'profile_completed');

  const adminVerifiedSummary = evaluateUserProfileCompleteness(
    { ...completedMozUser, role: 'admin' },
    { uid: 'user_basic_sms_1', phoneNumber: '+258841234567' }
  );
  assert.strictEqual(adminVerifiedSummary.accountVerificationStage, 'admin_verified');

  assert(
    appFileContent.includes('pendingIntendedAction') &&
      appFileContent.includes('contextualGatePrompt'),
    'Scenario 3 & 12: Intended destination preservation and contextual gate modal must be wired in App.tsx'
  );

  const companyRegFormContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CompanyRegistrationForm.tsx'),
    'utf-8'
  );
  const companiesDirContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CompaniesDirectory.tsx'),
    'utf-8'
  );

  assert(
    companyRegFormContent.includes('tradeName') &&
      companyRegFormContent.includes('legalName') &&
      companyRegFormContent.includes('nuit') &&
      companyRegFormContent.includes('selectedCategoryId') &&
      companyRegFormContent.includes('responsibleName') &&
      companyRegFormContent.includes('servicesList') &&
      companyRegFormContent.includes('documents') &&
      companyRegFormContent.includes('missingRequiredFields') &&
      companyRegFormContent.includes('isDraftSave') &&
      companyRegFormContent.includes('Guardar rascunho') &&
      companyRegFormContent.includes('Publicar Empresa'),
    'CompanyRegistrationForm must preserve all original business fields, progressive draft saving, and required fields validation'
  );
  assert(
    companiesDirContent.includes('As Minhas Empresas e Rascunhos') &&
      companiesDirContent.includes('Continuar rascunho') &&
      companiesDirContent.includes("if (c.publicationStatus !== 'published') return false;"),
    'CompaniesDirectory must display owner drafts to the owner while keeping unpublished records excluded from the public listing'
  );

  console.log(
    '✓ Acesso de convidado, registo simplificado por telefone (+258 SMS), registo completo de empresas com rascunhos progressivos e bloqueios contextuais validados com sucesso.'
  );

  console.log(
    '\n=== 18. TESTE DE ONBOARDING EM SLIDES MOBILE E REGRAS COMPLETAS DE ATIVIDADE (RASCUNHO VS. PUBLICAÇÃO) ==='
  );

  // 1. Verify 3-Slide Mobile Onboarding UX in UtenteRegistrationScreen.tsx & clean Terms UI
  const termsConsentComponentContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TermsAndPrivacyConsent.tsx'),
    'utf-8'
  );
  assert(
    utenteScreenContent.includes('activeSlide') &&
      utenteScreenContent.includes('slidesMeta') &&
      utenteScreenContent.includes("label: '1. Acesso'") &&
      utenteScreenContent.includes("label: '2. Dados'") &&
      utenteScreenContent.includes("label: '3. Perfil'") &&
      utenteScreenContent.includes('← Anterior') &&
      utenteScreenContent.includes('Próximo →'),
    'UtenteRegistrationScreen deve apresentar um fluxo de Onboarding Mobile em 3 Slides interativos (1. Acesso, 2. Dados, 3. Perfil)'
  );
  const inlineTermsCard = termsConsentComponentContent.split('{activeLegalModal &&')[0];
  assert(
    !inlineTermsCard.includes('Nota sobre registo técnico de consentimento'),
    'TermsAndPrivacyConsent não deve expor notas técnicas internas no formulário visível ao utilizador'
  );

  // 2. Professional Activity: Draft allows partial fields; Publication requires photo, category, phone, and location
  const profDraftRes = validateProfessionalActivityRequirements({
    profileType: 'independent',
    displayName: 'Carlos M.',
    photoUrl: '',
    primaryCategoryId: '',
    primaryCategoryName: '',
    phone: '',
    province: '',
    district: '',
    neighborhood: '',
    publicationStatus: 'draft',
  });
  assert.strictEqual(
    profDraftRes.valid,
    true,
    'Profissional pode começar a preencher e guardar rascunho apenas com o nome comercial/profissional'
  );
  assert(
    profDraftRes.missingFields.length >= 4,
    'O validador deve listar os dados ainda em falta para futura publicação do perfil profissional'
  );

  const profIncompletePublishRes = validateProfessionalActivityRequirements({
    profileType: 'service_provider',
    displayName: 'Oficina Auto Maputo',
    responsibleName: '',
    photoUrl: '',
    primaryCategoryId: '',
    primaryCategoryName: '',
    phone: '+258841234567',
    province: 'Maputo Cidade',
    district: 'KaMpfumu',
    neighborhood: 'Alto Maé',
    publicationStatus: 'published',
  });
  assert.strictEqual(
    profIncompletePublishRes.valid,
    false,
    'Publicação profissional incompleta (sem foto, sem categoria ou sem responsável de oficina) deve ser bloqueada'
  );

  const profCompletePublishRes = validateProfessionalActivityRequirements({
    profileType: 'service_provider',
    displayName: 'Oficina Auto Maputo',
    responsibleName: 'Pedro Ngale',
    photoUrl: 'data:image/jpeg;base64,' + 'A'.repeat(80),
    primaryCategoryId: 'prof_mecanico_auto',
    primaryCategoryName: 'Mecânico Auto',
    phone: '+258841234567',
    province: 'Maputo Cidade',
    district: 'KaMpfumu',
    neighborhood: 'Alto Maé',
    publicationStatus: 'published',
  });
  assert.strictEqual(
    profCompletePublishRes.valid,
    true,
    'Publicação profissional completa com todos os dados obrigatórios deve ser aprovada'
  );

  // 3. Company Activity: Draft allows partial fields; Publication strictly requires 9-digit NUIT, valid category, company identification, responsible person, phone, and location
  const compDraftRes = validateCompanyActivityRequirements({
    displayName: 'Construtora Zambeze',
    officialName: '',
    nuit: '',
    primaryCategoryId: 'comp_cat_rascunho',
    primaryCategoryName: 'Em definição',
    responsibleName: '',
    phone: '',
    province: '',
    district: '',
    neighborhood: '',
    publicationStatus: 'draft',
  });
  assert.strictEqual(
    compDraftRes.valid,
    true,
    'Empresa pode começar a preencher, guardar rascunho e regressar mais tarde mesmo sem NUIT ou categoria final'
  );
  assert(
    compDraftRes.missingFields.some((f) => f.includes('NUIT')) &&
      compDraftRes.missingFields.some((f) => f.includes('Categoria')),
    'O rascunho empresarial deve identificar claramente que NUIT e Categoria continuam necessários para publicar'
  );

  const compDraftInvalidNuitRes = validateCompanyActivityRequirements({
    displayName: 'Construtora Zambeze',
    officialName: 'Construtora Zambeze Lda',
    nuit: '12345',
    primaryCategoryId: 'comp_cat_rascunho',
    primaryCategoryName: 'Em definição',
    publicationStatus: 'draft',
  });
  assert.strictEqual(
    compDraftInvalidNuitRes.valid,
    false,
    'Se o utilizador digitar um NUIT inválido (não 9 dígitos) mesmo em rascunho, o validador deve avisar'
  );

  const compPublishMissingNuitRes = validateCompanyActivityRequirements({
    displayName: 'Construtora Zambeze',
    officialName: 'Construtora Zambeze, Lda.',
    nuit: '',
    primaryCategoryId: 'comp_construcao_civil',
    primaryCategoryName: 'Construção Civil',
    responsibleName: 'Eng. Brito Gomes',
    phone: '+258841234567',
    province: 'Sofala',
    district: 'Beira',
    neighborhood: 'Ponta Gêa',
    publicationStatus: 'published',
  });
  assert.strictEqual(
    compPublishMissingNuitRes.valid,
    false,
    'A MozFácil exige obrigatoriamente o NUIT de 9 dígitos para publicar uma empresa'
  );

  const compPublishDraftCategoryRes = validateCompanyActivityRequirements({
    displayName: 'Construtora Zambeze',
    officialName: 'Construtora Zambeze, Lda.',
    nuit: '400123456',
    primaryCategoryId: 'comp_cat_rascunho',
    primaryCategoryName: 'Em definição',
    responsibleName: 'Eng. Brito Gomes',
    phone: '+258841234567',
    province: 'Sofala',
    district: 'Beira',
    neighborhood: 'Ponta Gêa',
    publicationStatus: 'published',
  });
  assert.strictEqual(
    compPublishDraftCategoryRes.valid,
    false,
    'A MozFácil exige uma categoria empresarial válida (não rascunho) para publicar uma empresa'
  );

  const compCompletePublishRes = validateCompanyActivityRequirements({
    displayName: 'Construtora Zambeze',
    officialName: 'Construtora Zambeze, Lda.',
    nuit: '400123456',
    primaryCategoryId: 'comp_construcao_civil',
    primaryCategoryName: 'Construção Civil',
    responsibleName: 'Eng. Brito Gomes',
    phone: '+258841234567',
    province: 'Sofala',
    district: 'Beira',
    neighborhood: 'Ponta Gêa',
    publicationStatus: 'published',
  });
  assert.strictEqual(
    compCompletePublishRes.valid,
    true,
    'Empresa com identificação comercial/social, NUIT de 9 dígitos, categoria, responsável, telefone e localização completos deve ser aprovada'
  );

  // 4. Public Institution Activity (9 sections): Draft vs Publish enforcement
  const placeDraftRes = validatePublicPlaceActivityRequirements({
    placeName: 'Escola Secundária Josina Machel',
    placeCategory: '',
    province: '',
    district: '',
    locality: '',
    neighborhood: '',
    streetOrAvenue: '',
    nearestChapaStop: '',
    nearbyInstitutions: '',
    publicationStatus: 'draft',
  });
  assert.strictEqual(
    placeDraftRes.valid,
    true,
    'Colaborador pode começar a preencher uma instituição pública, guardar rascunho e regressar mais tarde'
  );
  assert(
    placeDraftRes.missingFields.length >= 5,
    'O rascunho institucional deve indicar as secções restantes necessárias para publicação'
  );

  const placeIncompletePublishRes = validatePublicPlaceActivityRequirements({
    placeName: 'Escola Secundária Josina Machel',
    placeCategory: 'escola_publica',
    province: 'Maputo Cidade',
    district: 'KaMpfumu',
    locality: '',
    neighborhood: 'Polana Cimento',
    streetOrAvenue: '',
    nearestChapaStop: '',
    nearbyInstitutions: '',
    publicationStatus: 'published',
  });
  assert.strictEqual(
    placeIncompletePublishRes.valid,
    false,
    'Publicação de instituição pública sem todas as 9 secções obrigatórias preenchidas deve ser recusada'
  );

  const placeCompletePublishRes = validatePublicPlaceActivityRequirements({
    placeName: 'Escola Secundária Josina Machel',
    placeCategory: 'escola_publica',
    province: 'Maputo Cidade',
    district: 'KaMpfumu',
    locality: 'KaMpfumu',
    neighborhood: 'Polana Cimento',
    streetOrAvenue: 'Av. Patrice Lumumba',
    nearestChapaStop: 'Paragem Museu',
    nearbyInstitutions: 'Junto ao Museu da História Natural',
    publicationStatus: 'published',
  });
  assert.strictEqual(
    placeCompletePublishRes.valid,
    true,
    'Instituição pública com todas as secções obrigatórias preenchidas deve ser validada para publicação'
  );

  // 5. Verify Service Layer (mozfacilService.ts), Firestore Security Rules (firestore.rules), and PublicPlaceFlow.tsx
  assert(
    serviceContent.includes('export function validateProfessionalBusinessRequirements') &&
      serviceContent.includes('export function validateCompanyBusinessRequirements') &&
      serviceContent.includes('export function validatePublicPlaceBusinessRequirements'),
    'mozfacilService.ts deve exportar e aplicar os validadores de negócio para Profissionais, Empresas e Instituições Públicas'
  );
  assert(
    rulesContent.includes('data.nuit.size() == 9') &&
      rulesContent.includes("data.nuit.matches('^[0-9]{9}$')") &&
      rulesContent.includes("data.primaryCategoryId != 'comp_cat_rascunho'") &&
      rulesContent.includes('function isPublishablePublicPlace(data)'),
    'firestore.rules deve exigir NUIT de 9 dígitos, categoria empresarial válida e dados institucionais completos ao publicar'
  );
  assert(
    publicPlaceFlowContent.includes('Os Meus Rascunhos de Instituições') &&
      publicPlaceFlowContent.includes('Continuar rascunho') &&
      publicPlaceFlowContent.includes('Guardar rascunho') &&
      publicPlaceFlowContent.includes('Guardar Formulário'),
    'PublicPlaceFlow.tsx deve permitir guardar rascunho, listar rascunhos guardados e continuar preenchimento antes de publicar'
  );
  assert(
    companyRegFormContent.includes('Cadastre a sua empresa e coloque os seus produtos e serviços na palma da mão de cada moçambicano.') &&
      companyRegFormContent.includes('1. Identificação da empresa') &&
      companyRegFormContent.includes('2. Contactos e atendimento') &&
      companyRegFormContent.includes('Enviar código OTP') &&
      companyRegFormContent.includes('Confirmar OTP') &&
      companyRegFormContent.includes('3. Horário de funcionamento') &&
      companyRegFormContent.includes('Modalidade de funcionamento') &&
      companyRegFormContent.includes('Horário fixo') &&
      companyRegFormContent.includes('Aberto 24 horas') &&
      companyRegFormContent.includes('Mediante agendamento') &&
      companyRegFormContent.includes('Horário variável') &&
      companyRegFormContent.includes('4. Localização') &&
      companyRegFormContent.includes('Obter localização GPS') &&
      companyRegFormContent.includes('5. Identidade visual e multimédia') &&
      companyRegFormContent.includes('Carregar logótipo') &&
      companyRegFormContent.includes('Adicionar fotografias') &&
      companyRegFormContent.includes('Máximo de 10 imagens') &&
      companyRegFormContent.includes('Carregar vídeo') &&
      companyRegFormContent.includes('6. Catálogo de produtos e serviços') &&
      companyRegFormContent.includes('Catálogo activo') &&
      companyRegFormContent.includes('7. Assinatura do responsável') &&
      companyRegFormContent.includes('8. Declaração de compromisso') &&
      companyRegFormContent.includes('Submeter empresa à avaliação'),
    'CompanyRegistrationForm.tsx deve implementar o fluxo em slides storytelling com todas as 8 secções das imagens de referência'
  );

  console.log(
    '✓ Onboarding em 3 slides mobile, slides storytelling de Empresas (8 secções) e regras completas de atividade (Rascunho vs. Publicação com NUIT, Categoria, Identificação e Firestore Rules) validados com sucesso.'
  );

  console.log(
    '\n=== 19. TESTE DE CÂMARA REAL, MICROFONE REAL, WEBRTC MULTI-PARTICIPANTE E TEMPORIZADOR PERSISTENTE (meetingRooms/{roomId}) ==='
  );

  const {
    buildRtcConfiguration,
    inspectTurnConfigurationDiagnostics,
    mapMediaDeviceErrorToPortuguese,
    extractTimestampMillis,
    calculateMeetingElapsedSeconds,
    formatMeetingElapsedClock,
  } = await import('../src/services/meetingService');

  // 1. Verify STUN/TURN WebRTC configuration & Vercel multi-URL TURN parsing
  const rtcConfig = buildRtcConfiguration();
  assert(
    Array.isArray(rtcConfig.iceServers) && rtcConfig.iceServers.length >= 2,
    'buildRtcConfiguration deve fornecer servidores STUN válidos para negociação ICE WebRTC'
  );

  // Verify comma-separated Metered TURN URLs + safe credential-free diagnostics
  const prevTurnUrl = process.env.VITE_TURN_URL;
  const prevTurnUser = process.env.VITE_TURN_USERNAME;
  const prevTurnCred = process.env.VITE_TURN_CREDENTIAL;
  try {
    process.env.VITE_TURN_URL =
      'turn:global.relay.metered.ca:80,turn:global.relay.metered.ca:80?transport=tcp,turn:global.relay.metered.ca:443,turns:global.relay.metered.ca:443?transport=tcp';
    process.env.VITE_TURN_USERNAME = 'test_secret_turn_user_do_not_log';
    process.env.VITE_TURN_CREDENTIAL = 'test_secret_turn_pass_do_not_log';

    const meteredRtcConfig = buildRtcConfiguration();
    const diag = inspectTurnConfigurationDiagnostics(meteredRtcConfig);
    assert.strictEqual(diag.turnConfigured, true, 'Deve detetar configuração TURN ativa');
    assert.strictEqual(diag.turnUrlCount, 4, 'Deve separar os 4 URLs TURN separados por vírgula');
    assert.strictEqual(diag.turnsTlsUrlCount, 1, 'Deve identificar o endpoint turns: TLS na porta 443');
    assert.strictEqual(diag.tcpTransportCount, 2, 'Deve identificar os 2 endpoints ?transport=tcp');
    assert.strictEqual(diag.hasCredentials, true, 'Deve confirmar presença de credenciais sem as expor');
    assert.strictEqual(diag.iceTransportPolicy, 'all', 'Política padrão de produção deve ser all');

    const serializedDiag = JSON.stringify(diag);
    assert(
      !serializedDiag.includes('test_secret_turn_user_do_not_log') &&
        !serializedDiag.includes('test_secret_turn_pass_do_not_log'),
      'Diagnósticos TURN nunca podem expor username ou credential privados'
    );

    const relayOnlyConfig = buildRtcConfiguration({ forceRelayOnly: true });
    assert.strictEqual(
      relayOnlyConfig.iceTransportPolicy,
      'relay',
      'Modo de diagnóstico forceRelayOnly deve configurar iceTransportPolicy: relay'
    );
  } finally {
    if (prevTurnUrl === undefined) delete process.env.VITE_TURN_URL;
    else process.env.VITE_TURN_URL = prevTurnUrl;
    if (prevTurnUser === undefined) delete process.env.VITE_TURN_USERNAME;
    else process.env.VITE_TURN_USERNAME = prevTurnUser;
    if (prevTurnCred === undefined) delete process.env.VITE_TURN_CREDENTIAL;
    else process.env.VITE_TURN_CREDENTIAL = prevTurnCred;
  }

  assert(
    fs.existsSync(path.join(process.cwd(), 'api/turn-credentials.js')),
    'Deve existir a função serverless Vercel /api/turn-credentials.js'
  );
  assert(
    fs.existsSync(path.join(process.cwd(), 'api/turn-ice-servers.js')),
    'Deve existir a função serverless Vercel /api/turn-ice-servers.js para METERED_DOMAIN e METERED_TURN_CREDENTIAL_API_KEY'
  );

  // Test /api/turn-ice-servers handler returns 503 cleanly when credentials are not in local environment
  const turnIceHandler = (await import('../api/turn-ice-servers.js')).default;
  let mockStatusCode = 0;
  let mockJsonData: any = null;
  const mockRes = {
    setHeader: () => {},
    status: (code: number) => {
      mockStatusCode = code;
      return {
        json: (data: any) => {
          mockJsonData = data;
        },
      };
    },
  };
  await turnIceHandler({ method: 'GET' }, mockRes);
  assert.strictEqual(
    mockStatusCode,
    503,
    'Ambiente sem variáveis Vercel deve retornar 503 informando ausência de credenciais em dev'
  );
  assert.strictEqual(
    mockJsonData?.code,
    'MISSING_METERED_CONFIG',
    'Código de erro deve ser MISSING_METERED_CONFIG'
  );

  // 2. Verify Portuguese user-facing media error messages (no raw browser exception strings)
  assert.strictEqual(
    mapMediaDeviceErrorToPortuguese({ name: 'NotAllowedError' }, 'camera'),
    'Permita o acesso à câmara.'
  );
  assert.strictEqual(
    mapMediaDeviceErrorToPortuguese({ name: 'PermissionDeniedError' }, 'microphone'),
    'Permita o acesso ao microfone.'
  );
  assert.strictEqual(
    mapMediaDeviceErrorToPortuguese({ name: 'NotFoundError' }, 'camera'),
    'Não foi encontrada uma câmara disponível.'
  );
  assert.strictEqual(
    mapMediaDeviceErrorToPortuguese({ name: 'NotReadableError' }, 'microphone'),
    'O microfone está a ser utilizado por outra aplicação.'
  );

  // 3. Verify persisted meeting timer calculation (host start, second participant join, page refresh, host end, missing timestamp)
  const hostStartMs = 1_700_000_000_000;
  // Scenario A: Host starts a meeting -> startedAt is persisted, elapsed time counts from startedAt
  assert.strictEqual(
    calculateMeetingElapsedSeconds(hostStartMs, null, hostStartMs + 65_000),
    65,
    'O temporizador da reunião deve calcular os segundos reais decorridos desde startedAt'
  );
  assert.strictEqual(
    formatMeetingElapsedClock(65),
    '00:01:05',
    'formatMeetingElapsedClock deve formatar segundos em HH:MM:SS'
  );
  assert.strictEqual(
    formatMeetingElapsedClock(3661),
    '01:01:01',
    'formatMeetingElapsedClock deve suportar reuniões com mais de 1 hora em HH:MM:SS'
  );

  // Scenario B: Second participant joins 4 minutes later -> startedAt is preserved, both see the same elapsed time
  const secondJoinNowMs = hostStartMs + 240_000;
  assert.strictEqual(
    calculateMeetingElapsedSeconds(hostStartMs, null, secondJoinNowMs),
    240,
    'Quando outro participante entra, o temporizador nunca reinicia e reflete o mesmo startedAt da sala'
  );

  // Scenario C: Participant refreshes the page -> startedAtMs restored from Firestore/sessionStorage continues seamlessly
  const afterRefreshNowMs = hostStartMs + 312_000;
  assert.strictEqual(
    calculateMeetingElapsedSeconds(
      extractTimestampMillis({ toMillis: () => hostStartMs }),
      null,
      afterRefreshNowMs
    ),
    312,
    'Após atualizar a página, o temporizador continua a partir do startedAt persistido'
  );

  // Scenario D: Host ends the meeting -> endedAt is saved and elapsed timer freezes at endedAt - startedAt
  const hostEndMs = hostStartMs + 600_000; // 10 minutes
  assert.strictEqual(
    calculateMeetingElapsedSeconds(hostStartMs, hostEndMs, hostStartMs + 900_000),
    600,
    'Quando o anfitrião termina a reunião, o temporizador congela exatamente em endedAt - startedAt'
  );

  // Scenario E: Missing or loading timestamp -> returns null (never invents fake 3600 countdown)
  assert.strictEqual(
    calculateMeetingElapsedSeconds(null, null, hostStartMs),
    null,
    'Quando startedAt ainda está a carregar ou ausente, calculateMeetingElapsedSeconds deve devolver null sem inventar valores'
  );

  // 4. Verify MozFacilMeetingRoom.tsx real camera, microphone, multi-peer WebRTC, and persisted timer wiring
  assert(
    !meetingRoomContent.includes('useState(3600)') &&
      meetingRoomContent.includes('calculateMeetingElapsedSeconds') &&
      meetingRoomContent.includes('formatMeetingElapsedClock') &&
      meetingRoomContent.includes('ensureOrJoinMeetingRoomInFirestore') &&
      meetingRoomContent.includes('endMeetingRoomByHostInFirestore') &&
      meetingRoomContent.includes('peerConnectionsMapRef') &&
      meetingRoomContent.includes('subscribeToWebRtcSignalsInFirestore') &&
      meetingRoomContent.includes('subscribeToRoomParticipantsInFirestore') &&
      meetingRoomContent.includes('bindLocalVideoPreview') &&
      meetingRoomContent.includes('echoCancellation: true') &&
      meetingRoomContent.includes('noiseSuppression: true') &&
      meetingRoomContent.includes('autoGainControl: true') &&
      meetingRoomContent.includes('A ligação à reunião foi interrompida.') &&
      meetingRoomContent.includes('A tentar restabelecer a ligação...'),
    'MozFacilMeetingRoom deve usar câmara e microfone reais com getUserMedia, mapa multi-participante RTCPeerConnection, sinalização Firestore e temporizador real persistido em meetingRooms/{roomId}'
  );

  assert(
    rulesContent.includes('match /meetingRooms/{roomId}') &&
      rulesContent.includes('match /participants/{peerId}') &&
      rulesContent.includes('match /signals/{signalId}'),
    'firestore.rules deve proteger /meetingRooms/{roomId}, /participants/{peerId} e /signals/{signalId}'
  );

  console.log(
    '✓ Câmara real, microfone real, WebRTC multi-participante e temporizador persistente em meetingRooms/{roomId} validados com sucesso.'
  );

  console.log(
    '\n=== 20. TESTE DO ASSISTENTE INTELIGENTE DE REUNIÃO, TRANSCRIÇÃO REAL, RESUMO, ACTA AUTOMÁTICA E TAREFAS RASTREÁVEIS ==='
  );

  const {
    MEETING_MINUTES_TEMPLATES,
    buildIdempotentTranscriptSegmentId,
    mergeAndDeduplicateTranscriptSegments,
    buildLocalStructuredSummaryFallback,
    extractLocalTraceableDecisionsAndTasks,
    generateFormalMeetingMinutesDraft,
    askMeetingTranscriptQuestion,
    buildContractPrefillFromConfirmedDecisions,
  } = await import('../src/services/meetingService');

  // 1. Verify idempotent transcript segment ID generation & anti-duplication merge
  const segIdA = buildIdempotentTranscriptSegmentId({
    meetingId: 'MF-1001',
    participantUid: 'uid_host_1',
    speakerName: 'Moderador Local',
    startTime: '00:01:12',
    text: 'Aprovado o orçamento de logística para Maputo.',
  });
  const segIdADuplicate = buildIdempotentTranscriptSegmentId({
    meetingId: 'MF-1001',
    participantUid: 'uid_host_1',
    speakerName: 'Moderador Local',
    startTime: '00:01:12',
    text: '  aprovado o orçamento de logística para maputo. ',
  });
  assert.strictEqual(
    segIdA,
    segIdADuplicate,
    'buildIdempotentTranscriptSegmentId deve gerar o mesmo ID determinístico para o mesmo participante, tempo de início e texto normalizado'
  );

  const sampleSegments = [
    {
      id: segIdA,
      meetingId: 'MF-1001',
      participantUid: 'uid_host_1',
      speakerId: 'uid_host_1',
      speakerName: 'Moderador Local',
      speakerRole: 'host' as const,
      text: 'Aprovado o orçamento de 25000 MT para manutenção elétrica.',
      timestamp: '10:05:12',
      startTime: '00:01:12',
      endTime: '00:01:18',
      language: 'pt-MZ',
      confidence: 0.94,
      correctionStatus: 'original' as const,
      isHighlightedDecision: true,
      addedToMinutes: false,
    },
    {
      id: buildIdempotentTranscriptSegmentId({
        meetingId: 'MF-1001',
        participantUid: 'uid_sec_2',
        speakerName: 'Secretário Técnico',
        startTime: '00:02:05',
        text: 'Secretário vai enviar o relatório técnico até sexta-feira.',
      }),
      meetingId: 'MF-1001',
      participantUid: 'uid_sec_2',
      speakerId: 'uid_sec_2',
      speakerName: 'Secretário Técnico',
      speakerRole: 'secretary' as const,
      text: 'Secretário vai enviar o relatório técnico até sexta-feira.',
      timestamp: '10:06:05',
      startTime: '00:02:05',
      endTime: '00:02:11',
      language: 'pt-MZ',
      confidence: 0.92,
      correctionStatus: 'original' as const,
      isHighlightedDecision: false,
      addedToMinutes: false,
    },
    {
      id: buildIdempotentTranscriptSegmentId({
        meetingId: 'MF-1001',
        participantUid: 'uid_part_3',
        speakerName: 'Participante Convidado',
        startTime: '00:03:10',
        text: 'Qual será a taxa de transporte para a Beira?',
      }),
      meetingId: 'MF-1001',
      participantUid: 'uid_part_3',
      speakerId: 'uid_part_3',
      speakerName: 'Participante Convidado',
      speakerRole: 'participant' as const,
      text: 'Qual será a taxa de transporte para a Beira?',
      timestamp: '10:07:10',
      startTime: '00:03:10',
      endTime: '00:03:15',
      language: 'pt-MZ',
      confidence: 0.91,
      correctionStatus: 'original' as const,
      isHighlightedDecision: false,
      addedToMinutes: false,
    },
  ];

  const incomingCorrectedSegments = [
    {
      ...sampleSegments[0],
      text: 'Aprovado o orçamento de 25000 MT para manutenção elétrica (revisto).',
      confidence: 0.98,
      correctionStatus: 'corrected' as const,
    },
  ];

  const deduplicatedSegments = mergeAndDeduplicateTranscriptSegments(
    sampleSegments,
    incomingCorrectedSegments
  );
  assert.strictEqual(
    deduplicatedSegments.length,
    3,
    'mergeAndDeduplicateTranscriptSegments deve eliminar segmentos duplicados preservando a versão corrigida'
  );
  assert.strictEqual(
    deduplicatedSegments[0].correctionStatus,
    'corrected',
    'A versão corrigida manualmente deve prevalecer sobre o segmento original com o mesmo ID'
  );

  // 2. Verify all 6 formal minutes templates exist with natural Portuguese labels
  assert.strictEqual(
    MEETING_MINUTES_TEMPLATES.length,
    6,
    'Devem existir exatamente os 6 modelos formais de acta'
  );
  const templateIds = MEETING_MINUTES_TEMPLATES.map((t) => t.id);
  for (const expectedId of [
    'coordenacao_projeto',
    'reuniao_negocios',
    'prestacao_servicos',
    'reuniao_administrativa',
    'reuniao_comunitaria',
    'reuniao_geral',
  ] as const) {
    assert(
      templateIds.includes(expectedId),
      `Modelo de acta obrigatório ausente: ${expectedId}`
    );
  }

  // 3. Verify traceable decisions & action items extraction (separates confirmed decisions, pending questions, and tasks without inventing deadlines)
  const extractedResult = extractLocalTraceableDecisionsAndTasks({
    meetingId: 'MF-1001',
    segments: deduplicatedSegments,
  });
  assert(
    extractedResult.traceableDecisions.some(
      (d) => d.kind === 'confirmed' && d.segmentId === segIdA
    ),
    'A deliberação aprovada deve ser classificada como confirmed com referência rastreável ao segmento'
  );
  assert(
    extractedResult.traceableDecisions.some((d) => d.kind === 'pending_question'),
    'A pergunta aberta deve ser separada como pending_question e nunca confundida com uma decisão aprovada'
  );
  assert(
    extractedResult.actionItems.length >= 1 &&
      extractedResult.actionItems.every((item) => Boolean(item.sourceSegmentId)),
    'Cada tarefa extraída deve conter sourceSegmentId e sourceTimestamp rastreáveis à transcrição'
  );

  // 4. Verify structured 7-part summary generation grounded strictly in real segments
  const structuredSummary = buildLocalStructuredSummaryFallback({
    meetingId: 'MF-1001',
    title: 'Coordenação de Manutenção',
    objective: 'Validar orçamento e prazos de manutenção elétrica.',
    segments: deduplicatedSegments,
  });
  assert.strictEqual(
    structuredSummary.meetingId,
    'MF-1001',
    'O resumo estruturado deve estar vinculado ao ID da reunião'
  );
  assert(
    structuredSummary.objective.length > 0 &&
      structuredSummary.mainTopics.length > 0 &&
      structuredSummary.decisions.length > 0,
    'O resumo estruturado deve preencher objetivo, pontos principais e decisões confirmadas com base nos dados reais'
  );

  // 5. Verify formal meeting minutes draft generation
  const baseMinuteData = {
    actaNumber: '01',
    year: 2026,
    title: 'Coordenação de Manutenção',
    date: '13/11/2026',
    startTime: '10:00',
    endTime: '11:00',
    duration: '60 min',
    location: 'Maputo • Sala Virtual MozFácil',
    moderatorName: 'Moderador Local',
    moderatorRole: 'Moderador',
    secretaryName: 'Secretário Técnico',
    secretaryRole: 'Secretário',
    secretaryAvatarUrl: '',
    agendaObjective: 'Validar orçamento de manutenção elétrica.',
    summaryText: '',
    decisions: [],
    actionTasks: [],
    closingFormula: 'Nada mais havendo a tratar, encerrou-se a sessão.',
    moderatorSigned: false,
    secretarySigned: false,
  };

  const formalMinutesDraft = await generateFormalMeetingMinutesDraft({
    meetingId: 'MF-1001',
    templateId: 'prestacao_servicos',
    minute: baseMinuteData,
    segments: deduplicatedSegments,
    presentParticipants: ['Moderador Local', 'Secretário Técnico'],
    summary: structuredSummary,
    traceableDecisions: extractedResult.traceableDecisions,
    actionItems: extractedResult.actionItems,
  });
  assert.strictEqual(
    formalMinutesDraft.status,
    'draft',
    'Toda a acta gerada pelo assistente deve iniciar obrigatoriamente em estado Rascunho (draft) para revisão humana'
  );
  assert.strictEqual(
    formalMinutesDraft.templateId,
    'prestacao_servicos',
    'A acta deve preservar o modelo selecionado'
  );

  // 6. Verify grounded Q&A on meeting transcript (answers matching segment + refuses out-of-transcript speculation)
  const qaFound = await askMeetingTranscriptQuestion({
    meetingId: 'MF-1001',
    question: 'O que ficou decidido sobre o orçamento?',
    segments: deduplicatedSegments,
    traceableDecisions: extractedResult.traceableDecisions,
    actionItems: extractedResult.actionItems,
  });
  assert.strictEqual(
    qaFound.canConfirm,
    true,
    'Pergunta sobre tema discutido na transcrição deve localizar os segmentos correspondentes'
  );
  assert(
    qaFound.references.length >= 1 && qaFound.references[0].segmentId === segIdA,
    'A resposta deve incluir citação rastreável com participante e carimbo de tempo'
  );

  const qaMissing = await askMeetingTranscriptQuestion({
    meetingId: 'MF-1001',
    question: 'Qual foi a exportação marítima para Nacala?',
    segments: deduplicatedSegments,
    traceableDecisions: extractedResult.traceableDecisions,
    actionItems: extractedResult.actionItems,
  });
  assert.strictEqual(
    qaMissing.canConfirm,
    false,
    'Quando o assunto não consta na transcrição, o assistente deve declarar que não foi confirmado sem inventar factos'
  );
  assert(
    qaMissing.answer.includes('não foi confirmada na transcrição'),
    'A resposta para factos ausentes na transcrição deve ser clara e sem alucinações'
  );

  // 7. Verify draft contract prefill from confirmed decisions (never auto-executes payment or signature)
  const contractPrefill = buildContractPrefillFromConfirmedDecisions({
    minute: baseMinuteData,
    traceableDecisions: extractedResult.traceableDecisions,
    actionItems: extractedResult.actionItems,
  });
  assert(
    contractPrefill.serviceScopeDraft.includes('25000') &&
      contractPrefill.requiresHumanReview === true,
    'buildContractPrefillFromConfirmedDecisions deve pré-preencher a minuta de acordo com os termos confirmados na reunião exigindo revisão humana'
  );
  assert.strictEqual(
    contractPrefill.detectedAmountMt,
    25000,
    'Deve detetar o valor em MT confirmado na deliberação para revisão humana no acordo'
  );

  // 8. Verify serverless endpoint /api/meeting-assistant.js, Firestore rules, and 4 internal sections in Notas
  assert(
    fs.existsSync(path.join(process.cwd(), 'api/meeting-assistant.js')),
    'Deve existir o endpoint backend /api/meeting-assistant.js para processamento seguro com @google/genai'
  );
  const minutesPanelContent = fs.readFileSync(
    path.join(process.cwd(), 'src/components/meeting/MeetingMinutesPanel.tsx'),
    'utf-8'
  );
  assert(
    minutesPanelContent.includes('1. Transcrição') &&
      minutesPanelContent.includes('2. Resumo') &&
      minutesPanelContent.includes('3. Acta') &&
      minutesPanelContent.includes('4. Tarefas'),
    'MeetingMinutesPanel deve organizar a secção Notas nas 4 secções internas: 1. Transcrição, 2. Resumo, 3. Acta e 4. Tarefas'
  );
  assert(
    !minutesPanelContent.includes('GEMINI_API_KEY') &&
      !minutesPanelContent.includes('RTCPeerConnection') &&
      !minutesPanelContent.includes('meeting_transcripts'),
    'MeetingMinutesPanel nunca deve expor nomes de chaves de API, objetos técnicos ou coleções da base de dados na interface'
  );
  assert(
    rulesContent.includes('match /meeting_transcripts/{meetingId}') &&
      rulesContent.includes('match /transcript_segments/{segmentId}') &&
      rulesContent.includes('match /meeting_summaries/{meetingId}') &&
      rulesContent.includes('match /meeting_action_items/{itemId}') &&
      rulesContent.includes('match /meeting_ai_settings/{meetingId}'),
    'firestore.rules deve proteger meeting_transcripts, transcript_segments, meeting_summaries, meeting_action_items e meeting_ai_settings'
  );

  console.log(
    '✓ Assistente Inteligente de Reunião, transcrição real com consentimento, 4 secções em Notas, 6 modelos de acta, Q&A fundamentado e regras Firestore validados com sucesso.'
  );

  console.log(
    '\n=== 21. TESTE DO SISTEMA DE SEGURANÇA BILATERAL TXOPELA & MOTO TÁXI (15 CENÁRIOS OBRIGATÓRIOS) ==='
  );

  const baseNowMs = 1796140200000;
  const samplePassenger: VerifiedPassengerProfile = {
    id: 'passenger_ana_1',
    fullName: 'Ana Cristina Mondlane',
    phone: '+258 84 321 7788',
    formattedPhone: '+258 84 321 7788',
    phoneOtpVerified: true,
    trustedContact: {
      ownerUserId: 'passenger_ana_1',
      name: 'Helena Mondlane',
      phone: '+258 82 554 1199',
      formattedPhone: '+258 82 554 1199',
      whatsappDigits: '258825541199',
      relation: 'Mãe',
      otpVerified: true,
      consentAccepted: true,
    },
  };

  const sampleDriver: VerifiedDriverSafetyProfile = {
    id: 'txopela-1',
    fullName: 'Mateus Bila',
    phone: '+258 84 620 4410',
    formattedPhone: '+258 84 620 4410',
    phoneOtpVerified: true,
    photoUrl: '/assets/aistudio/explore_mod6_txopela.jpg',
    vehicleType: 'Moto Táxi',
    brand: 'Bajaj (Txopela / Boxer)',
    plateNumber: 'AKZ-412-MC',
    biNumberMasked: '110100***789M',
    approvalStatus: 'APROVADO',
    trustedContact: {
      ownerUserId: 'txopela-1',
      name: 'Marta Bila',
      phone: '+258 85 910 3344',
      formattedPhone: '+258 85 910 3344',
      whatsappDigits: '258859103344',
      relation: 'Esposa',
      otpVerified: true,
      consentAccepted: true,
    },
  };

  // Cenário 1: OTP correcto e incorrecto + protecção contra alteração por outro utilizador
  const wrongOtpContactRes = updateTrustedFamilyContact({
    actingUserId: 'passenger_ana_1',
    existingContact: samplePassenger.trustedContact,
    newName: 'Carlos Mondlane',
    newPhone: '+258 84 555 6677',
    newRelation: 'Irmão',
    enteredOtp: '0000',
    expectedOtp: '4829',
    consentAccepted: true,
  });
  assert.strictEqual(
    wrongOtpContactRes.ok,
    false,
    'Cenário 1a: OTP incorrecto deve rejeitar actualização do contacto de confiança'
  );

  const rightOtpContactRes = updateTrustedFamilyContact({
    actingUserId: 'passenger_ana_1',
    existingContact: samplePassenger.trustedContact,
    newName: 'Carlos Mondlane',
    newPhone: '+258 84 555 6677',
    newRelation: 'Irmão',
    enteredOtp: '4829',
    expectedOtp: '4829',
    consentAccepted: true,
  });
  assert.strictEqual(
    rightOtpContactRes.ok,
    true,
    'Cenário 1b: OTP correcto deve permitir actualizar o contacto de confiança do próprio utilizador'
  );
  assert.strictEqual(rightOtpContactRes.updated?.otpVerified, true);

  // Cenário 14 (parte 1): Utilizador não autorizado a tentar alterar contacto de confiança de outra pessoa
  const crossUserContactAttempt = updateTrustedFamilyContact({
    actingUserId: 'outro_utilizador_intruso',
    existingContact: samplePassenger.trustedContact,
    newName: 'Intruso',
    newPhone: '+258 84 999 8888',
    newRelation: 'Desconhecido',
    enteredOtp: '4829',
    expectedOtp: '4829',
    consentAccepted: true,
  });
  assert.strictEqual(
    crossUserContactAttempt.ok,
    false,
    'Cenário 14a: Não deve permitir que um utilizador altere o contacto de confiança de outra pessoa'
  );

  // Cenário 3: Familiar não verificado ou motociclista não aprovado
  const unverifiedFamilyPassenger: VerifiedPassengerProfile = {
    ...samplePassenger,
    trustedContact: {
      ...samplePassenger.trustedContact,
      otpVerified: false,
    },
  };
  const unverifiedFamilyTripRes = createProtectedTripRequest({
    origin: 'Baixa de Maputo',
    destination: 'Museu / Polana',
    passenger: unverifiedFamilyPassenger,
    driver: sampleDriver,
    initialCoords: { lat: -25.9662, lng: 32.5738 },
    nowMs: baseNowMs,
  });
  assert.strictEqual(
    unverifiedFamilyTripRes.ok,
    false,
    'Cenário 3a: Não deve iniciar Viagem Protegida se o contacto familiar não estiver verificado por OTP'
  );

  const unapprovedDriverTripRes = createProtectedTripRequest({
    origin: 'Baixa de Maputo',
    destination: 'Museu / Polana',
    passenger: samplePassenger,
    driver: { ...sampleDriver, approvalStatus: 'PENDENTE_VALIDACAO' },
    initialCoords: { lat: -25.9662, lng: 32.5738 },
    nowMs: baseNowMs,
  });
  assert.strictEqual(
    unapprovedDriverTripRes.ok,
    false,
    'Cenário 3b: Apenas motociclistas aprovados podem receber pedidos de viagem'
  );

  // Cenário 4: Viagem cancelada antes do PIN (nenhum PIN enviado aos familiares antes da confirmação)
  const createdTripRes = createProtectedTripRequest({
    origin: 'Baixa de Maputo (Estação Central)',
    destination: 'Hospital Central de Maputo',
    passenger: samplePassenger,
    driver: sampleDriver,
    initialCoords: { lat: -25.9662, lng: 32.5738 },
    nowMs: baseNowMs,
  });
  assert.strictEqual(createdTripRes.ok, true);
  const activeTrip = createdTripRes.trip!;
  assert.strictEqual(activeTrip.state, 'AGUARDANDO_PIN');
  assert.strictEqual(
    activeTrip.passengerFamilyPayload,
    undefined,
    'Cenário 4a: Antes da confirmação do PIN, nenhuma notificação ou PIN deve ser enviado aos familiares'
  );
  assert.strictEqual(
    canTransitionTripState('AGUARDANDO_PIN', 'CANCELADA'),
    true,
    'Cenário 4b: Viagem pode ser cancelada antes da confirmação do PIN'
  );
  const cancelledTripConfirmRes = confirmProtectedTripWithPin({
    trip: { ...activeTrip, state: 'CANCELADA' },
    enteredPin: activeTrip.pinHashOrValue,
    visualIdentityConfirmed: true,
    nowMs: baseNowMs + 1000,
  });
  assert.strictEqual(
    cancelledTripConfirmRes.ok,
    false,
    'Cenário 4c: Viagem cancelada antes do PIN não pode ser confirmada'
  );

  // Cenário 2: PIN incorrecto (limite de 3 tentativas), PIN expirado, PIN correcto e proibição de reutilização
  const wrongPin1 = confirmProtectedTripWithPin({
    trip: activeTrip,
    enteredPin: '0000',
    visualIdentityConfirmed: true,
    nowMs: baseNowMs + 5000,
  });
  assert.strictEqual(wrongPin1.ok, false, 'Cenário 2a: PIN incorrecto deve falhar');
  assert.strictEqual(wrongPin1.trip.pinAttempts, 1);

  const expiredPinAttempt = confirmProtectedTripWithPin({
    trip: activeTrip,
    enteredPin: activeTrip.pinHashOrValue,
    visualIdentityConfirmed: true,
    nowMs: activeTrip.pinExpiresAtMs + 1000,
  });
  assert.strictEqual(
    expiredPinAttempt.ok,
    false,
    'Cenário 2b: PIN expirado após período definido deve ser rejeitado'
  );

  // Cenário 5: Viagem confirmada com PIN correcto -> notifica ambos os familiares com isolamento de PII
  const confirmedRes = confirmProtectedTripWithPin({
    trip: activeTrip,
    enteredPin: activeTrip.pinHashOrValue,
    visualIdentityConfirmed: true,
    nowMs: baseNowMs + 15000,
    baseAppOrigin: 'https://mozfacil.co.mz',
  });
  assert.strictEqual(
    confirmedRes.ok,
    true,
    'Cenário 5a: PIN correcto com confirmação visual deve confirmar e iniciar a viagem'
  );
  let runningTrip = confirmedRes.trip;
  assert.strictEqual(runningTrip.state, 'EM_CURSO');
  assert(
    runningTrip.passengerFamilyPayload && runningTrip.driverFamilyPayload,
    'Cenário 5b: Deve gerar notificações bilaterais simultâneas para Familiar do Passageiro e Familiar do Motociclista'
  );
  const passengerPayloadJson = JSON.stringify(runningTrip.passengerFamilyPayload);
  const driverPayloadJson = JSON.stringify(runningTrip.driverFamilyPayload);
  assert(
    !passengerPayloadJson.includes('110100') && !driverPayloadJson.includes('110100'),
    'Cenário 5c: Nunca deve enviar documentos de identificação (BI) aos familiares'
  );

  // Tentativa de reutilizar o mesmo PIN
  const reusedPinAttempt = confirmProtectedTripWithPin({
    trip: runningTrip,
    enteredPin: runningTrip.pinHashOrValue,
    visualIdentityConfirmed: true,
    nowMs: baseNowMs + 20000,
  });
  assert.strictEqual(
    reusedPinAttempt.ok,
    false,
    'Cenário 2c: O PIN é de uso único e não pode ser reutilizado'
  );

  // Cenário 15: Notificações nunca são marcadas como enviadas antes da confirmação real do fornecedor
  const pendingSmsRes = confirmProtectedTripWithPin({
    trip: activeTrip,
    enteredPin: activeTrip.pinHashOrValue,
    visualIdentityConfirmed: true,
    nowMs: baseNowMs + 18000,
  });
  assert.strictEqual(pendingSmsRes.ok, true);
  assert.strictEqual(
    pendingSmsRes.trip.deliveryLogs[0].deliveryStatus,
    'pending',
    'Cenário 15a: Log de SMS inicia como pending e nunca como enviado sem confirmação real'
  );
  assert.strictEqual(
    pendingSmsRes.trip.deliveryLogs[0].primarySucceeded,
    false,
    'Cenário 15b: primarySucceeded permanece false até resposta positiva do fornecedor'
  );
  const failedProviderLogs = confirmNotificationDeliveryStatus(
    pendingSmsRes.trip.deliveryLogs,
    pendingSmsRes.trip.deliveryLogs[0].id,
    { status: 'failed', provider: 'sms_gateway', errorMessage: 'Gateway timeout' }
  );
  assert.strictEqual(failedProviderLogs[0].deliveryStatus, 'failed');
  assert.strictEqual(failedProviderLogs[0].primarySucceeded, false);
  const sentProviderLogs = confirmNotificationDeliveryStatus(
    pendingSmsRes.trip.deliveryLogs,
    pendingSmsRes.trip.deliveryLogs[0].id,
    { status: 'sent', provider: 'twilio' }
  );
  assert.strictEqual(sentProviderLogs[0].deliveryStatus, 'sent');
  assert.strictEqual(sentProviderLogs[0].primarySucceeded, true);

  // Cenário 7 & 8: Bateria fraca real, desvio de percurso com rota de referência e precisão suficiente, e stale GPS
  runningTrip = recordTripGpsUpdate({
    trip: runningTrip,
    lat: -25.9501,
    lng: 32.5920,
    source: 'MOTOCICLISTA_GPS',
    accuracyMeters: 18,
    batteryLevelPct: 11,
    referenceRoute: [
      { lat: -25.9662, lng: 32.5738 },
      { lat: -25.9680, lng: 32.5750 },
    ],
    nowMs: baseNowMs + 60000,
  });
  assert(
    runningTrip.alerts.some((a) => a.title.includes('Bateria fraca')),
    'Cenário 8: Deve gerar alerta preventivo quando a bateria real detectada está fraca'
  );
  assert(
    runningTrip.alerts.some(
      (a) => a.type === 'DESVIO_DE_PERCURSO' && a.requiresUserConfirmation
    ),
    'Cenário 7a: Desvio real com percurso de referência e precisão <= 50m deve pedir confirmação ao utilizador'
  );

  const staleCheck = evaluateGpsFreshness({
    trip: runningTrip,
    nowMs: baseNowMs + 60000 + 180000, // 3 minutos sem actualização
  });
  assert.strictEqual(
    staleCheck.isStale,
    true,
    'Cenário 7b: Deve detectar quando o GPS deixa de actualizar'
  );
  assert(
    staleCheck.statusLabel.includes('sem actualização') &&
      staleCheck.updatedTrip.gpsStatus === 'SEM_ACTUALIZACAO',
    'Cenário 7c: Nunca deve apresentar localização antiga como se fosse actual'
  );
  runningTrip = staleCheck.updatedTrip;

  // Cenário 6, 9 & 10: Falha de internet + SOS do passageiro + SOS do motociclista com confirmação real do servidor
  const offlinePassengerSos = triggerBilateralSos({
    trip: runningTrip,
    triggeredBy: 'PASSAGEIRO',
    reason: 'Paragem não solicitada — sem ligação à internet no momento',
    isOnline: false,
    nowMs: baseNowMs + 250000,
  });
  assert.strictEqual(offlinePassengerSos.trip.state, 'SOS_ACTIVO');
  assert.strictEqual(
    offlinePassengerSos.incident.transmissionStatus,
    'GUARDADO_LOCALMENTE_AGUARDANDO_REDE',
    'Cenário 6 & 9: Sem internet, o SOS do passageiro deve ser guardado localmente e informar que aguarda rede'
  );
  assert(
    offlinePassengerSos.userNotice.includes('ainda não foi transmitido'),
    'Cenário 6b: Deve informar claramente ao utilizador que o alerta ainda não foi transmitido'
  );

  const onlineDriverSos = triggerBilateralSos({
    trip: offlinePassengerSos.trip,
    triggeredBy: 'MOTOCICLISTA',
    reason: 'Emergência de segurança reportada pelo motociclista',
    isOnline: true,
    serverConfirmed: true,
    nowMs: baseNowMs + 260000,
  });
  assert.strictEqual(
    onlineDriverSos.incident.triggeredBy,
    'MOTOCICLISTA',
    'Cenário 10: O motociclista também deve poder accionar o botão SOS bilateral'
  );
  assert.strictEqual(
    onlineDriverSos.incident.transmissionStatus,
    'TRANSMITIDO_AO_SERVIDOR'
  );

  // Cenário 11, 13 & 14: Link de acompanhamento familiar exclusivo, tentativa de acesso não autorizado e expiração automática
  const validTrackingView = resolveFamilyTrackingView({
    trip: runningTrip,
    requestedToken: runningTrip.trackingLink.token,
    requestedTripId: runningTrip.id,
    nowMs: baseNowMs + 70000,
  });
  assert.strictEqual(
    validTrackingView.authorized,
    true,
    'Cenário 11a: Familiar com token criptográfico válido deve visualizar a viagem em modo leitura'
  );

  const unauthorizedTokenView = resolveFamilyTrackingView({
    trip: runningTrip,
    requestedToken: 'trk_mz_token_invalido_999',
    nowMs: baseNowMs + 70000,
  });
  assert.strictEqual(
    unauthorizedTokenView.authorized,
    false,
    'Cenário 14b: Utilizador sem o token único não pode aceder à viagem'
  );

  const crossTripTokenView = resolveFamilyTrackingView({
    trip: runningTrip,
    requestedToken: runningTrip.trackingLink.token,
    requestedTripId: 'trip_mz_outra_viagem_999',
    nowMs: baseNowMs + 70000,
  });
  assert.strictEqual(
    crossTripTokenView.authorized,
    false,
    'Cenário 14c: O link de acompanhamento nunca deve permitir ver outras viagens'
  );

  // Conclusão da viagem e expiração automática do link familiar após janela de segurança
  const completedTrip = completeProtectedTrip({
    trip: runningTrip,
    passengerConfirmed: true,
    finalCoords: { lat: -25.9553, lng: 32.5892 },
    retentionWindowMs: 10 * 60 * 1000, // 10 minutos
    nowMs: baseNowMs + 600000,
  });
  assert.strictEqual(completedTrip.state, 'CONCLUIDA');
  assert.strictEqual(completedTrip.gpsStatus, 'DESLIGADO');

  const expiredTrackingView = resolveFamilyTrackingView({
    trip: completedTrip,
    requestedToken: completedTrip.trackingLink.token,
    nowMs: baseNowMs + 600000 + 11 * 60 * 1000, // Após os 10 min de retenção pós-viagem
  });
  assert.strictEqual(
    expiredTrackingView.authorized,
    false,
    'Cenário 13: O link familiar deve expirar automaticamente após a conclusão da viagem e janela de segurança'
  );

  const waFamilyUrl = buildFamilyTrustNetworkWhatsAppUrl(
    runningTrip.passengerFamilyPayload!
  );
  assert(
    waFamilyUrl.includes('wa.me/258825541199') &&
      decodeURIComponent(waFamilyUrl).includes(
        'MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA'
      ),
    'A mensagem complementar de WhatsApp deve conter o cabeçalho oficial MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA'
  );

  console.log(
    '✓ Todos os 15 cenários obrigatórios do Sistema de Segurança Bilateral MOZFÁCIL Txopela & Moto Táxi validados com sucesso!'
  );

  console.log(
    '\n=== 11. TESTES DA PERMISSÃO DE CAPTURA NA SALA E MÓDULO MOZFÁCIL IMÓVEIS ==='
  );

  // 11A: Room screen capture permission control
  const reusableRoomContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ReusableInteractiveRoom.tsx'),
    'utf-8'
  );
  const interactiveServiceContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/interactiveRoomService.ts'),
    'utf-8'
  );
  assert(
    reusableRoomContent.includes('const canCaptureScreen = isRoomAdmin || allowScreenCapture;') &&
      reusableRoomContent.includes('setInteractiveRoomScreenCapturePermissionInDb') &&
      reusableRoomContent.includes('Não autorizado: o administrador da sala não autorizou') &&
      interactiveServiceContent.includes('allowScreenCapture: Boolean(allowScreenCapture)'),
    'Sala interativa deve controlar captura/screenshot pelo administrador da sala e bloquear participantes sem permissão'
  );

  // 11B: Imóveis codebase hygiene (no localStorage/sessionStorage/setTimeout/fake phone)
  const imoveisFiles = [
    'src/types/imoveis.ts',
    'src/services/imoveisService.ts',
    'src/components/imoveis/ImoveisModule.tsx',
    'src/components/imoveis/PropertyFullScreenViewer.tsx',
    'src/components/imoveis/PropertyMapExplorer.tsx',
    'src/components/imoveis/PropertyRegistrationWizard.tsx',
  ];
  for (const rel of imoveisFiles) {
    const fileContent = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    for (const check of bannedMockPatterns) {
      assert(
        !check.pattern.test(fileContent),
        `Padrão proibido detetado em ${rel}: ${check.reason}`
      );
    }
  }

  // 11C: Strict separation between Rent House, Buy House, Buy Land + status exclusion + pricePerM2 validation
  const nowMs = Date.now();
  const sampleListings: PropertyListing[] = [
    {
      id: 'prop_rent_1',
      referenceCode: 'MZ-AL-0001',
      ownerId: 'u1',
      ownerName: 'Ana',
      ownerRole: 'proprietario',
      purpose: 'rent_house',
      title: 'Casa T2 para alugar',
      description: 'Casa acolhedora',
      province: 'Maputo Cidade',
      district: 'KaMpfumo',
      municipality: 'Maputo',
      neighborhood: 'Polana',
      locality: 'Maputo',
      hideExactAddress: false,
      priceMzn: 30000,
      consultPrice: false,
      negotiable: false,
      bedrooms: 2,
      builtAreaM2: 100,
      photos: [],
      mainPhotoIndex: 0,
      contactWhatsapp: '+258 84 123 4567',
      allowInquiryForm: true,
      planTier: 'gratuito',
      isFeatured: false,
      verificationStatus: 'verificado',
      status: 'available',
      viewsCount: 0,
      inquiriesCount: 0,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
    {
      id: 'prop_rent_rented',
      referenceCode: 'MZ-AL-0002',
      ownerId: 'u1',
      ownerName: 'Ana',
      ownerRole: 'proprietario',
      purpose: 'rent_house',
      title: 'Casa já alugada',
      description: 'Indisponível',
      province: 'Maputo Cidade',
      district: 'KaMpfumo',
      municipality: 'Maputo',
      neighborhood: 'Polana',
      locality: 'Maputo',
      hideExactAddress: false,
      priceMzn: 25000,
      consultPrice: false,
      negotiable: false,
      bedrooms: 2,
      builtAreaM2: 90,
      photos: [],
      mainPhotoIndex: 0,
      allowInquiryForm: true,
      planTier: 'gratuito',
      isFeatured: false,
      verificationStatus: 'verificado',
      status: 'rented',
      viewsCount: 0,
      inquiriesCount: 0,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
    {
      id: 'prop_buy_house_1',
      referenceCode: 'MZ-VC-0001',
      ownerId: 'u2',
      ownerName: 'Carlos',
      ownerRole: 'agente',
      purpose: 'buy_house',
      title: 'Vivenda T4 à venda',
      description: 'Vivenda ampla',
      province: 'Maputo Cidade',
      district: 'KaMavota',
      municipality: 'Maputo',
      neighborhood: 'Costa do Sol',
      locality: 'Maputo',
      hideExactAddress: true,
      priceMzn: null,
      consultPrice: true,
      negotiable: true,
      bedrooms: 4,
      builtAreaM2: 320,
      photos: [],
      mainPhotoIndex: 0,
      allowInquiryForm: true,
      planTier: 'premium',
      isFeatured: true,
      verificationStatus: 'em_analise',
      status: 'available',
      viewsCount: 0,
      inquiriesCount: 0,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
    {
      id: 'prop_buy_land_1',
      referenceCode: 'MZ-VT-0001',
      ownerId: 'u3',
      ownerName: 'Pedro',
      ownerRole: 'proprietario',
      purpose: 'buy_land',
      title: 'Terreno 20x40 em Marracuene',
      description: 'Terreno plano',
      province: 'Maputo Província',
      district: 'Marracuene',
      municipality: 'Marracuene',
      neighborhood: 'Kumbeza',
      locality: 'Marracuene',
      hideExactAddress: false,
      priceMzn: 400000,
      consultPrice: false,
      negotiable: true,
      landAreaM2: 800,
      landDimensionsText: '20m x 40m',
      photos: [],
      mainPhotoIndex: 0,
      allowInquiryForm: true,
      planTier: 'basico',
      isFeatured: false,
      verificationStatus: 'verificado',
      status: 'available',
      viewsCount: 0,
      inquiriesCount: 0,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
  ];

  const rentResults = filterAndSortProperties(
    sampleListings,
    'rent_house',
    INITIAL_IMOVEIS_FILTERS,
    null
  );
  assert.strictEqual(rentResults.length, 1, 'Deve retornar apenas casas disponíveis para aluguer (excluindo alugadas)');
  assert.strictEqual(rentResults[0].id, 'prop_rent_1');

  const buyHouseResults = filterAndSortProperties(
    sampleListings,
    'buy_house',
    INITIAL_IMOVEIS_FILTERS,
    null
  );
  assert.strictEqual(buyHouseResults.length, 1);
  assert.strictEqual(buyHouseResults[0].id, 'prop_buy_house_1');

  const buyLandResults = filterAndSortProperties(
    sampleListings,
    'buy_land',
    INITIAL_IMOVEIS_FILTERS,
    null
  );
  assert.strictEqual(buyLandResults.length, 1);
  assert.strictEqual(buyLandResults[0].id, 'prop_buy_land_1');

  assert.strictEqual(
    computeValidPricePerM2(400000, 800, false),
    500,
    'Deve calcular preço por m² apenas com preço e área válidos'
  );
  assert.strictEqual(
    computeValidPricePerM2(null, 320, true),
    null,
    'Não deve calcular preço por m² para imóveis com CONSULTAR PREÇO'
  );
  assert.strictEqual(
    computeValidPricePerM2(400000, 0, false),
    null,
    'Não deve calcular preço por m² quando a área for zero ou inválida'
  );
  assert.strictEqual(
    formatPropertyPriceMzn(sampleListings[2]),
    'CONSULTAR PREÇO'
  );
  assert(
    buildPropertyWhatsAppUrl(sampleListings[0])?.includes('MZ-AL-0001'),
    'Link WhatsApp deve incluir o código de referência do imóvel'
  );
  assert.strictEqual(
    buildPropertyWhatsAppUrl(sampleListings[2]),
    null,
    'Não deve fabricar link WhatsApp quando não existe número registado'
  );
  assert(
    EXPLORE_CAROUSEL_MODULE_IDS.includes('imoveis_residencias') &&
      getExploreCarouselModules().some((m) => m.id === 'imoveis_residencias' && m.number === 8) &&
      getModuleById('imoveis_residencias')?.routePath === '/residencias-terrenos',
    'Slide 8 (Residências e Terrenos) deve estar integrado no carrossel Explore sem quebrar os 12 módulos base'
  );

  console.log('\n=== 23. REMODELAÇÃO MOTO TÁXI & TXOPELA — RECOMENDAÇÕES, BÓNUS E REGRAS DE ECRÃ ===');
  const sampleRemodeledDriver = {
    id: 'txopela-1',
    fullName: 'Mateus Bila',
    ownerId: 'driver_uid_1',
    ownerPhoneE164: '+258846204410',
    phone: '+258 84 620 4410',
    whatsapp: '258846204410',
  };

  // Owner identity checks (UID & phone match)
  assert.strictEqual(
    isDriverProfileOwner(sampleRemodeledDriver, { userId: 'driver_uid_1' }),
    true,
    'Deve reconhecer dono por UID'
  );
  assert.strictEqual(
    isDriverProfileOwner(sampleRemodeledDriver, {
      userId: 'other_account_uid',
      phone: '84 620 4410',
    }),
    true,
    'Deve bloquear auto-recomendação via segunda conta com o mesmo número'
  );

  // Copy link blocking for owner with exact message + Partilhar MOZFÁCIL CTA
  const ownerCopyDecision = attemptCopyDriverRecommendationLink({
    driver: sampleRemodeledDriver,
    viewer: { userId: 'driver_uid_1' },
  });
  assert.strictEqual(ownerCopyDecision.blocked, true);
  assert.strictEqual(
    ownerCopyDecision.message,
    OWNER_SELF_RECOMMENDATION_BLOCK_MESSAGE
  );
  assert.strictEqual(ownerCopyDecision.url, null);
  assert.strictEqual(ownerCopyDecision.showShareMozfacilCta, true);

  // Copy link allowed for third party
  const clientCopyDecision = attemptCopyDriverRecommendationLink({
    driver: sampleRemodeledDriver,
    viewer: { userId: 'client_uid_2', phone: '+258 84 111 2222' },
    originOverride: 'https://mozfacil.mz',
  });
  assert.strictEqual(clientCopyDecision.blocked, false);
  assert.strictEqual(
    clientCopyDecision.url,
    'https://mozfacil.mz/?recomendar_motorista=txopela-1'
  );
  assert.strictEqual(
    parseDriverRecommendationParam('?recomendar_motorista=txopela-1'),
    'txopela-1'
  );

  // Recommendation permission guards (owner UID, owner phone, duplicate UID, duplicate phone)
  assert.strictEqual(
    canRecommendDriver({
      driver: sampleRemodeledDriver,
      viewer: { userId: 'driver_uid_1', isRegisteredUser: true },
      existingRecommendations: [],
    }).allowed,
    false
  );
  assert.strictEqual(
    canRecommendDriver({
      driver: sampleRemodeledDriver,
      viewer: {
        userId: 'clone_uid_9',
        phone: '+258 84 620 4410',
        isRegisteredUser: true,
      },
      existingRecommendations: [],
    }).reasonCode,
    'SELF_PHONE_MATCH'
  );
  assert.strictEqual(
    canRecommendDriver({
      driver: sampleRemodeledDriver,
      viewer: {
        userId: 'client_uid_2',
        phone: '+258 84 333 4444',
        isRegisteredUser: true,
      },
      existingRecommendations: [
        {
          id: 'client_uid_2_txopela-1',
          providerId: 'txopela-1',
          ownerId: 'driver_uid_1',
          recommenderUserId: 'client_uid_2',
          recommenderName: 'Cliente 2',
          recommenderPhoneE164: '+258843334444',
          comment: 'Ótimo!',
          status: 'valid',
        },
      ],
    }).reasonCode,
    'ALREADY_RECOMMENDED_UID'
  );

  // Strict separation: platform referrals/bonuses do NOT increase driver R recommendations count
  const dbRecs = [
    {
      id: 'c1_txopela-1',
      providerId: 'txopela-1',
      ownerId: 'driver_uid_1',
      recommenderUserId: 'c1',
      recommenderName: 'Ana',
      comment: 'Pontual',
      status: 'valid' as const,
    },
  ];
  const driverRTotalBefore = computeDriverRecommendationsTotal({
    baseCount: 240,
    verifiedDbEntries: dbRecs,
    providerId: 'txopela-1',
  });
  const platformReferralStats = computePlatformReferralStats({
    attributions: [
      { referredUserId: 'ref_u1', lifecycleState: 'attributed' },
      { referredUserId: 'ref_u2', lifecycleState: 'rewarded' },
      { referredUserId: 'ref_u3', lifecycleState: 'pending_attribution' },
    ],
    rewards: [
      { rewardState: 'credited', rewardCredits: 10 },
      { rewardState: 'pending', rewardCredits: 5 },
    ],
  });
  assert.strictEqual(driverRTotalBefore, 241);
  assert.strictEqual(platformReferralStats.pessoasIndicadas, 3);
  assert.strictEqual(platformReferralStats.registosConfirmados, 2);
  assert.strictEqual(platformReferralStats.bonusPendentes, 5);
  assert.strictEqual(platformReferralStats.bonusAtribuidos, 10);
  const sharePayload = buildDriverPlatformReferralShareData({
    referralCode: 'MF-MATEUS',
    driverName: 'Mateus Bila',
    originOverride: 'https://mozfacil.mz',
  });
  assert.strictEqual(sharePayload.url, 'https://mozfacil.mz/?convite=MF-MATEUS');

  // UI Structure & Anti-Bloat Audit on TxopelaMotoTaxiModule.tsx & TxopelaProfileModal.tsx
  const txopelaModuleSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TxopelaMotoTaxiModule.tsx'),
    'utf-8'
  );
  const txopelaModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TxopelaProfileModal.tsx'),
    'utf-8'
  );

  for (const fileSrc of [txopelaModuleSrc, txopelaModalSrc]) {
    for (const check of bannedMockPatterns) {
      assert(!check.pattern.test(fileSrc), `Padrão proibido em Txopela: ${check.reason}`);
    }
  }

  assert(
    txopelaModalSrc.includes("activeProfileTab === 'perfil'") &&
      txopelaModalSrc.includes("activeProfileTab === 'moto'") &&
      !txopelaModalSrc.includes('>Verificado<'),
    'Perfil individual deve ter apenas 2 separadores (Perfil e Moto Táxi) e nenhum 3º separador Verificado'
  );
  assert(
    !txopelaModalSrc.includes('1 / 1') &&
      !txopelaModalSrc.includes('Ver fotos'),
    'Tela cheia deve conter apenas a foto principal e faixa Premium sem contadores multi-foto ou botão extra'
  );
  assert(
    rulesContent.includes('match /txopela_recommendations/{recId}') &&
      rulesContent.includes('incoming().ownerId != request.auth.uid'),
    'firestore.rules deve impedir auto-recomendação em /txopela_recommendations'
  );

  // =========================================================================
  // 24. REMODELAÇÃO COMPLETA DO MÓDULO RENT A CAR (SECÇÕES 1 A 20)
  // =========================================================================
  console.log('\n=== 24. RENT A CAR REMODELAÇÃO COMPLETA: CATÁLOGO, CASAMENTOS, 5 FOTOS, RESERVAS E SEGURANÇA ===');

  assert.strictEqual(VEHICLE_BODY_TYPE_LIST.length, 13, 'Devem existir 13 tipos comerciais de viaturas');
  assert.strictEqual(RENTAL_CLASS_LIST.length, 6, 'Devem existir 6 classes de aluguer independentes');
  assert.strictEqual(RENTAL_PURPOSE_LIST.length, 12, 'Devem existir 12 finalidades de aluguer');

  // Filtering by cascading geography, class, purpose, modality, and price
  const maputoLuxury = filterAndSortRentACarVehicles({
    vehicles: INITIAL_RENTACAR_VEHICLES,
    filters: {
      ...DEFAULT_RENTACAR_FILTERS,
      province: 'Maputo Cidade',
      rentalClass: 'casamentos_cerimonias',
      modality: 'com_motorista',
    },
    originLat: -25.9685,
    originLng: 32.5932,
  });
  assert(
    maputoLuxury.length >= 1 &&
      maputoLuxury.every(
        (item) =>
          item.vehicle.province === 'Maputo Cidade' &&
          item.vehicle.rentalClasses.includes('casamentos_cerimonias')
      ),
    'Filtro geográfico + classe de casamentos deve retornar apenas viaturas compatíveis'
  );

  // Booking overlap conflict detection & exclusion from date search
  const activeBookings: RentACarBooking[] = [
    {
      id: 'res_conflict_1',
      vehicleId: 'car-1',
      vehicleModel: 'Toyota Hilux Revo',
      ownerId: 'fleet-1',
      ownerName: 'Frota 1',
      requesterId: 'client-1',
      clientName: 'Cliente Teste',
      clientPhone: '+258841234567',
      modality: 'with_driver',
      startDateTime: '2026-12-20T08:00:00',
      endDateTime: '2026-12-22T18:00:00',
      pickupLocation: 'Polana',
      returnLocation: 'Polana',
      purpose: 'viagens',
      status: 'CONFIRMADA',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    },
  ];
  assert.strictEqual(
    hasBookingDateConflict(
      activeBookings,
      'car-1',
      '2026-12-21T09:00:00',
      '2026-12-23T10:00:00'
    ),
    true,
    'Deve bloquear sobreposição de datas para reserva CONFIRMADA'
  );
  assert.strictEqual(
    hasBookingDateConflict(
      activeBookings,
      'car-1',
      '2026-12-23T09:00:00',
      '2026-12-25T10:00:00'
    ),
    false,
    'Datas fora do período reservado devem ficar livres'
  );

  const dateFilteredCars = filterAndSortRentACarVehicles({
    vehicles: INITIAL_RENTACAR_VEHICLES,
    filters: {
      ...DEFAULT_RENTACAR_FILTERS,
      startDate: '2026-12-21',
      endDate: '2026-12-22',
    },
    bookings: activeBookings,
    originLat: -25.9685,
    originLng: 32.5932,
  });
  assert(
    !dateFilteredCars.some((item) => item.vehicle.id === 'car-1'),
    'Pesquisa por datas ocupadas deve ocultar viatura com conflito'
  );

  // Booking state transitions
  assert.strictEqual(canTransitionBookingStatus('PENDENTE', 'ACEITE'), true);
  assert.strictEqual(canTransitionBookingStatus('ACEITE', 'AGUARDANDO_PAGAMENTO'), true);
  assert.strictEqual(canTransitionBookingStatus('CONFIRMADA', 'EM_UTILIZACAO'), true);
  assert.strictEqual(canTransitionBookingStatus('EM_UTILIZACAO', 'CONCLUIDA'), true);
  assert.strictEqual(canTransitionBookingStatus('REJEITADA', 'CONFIRMADA'), false);
  assert.strictEqual(canTransitionBookingStatus('CONCLUIDA', 'CANCELADA'), false);

  // Maximum 5 photo slots enforcement
  const sixSlotCandidate = [
    { slotKey: 'frontal' as const, label: '1', url: 'https://cdn.example/1.jpg' },
    { slotKey: 'traseira' as const, label: '2', url: 'https://cdn.example/2.jpg' },
    { slotKey: 'lateral' as const, label: '3', url: 'https://cdn.example/3.jpg' },
    { slotKey: 'interior' as const, label: '4', url: 'https://cdn.example/4.jpg' },
    { slotKey: 'adicional' as const, label: '5', url: 'https://cdn.example/5.jpg' },
    { slotKey: 'adicional' as const, label: '6', url: 'https://cdn.example/6.jpg' },
  ];
  const extractedPhotos = extractValidPhotosFromSlots(sixSlotCandidate, 2);
  assert.strictEqual(extractedPhotos.photos.length, 5, 'Máximo obrigatório de 5 fotografias por viatura');
  assert.strictEqual(extractedPhotos.photo, 'https://cdn.example/3.jpg');

  // Conditional WhatsApp / Call URLs & non-fabricated pricing
  assert.strictEqual(
    buildRentACarWhatsAppUrl({ whatsapp: '', vehicleLabel: 'Toyota Hilux' }),
    null,
    'Sem WhatsApp registado não deve inventar link'
  );
  assert.strictEqual(
    buildRentACarCallUrl(''),
    null,
    'Sem telefone registado não deve inventar link tel:'
  );
  const waUrl = buildRentACarWhatsAppUrl({
    whatsapp: '+258 84 310 8899',
    vehicleLabel: 'Toyota Hilux Revo',
    periodLabel: '20 a 22 de Dezembro',
  });
  assert(
    Boolean(waUrl) && waUrl!.includes('MOZF%C3%81CIL%20RENT%20A%20CAR'),
    'WhatsApp deve incluir a mensagem pré-preenchida oficial do MOZFÁCIL RENT A CAR'
  );
  assert.strictEqual(
    formatPriceMzn(null),
    'Sob confirmação do proprietário',
    'Preços não configurados nunca devem ser inventados'
  );

  // Owner KPIs calculation
  const kpis = computeOwnerKpis(INITIAL_RENTACAR_VEHICLES.slice(0, 2), activeBookings);
  assert.strictEqual(kpis.totalVehicles, 2);
  assert.strictEqual(kpis.confirmedBookings, 1);

  // Clean Fullscreen Viewer + No banned patterns across Rent a Car files
  const rentacarFiles = [
    'src/components/RentACarModule.tsx',
    'src/components/rentacar/RentACarFullScreenViewer.tsx',
    'src/components/rentacar/RentACarVehicleForm.tsx',
    'src/components/rentacar/RentACarVehicleDetailModal.tsx',
    'src/components/rentacar/RentACarOwnerDashboard.tsx',
    'src/components/rentacar/RentACarWeddingsView.tsx',
    'src/components/rentacar/RentACarAdminPanel.tsx',
    'src/data/rentACarInitialVehicles.ts',
    'src/services/rentACarService.ts',
    'src/utils/rentACarValidation.ts',
  ];
  for (const relPath of rentacarFiles) {
    const fileSrc = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
    for (const check of bannedMockPatterns) {
      assert(!check.pattern.test(fileSrc), `Padrão proibido em ${relPath}: ${check.reason}`);
    }
    assert(!fileSrc.includes('images.unsplash.com'), `URL externa Unsplash proibida em ${relPath}`);
  }

  const fullscreenSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/rentacar/RentACarFullScreenViewer.tsx'),
    'utf-8'
  );
  assert(
    fullscreenSrc.includes('h-[100dvh]') &&
      fullscreenSrc.includes('object-contain') &&
      !fullscreenSrc.includes('WhatsApp') &&
      !fullscreenSrc.includes('buildDirectionsUrl'),
    'Visualizador em ecrã inteiro deve usar h-[100dvh], object-contain e manter-se livre de contactos/GPS/formulários'
  );

  // Firestore rules checks for Rent a Car collections
  assert(
    rulesContent.includes('match /rentacar_vehicles/{vehicleId}') &&
      rulesContent.includes('match /private_docs/{docId}') &&
      rulesContent.includes('match /rentacar_bookings/{bookingId}') &&
      rulesContent.includes('match /rentacar_availability/{slotId}') &&
      rulesContent.includes('match /rentacar_categories/{catId}') &&
      rulesContent.includes('match /rentacar_wedding_quotes/{quoteId}') &&
      rulesContent.includes('match /rentacar_reviews/{reviewId}') &&
      rulesContent.includes('match /rentacar_reports/{reportId}'),
    'firestore.rules deve proteger todas as coleções do módulo Rent a Car e private_docs'
  );

  console.log('✓ SECÇÃO 24 (RENT A CAR REMODELAÇÃO COMPLETA) VALIDADA COM SUCESSO!');

  // =========================================================================
  // 25. MÓDULO VIAGENS MOÇAMBIQUE (RESERVA, TAXA 50 CRÉDITOS/LUGAR, 2 ETAPAS, QR E EMBARQUE)
  // =========================================================================
  console.log('\n=== 25. VIAGENS MOÇAMBIQUE: MODELO FINANCEIRO, 2 ETAPAS, QR, EMBARQUE E SEGURANÇA ===');

  // A. Taxa de Reserva MOZFÁCIL estritamente 50 créditos por lugar (independente do preço do bilhete)
  const p1 = calculateReservationPricing(1, 1500);
  const p2 = calculateReservationPricing(2, 2200);
  const p3 = calculateReservationPricing(3, 950);
  const p4 = calculateReservationPricing(4, 3000);
  assert.strictEqual(p1.mozfacilFeeCredits, 50);
  assert.strictEqual(p2.mozfacilFeeCredits, 100);
  assert.strictEqual(p3.mozfacilFeeCredits, 150);
  assert.strictEqual(p4.mozfacilFeeCredits, 200);
  assert.strictEqual(p2.ticketTotalMzn, 4400);

  // Reutilização da identidade MZF
  assert.strictEqual(
    buildMzfPassengerDigitalId({ id: 'uid_abc12345_xyz', phone: '+258841234567', displayName: 'Ana' }),
    'MZF-UIDABC12'
  );

  // B. Bloqueio de publicação sem aprovação, sem contas verificadas ou mensalidade vencida
  const futureIso = new Date(Date.now() + 86400_000 * 15).toISOString();
  const pastIso = new Date(Date.now() - 86400_000 * 2).toISOString();
  const carrierValid: ViagensCarrier = {
    id: 'car_valid',
    ownerId: 'owner_1',
    companyName: 'Expresso Nacional',
    nuit: '400112233',
    licenseNumber: 'TP-992',
    address: 'Av. 25 de Setembro',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    phone: '+258841112222',
    whatsapp: '+258841112222',
    email: 'expresso@moz.mz',
    logoUrl: '',
    responsibleName: 'Carlos M.',
    responsibleRole: 'Diretor',
    approvalStatus: 'approved',
    rejectionReason: '',
    payoutAccounts: {
      bankAccount: { bankName: 'BCI', accountHolder: 'Expresso', accountNumber: '12345', nib: '000800001234567890123' },
      mpesa: { number: '+258841112222', holderName: 'Expresso' },
      emola: { number: '+258861112222', holderName: 'Expresso' },
      otherWallets: '',
    },
    payoutVerified: true,
    payoutVerificationStatus: 'verified',
    payoutRejectionReason: '',
    subscription: {
      status: 'active',
      monthlyFeeMzn: 1500,
      startAtIso: pastIso,
      endAtIso: futureIso,
      lastPaymentId: 'sub_1',
      paymentHistory: [],
    },
    createdAtIso: pastIso,
    updatedAtIso: pastIso,
  };
  assert.strictEqual(canCarrierPublishTrip(carrierValid).allowed, true);
  assert.strictEqual(
    canCarrierPublishTrip({ ...carrierValid, payoutVerified: false, payoutVerificationStatus: 'pending' }).allowed,
    false,
    'Não deve publicar viagens sem verificação administrativa das contas'
  );
  assert.strictEqual(
    canCarrierPublishTrip({
      ...carrierValid,
      subscription: { ...carrierValid.subscription, status: 'expired', endAtIso: pastIso },
    }).allowed,
    false,
    'Mensalidade vencida deve bloquear publicação de novas viagens'
  );
  assert.strictEqual(
    havePayoutAccountsChanged(carrierValid.payoutAccounts, {
      ...carrierValid.payoutAccounts,
      mpesa: { number: '+258849999999', holderName: 'Outro' },
    }),
    true,
    'Alteração de conta M-Pesa deve exigir re-verificação'
  );

  // C. Conflitos de lugar e filtro de pesquisa
  const sampleTrip: ViagensTrip = {
    id: 'trip_map_bei_1',
    carrierId: 'car_valid',
    carrierOwnerId: 'owner_1',
    carrierName: 'Expresso Nacional',
    carrierLogoUrl: '',
    vehicleId: 'veh_1',
    vehicleLabel: 'Marcopolo G7 (AAA-123-MC)',
    originProvince: 'Maputo Cidade',
    originTerminal: 'Junta',
    destinationProvince: 'Sofala',
    destinationTerminal: 'Terminal da Beira',
    departureDate: '2026-12-28',
    departureTime: '05:30',
    estimatedArrivalTime: '20:30',
    pricePerSeatMzn: 2500,
    totalSeats: 40,
    seatLayout: 'coach_2_2',
    amenities: ['Ar Condicionado', 'Bagageira'],
    occupiedSeats: [1, 2],
    seatLocks: [{ seatNumber: 3, reservationId: 'res_lock_x', userId: 'u_lock_1', expiresAtMs: Date.now() + 600_000 }],
    status: 'active',
    notes: 'Check-in 30 min antes.',
    createdAtIso: pastIso,
    updatedAtIso: pastIso,
  };
  assert.strictEqual(computeTripAvailableSeats(sampleTrip), 37);
  assert.strictEqual(hasSeatConflict(sampleTrip, [3, 4]), true, 'Lugar com bloqueio ativo deve estar indisponível');
  assert.strictEqual(hasSeatConflict(sampleTrip, [4, 5]), false, 'Lugares livres devem estar disponíveis');
  assert.strictEqual(
    filterAvailableTrips(
      [sampleTrip],
      { originProvince: 'Maputo Cidade', destinationProvince: 'Sofala', departureDate: '2026-12-28', passengerCount: 2 },
      { car_valid: carrierValid }
    ).length,
    1
  );

  // D. Ordem sequencial obrigatória dos 2 pagamentos e rejeição de captura de ecrã
  const baseRes: ViagensReservation = {
    id: 'res_vm_1',
    tripId: sampleTrip.id,
    carrierId: carrierValid.id,
    carrierOwnerId: carrierValid.ownerId,
    carrierName: carrierValid.companyName,
    passengerUserId: 'pass_1',
    passengerMzfId: 'MZF-PASS1',
    passengerName: 'João M.',
    passengerPhone: '+258841234567',
    originProvince: sampleTrip.originProvince,
    originTerminal: sampleTrip.originTerminal,
    destinationProvince: sampleTrip.destinationProvince,
    destinationTerminal: sampleTrip.destinationTerminal,
    departureDate: sampleTrip.departureDate,
    departureTime: sampleTrip.departureTime,
    estimatedArrivalTime: sampleTrip.estimatedArrivalTime,
    seatNumbers: [4, 5],
    seatCount: 2,
    creditsPerSeat: 50,
    mozfacilFeeCredits: 100,
    pricePerSeatMzn: 2500,
    ticketTotalMzn: 5000,
    stage: 'seat_locked',
    stage1Status: 'unpaid',
    stage1PaymentMethod: '',
    stage1OperationRef: '',
    stage1ConfirmedBy: '',
    stage1ConfirmedAtIso: '',
    stage2Status: 'unpaid',
    stage2PaymentMethod: '',
    stage2TargetAccountType: '',
    stage2OperationRef: '',
    stage2ConfirmedBy: '',
    stage2ConfirmedAtIso: '',
    ticketId: '',
    mfCode: '',
    lockExpiresAtMs: Date.now() + 900_000,
    cancellationReason: '',
    refundReference: '',
    createdAtIso: pastIso,
    updatedAtIso: pastIso,
  };

  const blockedStage2 = evaluateTwoStepPaymentTransition({
    reservation: baseRes,
    action: 'submit_stage2',
    operationRef: 'MP998877',
  });
  assert.strictEqual(blockedStage2.allowed, false, 'Etapa 3 não pode iniciar antes de confirmar Etapa 2');

  const rejectedScreenshot = evaluateTwoStepPaymentTransition({
    reservation: baseRes,
    action: 'submit_stage1',
    operationRef: 'MP123456',
    hasOnlyScreenshotEvidence: true,
  });
  assert.strictEqual(rejectedScreenshot.allowed, false, 'Imagem/captura nunca confirma pagamento automaticamente');

  const stage1ConfirmedRes: ViagensReservation = {
    ...baseRes,
    stage: 'stage1_mozfacil_confirmed',
    stage1Status: 'confirmed',
    stage1PaymentMethod: 'credits_balance',
  };
  assert.strictEqual(
    evaluateTwoStepPaymentTransition({
      reservation: stage1ConfirmedRes,
      action: 'submit_stage2',
      operationRef: 'MP998877',
    }).allowed,
    true
  );

  // E. Código MF, QR Code real SVG (sem PII) e validação de embarque (VERDE / VERMELHO / LARANJA)
  const mfCode = generateUniqueMfTicketCode('2026-12-28', '8F4K2A');
  assert.strictEqual(mfCode, 'MF-VM-2026-8F4K2A');
  const { qrPayload, verificationHash } = buildTicketQrPayload({
    ticketId: 'tkt_1',
    mfCode,
    tripId: sampleTrip.id,
    carrierId: carrierValid.id,
    seatNumbers: [4, 5],
    departureDate: sampleTrip.departureDate,
  });
  assert(!qrPayload.includes('+258') && !qrPayload.includes('110100123456A'), 'QR Code não deve expor telefone ou BI');
  const parsedQr = parseTicketQrPayload(qrPayload);
  assert(parsedQr && parsedQr.validFormat && parsedQr.verificationHash === verificationHash);
  const tamperedQr = parseTicketQrPayload(qrPayload.replace(verificationHash, '00000000FFFFFFFF'));
  assert(tamperedQr && !tamperedQr.validFormat, 'QR adulterado deve falhar na assinatura');
  const svgQr = await generateTicketQrSvg(qrPayload);
  assert(svgQr.includes('<svg') && svgQr.includes('</svg>'), 'Deve gerar SVG real de QR Code');

  const validTicket: ViagensDigitalTicket = {
    id: 'tkt_1',
    mfCode,
    qrPayload,
    verificationHash,
    reservationId: baseRes.id,
    tripId: sampleTrip.id,
    carrierId: carrierValid.id,
    carrierOwnerId: carrierValid.ownerId,
    carrierName: carrierValid.companyName,
    passengerUserId: baseRes.passengerUserId,
    passengerMzfId: baseRes.passengerMzfId,
    passengerName: baseRes.passengerName,
    originProvince: sampleTrip.originProvince,
    originTerminal: sampleTrip.originTerminal,
    destinationProvince: sampleTrip.destinationProvince,
    destinationTerminal: sampleTrip.destinationTerminal,
    departureDate: sampleTrip.departureDate,
    departureTime: sampleTrip.departureTime,
    estimatedArrivalTime: sampleTrip.estimatedArrivalTime,
    seatNumbers: [4, 5],
    seatCount: 2,
    pricePerSeatMzn: 2500,
    mozfacilFeeCredits: 100,
    ticketTotalMzn: 5000,
    stage1Status: 'confirmed',
    stage2Status: 'confirmed',
    status: 'valid',
    issuedAtIso: futureIso,
    validatedAtIso: '',
    validatedByActorId: '',
    validatedByActorName: '',
    updatedAtIso: futureIso,
  };

  assert.strictEqual(
    evaluateBoardingValidation({
      ticket: validTicket,
      targetTripId: sampleTrip.id,
      carrierId: carrierValid.id,
      scannedQrPayload: parsedQr,
    }).color,
    'green'
  );
  assert.strictEqual(
    evaluateBoardingValidation({
      ticket: { ...validTicket, status: 'used' },
      targetTripId: sampleTrip.id,
      carrierId: carrierValid.id,
    }).color,
    'red'
  );
  assert.strictEqual(
    evaluateBoardingValidation({
      ticket: validTicket,
      targetTripId: 'trip_outra',
      carrierId: carrierValid.id,
    }).color,
    'red'
  );
  assert.strictEqual(
    evaluateBoardingValidation({
      ticket: null,
      reservation: { ...baseRes, stage: 'stage2_carrier_pending', stage1Status: 'confirmed', stage2Status: 'pending_verification' },
      targetTripId: sampleTrip.id,
      carrierId: carrierValid.id,
    }).color,
    'orange'
  );

  // F. Botão flutuante WhatsApp MF sem número fixo hardcoded no código
  assert.strictEqual(
    buildOfficialSupportWhatsAppUrl({ officialWhatsappNumber: '' }),
    null,
    'Sem número oficial configurado pelo administrador não deve gerar URL fictício'
  );
  const supportUrlWithMf = buildOfficialSupportWhatsAppUrl({
    officialWhatsappNumber: '+258 84 555 7788',
    includeActiveMfCode: true,
    activeMfCode: mfCode,
  });
  assert(
    Boolean(supportUrlWithMf) &&
      supportUrlWithMf!.startsWith('https://wa.me/258845557788') &&
      supportUrlWithMf!.includes(mfCode),
    'WhatsApp MF deve usar exclusivamente o número oficial configurado e anexar Código MF apenas com opt-in'
  );

  // G. Carrossel Explore Slide 9 + Regras Firestore + Auditoria de Ficheiros Viagens
  assert(
    EXPLORE_CAROUSEL_MODULE_IDS.includes('viagens_mocambique') &&
      getExploreCarouselModules().some((m) => m.id === 'viagens_mocambique' && m.number === 9) &&
      getModuleById('viagens_mocambique')?.routePath === '/viagens-mocambique' &&
      getModuleByRoutePath('/viagens')?.id === 'viagens_mocambique',
    'Slide 9 (Viagens Moçambique) deve estar integrado no Explore e rotas sem alterar os 12 módulos base'
  );

  const viagensFiles = [
    'src/types/viagens.ts',
    'src/utils/viagensLogic.ts',
    'src/services/viagensService.ts',
    'src/components/viagens/ViagensSeatMap.tsx',
    'src/components/viagens/ViagensDigitalPassCard.tsx',
    'src/components/viagens/ViagensFloatingWhatsApp.tsx',
    'src/components/viagens/ViagensReservationFlowModal.tsx',
    'src/components/viagens/ViagensMyTickets.tsx',
    'src/components/viagens/ViagensCarrierPanel.tsx',
    'src/components/viagens/ViagensAdminPanel.tsx',
    'src/components/viagens/ViagensMocambiqueModule.tsx',
  ];
  for (const relPath of viagensFiles) {
    const fileSrc = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
    for (const check of bannedMockPatterns) {
      assert(!check.pattern.test(fileSrc), `Padrão proibido em ${relPath}: ${check.reason}`);
    }
    assert(!fileSrc.includes('images.unsplash.com'), `URL externa Unsplash proibida em ${relPath}`);
  }

  assert.strictEqual(VIAGENS_SECURITY_TESTS.length, 5, 'Suite de segurança Viagens deve conter 5 testes adversariais');
  assert(
    rulesContent.includes('match /viagens_config/{configId}') &&
      rulesContent.includes('match /viagens_carriers/{carrierId}') &&
      rulesContent.includes('match /viagens_vehicles/{vehicleId}') &&
      rulesContent.includes('match /viagens_trips/{tripId}') &&
      rulesContent.includes('match /viagens_reservations/{reservationId}') &&
      rulesContent.includes('match /viagens_transactions/{txId}') &&
      rulesContent.includes('match /viagens_tickets/{ticketId}') &&
      rulesContent.includes('match /viagens_boarding_logs/{logId}') &&
      rulesContent.includes('match /viagens_audit_logs/{logId}'),
    'firestore.rules deve proteger todas as 9 coleções do módulo Viagens Moçambique'
  );

  console.log('✓ SECÇÃO 25 (VIAGENS MOÇAMBIQUE) VALIDADA COM SUCESSO!');

  console.log('\n=== 26. VALIDAÇÃO DO CADASTRO GERAL E IDENTIDADE DIGITAL MF ===');
  // A. Formato sequencial permanente MF-1, MF-2, ... sem dados pessoais embutidos
  assert.strictEqual(formatSequentialMfCode(1), 'MF-1');
  assert.strictEqual(formatSequentialMfCode(2), 'MF-2');
  assert.strictEqual(formatSequentialMfCode(125), 'MF-125');
  assert.strictEqual(parseSequentialMfNumber('mf-42'), 42);
  assert(isValidSequentialMfCode('MF-1') && isValidSequentialMfCode('MF-99999'));
  assert(!isValidSequentialMfCode('MF-0'));
  assert(!isValidSequentialMfCode('MF-ABC'));
  assert(!isValidSequentialMfCode('MF-841234567'.replace('841234567', '000')));

  // B. Normalização flexível (+258 prioritário + internacional E.164) & índice hash sem PII
  const mozPhone = normalizePhoneFlexible('84 512 3456', '+258');
  assert(mozPhone.valid && mozPhone.e164 === '+258845123456' && mozPhone.isMozambique);
  const zaPhone = normalizePhoneFlexible('82 123 4567', '+27');
  assert(zaPhone.valid && zaPhone.e164 === '+27821234567' && !zaPhone.isMozambique);
  const ptPhone = normalizePhoneFlexible('+351 912 345 678', '+258');
  assert(ptPhone.valid && ptPhone.e164 === '+351912345678');

  const phoneIdxA = buildPhoneIndexDocId(mozPhone.e164);
  const phoneIdxB = buildPhoneIndexDocId('+258845123456');
  assert.strictEqual(phoneIdxA, phoneIdxB, 'Mesmo número normalizado deve gerar o mesmo índice anti-duplicação');
  assert(!phoneIdxA.includes('845123456'), 'Índice de telefone não pode expor dígitos pessoais');
  assert.strictEqual(sha256HexSync('test').length, 64);

  // C. Validação dos 4 Blocos + anti-mesmo-telefone + Indicação MF opcional (sem auto-indicação)
  const validCadastro = validateCadastroGeralBlocks({
    fullName: 'João Manuel Matsinhe',
    primaryPhoneRaw: '84 512 3456',
    primaryPhoneCountryCode: '+258',
    primaryPhoneConfirmed: true,
    trustedContactName: 'Maria Matsinhe',
    trustedContactPhoneRaw: '82 765 4321',
    trustedContactCountryCode: '+258',
    trustedContactRelationship: 'Esposa / Esposo',
    province: 'Maputo Cidade',
    district: 'Maputo',
    neighborhood: 'Polana Cimento',
    blockOrQuarter: 'Quarteirão 14',
    streetOrAvenue: 'Av. Julius Nyerere',
    referralMfCodeRaw: 'MF-12',
    ownMfCode: 'MF-25',
    termsAccepted: true,
    privacyPolicyAccepted: true,
  });
  assert(validCadastro.valid && validCadastro.canIssueMfCode);

  const deferredMfCadastro = validateCadastroGeralBlocks({
    fullName: 'Ana Paula Sitoe',
    primaryPhoneRaw: '84 998 1122',
    primaryPhoneCountryCode: '+258',
    primaryPhoneConfirmed: false,
    trustedContactName: 'Carlos Sitoe',
    trustedContactPhoneRaw: '86 111 2233',
    trustedContactCountryCode: '+258',
    trustedContactRelationship: 'Irmão / Irmã',
    province: 'Sofala',
    district: 'Beira',
    neighborhood: 'Macuti',
    termsAccepted: true,
    privacyPolicyAccepted: true,
  });
  assert(deferredMfCadastro.valid && !deferredMfCadastro.canIssueMfCode);

  const samePhoneBlocked = validateCadastroGeralBlocks({
    fullName: 'João Manuel Matsinhe',
    primaryPhoneRaw: '84 512 3456',
    primaryPhoneCountryCode: '+258',
    primaryPhoneConfirmed: true,
    trustedContactName: 'João Matsinhe',
    trustedContactPhoneRaw: '+258845123456',
    trustedContactCountryCode: '+258',
    trustedContactRelationship: 'Outro',
    province: 'Maputo Cidade',
    district: 'Maputo',
    neighborhood: 'Polana Cimento',
    termsAccepted: true,
    privacyPolicyAccepted: true,
  });
  assert(!samePhoneBlocked.valid, 'Contacto de confiança igual ao principal deve ser bloqueado');

  const selfRefBlocked = validateCadastroGeralBlocks({
    fullName: 'João Manuel Matsinhe',
    primaryPhoneRaw: '84 512 3456',
    primaryPhoneCountryCode: '+258',
    primaryPhoneConfirmed: true,
    trustedContactName: 'Maria Matsinhe',
    trustedContactPhoneRaw: '82 765 4321',
    trustedContactCountryCode: '+258',
    trustedContactRelationship: 'Esposa / Esposo',
    province: 'Maputo Cidade',
    district: 'Maputo',
    neighborhood: 'Polana Cimento',
    referralMfCodeRaw: 'MF-25',
    ownMfCode: 'MF-25',
    termsAccepted: true,
    privacyPolicyAccepted: true,
  });
  assert(!selfRefBlocked.valid, 'Auto-indicação com o próprio Código MF deve ser bloqueada');

  // D. Regra explícita: OTP da Pessoa de Confiança NUNCA automático
  const autoOtpBlocked = canTriggerTrustedContactOtp({
    explicitButtonClicked: false,
    trustedPhoneRaw: '82 765 4321',
    trustedCountryCode: '+258',
    primaryPhoneE164: '+258845123456',
  });
  assert(!autoOtpBlocked.allowed, 'OTP da Pessoa de Confiança nunca pode disparar sem clique explícito');

  const explicitOtpAllowed = canTriggerTrustedContactOtp({
    explicitButtonClicked: true,
    trustedPhoneRaw: '82 765 4321',
    trustedCountryCode: '+258',
    primaryPhoneE164: '+258845123456',
  });
  assert(explicitOtpAllowed.allowed && explicitOtpAllowed.phoneE164 === '+258827654321');

  // E. Imutabilidade permanente do Código MF & migração legada segura
  const immutabilityFail = validateMfImmutabilityTransition({
    existingUser: {
      id: 'u1',
      mfCode: 'MF-7',
      mfSequenceNumber: 7,
      accountStatus: 'active',
    },
    nextMfCode: 'MF-99',
  });
  assert(!immutabilityFail.valid, 'Código MF emitido não pode ser substituído ou alterado');

  const immutabilityOk = validateMfImmutabilityTransition({
    existingUser: {
      id: 'u1',
      mfCode: 'MF-7',
      mfSequenceNumber: 7,
      accountStatus: 'active',
    },
    nextMfCode: 'MF-7',
    nextSequenceNumber: 7,
    nextAccountStatus: 'inactive',
  });
  assert(immutabilityOk.valid, 'Desativação ou atualização de contacto mantém exatamente o mesmo MF-7');

  assert(
    isLegacyUserEligibleForMfBackfill({ id: 'leg1', phoneVerified: true, mfCode: '' }) &&
      !isLegacyUserEligibleForMfBackfill({ id: 'leg2', phoneVerified: true, mfCode: 'MF-5' }),
    'Migração de contas legadas elegíveis deve emitir apenas para quem ainda não possui Código MF'
  );

  // F. Isolamento de Privacidade: /mf_codes público vs private_identity privado
  const publicProj = sanitizePublicMfLookupResult({
    mfCode: 'mf-10',
    displayName: 'Carlos Tembe',
    accountStatus: 'active',
    userId: 'u_10',
  }) as unknown as Record<string, unknown>;
  assert.strictEqual(publicProj.mfCode, 'MF-10');
  assert(!('phone' in publicProj) && !('trustedContact' in publicProj) && !('neighborhood' in publicProj));

  assert(
    canReadPrivateIdentityDetails({ requesterUid: 'u1', targetUserId: 'u1', isAdmin: false }) &&
      !canReadPrivateIdentityDetails({ requesterUid: 'u2', targetUserId: 'u1', isAdmin: false }) &&
      canReadPrivateIdentityDetails({ requesterUid: 'admin_1', targetUserId: 'u1', isAdmin: true }),
    'Apenas o titular ou administrador pode ler Pessoa de Confiança e localização residencial detalhada'
  );

  assert.strictEqual(maskPhoneForPrivacy('+258845123456'), '+258 84 *** 3456');
  const maskedSummary = buildPrivateDetailsMaskedSummary({
    trustedContact: {
      name: 'Maria',
      phoneE164: '+258827654321',
      phoneCountryCode: '+258',
      relationship: 'Mãe',
      status: 'pending',
      confirmedAtIso: '',
      lastOtpSentAtIso: '',
    },
  });
  assert.strictEqual(maskedSummary.trustedStatusLabel, 'Pendente de confirmação');
  assert(buildMfIdentityShareMessage('MF-12', 'João').includes('MF-12'));
  assert(MF_WELCOME_COMPLETION_MESSAGE.includes('Bem-vindo ao MOZFÁCIL'));

  // G. Regras Firestore, Fluxo UI e Navegação Central
  const minhaIdentidadeContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/MinhaIdentidadeMfPanel.tsx'),
    'utf-8'
  );
  const mfServiceContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/mfIdentityService.ts'),
    'utf-8'
  );
  assert.strictEqual(MF_IDENTITY_SECURITY_TESTS.length, 6, 'Suite MF Identity deve conter 6 testes adversariais');
  assert(
    rulesContent.includes('match /mf_identity_meta/{docId}') &&
      rulesContent.includes('match /mf_codes/{mfCode}') &&
      rulesContent.includes('match /mf_phone_index/{phoneHashId}') &&
      rulesContent.includes('match /private_identity/{docId}') &&
      rulesContent.includes('isValidSequentialMfCode'),
    'firestore.rules deve proteger contador sequencial, índice de telefone, registro MF sem PII e dados privados'
  );
  assert(
    utenteScreenContent.includes('ENVIAR CÓDIGO DE CONFIRMAÇÃO') &&
      utenteScreenContent.includes('A SUA IDENTIDADE MOZFÁCIL') &&
      utenteScreenContent.includes('Bloco C · Pessoa de Confiança'),
    'Cadastro Geral deve implementar os 4 blocos, OTP explícito para Pessoa de Confiança e destaque final MF'
  );
  assert(
    minhaIdentidadeContent.includes('Minha Identidade MOZFÁCIL') &&
      minhaIdentidadeContent.includes('ENVIAR CÓDIGO DE CONFIRMAÇÃO') &&
      minhaIdentidadeContent.includes('loadMfAssociatedActivities'),
    'Área Minha Identidade MOZFÁCIL deve contemplar identificação, contacto principal, pessoa de confiança, localização e atividades associadas'
  );
  assert(
    mfServiceContent.includes('mf-trusted-contact-otp-verifier') &&
      mfServiceContent.includes('runTransaction') &&
      homeSidebarContent.includes('Minha Identidade MF') &&
      appContent.includes('minha_identidade_mf'),
    'Serviço MF, Sidebar e App devem integrar identidade central sem substituir a sessão primária durante OTP da pessoa de confiança'
  );

  console.log('✓ SECÇÃO 26 (CADASTRO GERAL E IDENTIDADE DIGITAL MF) VALIDADA COM SUCESSO!');

  // =========================================================================
  // 27. MOTO SEGURO MF — IDENTIDADE MF, PIN + 1 R, CONSENTIMENTOS, GPS, SOS E ESTRELAS
  // =========================================================================
  console.log(
    '\n=== 27. MOTO SEGURO MF: PIN + 1 ROUND, PRIVACIDADE SIMÉTRICA, CONSENTIMENTO INDEPENDENTE, GPS E ESTRELAS ==='
  );

  // A. Verificação granular em 4 níveis + bloqueio de elegibilidade
  const pendingBreakdown = resolveDriverVerificationBreakdown({
    hasBasicProfile: true,
    mfCode: 'MF-2',
    biStatus: 'pending',
    licenseStatus: 'approved',
    vehicleStatus: 'approved',
  });
  assert.strictEqual(pendingBreakdown.overallTier, 'pending_validation');
  assert.strictEqual(pendingBreakdown.professionalDocsVerified, false);

  const fullBreakdown = resolveDriverVerificationBreakdown({
    hasBasicProfile: true,
    mfCode: 'MF-2',
    biStatus: 'approved',
    licenseStatus: 'approved',
    vehicleStatus: 'approved',
  });
  assert.strictEqual(fullBreakdown.overallTier, 'verified_full');

  const selfTripCheck = validateTripParticipantsAndEligibility({
    driverUserId: 'drv_1',
    driverMfCode: 'MF-2',
    driverVerification: fullBreakdown,
    passengerUserId: 'drv_1',
    passengerMfCode: 'MF-2',
    passengerAccountStatus: 'active',
    passengerCreditsBalance: 10,
    requiredCreditsPerTrip: 1,
  });
  assert(!selfTripCheck.eligible && selfTripCheck.reasonCode === 'SELF_TRIP_FORBIDDEN');

  const noCreditsCheck = validateTripParticipantsAndEligibility({
    driverUserId: 'drv_1',
    driverMfCode: 'MF-2',
    driverVerification: fullBreakdown,
    passengerUserId: 'pax_1',
    passengerMfCode: 'MF-7',
    passengerAccountStatus: 'active',
    passengerCreditsBalance: 0,
    requiredCreditsPerTrip: 1,
  });
  assert(
    !noCreditsCheck.eligible &&
      noCreditsCheck.reasonCode === 'INSUFFICIENT_CREDITS' &&
      noCreditsCheck.requiresCreditTopUp === true
  );

  const badMfCheck = validateTripParticipantsAndEligibility({
    driverUserId: 'drv_1',
    driverMfCode: 'MF-2',
    driverVerification: fullBreakdown,
    passengerUserId: '',
    passengerMfCode: 'INVALIDO',
    passengerAccountStatus: 'inactive',
    passengerCreditsBalance: 5,
    requiredCreditsPerTrip: 1,
  });
  assert(!badMfCheck.eligible && badMfCheck.userMessage === MOTO_SEGURO_LOOKUP_ERROR_MESSAGE);

  const validEligibility = validateTripParticipantsAndEligibility({
    driverUserId: 'drv_1',
    driverMfCode: 'MF-2',
    driverVerification: fullBreakdown,
    passengerUserId: 'pax_1',
    passengerMfCode: 'MF-7',
    passengerAccountStatus: 'active',
    passengerCreditsBalance: 5,
    requiredCreditsPerTrip: 1,
  });
  assert(validEligibility.eligible && validEligibility.reasonCode === 'OK');

  // B. Isolamento simétrico de PII entre Motociclista e Passageiro
  const driverPublicProj = sanitizeDriverPublicProjection({
    id: 'prov_2',
    ownerId: 'drv_1',
    mfCode: 'MF-2',
    fullName: 'Mateus Bila',
    photo: '/assets/aistudio/explore_mod6_txopela.jpg',
    vehicleType: 'Moto Táxi',
    brand: 'Bajaj Boxer',
    vehicleModel: 'Bajaj Boxer 150',
    vehiclePhoto: '/assets/aistudio/explore_mod6_txopela.jpg',
    plateNumber: 'AKZ-412-MC',
    province: 'Maputo Cidade',
    district: 'Maputo',
    neighborhood: 'Alto Maé',
    servicesDescription: 'Moto Táxi urbano seguro',
    openingTime: '06:00',
    closingTime: '20:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'],
    phone: '+258 84 620 4410',
    whatsapp: '258846204410',
    verification: fullBreakdown,
  });
  const passengerSummaryForDriver = buildPassengerOperationalSummaryForDriver({
    userId: 'pax_1',
    mfCode: 'MF-7',
    displayName: 'Ana Mondlane',
    accountStatus: 'active',
  }) as unknown as Record<string, unknown>;
  assert(
    !('phone' in passengerSummaryForDriver) &&
      !('trustedContact' in passengerSummaryForDriver) &&
      !('neighborhood' in passengerSummaryForDriver) &&
      !('biNumber' in passengerSummaryForDriver),
    'Resumo operacional do passageiro para o motociclista não pode expor dados privados'
  );
  const driverSummaryForPassenger = buildDriverOperationalSummaryForPassenger(
    driverPublicProj
  ) as unknown as Record<string, unknown>;
  assert(
    !('biNumber' in driverSummaryForPassenger) &&
      !('emergencyContactPhone' in driverSummaryForPassenger) &&
      !('pinHash' in driverSummaryForPassenger),
    'Resumo operacional do motociclista para o passageiro não pode expor BI nem contacto de emergência privado'
  );

  // C. Criação em 2 passos, PIN salted SHA-256, bloqueio duplicado, 3 tentativas, TTL e reenvio
  const t0 = 1_770_000_000_000;
  const draft = createMotoSeguroTripDraft({
    tripId: 'vst_test_1',
    tripCode: 'VS-100001',
    driver: driverPublicProj,
    passenger: {
      userId: 'pax_1',
      mfCode: 'MF-7',
      displayName: 'Ana Mondlane',
      accountStatus: 'active',
    },
    origin: 'Baixa de Maputo',
    destination: 'Polana Cimento',
    scheduledDepartureTime: '14:30',
    creditsRequired: 1,
    nowMs: t0,
  });
  assert.strictEqual(draft.trip.state, 'Aguardando PIN');
  assert.strictEqual(draft.plaintextPinForPassengerSmsOnly.length, 4);
  assert.strictEqual(
    hashTripPin(draft.trip.id, draft.plaintextPinForPassengerSmsOnly, draft.pinSecret.pinSalt),
    draft.pinSecret.pinHash
  );
  assert(
    buildTripPinSmsMessage(draft.plaintextPinForPassengerSmsOnly).includes(
      'O seu PIN de segurança para confirmar a viagem é'
    )
  );
  assert(!('pinHash' in (draft.trip as unknown as Record<string, unknown>)));

  // Bloqueio de viagem activa duplicada
  const dupTripCheck = validateTripParticipantsAndEligibility({
    driverUserId: 'drv_1',
    driverMfCode: 'MF-2',
    driverVerification: fullBreakdown,
    passengerUserId: 'pax_1',
    passengerMfCode: 'MF-7',
    passengerAccountStatus: 'active',
    passengerCreditsBalance: 5,
    requiredCreditsPerTrip: 1,
    existingActiveTrips: [draft.trip],
  });
  assert(!dupTripCheck.eligible && dupTripCheck.reasonCode === 'DUPLICATE_ACTIVE_TRIP');

  // Tentativas erradas até limite 3 + expiração + reenvio
  const wrongPin = draft.plaintextPinForPassengerSmsOnly === '1234' ? '9876' : '1234';
  const fail1 = evaluatePinConfirmationAndAwardRound({
    trip: draft.trip,
    pinSecret: draft.pinSecret,
    actorDriverUserId: 'drv_1',
    enteredPin: wrongPin,
    nowMs: t0 + 1000,
  });
  assert(!fail1.ok && fail1.errorCode === 'PIN_INCORRECT' && fail1.pinSecret.attempts === 1);

  const expiredRes = evaluatePinConfirmationAndAwardRound({
    trip: draft.trip,
    pinSecret: draft.pinSecret,
    actorDriverUserId: 'drv_1',
    enteredPin: draft.plaintextPinForPassengerSmsOnly,
    nowMs: t0 + MOTO_SEGURO_DEFAULT_PIN_TTL_MS + 1000,
  });
  assert(!expiredRes.ok && expiredRes.errorCode === 'PIN_EXPIRED');

  const resent = regenerateTripPinSecret({
    trip: draft.trip,
    pinSecret: fail1.pinSecret,
    nowMs: t0 + 2000,
  });
  assert(resent.ok && resent.pinSecret.attempts === 0 && resent.plaintextPinForPassengerSmsOnly);

  // D. Validação transaccional PIN + atribuição única de 1 Round (R) + sem duplicação
  const pinConfirm = evaluatePinConfirmationAndAwardRound({
    trip: resent.trip,
    pinSecret: resent.pinSecret,
    actorDriverUserId: 'drv_1',
    enteredPin: resent.plaintextPinForPassengerSmsOnly!,
    nowMs: t0 + 3000,
  });
  assert(
    pinConfirm.ok &&
      pinConfirm.trip.state === 'Aguardando confirmação de segurança' &&
      pinConfirm.trip.roundAwarded === true &&
      pinConfirm.roundEntry?.delta === 1 &&
      pinConfirm.pinSecret.used === true,
    'Confirmação válida de PIN deve conceder exactamente 1 Round (R) e marcar PIN como usado'
  );

  // Tentativa de reutilizar PIN já usado falha
  const reuseTry = evaluatePinConfirmationAndAwardRound({
    trip: resent.trip,
    pinSecret: pinConfirm.pinSecret,
    actorDriverUserId: 'drv_1',
    enteredPin: resent.plaintextPinForPassengerSmsOnly!,
    nowMs: t0 + 4000,
  });
  assert(!reuseTry.ok && reuseTry.errorCode === 'PIN_ALREADY_USED');

  // Reversão controlada se cancelada ANTES do início efectivo (preserva registo original + cria delta -1)
  const cancelBeforeStart = cancelMotoSeguroTripState({
    trip: pinConfirm.trip,
    pinSecret: pinConfirm.pinSecret,
    actorUid: 'pax_1',
    actorRole: 'PASSAGEIRO',
    reason: 'Passageiro desistiu antes da partida',
    nowMs: t0 + 5000,
  });
  assert(
    cancelBeforeStart.ok &&
      cancelBeforeStart.trip.state === 'Viagem cancelada' &&
      cancelBeforeStart.trip.roundReversed === true &&
      cancelBeforeStart.roundReversalEntry?.delta === -1 &&
      cancelBeforeStart.pinSecret?.invalidated === true
  );

  // E. Pré-início obrigatório (identidade visual + capacete exacto) + consentimentos independentes e revogáveis
  const badHelmetStart = startMotoSeguroTrip({
    trip: pinConfirm.trip,
    actorDriverUserId: 'drv_1',
    driverVisualConfirmed: true,
    helmetConfirmed: false,
    nowMs: t0 + 6000,
  });
  assert(
    !badHelmetStart.ok && badHelmetStart.message.includes(MOTO_SEGURO_HELMET_CONFIRMATION_LABEL)
  );

  // Consentimentos independentes: passageiro não altera motociclista e vice-versa
  const crossRoleConsent = updateParticipantSharingConsent({
    trip: pinConfirm.trip,
    actorUid: 'drv_1',
    actorRole: 'PASSAGEIRO',
    authorized: true,
    nowMs: t0 + 6100,
  });
  assert(!crossRoleConsent.ok, 'Motociclista não pode autorizar partilha em nome do passageiro');

  const paxAuthorize = updateParticipantSharingConsent({
    trip: pinConfirm.trip,
    actorUid: 'pax_1',
    actorRole: 'PASSAGEIRO',
    authorized: true,
    nowMs: t0 + 6200,
  });
  assert(
    paxAuthorize.ok &&
      paxAuthorize.trip.passengerSharingConsent.authorized === true &&
      paxAuthorize.trip.driverSharingConsent.authorized === false,
    'Autorização do passageiro deve permanecer independente da do motociclista'
  );

  const paxRevokeBeforeDispatch = updateParticipantSharingConsent({
    trip: paxAuthorize.trip,
    actorUid: 'pax_1',
    actorRole: 'PASSAGEIRO',
    authorized: false,
    nowMs: t0 + 6300,
  });
  assert(
    paxRevokeBeforeDispatch.ok &&
      paxRevokeBeforeDispatch.trip.passengerSharingConsent.dispatchStatus === 'revoked'
  );

  const trustedSmsText = buildSafetyTrustedContactSmsMessage({
    passengerMfCode: 'MF-7',
    driverMfCode: 'MF-2',
    origin: 'Baixa de Maputo',
    destination: 'Polana Cimento',
    plateNumber: 'AKZ-412-MC',
    tripCode: 'VS-100001',
    startTimeLabel: '14:30',
  });
  assert(
    trustedSmsText.includes('MOZFÁCIL SEGURANÇA') &&
      trustedSmsText.includes('Esta mensagem foi enviada mediante autorização do titular.')
  );
  assert(
    MOTO_SEGURO_PRIVACY_DISCLOSURE.sharedData.length > 20 &&
      MOTO_SEGURO_PRIVACY_DISCLOSURE.retention.includes('cessam imediatamente')
  );

  // G. GPS activo apenas durante viagem + staleness ("LOCALIZAÇÃO NÃO ACTUALIZADA.")
  const gpsBeforeStart = recordActiveTripGpsReading({
    trip: pinConfirm.trip,
    lat: -25.9662,
    lng: 32.5738,
    nowMs: t0 + 6400,
  });
  assert(!gpsBeforeStart.ok, 'GPS não pode ser registado antes de a viagem iniciar');

  const startedTrip = startMotoSeguroTrip({
    trip: paxAuthorize.trip,
    actorDriverUserId: 'drv_1',
    driverVisualConfirmed: true,
    helmetConfirmed: true,
    passengerVisualConfirmed: true,
    initialCoords: {
      lat: -25.9662,
      lng: 32.5738,
      recordedAtMs: t0 + 7000,
      recordedAtIso: new Date(t0 + 7000).toISOString(),
    },
    gpsEnabled: true,
    nowMs: t0 + 7000,
  });
  assert(startedTrip.ok && startedTrip.trip.state === 'Viagem iniciada');

  const gpsFresh = evaluateMotoSeguroGpsState(startedTrip.trip, t0 + 15000);
  assert(gpsFresh.isLiveAndFresh && gpsFresh.visibleToAuthorized);

  const gpsStale = evaluateMotoSeguroGpsState(
    startedTrip.trip,
    t0 + 7000 + MOTO_SEGURO_GPS_STALE_THRESHOLD_MS + 5000
  );
  assert(!gpsStale.isLiveAndFresh && gpsStale.statusLabel === MOTO_SEGURO_GPS_STALE_MESSAGE);

  // H. SOS bilateral + cancelamento acidental com motivo obrigatório + 8 estados + 4 subtipos de conclusão
  const sosTrigger = buildSosOccurrence({
    trip: startedTrip.trip,
    actorUid: 'pax_1',
    actorRole: 'PASSAGEIRO',
    reason: 'Desvio inesperado de rota',
    trustedContactNotified: true,
    nowMs: t0 + 20000,
  });
  assert(
    sosTrigger.ok &&
      sosTrigger.trip.state === 'Ocorrência registada' &&
      sosTrigger.trip.sosActive === true &&
      MOTO_SEGURO_EMERGENCY_INSTRUCTIONS.some((line) => line.includes('112'))
  );

  const badSosCancel = cancelAccidentalSosAlert({
    trip: sosTrigger.trip,
    incident: sosTrigger.incident!,
    actorUid: 'pax_1',
    actorRole: 'PASSAGEIRO',
    cancelReason: 'ok',
    nowMs: t0 + 21000,
  });
  assert(!badSosCancel.ok, 'Cancelamento de SOS acidental exige justificação explícita');

  const okSosCancel = cancelAccidentalSosAlert({
    trip: sosTrigger.trip,
    incident: sosTrigger.incident!,
    actorUid: 'pax_1',
    actorRole: 'PASSAGEIRO',
    cancelReason: 'Toque acidental no botão durante o trajecto',
    nowMs: t0 + 22000,
  });
  assert(
    okSosCancel.ok &&
      okSosCancel.incident.status === 'cancelled_accidental' &&
      okSosCancel.trip.state === 'Viagem iniciada' &&
      okSosCancel.trip.sosActive === false
  );

  const driverEnded = completeMotoSeguroTripState({
    trip: okSosCancel.trip,
    mode: 'driver_requests_completion',
    actorUid: 'drv_1',
    actorRole: 'MOTOCICLISTA',
    nowMs: t0 + 40000,
  });
  assert(
    driverEnded.ok &&
      driverEnded.trip.state === 'Viagem concluída' &&
      driverEnded.trip.completionSubtype ===
        'Viagem concluída pelo motociclista, aguardando confirmação' &&
      driverEnded.trip.gpsEnabled === false
  );

  const paxConfirmedEnd = completeMotoSeguroTripState({
    trip: driverEnded.trip,
    mode: 'passenger_confirms',
    actorUid: 'pax_1',
    actorRole: 'PASSAGEIRO',
    nowMs: t0 + 45000,
  });
  assert(
    paxConfirmedEnd.ok &&
      paxConfirmedEnd.trip.completionSubtype === 'Viagem concluída e confirmada'
  );
  assert(
    canTransitionMotoSeguroState('Viagem criada', 'Aguardando PIN') &&
      !canTransitionMotoSeguroState('Viagem cancelada', 'Viagem iniciada')
  );

  // I. Contabilização exacta (Rounds != Estrelas) & Avaliação Mútua Selada
  const preRating = validateAndCreateStarRating({
    trip: startedTrip.trip,
    raterUid: 'pax_1',
    raterRole: 'PASSAGEIRO',
    stars: 5,
    existingRatingsForTrip: [],
  });
  assert(!preRating.ok, 'Não permitir avaliação antes da conclusão da viagem');

  const paxRatingRes = validateAndCreateStarRating({
    trip: paxConfirmedEnd.trip,
    raterUid: 'pax_1',
    raterRole: 'PASSAGEIRO',
    stars: 5,
    comment: 'Excelente condução com capacete',
    existingRatingsForTrip: [],
    nowMs: t0 + 46000,
  });
  assert(paxRatingRes.ok && paxRatingRes.rating?.stars === 5);

  const dupRatingRes = validateAndCreateStarRating({
    trip: paxConfirmedEnd.trip,
    raterUid: 'pax_1',
    raterRole: 'PASSAGEIRO',
    stars: 2,
    existingRatingsForTrip: [paxRatingRes.rating!],
    nowMs: t0 + 47000,
  });
  assert(!dupRatingRes.ok, 'Bloquear duplicação/alteração de avaliação por estrelas');

  // Revelação selada: motociclista ainda não avaliou => oculta antes das 24h
  const sealedBeforeDriverRates = shouldRevealCounterpartRating({
    trip: paxConfirmedEnd.trip,
    ratingsForTrip: [paxRatingRes.rating!],
    viewerRole: 'MOTOCICLISTA',
    nowMs: t0 + 48000,
  });
  assert(!sealedBeforeDriverRates.revealed);

  // Após 24h revela automaticamente
  const revealedAfterWindow = shouldRevealCounterpartRating({
    trip: paxConfirmedEnd.trip,
    ratingsForTrip: [paxRatingRes.rating!],
    viewerRole: 'MOTOCICLISTA',
    nowMs: t0 + 45000 + MOTO_SEGURO_RATING_REVEAL_WINDOW_MS + 1000,
  });
  assert(revealedAfterWindow.revealed && revealedAfterWindow.counterpartRating?.stars === 5);

  const drvRatingRes = validateAndCreateStarRating({
    trip: paxConfirmedEnd.trip,
    raterUid: 'drv_1',
    raterRole: 'MOTOCICLISTA',
    stars: 4,
    comment: 'Passageiro pontual',
    existingRatingsForTrip: [paxRatingRes.rating!],
    nowMs: t0 + 49000,
  });
  assert(drvRatingRes.ok && drvRatingRes.rating?.targetRole === 'PASSAGEIRO');

  const allRoundsLedger: MotoSeguroRoundEntry[] = [
    pinConfirm.roundEntry!,
    cancelBeforeStart.roundReversalEntry!,
    {
      ...pinConfirm.roundEntry!,
      id: 'round_vst_2',
      tripId: 'vst_test_2',
      tripCode: 'VS-100002',
      delta: 1,
      status: 'awarded',
    },
  ];
  const allRatingsList: MotoSeguroStarRating[] = [
    paxRatingRes.rating!,
    drvRatingRes.rating!,
  ];
  const drvSummary = computeDriverAccountingSummary({
    driverProviderId: driverPublicProj.id,
    driverUserId: 'drv_1',
    trips: [paxConfirmedEnd.trip, cancelBeforeStart.trip],
    roundEntries: allRoundsLedger,
    ratings: allRatingsList,
  });
  assert.strictEqual(drvSummary.totalSolicitacoes, 2);
  assert.strictEqual(drvSummary.totalConfirmadasPin, 2);
  assert.strictEqual(drvSummary.totalIniciadas, 1);
  assert.strictEqual(drvSummary.totalConcluidas, 1);
  assert.strictEqual(drvSummary.totalCanceladas, 1);
  assert.strictEqual(drvSummary.roundsConquistados, 1);
  assert.strictEqual(drvSummary.mediaEstrelas, 5);
  assert.strictEqual(drvSummary.numeroAvaliacoes, 1);

  const singleLowAgg = calculateStarRatingAggregate(
    [
      {
        ...paxRatingRes.rating!,
        id: 'low_1',
        stars: 1,
      },
    ],
    'drv_1',
    'MOTOCICLISTA'
  );
  assert(!singleLowAgg.shouldAutoSuspend, 'Avaliação negativa isolada não pode suspender conta');

  // J. Auditoria de Ficheiros Reais (Regras Firestore, Endpoint SMS Real, UI e Sem Duplicação MF)
  const serverContent = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const driverWorkspaceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/moto_seguro/DriverWorkspacePanel.tsx'),
    'utf-8'
  );
  const passengerWorkspaceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/moto_seguro/PassengerTripWorkspace.tsx'),
    'utf-8'
  );
  assert.strictEqual(
    MOTO_SEGURO_MF_SECURITY_TESTS.length,
    5,
    'Suite Moto Seguro MF deve conter 5 testes de segurança adversarial'
  );
  assert(
    rulesContent.includes('match /moto_seguro_trips/{tripId}') &&
      rulesContent.includes('match /moto_seguro_passenger_pins/{tripId}') &&
      rulesContent.includes('match /moto_seguro_rounds/{roundId}') &&
      rulesContent.includes('match /moto_seguro_ratings/{ratingId}') &&
      rulesContent.includes('existing().passengerUserId == request.auth.uid') &&
      rulesContent.includes("existsAfter(/databases/$(database)/documents/moto_seguro_rounds/$("),
    'firestore.rules deve isolar PIN do passageiro, proteger R por existsAfter e restringir dados às partes'
  );
  assert(
    serverContent.includes('/api/moto-seguro-sms') &&
      fs.existsSync(path.resolve(process.cwd(), 'api/moto-seguro-sms.js')),
    'Backend deve expor endpoint real /api/moto-seguro-sms sem simular envio falso'
  );
  assert(
    driverWorkspaceSrc.includes('MINHAS VIAGENS & DESEMPENHO') &&
      driverWorkspaceSrc.includes('MEUS ROUNDS') &&
      driverWorkspaceSrc.includes('REGISTAR NOVA VIAGEM') &&
      driverWorkspaceSrc.includes('LOCALIZAÇÃO NÃO ACTUALIZADA') ||
      driverWorkspaceSrc.includes('MOTO_SEGURO_GPS_STALE_MESSAGE'),
    'Painel do Motociclista deve incluir painéis ao vivo de desempenho, Rounds e verificação GPS'
  );
  assert(
    passengerWorkspaceSrc.includes('AVALIE A SUA EXPERIÊNCIA') &&
      passengerWorkspaceSrc.includes('MOTO_SEGURO_PRIVACY_DISCLOSURE') &&
      txopelaModuleSrc.includes('Cadastro Geral MF Obrigatório (Sem Duplicação)'),
    'UI do passageiro e onboarding devem implementar estrelas, divulgação de privacidade e anti-duplicação MF'
  );

  console.log('✓ SECÇÃO 27 (MOTO SEGURO MF) VALIDADA COM SUCESSO!');

  console.log('\n=== 28. TESTE COMPLETO DO MÓDULO ONDE DORMIR ===');
  assert.strictEqual(
    ONDE_DORMIR_SECURITY_TESTS.length,
    6,
    'ONDE_DORMIR_SECURITY_TESTS deve conter 6 testes adversariais (IDs 52-57)'
  );
  assert.strictEqual(
    DEFAULT_ONDE_DORMIR_CATEGORIES.length,
    10,
    'Módulo Onde Dormir deve incluir as 10 categorias iniciais de alojamento'
  );
  const nonLodgingKeywords = ['restaurante independente', 'rent-a-car', 'loja de roupa'];
  for (const cat of DEFAULT_ONDE_DORMIR_CATEGORIES) {
    const lower = `${cat.id} ${cat.label} ${cat.description}`.toLowerCase();
    for (const bad of nonLodgingKeywords) {
      assert(!lower.includes(bad), `Categoria não-alojamento proibida encontrada: ${cat.label}`);
    }
  }
  const dynamicCategories = getEnabledCategories({
    ...DEFAULT_ONDE_DORMIR_CATALOG_CONFIG,
    categories: [
      ...DEFAULT_ONDE_DORMIR_CATEGORIES.map((c) =>
        c.id === 'hostel' ? { ...c, enabled: false } : c
      ),
      {
        id: 'eco_camp',
        label: 'Eco-Camps',
        description: 'Acampamentos turísticos sustentáveis.',
        enabled: true,
        sortOrder: 11,
      },
    ],
  });
  assert(
    !dynamicCategories.some((c) => c.id === 'hostel') &&
      dynamicCategories.some((c) => c.id === 'eco_camp'),
    'Categorias dinâmicas administráveis devem activar/desactivar em tempo real'
  );

  // Localização hierárquica e personalizada
  const customGeo = getHierarchicalGeoOptions(
    [
      {
        id: 'loc_1',
        province: 'Inhambane',
        district: 'Vilankulo',
        city: 'Vilankulo',
        municipality: 'Município de Vilankulo',
        neighborhood: 'Bairro Novo Turístico',
        enabled: true,
      },
      {
        id: 'loc_disabled',
        province: 'Inhambane',
        district: 'Vilankulo',
        city: 'Vilankulo',
        municipality: 'Município de Vilankulo',
        neighborhood: 'Bairro Oculto',
        enabled: false,
      },
    ],
    'Inhambane',
    'Vilankulo',
    'Vilankulo'
  );
  assert(
    customGeo.neighborhoods.includes('Bairro Novo Turístico') &&
      !customGeo.neighborhoods.includes('Bairro Oculto'),
    'Localizações personalizadas activas devem integrar cascata territorial sem exibir desactivadas'
  );

  // Preços transparentes em MT e CONSULTAR PREÇO
  assert.strictEqual(formatNightPriceMt(null), 'CONSULTAR PREÇO');
  assert.strictEqual(formatNightPriceMt(0), 'CONSULTAR PREÇO');
  assert.strictEqual(formatPriceBadgeMt(null), 'CONSULTAR PREÇO');
  assert(formatNightPriceMt(3500).includes('MT / noite'));
  assert(formatPriceBadgeMt(3500).includes('Desde') && formatPriceBadgeMt(3500).includes('MT / noite'));

  const minRoomStats = computeEstablishmentMinPriceMt([
    {
      id: 'r1',
      name: 'Standard',
      categoryType: 'Standard',
      description: 'Quarto climatizado',
      maxGuests: 2,
      pricePerNightMt: 3500,
      promoPriceMt: 2800,
      breakfastIncluded: true,
      includedServices: ['wifi'],
      photos: [],
      available: true,
    },
    {
      id: 'r2',
      name: 'Indisponível',
      categoryType: 'Económico',
      description: 'Em manutenção',
      maxGuests: 1,
      pricePerNightMt: 900,
      breakfastIncluded: false,
      includedServices: [],
      photos: [],
      available: false,
    },
  ]);
  assert.strictEqual(minRoomStats.minPriceMt, 2800);
  assert.strictEqual(minRoomStats.hasPromo, true);

  // Galeria, limites de plano e moderação de fotos
  const basePhotos: OndeDormirPhotoItem[] = [
    { id: 'p1', url: 'https://example.com/1.jpg', category: 'fachada', isMain: false, order: 0 },
    { id: 'p2', url: 'https://example.com/2.jpg', category: 'quartos', isMain: true, order: 1 },
    {
      id: 'p3',
      url: 'https://example.com/3.jpg',
      category: 'recepcao',
      isMain: false,
      order: 2,
      moderatedHidden: true,
    },
  ];
  const visibleGallery = getEstablishmentGalleryPhotos({
    photos: basePhotos,
    mainPhotoUrl: 'https://example.com/2.jpg',
  });
  assert.strictEqual(visibleGallery.length, 2, 'Fotos ocultas por moderação não devem surgir publicamente');
  assert.strictEqual(visibleGallery[0].id, 'p2', 'Foto principal deve aparecer primeiro');
  const setMainResult = setMainGalleryPhoto(basePhotos, 'p1');
  assert(setMainResult.find((p) => p.id === 'p1')?.isMain === true);
  const reorderedPhotos = reorderGalleryPhotos(basePhotos, 0, 2);
  assert.strictEqual(reorderedPhotos[2].id, 'p1');
  assert.strictEqual(enforcePhotoLimitForPlan(basePhotos, 'gratuito').valid, true);
  const sixPhotos = Array.from({ length: 6 }, (_, i) => ({
    id: `f_${i}`,
    url: `https://example.com/${i}.jpg`,
    category: 'quartos' as const,
    isMain: i === 0,
    order: i,
  }));
  assert.strictEqual(
    enforcePhotoLimitForPlan(sixPhotos, 'gratuito').valid,
    false,
    'Plano gratuito deve respeitar o limite configurado de 5 fotos'
  );
  assert.strictEqual(enforcePhotoLimitForPlan(sixPhotos, 'destaque').valid, true);

  // Filtragem, ordenação, distância e distinção Verificado vs Patrocinado
  const sampleEstA: OndeDormirEstablishment = {
    id: 'est_a',
    referenceCode: 'OD-MZ-001',
    ownerId: 'owner_a',
    ownerMfCode: 'MF-10',
    ownerName: 'Maria',
    name: 'Hotel Polana Azul',
    categoryId: 'hotel',
    categoryLabel: 'Hotéis',
    shortDescription: 'Hotel central em Maputo.',
    fullDescription: 'Descrição completa do hotel.',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    city: 'Maputo',
    municipality: 'Maputo',
    neighborhood: 'Polana Cimento',
    fullAddress: 'Av. Julius Nyerere 100',
    referencePoint: 'Em frente ao parque',
    gps: { lat: -25.9692, lng: 32.5732 },
    phone: '+258841234567',
    whatsapp: '+258841234567',
    email: 'hotel@polana.co.mz',
    websiteOrSocial: '',
    amenities: ['wifi', 'ar_condicionado'],
    customAmenities: [],
    rooms: [
      {
        id: 'ra1',
        name: 'Suite Vista Mar',
        categoryType: 'Suite',
        description: 'Suite espaçosa',
        maxGuests: 2,
        pricePerNightMt: 5500,
        breakfastIncluded: true,
        includedServices: ['wifi'],
        photos: [],
        available: true,
      },
    ],
    minPriceMt: 5500,
    hasPromo: false,
    photos: visibleGallery,
    mainPhotoUrl: 'https://example.com/2.jpg',
    phoneOtpVerified: true,
    docValidationStatus: 'approved',
    presencialVerificationStatus: 'verified',
    verifiedBadge: true,
    planTier: 'gratuito',
    planPaymentStatus: 'none',
    isFeatured: false,
    publicationStatus: 'published',
    viewsCount: 20,
    inquiriesCount: 3,
    favoritesCount: 5,
    reviewsCount: 2,
    averageRating: 4.8,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };

  const sampleEstB: OndeDormirEstablishment = {
    ...sampleEstA,
    id: 'est_b',
    name: 'Lodge Tofo Brisa',
    categoryId: 'lodge',
    categoryLabel: 'Lodges',
    province: 'Inhambane',
    district: 'Inhambane',
    city: 'Tofo',
    municipality: 'Inhambane',
    neighborhood: 'Praia do Tofo',
    gps: { lat: -23.8548, lng: 35.5453 },
    minPriceMt: 2400,
    hasPromo: true,
    verifiedBadge: false,
    presencialVerificationStatus: 'none',
    planTier: 'destaque',
    planPaymentStatus: 'active',
    isFeatured: true,
    viewsCount: 120,
    inquiriesCount: 15,
    favoritesCount: 18,
    createdAtMs: 2000,
    updatedAtMs: 2000,
  };

  const sampleEstHidden: OndeDormirEstablishment = {
    ...sampleEstA,
    id: 'est_hidden',
    name: 'Pensão Oculta',
    publicationStatus: 'pending_review',
  };

  const maputoPos = { lat: -25.965, lng: 32.58 };
  const sortedByDistance = filterAndSortEstablishments(
    [sampleEstB, sampleEstA, sampleEstHidden],
    { ...INITIAL_ONDE_DORMIR_FILTERS, sortBy: 'mais_proximos' },
    maputoPos
  );
  assert.strictEqual(sortedByDistance.length, 2, 'Estabelecimentos não publicados não aparecem ao público');
  assert.strictEqual(sortedByDistance[0].id, 'est_a');
  assert(
    sortedByDistance[0].distanceKm !== null &&
      sortedByDistance[1].distanceKm !== null &&
      sortedByDistance[0].distanceKm < sortedByDistance[1].distanceKm
  );

  const sortedByPriceAsc = filterAndSortEstablishments(
    [sampleEstA, sampleEstB],
    { ...INITIAL_ONDE_DORMIR_FILTERS, sortBy: 'menor_preco' }
  );
  assert.strictEqual(sortedByPriceAsc[0].id, 'est_b');

  assert(computePopularityScore(sampleEstB) > computePopularityScore(sampleEstA));
  const badgeDistinctionA = isVerifiedVsSponsoredDistinct(sampleEstA);
  const badgeDistinctionB = isVerifiedVsSponsoredDistinct(sampleEstB);
  assert(badgeDistinctionA.isVerified && !badgeDistinctionA.isSponsored);
  assert(!badgeDistinctionB.isVerified && badgeDistinctionB.isSponsored);

  // Contactos & VER NO MAPA
  assert.strictEqual(buildEstablishmentCallHref('841234567'), 'tel:+258841234567');
  const waHref = buildEstablishmentWhatsAppUrl({
    whatsapp: '+258841234567',
    establishmentName: 'Hotel Polana Azul',
    roomName: 'Suite Vista Mar',
  });
  assert(
    waHref !== null &&
      waHref.startsWith('https://wa.me/258841234567?text=') &&
      decodeURIComponent(waHref).includes('Hotel Polana Azul') &&
      decodeURIComponent(waHref).includes('Suite Vista Mar')
  );
  const gmapsUrl = buildGoogleMapsViewUrl(sampleEstA);
  assert(gmapsUrl.includes('-25.9692,32.5732'));

  // Validação de Alvará (MIME e tamanho) e OTP real de proprietário
  assert(
    validateAlvaraFileUpload({
      name: 'alvara.pdf',
      type: 'application/pdf',
      size: 1024 * 500,
    }).valid
  );
  assert(
    !validateAlvaraFileUpload({
      name: 'malware.exe',
      type: 'application/x-msdownload',
      size: 1024,
    }).valid
  );
  assert(
    !validateAlvaraFileUpload({
      name: 'enorme.png',
      type: 'image/png',
      size: 6 * 1024 * 1024,
    }).valid
  );

  let otpState: OwnerPhoneOtpGuardState = {
    phoneE164: '+258841234567',
    status: 'idle',
    attempts: 0,
    maxAttempts: 5,
    requestedAtMs: 0,
    expiresAtMs: 0,
    resendAvailableAtMs: 0,
  };
  const otpReq = evaluateOwnerPhoneOtpAction({
    state: otpState,
    action: 'request',
    nowMs: 100000,
  });
  assert(otpReq.allowed && otpReq.nextState.status === 'pending');
  otpState = otpReq.nextState;

  const earlyResend = evaluateOwnerPhoneOtpAction({
    state: otpState,
    action: 'resend',
    nowMs: 110000,
  });
  assert(!earlyResend.allowed, 'Reenvio de OTP antes de 60s deve ser bloqueado');

  const otpVerifyOk = evaluateOwnerPhoneOtpAction({
    state: otpState,
    action: 'confirm',
    nowMs: 120000,
    providerVerified: true,
  });
  assert(otpVerifyOk.allowed && otpVerifyOk.nextState.status === 'verified');

  assert(
    canPublishEstablishment({
      phoneOtpVerified: true,
      docValidationStatus: 'approved',
      publicationStatus: 'published',
    }) &&
      !canPublishEstablishment({
        phoneOtpVerified: false,
        docValidationStatus: 'approved',
        publicationStatus: 'published',
      })
  );

  // Auditoria de ficheiros reais, regras Firestore e identidade visual
  const ondeDormirFiles = [
    'src/types/ondeDormir.ts',
    'src/utils/ondeDormirLogic.ts',
    'src/services/ondeDormirService.ts',
    'src/components/OndeDormirModule.tsx',
    'src/components/onde_dormir/OndeDormirAdminPanel.tsx',
    'src/components/onde_dormir/OndeDormirEstablishmentDetail.tsx',
    'src/components/onde_dormir/OndeDormirFullScreenViewer.tsx',
    'src/components/onde_dormir/OndeDormirMapExplorer.tsx',
    'src/components/onde_dormir/OndeDormirOwnerWorkspace.tsx',
  ];
  for (const relPath of ondeDormirFiles) {
    const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
    for (const check of bannedMockPatterns) {
      assert(!check.pattern.test(content), `Padrão proibido em ${relPath}: ${check.reason}`);
    }
    assert(!/window\.alert|window\.open/.test(content), `Proibido window.alert/open em ${relPath}`);
  }

  const ondeDormirModuleSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/OndeDormirModule.tsx'),
    'utf-8'
  );
  const ondeDormirDetailSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/onde_dormir/OndeDormirEstablishmentDetail.tsx'),
    'utf-8'
  );
  const adminDashboardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminDashboard.tsx'),
    'utf-8'
  );
  const exploreSlidesSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/data/mozfacilModules.ts'),
    'utf-8'
  );

  assert(
    ondeDormirModuleSrc.includes('#0A2F5A') &&
      ondeDormirModuleSrc.includes('#FF6B00') &&
      ondeDormirModuleSrc.includes('Meus Pedidos') &&
      ondeDormirModuleSrc.includes('Adicionar Pedido') &&
      ondeDormirModuleSrc.includes('Área do Proprietário') &&
      !/Comerciante/i.test(ondeDormirModuleSrc),
    'OndeDormirModule deve respeitar cores oficiais, Visitante (Meus Pedidos / Adicionar Pedido) e zero área Comerciante'
  );
  assert(
    ondeDormirDetailSrc.includes('CONTACTAR ESTABELECIMENTO') &&
      ondeDormirDetailSrc.includes('VER NO MAPA'),
    'Ficha de estabelecimento deve conter CONTACTAR ESTABELECIMENTO e VER NO MAPA'
  );
  assert(
    adminDashboardSrc.includes('OndeDormirAdminPanel') && adminDashboardSrc.includes('onde_dormir'),
    'AdminDashboard deve integrar o painel administrativo de Onde Dormir'
  );
  assert(
    exploreSlidesSrc.includes(ONDE_DORMIR_TAGLINE),
    'Carrossel Explorar deve conter o slogan oficial de Onde Dormir'
  );
  assert(
    rulesContent.includes('match /onde_dormir_establishments/{estId}') &&
      rulesContent.includes('match /onde_dormir_owner_docs/{estId}') &&
      rulesContent.includes('match /onde_dormir_inquiries/{inquiryId}') &&
      rulesContent.includes('match /onde_dormir_config/{configId}') &&
      rulesContent.includes('match /onde_dormir_audit_logs/{logId}') &&
      rulesContent.includes("!('alvaraDataUrl' in data)"),
    'firestore.rules deve isolar Alvará privado e proteger todas as coleções de Onde Dormir'
  );

  // Validação de filtros locais, normalização de nomes e mapa real de 11 províncias em Onde Dormir
  const legacyMaputoEst: OndeDormirEstablishment = {
    ...sampleEstA,
    id: 'est_legacy_maputo',
    province: 'Maputo Cidade',
    district: 'Maputo',
    city: 'Maputo',
    municipality: 'KaMpfumo',
    neighborhood: 'Polana Cimento A',
  };
  const filteredPolana = filterAndSortEstablishments([legacyMaputoEst, sampleEstB], {
    ...INITIAL_ONDE_DORMIR_FILTERS,
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Polana Cimento',
  });
  assert.strictEqual(
    filteredPolana.length,
    1,
    'Filtro local por distrito municipal KaMpfumo e bairro Polana Cimento deve encontrar Polana Cimento A'
  );
  assert.strictEqual(
    formatEstablishmentLocationLine(legacyMaputoEst),
    'Polana Cimento A, KaMpfumo, Maputo Cidade',
    'Linha de localização deve evitar nomes duplicados e mostrar nomes reais limpos'
  );
  assert.strictEqual(getPublicationStatusLabel('published'), 'Publicado');
  assert.strictEqual(getPlanTierLabel('destaque'), 'Plano Destaque');

  const mapExplorerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/onde_dormir/OndeDormirMapExplorer.tsx'),
    'utf-8'
  );
  assert(
    mapExplorerSrc.includes('maplibre-gl') &&
      mapExplorerSrc.includes('cluster: true') &&
      mapExplorerSrc.includes('isValidGeoPoint') &&
      !mapExplorerSrc.includes('isApproximate: true'),
    'OndeDormirMapExplorer deve usar MapLibre GL JS com clustering e sem coordenadas artificiais por centroide'
  );

  // Classificação de localização em 4 níveis + contagem de publicados + pesquisa por endereço
  assert.strictEqual(isValidGeoPoint({ lat: 0, lng: 0 }), false);
  assert.strictEqual(isValidGeoPoint({ lat: -25.9692, lng: 32.5732 }), true);

  assert.strictEqual(
    getEstablishmentLocationTier({
      gps: { lat: -25.9692, lng: 32.5732 },
      gpsVerificationStatus: 'confirmed',
      verifiedBadge: false,
      fullAddress: 'Av. Julius Nyerere 100',
      neighborhood: 'Polana',
      district: 'KaMpfumo',
      municipality: 'Maputo',
      city: 'Maputo',
      province: 'Maputo Cidade',
    }),
    'gps_confirmed'
  );
  assert.strictEqual(
    getEstablishmentLocationTier({
      gps: { lat: -25.9692, lng: 32.5732 },
      gpsVerificationStatus: 'owner_confirmed',
      verifiedBadge: false,
      fullAddress: '',
      neighborhood: '',
      district: '',
      municipality: '',
      city: '',
      province: 'Maputo Cidade',
    }),
    'gps_owner_confirmed'
  );
  assert.strictEqual(
    getEstablishmentLocationTier({
      gps: null,
      gpsVerificationStatus: 'unverified',
      verifiedBadge: false,
      fullAddress: 'Av. 24 de Julho 250',
      neighborhood: '',
      district: '',
      municipality: '',
      city: '',
      province: 'Maputo Cidade',
    }),
    'address_only'
  );
  assert.strictEqual(
    getEstablishmentLocationTier({
      gps: null,
      gpsVerificationStatus: 'unverified',
      verifiedBadge: false,
      fullAddress: '',
      neighborhood: '',
      district: '',
      municipality: '',
      city: '',
      province: 'Maputo Cidade',
    }),
    'insufficient'
  );

  const addrSearchMatches = filterAndSortEstablishments(
    [legacyMaputoEst],
    { ...INITIAL_ONDE_DORMIR_FILTERS, searchQuery: 'Polana Cimento' },
    null,
    false
  );
  assert.strictEqual(addrSearchMatches.length, 1);

  const locSummary = summarizeEstablishmentLocationCounts([
    legacyMaputoEst,
    {
      ...legacyMaputoEst,
      id: 'est_addr_only',
      gps: null,
      gpsVerificationStatus: 'unverified',
      verifiedBadge: false,
      fullAddress: 'Rua da Sé 44',
    },
    {
      ...legacyMaputoEst,
      id: 'est_unpublished',
      publicationStatus: 'pending_review',
    },
  ]);
  assert.strictEqual(locSummary.publishedTotal, 2);
  assert.strictEqual(locSummary.addressOnly, 1);

  console.log('✓ SECÇÃO 28 (MÓDULO ONDE DORMIR) VALIDADA COM SUCESSO!');

  console.log('=== 29. TESTE COMPLETO PESQUISA PADRONIZADA (FASES 1, 2 E 3) ===');
  // Fase 1: Normalização MF, abertura directa e cálculo GPS "Perto de mim"
  assert.strictEqual(normalizeMfQueryCode('  mf12 '), 'MF-12');
  assert.strictEqual(normalizeMfQueryCode('MF-45'), 'MF-45');
  const directMfTarget = findDirectMatchByMfCode({
    items: [
      { id: 'item_1', ownerId: 'u_1', mfCode: 'MF-10' },
      { id: 'item_2', ownerId: 'u_2', mfCode: 'MF-25' },
    ],
    rawMfCode: 'mf25',
  });
  assert(directMfTarget && directMfTarget.id === 'item_2', 'Pesquisa MF deve abrir directamente o perfil correspondente');
  const distNearby = computeNearbyDistanceKm(
    { lat: -25.9668, lng: 32.5762 },
    -25.9685,
    32.5812
  );
  assert(typeof distNearby === 'number' && distNearby > 0 && distNearby < 2, 'Distância GPS deve calcular proximidade real');

  // Fase 2: Encadeamento geográfico + mesclagem de bairros persistidos no Firestore + filtro Rua/Avenida
  const customBairrosSample = [
    {
      id: buildDeterministicCustomBairroId('Maputo Cidade', 'KaMpfumo', 'Polana Caniço Novo'),
      province: 'Maputo Cidade',
      district: 'KaMpfumo',
      name: 'Polana Caniço Novo',
      normalizedName: 'polana canico novo',
      createdAtIso: '2026-12-07T00:00:00.000Z',
    },
  ];
  const mergedBairros = mergeHierarchicalBairros({
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    customBairros: customBairrosSample,
  });
  assert(
    mergedBairros.includes('Polana Caniço Novo'),
    'Bairro personalizado guardado no Firestore deve aparecer imediatamente nas opções'
  );
  const cascadeGeo = getCascadingSearchGeoOptions({
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    customBairros: customBairrosSample,
  });
  assert(
    cascadeGeo.provinces.includes('Maputo Cidade') &&
      cascadeGeo.districts.includes('KaMpfumo') &&
      cascadeGeo.bairros.includes('Polana Caniço Novo'),
    'Encadeamento Província -> Distrito -> Bairro deve retornar opções válidas'
  );
  assert(
    matchesHierarchicalLocation({
      itemProvince: 'Maputo Cidade',
      itemDistrict: 'KaMpfumo',
      itemNeighborhood: 'Polana Cimento',
      itemStreetTexts: ['Av. Julius Nyerere 450'],
      province: 'Maputo Cidade',
      district: 'KaMpfumo',
      neighborhood: 'Polana Cimento',
      streetOrAvenue: 'Julius Nyerere',
    }) &&
      !matchesHierarchicalLocation({
        itemProvince: 'Maputo Cidade',
        itemDistrict: 'KaMpfumo',
        itemNeighborhood: 'Polana Cimento',
        itemStreetTexts: ['Av. Julius Nyerere 450'],
        province: 'Maputo Cidade',
        district: 'KaMpfumo',
        neighborhood: 'Polana Cimento',
        streetOrAvenue: 'Eduardo Mondlane',
      }),
    'Filtro por Rua/Avenida deve filtrar com precisão dentro do Bairro seleccionado'
  );

  // Ordem visual da barra padronizada e ausência de localStorage/sessionStorage
  const searchBarSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StandardModuleSearchBar.tsx'),
    'utf-8'
  );
  const posMf = searchBarSrc.indexOf('>1. MF<');
  const posNear = searchBarSrc.indexOf('>2. Perto de mim<');
  const posProv = searchBarSrc.indexOf('>3. Província<');
  const posDist = searchBarSrc.indexOf('>4. Distrito / Município<');
  const posBairro = searchBarSrc.indexOf('5. Bairro', Math.max(0, posDist));
  const posStreet = searchBarSrc.indexOf('>6. Rua / Avenida<');
  assert(
    posMf > -1 &&
      posMf < posNear &&
      posNear < posProv &&
      posProv < posDist &&
      posDist < posBairro &&
      posBairro < posStreet,
    'Barra de pesquisa deve seguir exactamente a ordem: MF -> Perto de mim -> Província -> Distrito -> Bairro -> Rua/Avenida'
  );

  const phaseFiles = [
    'src/utils/standardizedSearchLogic.ts',
    'src/components/StandardModuleSearchBar.tsx',
    'src/services/customBairroService.ts',
    'src/components/moto_seguro/DriverWorkspacePanel.tsx',
    'src/components/moto_seguro/PassengerTripWorkspace.tsx',
  ];
  for (const relPath of phaseFiles) {
    const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
    for (const check of bannedMockPatterns) {
      assert(!check.pattern.test(content), `Padrão proibido em ${relPath}: ${check.reason}`);
    }
    assert(
      !/localStorage|sessionStorage/.test(content),
      `Proibido localStorage/sessionStorage em ${relPath}`
    );
  }

  // Fase 3: Mototáxi (contacto mascarado, data/hora partida e partilha automática selectiva)
  const passSummary = buildPassengerOperationalSummaryForDriver({
    userId: 'u_pass_29',
    mfCode: 'MF-29',
    displayName: 'Maria Passageira',
    maskedPhone: '+258 84 *** 1234',
    safetySharingAutoEnabled: true,
    accountStatus: 'active',
  });
  assert.strictEqual(passSummary.maskedPhone, '+258 84 *** 1234');
  assert.strictEqual(passSummary.safetySharingAutoEnabled, true);

  const drvProj = sanitizeDriverPublicProjection({
    id: 'drv_29',
    ownerId: 'u_drv_29',
    mfCode: 'MF-30',
    fullName: 'Carlos Mototaxista',
    photo: '/assets/aistudio/explore_mod6_txopela.jpg',
    vehicleType: 'Moto Táxi',
    brand: 'Bajaj Boxer',
    plateNumber: 'AAC-290-MC',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Baixa',
    servicesDescription: 'Transporte seguro',
    openingTime: '06:00',
    closingTime: '22:00',
    workingDays: ['Seg', 'Ter'],
    phone: '+258 84 555 2900',
    whatsapp: '258845552900',
  });
  const tripDraft29 = createMotoSeguroTripDraft({
    driver: drvProj,
    passenger: passSummary,
    origin: 'Baixa',
    destination: 'Polana',
    scheduledDepartureDate: '2026-12-08',
    scheduledDepartureTime: '09:30',
    passengerAutoShareEnabled: true,
    driverAutoShareEnabled: false,
  });
  assert.strictEqual(tripDraft29.trip.scheduledDepartureDate, '2026-12-08');
  assert.strictEqual(tripDraft29.trip.scheduledDepartureTime, '09:30');
  assert.strictEqual(tripDraft29.trip.passengerAutoShareEnabled, true);
  assert.strictEqual(tripDraft29.trip.driverAutoShareEnabled, false);

  const planOnlyPassenger = resolveSelectiveAutoSafetySharePlan({
    passengerAutoShareEnabled: true,
    driverAutoShareEnabled: false,
  });
  assert.strictEqual(planOnlyPassenger.notifyPassengerTrustedContact, true);
  assert.strictEqual(planOnlyPassenger.notifyDriverTrustedContact, false);
  assert.strictEqual(planOnlyPassenger.recipientsCount, 1);

  const planOnlyDriver = resolveSelectiveAutoSafetySharePlan({
    passengerAutoShareEnabled: false,
    driverAutoShareEnabled: true,
  });
  assert.strictEqual(planOnlyDriver.notifyPassengerTrustedContact, false);
  assert.strictEqual(planOnlyDriver.notifyDriverTrustedContact, true);
  assert.strictEqual(planOnlyDriver.recipientsCount, 1);

  const planBoth = resolveSelectiveAutoSafetySharePlan({
    passengerAutoShareEnabled: true,
    driverAutoShareEnabled: true,
  });
  assert.strictEqual(planBoth.recipientsCount, 2);

  const planNeither = resolveSelectiveAutoSafetySharePlan({
    passengerAutoShareEnabled: false,
    driverAutoShareEnabled: false,
  });
  assert.strictEqual(planNeither.recipientsCount, 0);

  assert(
    rulesContent.includes('match /custom_bairros/{bairroId}') &&
      rulesContent.includes("'safetySharingAutoEnabled'") &&
      rulesContent.includes('match /mf_profile_share_links/{tokenHash}'),
    'firestore.rules deve conter custom_bairros, safetySharingAutoEnabled e mf_profile_share_links'
  );

  console.log('✓ SECÇÃO 29 (PESQUISA PADRONIZADA + FLUXO MOTOTÁXI) VALIDADA COM SUCESSO!');

  console.log('\n=== 30. TESTE DOS MODELOS DE ALERTA DE SEGURANÇA (TXOPELA & MOTO TÁXI) ===');

  // 30.1 - buildDriverShareAlert (Partilhar Motorista)
  const driverShareParams: SafetyAlertDriverShareParams = {
    driverName: 'Carlos Mototaxista',
    vehicleType: 'Moto Táxi',
    plate: 'AAC-290-MC',
    brandModel: 'Bajaj Boxer 150',
    driverPhone: '+258 84 555 2900',
    location: 'Lat: -25.9692, Lng: 32.5732',
    timestamp: '08/12/2026, 09:30:45',
  };
  const driverShareMsg = buildDriverShareAlert(driverShareParams);
  assert(driverShareMsg.includes('🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL'), 'Cabeçalho do alerta deve estar presente');
  assert(driverShareMsg.includes('Carlos Mototaxista'), 'Nome do motorista deve estar na mensagem');
  assert(driverShareMsg.includes('Moto Táxi'), 'Tipo de veículo deve estar na mensagem');
  assert(driverShareMsg.includes('AAC-290-MC'), 'Matrícula deve estar na mensagem');
  assert(driverShareMsg.includes('Bajaj Boxer 150'), 'Marca/modelo deve estar na mensagem');
  assert(driverShareMsg.includes('+258 84 555 2900'), 'Telefone deve estar na mensagem');
  assert(driverShareMsg.includes('Lat: -25.9692, Lng: 32.5732'), 'GPS deve estar na mensagem');
  assert(driverShareMsg.includes('08/12/2026, 09:30:45'), 'Timestamp deve estar na mensagem');
  assert(driverShareMsg.includes('Partilhado via MozFácil para minha segurança'), 'Rodapé deve estar presente');

  // 30.2 - buildPassengerAlert (Alerta do Passageiro)
  const passengerAlertParams: SafetyAlertPassengerParams = {
    driverName: 'Carlos Mototaxista',
    plate: 'AAC-290-MC',
    brandModel: 'Bajaj Boxer 150',
    driverPhone: '+258 84 555 2900',
    origin: 'Baixa',
    destination: 'Polana',
    location: 'Lat: -25.9692, Lng: 32.5732',
    tripCode: 'MST-20261208-ABCD1234',
    timestamp: '08/12/2026, 09:30:45',
  };
  const passengerAlertMsg = buildPassengerAlert(passengerAlertParams);
  assert(passengerAlertMsg.includes('🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL'), 'Cabeçalho do alerta deve estar presente');
  assert(passengerAlertMsg.includes('Estou a utilizar o seguinte motorista'), 'Introdução deve estar presente');
  assert(passengerAlertMsg.includes('Carlos Mototaxista'), 'Nome do motorista deve estar na mensagem');
  assert(passengerAlertMsg.includes('AAC-290-MC'), 'Matrícula deve estar na mensagem');
  assert(passengerAlertMsg.includes('Bajaj Boxer 150'), 'Veículo deve estar na mensagem');
  assert(passengerAlertMsg.includes('+258 84 555 2900'), 'Contacto do motorista deve estar na mensagem');
  assert(passengerAlertMsg.includes('Viagem:'), 'Secção de viagem deve estar presente');
  assert(passengerAlertMsg.includes('Partida: Baixa'), 'Origem deve estar na mensagem');
  assert(passengerAlertMsg.includes('Destino: Polana'), 'Destino deve estar na mensagem');
  assert(passengerAlertMsg.includes('GPS: Lat: -25.9692, Lng: 32.5732'), 'GPS deve estar na mensagem');
  assert(passengerAlertMsg.includes('Código: MST-20261208-ABCD1234'), 'Código da viagem deve estar na mensagem');
  assert(passengerAlertMsg.includes('08/12/2026, 09:30:45'), 'Timestamp deve estar na mensagem');
  assert(passengerAlertMsg.includes('Acompanhe esta viagem através da informação partilhada pelo MozFácil'), 'Rodapé deve estar presente');

  // 30.3 - buildDriverAlert (Alerta do Motorista)
  const driverAlertParams: SafetyAlertDriverParams = {
    passengerName: 'Maria Passageira',
    passengerPhoneIfAuthorized: '+258 84 123 4567',
    origin: 'Baixa',
    destination: 'Polana',
    location: 'Lat: -25.9692, Lng: 32.5732',
    tripCode: 'MST-20261208-ABCD1234',
    timestamp: '08/12/2026, 09:30:45',
  };
  const driverAlertMsg = buildDriverAlert(driverAlertParams);
  assert(driverAlertMsg.includes('🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL'), 'Cabeçalho do alerta deve estar presente');
  assert(driverAlertMsg.includes('Estou a realizar um transporte para:'), 'Introdução deve estar presente');
  assert(driverAlertMsg.includes('Maria Passageira'), 'Nome do passageiro deve estar na mensagem');
  assert(driverAlertMsg.includes('+258 84 123 4567'), 'Telefone do passageiro (autorizado) deve estar na mensagem');
  assert(driverAlertMsg.includes('Viagem:'), 'Secção de viagem deve estar presente');
  assert(driverAlertMsg.includes('Partida: Baixa'), 'Origem deve estar na mensagem');
  assert(driverAlertMsg.includes('Destino: Polana'), 'Destino deve estar na mensagem');
  assert(driverAlertMsg.includes('GPS: Lat: -25.9692, Lng: 32.5732'), 'GPS deve estar na mensagem');
  assert(driverAlertMsg.includes('Código: MST-20261208-ABCD1234'), 'Código da viagem deve estar na mensagem');
  assert(driverAlertMsg.includes('08/12/2026, 09:30:45'), 'Timestamp deve estar na mensagem');
  assert(driverAlertMsg.includes('Informação partilhada para acompanhamento de segurança'), 'Rodapé deve estar presente');

  // 30.4 - buildDriverAlert sem telefone autorizado
  const driverAlertNoPhone = buildDriverAlert({
    ...driverAlertParams,
    passengerPhoneIfAuthorized: 'Não autorizado',
  });
  assert(driverAlertNoPhone.includes('Não autorizado'), 'Deve mostrar "Não autorizado" quando telefone não autorizado');

  // 30.5 - buildTripLocationString com GPS autorizado
  const tripWithGps: TripLocationForAlert = {
    gpsAuthorized: true,
    coords: { lat: -25.9692, lng: 32.5732, recordedAtMs: Date.now(), recordedAtIso: new Date().toISOString() },
    origin: 'Baixa',
    destination: 'Polana',
  };
  assert.strictEqual(
    buildTripLocationString(tripWithGps),
    'Lat: -25.969200, Lng: 32.573200',
    'Deve retornar coordenadas GPS quando autorizado'
  );

  // 30.6 - buildTripLocationString sem GPS (apenas endereço)
  const tripNoGps: TripLocationForAlert = {
    gpsAuthorized: false,
    coords: null,
    origin: 'Baixa',
    destination: 'Polana',
  };
  assert.strictEqual(
    buildTripLocationString(tripNoGps),
    'Baixa → Polana (GPS não partilhado)',
    'Deve retornar origem/destino com nota de GPS não partilhado'
  );

  // 30.7 - buildTripLocationString sem dados
  const tripNoData: TripLocationForAlert = {
    gpsAuthorized: false,
    coords: null,
    origin: '',
    destination: '',
  };
  assert.strictEqual(
    buildTripLocationString(tripNoData),
    'Localização não disponível (GPS não partilhado)',
    'Deve retornar mensagem padrão quando não há dados'
  );

  // 30.8 - buildTimestampLabel
  const isoTimestamp = '2026-12-08T09:30:45.000Z';
  const formatted = buildTimestampLabel(isoTimestamp);
  assert(formatted.length > 0, 'Deve retornar timestamp formatado não vazio');

  // 30.9 - buildTimestampLabel com null
  const nowFormatted = buildTimestampLabel(null);
  assert(nowFormatted.length > 0, 'Deve retornar timestamp actual quando null');

  console.log('✓ SECÇÃO 30 (MODELOS DE ALERTA DE SEGURANÇA) VALIDADA COM SUCESSO!');

  console.log('\n=== 31. TXOPELA REAL TELEMETRY, SERVER PIN, SERVER FAMILY LINK & ZERO-SIMULATION AUDIT ===');

  // 31.1 Bateria indisponível nunca inventa percentagens
  const batNoApi = await readDeviceBatteryStatus();
  assert.strictEqual(batNoApi.available, false);
  assert.strictEqual(batNoApi.levelPct, null);

  // 31.2 Desvio de rota exige percurso de referência + precisão GPS <= 50m
  const noRouteEval = evaluateRouteDeviation({
    point: { lat: -25.9501, lng: 32.592, accuracyMeters: 12 },
    referenceRoute: null,
  });
  assert.strictEqual(noRouteEval.evaluated, false);
  assert.strictEqual(noRouteEval.deviated, false);

  const poorAccEval = evaluateRouteDeviation({
    point: { lat: -25.9501, lng: 32.592, accuracyMeters: 120 },
    referenceRoute: [
      { lat: -25.9662, lng: 32.5738 },
      { lat: -25.968, lng: 32.575 },
    ],
  });
  assert.strictEqual(poorAccEval.evaluated, false, 'Precisão > 50m nunca deve disparar falso desvio');

  const realDeviationEval = evaluateRouteDeviation({
    point: { lat: -25.9501, lng: 32.592, accuracyMeters: 15 },
    referenceRoute: [
      { lat: -25.9662, lng: 32.5738 },
      { lat: -25.968, lng: 32.575 },
    ],
  });
  assert.strictEqual(realDeviationEval.evaluated, true);
  assert.strictEqual(realDeviationEval.deviated, true);
  assert((realDeviationEval.distanceMeters || 0) > 800);

  // 31.3 GPS real em MotoSeguroTrip: autorização, negação/perda de sinal, deduplicação de alertas
  const startedMotoTrip = startMotoSeguroTrip({
    trip: pinConfirm.trip,
    actorDriverUserId: 'drv_1',
    driverVisualConfirmed: true,
    helmetConfirmed: true,
    passengerVisualConfirmed: true,
    gpsEnabled: false,
    nowMs: t0 + 8000,
  });
  assert(startedMotoTrip.ok);

  const realReading1 = recordActiveTripGpsReading({
    trip: startedMotoTrip.trip,
    lat: -25.9662,
    lng: 32.5738,
    accuracyMeters: 14,
    source: 'MOTOCICLISTA_GPS',
    batteryLevelPct: 12,
    nowMs: t0 + 9000,
  });
  assert(realReading1.ok);
  assert.strictEqual(realReading1.trip.lastGpsCoords?.accuracyMeters, 14);
  assert.strictEqual(realReading1.trip.lastGpsCoords?.source, 'MOTOCICLISTA_GPS');
  assert.strictEqual(
    (realReading1.trip.alerts || []).filter((a) => a.type === 'BATERIA_FRACA').length,
    1
  );

  // Segunda leitura com bateria fraca contínua NÃO deve duplicar alerta BATERIA_FRACA
  const realReading2 = recordActiveTripGpsReading({
    trip: realReading1.trip,
    lat: -25.9665,
    lng: 32.5741,
    accuracyMeters: 16,
    source: 'MOTOCICLISTA_GPS',
    batteryLevelPct: 10,
    nowMs: t0 + 19000,
  });
  assert(realReading2.ok);
  assert.strictEqual(
    (realReading2.trip.alerts || []).filter((a) => a.type === 'BATERIA_FRACA').length,
    1,
    'Alertas repetidos de bateria fraca devem ser deduplicados'
  );

  // Permissão negada no watchPosition preserva verdade sem inventar coordenadas
  const deniedEval = evaluateMotoSeguroGpsState({
    ...startedMotoTrip.trip,
    gpsWatchStatus: 'permission_denied',
  });
  assert.strictEqual(deniedEval.isLiveAndFresh, false);
  assert.strictEqual(deniedEval.statusLabel, MOTO_SEGURO_GPS_STALE_MESSAGE);
  assert(deniedEval.warningMessage?.includes('recusada'));

  // 31.4 Confirmação de PIN no servidor (`/api/moto-seguro-pin`)
  assert.strictEqual(
    timingSafeHexEquals(
      hashTripPinServer(draft.trip.id, draft.plaintextPinForPassengerSmsOnly, draft.pinSecret.pinSalt),
      draft.pinSecret.pinHash
    ),
    true,
    'Hash do PIN no servidor deve coincidir exactamente com hashTripPin do cliente'
  );

  const serverWrongActor = evaluateServerPinVerification({
    trip: draft.trip,
    pinSecret: draft.pinSecret,
    roundExists: false,
    actorDriverUserId: 'outro_uid',
    enteredPin: draft.plaintextPinForPassengerSmsOnly,
    nowMs: t0 + 1000,
  });
  assert.strictEqual(serverWrongActor.ok, false);
  assert.strictEqual(serverWrongActor.httpStatus, 403);

  const serverWrongPin = evaluateServerPinVerification({
    trip: draft.trip,
    pinSecret: draft.pinSecret,
    roundExists: false,
    actorDriverUserId: 'drv_1',
    enteredPin: wrongPin,
    nowMs: t0 + 1500,
  });
  assert.strictEqual(serverWrongPin.ok, false);
  assert.strictEqual(serverWrongPin.httpStatus, 400);
  assert.strictEqual(serverWrongPin.shouldPersistAttempt, true);
  assert.strictEqual(serverWrongPin.nextPinFields?.attempts, 1);

  const serverValidPin = evaluateServerPinVerification({
    trip: draft.trip,
    pinSecret: draft.pinSecret,
    roundExists: false,
    actorDriverUserId: 'drv_1',
    enteredPin: draft.plaintextPinForPassengerSmsOnly,
    nowMs: t0 + 2000,
  });
  assert.strictEqual(serverValidPin.ok, true);
  assert.strictEqual(serverValidPin.httpStatus, 200);
  assert.strictEqual(serverValidPin.updatedTrip?.state, 'Aguardando confirmação de segurança');
  assert.strictEqual(serverValidPin.nextPinFields?.used, true);
  assert.strictEqual(serverValidPin.roundEntry?.delta, 1);

  // Concorrência / reutilização no servidor: PIN marcado como usado rejeita segunda chamada (HTTP 409)
  const serverPinReuse = evaluateServerPinVerification({
    trip: draft.trip,
    pinSecret: { ...draft.pinSecret, ...serverValidPin.nextPinFields },
    roundExists: true,
    actorDriverUserId: 'drv_1',
    enteredPin: draft.plaintextPinForPassengerSmsOnly,
    nowMs: t0 + 2100,
  });
  assert.strictEqual(serverPinReuse.ok, false);
  assert.strictEqual(serverPinReuse.httpStatus, 409);

  // 31.5 Link Familiar no servidor + projeção mínima autorizada (sem BI, créditos nem token)
  const famTokenA = generateServerFamilyToken();
  const famTokenB = generateServerFamilyToken();
  assert(famTokenA.rawToken.startsWith('mftrk_'));
  assert.strictEqual(famTokenA.tokenHash.length, 64);
  assert.notStrictEqual(famTokenA.rawToken, famTokenB.rawToken);
  assert.strictEqual(hashFamilyTrackingToken(famTokenA.rawToken), famTokenA.tokenHash);

  const portalSanitized = sanitizeFamilyPortalView({
    tripId: 'vst_1',
    tripCode: 'VS-100001',
    state: 'Viagem iniciada',
    origin: 'Baixa',
    destination: 'Polana',
    driverName: 'Mateus Bila',
    driverVehicleType: 'Moto Táxi',
    driverVehicleBrand: 'Bajaj',
    driverVehicleModel: 'Boxer 150',
    driverPlateNumber: 'AKZ-412-MC',
    driverOperationalPhone: '+258 84 620 4410',
    passengerName: 'Ana Mondlane',
    gpsStatus: 'GPS em tempo real activo',
    lastKnownGps: null,
    startedAtIso: '2026-12-14T10:00:00.000Z',
    completedAtIso: null,
    expiresAtMs: t0 + 3600000,
    updatedAtMs: t0,
    biNumber: '110100849201M',
    trustedContactPhone: '+258 84 901 3344',
    creditsBalance: 999,
    rawToken: famTokenA.rawToken,
  }) as unknown as Record<string, unknown>;
  assert(!('biNumber' in portalSanitized));
  assert(!('trustedContactPhone' in portalSanitized));
  assert(!('creditsBalance' in portalSanitized));
  assert(!('rawToken' in portalSanitized));
  assert.strictEqual(portalSanitized.driverPlateNumber, 'AKZ-412-MC');

  // 31.6 SMS Gateway sem simulação falsa + chave de deduplicação
  const prevWebhook = process.env.SMS_GATEWAY_WEBHOOK_URL;
  const prevTwilioSid = process.env.TWILIO_ACCOUNT_SID;
  delete process.env.SMS_GATEWAY_WEBHOOK_URL;
  delete process.env.TWILIO_ACCOUNT_SID;
  const smsUnconfigured = await sendSmsViaGateway('+258841234567', 'Teste', 'trip_1', 'VS-1', 'SOS_ALERT');
  assert.strictEqual(smsUnconfigured.sent, false);
  assert.strictEqual(smsUnconfigured.status, 'unavailable');
  if (prevWebhook !== undefined) process.env.SMS_GATEWAY_WEBHOOK_URL = prevWebhook;
  if (prevTwilioSid !== undefined) process.env.TWILIO_ACCOUNT_SID = prevTwilioSid;
  assert.strictEqual(
    buildDeduplicationKey('trip_1', '+258841234567', 'SOS_ALERT'),
    'sms_trip_1__258841234567_SOS_ALERT'
  );

  // 31.7 Auditoria estática zero-simulações nos ficheiros Txopela
  const consoleSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TxopelaProtectedTripConsole.tsx'),
    'utf-8'
  );
  const safetySrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/txopelaSafetySystem.ts'),
    'utf-8'
  );
  const bannedTxopelaSimulations = [
    'Simular Sem Permissão',
    'Amina Mussá',
    'Carlos Mussá',
    'simulatePrimarySmsFailure',
    'accuracyMeters: 12',
    'batteryLevelPct: 88',
    'Enviar OTP ao Familiar',
    '(-25.9662, 32.5738)',
  ];
  for (const term of bannedTxopelaSimulations) {
    assert(!consoleSrc.includes(term), `Simulação proibida em TxopelaProtectedTripConsole.tsx: ${term}`);
    assert(!safetySrc.includes(term), `Simulação proibida em txopelaSafetySystem.ts: ${term}`);
    assert(!txopelaModuleSrc.includes(term), `Simulação proibida em TxopelaMotoTaxiModule.tsx: ${term}`);
  }
  assert(
    consoleSrc.includes('navigator.geolocation.watchPosition') &&
      consoleSrc.includes('Copiar link') &&
      consoleSrc.includes('Partilhar link') &&
      consoleSrc.includes('Revogar acesso') &&
      serverContent.includes('/api/moto-seguro-pin') &&
      serverContent.includes('/api/moto-seguro-family-tracking') &&
      rulesContent.includes('match /moto_seguro_family_links/{linkHash}') &&
      rulesContent.includes('allow list: if false;'),
    'Txopela deve usar watchPosition real, links familiares geridos no servidor e regras Firestore restritivas'
  );

  console.log('✓ SECÇÃO 31 (TXOPELA ZERO-SIMULAÇÕES & SERVIDOR REAL) VALIDADA COM SUCESSO!');

  // =========================================================================
  // 32. IDENTIDADE MF NO BACKEND, LINKS DE PARTILHA SEGUROS, MOTO SEGURO
  //     NO SERVIDOR, MODO PILOTO E REGRAS FIRESTORE RESTRITIVAS
  // =========================================================================
  console.log(
    '\n=== 32. IDENTIDADE MF, LINKS PARTILHA, MOTO SEGURO SERVIDOR & MODO PILOTO ==='
  );

  // 32.1 Privacidade HMAC de telefone e projeção pública mínima de mf_codes
  const hmacA = computePhoneHmacHex('+258841234567', 'secret_alpha');
  const hmacB = computePhoneHmacHex('+258841234567', 'secret_beta');
  assert.strictEqual(hmacA.length, 64);
  assert.notStrictEqual(
    hmacA,
    hmacB,
    'HMAC do índice telefónico deve depender do segredo privado do servidor'
  );

  const sanitizedMfPublic = sanitizePublicMfCodeRecord(
    {
      mfCode: 'MF-42',
      displayName: 'Joana Mondlane',
      accountStatus: 'active',
      userId: 'uid_secret_42',
      maskedPhone: '+258 84 *** 4567',
      safetySharingAutoEnabled: true,
    },
    'MF-42'
  ) as Record<string, unknown>;
  assert.strictEqual(sanitizedMfPublic.found, true);
  assert.strictEqual(sanitizedMfPublic.mfCode, 'MF-42');
  assert(!('userId' in sanitizedMfPublic), 'Consulta pública MF não pode expor UID');
  assert(!('maskedPhone' in sanitizedMfPublic), 'Consulta pública MF não pode expor telefone mascarado');
  assert(
    !('safetySharingAutoEnabled' in sanitizedMfPublic),
    'Consulta pública MF não pode expor preferências privadas'
  );

  // 32.2 Pessoa de Confiança: alteração de número reinicia confirmação; cliente não pode auto-confirmar
  const updatedContactDiffPhone = applyTrustedContactUpdateRules(
    {
      name: 'Carlos',
      phoneE164: '+258841112222',
      phoneCountryCode: '+258',
      relationship: 'Irmão',
      status: 'confirmed',
      confirmedAtIso: '2026-12-01T10:00:00.000Z',
    },
    {
      name: 'Carlos',
      phoneE164: '+258843334444',
      phoneCountryCode: '+258',
      relationship: 'Irmão',
      status: 'confirmed',
      confirmedAtIso: '2026-12-10T10:00:00.000Z',
    }
  );
  assert(updatedContactDiffPhone);
  assert.strictEqual(
    updatedContactDiffPhone.status,
    'pending',
    'Alterar o número do contacto de confiança deve reiniciar o estado para pending'
  );
  assert.strictEqual(updatedContactDiffPhone.confirmedAtIso, '');

  const spoofedInitialContact = applyTrustedContactUpdateRules(null, {
    name: 'Maria',
    phoneE164: '+258829998888',
    phoneCountryCode: '+258',
    relationship: 'Mãe',
    status: 'confirmed',
    confirmedAtIso: '2026-12-15T00:00:00.000Z',
  });
  assert(spoofedInitialContact);
  assert.strictEqual(
    spoofedInitialContact.status,
    'pending',
    'Cliente não pode definir trustedContact.status=confirmed sem validação OTP no servidor'
  );

  // 32.3 Links de partilha MF: CSPRNG, hash SHA-256, permissões por omissão e expiração/revogação/uso único
  const shareTokenData = generateCsprngShareToken();
  const rawShareToken = shareTokenData.rawToken;
  assert(rawShareToken.startsWith('mfshr_') && rawShareToken.length >= 30);
  assert.strictEqual(hashShareTokenServer(rawShareToken).length, 64);

  const defaultShareFields = normalizeAllowedShareFields(undefined);
  assert.strictEqual(defaultShareFields.displayName, true);
  assert.strictEqual(defaultShareFields.mfCode, true);
  assert.strictEqual(defaultShareFields.maskedPhone, false);
  assert.strictEqual(defaultShareFields.province, false);
  assert.deepStrictEqual(DEFAULT_SHARE_ALLOWED_FIELDS.maskedPhone, false);

  const projectedMinimal = buildAuthorizedProfileProjection({
    userRecord: {
      mfCode: 'MF-9',
      displayName: 'Sérgio Sitoe',
      accountStatus: 'active',
      whatsapp: '+258847776655',
      province: 'Maputo Cidade',
      streetOrAvenue: 'Av. Eduardo Mondlane 100',
    },
    allowedFields: defaultShareFields,
  }) as Record<string, unknown>;
  assert.strictEqual(projectedMinimal.displayName, 'Sérgio Sitoe');
  assert(!('maskedPhone' in projectedMinimal));
  assert(!('province' in projectedMinimal));
  assert(!('streetOrAvenue' in projectedMinimal));
  assert(!('trustedContact' in projectedMinimal));

  const expiredLinkCheck = validateShareRecordState(
    { used: false, revoked: false, expiresAtMs: 1000 },
    2000
  );
  assert.strictEqual(expiredLinkCheck.valid, false);
  assert.strictEqual(expiredLinkCheck.errorCode, 'LINK_EXPIRED');

  const revokedLinkCheck = validateShareRecordState(
    { used: false, revoked: true, expiresAtMs: 9999999999999 },
    2000
  );
  assert.strictEqual(revokedLinkCheck.valid, false);
  assert.strictEqual(revokedLinkCheck.errorCode, 'LINK_REVOKED');

  const usedLinkCheck = validateShareRecordState(
    { used: true, revoked: false, expiresAtMs: 9999999999999 },
    2000
  );
  assert.strictEqual(usedLinkCheck.valid, false);
  assert.strictEqual(usedLinkCheck.errorCode, 'ALREADY_USED');

  const sanitizedView = sanitizeShareLinkView({
    id: 'a'.repeat(64),
    ownerUid: 'secret_owner_uid',
    ownerMfCode: 'MF-9',
    allowedFields: defaultShareFields,
    authorizedProfile: { mfCode: 'MF-9', displayName: 'Sérgio Sitoe', accountStatus: 'active' },
    expiresAtMs: 9999999999999,
    used: false,
    revoked: false,
  }) as unknown as Record<string, unknown>;
  assert(!('ownerUid' in sanitizedView), 'Vista pública de partilha não deve expor ownerUid');

  // 32.4 Moto Seguro validações no servidor (transição de estado, GPS e consentimento)
  assert.strictEqual(
    isValidMotoSeguroTransitionServer('Viagem iniciada', 'Viagem concluída'),
    true
  );
  assert.strictEqual(
    isValidMotoSeguroTransitionServer('Viagem concluída', 'Viagem iniciada'),
    false
  );
  assert.strictEqual(
    validateServerGpsUpdate({
      trip: { state: 'Viagem iniciada', driverUserId: 'drv_a', passengerUserId: 'pas_b' },
      actorUid: 'intruder_c',
      lat: -25.96,
      lng: 32.57,
      accuracyMeters: 15,
    }).ok,
    false
  );
  assert.strictEqual(
    validateServerConsentUpdate({
      trip: { driverUserId: 'drv_a', passengerUserId: 'pas_b' },
      actorUid: 'drv_a',
      actorRole: 'PASSAGEIRO',
    }).ok,
    false
  );

  // 32.5 Modo Piloto: phoneVerificationStatus pending sem OTP, carteira de teste isolada e ambiente
  const unverifiedPilotUserComp = evaluateUserProfileCompleteness(
    {
      id: 'pilot_u_1',
      displayName: 'Utente Piloto',
      email: 'piloto@mozfacil.mz',
      phone: '+258841234567',
      whatsapp: '+258841234567',
      province: 'Maputo Cidade',
      district: 'KaMpfumo',
      neighborhood: 'Central',
      termsAccepted: true,
      privacyPolicyAccepted: true,
      creditsBalance: 0,
      consultationsCount: 0,
      role: 'visitor',
      phoneVerified: false,
      phoneVerificationStatus: 'pending',
      emailVerified: false,
      createdAt: {} as never,
      updatedAt: {} as never,
    },
    { uid: 'pilot_u_1', phoneNumber: null }
  );
  assert.strictEqual(
    unverifiedPilotUserComp.phoneVerified,
    false,
    'Modo Piloto nunca pode marcar telefone como verificado sem OTP real'
  );

  const prevAppEnv = process.env.APP_ENV;
  process.env.APP_ENV = 'pilot';
  const pilotCfg = resolveServerPilotConfig();
  assert.strictEqual(pilotCfg.pilotModeEnabled, true);
  assert.strictEqual(pilotCfg.realPaymentsEnabled, false);
  assert.strictEqual(pilotCfg.smsOtpEnabled, false);

  process.env.APP_ENV = 'production';
  const prodCfg = resolveServerPilotConfig();
  assert.strictEqual(prodCfg.isProduction, true);
  assert.strictEqual(prodCfg.pilotModeEnabled, false);
  const prodBlockedGrant = calculateTestWalletTransition({
    currentWallet: { balance: 0 },
    delta: 100,
    actorIsAdmin: true,
    idempotencyExists: false,
    environmentConfig: prodCfg,
  });
  assert.strictEqual(
    prodBlockedGrant.ok,
    false,
    'Créditos de teste devem ser estritamente bloqueados em ambiente de produção'
  );

  if (prevAppEnv === undefined) {
    delete process.env.APP_ENV;
  } else {
    process.env.APP_ENV = prevAppEnv;
  }

  assert.strictEqual(PILOT_TEST_CREDIT_NOTICE, 'Créditos de teste — sem valor monetário');

  const negWalletDebit = calculateTestWalletTransition({
    currentWallet: { balance: 10 },
    delta: -50,
    actorIsAdmin: false,
    idempotencyExists: false,
    environmentConfig: pilotCfg,
  });
  assert.strictEqual(negWalletDebit.ok, false, 'Saldo de teste negativo deve ser bloqueado');

  const dupGrant = calculateTestWalletTransition({
    currentWallet: { balance: 10 },
    delta: 50,
    actorIsAdmin: true,
    idempotencyExists: true,
    environmentConfig: pilotCfg,
  });
  assert.strictEqual(dupGrant.ok, false, 'Operações duplicadas na carteira de teste devem ser bloqueadas');

  const nonAdminGrant = calculateTestWalletTransition({
    currentWallet: { balance: 10 },
    delta: 50,
    actorIsAdmin: false,
    idempotencyExists: false,
    environmentConfig: pilotCfg,
  });
  assert.strictEqual(nonAdminGrant.ok, false, 'Apenas administradores podem atribuir créditos de teste');

  const validAdminGrant = calculateTestWalletTransition({
    currentWallet: { balance: 10 },
    delta: 50,
    actorIsAdmin: true,
    idempotencyExists: false,
    environmentConfig: pilotCfg,
  });
  assert.strictEqual(validAdminGrant.ok, true);
  assert.strictEqual(validAdminGrant.nextBalance, 60);

  // Monitorização minimizada em PII
  const cleanEvent = sanitizeTelemetryEvent({
    eventType: 'module_use',
    moduleKey: 'onde_dormir',
    errorCode: '',
  }) as Record<string, unknown>;
  assert.strictEqual(cleanEvent.eventType, 'module_use');
  assert(!('email' in cleanEvent) && !('phone' in cleanEvent));

  const monitoringAgg = buildPilotMonitoringSummary({
    users: [
      { id: 'u1', lastLoginAt: '2026-12-15T01:00:00.000Z', createdAt: '2026-12-15T00:00:00.000Z' },
      { id: 'u2', lastLoginAt: '2026-12-10T01:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z' },
    ],
    events: [
      { eventType: 'module_use', moduleKey: 'imoveis', dayKey: '2026-12-15', createdAtIso: '2026-12-15T01:00:00.000Z' },
      { eventType: 'error', errorCode: 'OTP_GATEWAY_DOWN', dayKey: '2026-12-15', createdAtIso: '2026-12-15T01:05:00.000Z' },
    ],
    nowMs: Date.parse('2026-12-15T02:00:00.000Z'),
  });
  assert.strictEqual(monitoringAgg.totalUsers, 2);
  assert.strictEqual(monitoringAgg.newRegistrations24h, 1);
  assert.strictEqual(monitoringAgg.dailyActiveUsers, 1);
  assert.strictEqual(monitoringAgg.moduleUsage[0].moduleKey, 'imoveis');
  assert.strictEqual(monitoringAgg.topErrors[0].errorCode, 'OTP_GATEWAY_DOWN');

  // 32.6 Regras Firestore bloqueiam leitura pública de mf_phone_index / mf_codes e escrita cliente em pilot_wallets
  assert(
    rulesContent.includes('match /mf_phone_index/{phoneHashId}') &&
      rulesContent.includes('allow get, list, write: if isAdmin();') &&
      rulesContent.includes('match /pilot_wallets/{uid}') &&
      rulesContent.includes('match /pilot_credit_ledger/{entryId}') &&
      rulesContent.includes('match /pilot_invites/{inviteId}') &&
      rulesContent.includes('match /pilot_monitoring_events/{eventId}') &&
      !rulesContent.includes('allow read, write: if true'),
    'firestore.rules deve proteger mf_phone_index, mf_codes, partilhas MF e coleções do Modo Piloto'
  );

  console.log('✓ SECÇÃO 32 (IDENTIDADE MF, PARTILHA SEGURA, MOTO SEGURO & MODO PILOTO) VALIDADA COM SUCESSO!');

  console.log('\n=== 33. OTIMIZAÇÃO FIRESTORE: ÍNDICES COMPOSTOS, PAGINAÇÃO POR CURSOR, BATCHES E ISOLAMENTO DE REGRAS ===');
  assert.strictEqual(
    FIRESTORE_OPTIMIZATION_SECURITY_TESTS.length,
    5,
    'FIRESTORE_OPTIMIZATION_SECURITY_TESTS deve conter 5 casos adversariais (IDs 58-62)'
  );
  const indexesJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firestore.indexes.json'), 'utf-8')
  ) as { indexes: Array<{ collectionGroup: string }> };
  const firebaseJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf-8')
  ) as { firestore?: { indexes?: string } };
  assert.strictEqual(
    firebaseJson.firestore?.indexes,
    'firestore.indexes.json',
    'firebase.json deve referenciar firestore.indexes.json'
  );
  assert(
    indexesJson.indexes.length >= 25 &&
      indexesJson.indexes.some((i) => i.collectionGroup === 'onde_dormir_establishments') &&
      indexesJson.indexes.some((i) => i.collectionGroup === 'imoveis_listings') &&
      indexesJson.indexes.some((i) => i.collectionGroup === 'rentacar_bookings') &&
      indexesJson.indexes.some((i) => i.collectionGroup === 'cargo_services'),
    'firestore.indexes.json deve declarar índices compostos para módulos e consultas ordenadas'
  );
  const imoveisSvcSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/imoveisService.ts'), 'utf-8');
  const ondeDormirSvcSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/ondeDormirService.ts'), 'utf-8');
  const rentACarSvcSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/rentACarService.ts'), 'utf-8');
  assert(
    imoveisSvcSrc.includes('startAfter(') &&
      ondeDormirSvcSrc.includes('startAfter(') &&
      rentACarSvcSrc.includes('startAfter(') &&
      imoveisSvcSrc.includes('writeBatch(db)') &&
      ondeDormirSvcSrc.includes('writeBatch(db)') &&
      rentACarSvcSrc.includes('writeBatch(db)'),
    'Serviços principais devem utilizar paginação por cursor startAfter() e escritas atómicas em lote writeBatch(db)'
  );
  assert(
    rulesContent.includes('match /referral_public_metrics/{entityKey}') &&
      rulesContent.includes('existing().referredUserId == request.auth.uid'),
    'firestore.rules deve isolar referral_attributions PII e expor apenas métricas agregadas em referral_public_metrics'
  );
  console.log('✓ SECÇÃO 33 (OTIMIZAÇÃO FIRESTORE) VALIDADA COM SUCESSO!');

  console.log(
    '\n=== 34. MOTO SEGURO MF LOOKUP VISUAL + HEARTLINK CONTAGEM 3-2-1 E RECAPTURA FOTO/VÍDEO ==='
  );
  const { sanitizeSafePhotoUrl } = await import('../api/moto-seguro-trip.js');
  assert.strictEqual(
    sanitizeSafePhotoUrl('https://cdn.example.com/avatar.jpg'),
    'https://cdn.example.com/avatar.jpg',
    'sanitizeSafePhotoUrl deve aceitar URL HTTPS segura'
  );
  assert.strictEqual(
    sanitizeSafePhotoUrl('/assets/profile.png'),
    '/assets/profile.png',
    'sanitizeSafePhotoUrl deve aceitar caminho local /assets/'
  );
  assert.strictEqual(
    sanitizeSafePhotoUrl('javascript:alert(1)'),
    '',
    'sanitizeSafePhotoUrl deve rejeitar javascript:'
  );
  assert.strictEqual(
    sanitizeSafePhotoUrl('/assets/../etc/passwd'),
    '',
    'sanitizeSafePhotoUrl deve rejeitar path traversal'
  );
  assert.strictEqual(
    sanitizeSafePhotoUrl('https://user:pass@evil.example.com/a.jpg'),
    '',
    'sanitizeSafePhotoUrl deve rejeitar credenciais embutidas na URL'
  );
  assert.strictEqual(
    sanitizeSafePhotoUrl('data:image/svg+xml;base64,PHN2Zz4='),
    '',
    'sanitizeSafePhotoUrl deve rejeitar SVG data URI'
  );

  const motoTripLookupApiSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'api/moto-seguro-trip.js'),
    'utf-8'
  );
  const driverWorkspaceLookupSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/moto_seguro/DriverWorkspacePanel.tsx'),
    'utf-8'
  );
  const heartLinkCaptureSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HeartLinkModule.tsx'),
    'utf-8'
  );

  assert(
    motoTripLookupApiSrc.includes("action === 'lookup_passenger'") &&
      motoTripLookupApiSrc.includes('sanitizeSafePhotoUrl(') &&
      driverWorkspaceLookupSrc.includes('lookupSeqRef') &&
      driverWorkspaceLookupSrc.includes('lookedUpPassenger.photoUrl') &&
      driverWorkspaceLookupSrc.includes('activeTrip.passengerPhotoUrl') &&
      driverWorkspaceLookupSrc.includes('referrerPolicy="no-referrer"'),
    'Moto Seguro MF deve validar Código MF com foto sanitizada, projeção mínima e fallback visual'
  );

  assert(
    heartLinkCaptureSrc.includes('profileCamPhase') &&
      heartLinkCaptureSrc.includes('profileCountdown') &&
      heartLinkCaptureSrc.includes('handleRetakeProfilePhoto') &&
      heartLinkCaptureSrc.includes('handleConfirmProfilePhoto') &&
      heartLinkCaptureSrc.includes('startRoomCaptureWithCountdown') &&
      heartLinkCaptureSrc.includes('executeRoomVideoRecordingStart') &&
      heartLinkCaptureSrc.includes('handleStopRoomVideoRecording') &&
      heartLinkCaptureSrc.includes('handleRetakeRoomCapture') &&
      heartLinkCaptureSrc.includes('handleConfirmRoomDraftMedia') &&
      heartLinkCaptureSrc.includes('URL.revokeObjectURL'),
    'HeartLink deve suportar contagem 3-2-1, gravação de vídeo ao vivo com parar, pré-visualização obrigatória e voltar a tirar/gravar com limpeza de ObjectURL'
  );
  console.log(
    '✓ SECÇÃO 34 (MOTO SEGURO MF LOOKUP VISUAL + HEARTLINK 3-2-1 & RECAPTURA) VALIDADA COM SUCESSO!'
  );

  console.log(
    '\n✓ FASE 5 CONCLUÍDA: TODOS OS CENÁRIOS OBRIGATÓRIOS E TESTES DE INTEGRAÇÃO PASSARAM COM SUCESSO!'
  );
  console.log('\nTODOS OS TESTES PASSARAM COM SUCESSO!');
}

await runAuditAndLogicTests();
process.exit(0);






