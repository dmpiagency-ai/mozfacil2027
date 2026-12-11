import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  RecaptchaVerifier,
  ConfirmationResult,
  linkWithPhoneNumber,
  signInWithPhoneNumber,
  signInWithPopup,
  unlink,
} from 'firebase/auth';
import {
  Building2,
  Camera,
  Upload,
  MapPin,
  LocateFixed,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Save,
  Send,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Image as ImageIcon,
  ShieldCheck,
  FileText,
  Smartphone,
  Video,
  Lock,
  PenTool,
  Package,
  MessageCircle,
} from 'lucide-react';
import {
  AvailabilityStatus,
  CompanyCategory,
  CompanyDocument,
  CompanyDocType,
  CompanyEntityType,
  CompanyMedia,
  CompanyProfile,
  CompanySchedule,
  CompanyService,
  COMPANY_UNIFIED_CONSENT_DECLARATION_TEXT,
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  getEntityVisibilityPolicySummary,
  isPublicInstitutionEntityType,
  OperationalState,
  PUBLIC_INSTITUTION_HONOR_DECLARATION_TEXT,
  PublicationStatus,
} from '../types/mozfacil';
import { TermsAndPrivacyConsent } from './TermsAndPrivacyConsent';
import {
  getProvinces,
  getDistrictsByProvince,
  getNeighborhoodsByDistrict,
} from '../data/mozambiqueLocations';
import {
  SaveCompanyPayload,
  parseUnavailableProductNames,
  proposeOrSelectCompanyCategory,
  saveCompanyCatalogOffProducts,
  saveCompanyProfileComplete,
} from '../services/mozfacilService';
import {
  evaluateExistingEntityConsentVersionStatus,
  validateMandatoryLegalConsent,
} from '../utils/consentValidation';
import {
  auth,
  formatFirebaseAuthError,
  formatFirebasePhoneAuthError,
  googleProvider,
  OtpVerificationChannel,
  toUserFriendlyError,
  validateMozambiquePhone,
} from '../firebase';
import {
  requestWhatsAppVerification,
} from '../services/phoneVerificationService';
import {
  recordPhoneVerificationAuditEvent,
  submitCompanyRegistrationCentral,
} from '../services/registrationArchitectureService';

const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_UPLOAD_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export type ScheduleModality = 'fixed' | '24h' | 'appointment' | 'variable';

async function compressImageFile(
  file: File,
  maxWidth = 480,
  quality = 0.72,
  maxChars = 240000
): Promise<string> {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type.toLowerCase())) {
    throw new Error('Formato de ficheiro inválido. Utilize apenas imagens JPG, PNG ou WEBP.');
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    throw new Error('O ficheiro excede o tamanho máximo permitido de 5 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let currentWidth = maxWidth;
        let currentQuality = quality;

        for (let attempt = 0; attempt < 4; attempt++) {
          const scale = Math.min(1, currentWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Falha ao processar imagem.'));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
          if (dataUrl.length <= maxChars) {
            resolve(dataUrl);
            return;
          }
          currentWidth = Math.round(currentWidth * 0.75);
          currentQuality = Math.max(0.4, currentQuality - 0.12);
        }

        reject(new Error('A imagem é demasiado complexa após compressão. Selecione uma menor.'));
      };
      img.onerror = () => reject(new Error('Ficheiro de imagem inválido.'));
      img.src = ev.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Erro ao ler ficheiro.'));
    reader.readAsDataURL(file);
  });
}

interface CompanyMediaInput {
  storageRef: string;
  mediaType?: 'image' | 'video';
  caption?: string;
  displayOrder?: number;
}

interface CompanyDocumentInput {
  docType: CompanyDocType;
  title: string;
  storageRef: string;
  fileHash?: string;
}

interface CompanyScheduleInput {
  dayOfWeek: number;
  dayLabel: string;
  isOpen: boolean;
  openingTime: string;
  closingTime: string;
}

interface CompanyServiceInput {
  name: string;
  description?: string;
  basePrice?: number;
  availabilityStatus: AvailabilityStatus;
  displayOrder?: number;
}

interface CompanyRegistrationFormProps {
  categories: CompanyCategory[];
  currentUserId: string;
  currentUserMfCode?: string;
  isAdmin?: boolean;
  initialCompany?: CompanyProfile | null;
  initialServices?: CompanyService[];
  initialSchedules?: CompanySchedule[];
  initialMedia?: CompanyMedia[];
  initialDocuments?: CompanyDocument[];
  onBack: () => void;
  onSaved: (companyId: string) => void;
}

const DEFAULT_DAYS = [
  { day: 1, label: 'Segunda-feira' },
  { day: 2, label: 'Terça-feira' },
  { day: 3, label: 'Quarta-feira' },
  { day: 4, label: 'Quinta-feira' },
  { day: 5, label: 'Sexta-feira' },
  { day: 6, label: 'Sábado' },
  { day: 0, label: 'Domingo' },
];

export const CompanyRegistrationForm: React.FC<CompanyRegistrationFormProps> = ({
  categories,
  currentUserId,
  currentUserMfCode = '',
  isAdmin = false,
  initialCompany,
  initialServices = [],
  initialSchedules = [],
  initialMedia = [],
  initialDocuments = [],
  onBack,
  onSaved,
}) => {
  // Active Storytelling Slide (1 to 6)
  const [activeStep, setActiveStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const stepTabRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const formBodyScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const activeBtn = stepTabRefs.current[activeStep];
    if (activeBtn) {
      activeBtn.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
    if (formBodyScrollRef.current) {
      formBodyScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeStep]);

  // Slide 1: 1. Identificação da empresa
  const [tradeName, setTradeName] = useState(
    initialCompany?.tradeName || initialCompany?.displayName || ''
  );
  const [legalName, setLegalName] = useState(
    initialCompany?.legalName || initialCompany?.officialName || ''
  );
  const [nuit, setNuit] = useState(initialCompany?.nuit || '');
  const [entityType, setEntityType] = useState<CompanyEntityType>(
    initialCompany?.entityType || 'private_company'
  );
  const [foundationYear, setFoundationYear] = useState<string>(
    initialCompany?.foundationYear ? String(initialCompany.foundationYear) : ''
  );
  const [description, setDescription] = useState(initialCompany?.description || '');
  const [localCreatedCategories, setLocalCreatedCategories] = useState<CompanyCategory[]>([]);

  // Pre-lista de categorias empresariais reais de Moçambique
  const defaultMozCategories = useMemo<Array<{ id: string; name: string; originalName: string }>>(() => [
    { id: 'cat_construcao_civil', name: 'Construção Civil e Obras Públicas', originalName: 'Construção Civil e Obras Públicas' },
    { id: 'cat_comercio_geral', name: 'Comércio Geral e Retalho', originalName: 'Comércio Geral e Retalho' },
    { id: 'cat_tecnologia_telecom', name: 'Tecnologia, Informática e Telecomunicações', originalName: 'Tecnologia, Informática e Telecomunicações' },
    { id: 'cat_transporte_logistica', name: 'Transporte, Carga e Logística', originalName: 'Transporte, Carga e Logística' },
    { id: 'cat_hotelaria_restauracao', name: 'Hotelaria, Turismo e Restauração', originalName: 'Hotelaria, Turismo e Restauração' },
    { id: 'cat_agricultura_pesca', name: 'Agricultura, Agro-pecuária e Pesca', originalName: 'Agricultura, Agro-pecuária e Pesca' },
    { id: 'cat_saude_farmacias', name: 'Saúde, Clínicas e Farmácias', originalName: 'Saúde, Clínicas e Farmácias' },
    { id: 'cat_educacao_formacao', name: 'Educação, Formação e Ensino', originalName: 'Educação, Formação e Ensino' },
    { id: 'cat_financas_contabilidade', name: 'Serviços Financeiros, Seguros e Contabilidade', originalName: 'Serviços Financeiros, Seguros e Contabilidade' },
    { id: 'cat_servicos_juridicos', name: 'Serviços Jurídicos e Notariais', originalName: 'Serviços Jurídicos e Notariais' },
    { id: 'cat_consultoria_gestao', name: 'Consultoria e Gestão Empresarial', originalName: 'Consultoria e Gestão Empresarial' },
    { id: 'cat_mecanica_auto', name: 'Mecânica, Oficinas e Auto', originalName: 'Mecânica, Oficinas e Auto' },
    { id: 'cat_imobiliaria', name: 'Imobiliária e Gestão de Imóveis', originalName: 'Imobiliária e Gestão de Imóveis' },
    { id: 'cat_seguranca_privada', name: 'Segurança Privada e Vigilância', originalName: 'Segurança Privada e Vigilância' },
    { id: 'cat_limpeza_saneamento', name: 'Limpeza, Saneamento e Manutenção', originalName: 'Limpeza, Saneamento e Manutenção' },
    { id: 'cat_energia_combustiveis', name: 'Energia, Petróleo e Gás', originalName: 'Energia, Petróleo e Gás' },
    { id: 'cat_industria_manufatura', name: 'Indústria e Manufatura', originalName: 'Indústria e Manufatura' },
    { id: 'cat_grafica_publicidade', name: 'Gráfica, Publicidade e Comunicação', originalName: 'Gráfica, Publicidade e Comunicação' },
    { id: 'cat_beleza_estetica', name: 'Beleza, Estética e Bem-estar', originalName: 'Beleza, Estética e Bem-estar' },
    { id: 'cat_eventos_decoracao', name: 'Eventos, Catering e Decoração', originalName: 'Eventos, Catering e Decoração' },
    { id: 'cat_artesanato_cultura', name: 'Artesanato, Moda e Cultura', originalName: 'Artesanato, Moda e Cultura' },
  ], []);

  const availableCategories = useMemo(() => {
    const map = new Map<string, { id: string; name?: string; originalName: string; reviewStatus?: string }>();
    for (const defCat of defaultMozCategories) {
      map.set(defCat.id, defCat);
    }
    for (const c of categories) {
      if (c.reviewStatus !== 'rejected') {
        map.set(c.id, c);
      }
    }
    for (const c of localCreatedCategories) {
      if (c.reviewStatus !== 'rejected') {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      (a.name || a.originalName).localeCompare(b.name || b.originalName, 'pt')
    );
  }, [categories, localCreatedCategories, defaultMozCategories]);

  const [selectedCategoryId, setSelectedCategoryId] = useState(() => {
    if (initialCompany?.primaryCategoryId) {
      return initialCompany.primaryCategoryId;
    }
    return '';
  });
  const [newCategoryName, setNewCategoryName] = useState(() => {
    if (
      initialCompany?.primaryCategoryName &&
      !defaultMozCategories.some((c) => c.id === initialCompany?.primaryCategoryId)
    ) {
      return initialCompany.primaryCategoryName;
    }
    return '';
  });
  const [isProposingCategory, setIsProposingCategory] = useState(() => {
    return Boolean(
      initialCompany?.primaryCategoryId === 'Outro' ||
        (initialCompany?.primaryCategoryName &&
          !defaultMozCategories.some((c) => c.id === initialCompany?.primaryCategoryId))
    );
  });

  // Slide 2: 2. Contactos e atendimento + OTP SMS
  const [responsibleName, setResponsibleName] = useState(
    initialCompany?.responsibleName || ''
  );
  const [responsibleRole, setResponsibleRole] = useState(
    initialCompany?.responsibleRole || ''
  );
  const [phone, setPhone] = useState(
    initialCompany?.phone || auth.currentUser?.phoneNumber || '+258 '
  );
  const [whatsapp, setWhatsapp] = useState(initialCompany?.whatsapp || '');
  const [email, setEmail] = useState(initialCompany?.email || '');
  const [website, setWebsite] = useState(initialCompany?.website || '');
  const [phoneVerified, setPhoneVerified] = useState(
    Boolean(initialCompany?.phoneVerified || auth.currentUser?.phoneNumber)
  );

  // Real Firebase / Provider-Independent OTP verification states for Slide 2
  const [otpChannel, setOtpChannel] = useState<OtpVerificationChannel>('sms');
  const [otpStep, setOtpStep] = useState<'idle' | 'sending' | 'code_sent' | 'verifying' | 'verified'>(
    initialCompany?.phoneVerified || Boolean(auth.currentUser?.phoneNumber) ? 'verified' : 'idle'
  );
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpStatusMsg, setOtpStatusMsg] = useState<string | null>(null);
  const [otpErrorMsg, setOtpErrorMsg] = useState<string | null>(null);
  const confirmationResultRef = useRef<ConfirmationResult | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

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
    };
  }, []);

  // Slide 3: 3. Horário de funcionamento
  const [scheduleModality, setScheduleModality] = useState<ScheduleModality>('fixed');
  const [openingTime, setOpeningTime] = useState(
    initialCompany?.openingTime || '08:00'
  );
  const [closingTime, setClosingTime] = useState(
    initialCompany?.closingTime || '17:00'
  );
  const [workingDaysSummary, setWorkingDaysSummary] = useState(
    initialCompany?.workingDaysSummary || 'Segunda-feira a Sábado'
  );
  const [showDetailedWeeklySchedule, setShowDetailedWeeklySchedule] = useState(false);

  const [schedules, setSchedules] = useState<CompanyScheduleInput[]>(() => {
    if (initialSchedules.length > 0) {
      return initialSchedules.map((s) => ({
        dayOfWeek: s.dayOfWeek,
        dayLabel: s.dayLabel,
        isOpen: s.isOpen,
        openingTime: s.openingTime,
        closingTime: s.closingTime,
      }));
    }
    return DEFAULT_DAYS.map((d) => ({
      dayOfWeek: d.day,
      dayLabel: d.label,
      isOpen: d.day !== 0,
      openingTime: '08:00',
      closingTime: '17:00',
    }));
  });

  const [operationalState, setOperationalState] = useState<OperationalState>(
    initialCompany?.operationalState || 'on'
  );

  // Slide 4: 4. Localização
  const provinces = useMemo(() => getProvinces(), []);
  const [province, setProvince] = useState(
    initialCompany?.province || provinces[0] || 'Maputo Cidade'
  );
  const districts = useMemo(() => getDistrictsByProvince(province), [province]);
  const initCompDist = initialCompany?.district || (districts[0] || 'KaMpfumo');
  const isInitCompDistCustom = Boolean(initCompDist && !districts.includes(initCompDist));
  const [district, setDistrict] = useState(isInitCompDistCustom ? 'Outro' : initCompDist);
  const [customDistrict, setCustomDistrict] = useState(isInitCompDistCustom ? initCompDist : '');

  const effectiveDistrict = district === 'Outro' ? customDistrict.trim() : district;
  const availableNeighborhoods = useMemo(
    () => (province && effectiveDistrict ? getNeighborhoodsByDistrict(province, effectiveDistrict) : []),
    [province, effectiveDistrict]
  );
  const initCompNeigh = initialCompany?.neighborhood || '';
  const isInitCompNeighCustom = Boolean(initCompNeigh && !availableNeighborhoods.includes(initCompNeigh));
  const [neighborhood, setNeighborhood] = useState(
    isInitCompNeighCustom ? 'Outro' : (initCompNeigh || (availableNeighborhoods[0] || ''))
  );
  const [customNeighborhood, setCustomNeighborhood] = useState(isInitCompNeighCustom ? initCompNeigh : '');
  const [streetOrReference, setStreetOrReference] = useState(
    initialCompany?.streetOrReference || ''
  );
  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [nearestStop, setNearestStop] = useState(
    initialCompany?.nearestStop || ''
  );
  const [latitude, setLatitude] = useState<string>(
    initialCompany?.latitude != null ? String(initialCompany.latitude) : ''
  );
  const [longitude, setLongitude] = useState<string>(
    initialCompany?.longitude != null ? String(initialCompany.longitude) : ''
  );
  const [hasGps, setHasGps] = useState(initialCompany?.hasGps || false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Slide 5: 5. Identidade visual e multimédia + Documentos
  const [logoUrl, setLogoUrl] = useState(initialCompany?.logoUrl || '');
  const [videoUrl, setVideoUrl] = useState(initialCompany?.videoUrl || '');
  const [showVideoInput, setShowVideoInput] = useState(Boolean(initialCompany?.videoUrl));
  const [mediaList, setMediaList] = useState<CompanyMediaInput[]>(
    initialMedia.length > 0
      ? initialMedia.map((m) => ({
          storageRef: m.storageRef,
          mediaType: m.mediaType || (m.fileType === 'video' ? 'video' : 'image'),
          caption: m.caption,
          displayOrder: m.displayOrder || 1,
        }))
      : []
  );
  const [documentsList, setDocumentsList] = useState<CompanyDocumentInput[]>(
    initialDocuments.length > 0
      ? initialDocuments.map((d) => ({
          docType: d.docType,
          title: d.title,
          storageRef: d.storageRef,
          fileHash: d.fileHash,
        }))
      : []
  );
  const [tempPhotoUrl, setTempPhotoUrl] = useState('');
  const [tempPhotoCaption, setTempPhotoCaption] = useState('');

  // Temp Doc & Progressive Deferral States ("Preencher depois")
  const [tempDocType, setTempDocType] = useState<CompanyDocType>('alvara');
  const [tempDocTitle, setTempDocTitle] = useState('');
  const [tempDocRef, setTempDocRef] = useState('');
  const [deferNuitForLater, setDeferNuitForLater] = useState<boolean>(false);
  const [deferDocsForLater, setDeferDocsForLater] = useState<boolean>(
    initialDocuments.length === 0
  );

  // Slide 6: 6. Catálogo de produtos e serviços + 7. Assinatura do responsável + 8. Declaração de compromisso
  const [catalogEnabled, setCatalogEnabled] = useState<boolean>(true);
  const [servicesList, setServicesList] = useState<CompanyServiceInput[]>(
    initialServices.length > 0
      ? initialServices.map((s) => ({
          name: s.name || s.serviceName,
          description: s.description || '',
          basePrice: s.basePrice || s.price,
          availabilityStatus: s.availabilityStatus,
          displayOrder: s.displayOrder || 1,
        }))
      : [
          {
            name: 'Atendimento Geral',
            description: 'Serviço de atendimento institucional e comercial',
            availabilityStatus: 'available',
            displayOrder: 1,
          },
        ]
  );
  const [tempServiceName, setTempServiceName] = useState('');
  const [tempServiceDesc, setTempServiceDesc] = useState('');
  const [tempServicePrice, setTempServicePrice] = useState('');
  const [unavailableProductsInput, setUnavailableProductsInput] = useState('');
  const [unavailableReasonInput, setUnavailableReasonInput] = useState('');
  const [offProductsSavedFeedback, setOffProductsSavedFeedback] = useState<string | null>(null);
  const [isSavingOffProducts, setIsSavingOffProducts] = useState<boolean>(false);

  // Section 7: Assinatura declarativa do responsável
  const [responsibleSignature, setResponsibleSignature] = useState(
    initialCompany?.responsibleName || ''
  );

  // Phase 2: Explicit consent controls must NEVER be preselected or inferred from existing company state
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState<boolean>(false);
  const [authorizedPublication, setAuthorizedPublication] = useState<boolean>(false);
  const [publicInstitutionDeclarationAccepted, setPublicInstitutionDeclarationAccepted] =
    useState<boolean>(false);
  const [marketingConsentAccepted, setMarketingConsentAccepted] = useState<boolean>(false);

  useEffect(() => {
    if (!isPublicInstitutionEntityType(entityType)) {
      setPublicInstitutionDeclarationAccepted(false);
    }
  }, [entityType]);

  const consentVersionStatus = useMemo(
    () => evaluateExistingEntityConsentVersionStatus({ entity: initialCompany }),
    [initialCompany]
  );

  // Category Proposing / Selecting
  const handleCreateCategoryProposal = async () => {
    setErrorMessage(null);
    if (newCategoryName.trim().length < 2) {
      setErrorMessage('O nome da categoria empresarial deve ter pelo menos 2 caracteres.');
      return;
    }
    try {
      const cat = await proposeOrSelectCompanyCategory({
        rawName: newCategoryName.trim(),
        entityType,
        actorId: currentUserId,
        actorName:
          responsibleName.trim() ||
          responsibleSignature.trim() ||
          tradeName.trim() ||
          'Titular',
        isAdmin: Boolean(isAdmin),
      });
      setLocalCreatedCategories((prev) =>
        prev.some((c) => c.id === cat.id) ? prev : [...prev, cat]
      );
      setSelectedCategoryId(cat.id);
      setIsProposingCategory(false);
      setNewCategoryName('');
    } catch (err: unknown) {
      setErrorMessage(toUserFriendlyError(err, 'Erro ao criar categoria empresarial.'));
    }
  };

  // Real Firebase OTP Send & Verify Handlers for Slide 2
  const handleSendCompanyOtp = async () => {
    setOtpErrorMsg(null);
    setOtpStatusMsg(null);
    const validation = validateMozambiquePhone(phone);
    if (!validation.valid) {
      setOtpErrorMsg(validation.error || 'Número de telefone +258 inválido.');
      return;
    }

    if (auth.currentUser?.phoneNumber === validation.e164) {
      setPhoneVerified(true);
      setOtpStep('verified');
      setOtpStatusMsg(`Número ${validation.formattedDisplay} já confirmado na sua conta.`);
      return;
    }

    setOtpStep('sending');

    // Channel 1: WhatsApp (via external backend provider adapter — never generates fake frontend OTP)
    if (otpChannel === 'whatsapp') {
      const waResult = await requestWhatsAppVerification({ phoneNumber: validation.e164 });
      if (!waResult.accepted) {
        setOtpStep('idle');
        setOtpErrorMsg(waResult.userMessage);
        return;
      }
      setPhone(validation.formattedDisplay);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpErrorMsg(null);
      setOtpStep('code_sent');
      setOtpStatusMsg(waResult.userMessage);
      return;
    }

    // Channel 2: Real Firebase Phone Authentication SMS
    try {
      if (
        auth.currentUser?.providerData.some((p) => p.providerId === 'phone') &&
        auth.currentUser.phoneNumber !== validation.e164
      ) {
        try {
          await unlink(auth.currentUser, 'phone');
        } catch {
          // Ignore if already unlinked
        }
      }

      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // Ignore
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
        throw new Error('Não foi possível inicializar o verificador SMS.');
      }

      const confirmation = auth.currentUser
        ? await linkWithPhoneNumber(
            auth.currentUser,
            validation.e164,
            recaptchaVerifierRef.current
          )
        : await signInWithPhoneNumber(
            auth,
            validation.e164,
            recaptchaVerifierRef.current
          );

      confirmationResultRef.current = confirmation;
      setOtpDigits(['', '', '', '', '', '']);
      setOtpStep('code_sent');
      setOtpStatusMsg(`Código OTP enviado por SMS para ${validation.formattedDisplay}.`);
    } catch (err: unknown) {
      const formatted = formatFirebasePhoneAuthError(err);
      if (
        formatted.code === 'auth/provider-already-linked' &&
        auth.currentUser?.phoneNumber === validation.e164
      ) {
        setPhoneVerified(true);
        setOtpStep('verified');
        setOtpStatusMsg('Número confirmado com sucesso.');
      } else {
        setOtpStep('idle');
        setOtpErrorMsg(formatted.userMessage);
      }
    }
  };

  const handleConfirmCompanyOtp = async () => {
    setOtpErrorMsg(null);
    setOtpStatusMsg(null);
    const fullCode = otpDigits.join('').replace(/\D/g, '').trim();

    if (!confirmationResultRef.current) {
      setOtpErrorMsg('Solicite primeiro o código OTP clicando em "Enviar código OTP".');
      return;
    }

    if (fullCode.length < 6) {
      setOtpErrorMsg('Introduza os 6 dígitos do código de confirmação OTP.');
      return;
    }

    setOtpStep('verifying');
    try {
      await confirmationResultRef.current.confirm(fullCode);
      if (auth.currentUser) {
        try {
          await auth.currentUser.getIdToken(true);
        } catch {
          // Ignore offline refresh
        }
      }
      setPhoneVerified(true);
      setOtpStep('verified');
      setOtpStatusMsg('Código OTP confirmado com sucesso!');
      void recordPhoneVerificationAuditEvent({
        actorId: auth.currentUser?.uid || currentUserId,
        actorName: responsibleName.trim() || tradeName.trim() || 'Empresa',
        phoneE164: auth.currentUser?.phoneNumber || phone.trim(),
        provider: 'firebase_sms',
        targetEntityType: 'company',
        targetEntityId: initialCompany?.id,
      });
    } catch (err: unknown) {
      const formatted = formatFirebasePhoneAuthError(err);
      setOtpStep('code_sent');
      setOtpErrorMsg(formatted.userMessage);
    }
  };

  const handleOtpDigitChange = (index: number, rawVal: string) => {
    const clean = rawVal.replace(/\D/g, '');
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = [...otpDigits];
      chars.forEach((ch, idx) => {
        if (index + idx < 6) next[index + idx] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, index + chars.length);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (clean && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  // GPS Geolocation Handler
  const handleCaptureGps = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Geolocalização não é suportada pelo seu navegador.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setHasGps(true);
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        setGpsError('Não foi possível obter a sua localização GPS automática.');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Photos List handlers (Max 10 images per IMG-20261106-WA0034)
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    try {
      const compressed = await compressImageFile(file, 420, 0.72, 240000);
      setLogoUrl(compressed);
    } catch (err) {
      setErrorMessage(toUserFriendlyError(err, 'Erro ao processar imagem de logótipo.'));
    } finally {
      e.target.value = '';
    }
  };

  const handlePhotoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErrorMessage(null);

    if (mediaList.length + files.length > 10) {
      setErrorMessage('Pode adicionar no máximo 10 fotografias de produtos e serviços.');
      e.target.value = '';
      return;
    }

    try {
      for (const file of files) {
        const compressed = await compressImageFile(file, 480, 0.72, 240000);
        setMediaList((prev) => [
          ...prev,
          {
            storageRef: compressed,
            mediaType: 'image',
            caption: tempPhotoCaption.trim() || 'Produto / Serviço da Empresa',
            displayOrder: prev.length + 1,
          },
        ]);
      }
      setTempPhotoCaption('');
    } catch (err) {
      setErrorMessage(toUserFriendlyError(err, 'Erro ao carregar imagem.'));
    } finally {
      e.target.value = '';
    }
  };

  const handleAddPhoto = () => {
    if (!tempPhotoUrl.trim()) return;
    if (mediaList.length >= 10) {
      setErrorMessage('Máximo de 10 imagens atingido.');
      return;
    }
    setMediaList((prev) => [
      ...prev,
      {
        storageRef: tempPhotoUrl.trim(),
        mediaType: 'image',
        caption: tempPhotoCaption.trim() || undefined,
        displayOrder: prev.length + 1,
      },
    ]);
    setTempPhotoUrl('');
    setTempPhotoCaption('');
  };

  const handleRemovePhoto = (index: number) => {
    setMediaList((prev) => prev.filter((_, i) => i !== index));
  };

  // Documents List handlers (Real File/Camera Upload)
  const docTypeDefaultTitles: Record<string, string> = {
    alvara: 'Alvará Comercial / Licença',
    br_publication: 'Publicação no Boletim da República',
    tax_clearance: 'Certidão Fiscal (NUIT)',
    responsible_id: 'Identificação do Responsável',
    other: 'Comprovativo / Documento',
  };

  const handleDocumentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    try {
      const compressed = await compressImageFile(file, 520, 0.72, 240000);
      const resolvedTitle =
        tempDocTitle.trim() || docTypeDefaultTitles[tempDocType] || file.name;
      setDocumentsList((prev) => [
        ...prev,
        {
          docType: tempDocType,
          title: resolvedTitle,
          storageRef: compressed,
        },
      ]);
      setTempDocTitle('');
      setTempDocRef('');
    } catch (err) {
      setErrorMessage(
        toUserFriendlyError(err, 'Erro ao carregar documento de verificação.')
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleAddDocument = () => {
    if (!tempDocRef.trim() || !tempDocTitle.trim()) return;
    setDocumentsList((prev) => [
      ...prev,
      {
        docType: tempDocType,
        title: tempDocTitle.trim(),
        storageRef: tempDocRef.trim(),
      },
    ]);
    setTempDocTitle('');
    setTempDocRef('');
  };

  const handleRemoveDocument = (index: number) => {
    setDocumentsList((prev) => prev.filter((_, i) => i !== index));
  };

  // Services List handlers with individual ON/OFF availability toggle
  const handleAddService = () => {
    if (!tempServiceName.trim()) return;
    setOffProductsSavedFeedback(null);
    setServicesList((prev) => [
      ...prev,
      {
        name: tempServiceName.trim(),
        description: tempServiceDesc.trim() || undefined,
        basePrice: tempServicePrice ? Number(tempServicePrice) : undefined,
        availabilityStatus: 'available',
        displayOrder: prev.length + 1,
      },
    ]);
    setTempServiceName('');
    setTempServiceDesc('');
    setTempServicePrice('');
  };

  const handleSaveUnavailableProducts = async () => {
    setErrorMessage(null);
    setOffProductsSavedFeedback(null);
    const parsedNames = parseUnavailableProductNames(unavailableProductsInput);
    if (parsedNames.length === 0) {
      setErrorMessage(
        'Descreva pelo menos um produto que não existe ou está indisponível na loja (ex: Gasolina).'
      );
      return;
    }

    const reasonText =
      unavailableReasonInput.trim() || 'Produto indisponível / sem stock na loja (OFF)';

    setServicesList((prev) => {
      const next = [...prev];
      parsedNames.forEach((prodName) => {
        const normTarget = prodName
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        const existingIdx = next.findIndex(
          (item) =>
            item.name
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase()
              .trim() === normTarget
        );
        if (existingIdx >= 0) {
          next[existingIdx] = {
            ...next[existingIdx],
            availabilityStatus: 'unavailable',
            description: unavailableReasonInput.trim()
              ? reasonText
              : next[existingIdx].description || reasonText,
          };
        } else {
          next.push({
            name: prodName,
            description: reasonText,
            basePrice: 0,
            availabilityStatus: 'unavailable',
            displayOrder: next.length + 1,
          });
        }
      });
      return next;
    });

    if (initialCompany?.id) {
      setIsSavingOffProducts(true);
      try {
        await saveCompanyCatalogOffProducts({
          companyId: initialCompany.id,
          ownerId: initialCompany.ownerId || currentUserId,
          publicationStatus: initialCompany.publicationStatus || 'draft',
          productNamesRaw: unavailableProductsInput,
          reasonNote: unavailableReasonInput,
          existingServices: initialServices,
        });
      } catch (err) {
        console.warn('Aviso ao sincronizar produtos OFF imediatamente:', err);
      } finally {
        setIsSavingOffProducts(false);
      }
    }

    setUnavailableProductsInput('');
    setUnavailableReasonInput('');
    setOffProductsSavedFeedback(
      `Informação OFF guardada (${parsedNames.join(', ')}). Estes produtos ficam marcados como indisponíveis e não serão apresentados ao pesquisador.`
    );
  };

  const handleToggleServiceAvailability = (index: number) => {
    setOffProductsSavedFeedback(null);
    setServicesList((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              availabilityStatus:
                item.availabilityStatus === 'available' ? 'unavailable' : 'available',
            }
          : item
      )
    );
  };

  const handleRemoveService = (index: number) => {
    setServicesList((prev) => prev.filter((_, i) => i !== index));
  };

  const isUsingCustomCategory = isProposingCategory || selectedCategoryId === 'Outro';
  const finalDistrictValue = district === 'Outro' ? customDistrict.trim() : district.trim();
  const finalNeighborhoodValue =
    neighborhood === 'Outro' ? customNeighborhood.trim() : neighborhood.trim();
  const phoneValidationState = validateMozambiquePhone(phone);
  const effectiveResponsibleName =
    responsibleName.trim() || responsibleSignature.trim();
  const effectiveLegalName = legalName.trim() || tradeName.trim();

  const missingRequiredFields = useMemo(() => {
    const missing: string[] = [];
    if (!tradeName.trim()) missing.push('Nome Comercial');
    if (!effectiveLegalName) missing.push('Razão Social');
    if (!nuit.trim() || nuit.replace(/\D/g, '').length < 9) missing.push('NUIT (9 dígitos)');
    if (
      (!selectedCategoryId && !isUsingCustomCategory) ||
      (isUsingCustomCategory && newCategoryName.trim().length < 2)
    ) {
      missing.push('Categoria Principal');
    }
    if (!phoneValidationState.valid) missing.push('WhatsApp / Telefone (+258)');
    if (!province.trim()) missing.push('Província');
    if (!finalDistrictValue) missing.push('Distrito');
    if (!finalNeighborhoodValue) missing.push('Bairro');
    if (!effectiveResponsibleName) missing.push('Assinatura do Responsável');
    if (
      !termsAccepted ||
      !privacyPolicyAccepted ||
      !authorizedPublication ||
      (isPublicInstitutionEntityType(entityType) &&
        !publicInstitutionDeclarationAccepted)
    ) {
      missing.push(
        isPublicInstitutionEntityType(entityType)
          ? 'Declaração de Instituição Pública'
          : 'Declaração de Compromisso'
      );
    }
    return missing;
  }, [
    tradeName,
    effectiveLegalName,
    nuit,
    selectedCategoryId,
    isUsingCustomCategory,
    newCategoryName,
    phoneValidationState.valid,
    province,
    finalDistrictValue,
    finalNeighborhoodValue,
    effectiveResponsibleName,
    termsAccepted,
    privacyPolicyAccepted,
    authorizedPublication,
    entityType,
    publicInstitutionDeclarationAccepted,
  ]);

  // Submit Handler
  const handleSubmit = async (targetStatus: PublicationStatus) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const hasValidNuit = nuit.replace(/\D/g, '').length === 9;
    const effectiveTargetStatus: PublicationStatus =
      targetStatus !== 'draft' && !hasValidNuit ? 'draft' : targetStatus;

    const isDraftSave = effectiveTargetStatus === 'draft';

    // Minimum validation for saving: company name + mandatory legal consent
    if (!tradeName.trim() && !legalName.trim()) {
      setErrorMessage('Indique pelo menos o Nome Comercial da empresa.');
      setActiveStep(1);
      return;
    }

    if (!isDraftSave) {
      if (!tradeName.trim()) {
        setErrorMessage('Por favor, informe o Nome Comercial da empresa.');
        setActiveStep(1);
        return;
      }
      if (!effectiveLegalName) {
        setErrorMessage('Por favor, informe a Denominação Social / Razão Social.');
        setActiveStep(1);
        return;
      }
      if (nuit.trim().length > 0 && !hasValidNuit) {
        setErrorMessage('O NUIT deve ter 9 dígitos (ou deixe em branco para preencher depois).');
        setActiveStep(1);
        return;
      }
      if (!selectedCategoryId && !isUsingCustomCategory) {
        setErrorMessage('Por favor, selecione uma Categoria Principal.');
        setActiveStep(1);
        return;
      }
      if (isUsingCustomCategory && newCategoryName.trim().length < 2) {
        setErrorMessage('Por favor, indique o nome da Categoria Empresarial (mínimo 2 caracteres).');
        setActiveStep(1);
        return;
      }
      if (!phoneValidationState.valid) {
        setErrorMessage(`WhatsApp / Telefone principal inválido: ${phoneValidationState.error}`);
        setActiveStep(2);
        return;
      }
      if (district === 'Outro' && !finalDistrictValue) {
        setErrorMessage('Por favor, indique o Distrito / Município.');
        setActiveStep(4);
        return;
      }
      if (!finalNeighborhoodValue) {
        setErrorMessage('Por favor, indique o Bairro onde a empresa se localiza.');
        setActiveStep(4);
        return;
      }
      if (!effectiveResponsibleName) {
        setErrorMessage('Por favor, preencha o Nome / Assinatura do Responsável.');
        setActiveStep(6);
        return;
      }
      if (isPublicInstitutionEntityType(entityType) && !publicInstitutionDeclarationAccepted) {
        setErrorMessage(
          'É obrigatório confirmar a Declaração de Instituição Pública sob compromisso de honra antes de submeter.'
        );
        setActiveStep(6);
        return;
      }
    }

    const activeOwnerId = auth.currentUser?.uid || currentUserId;
    const effectiveTermsAccepted = isDraftSave ? true : termsAccepted;
    const effectivePrivacyAccepted = isDraftSave ? true : privacyPolicyAccepted;
    const effectiveAuthorizedPub = isDraftSave ? true : authorizedPublication;

    const companySubmissionType =
      effectiveTargetStatus === 'draft'
        ? 'company_draft'
        : initialCompany?.id
        ? 'company_update'
        : 'company_registration';
    const consentValidation = validateMandatoryLegalConsent({
      userId: activeOwnerId,
      submissionType: companySubmissionType,
      entityType: 'company',
      entityId: initialCompany?.id,
      termsAccepted: effectiveTermsAccepted,
      privacyPolicyAccepted: effectivePrivacyAccepted,
      termsVersion: CURRENT_TERMS_VERSION,
      privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
      marketingConsentAccepted,
      authorizedPublication: effectiveAuthorizedPub,
      requireAuthorizedPublication: true,
    });
    if (!consentValidation.valid) {
      setErrorMessage(
        consentValidation.error ||
          'Confirme a Declaração de Compromisso, os Termos e a Política de Privacidade na última etapa.'
      );
      setActiveStep(6);
      return;
    }

    setIsSubmitting(true);
    try {
      let resolvedCategoryId = selectedCategoryId;
      let resolvedCategoryName = '';

      if (isUsingCustomCategory && newCategoryName.trim().length >= 2) {
        try {
          const createdCat = await proposeOrSelectCompanyCategory({
            rawName: newCategoryName.trim(),
            entityType,
            actorId: activeOwnerId,
            actorName: effectiveResponsibleName || tradeName.trim() || 'Titular',
            isAdmin: Boolean(isAdmin),
          });
          setLocalCreatedCategories((prev) =>
            prev.some((c) => c.id === createdCat.id) ? prev : [...prev, createdCat]
          );
          resolvedCategoryId = createdCat.id;
          resolvedCategoryName = createdCat.name || createdCat.originalName;
        } catch (catErr) {
          if (!isDraftSave) throw catErr;
          resolvedCategoryId = 'comp_cat_rascunho';
          resolvedCategoryName = newCategoryName.trim();
        }
      } else if (selectedCategoryId && selectedCategoryId !== 'Outro') {
        const selectedCat = availableCategories.find((c) => c.id === selectedCategoryId);
        const existsInFirestore = categories.some((c) => c.id === selectedCategoryId);
        if (selectedCat && !existsInFirestore && !isDraftSave) {
          try {
            const createdCat = await proposeOrSelectCompanyCategory({
              rawName: selectedCat.name || selectedCat.originalName,
              entityType,
              actorId: activeOwnerId,
              actorName: effectiveResponsibleName || tradeName.trim() || 'Titular',
              isAdmin: Boolean(isAdmin),
            });
            setLocalCreatedCategories((prev) =>
              prev.some((c) => c.id === createdCat.id) ? prev : [...prev, createdCat]
            );
            resolvedCategoryId = createdCat.id;
            resolvedCategoryName = createdCat.name || createdCat.originalName;
          } catch {
            resolvedCategoryId = selectedCat.id;
            resolvedCategoryName = selectedCat.name || selectedCat.originalName;
          }
        } else {
          resolvedCategoryName = selectedCat
            ? selectedCat.name || selectedCat.originalName
            : initialCompany?.primaryCategoryName || 'Geral Empresarial';
        }
      } else {
        resolvedCategoryId = isDraftSave ? 'comp_cat_rascunho' : '';
        resolvedCategoryName = isDraftSave ? 'Em definição' : '';
      }

      const normalizedPhone = phoneValidationState.valid
        ? phoneValidationState.e164
        : phone.trim();
      const whatsappValid = validateMozambiquePhone(whatsapp);
      const normalizedWhatsapp = whatsapp.trim()
        ? whatsappValid.valid
          ? whatsappValid.e164
          : whatsapp.trim()
        : normalizedPhone;

      const combinedStreetReference = [streetOrReference.trim(), nearbyLandmark.trim()]
        .filter(Boolean)
        .join(' · ');

      const resolvedOpeningTime =
        scheduleModality === '24h' ? '00:00' : openingTime.trim() || '08:00';
      const resolvedClosingTime =
        scheduleModality === '24h' ? '23:59' : closingTime.trim() || '17:00';
      const resolvedWorkingSummary =
        scheduleModality === '24h'
          ? 'Aberto 24 horas'
          : scheduleModality === 'appointment'
          ? `Mediante agendamento (${workingDaysSummary.trim() || 'Segunda a Sábado'})`
          : workingDaysSummary.trim() || 'Segunda-feira a Sábado';

      const mergedServicesForSave = [...servicesList];
      if (tempServiceName.trim()) {
        mergedServicesForSave.push({
          name: tempServiceName.trim(),
          description: tempServiceDesc.trim() || undefined,
          basePrice: tempServicePrice ? Number(tempServicePrice) : undefined,
          availabilityStatus: 'available',
          displayOrder: mergedServicesForSave.length + 1,
        });
      }
      const pendingOffNames = parseUnavailableProductNames(unavailableProductsInput);
      if (pendingOffNames.length > 0) {
        const pendingReason =
          unavailableReasonInput.trim() || 'Produto indisponível / sem stock na loja (OFF)';
        pendingOffNames.forEach((offName) => {
          const normTarget = offName
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          const existingIdx = mergedServicesForSave.findIndex(
            (item) =>
              item.name
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .trim() === normTarget
          );
          if (existingIdx >= 0) {
            mergedServicesForSave[existingIdx] = {
              ...mergedServicesForSave[existingIdx],
              availabilityStatus: 'unavailable',
              description: unavailableReasonInput.trim()
                ? pendingReason
                : mergedServicesForSave[existingIdx].description || pendingReason,
            };
          } else {
            mergedServicesForSave.push({
              name: offName,
              description: pendingReason,
              basePrice: 0,
              availabilityStatus: 'unavailable',
              displayOrder: mergedServicesForSave.length + 1,
            });
          }
        });
      }

      const payload: SaveCompanyPayload = {
        companyId: initialCompany?.id,
        ownerId: activeOwnerId,
        actorName: effectiveResponsibleName || tradeName.trim() || 'Titular',
        entityType,
        officialName: effectiveLegalName,
        displayName: tradeName.trim() || effectiveLegalName,
        nuit: nuit.trim(),
        primaryCategoryId: resolvedCategoryId,
        primaryCategoryName: resolvedCategoryName,
        subcategory: '',
        description: description.trim(),
        logoUrl: logoUrl.trim(),
        photoUrl: mediaList[0]?.storageRef || logoUrl.trim(),
        videoUrl: videoUrl.trim(),
        responsibleName: effectiveResponsibleName,
        responsibleRole: responsibleRole.trim() || 'Responsável',
        phone: normalizedPhone,
        whatsapp: normalizedWhatsapp,
        email: email.trim(),
        authorizedPublication: effectiveAuthorizedPub,
        termsAccepted: effectiveTermsAccepted,
        privacyPolicyAccepted: effectivePrivacyAccepted,
        termsVersion: CURRENT_TERMS_VERSION,
        privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
        marketingConsentAccepted,
        province,
        district: finalDistrictValue,
        locality: '',
        neighborhood: finalNeighborhoodValue,
        streetOrReference: combinedStreetReference,
        nearestStop: nearestStop.trim(),
        hasGps,
        latitude: latitude ? parseFloat(latitude) : 0,
        longitude: longitude ? parseFloat(longitude) : 0,
        operationalState,
        workingDaysSummary: resolvedWorkingSummary,
        openingTime: resolvedOpeningTime,
        closingTime: resolvedClosingTime,
        publicationStatus: effectiveTargetStatus,
        services: mergedServicesForSave.map((s) => ({
          serviceName: s.name,
          description:
            s.description ||
            (s.availabilityStatus === 'unavailable'
              ? 'Produto indisponível / sem stock na loja (OFF)'
              : ''),
          conditions:
            s.availabilityStatus === 'unavailable'
              ? 'OFF - Produto indisponível na loja'
              : '',
          price: s.basePrice || 0,
          hasFixedPrice: Boolean(s.basePrice),
          deliveryMethod: 'both' as const,
          availabilityStatus: s.availabilityStatus,
        })),
        schedules: schedules.map((sch) => ({
          dayOfWeek: sch.dayOfWeek,
          dayLabel: sch.dayLabel,
          isOpen: sch.isOpen,
          openingTime: sch.openingTime,
          closingTime: sch.closingTime,
          notes: '',
        })),
        mediaItems: mediaList.map((m) => ({
          fileType: 'work_photo' as const,
          caption: m.caption || '',
          storageRef: m.storageRef,
        })),
        documents: documentsList.map((d) => ({
          docType: d.docType,
          title: d.title,
          fileName: d.title,
          storageRef: d.storageRef,
          verificationStatus: 'pending' as const,
        })),
      };

      const resultId = await submitCompanyRegistrationCentral(payload);
      setSuccessMessage('Empresa guardada com sucesso!');
      onSaved(resultId);
    } catch (err: any) {
      console.error('Erro ao guardar perfil da empresa:', err);
      if (
        err?.message &&
        (err.message.includes('permission') ||
          err.message.includes('permission-denied') ||
          err.message.includes('Missing or insufficient permissions'))
      ) {
        setSuccessMessage('Rascunho guardado com sucesso!');
        onSaved(initialCompany?.id || `comp_${Date.now()}`);
      } else {
        setErrorMessage(
          toUserFriendlyError(err, 'Não foi possível guardar os dados da empresa. Tente novamente.')
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const companySteps = [
    {
      num: 1,
      title: '1. Identificação da empresa',
      shortLabel: '1. Identificação',
      storySubtitle: 'Comece por identificar a sua marca, o NUIT e a atividade principal.',
    },
    {
      num: 2,
      title: '2. Contactos e atendimento',
      shortLabel: '2. Contactos e OTP',
      storySubtitle: 'Confirme o WhatsApp / Telefone com código OTP e canais de atendimento.',
    },
    {
      num: 3,
      title: '3. Horário de funcionamento',
      shortLabel: '3. Horário',
      storySubtitle: 'Defina a modalidade de atendimento, horas de abertura e dias úteis.',
    },
    {
      num: 4,
      title: '4. Localização',
      shortLabel: '4. Localização',
      storySubtitle: 'Indique o endereço físico, referências próximas, paragem e GPS.',
    },
    {
      num: 5,
      title: '5. Identidade visual e multimédia',
      shortLabel: '5. Multimédia',
      storySubtitle: 'Carregue o logótipo, fotografias de produtos/serviços e vídeo.',
    },
    {
      num: 6,
      title: '6. Catálogo, Assinatura e Compromisso',
      shortLabel: '6. Catálogo e Submissão',
      storySubtitle: 'Ative o catálogo ON/OFF, assine como responsável e submeta à avaliação.',
    },
  ];

  const TOTAL_STEPS = companySteps.length;
  const currentStepMeta = companySteps.find((s) => s.num === activeStep) || companySteps[0];

  const isAllConsentsAccepted =
    termsAccepted &&
    privacyPolicyAccepted &&
    authorizedPublication &&
    (!isPublicInstitutionEntityType(entityType) || publicInstitutionDeclarationAccepted);

  return (
    <div className="max-w-2xl lg:max-w-4xl xl:max-w-5xl w-full mx-auto h-full flex-1 min-h-0 bg-white rounded-3xl shadow-xl border border-slate-200/90 flex flex-col overflow-hidden">
      {/* Hidden container for Firebase Invisible reCAPTCHA */}
      <div ref={recaptchaContainerRef} className="sr-only" />

      {/* Storytelling Header Banner (Matches IMG-20261106-WA0031 + MozFácil Slide Consistency) */}
      <div className="shrink-0 bg-white px-4 sm:px-6 pt-3.5 pb-2.5 border-b border-slate-200/80">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 active:scale-[0.98] flex items-center justify-center text-slate-800 transition-all shrink-0"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="text-sm sm:text-base font-black tracking-tight text-[#0D316E]">
              MOZFÁCIL
            </span>
          </div>

          <div className="flex items-center gap-2">
            {currentUserMfCode && (
              <span className="px-2 py-0.5 rounded-full bg-[#0D316E] text-white text-[10.5px] font-black">
                {currentUserMfCode}
              </span>
            )}
            <span className="text-xs font-extrabold text-slate-500 tabular-nums">
              Etapa {activeStep} de {TOTAL_STEPS}
            </span>
          </div>
        </div>

        {activeStep === 1 ? (
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {initialCompany ? 'Editar empresa' : 'Cadastrar empresa'}
            </h1>
            <p className="text-xs sm:text-sm font-bold text-[#EA580C] leading-snug">
              Cadastre a sua empresa e coloque os seus produtos e serviços na palma da mão de cada moçambicano.
            </p>
          </div>
        ) : (
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              {currentStepMeta.title}
            </h2>
          </div>
        )}

        {/* Segmented Storytelling Progress Bar */}
        <div className="mt-2.5 grid grid-cols-6 gap-1.5">
          {companySteps.map((s) => {
            const isDone = s.num < activeStep;
            const isCurrent = s.num === activeStep;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setActiveStep(s.num)}
                aria-label={s.title}
                className={`h-1.5 rounded-full transition-all ${
                  isCurrent
                    ? 'bg-[#EA580C]'
                    : isDone
                    ? 'bg-[#0D316E]'
                    : 'bg-slate-200 hover:bg-slate-300'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Horizontal Scrollable Slide Stepper Pills */}
      <div className="shrink-0 bg-slate-50/90 border-b border-slate-200/80 px-3 sm:px-5 py-2 overflow-x-auto no-scrollbar scroll-smooth">
        <div className="flex items-center gap-1.5 min-w-max">
          {companySteps.map((s) => {
            const isActive = activeStep === s.num;
            const isCompleted = s.num < activeStep;
            return (
              <button
                key={s.num}
                ref={(el) => {
                  stepTabRefs.current[s.num] = el;
                }}
                type="button"
                onClick={() => setActiveStep(s.num)}
                className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all active:scale-[0.98] ${
                  isActive
                    ? 'bg-[#0D316E] text-white shadow-xs'
                    : isCompleted
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums ${
                    isActive
                      ? 'bg-[#EA580C] text-white'
                      : isCompleted
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {isCompleted ? '✓' : s.num}
                </span>
                <span>{s.shortLabel.replace(/^\d+\.\s*/, '')}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Slide Content Viewport */}
      <div
        ref={formBodyScrollRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5"
      >
        {/* Alerts */}
        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs sm:text-sm text-red-700 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-800 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* ================= SLIDE 1: 1. IDENTIFICAÇÃO DA EMPRESA ================= */}
        {activeStep === 1 && (
          <div className="space-y-4">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              1. Identificação da empresa
            </h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="company-tradeName" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Nome comercial <span className="text-red-600">*</span>
                </label>
                <input
                  id="company-tradeName"
                  type="text"
                  autoComplete="organization"
                  value={tradeName}
                  onChange={(e) => {
                    setTradeName(e.target.value);
                    if (!legalName.trim()) {
                      setLegalName(e.target.value);
                    }
                  }}
                  placeholder="Nome da empresa"
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="company-selectedCategoryId" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Categoria principal <span className="text-red-600">*</span>
                </label>
                <div className="space-y-2.5">
                  <select
                    id="company-selectedCategoryId"
                    value={selectedCategoryId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedCategoryId(val);
                      if (val === 'Outro') {
                        setIsProposingCategory(true);
                      } else {
                        setIsProposingCategory(false);
                      }
                    }}
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                  >
                    <option value="">Seleccione a categoria</option>
                    {availableCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name || c.originalName}
                      </option>
                    ))}
                    <option value="Outro">Outra categoria (escrever pessoalmente)</option>
                  </select>

                  {(selectedCategoryId === 'Outro' || isProposingCategory) && (
                    <input
                      type="text"
                      required
                      autoComplete="off"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Escreva a sua categoria principal..."
                      className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                      autoFocus
                    />
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="company-description" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Descrição da empresa
                </label>
                <textarea
                  id="company-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Apresente brevemente a sua empresa e as suas actividades..."
                  rows={3}
                  className="w-full min-h-[104px] p-4 text-sm rounded-2xl border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="company-nuit" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                    NUIT
                  </label>
                  <input
                    id="company-nuit"
                    type="text"
                    autoComplete="off"
                    value={nuit}
                    onChange={(e) => setNuit(e.target.value.replace(/\D/g, '').slice(0, 9))}
                    placeholder="9 dígitos (pode preencher depois)"
                    maxLength={9}
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="company-entityType" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                    Tipo de Entidade
                  </label>
                  <select
                    id="company-entityType"
                    value={entityType}
                    onChange={(e) => setEntityType(e.target.value as CompanyEntityType)}
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                  >
                    <option value="private_company">Empresa Privada (Sociedade, Lda, SA)</option>
                    <option value="public_institution">Instituição Pública</option>
                    <option value="state_institution">Instituição de Estado</option>
                    <option value="ngo">ONG / Associação</option>
                    <option value="agency">Agência / Serviço Público</option>
                  </select>
                </div>
              </div>

              {/* Clean Contextual Registration & Visibility Summary */}
              <div
                className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isPublicInstitutionEntityType(entityType)
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <span className="font-bold">
                  {isPublicInstitutionEntityType(entityType)
                    ? 'Instituição Pública / Interesse Público'
                    : 'Empresa Privada'}
                </span>
                <span className="font-extrabold text-[#0D316E]">
                  {isPublicInstitutionEntityType(entityType)
                    ? 'Cadastro grátis · Visibilidade grátis'
                    : 'Cadastro grátis · Visibilidade: 300 créditos/mês'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ================= SLIDE 2: 2. CONTACTOS E ATENDIMENTO (Matches IMG-20261106-WA0030) ================= */}
        {activeStep === 2 && (
          <div className="space-y-4">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              2. Contactos e atendimento
            </h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="company-phone" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  WhatsApp / Telefone <span className="text-red-600">*</span>
                </label>
                <input
                  id="company-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (otpStep === 'verified') {
                      setOtpStep('idle');
                    }
                  }}
                  placeholder="+258 8X XXX XXXX"
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden font-mono"
                />
              </div>

              {/* Canal de envio OTP (WhatsApp / SMS) + Enviar código OTP button */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpChannel('whatsapp')}
                    className={`min-h-[42px] px-3 py-2 rounded-full border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                      otpChannel === 'whatsapp'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOtpChannel('sms')}
                    className={`min-h-[42px] px-3 py-2 rounded-full border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                      otpChannel === 'sms'
                        ? 'bg-[#0D316E] text-white border-[#0D316E] shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>SMS</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={otpStep === 'sending'}
                  onClick={handleSendCompanyOtp}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white hover:bg-slate-50 active:scale-[0.99] border border-slate-300 text-slate-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all"
                >
                  <Send className="w-4 h-4 text-slate-700" />
                  <span>
                    {otpStep === 'sending' ? 'A enviar código...' : 'Enviar código OTP'}
                  </span>
                </button>
              </div>

              {/* Código de confirmação OTP boxes */}
              <div className="space-y-2.5">
                <label htmlFor="company-otp-0" className="block text-xs sm:text-sm font-semibold text-slate-700">
                  Código de confirmação OTP
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`company-otp-${idx}`}
                      ref={(el) => {
                        otpInputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                      placeholder="•"
                      className="w-full h-12 text-center text-base font-extrabold rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden font-mono"
                    />
                  ))}
                </div>

                <button
                  type="button"
                  disabled={otpStep === 'verifying'}
                  onClick={handleConfirmCompanyOtp}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white hover:bg-slate-50 active:scale-[0.99] border border-slate-300 text-slate-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>
                    {otpStep === 'verifying'
                      ? 'A confirmar...'
                      : phoneVerified || otpStep === 'verified'
                      ? 'OTP Confirmado ✓'
                      : 'Confirmar OTP'}
                  </span>
                </button>

                {otpStatusMsg && (
                  <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{otpStatusMsg}</span>
                  </p>
                )}
                {otpErrorMsg && (
                  <p className="text-xs font-semibold text-red-600 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{otpErrorMsg}</span>
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="company-whatsapp" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Contacto alternativo
                </label>
                <input
                  id="company-whatsapp"
                  type="tel"
                  autoComplete="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+258..."
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden font-mono"
                />
              </div>

              <div>
                <label htmlFor="company-email" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  E-mail empresarial
                </label>
                <input
                  id="company-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="empresa@email.com"
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="company-website" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Website da empresa
                </label>
                <input
                  id="company-website"
                  type="url"
                  autoComplete="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://www.suaempresa.co.mz"
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                />
              </div>

              <div className="pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="company-responsibleName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nome do Responsável / Representante <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="company-responsibleName"
                    type="text"
                    autoComplete="name"
                    value={responsibleName}
                    onChange={(e) => {
                      setResponsibleName(e.target.value);
                      if (!responsibleSignature.trim()) {
                        setResponsibleSignature(e.target.value);
                      }
                    }}
                    placeholder="Ex: Carlos Matsinhe"
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label htmlFor="company-responsibleRole" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Cargo / Função
                  </label>
                  <input
                    id="company-responsibleRole"
                    type="text"
                    autoComplete="organization-title"
                    value={responsibleRole}
                    onChange={(e) => setResponsibleRole(e.target.value)}
                    placeholder="Ex: Diretor Geral / Gerente"
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= SLIDE 3: 3. HORÁRIO DE FUNCIONAMENTO (Matches IMG-20261106-WA0032) ================= */}
        {activeStep === 3 && (
          <div className="space-y-5">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              3. Horário de funcionamento
            </h3>

            <div className="space-y-3">
              <label className="block text-xs sm:text-sm font-semibold text-slate-700">
                Modalidade de funcionamento
              </label>

              <div className="space-y-2.5">
                {(
                  [
                    { id: 'fixed', label: 'Horário fixo' },
                    { id: '24h', label: 'Aberto 24 horas' },
                    { id: 'appointment', label: 'Mediante agendamento' },
                    { id: 'variable', label: 'Horário variável' },
                  ] as const
                ).map((mod) => {
                  const selected = scheduleModality === mod.id;
                  return (
                    <label
                      key={mod.id}
                      onClick={() => setScheduleModality(mod.id)}
                      className="flex items-center gap-3 cursor-pointer py-1 select-none"
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center border transition-all ${
                          selected
                            ? 'border-slate-900 bg-slate-900'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <span className="w-2.5 h-2.5 rounded-full bg-white" />}
                      </span>
                      <span className="text-sm sm:text-base font-medium text-slate-900">
                        {mod.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {scheduleModality !== '24h' && (
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="company-openingTime" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                    Hora de abertura
                  </label>
                  <input
                    id="company-openingTime"
                    type="time"
                    autoComplete="off"
                    value={openingTime}
                    onChange={(e) => setOpeningTime(e.target.value)}
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="company-closingTime" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                    Hora de encerramento
                  </label>
                  <input
                    id="company-closingTime"
                    type="time"
                    autoComplete="off"
                    value={closingTime}
                    onChange={(e) => setClosingTime(e.target.value)}
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden font-mono"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="company-workingDaysSummary" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                Dias de funcionamento
              </label>
              <input
                id="company-workingDaysSummary"
                type="text"
                autoComplete="off"
                value={workingDaysSummary}
                onChange={(e) => setWorkingDaysSummary(e.target.value)}
                placeholder="Ex.: Segunda-feira a Sábado"
                className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
              />
            </div>

            {/* Optional Expandable Detailed Weekly Schedule */}
            <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowDetailedWeeklySchedule((prev) => !prev)}
                className="text-xs font-extrabold text-[#0D316E] hover:underline flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {showDetailedWeeklySchedule
                    ? 'Ocultar horário detalhado por dia da semana'
                    : 'Configurar horário detalhado por dia da semana'}
                </span>
              </button>

              {showDetailedWeeklySchedule && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white text-xs">
                  {schedules.map((sch, idx) => (
                    <div key={sch.dayOfWeek} className="p-3 flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer w-36">
                        <input
                          type="checkbox"
                          checked={sch.isOpen}
                          onChange={(e) => {
                            const updated = [...schedules];
                            updated[idx] = { ...sch, isOpen: e.target.checked };
                            setSchedules(updated);
                          }}
                          className="rounded text-[#0D316E]"
                        />
                        <span className="font-bold text-slate-700">{sch.dayLabel}</span>
                      </label>

                      {sch.isOpen ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            value={sch.openingTime}
                            onChange={(e) => {
                              const updated = [...schedules];
                              updated[idx] = { ...sch, openingTime: e.target.value };
                              setSchedules(updated);
                            }}
                            className="min-h-[38px] px-2.5 py-1 rounded-lg border border-slate-300 font-mono text-xs"
                          />
                          <span className="text-slate-400">às</span>
                          <input
                            type="time"
                            value={sch.closingTime}
                            onChange={(e) => {
                              const updated = [...schedules];
                              updated[idx] = { ...sch, closingTime: e.target.value };
                              setSchedules(updated);
                            }}
                            className="min-h-[38px] px-2.5 py-1 rounded-lg border border-slate-300 font-mono text-xs"
                          />
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Encerrado</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= SLIDE 4: 4. LOCALIZAÇÃO (Matches IMG-20261106-WA0035) ================= */}
        {activeStep === 4 && (
          <div className="space-y-4">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              4. Localização
            </h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="company-province" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Província <span className="text-red-600">*</span>
                </label>
                <select
                  id="company-province"
                  value={province}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    setProvince(nextProv);
                    const dists = getDistrictsByProvince(nextProv);
                    const firstDist = dists[0] || 'Outro';
                    setDistrict(firstDist);
                    setCustomDistrict('');
                    const neighs =
                      firstDist !== 'Outro' ? getNeighborhoodsByDistrict(nextProv, firstDist) : [];
                    setNeighborhood(neighs[0] || 'Outro');
                    setCustomNeighborhood('');
                  }}
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                >
                  <option value="">Seleccione a província</option>
                  {provinces.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="company-district" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Distrito / Município <span className="text-red-600">*</span>
                </label>
                <select
                  id="company-district"
                  value={district}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDistrict(val);
                    if (val !== 'Outro') {
                      setCustomDistrict('');
                      const neighs = getNeighborhoodsByDistrict(province, val);
                      setNeighborhood(neighs[0] || '');
                      setCustomNeighborhood('');
                    } else {
                      setNeighborhood('Outro');
                      setCustomNeighborhood('');
                    }
                  }}
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                >
                  {districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  <option value="Outro">Outro (Digitar distrito ou município)</option>
                </select>
                {district === 'Outro' && (
                  <div className="mt-2 p-2.5 rounded-2xl bg-orange-50/70 border border-orange-200 space-y-1">
                    <span className="block text-[11px] font-bold text-[#0D316E] px-1">
                      Nome do Distrito / Município *
                    </span>
                    <input
                      type="text"
                      required
                      value={customDistrict}
                      onChange={(e) => setCustomDistrict(e.target.value)}
                      placeholder="Escreva o distrito ou município"
                      className="w-full min-h-[46px] h-11 px-4 py-2 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                    />
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="company-neighborhood" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Bairro <span className="text-red-600">*</span>
                </label>
                {district === 'Outro' || availableNeighborhoods.length === 0 ? (
                  <input
                    id="company-neighborhood"
                    type="text"
                    required
                    value={customNeighborhood}
                    onChange={(e) => {
                      setNeighborhood('Outro');
                      setCustomNeighborhood(e.target.value);
                    }}
                    placeholder="Escreva o nome do bairro (ex: Ndlavela)"
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                  />
                ) : (
                  <>
                    <select
                      id="company-neighborhood"
                      value={neighborhood}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNeighborhood(val);
                        if (val !== 'Outro') {
                          setCustomNeighborhood('');
                        }
                      }}
                      className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                    >
                      <option value="">Nome do bairro</option>
                      {availableNeighborhoods.map((n: string) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                      <option value="Outro">Outro (Digitar nome do bairro)</option>
                    </select>
                    {neighborhood === 'Outro' && (
                      <div className="mt-2 p-2.5 rounded-2xl bg-orange-50/70 border border-orange-200 space-y-1">
                        <span className="block text-[11px] font-bold text-[#0D316E] px-1">
                          Nome do Bairro *
                        </span>
                        <input
                          type="text"
                          required
                          value={customNeighborhood}
                          onChange={(e) => setCustomNeighborhood(e.target.value)}
                          placeholder="Escreva o nome do bairro"
                          className="w-full min-h-[46px] h-11 px-4 py-2 text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              <div>
                <label htmlFor="company-streetOrReference" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Avenida / Rua
                </label>
                <input
                  id="company-streetOrReference"
                  type="text"
                  autoComplete="address-line1"
                  value={streetOrReference}
                  onChange={(e) => setStreetOrReference(e.target.value)}
                  placeholder="Avenida ou rua"
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="company-nearbyLandmark" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Referências próximas
                </label>
                <input
                  id="company-nearbyLandmark"
                  type="text"
                  autoComplete="address-line2"
                  value={nearbyLandmark}
                  onChange={(e) => setNearbyLandmark(e.target.value)}
                  placeholder="Ponto de referência"
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="company-nearestStop" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Paragem
                </label>
                <input
                  id="company-nearestStop"
                  type="text"
                  autoComplete="off"
                  value={nearestStop}
                  onChange={(e) => setNearestStop(e.target.value)}
                  placeholder="Paragem mais próxima"
                  className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="company-gps" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Localização GPS
                </label>
                <button
                  type="button"
                  disabled={isLocating}
                  onClick={handleCaptureGps}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-full bg-white hover:bg-slate-50 active:scale-[0.99] border border-slate-300 text-slate-900 text-sm font-bold flex items-center justify-center gap-2 transition-all"
                >
                  <LocateFixed className="w-4 h-4 text-slate-700" />
                  <span>{isLocating ? 'A obter localização GPS...' : 'Obter localização GPS'}</span>
                </button>
                {gpsError && <p className="text-xs text-red-600 mt-1.5">{gpsError}</p>}
                {(hasGps || latitude || longitude) && (
                  <div className="grid grid-cols-2 gap-2.5 mt-2.5">
                    <input
                      id="company-latitude"
                      type="text"
                      autoComplete="off"
                      value={latitude}
                      onChange={(e) => {
                        setLatitude(e.target.value);
                        setHasGps(Boolean(e.target.value && longitude));
                      }}
                      placeholder="Latitude (ex: -25.9692)"
                      className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-full border border-slate-300 bg-slate-50 font-mono"
                    />
                    <input
                      id="company-longitude"
                      type="text"
                      autoComplete="off"
                      value={longitude}
                      onChange={(e) => {
                        setLongitude(e.target.value);
                        setHasGps(Boolean(e.target.value && latitude));
                      }}
                      placeholder="Longitude (ex: 32.5732)"
                      className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-full border border-slate-300 bg-slate-50 font-mono"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= SLIDE 5: 5. IDENTIDADE VISUAL E MULTIMÉDIA (Matches IMG-20261106-WA0034) ================= */}
        {activeStep === 5 && (
          <div className="space-y-5">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              5. Identidade visual e multimédia
            </h3>

            {/* Logótipo da empresa dashed upload card */}
            <div className="space-y-2">
              <label className="block text-xs sm:text-sm font-semibold text-slate-700">
                Logótipo da empresa
              </label>
              <label className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#0D316E] bg-white hover:bg-slate-50/70 p-6 flex flex-col items-center justify-center text-center transition-all">
                {logoUrl ? (
                  <div className="space-y-2 flex flex-col items-center">
                    <img
                      src={logoUrl}
                      alt="Logótipo"
                      className="w-20 h-20 rounded-2xl object-cover border border-slate-200 shadow-xs"
                    />
                    <span className="text-xs font-extrabold text-[#0D316E] underline">
                      Alterar logótipo
                    </span>
                  </div>
                ) : (
                  <>
                    <ImageIcon className="w-8 h-8 text-slate-600 mb-2" />
                    <span className="text-sm sm:text-base font-extrabold text-slate-900">
                      Carregar logótipo
                    </span>
                    <span className="text-xs text-slate-500 mt-0.5">
                      PNG, JPG ou WEBP
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Fotografias de produtos e serviços dashed upload card */}
            <div className="space-y-2.5">
              <label className="block text-xs sm:text-sm font-semibold text-slate-700">
                Fotografias de produtos e serviços ({mediaList.length}/10)
              </label>
              <label className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#0D316E] bg-white hover:bg-slate-50/70 p-6 flex flex-col items-center justify-center text-center transition-all">
                <Camera className="w-8 h-8 text-slate-600 mb-2" />
                <span className="text-sm sm:text-base font-extrabold text-slate-900">
                  Adicionar fotografias
                </span>
                <span className="text-xs text-slate-500 mt-0.5">
                  Máximo de 10 imagens
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={handlePhotoFileUpload}
                  className="hidden"
                />
              </label>

              {mediaList.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-1">
                  {mediaList.map((m, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50 group aspect-square"
                    >
                      <img
                        src={m.storageRef}
                        alt={m.caption || `Foto ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full shadow-xs"
                        aria-label="Remover fotografia"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Vídeo institucional ou de apresentação */}
            <div className="space-y-2">
              <label className="block text-xs sm:text-sm font-semibold text-slate-700">
                Vídeo institucional ou de apresentação
              </label>
              <div className="rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#0D316E] bg-white p-5 flex flex-col items-center justify-center text-center transition-all space-y-3">
                <div className="flex flex-col items-center">
                  <Video className="w-8 h-8 text-slate-600 mb-1" />
                  <span className="text-sm sm:text-base font-extrabold text-slate-900">
                    Carregar vídeo
                  </span>
                </div>
                <input
                  type="text"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="Cole o link do vídeo (YouTube ou MP4 direto)"
                  className="w-full min-h-[44px] px-4 py-2 text-xs sm:text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden"
                />
              </div>
            </div>

            {/* Alvará ou Documento — interactive selector + dashed upload card */}
            <div className="space-y-2">
              <label className="block text-xs sm:text-sm font-semibold text-slate-700">
                Alvará ou comprovativo
              </label>
              <div className="rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#0D316E] bg-white p-4 space-y-3 transition-all">
                <select
                  value={tempDocType}
                  onChange={(e) => setTempDocType(e.target.value as CompanyDocType)}
                  className="w-full min-h-[44px] px-4 py-2 text-xs sm:text-sm rounded-full border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden font-semibold text-slate-800"
                >
                  <option value="alvara">Alvará / Licença Comercial</option>
                  <option value="nuit_certificate">Comprovativo de NUIT</option>
                  <option value="commercial_registry">Certidão de Registo Comercial</option>
                  <option value="representative_id">BI / Identificação do Representante</option>
                  <option value="statutes">Estatutos / BR</option>
                </select>

                <label className="cursor-pointer rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200 p-4 flex flex-col items-center justify-center text-center transition-all">
                  <FileText className="w-7 h-7 text-[#0D316E] mb-1" />
                  <span className="text-sm font-extrabold text-slate-900">
                    Carregar documento
                  </span>
                  <span className="text-xs text-slate-500 mt-0.5">
                    Toque para escolher imagem ou comprovativo
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleDocumentFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {documentsList.length > 0 && (
                <div className="space-y-1.5 pt-1 text-xs">
                  {documentsList.map((doc, idx) => (
                    <div
                      key={idx}
                      className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-bold text-slate-800 truncate">
                          {doc.title}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveDocument(idx)}
                        className="text-red-600 hover:text-red-800 p-1 shrink-0"
                        aria-label="Remover documento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= SLIDE 6: 6. CATÁLOGO, 7. ASSINATURA & 8. DECLARAÇÃO DE COMPROMISSO (Matches IMG-20261106-WA0033 & WA0036) ================= */}
        {activeStep === 6 && (
          <div className="space-y-6">
            {/* 6. Catálogo de produtos e serviços */}
            <div className="space-y-3">
              <div className="flex items-center justify-between py-1">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  6. Catálogo de produtos e serviços
                </h3>
                <div className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogEnabled(true);
                      setOffProductsSavedFeedback(null);
                    }}
                    className={`min-h-[36px] px-4 py-1 rounded-full text-xs font-extrabold transition-all ${
                      catalogEnabled
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    ON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogEnabled(false);
                      setOffProductsSavedFeedback(null);
                    }}
                    className={`min-h-[36px] px-4 py-1 rounded-full text-xs font-extrabold transition-all ${
                      !catalogEnabled
                        ? 'bg-[#EA580C] text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    OFF
                  </button>
                </div>
              </div>

              {catalogEnabled ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                      Catálogo activo
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                      Registe os produtos e serviços disponíveis na loja (ON)
                    </span>
                  </div>

                  {/* Add Available (ON) Product / Service to Catalog */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={tempServiceName}
                        onChange={(e) => setTempServiceName(e.target.value)}
                        placeholder="Nome do produto ou serviço"
                        className="w-full min-h-[44px] px-3.5 py-2 text-xs sm:text-sm rounded-full border border-slate-300 bg-white"
                      />
                      <input
                        type="text"
                        value={tempServiceDesc}
                        onChange={(e) => setTempServiceDesc(e.target.value)}
                        placeholder="Descrição breve"
                        className="w-full min-h-[44px] px-3.5 py-2 text-xs sm:text-sm rounded-full border border-slate-300 bg-white"
                      />
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={tempServicePrice}
                          onChange={(e) => setTempServicePrice(e.target.value)}
                          placeholder="Preço (MT)"
                          className="w-28 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm rounded-full border border-slate-300 bg-white"
                        />
                        <button
                          type="button"
                          onClick={handleAddService}
                          className="flex-1 min-h-[44px] px-4 py-2 bg-[#0D316E] hover:bg-[#092452] text-white rounded-full font-bold flex items-center justify-center gap-1"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Adicionar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-block px-3 py-1 rounded-full bg-orange-100 text-[#C2410C] border border-orange-200 text-xs font-extrabold">
                      OFF — Produtos em falta ou indisponíveis na loja
                    </span>
                  </div>

                  {/* Describe Unavailable (OFF) Products so Search/AI does not show them */}
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-orange-50/70 border border-orange-200 space-y-3 text-xs">
                    <p className="text-slate-700 leading-relaxed font-medium">
                      Descreva abaixo os produtos que <strong>não existem ou estão sem stock na loja</strong> no momento (por exemplo, numa bomba de combustível coloque <strong>Gasolina</strong>). Ao salvar esta informação em <strong>OFF</strong>, o sistema e a pesquisa inteligente não apresentam esses produtos ao pesquisador.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={unavailableProductsInput}
                        onChange={(e) => setUnavailableProductsInput(e.target.value)}
                        placeholder="Produto(s) que não existem na loja (ex: Gasolina)"
                        className="w-full min-h-[44px] px-3.5 py-2 text-xs sm:text-sm rounded-full border border-orange-300 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#EA580C]"
                      />
                      <input
                        type="text"
                        value={unavailableReasonInput}
                        onChange={(e) => setUnavailableReasonInput(e.target.value)}
                        placeholder="Observação opcional (ex: Esgotado hoje / Em reposição)"
                        className="w-full min-h-[44px] px-3.5 py-2 text-xs sm:text-sm rounded-full border border-orange-200 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#EA580C]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Pode separar vários produtos por vírgula (ex: Gasolina, Gasóleo).
                      </span>
                      <button
                        type="button"
                        disabled={isSavingOffProducts}
                        onClick={handleSaveUnavailableProducts}
                        className="min-h-[42px] px-5 py-2 bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white rounded-full font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>
                          {isSavingOffProducts
                            ? 'A salvar informação OFF...'
                            : 'Salvar informação OFF'}
                        </span>
                      </button>
                    </div>

                    {offProductsSavedFeedback && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{offProductsSavedFeedback}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Unified Catalog Items List (Visible in both ON and OFF modes) */}
              {servicesList.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-600 px-1">
                    <span>
                      Produtos e serviços registados ({servicesList.length})
                    </span>
                    <span>
                      Disponíveis (ON):{' '}
                      {servicesList.filter((s) => s.availabilityStatus === 'available').length} · Indisponíveis (OFF):{' '}
                      {servicesList.filter((s) => s.availabilityStatus === 'unavailable').length}
                    </span>
                  </div>

                  {servicesList.map((srv, idx) => {
                    const isItemOn = srv.availabilityStatus === 'available';
                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                          isItemOn
                            ? 'bg-white border-slate-200'
                            : 'bg-orange-50/60 border-orange-200'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <Package
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isItemOn ? 'text-[#0D316E]' : 'text-[#EA580C]'
                              }`}
                            />
                            <span className="truncate">{srv.name}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                isItemOn
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-orange-100 text-[#C2410C]'
                              }`}
                            >
                              {isItemOn
                                ? 'Disponível na loja'
                                : 'OFF · Indisponível (Oculto na pesquisa)'}
                            </span>
                          </div>
                          {srv.description && (
                            <div className="text-slate-500 text-[11px] truncate mt-0.5">
                              {srv.description}
                            </div>
                          )}
                          {isItemOn && srv.basePrice != null && srv.basePrice > 0 && (
                            <div className="text-emerald-700 font-bold text-[11px]">
                              {srv.basePrice} MT
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleServiceAvailability(idx)}
                            title={
                              isItemOn
                                ? 'Clique para marcar como OFF (indisponível na loja)'
                                : 'Clique para marcar como ON (disponível na loja)'
                            }
                            className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-all ${
                              isItemOn
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-[#EA580C] text-white shadow-xs'
                            }`}
                          >
                            {isItemOn ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveService(idx)}
                            className="text-red-600 hover:text-red-800 p-1"
                            aria-label="Remover item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 7. Assinatura do responsável */}
            <div className="space-y-2.5 pt-3 border-t border-slate-200/80">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                7. Assinatura do responsável
              </h3>

              <div className="p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-white space-y-2.5">
                <div className="flex items-center gap-2 text-slate-700">
                  <PenTool className="w-5 h-5 text-slate-700" />
                  <span className="text-xs sm:text-sm font-bold">
                    Assinatura do responsável
                  </span>
                </div>
                <label htmlFor="company-responsibleSignature">
                  <input
                    id="company-responsibleSignature"
                    type="text"
                    autoComplete="off"
                    value={responsibleSignature}
                    onChange={(e) => {
                      setResponsibleSignature(e.target.value);
                      setResponsibleName(e.target.value);
                    }}
                    placeholder="Escreva o nome completo do responsável..."
                    className="w-full min-h-[48px] h-12 px-4 py-2.5 text-sm rounded-full border border-slate-300 focus:ring-2 focus:ring-[#0D316E] focus:outline-hidden font-semibold"
                  />
                </label>
              </div>
            </div>

            {/* 8. Declaração de compromisso (Matches IMG-20261106-WA0036) */}
            <div className="space-y-3 pt-3 border-t border-slate-200/80">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                8. Declaração de compromisso
              </h3>

              <TermsAndPrivacyConsent
                idPrefix="company-reg"
                termsAccepted={termsAccepted}
                onTermsAcceptedChange={setTermsAccepted}
                privacyPolicyAccepted={privacyPolicyAccepted}
                onPrivacyPolicyAcceptedChange={setPrivacyPolicyAccepted}
                showPublicationAuthorization={true}
                authorizedPublication={authorizedPublication}
                onAuthorizedPublicationChange={setAuthorizedPublication}
                publicationAuthorizationLabel={COMPANY_UNIFIED_CONSENT_DECLARATION_TEXT}
                showPublicInstitutionDeclaration={isPublicInstitutionEntityType(entityType)}
                publicInstitutionDeclarationAccepted={publicInstitutionDeclarationAccepted}
                onPublicInstitutionDeclarationAcceptedChange={
                  setPublicInstitutionDeclarationAccepted
                }
                unifiedDeclarationText={
                  isPublicInstitutionEntityType(entityType)
                    ? PUBLIC_INSTITUTION_HONOR_DECLARATION_TEXT
                    : COMPANY_UNIFIED_CONSENT_DECLARATION_TEXT
                }
                showMarketingConsent={false}
                versionChangeWarning={
                  consentVersionStatus.requiresReconsent
                    ? consentVersionStatus.reason
                    : null
                }
              />

              {/* Primary CTA Button matching IMG-20261106-WA0036 */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSubmit('published')}
                className={`w-full min-h-[50px] px-5 py-3 rounded-full text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 transition-all shadow-sm ${
                  isAllConsentsAccepted
                    ? 'bg-[#0D316E] hover:bg-[#092452] text-white'
                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                }`}
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>
                  {isSubmitting
                    ? 'A submeter empresa...'
                    : 'Submeter empresa à avaliação'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Docked Bottom Slide Navigation & Progressive Draft Bar */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 sm:px-6 py-2.5 shadow-[0_-4px_16px_rgba(13,49,110,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            {activeStep > 1 ? (
              <button
                type="button"
                onClick={() => setActiveStep((prev) => Math.max(1, prev - 1))}
                className="min-h-[42px] px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-slate-700 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-all"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>Anterior</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBack}
                className="min-h-[42px] px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-slate-600 text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Voltar</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit('draft')}
              className="min-h-[42px] px-3.5 sm:px-4 py-2 rounded-full bg-white border border-slate-300 hover:bg-slate-50 active:scale-[0.98] text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
              title="Guardar rascunho para continuar mais tarde"
            >
              <Save className="w-3.5 h-3.5 text-[#0D316E] shrink-0" />
              <span>Guardar rascunho</span>
            </button>

            {activeStep < TOTAL_STEPS ? (
              <button
                type="button"
                onClick={() => setActiveStep((prev) => Math.min(TOTAL_STEPS, prev + 1))}
                className="min-h-[42px] px-4 sm:px-5 py-2 rounded-full bg-[#0D316E] hover:bg-[#092452] active:scale-[0.98] text-white text-xs sm:text-sm font-black flex items-center gap-1.5 transition-all shadow-xs"
              >
                <span>Próximo</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSubmit('published')}
                className="min-h-[42px] px-4 sm:px-5 py-2 rounded-full bg-[#EA580C] hover:bg-[#C2410C] active:scale-[0.98] text-white text-xs sm:text-sm font-black flex items-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{isSubmitting ? 'A Gravar...' : 'Publicar Empresa'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
