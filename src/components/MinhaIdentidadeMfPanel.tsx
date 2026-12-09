import React, { useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  User as FirebaseUser,
  linkWithPhoneNumber,
  unlink,
} from 'firebase/auth';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  ChevronDown,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  Lock,
  MapPin,
  Phone,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Users,
  AlertCircle,
  QrCode,
} from 'lucide-react';
import { auth, formatFirebasePhoneAuthError, toUserFriendlyError } from '../firebase';
import { MozUser } from '../types/mozfacil';
import {
  COUNTRY_DIAL_CODES,
  MfAssociatedActivityItem,
  MfPrivateIdentityDetails,
  TRUSTED_CONTACT_RELATIONSHIPS,
} from '../types/mfIdentity';
import {
  getDistrictsByProvince,
  getNeighborhoodsByDistrict,
  getProvinces,
} from '../data/mozambiqueLocations';
import {
  buildMfIdentityShareMessage,
  maskPhoneForPrivacy,
  normalizePhoneFlexible,
} from '../utils/mfIdentityValidation';
import { copyTextToClipboardWithFallback } from '../utils/referralValidation';
import ProfileShareQrModal from './ProfileShareQrModal';
import {
  changePrimaryPhonePreservingMf,
  checkPhoneAlreadyRegistered,
  confirmTrustedContactOtpExplicit,
  loadMfAssociatedActivities,
  loadPrivateIdentityDetails,
  requestTrustedContactOtpExplicit,
  toggleSafetySharingAutoPreferenceInDb,
  updateMinhaIdentidadeProfile,
} from '../services/mfIdentityService';

interface MinhaIdentidadeMfPanelProps {
  firebaseUser: FirebaseUser | null;
  mozUser: MozUser | null;
  onUserUpdated: (updated: MozUser) => void;
  onNavigateCadastroGeral: () => void;
  onBack: () => void;
}

function formatMozDate(raw: unknown): string {
  if (!raw) return '—';
  try {
    if (typeof raw === 'object' && raw !== null && 'seconds' in raw) {
      const secs = Number((raw as { seconds: number }).seconds);
      if (Number.isFinite(secs) && secs > 0) {
        return new Date(secs * 1000).toLocaleDateString('pt-MZ', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        });
      }
    }
    if (typeof raw === 'string') {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('pt-MZ', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        });
      }
    }
  } catch {
    // Ignore formatting fallback
  }
  return '—';
}

export const MinhaIdentidadeMfPanel: React.FC<MinhaIdentidadeMfPanelProps> = ({
  firebaseUser,
  mozUser,
  onUserUpdated,
  onNavigateCadastroGeral,
  onBack,
}) => {
  const activeUid = auth.currentUser?.uid || firebaseUser?.uid || mozUser?.id || '';

  const [privateDetails, setPrivateDetails] = useState<MfPrivateIdentityDetails | null>(null);
  const [activities, setActivities] = useState<MfAssociatedActivityItem[]>([]);
  const [isLoadingPrivate, setIsLoadingPrivate] = useState(true);
  const [isLoadingActivities, setIsLoadingActivities] = useState(true);

  const [mfCopied, setMfCopied] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showFullTrustedPhone, setShowFullTrustedPhone] = useState(false);

  // Edit profile (Name, Trusted Contact, Residential Address)
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editFullName, setEditFullName] = useState(mozUser?.displayName || '');
  const [editProvince, setEditProvince] = useState(mozUser?.province || '');
  const [editDistrict, setEditDistrict] = useState(mozUser?.district || '');
  const [editCustomDistrict, setEditCustomDistrict] = useState('');
  const [editNeighborhood, setEditNeighborhood] = useState(mozUser?.neighborhood || '');
  const [editCustomNeighborhood, setEditCustomNeighborhood] = useState('');
  const [editBlock, setEditBlock] = useState(mozUser?.blockOrQuarter || '');
  const [editStreet, setEditStreet] = useState(mozUser?.streetOrAvenue || '');
  const [editTrustedName, setEditTrustedName] = useState('');
  const [editTrustedCountry, setEditTrustedCountry] = useState('+258');
  const [editTrustedPhone, setEditTrustedPhone] = useState('+258 ');
  const [editTrustedRel, setEditTrustedRel] = useState<string>(TRUSTED_CONTACT_RELATIONSHIPS[0]);
  const [editSafetyAutoShare, setEditSafetyAutoShare] = useState<boolean>(
    Boolean(mozUser?.safetySharingAutoEnabled)
  );
  const [isTogglingAutoShare, setIsTogglingAutoShare] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Primary phone change flow (OTP verified, preserves exact same Código MF)
  const [showChangePrimaryPhone, setShowChangePrimaryPhone] = useState(false);
  const [newPrimaryCountry, setNewPrimaryCountry] = useState('+258');
  const [newPrimaryPhone, setNewPrimaryPhone] = useState('+258 ');
  const [primaryOtpStep, setPrimaryOtpStep] = useState<'idle' | 'sending' | 'code_sent' | 'verifying'>('idle');
  const [primaryOtpCode, setPrimaryOtpCode] = useState('');
  const [primaryOtpMessage, setPrimaryOtpMessage] = useState<string | null>(null);
  const [primaryOtpError, setPrimaryOtpError] = useState<string | null>(null);
  const primaryConfirmRef = useRef<ConfirmationResult | null>(null);
  const primaryRecaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const primaryRecaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  // Explicit-only Trusted Contact OTP flow
  const [trustedOtpStep, setTrustedOtpStep] = useState<'idle' | 'sending' | 'code_sent' | 'verifying'>('idle');
  const [trustedOtpCode, setTrustedOtpCode] = useState('');
  const [trustedOtpMessage, setTrustedOtpMessage] = useState<string | null>(null);
  const [trustedOtpError, setTrustedOtpError] = useState<string | null>(null);
  const trustedConfirmRef = useRef<ConfirmationResult | null>(null);
  const trustedRecaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const trustedRecaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const populateEditForm = (userObj: MozUser | null, privObj: MfPrivateIdentityDetails | null) => {
    setEditFullName(userObj?.displayName || '');
    const prov = privObj?.residentialAddress?.province || userObj?.province || '';
    const dist = privObj?.residentialAddress?.district || userObj?.district || '';
    const neigh = privObj?.residentialAddress?.neighborhood || userObj?.neighborhood || '';
    setEditProvince(prov);

    const availD = prov ? getDistrictsByProvince(prov) : [];
    if (dist && !availD.includes(dist)) {
      setEditDistrict('Outro');
      setEditCustomDistrict(dist);
    } else {
      setEditDistrict(dist);
      setEditCustomDistrict('');
    }

    const availN = prov && dist ? getNeighborhoodsByDistrict(prov, dist) : [];
    if (neigh && !availN.includes(neigh)) {
      setEditNeighborhood('Outro');
      setEditCustomNeighborhood(neigh);
    } else {
      setEditNeighborhood(neigh);
      setEditCustomNeighborhood('');
    }

    setEditBlock(privObj?.residentialAddress?.blockOrQuarter || userObj?.blockOrQuarter || '');
    setEditStreet(privObj?.residentialAddress?.streetOrAvenue || userObj?.streetOrAvenue || '');
    setEditTrustedName(privObj?.trustedContact?.name || '');
    setEditTrustedCountry(privObj?.trustedContact?.phoneCountryCode || '+258');
    setEditTrustedPhone(privObj?.trustedContact?.phoneE164 || '+258 ');
    setEditTrustedRel(privObj?.trustedContact?.relationship || TRUSTED_CONTACT_RELATIONSHIPS[0]);
    setEditSafetyAutoShare(Boolean(userObj?.safetySharingAutoEnabled));
  };

  useEffect(() => {
    if (!activeUid) {
      setIsLoadingPrivate(false);
      setIsLoadingActivities(false);
      return;
    }
    let mounted = true;
    setIsLoadingPrivate(true);
    loadPrivateIdentityDetails(activeUid)
      .then((res) => {
        if (!mounted) return;
        setPrivateDetails(res);
        populateEditForm(mozUser, res);
      })
      .finally(() => {
        if (mounted) setIsLoadingPrivate(false);
      });

    setIsLoadingActivities(true);
    loadMfAssociatedActivities(activeUid)
      .then((list) => {
        if (!mounted) return;
        setActivities(list);
      })
      .finally(() => {
        if (mounted) setIsLoadingActivities(false);
      });

    return () => {
      mounted = false;
    };
  }, [activeUid, mozUser?.mfCode]);

  useEffect(() => {
    return () => {
      if (primaryRecaptchaRef.current) {
        try {
          primaryRecaptchaRef.current.clear();
        } catch {
          // Ignore cleanup
        }
      }
      if (trustedRecaptchaRef.current) {
        try {
          trustedRecaptchaRef.current.clear();
        } catch {
          // Ignore cleanup
        }
      }
    };
  }, []);

  const provinces = getProvinces();
  const districts = editProvince ? getDistrictsByProvince(editProvince) : [];
  const effectiveDistrict = editDistrict === 'Outro' ? editCustomDistrict.trim() : editDistrict;
  const neighborhoods =
    editProvince && effectiveDistrict ? getNeighborhoodsByDistrict(editProvince, effectiveDistrict) : [];

  const handleSaveProfileEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUid) return;
    setProfileError(null);
    setProfileFeedback(null);

    const finalDist = editDistrict === 'Outro' ? editCustomDistrict.trim() : editDistrict.trim();
    const finalNeigh =
      editNeighborhood === 'Outro' ? editCustomNeighborhood.trim() : editNeighborhood.trim();

    if (!editFullName.trim() || editFullName.trim().length < 2) {
      setProfileError('Indique o seu nome completo.');
      return;
    }
    if (!editProvince || !finalDist || !finalNeigh) {
      setProfileError('Preencha Província, Distrito e Bairro.');
      return;
    }
    if (!editTrustedName.trim() || !editTrustedRel.trim()) {
      setProfileError('Indique o nome completo e grau de parentesco da Pessoa de Confiança.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await updateMinhaIdentidadeProfile({
        uid: activeUid,
        fullName: editFullName.trim(),
        province: editProvince,
        district: finalDist,
        neighborhood: finalNeigh,
        blockOrQuarter: editBlock.trim(),
        streetOrAvenue: editStreet.trim(),
        trustedContactName: editTrustedName.trim(),
        trustedContactPhoneRaw: editTrustedPhone,
        trustedContactCountryCode: editTrustedCountry,
        trustedContactRelationship: editTrustedRel,
        safetySharingAutoEnabled: editSafetyAutoShare,
      });
      onUserUpdated(res.user);
      setPrivateDetails(res.privateDetails);
      setIsEditingProfile(false);
      setProfileFeedback('Dados atualizados mantendo o seu Código Único MF inalterado.');
    } catch (err) {
      setProfileError(toUserFriendlyError(err, 'Erro ao atualizar a sua identidade.'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Primary Phone Change (OTP verified -> updates index, preserves Código MF)
  const handleSendPrimaryChangeOtp = async () => {
    setPrimaryOtpError(null);
    setPrimaryOtpMessage(null);
    const check = normalizePhoneFlexible(newPrimaryPhone, newPrimaryCountry);
    if (!check.valid) {
      setPrimaryOtpError(check.error || 'Número inválido.');
      return;
    }

    const dup = await checkPhoneAlreadyRegistered(check.e164, check.countryCode, activeUid);
    if (dup.belongsToDifferentUser) {
      setPrimaryOtpError('Este número já pertence a outra conta MOZFÁCIL.');
      return;
    }

    const currentAuthUser = auth.currentUser;
    if (!currentAuthUser) {
      setPrimaryOtpError('Inicie sessão antes de alterar o seu contacto principal.');
      return;
    }

    setPrimaryOtpStep('sending');
    try {
      if (
        currentAuthUser.providerData.some((p) => p.providerId === 'phone') &&
        currentAuthUser.phoneNumber !== check.e164
      ) {
        try {
          await unlink(currentAuthUser, 'phone');
        } catch {
          // Proceed
        }
      }
      if (primaryRecaptchaRef.current) {
        try {
          primaryRecaptchaRef.current.clear();
        } catch {
          // Ignore
        }
      }
      if (primaryRecaptchaContainerRef.current) {
        primaryRecaptchaContainerRef.current.innerHTML = '';
        primaryRecaptchaRef.current = new RecaptchaVerifier(
          auth,
          primaryRecaptchaContainerRef.current,
          { size: 'invisible' }
        );
      }
      if (!primaryRecaptchaRef.current) {
        throw new Error('Verificador de segurança indisponível.');
      }

      const confirmation = await linkWithPhoneNumber(
        currentAuthUser,
        check.e164,
        primaryRecaptchaRef.current
      );
      primaryConfirmRef.current = confirmation;
      setPrimaryOtpCode('');
      setPrimaryOtpStep('code_sent');
      setPrimaryOtpMessage(`Código OTP enviado para ${check.formattedDisplay}.`);
    } catch (err) {
      const formatted = formatFirebasePhoneAuthError(err);
      setPrimaryOtpStep('idle');
      setPrimaryOtpError(formatted.userMessage);
    }
  };

  const handleConfirmPrimaryChangeOtp = async () => {
    setPrimaryOtpError(null);
    const clean = primaryOtpCode.replace(/\D/g, '').trim();
    if (!/^\d{6}$/.test(clean) || !primaryConfirmRef.current) {
      setPrimaryOtpError('Introduza o código de 6 dígitos enviado por SMS.');
      return;
    }
    setPrimaryOtpStep('verifying');
    try {
      await primaryConfirmRef.current.confirm(clean);
      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true);
      }
      const updated = await changePrimaryPhonePreservingMf({
        uid: activeUid,
        newPhoneRaw: newPrimaryPhone,
        newCountryCode: newPrimaryCountry,
      });
      onUserUpdated(updated.user);
      if (updated.privateDetails) {
        setPrivateDetails(updated.privateDetails);
      }
      setShowChangePrimaryPhone(false);
      setPrimaryOtpStep('idle');
      setProfileFeedback(
        `Contacto principal atualizado para ${updated.user.whatsapp} mantendo o Código MF ${updated.user.mfCode || 'ativo'}.`
      );
    } catch (err) {
      setPrimaryOtpStep('code_sent');
      setPrimaryOtpError(toUserFriendlyError(err, 'Falha na confirmação do novo número.'));
    }
  };

  // Explicit-only Trusted Contact OTP inside Minha Identidade MF
  const handleExplicitTrustedOtpSend = async () => {
    setTrustedOtpError(null);
    setTrustedOtpMessage(null);
    const phoneRaw = privateDetails?.trustedContact?.phoneE164 || '';
    const country = privateDetails?.trustedContact?.phoneCountryCode || '+258';
    const primaryE164 = mozUser?.whatsapp || mozUser?.phone || '';

    setTrustedOtpStep('sending');
    const res = await requestTrustedContactOtpExplicit({
      explicitButtonClicked: true,
      trustedPhoneRaw: phoneRaw,
      trustedCountryCode: country,
      primaryPhoneE164: primaryE164,
      recaptchaContainer: trustedRecaptchaContainerRef.current,
    });
    if (!res.success || !res.confirmationResult) {
      setTrustedOtpStep('idle');
      setTrustedOtpError(res.message);
      return;
    }
    trustedConfirmRef.current = res.confirmationResult;
    trustedRecaptchaRef.current = res.recaptchaVerifier;
    setTrustedOtpCode('');
    setTrustedOtpStep('code_sent');
    setTrustedOtpMessage(res.message);
  };

  const handleConfirmTrustedOtp = async () => {
    if (!activeUid) return;
    setTrustedOtpError(null);
    const expectedPhone = privateDetails?.trustedContact?.phoneE164 || '';
    setTrustedOtpStep('verifying');
    const res = await confirmTrustedContactOtpExplicit({
      uid: activeUid,
      code: trustedOtpCode,
      expectedPhoneE164: expectedPhone,
      confirmationResult: trustedConfirmRef.current,
    });
    if (!res.success) {
      setTrustedOtpStep('code_sent');
      setTrustedOtpError(res.message);
      return;
    }
    const freshPriv = await loadPrivateIdentityDetails(activeUid);
    if (freshPriv) setPrivateDetails(freshPriv);
    setTrustedOtpStep('idle');
    setTrustedOtpMessage(res.message);
  };

  if (!firebaseUser && !mozUser) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4">
        <BadgeCheck className="w-10 h-10 text-[#0A2F5A] mx-auto" />
        <div className="space-y-1">
          <h1 className="text-lg font-black text-[#0A2F5A]">Minha Identidade MOZFÁCIL</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Inicie sessão ou conclua o Cadastro Geral para aceder ao seu Código Único MF.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onNavigateCadastroGeral}
            className="px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold"
          >
            Fazer Cadastro Geral / Entrar
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold"
          >
            Voltar
          </button>
        </div>
      </div>
    );
  }

  const mfCode = mozUser?.mfCode || '';
  const accountStatusLabel =
    mozUser?.accountStatus === 'inactive'
      ? 'Inativa'
      : mozUser?.accountStatus === 'pending' || !mfCode
        ? 'Pendente de confirmação'
        : 'Ativa';
  const trustedContact = privateDetails?.trustedContact;
  const trustedConfirmed = trustedContact?.status === 'confirmed';

  return (
    <div className="max-w-3xl mx-auto w-full space-y-4 pb-8">
      <div ref={primaryRecaptchaContainerRef} id="mf-change-phone-recaptcha" aria-hidden="true" />
      <div ref={trustedRecaptchaContainerRef} id="mf-trusted-panel-recaptcha" aria-hidden="true" />

      {/* Top Header Bar */}
      <div className="bg-[#0A2F5A] text-white rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 shadow-sm">
        <div className="min-w-0">
          <span className="text-[10px] font-black uppercase tracking-wider text-orange-300">
            Identidade Digital Nacional
          </span>
          <h1 className="text-base sm:text-xl font-black tracking-tight truncate">
            Minha Identidade MOZFÁCIL
          </h1>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>
      </div>

      {profileFeedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{profileFeedback}</span>
        </div>
      )}

      {profileError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{profileError}</span>
        </div>
      )}

      {/* 1. IDENTIFICAÇÃO & CÓDIGO MF */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-[#FF6B00]">
              1. Identificação
            </span>
            <h2 className="text-lg sm:text-xl font-black text-[#0A2F5A]">
              {mozUser?.displayName || firebaseUser?.displayName || 'Utente MOZFÁCIL'}
            </h2>
          </div>

          <span
            className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
              accountStatusLabel === 'Ativa'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : accountStatusLabel === 'Inativa'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
            }`}
          >
            Estado: {accountStatusLabel}
          </span>
        </div>

        {mfCode ? (
          <div className="rounded-2xl bg-gradient-to-br from-[#0A2F5A] to-[#061D3D] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#FF6B00]/50">
            <div>
              <span className="block text-[10px] font-black uppercase tracking-wider text-orange-300">
                Código Único Permanente (BI Interno MOZFÁCIL)
              </span>
              <div className="text-3xl font-black font-mono tracking-wider mt-0.5">
                {mfCode}
              </div>
              <span className="block text-[11px] text-blue-200 mt-1">
                Emitido em: {formatMozDate(mozUser?.mfIssuedAt || mozUser?.createdAt)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await copyTextToClipboardWithFallback(mfCode);
                  if (res.copied) setMfCopied(true);
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white text-[#0A2F5A] hover:bg-blue-50 text-xs font-extrabold flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{mfCopied ? 'COPIADO!' : 'COPIAR CÓDIGO'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white text-[#0A2F5A] hover:bg-blue-50 text-xs font-extrabold flex items-center gap-1.5"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>GERAR QR CODE</span>
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  buildMfIdentityShareMessage(mfCode, mozUser?.displayName)
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>PARTILHAR</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="text-xs text-amber-950 space-y-1">
              <p className="font-extrabold">O seu Código Único MF ainda não foi emitido.</p>
              <p>
                Conclua o Cadastro Geral e confirme o seu contacto principal para receber o seu identificador permanente.
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateCadastroGeral}
              className="px-4 py-2 rounded-xl bg-[#FF6B00] text-white text-xs font-extrabold shrink-0"
            >
              Concluir Cadastro Geral
            </button>
          </div>
        )}
      </section>

      {/* 2. CONTACTO PRINCIPAL */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Phone className="w-4 h-4 text-[#FF6B00]" />
            <h2 className="text-sm font-black text-[#0A2F5A]">2. Contacto Principal</h2>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold ${
              mozUser?.phoneVerified || mozUser?.primaryPhoneStatus === 'confirmed'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-900 border border-amber-200'
            }`}
          >
            {mozUser?.phoneVerified || mozUser?.primaryPhoneStatus === 'confirmed'
              ? 'Confirmado'
              : 'Pendente de confirmação'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 rounded-xl p-3 border border-slate-200">
          <div>
            <span className="block text-[11px] text-slate-500 font-bold">Número registado</span>
            <span className="text-sm font-mono font-extrabold text-[#0A2F5A]">
              {mozUser?.whatsapp || mozUser?.phone || firebaseUser?.phoneNumber || 'Não definido'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowChangePrimaryPhone((prev) => !prev)}
            className="px-3.5 py-2 rounded-xl border border-[#0A2F5A] text-[#0A2F5A] hover:bg-blue-50 text-xs font-extrabold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{showChangePrimaryPhone ? 'Cancelar alteração' : 'Alterar número principal'}</span>
          </button>
        </div>

        {showChangePrimaryPhone && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-3">
            <p className="text-xs text-[#0A2F5A] font-semibold">
              O seu Código MF ({mfCode || 'permanente'}) nunca será alterado ao atualizar o número de telefone via confirmação OTP.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                aria-label="Indicativo do novo número"
                value={newPrimaryCountry}
                onChange={(e) => setNewPrimaryCountry(e.target.value)}
                className="min-h-[42px] px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0A2F5A]"
              >
                {COUNTRY_DIAL_CODES.map((c) => (
                  <option key={c.iso2} value={c.dialCode}>
                    {c.countryName} ({c.dialCode})
                  </option>
                ))}
              </select>
              <input
                type="tel"
                value={newPrimaryPhone}
                onChange={(e) => setNewPrimaryPhone(e.target.value)}
                placeholder="+258 84 123 4567"
                className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold"
              />
              <button
                type="button"
                disabled={primaryOtpStep === 'sending'}
                onClick={handleSendPrimaryChangeOtp}
                className="min-h-[42px] px-4 rounded-xl bg-[#FF6B00] text-white text-xs font-extrabold disabled:opacity-60"
              >
                {primaryOtpStep === 'sending' ? 'A enviar...' : 'Enviar código OTP'}
              </button>
            </div>

            {(primaryOtpStep === 'code_sent' || primaryOtpStep === 'verifying') && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={primaryOtpCode}
                  onChange={(e) => setPrimaryOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Código OTP de 6 dígitos"
                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest"
                />
                <button
                  type="button"
                  disabled={primaryOtpStep === 'verifying'}
                  onClick={handleConfirmPrimaryChangeOtp}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-extrabold"
                >
                  {primaryOtpStep === 'verifying' ? 'A guardar...' : 'Confirmar e atualizar'}
                </button>
              </div>
            )}

            {primaryOtpMessage && (
              <p className="text-xs font-bold text-emerald-700">{primaryOtpMessage}</p>
            )}
            {primaryOtpError && (
              <p className="text-xs font-bold text-red-700">{primaryOtpError}</p>
            )}
          </div>
        )}
      </section>

      {/* 3 & 4. PESSOA DE CONFIANÇA & LOCALIZAÇÃO RESIDENCIAL (ESTRITAMENTE PRIVADO) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#FF6B00]" />
            <h2 className="text-sm font-black text-[#0A2F5A]">
              3. Pessoa de Confiança e 4. Localização Residencial (Privado)
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setIsEditingProfile((prev) => !prev)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold flex items-center gap-1.5"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isEditingProfile ? 'Fechar edição' : 'Editar dados'}</span>
          </button>
        </div>

        {isLoadingPrivate ? (
          <p className="text-xs text-slate-500">A carregar dados privados...</p>
        ) : !isEditingProfile ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Pessoa de Confiança Card */}
            <div className="rounded-xl bg-blue-50/40 border border-blue-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#0A2F5A] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#FF6B00]" />
                  Pessoa de Confiança
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                    trustedConfirmed
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-100 text-amber-900 border border-amber-200'
                  }`}
                >
                  {trustedConfirmed ? 'Confirmado' : 'Pendente de confirmação'}
                </span>
              </div>

              {trustedContact?.name ? (
                <div className="space-y-1 text-xs">
                  <div>
                    <span className="text-slate-500 font-semibold">Nome: </span>
                    <span className="font-bold text-[#0A2F5A]">{trustedContact.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold">Parentesco: </span>
                    <span className="font-bold text-slate-800">{trustedContact.relationship}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-slate-500 font-semibold">Telefone: </span>
                      <span className="font-mono font-bold text-[#0A2F5A]">
                        {showFullTrustedPhone
                          ? trustedContact.phoneE164
                          : maskPhoneForPrivacy(trustedContact.phoneE164)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFullTrustedPhone((p) => !p)}
                      className="text-[11px] font-bold text-[#0A2F5A] underline flex items-center gap-1"
                    >
                      {showFullTrustedPhone ? (
                        <>
                          <EyeOff className="w-3 h-3" /> Ocultar
                        </>
                      ) : (
                        <>
                          <Eye className="w-3 h-3" /> Ver
                        </>
                      )}
                    </button>
                  </div>

                  {!trustedConfirmed && (
                    <div className="pt-2 space-y-2">
                      <button
                        type="button"
                        disabled={trustedOtpStep === 'sending'}
                        onClick={handleExplicitTrustedOtpSend}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0A2F5A] hover:bg-[#082246] text-white text-[11px] font-extrabold disabled:opacity-60"
                      >
                        {trustedOtpStep === 'sending'
                          ? 'A enviar...'
                          : 'ENVIAR CÓDIGO DE CONFIRMAÇÃO'}
                      </button>

                      {(trustedOtpStep === 'code_sent' || trustedOtpStep === 'verifying') && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={trustedOtpCode}
                            onChange={(e) => setTrustedOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="Código 6 dígitos"
                            className="flex-1 min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                          />
                          <button
                            type="button"
                            disabled={trustedOtpStep === 'verifying'}
                            onClick={handleConfirmTrustedOtp}
                            className="min-h-[38px] px-3 rounded-lg bg-[#FF6B00] text-white text-[11px] font-extrabold"
                          >
                            Confirmar
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {trustedOtpMessage && (
                    <p className="text-[11px] font-bold text-emerald-700">{trustedOtpMessage}</p>
                  )}
                  {trustedOtpError && (
                    <p className="text-[11px] font-bold text-red-700">{trustedOtpError}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Ainda não definiu uma Pessoa de Confiança. Clique em &quot;Editar dados&quot; para adicionar.
                </p>
              )}

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-black text-[#0A2F5A]">
                    Partilha automática de segurança (Mototáxi)
                  </p>
                  <p className="text-[10.5px] text-slate-600 leading-tight">
                    {mozUser?.safetySharingAutoEnabled
                      ? 'Activa: os dados de viagem são partilhados apenas com este contacto.'
                      : 'Desactivada: nenhum envio automático sem activação no perfil.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isTogglingAutoShare || !activeUid}
                  onClick={async () => {
                    if (!activeUid) return;
                    setIsTogglingAutoShare(true);
                    setProfileError(null);
                    setProfileFeedback(null);
                    try {
                      const nextVal = !Boolean(mozUser?.safetySharingAutoEnabled);
                      const updated = await toggleSafetySharingAutoPreferenceInDb(activeUid, nextVal);
                      if (updated) {
                        onUserUpdated(updated);
                        setEditSafetyAutoShare(Boolean(updated.safetySharingAutoEnabled));
                      }
                      setProfileFeedback(
                        nextVal
                          ? 'Partilha automática de segurança activada no seu perfil MF.'
                          : 'Partilha automática de segurança desactivada.'
                      );
                    } catch (err) {
                      setProfileError(
                        toUserFriendlyError(err, 'Erro ao actualizar partilha automática.')
                      );
                    } finally {
                      setIsTogglingAutoShare(false);
                    }
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
                    mozUser?.safetySharingAutoEnabled
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-white border border-slate-300 text-[#0A2F5A] hover:bg-slate-100'
                  }`}
                >
                  {isTogglingAutoShare
                    ? '...'
                    : mozUser?.safetySharingAutoEnabled
                      ? 'Activa ✓'
                      : 'Activar'}
                </button>
              </div>
            </div>

            {/* Localização Residencial Card */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#0A2F5A]">
                <MapPin className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>Localização Residencial</span>
              </div>
              <div className="space-y-1 text-xs text-slate-700">
                <div>
                  <span className="text-slate-500 font-semibold">Província: </span>
                  <span className="font-bold">
                    {privateDetails?.residentialAddress?.province || mozUser?.province || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">Distrito / Município: </span>
                  <span className="font-bold">
                    {privateDetails?.residentialAddress?.district || mozUser?.district || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">Bairro: </span>
                  <span className="font-bold">
                    {privateDetails?.residentialAddress?.neighborhood || mozUser?.neighborhood || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">Quarteirão: </span>
                  <span className="font-bold">
                    {privateDetails?.residentialAddress?.blockOrQuarter || mozUser?.blockOrQuarter || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">Rua / Avenida: </span>
                  <span className="font-bold">
                    {privateDetails?.residentialAddress?.streetOrAvenue || mozUser?.streetOrAvenue || '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveProfileEdits} className="space-y-3 border-t border-slate-200 pt-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0A2F5A]">Nome completo *</label>
              <input
                type="text"
                required
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">Província *</label>
                <div className="relative">
                  <select
                    required
                    value={editProvince}
                    onChange={(e) => {
                      setEditProvince(e.target.value);
                      setEditDistrict('');
                      setEditNeighborhood('');
                    }}
                    className="w-full min-h-[42px] pl-3 pr-7 rounded-xl border border-slate-300 bg-white text-xs font-semibold appearance-none"
                  >
                    <option value="">Selecionar</option>
                    {provinces.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">Distrito *</label>
                <select
                  required
                  disabled={!editProvince}
                  value={editDistrict}
                  onChange={(e) => {
                    setEditDistrict(e.target.value);
                    setEditNeighborhood(e.target.value === 'Outro' ? 'Outro' : '');
                  }}
                  className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                >
                  <option value="">Selecionar</option>
                  {districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  {editProvince && <option value="Outro">Outro</option>}
                </select>
                {editDistrict === 'Outro' && (
                  <input
                    type="text"
                    required
                    value={editCustomDistrict}
                    onChange={(e) => setEditCustomDistrict(e.target.value)}
                    placeholder="Nome do distrito"
                    className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs"
                  />
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">Bairro *</label>
                {editDistrict === 'Outro' || (editDistrict && neighborhoods.length === 0) ? (
                  <input
                    type="text"
                    required
                    value={editCustomNeighborhood}
                    onChange={(e) => {
                      setEditNeighborhood('Outro');
                      setEditCustomNeighborhood(e.target.value);
                    }}
                    placeholder="Nome do bairro"
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                ) : (
                  <>
                    <select
                      required
                      disabled={!editDistrict}
                      value={editNeighborhood}
                      onChange={(e) => setEditNeighborhood(e.target.value)}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    >
                      <option value="">Selecionar</option>
                      {neighborhoods.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                      {editDistrict && <option value="Outro">Outro</option>}
                    </select>
                    {editNeighborhood === 'Outro' && (
                      <input
                        type="text"
                        required
                        value={editCustomNeighborhood}
                        onChange={(e) => setEditCustomNeighborhood(e.target.value)}
                        placeholder="Nome do bairro"
                        className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs"
                      />
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={editBlock}
                onChange={(e) => setEditBlock(e.target.value)}
                placeholder="Quarteirão"
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="text"
                value={editStreet}
                onChange={(e) => setEditStreet(e.target.value)}
                placeholder="Rua / Avenida"
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200">
              <input
                type="text"
                required
                value={editTrustedName}
                onChange={(e) => setEditTrustedName(e.target.value)}
                placeholder="Nome Pessoa de Confiança *"
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-xs"
              />
              <select
                value={editTrustedRel}
                onChange={(e) => setEditTrustedRel(e.target.value)}
                className="min-h-[42px] px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              >
                {TRUSTED_CONTACT_RELATIONSHIPS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <div className="flex gap-1.5">
                <select
                  value={editTrustedCountry}
                  onChange={(e) => setEditTrustedCountry(e.target.value)}
                  className="min-h-[42px] px-2 rounded-xl border border-slate-300 bg-white text-[11px] font-bold"
                >
                  {COUNTRY_DIAL_CODES.map((c) => (
                    <option key={c.iso2} value={c.dialCode}>
                      {c.dialCode}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  required
                  value={editTrustedPhone}
                  onChange={(e) => setEditTrustedPhone(e.target.value)}
                  placeholder="+258 82 123 4567"
                  className="flex-1 min-w-0 min-h-[42px] px-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={editSafetyAutoShare}
                onChange={(e) => setEditSafetyAutoShare(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#FF6B00] shrink-0"
              />
              <span className="text-[11px] font-semibold text-slate-700 leading-snug">
                Activar <strong>partilha automática para segurança</strong> em viagens de mototáxi (envia os dados da viagem apenas para a minha Pessoa de Confiança).
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditingProfile(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingProfile}
                className="px-5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85B0D] text-white text-xs font-extrabold disabled:opacity-60"
              >
                {isSavingProfile ? 'A guardar...' : 'Guardar alterações'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 5. GESTÃO DA IDENTIDADE & ATIVIDADES ASSOCIADAS */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#FF6B00]" />
            <h2 className="text-sm font-black text-[#0A2F5A]">
              5. Gestão da Identidade & Atividades Associadas ({activities.length})
            </h2>
          </div>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-[#0A2F5A] text-[11px] font-bold">
            <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
            {mozUser?.termsAccepted
              ? `Consentimento v${mozUser.termsVersion || '2026.1'} ativo`
              : 'Consentimento pendente'}
          </span>
        </div>

        <p className="text-xs text-slate-600">
          Uma pessoa = Um Cadastro Geral = Um Código Único MF. Todas as suas páginas comerciais, serviços profissionais, bilhetes, alojamentos e viaturas operam ligados à sua identidade central{' '}
          <span className="font-mono font-bold text-[#0A2F5A]">{mfCode || 'MOZFÁCIL'}</span>.
        </p>

        {isLoadingActivities ? (
          <p className="text-xs text-slate-500">A consultar módulos associados...</p>
        ) : activities.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>Ainda não tem páginas comerciais, perfis ou reservas ligadas a esta conta.</span>
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-1.5 rounded-lg bg-[#0A2F5A] text-white font-bold text-[11px]"
            >
              Explorar Módulos
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {activities.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-[#FF6B00]">
                    {item.moduleLabel}
                  </span>
                  <div className="text-xs sm:text-sm font-extrabold text-[#0A2F5A] truncate">
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div className="text-[11px] text-slate-600 truncate">{item.subtitle}</div>
                  )}
                  {item.operationalCode && (
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      Ref. Operacional: {item.operationalCode}
                    </div>
                  )}
                </div>
                <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-extrabold text-[#0A2F5A] shrink-0">
                  {item.statusLabel}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {showQrModal && mfCode && (
        <ProfileShareQrModal
          ownerUid={activeUid}
          ownerMfCode={mfCode}
          onClose={() => setShowQrModal(false)}
        />
      )}
    </div>
  );
};
