import React, { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Navigation,
  Phone,
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
  Lock,
  KeyRound,
  Users,
  Eye,
  Radio,
  Star,
  Camera,
  RefreshCw,
  ExternalLink,
  Ban,
  FileWarning,
  Activity,
  Clock,
  MapPin,
  UserCheck,
  WifiOff,
  Wifi,
  X,
  Info,
} from 'lucide-react';
import {
  compressImageDataUrl,
  generateOtpCode,
  maskSensitiveDocNumber,
  parseGpsCoordinates,
  validateMozambiquePhone,
  verifyIdentityPhoto,
} from '../utils/moduleSecurityVerification';
import {
  ProtectedTxopelaTrip,
  SecurityAdminAuditEntry,
  VerifiedDriverSafetyProfile,
  VerifiedPassengerProfile,
  buildFamilyTrustNetworkWhatsAppUrl,
  completeProtectedTrip,
  confirmProtectedTripWithPin,
  createProtectedTripRequest,
  evaluateGpsFreshness,
  recordTripGpsUpdate,
  resolveFamilyTrackingView,
  triggerBilateralSos,
  updateTrustedFamilyContact,
} from '../utils/txopelaSafetySystem';
import type { TxopelaProvider } from './TxopelaMotoTaxiModule';

interface TxopelaProtectedTripConsoleProps {
  providers: TxopelaProvider[];
  selectedProvider: TxopelaProvider;
  onSelectProvider: (provider: TxopelaProvider) => void;
  mode: 'protected_trip' | 'security_admin';
  onClose?: () => void;
  // Dados reais do utilizador autenticado (MF identity)
  userName?: string;
  userMfCode?: string;
  userPhone?: string;
  userPhoneVerified?: boolean;
}

const FAMILY_RELATIONS = [
  'Cônjuge / Esposo(a)',
  'Pai / Mãe',
  'Irmão / Irmã',
  'Filho / Filha',
  'Tio / Tia',
  'Outro Familiar de Confiança',
];

export const TxopelaProtectedTripConsole: React.FC<TxopelaProtectedTripConsoleProps> = ({
  providers,
  selectedProvider,
  onSelectProvider,
  mode,
  onClose,
  userName = '',
  userMfCode = '',
  userPhone = '',
  userPhoneVerified = false,
}) => {
  // ============================================================================
  // 1. CADASTRO E VERIFICAÇÃO DO PASSAGEIRO + CONTACTO FAMILIAR DE CONFIANÇA
  // ============================================================================
  const [passengerId] = useState(userMfCode || 'pass_mz_01');
  const [passengerName, setPassengerName] = useState(userName || '');
  const [passengerPhone, setPassengerPhone] = useState(userPhone || '');
  const [passengerPhoneVerified, setPassengerPhoneVerified] = useState(userPhoneVerified);
  const [passengerExpectedOtp, setPassengerExpectedOtp] = useState<string | null>(null);
  const [passengerOtpInput, setPassengerOtpInput] = useState('');
  const [passengerPhotoUrl, setPassengerPhotoUrl] = useState<string>('');
  const [passengerPhotoStatus, setPassengerPhotoStatus] = useState<string | null>(null);

  // Contacto de Confiança do Passageiro
  const [trustedName, setTrustedName] = useState('Carlos Mussá');
  const [trustedPhone, setTrustedPhone] = useState('+258 84 901 3344');
  const [trustedRelation, setTrustedRelation] = useState('Cônjuge / Esposo(a)');
  const [trustedOtpVerified, setTrustedOtpVerified] = useState(true);
  const [trustedExpectedOtp, setTrustedExpectedOtp] = useState<string | null>(null);
  const [trustedOtpInput, setTrustedOtpInput] = useState('');
  const [trustedConsent, setTrustedConsent] = useState(true);
  const [isEditingTrustedContact, setIsEditingTrustedContact] = useState(false);

  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // ============================================================================
  // 2. DADOS DA VIAGEM PROTEGIDA, PIN, REDE DE CONFIANÇA E GPS
  // ============================================================================
  const [originInput, setOriginInput] = useState(
    `${selectedProvider.neighborhood}, ${selectedProvider.district}`
  );
  const [destinationInput, setDestinationInput] = useState(
    `Terminal Central / Mercado Municipal (${selectedProvider.province})`
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState<number>(20);

  // Confirmação visual do motociclista e motorizada antes do PIN
  const [visualMatchConfirmed, setVisualMatchConfirmed] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [showDriverPinHint, setShowDriverPinHint] = useState(true);
  const [tripError, setTripError] = useState<string | null>(null);
  const [tripNotice, setTripNotice] = useState<string | null>(null);

  // Estado da ligação de rede para simulação/teste de SOS offline e fallback de SMS
  const [isNetworkOnline, setIsNetworkOnline] = useState(true);
  const [simulateSmsChannelFail, setSimulateSmsChannelFail] = useState(false);
  const [showIntroBanner, setShowIntroBanner] = useState(false);

  // Portal do Link Seguro Familiar (Pré-visualização somente leitura)
  const [showFamilyPortalModal, setShowFamilyPortalModal] = useState(false);
  const [familyTokenTestInput, setFamilyTokenTestInput] = useState('');

  // Avaliação pós-viagem e reporte de incidente
  const [passengerStars, setPassengerStars] = useState<number>(5);
  const [driverStars, setDriverStars] = useState<number>(5);
  const [incidentReportInput, setIncidentReportInput] = useState('');

  // Controlo de aprovação dos motociclistas e logs de auditoria do Painel Admin
  const [driverApprovals, setDriverApprovals] = useState<
    Record<string, 'APROVADO' | 'PENDENTE_VALIDACAO'>
  >(() => {
    const map: Record<string, 'APROVADO' | 'PENDENTE_VALIDACAO'> = {};
    providers.forEach((p) => {
      map[p.id] = p.verified ? 'APROVADO' : 'PENDENTE_VALIDACAO';
    });
    return map;
  });

  const [adminAuthorized, setAdminAuthorized] = useState(true);
  const [auditLogs, setAuditLogs] = useState<SecurityAdminAuditEntry[]>([
    {
      id: 'audit_init_1',
      actorId: 'sec_officer_mz_01',
      actorRole: 'EQUIPA_SEGURANCA_MOZFACIL',
      action: 'Inicialização do Painel de Monitorização de Viagens Protegidas Txopela & Moto Táxi',
      timestampIso: new Date().toISOString(),
    },
  ]);

  // Construir perfil de segurança do motociclista seleccionado
  const buildDriverSafetyProfile = (p: TxopelaProvider): VerifiedDriverSafetyProfile => {
    const approval = driverApprovals[p.id] || 'APROVADO';
    const familyPhoneRaw = p.emergencyContactPhone || '+258 84 609 7711';
    const familyPhoneCheck = validateMozambiquePhone(familyPhoneRaw);
    const familyFormatted = familyPhoneCheck.valid
      ? familyPhoneCheck.formattedPhone
      : familyPhoneRaw;
    const familyWaDigits = familyPhoneCheck.valid
      ? familyPhoneCheck.normalizedWhatsapp
      : familyPhoneRaw.replace(/\D+/g, '');

    return {
      id: p.id,
      fullName: p.fullName,
      phone: p.phone,
      formattedPhone: p.phone,
      phoneOtpVerified: true,
      photoUrl: p.photo,
      vehicleType: p.vehicleType,
      brand: p.brand,
      plateNumber: p.plateNumber,
      vehiclePhotoUrl: p.vehiclePhoto || p.photo,
      biNumberMasked: maskSensitiveDocNumber('110100849201M'),
      approvalStatus: approval,
      trustedContact: {
        ownerUserId: p.id,
        name: p.emergencyContactName || `Familiar de ${p.fullName.split(' ')[0]}`,
        phone: familyFormatted,
        formattedPhone: familyFormatted,
        whatsappDigits: familyWaDigits || '258846097711',
        relation: p.emergencyContactRelation || 'Familiar de Confiança',
        otpVerified: true,
        consentAccepted: true,
      },
    };
  };

  const buildPassengerSafetyProfile = (): VerifiedPassengerProfile => {
    const pCheck = validateMozambiquePhone(passengerPhone);
    const tCheck = validateMozambiquePhone(trustedPhone);
    return {
      id: passengerId,
      fullName: passengerName.trim() || 'Passageiro MozFácil',
      phone: passengerPhone,
      formattedPhone: pCheck.valid ? pCheck.formattedPhone : passengerPhone,
      phoneOtpVerified: passengerPhoneVerified,
      photoUrl: passengerPhotoUrl,
      trustedContact: {
        ownerUserId: passengerId,
        name: trustedName.trim(),
        phone: trustedPhone,
        formattedPhone: tCheck.valid ? tCheck.formattedPhone : trustedPhone,
        whatsappDigits: tCheck.valid ? tCheck.normalizedWhatsapp : '258849013344',
        relation: trustedRelation,
        otpVerified: trustedOtpVerified,
        consentAccepted: trustedConsent,
      },
    };
  };

  // Inicializar uma viagem demonstrativa ou activa
  const [activeTrip, setActiveTrip] = useState<ProtectedTxopelaTrip | null>(() => {
    const coords = parseGpsCoordinates(
      selectedProvider.gpsLocation,
      selectedProvider.province,
      selectedProvider.district,
      selectedProvider.neighborhood
    );
    const res = createProtectedTripRequest({
      origin: `${selectedProvider.neighborhood}, ${selectedProvider.district}`,
      destination: `Terminal Central (${selectedProvider.province})`,
      estimatedDurationMinutes: 20,
      passenger: {
        id: 'pass_mz_01',
        fullName: 'Amina Mussá',
        phone: '+258 84 512 9088',
        formattedPhone: '+258 84 512 9088',
        phoneOtpVerified: true,
        photoUrl: '/assets/aistudio/explore_mod6_txopela.jpg',
        trustedContact: {
          ownerUserId: 'pass_mz_01',
          name: 'Carlos Mussá',
          phone: '+258 84 901 3344',
          formattedPhone: '+258 84 901 3344',
          whatsappDigits: '258849013344',
          relation: 'Cônjuge / Esposo(a)',
          otpVerified: true,
          consentAccepted: true,
        },
      },
      driver: {
        id: selectedProvider.id,
        fullName: selectedProvider.fullName,
        phone: selectedProvider.phone,
        formattedPhone: selectedProvider.phone,
        phoneOtpVerified: true,
        photoUrl: selectedProvider.photo,
        vehicleType: selectedProvider.vehicleType,
        brand: selectedProvider.brand,
        plateNumber: selectedProvider.plateNumber,
        vehiclePhotoUrl: selectedProvider.vehiclePhoto || selectedProvider.photo,
        biNumberMasked: '1101****01M',
        approvalStatus: 'APROVADO',
        trustedContact: {
          ownerUserId: selectedProvider.id,
          name:
            selectedProvider.emergencyContactName ||
            `Familiar de ${selectedProvider.fullName.split(' ')[0]}`,
          phone: selectedProvider.emergencyContactPhone || '+258 84 609 7711',
          formattedPhone:
            selectedProvider.emergencyContactPhone || '+258 84 609 7711',
          whatsappDigits: (
            selectedProvider.emergencyContactPhone || '258846097711'
          ).replace(/\D+/g, ''),
          relation:
            selectedProvider.emergencyContactRelation || 'Familiar de Confiança',
          otpVerified: true,
          consentAccepted: true,
        },
      },
      initialCoords: { lat: coords.lat, lng: coords.lng },
    });
    return res.trip || null;
  });

  const recordAdminAudit = (action: string, targetTripId?: string) => {
    setAuditLogs((prev) => [
      {
        id: `audit_${Date.now()}_${prev.length}`,
        actorId: 'sec_officer_mz_01',
        actorRole: 'EQUIPA_SEGURANCA_MOZFACIL',
        action,
        targetTripId,
        timestampIso: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  // Upload de foto do passageiro
  const handlePassengerPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compact = await compressImageDataUrl(reader.result, 640, 0.76);
        const check = await verifyIdentityPhoto(compact, 'upload');
        if (!check.ok) {
          setProfileError(check.message);
          return;
        }
        setPassengerPhotoUrl(compact);
        setPassengerPhotoStatus(`${check.badgeLabel} (${check.confidenceScore}%)`);
      }
    };
    reader.readAsDataURL(file);
  };

  // OTP do Passageiro
  const handleSendPassengerOtp = () => {
    setProfileError(null);
    const check = validateMozambiquePhone(passengerPhone);
    if (!check.valid) {
      setProfileError(check.error || 'Telefone do passageiro inválido.');
      return;
    }
    const code = generateOtpCode();
    setPassengerExpectedOtp(code);
    setPassengerPhoneVerified(false);
    setProfileFeedback(`Código OTP ${code} enviado por SMS para ${check.formattedPhone}.`);
  };

  const handleConfirmPassengerOtp = () => {
    if (!passengerExpectedOtp || passengerOtpInput.trim() !== passengerExpectedOtp) {
      setProfileError('Código OTP do passageiro incorrecto.');
      return;
    }
    setPassengerPhoneVerified(true);
    setProfileError(null);
    setProfileFeedback('Telefone principal do passageiro verificado por OTP com sucesso.');
  };

  // OTP do Contacto Familiar de Confiança
  const handleSendTrustedContactOtp = () => {
    setProfileError(null);
    const check = validateMozambiquePhone(trustedPhone);
    if (!check.valid) {
      setProfileError(check.error || 'Telefone do contacto de confiança inválido.');
      return;
    }
    const code = generateOtpCode();
    setTrustedExpectedOtp(code);
    setTrustedOtpVerified(false);
    setProfileFeedback(
      `Código OTP ${code} enviado por SMS para o familiar (${check.formattedPhone}).`
    );
  };

  const handleSaveTrustedContactUpdate = () => {
    setProfileError(null);
    const currentPassenger = buildPassengerSafetyProfile();
    const res = updateTrustedFamilyContact({
      actingUserId: passengerId,
      existingContact: currentPassenger.trustedContact,
      newName: trustedName,
      newPhone: trustedPhone,
      newRelation: trustedRelation,
      enteredOtp: trustedOtpInput,
      expectedOtp: trustedExpectedOtp,
      consentAccepted: trustedConsent,
    });

    if (!res.ok || !res.updated) {
      setProfileError(res.error || 'Não foi possível actualizar o contacto de confiança.');
      return;
    }

    setTrustedOtpVerified(true);
    setIsEditingTrustedContact(false);
    setProfileFeedback(
      `Contacto de confiança (${res.updated.name} · ${res.updated.formattedPhone}) verificado por OTP e actualizado.`
    );
  };

  // Solicitar / Associar Nova Viagem Protegida
  const handleRequestNewProtectedTrip = () => {
    setTripError(null);
    setTripNotice(null);

    const coords = parseGpsCoordinates(
      selectedProvider.gpsLocation,
      selectedProvider.province,
      selectedProvider.district,
      selectedProvider.neighborhood
    );
    const res = createProtectedTripRequest({
      origin: originInput,
      destination: destinationInput,
      estimatedDurationMinutes: estimatedMinutes,
      passenger: buildPassengerSafetyProfile(),
      driver: buildDriverSafetyProfile(selectedProvider),
      initialCoords: { lat: coords.lat, lng: coords.lng },
    });

    if (!res.ok || !res.trip) {
      setTripError(res.error || 'Não foi possível iniciar o pedido de viagem.');
      return;
    }

    setActiveTrip(res.trip);
    setVisualMatchConfirmed(false);
    setEnteredPin('');
    setFamilyTokenTestInput(res.trip.trackingLink.token);
    setTripNotice(
      `Viagem ${res.trip.tripCode} associada com ${selectedProvider.fullName}. O motociclista gerou um PIN temporário de 4 dígitos. Verifique os dados abaixo e introduza o PIN.`
    );
  };

  // Confirmar Viagem com PIN de 4 dígitos
  const handleConfirmPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) return;
    setTripError(null);
    setTripNotice(null);

    const res = confirmProtectedTripWithPin({
      trip: activeTrip,
      enteredPin,
      visualIdentityConfirmed: visualMatchConfirmed,
      simulatePrimarySmsFailure: simulateSmsChannelFail,
    });

    setActiveTrip(res.trip);
    if (!res.ok) {
      setTripError(res.error || 'Falha na validação do PIN.');
      return;
    }

    setFamilyTokenTestInput(res.trip.trackingLink.token);
    setTripNotice(
      'PIN validado com sucesso! Estado alterado para CONFIRMADA / EM CURSO. A Rede de Confiança Familiar enviou notificações simultâneas aos familiares do passageiro e do motociclista.'
    );
    recordAdminAudit(
      `Viagem ${res.trip.tripCode} confirmada por PIN e Rede de Confiança Familiar activada`,
      res.trip.id
    );
  };

  // Actualizar GPS do Telefone do Motociclista
  const handleDriverGpsPulse = (options?: {
    source?: 'MOTOCICLISTA_GPS' | 'PASSAGEIRO_APOIO';
    batteryLevelPct?: number;
    routeDeviationMeters?: number;
  }) => {
    if (!activeTrip) return;
    setTripError(null);

    if (typeof navigator !== 'undefined' && navigator.geolocation && !options) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const updated = recordTripGpsUpdate({
            trip: activeTrip,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            source: 'MOTOCICLISTA_GPS',
          });
          setActiveTrip(updated);
          setTripNotice('Posição GPS do telefone do motociclista actualizada em tempo real.');
        },
        () => {
          const nextLat = activeTrip.lastKnownGps.lat + 0.0014;
          const nextLng = activeTrip.lastKnownGps.lng + 0.0012;
          const updated = recordTripGpsUpdate({
            trip: activeTrip,
            lat: nextLat,
            lng: nextLng,
            source: 'MOTOCICLISTA_GPS',
          });
          setActiveTrip(updated);
          setTripNotice('Telemetria GPS do motociclista actualizada no percurso.');
        },
        { enableHighAccuracy: true, timeout: 4000 }
      );
      return;
    }

    const nextLat = activeTrip.lastKnownGps.lat + 0.0018;
    const nextLng = activeTrip.lastKnownGps.lng + 0.0015;
    const updated = recordTripGpsUpdate({
      trip: activeTrip,
      lat: nextLat,
      lng: nextLng,
      source: options?.source || 'MOTOCICLISTA_GPS',
      batteryLevelPct: options?.batteryLevelPct,
      routeDeviationMeters: options?.routeDeviationMeters,
    });
    setActiveTrip(updated);
    setTripNotice(
      options?.routeDeviationMeters
        ? 'Desvio de percurso detectado: Foi solicitado ao passageiro confirmar se o trajecto está seguro.'
        : 'Telemetria GPS actualizada.'
    );
  };

  // Simular / Verificar atraso de actualização GPS (Stale GPS detection)
  const handleCheckStaleGps = () => {
    if (!activeTrip) return;
    const staleTimestamp = Date.now() - 180 * 1000; // 3 minutos atrás
    const tripWithOldGps: ProtectedTxopelaTrip = {
      ...activeTrip,
      lastKnownGps: {
        ...activeTrip.lastKnownGps,
        timestampMs: staleTimestamp,
        isoTime: new Date(staleTimestamp).toISOString(),
      },
    };
    const check = evaluateGpsFreshness({
      trip: tripWithOldGps,
      nowMs: Date.now(),
    });
    setActiveTrip(check.updatedTrip);
    setTripNotice(check.statusLabel);
  };

  // Accionar SOS Bilateral (Passageiro ou Motociclista)
  const handleTriggerSos = (actor: 'PASSAGEIRO' | 'MOTOCICLISTA') => {
    if (!activeTrip) return;
    const res = triggerBilateralSos({
      trip: activeTrip,
      triggeredBy: actor,
      isOnline: isNetworkOnline,
    });
    setActiveTrip(res.trip);
    setTripNotice(res.userNotice);
    recordAdminAudit(
      `SOS BILATERAL accionado por ${actor} na viagem ${res.trip.tripCode}`,
      res.trip.id
    );
  };

  // Reenviar SOS guardado localmente quando a internet volta
  const handleFlushOfflineSos = () => {
    if (!activeTrip) return;
    setIsNetworkOnline(true);
    const updatedIncidents = activeTrip.sosIncidents.map((inc) => ({
      ...inc,
      transmissionStatus: 'TRANSMITIDO_AO_SERVIDOR' as const,
      passengerFamilyNotified: true,
      driverFamilyNotified: true,
      mozfacilSecurityTeamNotified: true,
    }));
    setActiveTrip({
      ...activeTrip,
      sosIncidents: updatedIncidents,
    });
    setTripNotice(
      'Ligação restabelecida: Os alertas SOS guardados localmente foram transmitidos aos familiares e à Equipa de Segurança MOZFÁCIL.'
    );
  };

  // Concluir Viagem
  const handleFinishTrip = (passengerConfirmed: boolean) => {
    if (!activeTrip) return;
    const updated = completeProtectedTrip({
      trip: activeTrip,
      passengerConfirmed,
      securityIssueDescription: incidentReportInput.trim() || undefined,
    });
    setActiveTrip(updated);
    setTripNotice(
      passengerConfirmed
        ? `Viagem ${updated.tripCode} concluída! O acompanhamento GPS foi encerrado e os contactos de confiança de ambos foram notificados.`
        : `A conclusão não foi confirmada pelo passageiro. A viagem ${updated.tripCode} entrou no estado EM_ANALISE_DE_SEGURANCA.`
    );
    recordAdminAudit(
      passengerConfirmed
        ? `Viagem ${updated.tripCode} concluída com confirmação bilateral`
        : `Alerta: Passageiro reportou anomalia na conclusão da viagem ${updated.tripCode}`,
      updated.id
    );
  };

  // Revogar Link de Acompanhamento Familiar
  const handleRevokeTrackingLink = () => {
    if (!activeTrip) return;
    setActiveTrip({
      ...activeTrip,
      trackingLink: {
        ...activeTrip.trackingLink,
        revoked: true,
        revokedReason: 'Revogado manualmente pelo utilizador.',
      },
    });
    setTripNotice('O link de acompanhamento familiar desta viagem foi revogado.');
  };

  // ============================================================================
  // PAINEL ADMINISTRATIVO DE SEGURANÇA MOZFÁCIL (SECÇÃO 14)
  // ============================================================================
  if (mode === 'security_admin') {
    return (
      <div className="relative w-full max-w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-3.5 sm:p-5 space-y-4 text-slate-800 overflow-x-hidden">
        {/* Botão X (Fechar) no canto superior direito para desactivar o Painel de Segurança */}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Painel de Segurança"
            title="Fechar Painel de Segurança"
            className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-[#092452] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        )}

        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 pr-9">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-[#092452] text-[#FB923C] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm sm:text-base font-black text-[#092452] uppercase leading-snug break-words">
                Painel Administrativo de Segurança · MOZFÁCIL
              </h2>
              <p className="text-[11px] text-slate-500 leading-snug break-words mt-0.5">
                Monitorização de viagens em curso, estado GPS, alertas SOS, incidentes e aprovação de motociclistas
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                adminAuthorized
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-800'
              }`}
            >
              {adminAuthorized
                ? '✓ Funcionário Autorizado (Auditoria Activa)'
                : 'Acesso Restrito'}
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !adminAuthorized;
                setAdminAuthorized(next);
                recordAdminAudit(
                  next
                    ? 'Sessão de operador de segurança autenticada'
                    : 'Tentativa de consulta bloqueada (utilizador não autorizado)'
                );
              }}
              className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              {adminAuthorized ? 'Simular Sem Permissão' : 'Autenticar Operador'}
            </button>
          </div>
        </div>

        {!adminAuthorized ? (
          <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-center space-y-2">
            <Lock className="w-8 h-8 text-red-600 mx-auto" />
            <p className="text-sm font-black text-red-900">
              Acesso Restrito à Equipa de Segurança Autorizada MOZFÁCIL
            </p>
            <p className="text-xs text-red-700">
              Esta tentativa de acesso foi registada no histórico de auditoria de segurança.
            </p>
          </div>
        ) : (
          <>
            {/* Resumo Operacional */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500">
                  Viagem Monitorizada
                </span>
                <p className="text-sm font-black text-[#092452] mt-0.5">
                  {activeTrip ? activeTrip.tripCode : 'Nenhuma'}
                </p>
                <span className="text-[10px] font-bold text-[#EA580C]">
                  Estado: {activeTrip ? activeTrip.state : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500">
                  Estado GPS
                </span>
                <p className="text-sm font-black text-emerald-700 mt-0.5">
                  {activeTrip ? activeTrip.gpsStatus : 'DESLIGADO'}
                </p>
                <span className="text-[10px] text-slate-500">
                  {activeTrip
                    ? `${activeTrip.lastKnownGps.lat.toFixed(4)}, ${activeTrip.lastKnownGps.lng.toFixed(4)}`
                    : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-red-50/70 border border-red-200">
                <span className="text-[11px] font-bold text-red-700">
                  Alertas SOS / Críticos
                </span>
                <p className="text-lg font-black text-red-700 tabular-nums">
                  {activeTrip ? activeTrip.sosIncidents.length : 0}
                </p>
                <span className="text-[10px] text-red-600">
                  {activeTrip ? `${activeTrip.alerts.length} alerta(s) registados` : '0 alertas'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500">
                  Motociclistas Aprovados
                </span>
                <p className="text-lg font-black text-[#092452] tabular-nums">
                  {
                    Object.values(driverApprovals).filter((st) => st === 'APROVADO')
                      .length
                  }{' '}
                  / {providers.length}
                </p>
                <span className="text-[10px] text-emerald-700 font-bold">
                  BI + Carta + Matrícula
                </span>
              </div>
            </div>

            {/* Estado de Verificação e Aprovação dos Motociclistas */}
            <div className="space-y-2">
              <h3 className="text-xs font-black text-[#092452] uppercase">
                1. Estado de Verificação e Aprovação dos Motociclistas
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {providers.map((p) => {
                  const status = driverApprovals[p.id] || 'APROVADO';
                  return (
                    <div
                      key={`admin-drv-${p.id}`}
                      className="p-2.5 bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold text-[#092452]">
                          {p.fullName} ·{' '}
                          <span className="font-mono text-[#EA580C]">
                            {p.plateNumber}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {p.brand} · {p.phone} · {p.neighborhood}, {p.province}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Pessoa de Confiança:{' '}
                          <strong className="text-[#092452]">
                            {p.emergencyContactName ||
                              `Familiar de ${p.fullName.split(' ')[0]}`}
                          </strong>{' '}
                          ({p.emergencyContactPhone || '+258 84 609 7711'})
                          {p.emergencyContactRelation
                            ? ` · ${p.emergencyContactRelation}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                            status === 'APROVADO'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {status}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextStatus =
                              status === 'APROVADO'
                                ? 'PENDENTE_VALIDACAO'
                                : 'APROVADO';
                            setDriverApprovals((prev) => ({
                              ...prev,
                              [p.id]: nextStatus,
                            }));
                            recordAdminAudit(
                              `Estado do motociclista ${p.fullName} (${p.plateNumber}) alterado para ${nextStatus}`
                            );
                          }}
                          className="h-7 px-2.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-[11px] font-bold cursor-pointer"
                        >
                          {status === 'APROVADO'
                            ? 'Suspender / Rever'
                            : 'Aprovar Motociclista'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Viagens em Curso, Alertas SOS e Incidentes Reportados */}
            {activeTrip && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-[#092452] uppercase">
                    2. Dados Essenciais da Viagem Activa &amp; Histórico de Incidentes
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      recordAdminAudit(
                        `Consulta auditada aos dados da viagem ${activeTrip.tripCode}`,
                        activeTrip.id
                      )
                    }
                    className="text-[11px] font-bold text-[#EA580C] hover:underline cursor-pointer"
                  >
                    Registar Inspecção de Segurança
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <p className="font-bold text-[#092452]">
                        Código: {activeTrip.tripCode} ({activeTrip.state})
                      </p>
                      <p className="text-slate-600">
                        Passageiro: <strong>{activeTrip.passenger.fullName}</strong> (
                        {activeTrip.passenger.formattedPhone})
                      </p>
                      <p className="text-slate-600">
                        Familiar Passageiro:{' '}
                        <strong>{activeTrip.passenger.trustedContact.name}</strong> (
                        {activeTrip.passenger.trustedContact.formattedPhone})
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-600">
                        Motociclista: <strong>{activeTrip.driver.fullName}</strong> (
                        {activeTrip.driver.formattedPhone})
                      </p>
                      <p className="text-slate-600">
                        Familiar Motociclista:{' '}
                        <strong>{activeTrip.driver.trustedContact.name}</strong> (
                        {activeTrip.driver.trustedContact.formattedPhone})
                        {activeTrip.driver.trustedContact.relation
                          ? ` · ${activeTrip.driver.trustedContact.relation}`
                          : ''}
                      </p>
                      <p className="text-slate-600">
                        Motorizada: <strong>{activeTrip.driver.plateNumber}</strong> ·{' '}
                        {activeTrip.driver.brand}
                      </p>
                      <p className="text-slate-600">
                        Trajecto: {activeTrip.origin} → {activeTrip.destination}
                      </p>
                    </div>
                  </div>

                  {activeTrip.alerts.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                      <p className="font-extrabold text-red-700">
                        Alertas de Segurança &amp; SOS Registados:
                      </p>
                      {activeTrip.alerts.map((al) => (
                        <div
                          key={al.id}
                          className="p-2 rounded-lg bg-white border border-red-200 flex items-start justify-between gap-2"
                        >
                          <div>
                            <p className="font-bold text-red-900">
                              [{al.type}] {al.title}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              {al.description}
                            </p>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {new Date(al.createdAtIso).toLocaleTimeString('pt-MZ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Registo de Auditoria de Operações Críticas */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-black text-[#092452] uppercase">
                3. Registo de Auditoria de Consultas Sensíveis ({auditLogs.length})
              </h3>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50 text-[11px]">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="px-3 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-700">
                      <strong className="text-[#092452]">[{log.actorRole}]</strong>{' '}
                      {log.action}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {new Date(log.timestampIso).toLocaleTimeString('pt-MZ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // ============================================================================
  // CONSOLA PRINCIPAL: MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA
  // ============================================================================
  const gpsFreshness = activeTrip
    ? evaluateGpsFreshness({ trip: activeTrip })
    : null;
  const familyPortalView =
    activeTrip && familyTokenTestInput
      ? resolveFamilyTrackingView({
          trip: activeTrip,
          requestedToken: familyTokenTestInput,
        })
      : null;

  return (
    <div className="w-full max-w-full space-y-3 text-slate-800 overflow-x-hidden">
      {/* Cabeçalho da Rede de Confiança Familiar (Minimalista e dispensável com X no canto superior direito) */}
      {showIntroBanner ? (
        <div className="relative w-full bg-gradient-to-r from-[#092452] via-[#0F3470] to-[#092452] text-white rounded-2xl p-3 sm:p-4 border-2 border-[#FB923C] shadow-md space-y-2.5 overflow-hidden">
          {/* Botão X no canto superior direito para desactivar/fechar a aba informativa após leitura */}
          <button
            type="button"
            onClick={() => setShowIntroBanner(false)}
            aria-label="Fechar aviso de Viagem Protegida"
            title="Fechar aviso após leitura"
            className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>

          <div className="flex items-start gap-2.5 pr-8 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#FB923C] text-[#092452] flex items-center justify-center font-black shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="inline-flex items-center max-w-full px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-300/30 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wide leading-tight">
                Sistema Bilateral Anti-Sequestro &amp; Anti-Fraude
              </div>
              <h2 className="text-[13px] sm:text-base font-black tracking-tight text-white leading-snug break-words">
                MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsNetworkOnline((prev) => !prev)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 border cursor-pointer shrink-0 ${
                isNetworkOnline
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-500/25 border-amber-300 text-amber-200'
              }`}
              title="Alternar estado de internet para testar fila offline do SOS"
            >
              {isNetworkOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5 shrink-0" />
                  <span>Rede Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Modo Sem Internet</span>
                </>
              )}
            </button>
          </div>

          <p className="text-[11.5px] sm:text-xs text-blue-100 leading-relaxed break-words">
            Protege o passageiro, o motociclista e os familiares de confiança: validação visual
            presencial, confirmação da viagem por PIN único de 4 dígitos, partilha simultânea com
            os contactos familiares de ambos, GPS em tempo real do telefone do motociclista e botão
            SOS bilateral.
          </p>
        </div>
      ) : (
        <div className="w-full bg-[#092452] text-white rounded-xl px-3 py-2 border border-[#FB923C]/70 flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#FB923C] shrink-0" />
            <span className="text-[11px] font-black tracking-tight truncate">
              Viagem Protegida · Rede de Confiança
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsNetworkOnline((prev) => !prev)}
              className={`h-7 px-2 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 border cursor-pointer ${
                isNetworkOnline
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-500/25 border-amber-300 text-amber-200'
              }`}
            >
              {isNetworkOnline ? (
                <>
                  <Wifi className="w-3 h-3" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3" />
                  <span>Offline</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowIntroBanner(true)}
              aria-label="Mostrar detalhes da Viagem Protegida"
              title="Reabrir informações"
              className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-blue-100 flex items-center justify-center cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* SECÇÃO A: CADASTRO E VERIFICAÇÃO DO PASSAGEIRO & FAMILIAR DE CONFIANÇA */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#EA580C]" />
            <h3 className="text-xs sm:text-sm font-black text-[#092452] uppercase">
              1. Perfil Verificado do Passageiro &amp; Contacto Familiar de Confiança
            </h3>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
              passengerPhoneVerified && trustedOtpVerified
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {passengerPhoneVerified && trustedOtpVerified
              ? '✓ Passageiro + Familiar Verificados por OTP'
              : 'Verificação OTP Pendente'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Coluna 1: Dados do Passageiro */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <div className="flex items-center gap-3">
              <img
                src={passengerPhotoUrl}
                alt={passengerName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-xl object-cover border-2 border-[#EA580C] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-[#092452] truncate">
                  {passengerName}
                </p>
                <p className="text-[11px] text-emerald-700 font-bold truncate">
                  {passengerPhotoStatus || 'Fotografia de perfil'}
                </p>
                <label className="inline-flex items-center gap-1 mt-1 text-[11px] font-extrabold text-[#EA580C] hover:underline cursor-pointer">
                  <Camera className="w-3 h-3" />
                  <span>Actualizar Foto de Perfil</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePassengerPhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#092452] mb-0.5">
                  Nome Completo do Passageiro *
                </label>
                <input
                  type="text"
                  value={passengerName}
                  onChange={(e) => setPassengerName(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#092452] mb-0.5">
                  Telefone Principal (+258) *
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="tel"
                    value={passengerPhone}
                    onChange={(e) => {
                      setPassengerPhone(e.target.value);
                      setPassengerPhoneVerified(false);
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSendPassengerOtp}
                    className="h-9 px-2.5 rounded-lg bg-[#092452] text-white font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    OTP
                  </button>
                </div>
              </div>
            </div>

            {passengerExpectedOtp && !passengerPhoneVerified && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={4}
                  value={passengerOtpInput}
                  onChange={(e) => setPassengerOtpInput(e.target.value)}
                  placeholder="OTP 4 dígitos"
                  className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs w-32"
                />
                <button
                  type="button"
                  onClick={handleConfirmPassengerOtp}
                  className="h-8 px-3 rounded-lg bg-emerald-600 text-white font-bold text-xs cursor-pointer"
                >
                  Confirmar OTP
                </button>
              </div>
            )}
          </div>

          {/* Coluna 2: Contacto Familiar de Confiança do Passageiro */}
          <div className="p-3 rounded-xl bg-orange-50/50 border border-orange-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#092452] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Familiar / Pessoa de Confiança (Rede de Confiança)</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsEditingTrustedContact((prev) => !prev);
                  setProfileError(null);
                }}
                className="text-[11px] font-extrabold text-[#EA580C] hover:underline cursor-pointer"
              >
                {isEditingTrustedContact ? 'Cancelar' : 'Actualizar Familiar'}
              </button>
            </div>

            {!isEditingTrustedContact ? (
              <div className="text-xs space-y-1">
                <p className="font-bold text-slate-900">
                  {trustedName} ({trustedRelation})
                </p>
                <p className="text-slate-600">
                  Telemóvel Verificado: <strong>{trustedPhone}</strong>{' '}
                  {trustedOtpVerified && (
                    <span className="text-emerald-700 font-extrabold">
                      · ✓ OTP Confirmado
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-slate-500">
                  Recebe automaticamente os dados da viagem, matrícula, foto do motociclista e link
                  GPS assim que o PIN for confirmado.
                </p>
              </div>
            ) : (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#092452] mb-0.5">
                      Nome do Familiar *
                    </label>
                    <input
                      type="text"
                      value={trustedName}
                      onChange={(e) => setTrustedName(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#092452] mb-0.5">
                      Relação com o Utilizador *
                    </label>
                    <select
                      value={trustedRelation}
                      onChange={(e) => setTrustedRelation(e.target.value)}
                      className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      {FAMILY_RELATIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="tel"
                    value={trustedPhone}
                    onChange={(e) => {
                      setTrustedPhone(e.target.value);
                      setTrustedOtpVerified(false);
                    }}
                    placeholder="+258 84 901 3344"
                    className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSendTrustedContactOtp}
                    className="h-8 px-2.5 rounded-lg bg-[#EA580C] text-white font-bold text-[11px] cursor-pointer shrink-0"
                  >
                    Enviar OTP Familiar
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={4}
                    value={trustedOtpInput}
                    onChange={(e) => setTrustedOtpInput(e.target.value)}
                    placeholder="Código OTP (4 dígitos)"
                    className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs w-40"
                  />
                  <button
                    type="button"
                    onClick={handleSaveTrustedContactUpdate}
                    className="h-8 px-3 rounded-lg bg-[#092452] text-white font-bold text-xs cursor-pointer"
                  >
                    Validar &amp; Guardar
                  </button>
                </div>
              </div>
            )}

            <label className="flex items-start gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={trustedConsent}
                onChange={(e) => setTrustedConsent(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 accent-[#EA580C]"
              />
              <span className="text-[11px] text-slate-700 font-medium leading-tight">
                Autorizo a partilha automática dos dados essenciais de segurança e link GPS da
                viagem com o meu contacto familiar de confiança.
              </span>
            </label>
          </div>
        </div>

        {profileError && (
          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
            {profileError}
          </div>
        )}
        {profileFeedback && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
            ✓ {profileFeedback}
          </div>
        )}
      </div>

      {/* SECÇÃO B: SELECÇÃO DO MOTOCICLISTA APROVADO, ORIGEM/DESTINO E ASSOCIAÇÃO POR PIN */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-3.5 sm:p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#EA580C]" />
            <h3 className="text-xs sm:text-sm font-black text-[#092452] uppercase">
              2. Validação do Motociclista, Associação da Viagem e Confirmação por PIN
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-600">Motociclista:</label>
            <select
              value={selectedProvider.id}
              onChange={(e) => {
                const found = providers.find((p) => p.id === e.target.value);
                if (found) {
                  onSelectProvider(found);
                  setOriginInput(`${found.neighborhood}, ${found.district}`);
                  setDestinationInput(`Terminal Central (${found.province})`);
                }
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-[#092452]"
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.plateNumber}) —{' '}
                  {driverApprovals[p.id] || 'APROVADO'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Cartão de Identificação Visual do Motociclista & Motorizada */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={selectedProvider.photo}
              alt={selectedProvider.fullName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border-2 border-[#EA580C] shrink-0"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="text-sm font-black text-[#092452]">
                  {selectedProvider.fullName}
                </h4>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    (driverApprovals[selectedProvider.id] || 'APROVADO') ===
                    'APROVADO'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  {driverApprovals[selectedProvider.id] || 'APROVADO'}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-700">
                Matrícula:{' '}
                <span className="font-mono px-1.5 py-0.5 rounded bg-white border border-slate-300 text-[#092452]">
                  {selectedProvider.plateNumber}
                </span>{' '}
                · {selectedProvider.brand} ({selectedProvider.vehicleType})
              </p>
              <p className="text-[11px] text-slate-500">
                Telefone Verificado: {selectedProvider.phone} · BI Validado (Privado) · Familiar de
                Confiança Registado
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRequestNewProtectedTrip}
            className="h-9 px-3.5 rounded-xl bg-[#092452] hover:bg-[#123A7A] text-white font-extrabold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#FB923C]" />
            <span>Solicitar Nova Viagem &amp; Gerar PIN</span>
          </button>
        </div>

        {/* Origem, Destino e Tempo Estimado */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-extrabold text-[#092452] mb-1">
              Local de Origem (Embarque) *
            </label>
            <input
              type="text"
              value={originInput}
              onChange={(e) => setOriginInput(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-extrabold text-[#092452] mb-1">
              Local de Destino *
            </label>
            <input
              type="text"
              value={destinationInput}
              onChange={(e) => setDestinationInput(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-extrabold text-[#092452] mb-1">
              Tempo Est. (min)
            </label>
            <input
              type="number"
              min={5}
              max={180}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 20)}
              className="w-full h-9 px-2.5 rounded-xl border border-slate-300 text-xs font-bold"
            />
          </div>
        </div>

        {/* Confirmação Presencial + Introdução do PIN de 4 dígitos */}
        {activeTrip && (
          <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#092452] text-white font-mono font-black text-xs">
                  {activeTrip.tripCode}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-orange-100 text-[#9A3412] font-extrabold text-xs">
                  Estado: {activeTrip.state}
                </span>
              </div>

              {/* Simulador do Ecrã do Motociclista mostrando o PIN gerado apenas presencialmente */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDriverPinHint((prev) => !prev)}
                  className="text-[11px] font-bold text-[#092452] underline cursor-pointer"
                >
                  {showDriverPinHint
                    ? 'Ocultar Ecrã do Motociclista'
                    : 'Ver PIN no Ecrã do Motociclista'}
                </button>
                {showDriverPinHint && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-[#092452] font-mono font-black text-xs">
                    PIN do Motociclista: {activeTrip.pinHashOrValue}
                  </span>
                )}
              </div>
            </div>

            {activeTrip.state === 'AGUARDANDO_PIN' && (
              <form onSubmit={handleConfirmPin} className="space-y-2.5">
                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-blue-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visualMatchConfirmed}
                    onChange={(e) => setVisualMatchConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#EA580C] shrink-0"
                  />
                  <span className="text-xs font-bold text-[#092452] leading-snug">
                    Confirmo presencialmente que o motociclista ({activeTrip.driver.fullName}), a
                    motorizada ({activeTrip.driver.brand}) e a matrícula (
                    {activeTrip.driver.plateNumber}) correspondem aos dados verificados na
                    aplicação.
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-extrabold text-[#092452]">
                      Introduza o PIN de 4 dígitos comunicado pelo motociclista:
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={enteredPin}
                      onChange={(e) =>
                        setEnteredPin(e.target.value.replace(/\D+/g, '').slice(0, 4))
                      }
                      placeholder="0000"
                      className="w-24 h-10 px-3 rounded-xl border-2 border-[#092452] bg-white text-center font-mono font-black text-base text-[#092452]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-gradient-to-b from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Confirmar PIN &amp; Activar Rede de Confiança</span>
                  </button>

                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer ml-auto">
                    <input
                      type="checkbox"
                      checked={simulateSmsChannelFail}
                      onChange={(e) => setSimulateSmsChannelFail(e.target.checked)}
                      className="accent-[#EA580C]"
                    />
                    <span>Testar fallback se SMS falhar</span>
                  </label>
                </div>

                <p className="text-[11px] text-slate-500">
                  Tentativas: {activeTrip.pinAttempts}/{activeTrip.maxPinAttempts} · O PIN é
                  temporário, de uso único e nunca é enviado aos familiares antes da confirmação da
                  viagem.
                </p>
              </form>
            )}
          </div>
        )}

        {tripError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-extrabold text-red-700">
            ⚠️ {tripError}
          </div>
        )}
        {tripNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-900">
            🛡️ {tripNotice}
          </div>
        )}
      </div>

      {/* SECÇÃO C: REDE DE CONFIANÇA FAMILIAR BILATERAL (ACTIVA APÓS CONFIRMAÇÃO DO PIN) */}
      {activeTrip &&
        activeTrip.passengerFamilyPayload &&
        activeTrip.driverFamilyPayload && (
          <div className="bg-white rounded-2xl border-2 border-emerald-500/80 shadow-md p-3.5 sm:p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600" />
                <h3 className="text-xs sm:text-sm font-black text-[#092452] uppercase">
                  3. MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA (Notificação Bilateral Activa)
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px]">
                ✓ Confirmada em{' '}
                {activeTrip.pinConfirmedAtIso
                  ? new Date(activeTrip.pinConfirmedAtIso).toLocaleTimeString('pt-MZ')
                  : 'agora'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Cartão 1: Notificação recebida pelo Familiar do Passageiro */}
              <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-950 uppercase text-[11px]">
                    1. Enviado ao Familiar do Passageiro
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-200/70 text-emerald-900 font-bold text-[10px]">
                    {activeTrip.passengerFamilyPayload.recipientName}
                  </span>
                </div>

                <div className="space-y-1 text-[11.5px] text-slate-700">
                  <p>
                    • <strong>Motociclista:</strong>{' '}
                    {activeTrip.passengerFamilyPayload.driverName} (
                    {activeTrip.passengerFamilyPayload.driverPhone})
                  </p>
                  <p>
                    • <strong>Motorizada &amp; Matrícula:</strong>{' '}
                    {activeTrip.passengerFamilyPayload.motorcyclePlate} ·{' '}
                    {activeTrip.passengerFamilyPayload.motorcycleBrandModel}
                  </p>
                  <p>
                    • <strong>Passageiro:</strong>{' '}
                    {activeTrip.passengerFamilyPayload.passengerName}
                  </p>
                  <p>
                    • <strong>Origem → Destino:</strong>{' '}
                    {activeTrip.passengerFamilyPayload.origin} →{' '}
                    {activeTrip.passengerFamilyPayload.destination}
                  </p>
                  <p>
                    • <strong>Código da Viagem:</strong>{' '}
                    <span className="font-mono font-bold">
                      {activeTrip.passengerFamilyPayload.tripCode}
                    </span>
                  </p>
                  <p className="text-[10.5px] text-emerald-800 font-semibold">
                    🔒 Protecção de Dados: Nenhum nº de BI ou dado financeiro incluído.
                  </p>
                </div>

                <a
                  href={buildFamilyTrustNetworkWhatsAppUrl(
                    activeTrip.passengerFamilyPayload
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    Enviar Cópia WhatsApp ao Familiar ({activeTrip.passengerFamilyPayload.recipientPhone})
                  </span>
                </a>
              </div>

              {/* Cartão 2: Notificação recebida pelo Familiar do Motociclista */}
              <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-black text-[#092452] uppercase text-[11px]">
                    2. Enviado ao Familiar do Motociclista
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-200/70 text-[#092452] font-bold text-[10px]">
                    {activeTrip.driverFamilyPayload.recipientName}
                  </span>
                </div>

                <div className="space-y-1 text-[11.5px] text-slate-700">
                  <p>
                    • <strong>Passageiro:</strong>{' '}
                    {activeTrip.driverFamilyPayload.passengerName} (
                    {activeTrip.driverFamilyPayload.passengerPhone})
                  </p>
                  <p>
                    • <strong>Motociclista &amp; Matrícula:</strong>{' '}
                    {activeTrip.driverFamilyPayload.driverName} ·{' '}
                    {activeTrip.driverFamilyPayload.motorcyclePlate}
                  </p>
                  <p>
                    • <strong>Origem → Destino:</strong>{' '}
                    {activeTrip.driverFamilyPayload.origin} →{' '}
                    {activeTrip.driverFamilyPayload.destination}
                  </p>
                  <p>
                    • <strong>Código da Viagem:</strong>{' '}
                    <span className="font-mono font-bold">
                      {activeTrip.driverFamilyPayload.tripCode}
                    </span>
                  </p>
                  <p className="text-[10.5px] text-[#092452] font-semibold">
                    🔒 Protecção de Dados: Nenhum nº de BI ou dado financeiro incluído.
                  </p>
                </div>

                <a
                  href={buildFamilyTrustNetworkWhatsAppUrl(
                    activeTrip.driverFamilyPayload
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl bg-[#092452] hover:bg-[#123A7A] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    Enviar Cópia WhatsApp ao Familiar ({activeTrip.driverFamilyPayload.recipientPhone})
                  </span>
                </a>
              </div>
            </div>

            {/* Registo Multicanal (SMS / Push / Fallback) */}
            {activeTrip.deliveryLogs.length > 0 && (
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-1">
                <p className="font-extrabold text-[#092452]">
                  Registo de Entrega Multicanal (SMS Primário + Push/WhatsApp Complementar):
                </p>
                {activeTrip.deliveryLogs.map((d) => (
                  <p key={d.id} className="text-slate-600">
                    ✓ <strong>{d.recipientLabel}:</strong> {d.statusMessage}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

      {/* SECÇÃO D: GPS EM TEMPO REAL DO MOTOCICLISTA, LINK SEGURO FAMILIAR & BOTÃO SOS BILATERAL */}
      {activeTrip && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-3.5 sm:p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-600 animate-pulse" />
              <h3 className="text-xs sm:text-sm font-black text-[#092452] uppercase">
                4. Telemetria GPS do Motociclista, Link Seguro Familiar &amp; SOS Bilateral
              </h3>
            </div>

            {gpsFreshness && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                  gpsFreshness.isStale
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {gpsFreshness.statusLabel}
              </span>
            )}
          </div>

          {/* Painel de Estado GPS Claro + Controlos de Telemetria */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-7 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[#092452] flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>
                    Fonte Principal: Telefone do Motociclista ({activeTrip.driver.fullName})
                  </span>
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {activeTrip.routeHistory.length} ponto(s) registados
                </span>
              </div>

              <p className="text-[11.5px] text-slate-700">
                <strong>Última localização conhecida:</strong>{' '}
                {activeTrip.lastKnownGps.lat.toFixed(5)},{' '}
                {activeTrip.lastKnownGps.lng.toFixed(5)} · actualizada às{' '}
                {new Date(activeTrip.lastKnownGps.timestampMs).toLocaleTimeString('pt-MZ')}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleDriverGpsPulse()}
                  className="h-8 px-3 rounded-lg bg-[#092452] hover:bg-[#123A7A] text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Navigation className="w-3 h-3 text-[#FB923C]" />
                  <span>Actualizar GPS Motociclista</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleDriverGpsPulse({
                      source: 'PASSAGEIRO_APOIO',
                      batteryLevelPct: 10,
                    })
                  }
                  className="h-8 px-2.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer"
                >
                  Simular Bateria Fraca (GPS Apoio)
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleDriverGpsPulse({
                      routeDeviationMeters: 950,
                    })
                  }
                  className="h-8 px-2.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px] cursor-pointer"
                >
                  Simular Desvio de Rota
                </button>

                <button
                  type="button"
                  onClick={handleCheckStaleGps}
                  className="h-8 px-2.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer"
                >
                  Simular GPS Sem Sinal
                </button>
              </div>
            </div>

            {/* Link Exclusivo e Seguro para Familiares */}
            <div className="md:col-span-5 p-3 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[#092452] flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>Link Exclusivo para Familiares</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    activeTrip.trackingLink.revoked
                      ? 'bg-red-100 text-red-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {activeTrip.trackingLink.revoked ? 'Revogado' : 'Validade Activa'}
                </span>
              </div>

              <p className="font-mono text-[10.5px] bg-white px-2.5 py-1.5 rounded-lg border border-blue-200 truncate text-slate-700">
                Token: {activeTrip.trackingLink.token}
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFamilyTokenTestInput(activeTrip.trackingLink.token);
                    setShowFamilyPortalModal(true);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#092452] text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3 h-3 text-[#FB923C]" />
                  <span>Abrir Portal do Familiar</span>
                </button>

                {!activeTrip.trackingLink.revoked && (
                  <button
                    type="button"
                    onClick={handleRevokeTrackingLink}
                    className="h-8 px-2.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Ban className="w-3 h-3" />
                    <span>Revogar Link</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Alertas de Desvio de Percurso com Pedido de Confirmação ao Utilizador */}
          {activeTrip.alerts.filter((a) => !a.resolved).length > 0 && (
            <div className="space-y-2">
              {activeTrip.alerts
                .filter((a) => !a.resolved)
                .map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      alert.severity === 'CRITICO'
                        ? 'bg-red-50 border-red-300 text-red-950'
                        : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}
                  >
                    <div>
                      <p className="font-black flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{alert.title}</span>
                      </p>
                      <p className="text-[11px] mt-0.5">{alert.description}</p>
                    </div>

                    {alert.requiresUserConfirmation && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTrip({
                              ...activeTrip,
                              alerts: activeTrip.alerts.map((a) =>
                                a.id === alert.id
                                  ? { ...a, userConfirmedSafe: true, resolved: true }
                                  : a
                              ),
                            });
                            setTripNotice('Desvio de percurso confirmado como seguro pelo utilizador.');
                          }}
                          className="h-8 px-3 rounded-lg bg-emerald-600 text-white font-bold text-[11px] cursor-pointer"
                        >
                          Estou Seguro (Confirmar Rota)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTriggerSos('PASSAGEIRO')}
                          className="h-8 px-3 rounded-lg bg-red-600 text-white font-bold text-[11px] cursor-pointer"
                        >
                          Accionar SOS!
                        </button>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          )}

          {/* BOTÃO SOS BILATERAL (PASSAGEIRO & MOTOCICLISTA) */}
          <div className="p-3.5 rounded-2xl bg-red-50/90 border-2 border-red-300 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-black text-red-900 uppercase flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                  <span>Botão SOS Bilateral de Emergência (1 Toque)</span>
                </h4>
                <p className="text-[11px] text-red-800">
                  Regista imediatamente o incidente, captura a última localização GPS e envia alerta
                  aos familiares de ambos e à Equipa de Segurança MOZFÁCIL.
                </p>
              </div>

              {!isNetworkOnline &&
                activeTrip.sosIncidents.some(
                  (i) =>
                    i.transmissionStatus === 'GUARDADO_LOCALMENTE_AGUARDANDO_REDE'
                ) && (
                  <button
                    type="button"
                    onClick={handleFlushOfflineSos}
                    className="h-8 px-3 rounded-lg bg-amber-600 text-white font-extrabold text-[11px] cursor-pointer"
                  >
                    Restabelecer Rede &amp; Transmitir SOS Pendente
                  </button>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleTriggerSos('PASSAGEIRO')}
                className="h-11 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>SOS Passageiro (Emergência)</span>
              </button>

              <button
                type="button"
                onClick={() => handleTriggerSos('MOTOCICLISTA')}
                className="h-11 px-4 rounded-xl bg-[#092452] hover:bg-[#123A7A] text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-[#FB923C]" />
                <span>SOS Motociclista (Emergência)</span>
              </button>

              <a
                href={`tel:${activeTrip.driver.phone.replace(/[^\d+]+/g, '')}`}
                className="h-11 px-4 rounded-xl bg-white hover:bg-red-100 border border-red-300 text-red-900 font-extrabold text-xs flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4 text-red-600" />
                <span>Chamada Rápida ({activeTrip.driver.phone})</span>
              </a>
            </div>
          </div>

          {/* SECÇÃO E: CONCLUSÃO DA VIAGEM, CONFIRMAÇÃO BILATERAL E AVALIAÇÃO */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-black text-[#092452] uppercase flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>5. Conclusão Segura da Viagem &amp; Avaliação Bilateral</span>
              </h4>
              {activeTrip.completedAtIso && (
                <span className="text-[11px] font-bold text-emerald-700">
                  Concluída às{' '}
                  {new Date(activeTrip.completedAtIso).toLocaleTimeString('pt-MZ')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleFinishTrip(true)}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmar Chegada Segura &amp; Encerrar GPS</span>
              </button>

              <button
                type="button"
                onClick={() => handleFinishTrip(false)}
                className="h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileWarning className="w-4 h-4" />
                <span>Não Confirmar Conclusão / Reportar Situação</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 items-center">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#092452]">
                <span>Avaliar Motociclista:</span>
                {[1, 2, 3, 4, 5].map((st) => (
                  <button
                    key={`p-star-${st}`}
                    type="button"
                    onClick={() => setPassengerStars(st)}
                    className="cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        st <= passengerStars
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 text-xs font-bold text-[#092452]">
                <span>Avaliar Passageiro:</span>
                {[1, 2, 3, 4, 5].map((st) => (
                  <button
                    key={`d-star-${st}`}
                    type="button"
                    onClick={() => setDriverStars(st)}
                    className="cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        st <= driverStars
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={incidentReportInput}
                onChange={(e) => setIncidentReportInput(e.target.value)}
                placeholder="Observação ou reporte de incidente (opcional)"
                className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL DO PORTAL DO LINK SEGURO PARA FAMILIARES (SOMENTE LEITURA) */}
      {showFamilyPortalModal && activeTrip && (
        <div
          onClick={() => setShowFamilyPortalModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-3.5 text-slate-800"
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-blue-100 text-[#092452]">
                  Portal Somente-Leitura do Familiar
                </span>
                <h3 className="text-sm font-black text-[#092452] mt-1">
                  MOZFÁCIL — Acompanhamento de Viagem Protegida
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFamilyPortalModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-600">
                Token Exclusivo do Link (teste também um token inválido para validar protecção):
              </label>
              <input
                type="text"
                value={familyTokenTestInput}
                onChange={(e) => setFamilyTokenTestInput(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
              />
            </div>

            {familyPortalView && !familyPortalView.authorized ? (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-800">
                🔒 {familyPortalView.error}
              </div>
            ) : (
              familyPortalView?.readOnlyView && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-[#092452]">
                      Viagem {familyPortalView.readOnlyView.tripCode}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10.5px]">
                      {familyPortalView.readOnlyView.state}
                    </span>
                  </div>
                  <p>
                    <strong>Passageiro:</strong>{' '}
                    {familyPortalView.readOnlyView.passengerName}
                  </p>
                  <p>
                    <strong>Motociclista:</strong>{' '}
                    {familyPortalView.readOnlyView.driverName} (
                    {familyPortalView.readOnlyView.driverPhone})
                  </p>
                  <p>
                    <strong>Motorizada &amp; Matrícula:</strong>{' '}
                    {familyPortalView.readOnlyView.motorcyclePlate} ·{' '}
                    {familyPortalView.readOnlyView.motorcycleBrand}
                  </p>
                  <p>
                    <strong>Trajecto:</strong> {familyPortalView.readOnlyView.origin} →{' '}
                    {familyPortalView.readOnlyView.destination}
                  </p>
                  <p>
                    <strong>Estado GPS:</strong>{' '}
                    {familyPortalView.readOnlyView.gpsStatus} (
                    {familyPortalView.readOnlyView.lastKnownGps.lat.toFixed(4)},{' '}
                    {familyPortalView.readOnlyView.lastKnownGps.lng.toFixed(4)})
                  </p>
                  <p className="text-[10.5px] text-slate-500 pt-1 border-t border-slate-200">
                    Este link é exclusivo, temporário e de visualização apenas — não permite alterar
                    ou controlar a viagem nem exibe documentos de identificação.
                  </p>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
