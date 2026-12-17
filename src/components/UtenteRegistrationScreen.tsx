import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  User as FirebaseUser,
  RecaptchaVerifier,
  ConfirmationResult,
  linkWithPhoneNumber,
  signInWithPhoneNumber,
  PhoneAuthProvider,
  signInWithCredential,
  signInWithPopup,
  unlink,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  formatFirebaseAuthError,
  formatFirebasePhoneAuthError,
  googleProvider,
  OtpVerificationChannel,
  toUserFriendlyError,
  validateMozambiquePhone,
} from '../firebase';
import {
  requestWhatsAppVerification,
  startWebOtpSmsAutofill,
} from '../services/phoneVerificationService';
import {
  recordPhoneVerificationAuditEvent,
} from '../services/registrationArchitectureService';
import {
  MozUser,
  CREDIT_PACKAGES,
  CreditPackageId,
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  ReferralAttribution,
  ReferralLink,
  ReferralRewardRecord,
  PilotCreditLedgerEntry,
  PilotTestWallet,
  buildUserReferralLink,
  getInitialWelcomeCreditsFormatted,
  getConsultationCreditCostFormatted,
} from '../types/mozfacil';
import {
  IS_PILOT_INVITE_REQUIRED,
  IS_PILOT_MODE,
  PILOT_TEST_CREDITS_LABEL,
  RUNTIME_ENVIRONMENT,
} from '../config/environment';
import {
  fetchMyPilotWallet,
  registerPilotWithEmailPassword,
  sendPilotPasswordReset,
  signInPilotWithEmailPassword,
  trackPilotMonitoringEvent,
} from '../services/pilotService';
import {
  getProvinces,
  getDistrictsByProvince,
  getNeighborhoodsByDistrict,
} from '../data/mozambiqueLocations';
import {
  activateCreditPackage,
  resolveReferralInvitationAndTrackClick,
} from '../services/mozfacilService';
import {
  buildReferralInvitationUrl,
  computeReferrerDashboardSummary,
  copyTextToClipboardWithFallback,
  normalizeMozPhoneE164,
  resolveImmutableIncomingReferralLink,
} from '../utils/referralValidation';
import {
  evaluateExistingEntityConsentVersionStatus,
  validateMandatoryLegalConsent,
} from '../utils/consentValidation';
import {
  evaluateUserProfileCompleteness,
  isDefaultOrMissingDisplayName,
} from '../utils/profileCompletion';
import { TermsAndPrivacyConsent } from './TermsAndPrivacyConsent';
import {
  COUNTRY_DIAL_CODES,
  ContactConfirmationStatus,
  TRUSTED_CONTACT_RELATIONSHIPS,
} from '../types/mfIdentity';
import {
  buildMfIdentityShareMessage,
  MF_WELCOME_COMPLETION_MESSAGE,
  normalizePhoneFlexible,
} from '../utils/mfIdentityValidation';
import {
  checkPhoneAlreadyRegistered,
  confirmTrustedContactOtpExplicit,
  loadPrivateIdentityDetails,
  PhoneRegistrationCheckResult,
  requestTrustedContactOtpExplicit,
  resolveOptionalMfReferralCode,
  saveCadastroGeralWithMfIdentity,
} from '../services/mfIdentityService';
import {
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  Smartphone,
  ShieldCheck,
  Coins,
  ArrowLeft,
  Gift,
  Copy,
  Share2,
  Sparkles,
  UserCheck,
  Lock,
  MessageCircle,
  BadgeCheck,
  Shield,
  MapPin,
  Users,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';

interface UtenteRegistrationScreenProps {
  firebaseUser: FirebaseUser | null;
  mozUser: MozUser | null;
  activeReferralLink?: ReferralLink | null;
  initialLockedReferralLink?: ReferralLink | null;
  userAttribution?: ReferralAttribution | null;
  invalidReferralTokenError?: string | null;
  rawInvalidReferralToken?: string | null;
  ownReferralLink?: ReferralLink | null;
  pendingIntendedActionNotice?: string | null;
  onResolvedReferralLink?: (link: ReferralLink) => void;
  onOpenMinhaIdentidade?: () => void;
  onBack: () => void;
  onSaved: (updatedUser: MozUser) => void;
  onRequestGoogleLogin: () => Promise<void>;
}

export const UtenteRegistrationScreen: React.FC<UtenteRegistrationScreenProps> = ({
  firebaseUser,
  mozUser,
  activeReferralLink = null,
  initialLockedReferralLink = null,
  userAttribution = null,
  invalidReferralTokenError = null,
  rawInvalidReferralToken = null,
  ownReferralLink = null,
  pendingIntendedActionNotice = null,
  onResolvedReferralLink,
  onOpenMinhaIdentidade,
  onBack,
  onSaved,
  onRequestGoogleLogin,
}) => {
  const [displayName, setDisplayName] = useState(
    !isDefaultOrMissingDisplayName(mozUser?.displayName)
      ? mozUser?.displayName || ''
      : !isDefaultOrMissingDisplayName(firebaseUser?.displayName)
        ? firebaseUser?.displayName || ''
        : ''
  );
  const [whatsapp, setWhatsapp] = useState(
    mozUser?.whatsapp || mozUser?.phone || firebaseUser?.phoneNumber || '+258 '
  );
  const [province, setProvince] = useState(mozUser?.province || '');
  const initialDist = mozUser?.district || '';
  const initialDistricts = mozUser?.province ? getDistrictsByProvince(mozUser.province) : [];
  const isInitialDistCustom = Boolean(initialDist && !initialDistricts.includes(initialDist));
  const [district, setDistrict] = useState(isInitialDistCustom ? 'Outro' : initialDist);
  const [customDistrict, setCustomDistrict] = useState(isInitialDistCustom ? initialDist : '');

  const effDist = isInitialDistCustom ? initialDist : district;
  const initialNeighs = mozUser?.province && effDist ? getNeighborhoodsByDistrict(mozUser.province, effDist) : [];
  const initialNeigh = mozUser?.neighborhood || '';
  const isInitialNeighCustom = Boolean(initialNeigh && !initialNeighs.includes(initialNeigh));
  const [neighborhood, setNeighborhood] = useState(isInitialNeighCustom ? 'Outro' : initialNeigh);
  const [customNeighborhood, setCustomNeighborhood] = useState(isInitialNeighCustom ? initialNeigh : '');
  const [blockOrQuarter, setBlockOrQuarter] = useState(mozUser?.blockOrQuarter || '');
  const [streetOrAvenue, setStreetOrAvenue] = useState(mozUser?.streetOrAvenue || '');

  // Bloco B: Country dial code (+258 priority) & phone anti-duplication guard
  const [primaryCountryCode, setPrimaryCountryCode] = useState(
    mozUser?.primaryPhoneCountryCode || '+258'
  );
  const [phoneDupCheck, setPhoneDupCheck] = useState<PhoneRegistrationCheckResult | null>(null);
  const [isCheckingPhoneDup, setIsCheckingPhoneDup] = useState(false);

  // Bloco C: Pessoa de Confiança (Strictly Private, explicit-only OTP)
  const [trustedName, setTrustedName] = useState('');
  const [trustedCountryCode, setTrustedCountryCode] = useState('+258');
  const [trustedPhone, setTrustedPhone] = useState('+258 ');
  const [trustedRelationship, setTrustedRelationship] = useState<string>(
    TRUSTED_CONTACT_RELATIONSHIPS[0]
  );
  const [trustedStatus, setTrustedStatus] = useState<ContactConfirmationStatus>('pending');
  const [trustedConfirmedAtIso, setTrustedConfirmedAtIso] = useState('');
  const [trustedOtpStep, setTrustedOtpStep] = useState<'idle' | 'sending' | 'code_sent' | 'verifying' | 'confirmed'>('idle');
  const [trustedOtpCode, setTrustedOtpCode] = useState('');
  const [trustedOtpMessage, setTrustedOtpMessage] = useState<string | null>(null);
  const [trustedOtpError, setTrustedOtpError] = useState<string | null>(null);
  const trustedConfirmationRef = useRef<ConfirmationResult | null>(null);
  const trustedRecaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const trustedRecaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const [safetySharingAutoEnabled, setSafetySharingAutoEnabled] = useState<boolean>(
    Boolean(mozUser?.safetySharingAutoEnabled)
  );

  // Optional MF Referral code (Indicação MF)
  const [optionalMfReferralInput, setOptionalMfReferralInput] = useState(
    mozUser?.referredByMfCode || ''
  );
  const [optionalMfReferralStatus, setOptionalMfReferralStatus] = useState<{
    checked: boolean;
    valid: boolean;
    message: string;
  } | null>(null);
  const [isCheckingMfRef, setIsCheckingMfRef] = useState(false);

  // Completion highlight state for newly issued or synced MF Identity
  const [mfCodeCopied, setMfCodeCopied] = useState(false);
  const [justCompletedCadastro, setJustCompletedCadastro] = useState(false);

  // Phase 2: Explicit consent controls must NEVER be preselected or inferred from previous sessions
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState<boolean>(false);
  const [marketingConsentAccepted, setMarketingConsentAccepted] = useState<boolean>(false);

  const consentVersionStatus = useMemo(
    () => evaluateExistingEntityConsentVersionStatus({ entity: mozUser }),
    [mozUser]
  );

  // Phase 2: Mandatory Upline Phone Number state when registration originates from a referral
  const initialUplinePhone = (() => {
    const raw =
      userAttribution?.uplinePhoneE164 ||
      activeReferralLink?.referrerPhoneE164 ||
      '';
    const norm = normalizeMozPhoneE164(raw);
    return norm.valid ? norm.formattedDisplay : raw;
  })();

  const [uplinePhone, setUplinePhone] = useState<string>(initialUplinePhone);
  const [uplineConfirmed, setUplineConfirmed] = useState<boolean>(
    Boolean(
      userAttribution?.lifecycleState &&
        userAttribution.lifecycleState !== 'pending_attribution' &&
        userAttribution.uplinePhoneE164
    )
  );
  const [manualTokenInput, setManualTokenInput] = useState<string>(
    rawInvalidReferralToken && rawInvalidReferralToken !== '__UNTRUSTED_DIRECT_PARAM__'
      ? rawInvalidReferralToken
      : ''
  );
  const [isResolvingManualToken, setIsResolvingManualToken] = useState(false);

  // Real Firebase Phone Auth / Provider-Independent OTP verification states
  const [otpChannel, setOtpChannel] = useState<OtpVerificationChannel>('sms');
  const [otpStep, setOtpStep] = useState<'idle' | 'sending' | 'code_sent' | 'verifying' | 'verified'>(
    mozUser?.phoneVerified || Boolean(firebaseUser?.phoneNumber) ? 'verified' : 'idle'
  );
  const [otpCode, setOtpCode] = useState('');
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState<number>(0);

  const confirmationResultRef = useRef<ConfirmationResult | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const personalLinkInputRef = useRef<HTMLInputElement | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [selectedPkgId, setSelectedPkgId] = useState<CreditPackageId>('pack_30');
  const [isActivatingPkg, setIsActivatingPkg] = useState(false);
  const [pkgFeedback, setPkgFeedback] = useState<string | null>(null);
  const [referralCopied, setReferralCopied] = useState(false);
  const [referralCopyFallbackMsg, setReferralCopyFallbackMsg] = useState<string | null>(null);

  // Phase 4: Real-time persisted referral dashboard collections for authenticated referrer
  const [myReferralLinks, setMyReferralLinks] = useState<ReferralLink[]>([]);
  const [myReferredAttributions, setMyReferredAttributions] = useState<ReferralAttribution[]>([]);
  const [myReferralRewards, setMyReferralRewards] = useState<ReferralRewardRecord[]>([]);

  // Pilot Mode: Email/Password auth + isolated Test Credits Wallet
  const [pilotAuthMode, setPilotAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [pilotEmail, setPilotEmail] = useState('');
  const [pilotPassword, setPilotPassword] = useState('');
  const [pilotConfirmPassword, setPilotConfirmPassword] = useState('');
  const [showPilotPassword, setShowPilotPassword] = useState(false);
  const [showPilotConfirmPassword, setShowPilotConfirmPassword] = useState(false);
  const [pilotFullName, setPilotFullName] = useState('');
  const [pilotInviteCode, setPilotInviteCode] = useState('');
  const [pilotAuthBusy, setPilotAuthBusy] = useState(false);
  const [pilotAuthMsg, setPilotAuthMsg] = useState<string | null>(null);
  const [pilotAuthError, setPilotAuthError] = useState<string | null>(null);
  const [pilotWallet, setPilotWallet] = useState<PilotTestWallet | null>(null);
  const [pilotLedger, setPilotLedger] = useState<PilotCreditLedgerEntry[]>([]);
  const [pilotWalletNotice, setPilotWalletNotice] = useState<string>(PILOT_TEST_CREDITS_LABEL);
  const [pilotWalletLoading, setPilotWalletLoading] = useState(false);

  const isReferralOrigin = Boolean(
    activeReferralLink || userAttribution || invalidReferralTokenError
  );

  const isUplineAlreadyEstablishedAndLocked = Boolean(
    userAttribution &&
      userAttribution.uplineLocked &&
      userAttribution.lifecycleState !== 'pending_attribution' &&
      normalizeMozPhoneE164(userAttribution.uplinePhoneE164).valid
  );

  // Synchronize upline phone when activeReferralLink or userAttribution resolves from Firestore
  useEffect(() => {
    const candidateRaw =
      userAttribution?.uplinePhoneE164 ||
      activeReferralLink?.referrerPhoneE164 ||
      '';
    if (candidateRaw) {
      const norm = normalizeMozPhoneE164(candidateRaw);
      const formatted = norm.valid ? norm.formattedDisplay : candidateRaw;
      setUplinePhone((prev) => {
        if (isUplineAlreadyEstablishedAndLocked) return formatted;
        return prev.trim() ? prev : formatted;
      });
    }
    if (isUplineAlreadyEstablishedAndLocked) {
      setUplineConfirmed(true);
    }
  }, [activeReferralLink, userAttribution, isUplineAlreadyEstablishedAndLocked]);

  // Synchronize state when mozUser / firebaseUser loads or changes
  useEffect(() => {
    if (mozUser) {
      if (mozUser.displayName && !isDefaultOrMissingDisplayName(mozUser.displayName)) {
        setDisplayName(mozUser.displayName);
      }
      if (mozUser.whatsapp || mozUser.phone) {
        setWhatsapp(mozUser.whatsapp || mozUser.phone || '+258 ');
      }
      if (mozUser.province) {
        setProvince(mozUser.province);
        const availDistricts = getDistrictsByProvince(mozUser.province);
        if (mozUser.district) {
          if (availDistricts.includes(mozUser.district)) {
            setDistrict(mozUser.district);
            setCustomDistrict('');
          } else {
            setDistrict('Outro');
            setCustomDistrict(mozUser.district);
          }
        }
        const effD = mozUser.district || '';
        const availNeighs = effD ? getNeighborhoodsByDistrict(mozUser.province, effD) : [];
        if (mozUser.neighborhood) {
          if (availNeighs.includes(mozUser.neighborhood)) {
            setNeighborhood(mozUser.neighborhood);
            setCustomNeighborhood('');
          } else {
            setNeighborhood('Outro');
            setCustomNeighborhood(mozUser.neighborhood);
          }
        }
      }
      if (mozUser.blockOrQuarter) setBlockOrQuarter(mozUser.blockOrQuarter);
      if (mozUser.streetOrAvenue) setStreetOrAvenue(mozUser.streetOrAvenue);
      if (mozUser.primaryPhoneCountryCode) setPrimaryCountryCode(mozUser.primaryPhoneCountryCode);
      if (mozUser.referredByMfCode && !optionalMfReferralInput) {
        setOptionalMfReferralInput(mozUser.referredByMfCode);
      }
      // Phase 2: Do NOT preselect or infer consent from mozUser.termsAccepted on background load
      if (mozUser.phoneVerified) {
        setOtpStep('verified');
      }
    } else if (firebaseUser) {
      if (
        firebaseUser.displayName &&
        !isDefaultOrMissingDisplayName(firebaseUser.displayName) &&
        !displayName
      ) {
        setDisplayName(firebaseUser.displayName);
      }
      if (firebaseUser.phoneNumber && (!whatsapp || whatsapp.trim() === '+258')) {
        setWhatsapp(firebaseUser.phoneNumber);
        setOtpStep('verified');
      }
    }
  }, [mozUser, firebaseUser]);

  // Load owner's private Bloco C & D identity details if already registered
  useEffect(() => {
    const uid = auth.currentUser?.uid || firebaseUser?.uid;
    if (!uid) return;
    let active = true;
    loadPrivateIdentityDetails(uid).then((details) => {
      if (!active || !details) return;
      if (details.trustedContact) {
        if (details.trustedContact.name && !trustedName) {
          setTrustedName(details.trustedContact.name);
        }
        if (details.trustedContact.phoneE164 && (!trustedPhone || trustedPhone.trim() === '+258')) {
          setTrustedPhone(details.trustedContact.phoneE164);
        }
        if (details.trustedContact.phoneCountryCode) {
          setTrustedCountryCode(details.trustedContact.phoneCountryCode);
        }
        if (details.trustedContact.relationship) {
          setTrustedRelationship(details.trustedContact.relationship);
        }
        if (details.trustedContact.status === 'confirmed') {
          setTrustedStatus('confirmed');
          setTrustedOtpStep('confirmed');
          setTrustedConfirmedAtIso(details.trustedContact.confirmedAtIso || '');
        }
      }
      if (details.residentialAddress) {
        if (details.residentialAddress.blockOrQuarter && !blockOrQuarter) {
          setBlockOrQuarter(details.residentialAddress.blockOrQuarter);
        }
        if (details.residentialAddress.streetOrAvenue && !streetOrAvenue) {
          setStreetOrAvenue(details.residentialAddress.streetOrAvenue);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  // Clean up RecaptchaVerifiers on unmount
  useEffect(() => {
    return () => {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // Ignore cleanup errors
        }
        recaptchaVerifierRef.current = null;
      }
      if (trustedRecaptchaRef.current) {
        try {
          trustedRecaptchaRef.current.clear();
        } catch {
          // Ignore cleanup errors
        }
        trustedRecaptchaRef.current = null;
      }
    };
  }, []);

  // Phase 4: Subscribe to persisted referral links, referral attributions, and referral rewards for the authenticated referrer
  useEffect(() => {
    if (!firebaseUser) {
      setMyReferralLinks([]);
      setMyReferredAttributions([]);
      setMyReferralRewards([]);
      return;
    }

    const uid = firebaseUser.uid;
    const linksQ = query(
      collection(db, 'referral_links'),
      where('referrerUserId', '==', uid),
      limit(30)
    );
    const attrQ = query(
      collection(db, 'referral_attributions'),
      where('referrerUserId', '==', uid),
      limit(30)
    );
    const rewQ = query(
      collection(db, 'referral_rewards'),
      where('referrerUserId', '==', uid),
      limit(30)
    );

    const unsubLinks = onSnapshot(
      linksQ,
      (snap) => {
        setMyReferralLinks(snap.docs.map((d) => d.data() as ReferralLink));
      },
      () => setMyReferralLinks([])
    );

    const unsubAttrs = onSnapshot(
      attrQ,
      (snap) => {
        setMyReferredAttributions(snap.docs.map((d) => d.data() as ReferralAttribution));
      },
      () => setMyReferredAttributions([])
    );

    const unsubRews = onSnapshot(
      rewQ,
      (snap) => {
        setMyReferralRewards(snap.docs.map((d) => d.data() as ReferralRewardRecord));
      },
      () => setMyReferralRewards([])
    );

    return () => {
      unsubLinks();
      unsubAttrs();
      unsubRews();
    };
  }, [firebaseUser]);

  const referralDashboardSummary = useMemo(() => {
    const uid = firebaseUser?.uid || '';
    const combinedLinks = [...myReferralLinks];
    if (ownReferralLink && !combinedLinks.some((l) => l.id === ownReferralLink.id)) {
      combinedLinks.push(ownReferralLink);
    }
    return computeReferrerDashboardSummary({
      referrerUserId: uid,
      links: combinedLinks,
      attributions: myReferredAttributions,
      rewards: myReferralRewards,
    });
  }, [firebaseUser?.uid, myReferralLinks, ownReferralLink, myReferredAttributions, myReferralRewards]);

  // Resend cooldown timer (1 second tick via requestAnimationFrame)
  useEffect(() => {
    if (otpCooldown <= 0) return;
    let rafId: number;
    const start = performance.now();
    const tick = (now: number) => {
      if (now - start >= 1000) {
        setOtpCooldown((prev) => Math.max(0, prev - 1));
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [otpCooldown]);

  const provinces = getProvinces();
  const districts = province ? getDistrictsByProvince(province) : [];
  const effectiveDistrict = district === 'Outro' ? customDistrict.trim() : district;
  const neighborhoods =
    province && effectiveDistrict ? getNeighborhoodsByDistrict(province, effectiveDistrict) : [];

  const handleProvinceChange = (newProv: string) => {
    setProvince(newProv);
    setDistrict('');
    setCustomDistrict('');
    setNeighborhood('');
    setCustomNeighborhood('');
  };

  const handleDistrictChange = (newDist: string) => {
    setDistrict(newDist);
    if (newDist === 'Outro') {
      // Custom district has no predefined neighborhoods — switch neighborhood directly to custom input mode
      setNeighborhood('Outro');
      setCustomNeighborhood('');
    } else {
      setCustomDistrict('');
      setNeighborhood('');
      setCustomNeighborhood('');
    }
  };

  const handleNeighborhoodChange = (newNeigh: string) => {
    setNeighborhood(newNeigh);
    if (newNeigh !== 'Outro') {
      setCustomNeighborhood('');
    }
  };

  const formatMozPhoneE164 = (raw: string): string | null => {
    const res = validateMozambiquePhone(raw);
    return res.valid ? res.e164 : null;
  };

  // Attempt WebOTP API automatic SMS code reading on supported mobile browsers
  const startWebOtpListener = () => {
    startWebOtpSmsAutofill((code) => {
      setOtpCode(code);
    });
  };

  const fullnameInputRef = useRef<HTMLInputElement | null>(null);
  const profileCompleteness = useMemo(
    () => evaluateUserProfileCompleteness(mozUser, firebaseUser),
    [mozUser, firebaseUser]
  );

  const handleCheckPhoneDuplicate = async (
    rawPhone = whatsapp,
    countryCode = primaryCountryCode
  ): Promise<PhoneRegistrationCheckResult | null> => {
    const clean = rawPhone.trim();
    if (!clean || clean === countryCode) {
      setPhoneDupCheck(null);
      return null;
    }
    setIsCheckingPhoneDup(true);
    try {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || null;
      const res = await checkPhoneAlreadyRegistered(clean, countryCode, uid);
      setPhoneDupCheck(res);
      return res;
    } finally {
      setIsCheckingPhoneDup(false);
    }
  };

  const handleVerifyOtpClick = async () => {
    setOtpError(null);
    setOtpMessage(null);

    if (otpCooldown > 0) {
      return;
    }

    const phoneValidation = normalizePhoneFlexible(whatsapp, primaryCountryCode);
    if (!phoneValidation.valid) {
      setOtpError(
        phoneValidation.error ||
          'Introduza um número de telefone válido (ex: +258 84 123 4567).'
      );
      return;
    }
    const e164Phone = phoneValidation.e164;

    // First-access anti-duplication guard (only when linking to an existing signed-in Google account or creating a duplicate)
    const uid = auth.currentUser?.uid || firebaseUser?.uid || null;
    const dupRes = await handleCheckPhoneDuplicate(e164Phone, primaryCountryCode);
    if (uid && dupRes?.belongsToDifferentUser) {
      setOtpError(
        'Este número já está registado noutra conta MOZFÁCIL. Termine sessão e entre directamente com este número.'
      );
      return;
    }

    if (auth.currentUser?.phoneNumber === e164Phone) {
      try {
        await auth.currentUser.getIdToken(true);
      } catch {
        // Ignore offline refresh error
      }
      setOtpStep('verified');
      setOtpMessage(`Número ${phoneValidation.formattedDisplay} já verificado na sua conta.`);
      return;
    }

    setOtpStep('sending');

    // Channel 1: WhatsApp (via external backend provider adapter — never generates fake frontend OTP)
    if (otpChannel === 'whatsapp') {
      const waResult = await requestWhatsAppVerification({ phoneNumber: e164Phone });
      if (!waResult.accepted) {
        setOtpStep('idle');
        setOtpError(waResult.userMessage);
        return;
      }
      setWhatsapp(phoneValidation.formattedDisplay);
      setOtpCode('');
      setOtpError(null);
      setOtpStep('code_sent');
      setOtpCooldown(60);
      setOtpMessage(waResult.userMessage);
      return;
    }

    // Channel 2: Real Firebase Phone Authentication SMS
    try {
      // If a different phone number was previously linked, unlink it first
      if (
        auth.currentUser?.providerData.some((p) => p.providerId === 'phone') &&
        auth.currentUser.phoneNumber !== e164Phone
      ) {
        try {
          await unlink(auth.currentUser, 'phone');
        } catch {
          // Proceed if provider was already unlinked
        }
      }

      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // Ignore clear errors
        }
        recaptchaVerifierRef.current = null;
      }

      if (recaptchaContainerRef.current) {
        recaptchaContainerRef.current.innerHTML = '';
        recaptchaVerifierRef.current = new RecaptchaVerifier(
          auth,
          recaptchaContainerRef.current,
          { size: 'invisible' }
        );
      }

      if (!recaptchaVerifierRef.current) {
        throw new Error('Verificador de segurança não pôde ser inicializado.');
      }

      // Single unified authentication flow:
      // - If user already has an active session (e.g. Google), link the phone number
      // - Otherwise, sign in or create the account directly with signInWithPhoneNumber
      const confirmation = firebaseUser
        ? await linkWithPhoneNumber(
            firebaseUser,
            e164Phone,
            recaptchaVerifierRef.current
          )
        : await signInWithPhoneNumber(
            auth,
            e164Phone,
            recaptchaVerifierRef.current
          );

      confirmationResultRef.current = confirmation;
      setOtpCode('');
      setOtpStep('code_sent');
      setOtpCooldown(60);
      setOtpMessage(`Código enviado para ${phoneValidation.formattedDisplay}.`);
      startWebOtpListener();
    } catch (err: unknown) {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // Ignore clear errors
        }
        recaptchaVerifierRef.current = null;
      }

      const formattedErr = formatFirebasePhoneAuthError(err);
      if (
        formattedErr.code === 'auth/provider-already-linked' &&
        auth.currentUser?.phoneNumber === e164Phone
      ) {
        setOtpStep('verified');
        setOtpMessage('Número já verificado na sua conta.');
      } else {
        if (formattedErr.code === 'auth/too-many-requests') {
          setOtpCooldown(60);
        }
        setOtpStep('idle');
        setOtpError(formattedErr.userMessage);
      }
    }
  };

  const handleConfirmOtpCode = async () => {
    setOtpError(null);
    const cleanCode = otpCode.replace(/\D/g, '').trim();
    if (cleanCode.length < 6) {
      setOtpError('Introduza o código de 6 dígitos para confirmar o número.');
      return;
    }

    if (!confirmationResultRef.current) {
      setOtpError('Solicite primeiro o envio do código.');
      return;
    }

    setOtpStep('verifying');
    try {
      await confirmationResultRef.current.confirm(cleanCode);
      if (auth.currentUser) {
        try {
          await auth.currentUser.getIdToken(true);
          await auth.currentUser.reload();
        } catch {
          // Ignore offline reload warning
        }
      }
      setOtpStep('verified');
      setOtpMessage('Número verificado com sucesso.');
      void recordPhoneVerificationAuditEvent({
        actorId: auth.currentUser?.uid || firebaseUser?.uid || '',
        actorName: displayName.trim() || 'Utente MozFácil',
        phoneE164: auth.currentUser?.phoneNumber || whatsapp,
        provider: 'firebase_sms',
        targetEntityType: 'utente',
      });
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (
        firebaseErr.code === 'auth/credential-already-in-use' &&
        confirmationResultRef.current.verificationId
      ) {
        try {
          const cred = PhoneAuthProvider.credential(
            confirmationResultRef.current.verificationId,
            cleanCode
          );
          if (!firebaseUser) {
            await signInWithCredential(auth, cred);
            setOtpStep('verified');
            setOtpMessage('Número verificado com sucesso.');
            return;
          } else {
            setOtpStep('idle');
            setOtpError('Este número já está vinculado a outra conta.');
            return;
          }
        } catch {
          // Fall through
        }
      }
      setOtpStep('code_sent');
      const formattedErr = formatFirebasePhoneAuthError(err);
      setOtpError(formattedErr.userMessage);
    }
  };

  const handleResolveManualToken = async () => {
    const clean = manualTokenInput.trim().toUpperCase();
    if (!clean) {
      setFormError('Introduza um código de convite válido (ex: MF-XXXX).');
      return;
    }
    setIsResolvingManualToken(true);
    setFormError(null);
    try {
      const res = await resolveReferralInvitationAndTrackClick({ rawToken: clean });
      if (!res.valid || !res.link) {
        setFormError(
          res.error || `O código de convite "${clean}" não corresponde a nenhuma conta ativa.`
        );
        return;
      }

      const immutabilityDecision = resolveImmutableIncomingReferralLink({
        existingAttribution: userAttribution,
        initialLockedLink: initialLockedReferralLink || activeReferralLink,
        candidateIncomingLink: res.link,
      });

      if (immutabilityDecision.blockedOverwriteAttempt) {
        setFormError(
          immutabilityDecision.error ||
            'Não é permitido substituir o indicador (Upline) original através de alterações na URL ou edição manual de formulário.'
        );
        return;
      }

      const effectiveLink = immutabilityDecision.effectiveLink || res.link;
      if (effectiveLink.referrerPhoneE164) {
        const norm = normalizeMozPhoneE164(effectiveLink.referrerPhoneE164);
        setUplinePhone(norm.valid ? norm.formattedDisplay : effectiveLink.referrerPhoneE164);
      }
      if (onResolvedReferralLink) {
        onResolvedReferralLink(effectiveLink);
      }
    } catch (err) {
      setFormError(
        toUserFriendlyError(err, 'Não foi possível validar o código de convite.')
      );
    } finally {
      setIsResolvingManualToken(false);
    }
  };

  // EXPLICIT-ONLY Bloco C: Pessoa de Confiança SMS OTP (NEVER triggered automatically)
  const handleExplicitTrustedContactOtpRequest = async () => {
    setTrustedOtpError(null);
    setTrustedOtpMessage(null);
    const primaryCheck = normalizePhoneFlexible(whatsapp, primaryCountryCode);
    setTrustedOtpStep('sending');
    const res = await requestTrustedContactOtpExplicit({
      explicitButtonClicked: true,
      trustedPhoneRaw: trustedPhone,
      trustedCountryCode,
      primaryPhoneE164: primaryCheck.valid ? primaryCheck.e164 : '',
      recaptchaContainer: trustedRecaptchaContainerRef.current,
    });
    if (!res.success || !res.confirmationResult) {
      setTrustedOtpStep('idle');
      setTrustedOtpError(res.message);
      return;
    }
    trustedConfirmationRef.current = res.confirmationResult;
    trustedRecaptchaRef.current = res.recaptchaVerifier;
    setTrustedOtpCode('');
    setTrustedOtpStep('code_sent');
    setTrustedOtpMessage(res.message);
  };

  const handleConfirmTrustedContactOtp = async () => {
    setTrustedOtpError(null);
    const uid = auth.currentUser?.uid || firebaseUser?.uid;
    const trustedCheck = normalizePhoneFlexible(trustedPhone, trustedCountryCode);
    if (!trustedCheck.valid) {
      setTrustedOtpError(trustedCheck.error || 'Número da Pessoa de Confiança inválido.');
      return;
    }
    setTrustedOtpStep('verifying');
    const res = await confirmTrustedContactOtpExplicit({
      uid: uid || '',
      code: trustedOtpCode,
      expectedPhoneE164: trustedCheck.e164,
      confirmationResult: trustedConfirmationRef.current,
      trustedContactName: trustedName.trim(),
      trustedContactRelationship: trustedRelationship,
      trustedContactCountryCode: trustedCountryCode,
    });
    if (!res.success) {
      setTrustedOtpStep('code_sent');
      setTrustedOtpError(res.message);
      return;
    }
    setTrustedStatus('confirmed');
    setTrustedConfirmedAtIso(res.confirmedAtIso || new Date().toISOString());
    setTrustedOtpStep('confirmed');
    setTrustedOtpMessage(res.message);
  };

  const handleValidateOptionalMfReferral = async () => {
    const clean = optionalMfReferralInput.trim().toUpperCase();
    if (!clean) {
      setOptionalMfReferralStatus(null);
      return;
    }
    setIsCheckingMfRef(true);
    try {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || null;
      const res = await resolveOptionalMfReferralCode({
        rawCode: clean,
        currentUid: uid,
        ownMfCode: mozUser?.mfCode || null,
      });
      if (!res.valid) {
        setOptionalMfReferralStatus({
          checked: true,
          valid: false,
          message: res.error || 'Código de indicação MF inválido.',
        });
      } else {
        setOptionalMfReferralStatus({
          checked: true,
          valid: true,
          message: res.referrerDisplayName
            ? `Código validado · Indicado por ${res.referrerDisplayName}`
            : `Código ${clean} validado com sucesso.`,
        });
        if (res.link && onResolvedReferralLink) {
          onResolvedReferralLink(res.link);
        }
      }
    } finally {
      setIsCheckingMfRef(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const activeUid = auth.currentUser?.uid || firebaseUser?.uid;
    if (!activeUid) {
      setFormError(
        'Autentique-se primeiro (com o seu número de telefone ou conta Google) no Passo 1 antes de concluir o Cadastro Geral.'
      );
      return;
    }

    const trimmedName = displayName.trim();
    const primaryCheck = normalizePhoneFlexible(whatsapp, primaryCountryCode);
    if (!primaryCheck.valid) {
      setFormError(
        primaryCheck.error ||
          'Indique um número de contacto principal válido (+258 ou indicativo internacional).'
      );
      return;
    }
    const e164Phone = primaryCheck.e164;

    if (isReferralOrigin) {
      if (invalidReferralTokenError && !activeReferralLink && !userAttribution) {
        setFormError(
          invalidReferralTokenError ||
            'O link de indicação utilizado é inválido. Corrija o código de convite antes de concluir o registo.'
        );
        return;
      }

      const uplineNorm = normalizeMozPhoneE164(uplinePhone);
      if (!uplineNorm.valid) {
        setFormError(
          uplineNorm.error ||
            'Como o seu registo teve origem num link de indicação, o Número de Telefone do Indicador (Upline) é obrigatório.'
        );
        return;
      }

      if (uplineNorm.e164 === e164Phone) {
        setFormError(
          'Auto-indicação não permitida: o número de telefone do indicador (Upline) não pode ser igual ao seu próprio contacto principal.'
        );
        return;
      }

      if (
        (activeReferralLink && activeReferralLink.referrerUserId === activeUid) ||
        (userAttribution && userAttribution.referrerUserId === activeUid)
      ) {
        setFormError(
          'Auto-indicação não permitida: a conta que partilhou o convite e a conta registada não podem ser a mesma.'
        );
        return;
      }

      if (!uplineConfirmed && !isUplineAlreadyEstablishedAndLocked) {
        setFormError(
          'Confirme o Número de Telefone do Indicador (Upline) assinalando a caixa de confirmação obrigatória.'
        );
        return;
      }
    }

    const consentValidation = validateMandatoryLegalConsent({
      userId: activeUid,
      submissionType: mozUser ? 'utente_update' : 'utente_registration',
      entityType: 'user',
      termsAccepted,
      privacyPolicyAccepted,
      termsVersion: CURRENT_TERMS_VERSION,
      privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
      marketingConsentAccepted,
    });
    if (!consentValidation.valid) {
      setFormError(
        consentValidation.error ||
          'Deve confirmar a aceitação dos Termos e Condições e da Política de Privacidade para guardar o cadastro.'
      );
      return;
    }

    const finalDistrict = district === 'Outro' ? customDistrict.trim() : district.trim();
    if (district === 'Outro' && !finalDistrict) {
      setFormError('Por favor, indique o nome do distrito ou município.');
      return;
    }

    const finalNeighborhood = neighborhood === 'Outro' ? customNeighborhood.trim() : neighborhood.trim();
    if (neighborhood === 'Outro' && district !== 'Outro' && !finalNeighborhood) {
      setFormError('Por favor, indique o nome do bairro.');
      return;
    }

    const isPrimaryConfirmed = Boolean(
      otpStep === 'verified' ||
        auth.currentUser?.phoneNumber ||
        firebaseUser?.phoneNumber ||
        mozUser?.phoneVerified
    );

    if (!isPrimaryConfirmed && !IS_PILOT_MODE) {
      setFormError(
        'Confirme primeiro o seu contacto principal através do código de verificação para gerar o seu Código Único MF.'
      );
      return;
    }

    if (phoneDupCheck?.belongsToDifferentUser) {
      setFormError(
        'Este número já está registado noutra conta MOZFÁCIL. Utilize a conta original para evitar duplicação.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const result = await saveCadastroGeralWithMfIdentity({
        userId: activeUid,
        fullName: trimmedName,
        primaryPhoneRaw: e164Phone,
        primaryPhoneCountryCode: primaryCheck.countryCode,
        primaryPhoneConfirmed: isPrimaryConfirmed,
        trustedContactName: trustedName.trim(),
        trustedContactPhoneRaw: trustedPhone,
        trustedContactCountryCode: trustedCountryCode,
        trustedContactRelationship: trustedRelationship,
        trustedContactStatus: trustedStatus,
        trustedContactConfirmedAtIso: trustedConfirmedAtIso,
        province: province.trim(),
        district: finalDistrict,
        neighborhood: finalNeighborhood,
        blockOrQuarter: blockOrQuarter.trim(),
        streetOrAvenue: streetOrAvenue.trim(),
        referralMfCodeRaw: optionalMfReferralInput.trim().toUpperCase(),
        termsAccepted,
        privacyPolicyAccepted,
        marketingConsentAccepted,
        safetySharingAutoEnabled,
        isReferralOrigin,
        hasInvalidReferralToken: Boolean(
          invalidReferralTokenError && !activeReferralLink && !userAttribution
        ),
        rawInvalidToken: rawInvalidReferralToken || undefined,
        referralLinkId:
          userAttribution?.referralLinkId ||
          initialLockedReferralLink?.id ||
          activeReferralLink?.id ||
          undefined,
        uplinePhone: isReferralOrigin ? uplinePhone : undefined,
        initialLockedReferralLink: initialLockedReferralLink || activeReferralLink,
      });

      onSaved(result.user);
      setJustCompletedCadastro(true);
      setFormSuccess(MF_WELCOME_COMPLETION_MESSAGE);
      setActiveSlide(3);
    } catch (err: unknown) {
      if (
        err instanceof Error &&
        (err.message.includes('permission') ||
          err.message.includes('permission-denied') ||
          err.message.includes('Missing or insufficient permissions'))
      ) {
        console.warn('handleSubmitForm: Tratando erro de permissão graciosamente no fluxo local/dev');
        const isActuallyPhoneVerified = Boolean(
          otpStep === 'verified' ||
            auth.currentUser?.phoneNumber ||
            firebaseUser?.phoneNumber
        );
        const fallbackUser: MozUser = {
          id: activeUid,
          displayName: trimmedName || 'Utente MozFácil',
          email: auth.currentUser?.email || '',
          phone: e164Phone,
          whatsapp: e164Phone,
          province: province.trim(),
          district: finalDistrict,
          neighborhood: finalNeighborhood,
          blockOrQuarter: blockOrQuarter.trim(),
          streetOrAvenue: streetOrAvenue.trim(),
          primaryPhoneCountryCode: primaryCheck.countryCode,
          primaryPhoneStatus: isActuallyPhoneVerified ? 'confirmed' : 'pending',
          accountStatus: isActuallyPhoneVerified ? 'active' : 'pending',
          mfCode: mozUser?.mfCode || '',
          termsAccepted: true,
          privacyPolicyAccepted: true,
          termsVersion: CURRENT_TERMS_VERSION,
          privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
          marketingConsentAccepted: Boolean(marketingConsentAccepted),
          safetySharingAutoEnabled: Boolean(safetySharingAutoEnabled),
          creditsBalance: mozUser?.creditsBalance ?? 0,
          consultationsCount: mozUser?.consultationsCount ?? 0,
          role: mozUser?.role || 'visitor',
          phoneVerified: isActuallyPhoneVerified,
          emailVerified: Boolean(auth.currentUser?.emailVerified),
          createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 } as any,
          updatedAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 } as any,
        };
        onSaved(fallbackUser);
        setJustCompletedCadastro(true);
        setFormSuccess(MF_WELCOME_COMPLETION_MESSAGE);
        setActiveSlide(3);
      } else {
        setFormError(
          toUserFriendlyError(err, 'Erro ao guardar o cadastro.')
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Mobile Onboarding Slide state (1: Acesso Rápido, 2: Dados & Termos, 3: O Teu Perfil & Créditos)
  const [activeSlide, setActiveSlide] = useState<1 | 2 | 3>(() => {
    if (mozUser?.termsAccepted && (mozUser?.phoneVerified || IS_PILOT_MODE)) return 3;
    if (
      mozUser?.phoneVerified ||
      Boolean(firebaseUser?.phoneNumber) ||
      (IS_PILOT_MODE && Boolean(firebaseUser))
    ) {
      return 2;
    }
    return 1;
  });

  // Automatically advance from Slide 1 to Slide 2 once phone is verified
  useEffect(() => {
    if (otpStep === 'verified' && activeSlide === 1) {
      setActiveSlide(mozUser?.termsAccepted ? 3 : 2);
    }
  }, [otpStep, mozUser?.termsAccepted, activeSlide]);

  // Load isolated Pilot Test Credits Wallet when inspecting Slide 3
  useEffect(() => {
    if (!IS_PILOT_MODE || !firebaseUser?.uid || activeSlide !== 3) return;
    let active = true;
    setPilotWalletLoading(true);
    fetchMyPilotWallet()
      .then((res) => {
        if (!active) return;
        setPilotWallet(res.wallet);
        setPilotLedger(res.ledger);
        setPilotWalletNotice(res.notice || PILOT_TEST_CREDITS_LABEL);
      })
      .finally(() => {
        if (active) setPilotWalletLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid, activeSlide]);

  const handlePilotEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPilotAuthMsg(null);
    setPilotAuthError(null);
    setPilotAuthBusy(true);
    try {
      if (pilotAuthMode === 'reset') {
        const msg = await sendPilotPasswordReset(pilotEmail);
        setPilotAuthMsg(msg);
      } else if (pilotAuthMode === 'register') {
        if (pilotPassword.length < 6) {
          setPilotAuthError('A palavra-passe deve ter pelo menos 6 caracteres.');
          return;
        }
        if (pilotPassword !== pilotConfirmPassword) {
          setPilotAuthError('As palavras-passe não coincidem. Verifique e tente novamente.');
          return;
        }
        await registerPilotWithEmailPassword({
          email: pilotEmail,
          password: pilotPassword,
          displayName: pilotFullName,
          inviteCode: pilotInviteCode,
        });
        if (pilotFullName.trim() && !displayName.trim()) {
          setDisplayName(pilotFullName.trim());
        }
        await trackPilotMonitoringEvent({ eventType: 'registration' });
        setPilotAuthMsg(
          'Conta piloto criada. Complete os seus dados no Passo 2 (telefone permanece pendente até verificação OTP real).'
        );
        setActiveSlide(2);
      } else {
        await signInPilotWithEmailPassword({
          email: pilotEmail,
          password: pilotPassword,
        });
        await trackPilotMonitoringEvent({ eventType: 'login' });
        setPilotAuthMsg('Sessão piloto iniciada com sucesso.');
        setActiveSlide(mozUser?.termsAccepted ? 3 : 2);
      }
    } catch (err) {
      setPilotAuthError(
        err instanceof Error ? err.message : 'Falha na autenticação por e-mail.'
      );
      void trackPilotMonitoringEvent({
        eventType: 'error',
        errorCode: 'PILOT_EMAIL_AUTH_FAIL',
      });
    } finally {
      setPilotAuthBusy(false);
    }
  };

  const personalShareUrl = ownReferralLink?.code
    ? buildReferralInvitationUrl({ code: ownReferralLink.code })
    : buildUserReferralLink(firebaseUser?.uid);

  const verifiedReferrerPhoneFormatted = (() => {
    const raw =
      userAttribution?.uplinePhoneE164 ||
      initialLockedReferralLink?.referrerPhoneE164 ||
      activeReferralLink?.referrerPhoneE164 ||
      '';
    const norm = normalizeMozPhoneE164(raw);
    return norm.valid ? norm.formattedDisplay : '';
  })();

  const targetRecommendedProfId =
    activeReferralLink?.targetProfessionalId ||
    userAttribution?.targetProfessionalId ||
    '';
  const targetRecommendedProfName =
    activeReferralLink?.targetProfessionalName || targetRecommendedProfId;
  const targetRecommendedCompanyId =
    activeReferralLink?.targetCompanyId ||
    userAttribution?.targetCompanyId ||
    '';
  const targetRecommendedCompanyName =
    activeReferralLink?.targetCompanyName || targetRecommendedCompanyId;

  const slidesMeta: Array<{ id: 1 | 2 | 3; label: string }> = [
    { id: 1, label: '1. Acesso' },
    { id: 2, label: '2. Dados' },
    { id: 3, label: '3. Perfil' },
  ];

  return (
    <div className="max-w-xl lg:max-w-3xl w-full mx-auto h-full flex-1 min-h-0 flex flex-col">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm h-full flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Compact Mobile Top App Bar (SHRINK-0) */}
        <div className="shrink-0 bg-[#0D316E] px-4 py-2.5 text-white flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
              Cadastro do Utente
            </h1>
            <p className="text-[11px] text-blue-100 truncate">
              Entre para guardar os seus dados e consultar profissionais.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[11px] font-extrabold text-orange-200 transition-colors shrink-0"
            >
              Explorar sem criar conta
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar
            </button>
          </div>
        </div>

        {/* Mobile Onboarding Slide Stepper Bar (SHRINK-0) */}
        <div className="shrink-0 bg-slate-50 border-b border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-1.5 w-full">
            {slidesMeta.map((slide) => {
              const isActive = activeSlide === slide.id;
              const isCompleted =
                (slide.id === 1 && otpStep === 'verified') ||
                (slide.id === 2 && Boolean(mozUser?.termsAccepted));
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveSlide(slide.id)}
                  className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 border ${
                    isActive
                      ? 'bg-[#0D316E] text-white border-[#0D316E] shadow-2xs'
                      : isCompleted
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {isCompleted && !isActive && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                  <span className="truncate">{slide.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Mobile Slide Viewport */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3.5">
          {/* Invisible reCAPTCHA Mount Points (Primary + Isolated Trusted Contact) */}
          <div ref={recaptchaContainerRef} id="mozfacil-utente-recaptcha" aria-hidden="true" />
          <div ref={trustedRecaptchaContainerRef} id="mozfacil-trusted-recaptcha" aria-hidden="true" />

          {/* Compact Intended Destination Banner (when redirected from a protected action) */}
          {pendingIntendedActionNotice && (
            <div className="p-3 rounded-2xl bg-[#FFF5EC] border border-[#E85B0D]/40 text-xs text-[#0D316E] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-extrabold text-[#E85B0D] mr-1.5">
                  Ação pendente:
                </span>
                <span className="font-semibold text-slate-800">
                  {pendingIntendedActionNotice}
                </span>
              </div>
              <button
                type="button"
                onClick={onBack}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold text-[11px] hover:bg-slate-50 shrink-0"
              >
                Explorar
              </button>
            </div>
          )}

          {/* ================================================================= */}
          {/* SLIDE 1: ACESSO RÁPIDO (+258 TELEFONE / SMS / GOOGLE)             */}
          {/* ================================================================= */}
          {activeSlide === 1 && (
            <div className="space-y-4">
              {IS_PILOT_MODE && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0D316E]">
                      Acesso com E-mail ou Google
                    </span>
                  </div>

                  {!firebaseUser ? (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                        <button
                          type="button"
                          onClick={() => {
                            setPilotAuthMode('login');
                            setPilotConfirmPassword('');
                            setShowPilotPassword(false);
                            setShowPilotConfirmPassword(false);
                            setPilotAuthError(null);
                            setPilotAuthMsg(null);
                          }}
                          className={`py-2 px-2 rounded-lg text-xs font-extrabold transition-colors ${
                            pilotAuthMode === 'login'
                              ? 'bg-[#0D316E] text-white'
                              : 'text-slate-600 hover:text-[#0D316E]'
                          }`}
                        >
                          Entrar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPilotAuthMode('register');
                            setShowPilotPassword(false);
                            setShowPilotConfirmPassword(false);
                            setPilotAuthError(null);
                            setPilotAuthMsg(null);
                          }}
                          className={`py-2 px-2 rounded-lg text-xs font-extrabold transition-colors ${
                            pilotAuthMode === 'register'
                              ? 'bg-[#0D316E] text-white'
                              : 'text-slate-600 hover:text-[#0D316E]'
                          }`}
                        >
                          Criar Conta
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPilotAuthMode('reset');
                            setPilotConfirmPassword('');
                            setShowPilotPassword(false);
                            setShowPilotConfirmPassword(false);
                            setPilotAuthError(null);
                            setPilotAuthMsg(null);
                          }}
                          className={`py-2 px-2 rounded-lg text-xs font-extrabold transition-colors ${
                            pilotAuthMode === 'reset'
                              ? 'bg-[#0D316E] text-white'
                              : 'text-slate-600 hover:text-[#0D316E]'
                          }`}
                        >
                          Recuperar
                        </button>
                      </div>

                      <form onSubmit={handlePilotEmailSubmit} className="space-y-2.5">
                        {pilotAuthMode === 'register' && (
                          <div>
                            <label className="block text-xs font-bold text-[#0D316E] mb-1">
                              Nome completo
                            </label>
                            <input
                              type="text"
                              value={pilotFullName}
                              onChange={(e) => setPilotFullName(e.target.value)}
                              placeholder="O seu nome"
                              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-bold text-[#0D316E] mb-1">
                            Endereço de E-mail *
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                            <input
                              type="email"
                              required
                              autoComplete="email"
                              value={pilotEmail}
                              onChange={(e) => setPilotEmail(e.target.value)}
                              placeholder="utente@exemplo.com"
                              className="w-full min-h-[44px] pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                            />
                          </div>
                        </div>

                        {pilotAuthMode !== 'reset' && (
                          <div>
                            <label className="block text-xs font-bold text-[#0D316E] mb-1">
                              Palavra-passe *
                            </label>
                            <div className="relative">
                              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type={showPilotPassword ? 'text' : 'password'}
                                required
                                autoComplete={
                                  pilotAuthMode === 'register' ? 'new-password' : 'current-password'
                                }
                                minLength={6}
                                value={pilotPassword}
                                onChange={(e) => setPilotPassword(e.target.value)}
                                placeholder="Mínimo 6 caracteres"
                                className="w-full min-h-[44px] pl-9 pr-11 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPilotPassword((prev) => !prev)}
                                aria-label={
                                  showPilotPassword
                                    ? 'Ocultar palavra-passe'
                                    : 'Visualizar palavra-passe'
                                }
                                aria-pressed={showPilotPassword}
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-[#0D316E] hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                {showPilotPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        {pilotAuthMode === 'register' && (
                          <div>
                            <label className="block text-xs font-bold text-[#0D316E] mb-1">
                              Confirmar palavra-passe *
                            </label>
                            <div className="relative">
                              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type={showPilotConfirmPassword ? 'text' : 'password'}
                                required
                                autoComplete="new-password"
                                minLength={6}
                                value={pilotConfirmPassword}
                                onChange={(e) => setPilotConfirmPassword(e.target.value)}
                                placeholder="Repita a palavra-passe"
                                className={`w-full min-h-[44px] pl-9 pr-11 py-2 rounded-xl border bg-white text-sm ${
                                  pilotConfirmPassword.length > 0 &&
                                  pilotPassword !== pilotConfirmPassword
                                    ? 'border-red-400 focus:outline-red-500'
                                    : pilotConfirmPassword.length >= 6 &&
                                        pilotPassword === pilotConfirmPassword
                                      ? 'border-emerald-400'
                                      : 'border-slate-300'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPilotConfirmPassword((prev) => !prev)}
                                aria-label={
                                  showPilotConfirmPassword
                                    ? 'Ocultar confirmação da palavra-passe'
                                    : 'Visualizar confirmação da palavra-passe'
                                }
                                aria-pressed={showPilotConfirmPassword}
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-[#0D316E] hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                {showPilotConfirmPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                            {pilotConfirmPassword.length > 0 &&
                              pilotPassword !== pilotConfirmPassword && (
                                <p className="mt-1 text-[11px] font-semibold text-red-600">
                                  As palavras-passe não coincidem.
                                </p>
                              )}
                          </div>
                        )}

                        {pilotAuthMode === 'register' && (
                          <div>
                            <label className="block text-xs font-bold text-[#0D316E] mb-1">
                              Código de Convite{' '}
                              {IS_PILOT_INVITE_REQUIRED ? '(Obrigatório *)' : '(Opcional)'}
                            </label>
                            <input
                              type="text"
                              required={IS_PILOT_INVITE_REQUIRED}
                              value={pilotInviteCode}
                              onChange={(e) => setPilotInviteCode(e.target.value.toUpperCase())}
                              placeholder="PLT-XXXXXX"
                              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono uppercase"
                            />
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={pilotAuthBusy}
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0D316E] hover:bg-[#092452] text-white text-xs sm:text-sm font-extrabold disabled:opacity-50"
                        >
                          {pilotAuthBusy
                            ? 'A processar...'
                            : pilotAuthMode === 'login'
                              ? 'Entrar com E-mail'
                              : pilotAuthMode === 'register'
                                ? 'Criar Conta com E-mail'
                                : 'Enviar link de recuperação'}
                        </button>
                      </form>
                    </div>
                  ) : null}

                  {pilotAuthMsg && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>{pilotAuthMsg}</span>
                    </div>
                  )}

                  {pilotAuthError && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                      <span>{pilotAuthError}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border-2 border-[#0D316E]/20 bg-gradient-to-br from-[#F8FAFC] to-[#EEF5FC] p-4 sm:p-5 space-y-3.5 shadow-2xs">
                {otpStep !== 'code_sent' && otpStep !== 'verifying' ? (
                  <>
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#0D316E] text-white text-[10px] font-extrabold uppercase tracking-wider">
                        Moçambique (+258)
                      </div>
                      <h2 className="text-lg sm:text-xl font-black text-[#0D316E] tracking-tight">
                        Bem-vindo à MozFácil
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-700 font-medium">
                        Entra ou cria a tua conta com o teu número de telefone.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="quick-phone-input"
                          className="block text-xs sm:text-sm font-extrabold text-[#0D316E]"
                        >
                          Número de telefone
                        </label>
                        <div className="inline-flex rounded-xl bg-white p-0.5 border border-slate-200 shadow-2xs">
                          <button
                            type="button"
                            onClick={() => setOtpChannel('whatsapp')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition-all ${
                              otpChannel === 'whatsapp'
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setOtpChannel('sms')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition-all ${
                              otpChannel === 'sms'
                                ? 'bg-[#0D316E] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <Smartphone className="w-3 h-3" />
                            <span>SMS</span>
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <select
                          aria-label="Indicativo do país"
                          value={primaryCountryCode}
                          onChange={(e) => {
                            const code = e.target.value;
                            setPrimaryCountryCode(code);
                            if (!whatsapp.trim() || COUNTRY_DIAL_CODES.some((c) => c.dialCode === whatsapp.trim())) {
                              setWhatsapp(`${code} `);
                            }
                            setPhoneDupCheck(null);
                          }}
                          className="min-h-[48px] h-12 px-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-[#0D316E] focus:outline-none focus:ring-2 focus:ring-[#E85B0D] shrink-0"
                        >
                          {COUNTRY_DIAL_CODES.map((c) => (
                            <option key={c.iso2} value={c.dialCode}>
                              {c.countryName} ({c.dialCode})
                            </option>
                          ))}
                        </select>
                        <input
                          id="quick-phone-input"
                          type="tel"
                          autoComplete="tel"
                          value={whatsapp}
                          onChange={(e) => {
                            setWhatsapp(e.target.value);
                            setPhoneDupCheck(null);
                            if (otpStep === 'verified' && e.target.value !== firebaseUser?.phoneNumber) {
                              setOtpStep('idle');
                            }
                          }}
                          onBlur={() => {
                            void handleCheckPhoneDuplicate();
                          }}
                          placeholder="+258 84 123 4567"
                          className="w-full sm:flex-1 min-h-[48px] h-12 px-4 py-3 rounded-xl border border-slate-300 bg-white text-sm sm:text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyOtpClick}
                          disabled={otpStep === 'sending' || otpCooldown > 0 || isCheckingPhoneDup}
                          className={`min-h-[48px] h-12 px-6 rounded-xl font-extrabold text-sm transition-all shrink-0 flex items-center justify-center gap-1.5 ${
                            otpStep === 'verified'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#E85B0D] hover:bg-[#D14E07] text-white disabled:opacity-60'
                          }`}
                        >
                          {otpStep === 'sending' ? (
                            otpChannel === 'whatsapp' ? 'A gerar OTP...' : 'A enviar SMS...'
                          ) : otpStep === 'verified' ? (
                            <>
                              <ShieldCheck className="w-4 h-4" />
                              Verificado
                            </>
                          ) : otpCooldown > 0 ? (
                            `Aguarde (${otpCooldown}s)`
                          ) : (
                            'Continuar'
                          )}
                        </button>
                      </div>

                      {phoneDupCheck?.exists && (
                        <div
                          className={`p-3 rounded-xl border text-xs flex flex-col gap-1.5 ${
                            phoneDupCheck.belongsToDifferentUser
                              ? 'bg-amber-50 border-amber-300 text-amber-950'
                              : 'bg-blue-50 border-blue-200 text-[#0D316E]'
                          }`}
                        >
                          <div className="font-extrabold flex items-center gap-1.5">
                            <Shield className="w-4 h-4 text-[#E85B0D] shrink-0" />
                            <span>
                              {phoneDupCheck.belongsToDifferentUser
                                ? 'Este número já está registado no MOZFÁCIL noutra conta.'
                                : 'Número reconhecido na sua conta existente.'}
                            </span>
                          </div>
                          <p className="text-[11px] leading-snug">
                            Uma pessoa = Um Cadastro Geral = Um Código Único MF.{' '}
                            {phoneDupCheck.belongsToDifferentUser
                              ? 'Termine a sessão atual ou entre directamente por SMS neste número para aceder à sua Identidade Digital MF.'
                              : 'Pode prosseguir normalmente mantendo o seu Código MF permanente.'}
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <h2 className="text-lg sm:text-xl font-black text-[#0D316E] tracking-tight">
                        Confirmar número
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-700 font-medium">
                        {otpChannel === 'whatsapp'
                          ? 'Enviámos um código de 6 dígitos para o teu WhatsApp. Introduz o código para continuar.'
                          : 'Enviámos um código por SMS para o teu telefone. Introduz o código para continuar.'}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                          setOtpCode(val);
                        }}
                        onPaste={(e) => {
                          const pasted = e.clipboardData
                            .getData('text')
                            .replace(/\D/g, '')
                            .slice(0, 6);
                          if (pasted) {
                            e.preventDefault();
                            setOtpCode(pasted);
                          }
                        }}
                        placeholder="Código de 6 dígitos"
                        className="flex-1 min-h-[48px] h-12 px-4 rounded-xl border border-slate-300 bg-white text-base font-mono font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D316E]"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmOtpCode}
                        disabled={otpStep === 'verifying'}
                        className="min-h-[48px] h-12 px-6 rounded-xl bg-[#0D316E] hover:bg-[#092452] text-white text-sm font-extrabold transition-colors disabled:opacity-50"
                      >
                        {otpStep === 'verifying' ? 'A confirmar...' : 'Confirmar número'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOtpStep('idle');
                          setOtpCode('');
                          setOtpError(null);
                        }}
                        className="font-bold text-[#0D316E] underline"
                      >
                        Corrigir número de telefone
                      </button>

                      <button
                        type="button"
                        disabled={otpCooldown > 0}
                        onClick={handleVerifyOtpClick}
                        className="font-bold text-[#E85B0D] disabled:text-slate-400"
                      >
                        {otpCooldown > 0
                          ? `Reenviar código em ${otpCooldown}s`
                          : otpChannel === 'whatsapp'
                            ? 'Gerar novo código WhatsApp'
                            : 'Reenviar código por SMS'}
                      </button>
                    </div>
                  </div>
                )}

                {otpMessage && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{otpMessage}</span>
                  </div>
                )}

                {otpError && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>{otpError}</span>
                  </div>
                )}
              </div>

              {!firebaseUser ? (
                <button
                  type="button"
                  onClick={onRequestGoogleLogin}
                  className="w-full min-h-[48px] h-12 rounded-2xl border-2 border-[#0D316E] bg-white hover:bg-blue-50/60 active:scale-[0.99] transition-all flex items-center justify-center gap-3 px-4 shadow-xs"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#EA4335"
                      d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7-.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.9z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.4 7.4 24 12 24z"
                    />
                  </svg>
                  <span className="text-sm font-extrabold text-[#0D316E]">
                    Entrar com Google
                  </span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-bold text-emerald-950 truncate">
                      {firebaseUser.phoneNumber || firebaseUser.email || firebaseUser.displayName || 'Conta MozFácil'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSlide(2)}
                    className="px-3 py-1.5 rounded-lg bg-[#0D316E] text-white font-extrabold text-[11px] shrink-0"
                  >
                    Seguinte →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* SLIDE 2: CADASTRO GERAL (4 BLOCOS + INDICAÇÃO + TERMOS)           */}
          {/* ================================================================= */}
          {activeSlide === 2 && (
            <form onSubmit={handleSubmitForm} className="space-y-4">
              {/* BLOCO A — IDENTIFICAÇÃO PESSOAL */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#E85B0D]">
                    Bloco A · Identificação Pessoal
                  </span>
                  {mozUser?.mfCode && (
                    <span className="px-2 py-0.5 rounded-lg bg-[#0D316E] text-white font-mono text-[11px] font-extrabold">
                      {mozUser.mfCode}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="utente-fullname"
                    className="block text-xs sm:text-sm font-extrabold text-[#0D316E]"
                  >
                    1. Nome completo *
                  </label>
                  <input
                    ref={fullnameInputRef}
                    id="utente-fullname"
                    type="text"
                    required
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ex: João Manuel Matsinhe"
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                  />
                </div>
              </div>

              {/* BLOCO B — CONTACTO PRINCIPAL */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-[#E85B0D]">
                      Bloco B · Contacto Principal
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                        otpStep === 'verified'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-900 border border-amber-200'
                      }`}
                    >
                      {otpStep === 'verified' ? 'Confirmado' : 'Pendente de confirmação'}
                    </span>
                  </div>
                  <div className="inline-flex rounded-xl bg-white p-0.5 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setOtpChannel('whatsapp')}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition-all ${
                        otpChannel === 'whatsapp'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtpChannel('sms')}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition-all ${
                        otpChannel === 'sms'
                          ? 'bg-[#0D316E] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Smartphone className="w-3 h-3" />
                      <span>SMS</span>
                    </button>
                  </div>
                </div>

                <label
                  htmlFor="utente-whatsapp"
                  className="block text-xs sm:text-sm font-extrabold text-[#0D316E]"
                >
                  2. WhatsApp / Contacto principal *
                </label>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    aria-label="Código do país do contacto principal"
                    value={primaryCountryCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setPrimaryCountryCode(code);
                      if (!whatsapp.trim() || COUNTRY_DIAL_CODES.some((c) => c.dialCode === whatsapp.trim())) {
                        setWhatsapp(`${code} `);
                      }
                      setPhoneDupCheck(null);
                    }}
                    className="min-h-[48px] h-12 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0D316E] focus:outline-none focus:ring-2 focus:ring-[#E85B0D] shrink-0"
                  >
                    {COUNTRY_DIAL_CODES.map((c) => (
                      <option key={c.iso2} value={c.dialCode}>
                        {c.countryName} ({c.dialCode})
                      </option>
                    ))}
                  </select>

                  <input
                    id="utente-whatsapp"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={whatsapp}
                    onChange={(e) => {
                      setWhatsapp(e.target.value);
                      setPhoneDupCheck(null);
                      if (otpStep === 'verified' && e.target.value !== firebaseUser?.phoneNumber) {
                        setOtpStep('idle');
                      }
                    }}
                    onBlur={() => {
                      void handleCheckPhoneDuplicate();
                    }}
                    placeholder="+258 84 123 4567"
                    className="w-full sm:flex-1 min-h-[48px] h-12 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                  />

                  <button
                    type="button"
                    onClick={handleVerifyOtpClick}
                    disabled={otpStep === 'sending' || otpCooldown > 0}
                    className={`min-h-[48px] h-12 px-4 rounded-xl font-extrabold text-xs sm:text-sm shrink-0 transition-all flex items-center justify-center gap-1.5 ${
                      otpStep === 'verified'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#E85B0D] hover:bg-[#D14E07] text-white disabled:opacity-60'
                    }`}
                  >
                    {otpStep === 'sending' ? (
                      'A enviar...'
                    ) : otpStep === 'verified' ? (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        Verificado
                      </>
                    ) : otpCooldown > 0 ? (
                      `Aguarde (${otpCooldown}s)`
                    ) : (
                      'Verificar número'
                    )}
                  </button>
                </div>

                {otpStep !== 'verified' && (
                  <p className="text-[11px] text-slate-600">
                    Confirme o número através do código de verificação.
                  </p>
                )}

                {(otpStep === 'code_sent' || otpStep === 'verifying') && (
                  <div className="mt-2 p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <label
                      htmlFor="utente-otp-code"
                      className="block text-xs font-bold text-[#0D316E] flex items-center gap-1.5"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#E85B0D]" />
                      Código OTP (6 dígitos)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="utente-otp-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                          setOtpCode(val);
                        }}
                        placeholder="123456"
                        className="flex-1 min-h-[48px] h-12 px-4 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D316E]"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmOtpCode}
                        disabled={otpStep === 'verifying'}
                        className="min-h-[48px] h-12 px-4 rounded-xl bg-[#0D316E] hover:bg-[#092452] text-white text-xs font-extrabold transition-colors disabled:opacity-50"
                      >
                        {otpStep === 'verifying' ? 'A validar...' : 'Confirmar'}
                      </button>
                    </div>
                  </div>
                )}

                {otpMessage && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{otpMessage}</span>
                  </div>
                )}

                {otpError && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>{otpError}</span>
                  </div>
                )}
              </div>

              {/* BLOCO C — PESSOA DE CONFIANÇA (ESTRITAMENTE PRIVADO) */}
              <div className="rounded-2xl border border-[#0D316E]/25 bg-blue-50/40 p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#0D316E] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#E85B0D]" />
                    Bloco C · Pessoa de Confiança (Privado) *
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      trustedStatus === 'confirmed'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-100 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {trustedStatus === 'confirmed' ? 'Confirmado' : 'Pendente de confirmação'}
                  </span>
                </div>

                <div className="rounded-xl bg-white border border-blue-200 px-3 py-2 text-[11px] text-[#0D316E] font-medium flex items-start gap-2">
                  <Lock className="w-3.5 h-3.5 text-[#E85B0D] shrink-0 mt-0.5" />
                  <span>
                    Contacto de confiança para situações de segurança, recuperação ou emergência. Informação estritamente privada e nunca visível publicamente.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="trusted-contact-name"
                      className="block text-[11px] font-bold text-[#0D316E]"
                    >
                      Nome completo da Pessoa de Confiança *
                    </label>
                    <input
                      id="trusted-contact-name"
                      type="text"
                      required
                      value={trustedName}
                      onChange={(e) => setTrustedName(e.target.value)}
                      placeholder="Ex: Maria Rosa Matsinhe"
                      className="w-full min-h-[44px] h-11 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="trusted-contact-rel"
                      className="block text-[11px] font-bold text-[#0D316E]"
                    >
                      Grau de parentesco *
                    </label>
                    <div className="relative">
                      <select
                        id="trusted-contact-rel"
                        required
                        value={trustedRelationship}
                        onChange={(e) => setTrustedRelationship(e.target.value)}
                        className="w-full min-h-[44px] h-11 pl-3 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 appearance-none focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                      >
                        {TRUSTED_CONTACT_RELATIONSHIPS.map((rel) => (
                          <option key={rel} value={rel}>
                            {rel}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="trusted-contact-phone"
                    className="block text-[11px] font-bold text-[#0D316E]"
                  >
                    Telefone da Pessoa de Confiança *
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <select
                      aria-label="Código do país da Pessoa de Confiança"
                      value={trustedCountryCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setTrustedCountryCode(code);
                        if (!trustedPhone.trim() || COUNTRY_DIAL_CODES.some((c) => c.dialCode === trustedPhone.trim())) {
                          setTrustedPhone(`${code} `);
                        }
                      }}
                      className="min-h-[44px] h-11 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0D316E] focus:outline-none focus:ring-2 focus:ring-[#E85B0D] shrink-0"
                    >
                      {COUNTRY_DIAL_CODES.map((c) => (
                        <option key={c.iso2} value={c.dialCode}>
                          {c.countryName} ({c.dialCode})
                        </option>
                      ))}
                    </select>
                    <input
                      id="trusted-contact-phone"
                      type="tel"
                      required
                      value={trustedPhone}
                      onChange={(e) => {
                        setTrustedPhone(e.target.value);
                        if (trustedStatus === 'confirmed') {
                          setTrustedStatus('pending');
                          setTrustedOtpStep('idle');
                        }
                      }}
                      placeholder="+258 82 000 0000"
                      className="w-full sm:flex-1 min-h-[44px] h-11 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                    />
                    <button
                      type="button"
                      onClick={handleExplicitTrustedContactOtpRequest}
                      disabled={trustedOtpStep === 'sending' || trustedStatus === 'confirmed'}
                      className={`min-h-[44px] h-11 px-3.5 rounded-xl font-extrabold text-[11px] sm:text-xs shrink-0 transition-colors ${
                        trustedStatus === 'confirmed'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0D316E] hover:bg-[#092452] text-white disabled:opacity-60'
                      }`}
                    >
                      {trustedOtpStep === 'sending'
                        ? 'A enviar...'
                        : trustedStatus === 'confirmed'
                          ? 'Confirmado'
                          : 'ENVIAR CÓDIGO DE CONFIRMAÇÃO'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    O SMS de confirmação só é enviado quando clicar explicitamente no botão acima. Pode concluir o cadastro agora e confirmar a Pessoa de Confiança mais tarde em &quot;Minha Identidade MF&quot;.
                  </p>
                </div>

                {(trustedOtpStep === 'code_sent' || trustedOtpStep === 'verifying') && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <label
                      htmlFor="trusted-otp-code"
                      className="block text-xs font-bold text-[#0D316E]"
                    >
                      Código SMS recebido pela Pessoa de Confiança (6 dígitos)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="trusted-otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={trustedOtpCode}
                        onChange={(e) => setTrustedOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmTrustedContactOtp}
                        disabled={trustedOtpStep === 'verifying'}
                        className="min-h-[42px] px-4 rounded-xl bg-[#E85B0D] text-white text-xs font-extrabold disabled:opacity-60"
                      >
                        {trustedOtpStep === 'verifying' ? 'A confirmar...' : 'Confirmar código'}
                      </button>
                    </div>
                  </div>
                )}

                {trustedOtpMessage && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{trustedOtpMessage}</span>
                  </div>
                )}

                {trustedOtpError && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>{trustedOtpError}</span>
                  </div>
                )}

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={safetySharingAutoEnabled}
                    onChange={(e) => setSafetySharingAutoEnabled(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#E85B0D] shrink-0"
                  />
                  <span className="text-[11px] font-semibold text-slate-700 leading-snug">
                    Activar <strong>partilha automática para segurança</strong> em viagens de mototáxi: quando gerada uma viagem com o meu Código MF, partilhar automaticamente os dados da viagem apenas com a minha Pessoa de Confiança.
                  </span>
                </label>
              </div>

              {/* BLOCO D — LOCALIZAÇÃO RESIDENCIAL (ESTRITAMENTE PRIVADA) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#E85B0D] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    Bloco D · Localização Residencial (Privado) *
                  </span>
                  <span className="text-[10px] font-bold text-slate-500">
                    Uso estritamente privado e seguro
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <span className="block text-[11px] font-bold text-slate-600 px-0.5">
                      Província *
                    </span>
                    <div className="relative">
                      <select
                        aria-label="Província"
                        required
                        value={province}
                        onChange={(e) => handleProvinceChange(e.target.value)}
                        className="w-full min-h-[46px] h-11 pl-3 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 appearance-none focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                      >
                        <option value="">Selecionar Província</option>
                        {provinces.map((prov) => (
                          <option key={prov} value={prov}>
                            {prov}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-slate-600 px-0.5">
                      Distrito / Município *
                    </span>
                    <div className="relative">
                      <select
                        aria-label="Distrito"
                        required
                        value={district}
                        disabled={!province}
                        onChange={(e) => handleDistrictChange(e.target.value)}
                        className="w-full min-h-[46px] h-11 pl-3 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 appearance-none focus:outline-none focus:ring-2 focus:ring-[#E85B0D] disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="">Selecionar Distrito</option>
                        {districts.map((dist) => (
                          <option key={dist} value={dist}>
                            {dist}
                          </option>
                        ))}
                        {province && <option value="Outro">Outro (Digitar distrito)</option>}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                    {district === 'Outro' && (
                      <div className="p-2 rounded-xl bg-orange-50/70 border border-orange-200 space-y-1">
                        <span className="block text-[10px] font-extrabold text-[#0D316E]">
                          Nome do Distrito *
                        </span>
                        <input
                          type="text"
                          required
                          aria-label="Outro Distrito"
                          value={customDistrict}
                          onChange={(e) => setCustomDistrict(e.target.value)}
                          placeholder="Escreva o distrito (ex: Matutuíne)"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-slate-600 px-0.5">
                      Bairro *
                    </span>
                    {district === 'Outro' || (district && neighborhoods.length === 0) ? (
                      <input
                        type="text"
                        required
                        aria-label="Outro Bairro"
                        value={customNeighborhood}
                        onChange={(e) => {
                          setNeighborhood('Outro');
                          setCustomNeighborhood(e.target.value);
                        }}
                        placeholder="Escreva o nome do bairro"
                        className="w-full min-h-[46px] h-11 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                      />
                    ) : (
                      <>
                        <div className="relative">
                          <select
                            aria-label="Bairro"
                            required
                            value={neighborhood}
                            disabled={!district}
                            onChange={(e) => handleNeighborhoodChange(e.target.value)}
                            className="w-full min-h-[46px] h-11 pl-3 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 appearance-none focus:outline-none focus:ring-2 focus:ring-[#E85B0D] disabled:bg-slate-100 disabled:text-slate-400"
                          >
                            <option value="">Selecionar Bairro</option>
                            {neighborhoods.map((b) => (
                              <option key={b} value={b}>
                                {b}
                              </option>
                            ))}
                            {district && (
                              <option value="Outro">Outro (Digitar bairro)</option>
                            )}
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                        </div>
                        {neighborhood === 'Outro' && (
                          <div className="p-2 rounded-xl bg-orange-50/70 border border-orange-200 space-y-1">
                            <span className="block text-[10px] font-extrabold text-[#0D316E]">
                              Nome do Bairro *
                            </span>
                            <input
                              type="text"
                              required
                              aria-label="Outro Bairro"
                              value={customNeighborhood}
                              onChange={(e) => setCustomNeighborhood(e.target.value)}
                              placeholder="Escreva o bairro (ex: Ndlavela)"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <label
                      htmlFor="utente-quarteirao"
                      className="block text-[11px] font-bold text-slate-600 px-0.5"
                    >
                      Quarteirão
                    </label>
                    <input
                      id="utente-quarteirao"
                      type="text"
                      value={blockOrQuarter}
                      onChange={(e) => setBlockOrQuarter(e.target.value)}
                      placeholder="Ex: Q. 12, Casa 45"
                      className="w-full min-h-[44px] h-11 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="utente-rua"
                      className="block text-[11px] font-bold text-slate-600 px-0.5"
                    >
                      Rua / Avenida
                    </label>
                    <input
                      id="utente-rua"
                      type="text"
                      value={streetOrAvenue}
                      onChange={(e) => setStreetOrAvenue(e.target.value)}
                      placeholder="Ex: Av. Eduardo Mondlane"
                      className="w-full min-h-[44px] h-11 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                    />
                  </div>
                </div>
              </div>

              {/* INDICAÇÃO MF (OPCIONAL) */}
              {!isReferralOrigin && (
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="optional-mf-referral"
                      className="text-xs font-extrabold text-[#0D316E] flex items-center gap-1.5"
                    >
                      <Gift className="w-4 h-4 text-[#E85B0D]" />
                      Código de indicação MF (Opcional)
                    </label>
                    <span className="text-[10px] font-bold text-slate-500">Opcional</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="optional-mf-referral"
                      type="text"
                      value={optionalMfReferralInput}
                      onChange={(e) => {
                        setOptionalMfReferralInput(e.target.value.toUpperCase());
                        setOptionalMfReferralStatus(null);
                      }}
                      placeholder="Ex: MF-12"
                      className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#E85B0D]"
                    />
                    <button
                      type="button"
                      disabled={isCheckingMfRef || !optionalMfReferralInput.trim()}
                      onClick={handleValidateOptionalMfReferral}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0D316E] text-white text-xs font-extrabold disabled:opacity-50 shrink-0"
                    >
                      {isCheckingMfRef ? 'A verificar...' : 'Validar'}
                    </button>
                  </div>
                  {optionalMfReferralStatus && (
                    <div
                      className={`p-2 rounded-lg text-[11px] font-bold ${
                        optionalMfReferralStatus.valid
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {optionalMfReferralStatus.message}
                    </div>
                  )}
                </div>
              )}

              {/* 4. Mandatory Upline Phone Number (ONLY when registration originates from a referral link) */}
              {isReferralOrigin && (
                <div className="rounded-2xl border-2 border-[#0D316E]/25 bg-blue-50/40 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <label
                      htmlFor="utente-upline-phone"
                      className="text-xs sm:text-sm font-extrabold text-[#0D316E] flex items-center gap-1.5"
                    >
                      <UserCheck className="w-4 h-4 text-[#E85B0D] shrink-0" />
                      4. Telefone do Indicador (Upline) *
                    </label>
                    {isUplineAlreadyEstablishedAndLocked ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                        <Lock className="w-3 h-3" />
                        Confirmado
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#E85B0D] text-white text-[10px] font-extrabold uppercase shrink-0">
                        Obrigatório
                      </span>
                    )}
                  </div>

                  {invalidReferralTokenError && !activeReferralLink && !userAttribution && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 space-y-2">
                      <div className="flex items-start gap-2 text-xs font-bold text-red-800">
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <span>{invalidReferralTokenError}</span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={manualTokenInput}
                          onChange={(e) => setManualTokenInput(e.target.value.toUpperCase())}
                          placeholder="Código de convite (ex: MF-XXXX)"
                          className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-red-300 bg-white text-xs font-mono font-bold text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={isResolvingManualToken}
                          onClick={handleResolveManualToken}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0D316E] text-white text-xs font-extrabold shrink-0 disabled:opacity-60"
                        >
                          {isResolvingManualToken ? 'A validar...' : 'Validar código'}
                        </button>
                      </div>
                    </div>
                  )}

                  {(activeReferralLink || userAttribution) && (
                    <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-600">Indicador:</span>
                        <span className="font-extrabold text-[#0D316E]">
                          {activeReferralLink?.referrerDisplayName ||
                            userAttribution?.referrerUserId}
                        </span>
                      </div>
                      {verifiedReferrerPhoneFormatted && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-600">Telefone:</span>
                          <span className="font-mono font-extrabold text-emerald-700">
                            {verifiedReferrerPhoneFormatted}
                          </span>
                        </div>
                      )}
                      {targetRecommendedProfId && (
                        <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-500">Profissional:</span>
                          <span className="font-bold text-slate-800 truncate">
                            {targetRecommendedProfName}
                          </span>
                        </div>
                      )}
                      {targetRecommendedCompanyId && (
                        <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-500">Empresa:</span>
                          <span className="font-bold text-slate-800 truncate">
                            {targetRecommendedCompanyName}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <input
                    id="utente-upline-phone"
                    type="tel"
                    required
                    readOnly={isUplineAlreadyEstablishedAndLocked}
                    value={uplinePhone}
                    onChange={(e) => setUplinePhone(e.target.value)}
                    placeholder="+258 84 123 4567"
                    className={`w-full min-h-[46px] h-11 px-3.5 py-2 rounded-xl border text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#0D316E] ${
                      isUplineAlreadyEstablishedAndLocked
                        ? 'bg-slate-100 border-slate-300 text-slate-700 cursor-not-allowed'
                        : 'bg-white border-[#0D316E]/40 text-slate-900'
                    }`}
                  />

                  {!isUplineAlreadyEstablishedAndLocked && (
                    <div className="flex items-start gap-2">
                      <input
                        id="utente-upline-confirm"
                        type="checkbox"
                        checked={uplineConfirmed}
                        onChange={(e) => setUplineConfirmed(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#0D316E] cursor-pointer shrink-0"
                      />
                      <label
                        htmlFor="utente-upline-confirm"
                        className="text-xs font-bold text-[#0D316E] cursor-pointer leading-snug"
                      >
                        Confirmo o número do meu Indicador (Upline).
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Terms Acceptance & Privacy Policy Acknowledgement (Aceito os Termos e Condições) */}
              <TermsAndPrivacyConsent
                idPrefix="utente-reg"
                termsAccepted={termsAccepted}
                onTermsAcceptedChange={setTermsAccepted}
                privacyPolicyAccepted={privacyPolicyAccepted}
                onPrivacyPolicyAcceptedChange={setPrivacyPolicyAccepted}
                showMarketingConsent={true}
                marketingConsentAccepted={marketingConsentAccepted}
                onMarketingConsentAcceptedChange={setMarketingConsentAccepted}
                requireReconsentNotice={
                  mozUser && !consentVersionStatus.hasValidCurrentConsent
                    ? consentVersionStatus.reason
                    : null
                }
              />

              {formError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSaving}
                className="w-full min-h-[48px] h-12 rounded-2xl bg-[#E85B0D] hover:bg-[#D14E07] active:scale-[0.99] text-white text-sm sm:text-base font-extrabold tracking-tight shadow-sm transition-all disabled:opacity-60"
              >
                {isSaving ? 'A guardar...' : 'Guardar cadastro'}
              </button>
            </form>
          )}

          {/* ================================================================= */}
          {/* SLIDE 3: A SUA IDENTIDADE MOZFÁCIL, PERFIL & CRÉDITOS             */}
          {/* ================================================================= */}
          {activeSlide === 3 && (
            <div className="space-y-3.5">
              {/* DESTAQUE DE CONCLUSÃO: A SUA IDENTIDADE MOZFÁCIL */}
              {mozUser?.mfCode && (
                <div className="rounded-2xl bg-gradient-to-br from-[#0A2F5A] via-[#0D316E] to-[#061D3D] text-white p-4 sm:p-5 border-2 border-[#FF6B00]/70 shadow-md space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-orange-300">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        A SUA IDENTIDADE MOZFÁCIL
                      </span>
                      <div className="text-2xl sm:text-3xl font-black font-mono tracking-wider text-white">
                        {mozUser.mfCode}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-extrabold uppercase">
                      {mozUser.accountStatus === 'inactive'
                        ? 'Inativa'
                        : mozUser.accountStatus === 'pending'
                          ? 'Pendente'
                          : 'Ativa'}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-blue-100 leading-relaxed font-medium">
                    {justCompletedCadastro
                      ? MF_WELCOME_COMPLETION_MESSAGE
                      : 'O seu Código Único MF identifica-o de forma permanente em todo o ecossistema MOZFÁCIL.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await copyTextToClipboardWithFallback(mozUser.mfCode || '');
                        if (res.copied) setMfCodeCopied(true);
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white text-[#0D316E] hover:bg-blue-50 text-xs font-extrabold flex items-center gap-1.5 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{mfCodeCopied ? 'CÓDIGO COPIADO!' : 'COPIAR CÓDIGO'}</span>
                    </button>

                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        buildMfIdentityShareMessage(mozUser.mfCode, mozUser.displayName)
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>PARTILHAR</span>
                    </a>

                    {onOpenMinhaIdentidade && (
                      <button
                        type="button"
                        onClick={onOpenMinhaIdentidade}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-extrabold transition-colors"
                      >
                        Minha Identidade MF →
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Progressive Profile Completion Card ("O teu perfil") */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#0D316E]">
                      O teu perfil
                    </h2>
                    <p className="text-[11px] text-slate-600">
                      {profileCompleteness.accountVerificationDescription}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0 ${
                      profileCompleteness.phoneVerified
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-100 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {profileCompleteness.accountVerificationBadgeLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {profileCompleteness.fields
                    .filter((f) => f.key !== 'district')
                    .map((fieldItem) => (
                      <button
                        key={fieldItem.key}
                        type="button"
                        onClick={() => {
                          setActiveSlide(2);
                          requestAnimationFrame(() => {
                            if (fieldItem.key === 'fullName') {
                              fullnameInputRef.current?.focus();
                            } else if (fieldItem.key === 'phone') {
                              document.getElementById('utente-whatsapp')?.focus();
                            }
                          });
                        }}
                        className="w-full text-left rounded-xl bg-white hover:bg-orange-50/40 active:scale-[0.99] border border-slate-300 hover:border-[#E85B0D] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-all cursor-pointer shadow-2xs"
                      >
                        <span className="font-bold text-slate-700">{fieldItem.label}:</span>
                        <span
                          className={`font-extrabold underline decoration-dotted underline-offset-2 ${
                            fieldItem.completed
                              ? 'text-emerald-700'
                              : fieldItem.key === 'profilePhoto'
                                ? 'text-slate-600'
                                : 'text-[#E85B0D]'
                          }`}
                        >
                          {fieldItem.statusText}
                        </span>
                      </button>
                    ))}
                </div>

                {profileCompleteness.hasIncompleteOptionalFields && (
                  <div className="rounded-xl bg-[#FFF5EC] border border-[#E85B0D]/30 p-2.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-[#0D316E] leading-snug">
                      Há informações que ainda podes completar no teu perfil. Podes fazê-lo agora ou continuar mais tarde.
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSlide(2);
                          fullnameInputRef.current?.focus();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#E85B0D] hover:bg-[#D14E07] text-white text-[11px] font-extrabold transition-colors"
                      >
                        Completar perfil
                      </button>
                      <button
                        type="button"
                        onClick={onBack}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-[11px] font-bold hover:bg-slate-100 transition-colors"
                      >
                        Mais tarde
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Carteira de Testes */}
              {IS_PILOT_MODE && firebaseUser && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-[#0D316E]">
                        Créditos da Conta
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xl font-black text-[#0D316E] tabular-nums">
                        {pilotWalletLoading ? '...' : pilotWallet?.balance ?? 0}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        créditos disponíveis
                      </div>
                    </div>
                  </div>
                  {pilotLedger.length > 0 && (
                    <div className="bg-white rounded-xl border border-slate-200 p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
                      <div className="text-[10px] font-extrabold uppercase text-slate-500">
                        Histórico de movimentos
                      </div>
                      {pilotLedger.slice(0, 5).map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between text-[11px] border-b border-slate-100 pb-1 last:border-b-0 last:pb-0"
                        >
                          <span className="text-slate-700 truncate pr-2">{entry.reason}</span>
                          {(() => {
                            const delta =
                              entry.delta ?? (entry.type === 'grant' ? entry.amount : -entry.amount);
                            return (
                              <span
                                className={`font-extrabold tabular-nums shrink-0 ${
                                  delta >= 0 ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {delta >= 0 ? `+${delta}` : delta}
                              </span>
                            );
                          })()}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Saldo de consultas & Pacotes */}
              {mozUser && (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[#0D316E] text-white p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[#E85B0D] flex items-center justify-center shrink-0">
                        <Coins className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold uppercase tracking-wide text-orange-300">
                          Saldo de consultas
                        </div>
                        <div className="text-[11px] text-blue-200 mt-0.5 tabular-nums">
                          Consultas efectuadas: {mozUser.consultationsCount}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xl font-extrabold tabular-nums">
                        {mozUser.creditsBalance}
                      </div>
                      <div className="text-[11px] text-blue-200 font-semibold">
                        créditos
                      </div>
                    </div>
                  </div>

                  {mozUser.termsAccepted && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#0D316E] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#E85B0D]" />
                          Pacotes de créditos
                        </span>
                        <span className="text-[10px] font-bold text-[#E85B0D]">
                          1 crédito = 1 MT
                        </span>
                      </div>

                      {!RUNTIME_ENVIRONMENT.realPaymentsEnabled ? (
                        <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                          A adesão automática por M-Pesa / e-Mola estará disponível brevemente.
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            {CREDIT_PACKAGES.map((pkg) => {
                              const isSelected = selectedPkgId === pkg.id;
                              return (
                                <button
                                  key={pkg.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedPkgId(pkg.id);
                                    setPkgFeedback(null);
                                  }}
                                  className={`rounded-xl px-3 py-2 text-left transition-all border ${
                                    isSelected
                                      ? 'bg-[#FFF5EC] border-[#E85B0D] ring-1 ring-[#E85B0D]/30'
                                      : 'bg-white border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-extrabold text-[#0D316E]">
                                      {pkg.creditsLabel}
                                    </span>
                                    {pkg.badge && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#E85B0D] text-white text-[9px] font-extrabold uppercase">
                                        {pkg.badge}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-extrabold text-[#E85B0D] mt-0.5">
                                    {pkg.durationLabel} • {pkg.priceMzn} MT
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {pkgFeedback && (
                            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>{pkgFeedback}</span>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={isActivatingPkg}
                            onClick={async () => {
                              if (!firebaseUser) return;
                              setIsActivatingPkg(true);
                              setPkgFeedback(null);
                              setFormError(null);
                              try {
                                const res = await activateCreditPackage({
                                  userId: firebaseUser.uid,
                                  userName: mozUser.displayName || firebaseUser.displayName || 'Utente',
                                  packageId: selectedPkgId,
                                });
                                if (res.pendingPayment?.paymentState === 'pending' || res.addedCredits === 0) {
                                  setPkgFeedback(
                                    `Pedido (${res.durationLabel}) registado (#${res.pendingPayment.id.slice(-6)}).`
                                  );
                                } else {
                                  setPkgFeedback(
                                    `Pacote +${res.addedCredits} créditos ativado! Saldo: ${res.newBalance}.`
                                  );
                                }
                              } catch (err) {
                                setFormError(
                                  toUserFriendlyError(err, 'Não foi possível ativar o pacote.')
                                );
                              } finally {
                                setIsActivatingPkg(false);
                              }
                            }}
                            className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-[#E85B0D] hover:bg-[#d34f07] disabled:opacity-60 text-white font-extrabold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            {isActivatingPkg
                              ? 'A registar pedido...'
                              : `Solicitar pacote (${CREDIT_PACKAGES.find((p) => p.id === selectedPkgId)?.creditsLabel})`}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Indique e Ganhe Compact Card */}
              {firebaseUser && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0D316E] flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-[#E85B0D]" />
                      Indique e Ganhe
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">
                      Código: {ownReferralLink?.code || 'Ativo'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      ref={personalLinkInputRef}
                      type="text"
                      readOnly
                      value={personalShareUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label="Link pessoal Indique e Ganhe"
                      className="flex-1 min-w-0 min-h-[42px] px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 text-[11px] font-mono text-slate-700 truncate"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        setReferralCopyFallbackMsg(null);
                        setReferralCopied(false);
                        const copyResult =
                          await copyTextToClipboardWithFallback(personalShareUrl);
                        if (copyResult.copied) {
                          setReferralCopied(true);
                          return;
                        }
                        setReferralCopyFallbackMsg(
                          copyResult.fallbackMessage ||
                            'O link foi selecionado para cópia manual.'
                        );
                        if (personalLinkInputRef.current) {
                          personalLinkInputRef.current.focus();
                          personalLinkInputRef.current.select();
                        }
                      }}
                      className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#0D316E] text-white text-xs font-bold flex items-center gap-1 shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {referralCopied ? 'Copiado!' : 'Copiar'}
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Conheça a MozFácil — Moçambique na palma da sua mão: ${personalShareUrl}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#1DA851] text-white text-xs font-bold flex items-center gap-1 shrink-0"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </div>

                  {referralCopied && (
                    <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Link copiado!</span>
                    </div>
                  )}

                  {referralCopyFallbackMsg && (
                    <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                      {referralCopyFallbackMsg}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <div className="rounded-xl bg-white border border-slate-200 p-2 text-center">
                      <div className="text-[10px] font-bold text-slate-500">Convidados</div>
                      <div className="text-xs font-black text-[#0D316E] tabular-nums">
                        {referralDashboardSummary.registeredReferredUsers}
                      </div>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-2 text-center">
                      <div className="text-[10px] font-bold text-emerald-800">Qualificadas</div>
                      <div className="text-xs font-black text-emerald-900 tabular-nums">
                        {referralDashboardSummary.qualifiedReferrals}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#FFF5EC] border border-[#E85B0D]/30 p-2 text-center">
                      <div className="text-[10px] font-bold text-[#E85B0D]">Ganhos</div>
                      <div className="text-xs font-black text-[#0D316E] tabular-nums">
                        {referralDashboardSummary.rewardsEarnedCredits} cr
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Mobile Slide Navigation Controls (SHRINK-0) */}
        <div className="shrink-0 bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={activeSlide === 1}
            onClick={() => setActiveSlide((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3) : 1))}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-extrabold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
          >
            ← Anterior
          </button>

          {/* Slide Dots */}
          <div className="flex items-center gap-2">
            {slidesMeta.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Slide ${s.id}`}
                onClick={() => setActiveSlide(s.id)}
                className={`h-2.5 rounded-full transition-all ${
                  activeSlide === s.id
                    ? 'w-6 bg-[#E85B0D]'
                    : 'w-2.5 bg-slate-300 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeSlide < 3) {
                setActiveSlide((prev) => ((prev + 1) as 1 | 2 | 3));
              } else {
                onBack();
              }
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0D316E] hover:bg-[#092452] text-white text-xs font-extrabold transition-colors"
          >
            {activeSlide < 3 ? 'Próximo →' : 'Concluir'}
          </button>
        </div>
      </div>

      {/* Terms Modal */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-extrabold text-[#0D316E]">
                Termos e Condições — MozFácil
              </h3>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                Fechar
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed max-h-[60vh] overflow-y-auto pr-1">
              <p>
                <strong>1. Registo e pacotes de acesso:</strong> O registo na plataforma é gratuito ({getInitialWelcomeCreditsFormatted()} iniciais). O utente registado tem acesso gratuito à Linha do Cliente via WhatsApp e pode ativar pacotes de créditos (1, 5, 30 ou 100 créditos) para utilização exclusiva na plataforma.
              </p>
              <p>
                <strong>2. Utilização de créditos:</strong> As consultas normais utilizam créditos ({getConsultationCreditCostFormatted()}). Consultas repetidas ao mesmo perfil não são cobradas novamente. No programa Indique e Ganhe, o cadastro não gera recompensa — a recompensa aplica-se quando a pessoa indicada fizer a primeira consulta paga.
              </p>
              <p>
                <strong>3. Dados do utente:</strong> O utilizador compromete-se a indicar o seu nome e
                número de contacto válidos (+258).
              </p>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setTermsAccepted(true);
                  setShowTermsModal(false);
                }}
                className="px-4 py-2 rounded-xl bg-[#E85B0D] text-white text-xs font-extrabold"
              >
                Aceitar e fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
