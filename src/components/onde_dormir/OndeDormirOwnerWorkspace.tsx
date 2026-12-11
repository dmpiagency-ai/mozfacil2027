import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BedDouble,
  Building2,
  CheckCircle2,
  Compass,
  CreditCard,
  Eye,
  FileText,
  ImagePlus,
  MessageSquare,
  PauseCircle,
  Phone,
  Plus,
  Power,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { RecaptchaVerifier } from 'firebase/auth';
import { auth } from '../../firebase';
import {
  STANDARD_ONDE_DORMIR_AMENITIES,
  type OndeDormirCatalogConfig,
  type OndeDormirEstablishment,
  type OndeDormirGeoPoint,
  type OndeDormirGpsSource,
  type OndeDormirGpsVerificationStatus,
  type OndeDormirInquiry,
  type OndeDormirOwnerDocument,
  type OndeDormirPhotoCategory,
  type OndeDormirPhotoItem,
  type OndeDormirPlanRequest,
  type OndeDormirPlanTier,
  type OndeDormirRoomItem,
} from '../../types/ondeDormir';
import {
  computeEstablishmentMinPriceMt,
  enforcePhotoLimitForPlan,
  formatEstablishmentLocationLine,
  formatNightPriceMt,
  geocodeMozambiqueAddress,
  getDocValidationLabel,
  getEnabledCategories,
  getHierarchicalGeoOptions,
  getInquiryStatusLabel,
  getPlanMaxPhotos,
  getPlanRequestStatusLabel,
  getPlanTierLabel,
  getPublicationStatusLabel,
  isValidGeoPoint,
  reorderGalleryPhotos,
  setMainGalleryPhoto,
  validateAlvaraFileUpload,
} from '../../utils/ondeDormirLogic';
import { OndeDormirPinPickerMap } from './OndeDormirPinPickerMap';
import { compressImageDataUrl } from '../../utils/moduleSecurityVerification';
import {
  confirmVerification,
  getVerificationStatus,
  resendVerification,
  sendVerification,
} from '../../services/phoneVerificationService';
import {
  fetchOwnerAlvaraDoc,
  replyToOndeDormirInquiryInDb,
  saveOndeDormirEstablishmentInDb,
  setEstablishmentPublicationStatusOwner,
  subscribeOwnerOndeDormirEstablishments,
  subscribeOwnerOndeDormirInquiries,
  subscribeOwnerOndeDormirPlanRequests,
  submitOndeDormirPlanOrVerificationRequestInDb,
} from '../../services/ondeDormirService';

interface OndeDormirOwnerWorkspaceProps {
  currentUserId: string;
  currentUserName: string;
  currentUserPhone: string;
  currentUserMfCode: string;
  isRegisteredUser: boolean;
  config: OndeDormirCatalogConfig;
  onRequireAuth: () => void;
}

type OwnerSubTab = 'meus_estabelecimentos' | 'pedidos_recebidos' | 'planos_verificacao';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler ficheiro.'));
    reader.readAsDataURL(file);
  });
}

export const OndeDormirOwnerWorkspace: React.FC<OndeDormirOwnerWorkspaceProps> = ({
  currentUserId,
  currentUserName,
  currentUserPhone,
  currentUserMfCode,
  isRegisteredUser,
  config,
  onRequireAuth,
}) => {
  const [subTab, setSubTab] = useState<OwnerSubTab>('meus_estabelecimentos');
  const [myEstablishments, setMyEstablishments] = useState<OndeDormirEstablishment[]>(
    []
  );
  const [ownerInquiries, setOwnerInquiries] = useState<OndeDormirInquiry[]>([]);
  const [ownerPlanRequests, setOwnerPlanRequests] = useState<OndeDormirPlanRequest[]>(
    []
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  // Establishment Editor State
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('hotel');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [province, setProvince] = useState('Maputo Cidade');
  const [district, setDistrict] = useState('KaMpfumo');
  const [city, setCity] = useState('Maputo');
  const [municipality, setMunicipality] = useState('Maputo');
  const [neighborhood, setNeighborhood] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [referencePoint, setReferencePoint] = useState('');
  const [gps, setGps] = useState<OndeDormirGeoPoint | null>(null);
  const [suggestedGps, setSuggestedGps] = useState<OndeDormirGeoPoint | null>(null);
  const [gpsSource, setGpsSource] = useState<OndeDormirGpsSource | undefined>(undefined);
  const [gpsVerificationStatus, setGpsVerificationStatus] =
    useState<OndeDormirGpsVerificationStatus>('unverified');
  const [geocodeBusy, setGeocodeBusy] = useState(false);
  const [geocodeMsg, setGeocodeMsg] = useState<string | null>(null);
  const [showPinMap, setShowPinMap] = useState(false);
  const [phone, setPhone] = useState(currentUserPhone);
  const [whatsapp, setWhatsapp] = useState(currentUserPhone);
  const [email, setEmail] = useState('');
  const [websiteOrSocial, setWebsiteOrSocial] = useState('');
  const [amenities, setAmenities] = useState<string[]>([]);
  const [customAmenitiesInput, setCustomAmenitiesInput] = useState('');
  const [rooms, setRooms] = useState<OndeDormirRoomItem[]>([]);
  const [photos, setPhotos] = useState<OndeDormirPhotoItem[]>([]);
  const [planTier, setPlanTier] = useState<OndeDormirPlanTier>('gratuito');

  // Room Draft Form
  const [roomName, setRoomName] = useState('');
  const [roomCatType, setRoomCatType] = useState('Standard');
  const [roomDesc, setRoomDesc] = useState('');
  const [roomMaxGuests, setRoomMaxGuests] = useState(2);
  const [roomPriceNight, setRoomPriceNight] = useState('');
  const [roomPriceSingle, setRoomPriceSingle] = useState('');
  const [roomPriceDouble, setRoomPriceDouble] = useState('');
  const [roomExtraFee, setRoomExtraFee] = useState('');
  const [roomPromoPrice, setRoomPromoPrice] = useState('');
  const [roomBreakfast, setRoomBreakfast] = useState(false);
  const [roomServicesInput, setRoomServicesInput] = useState('');

  // Private Alvará Upload State
  const [existingDoc, setExistingDoc] = useState<OndeDormirOwnerDocument | null>(null);
  const [alvaraType, setAlvaraType] = useState<'alvara' | 'licenca_exercicio'>('alvara');
  const [alvaraNumber, setAlvaraNumber] = useState('');
  const [alvaraAuthority, setAlvaraAuthority] = useState('');
  const [alvaraFileName, setAlvaraFileName] = useState('');
  const [alvaraMimeType, setAlvaraMimeType] = useState('');
  const [alvaraSizeBytes, setAlvaraSizeBytes] = useState(0);
  const [alvaraDataUrl, setAlvaraDataUrl] = useState('');

  // Real Phone SMS OTP Verification
  const [otpPhoneVerified, setOtpPhoneVerified] = useState(false);
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpStatusMsg, setOtpStatusMsg] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const recaptchaRef = useRef<HTMLDivElement | null>(null);
  const verifierRef = useRef<RecaptchaVerifier | null>(null);

  // Gallery upload category
  const [uploadPhotoCategory, setUploadPhotoCategory] =
    useState<OndeDormirPhotoCategory>('fachada');
  const [saveBusy, setSaveBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Plan/Verification request form
  const [planTargetEstId, setPlanTargetEstId] = useState('');
  const [planReqKind, setPlanReqKind] = useState<
    'commercial_plan' | 'presencial_verification'
  >('commercial_plan');
  const [planReqTier, setPlanReqTier] = useState<OndeDormirPlanTier>('destaque');
  const [planPayMethod, setPlanPayMethod] =
    useState<OndeDormirPlanRequest['paymentMethod']>('mpesa');
  const [planPayRef, setPlanPayRef] = useState('');
  const [planPayNote, setPlanPayNote] = useState('');
  const [planReqMsg, setPlanReqMsg] = useState<string | null>(null);

  // Reply state for owner inquiries
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!currentUserId) return;
    const u1 = subscribeOwnerOndeDormirEstablishments(currentUserId, (rows) => {
      setMyEstablishments(rows);
      if (rows.length > 0 && !planTargetEstId) {
        setPlanTargetEstId(rows[0].id);
      }
    });
    const u2 = subscribeOwnerOndeDormirInquiries(currentUserId, setOwnerInquiries);
    const u3 = subscribeOwnerOndeDormirPlanRequests(currentUserId, setOwnerPlanRequests);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [currentUserId, planTargetEstId]);

  useEffect(() => {
    const status = getVerificationStatus(phone);
    if (status.isVerifiedByFirebaseAuth) {
      setOtpPhoneVerified(true);
    }
  }, [phone]);

  useEffect(() => {
    return () => {
      if (verifierRef.current) {
        try {
          verifierRef.current.clear();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const enabledCategories = useMemo(() => getEnabledCategories(config), [config]);
  const geoOptions = useMemo(
    () => getHierarchicalGeoOptions(config.customLocations, province, district, city),
    [config.customLocations, province, district, city]
  );

  const startNewEstablishment = () => {
    setEditingId(null);
    setExistingDoc(null);
    setName('');
    setCategoryId(enabledCategories[0]?.id || 'hotel');
    setShortDescription('');
    setFullDescription('');
    setProvince('Maputo Cidade');
    setDistrict(getHierarchicalGeoOptions(config.customLocations, 'Maputo Cidade').districts[0] || 'KaMpfumo');
    setCity('Maputo');
    setMunicipality('Maputo');
    setNeighborhood('');
    setFullAddress('');
    setReferencePoint('');
    setGps(null);
    setSuggestedGps(null);
    setGpsSource(undefined);
    setGpsVerificationStatus('unverified');
    setGeocodeMsg(null);
    setShowPinMap(false);
    setPhone(currentUserPhone);
    setWhatsapp(currentUserPhone);
    setEmail('');
    setWebsiteOrSocial('');
    setAmenities([]);
    setCustomAmenitiesInput('');
    setRooms([]);
    setPhotos([]);
    setPlanTier('gratuito');
    setAlvaraNumber('');
    setAlvaraAuthority('');
    setAlvaraFileName('');
    setAlvaraMimeType('');
    setAlvaraSizeBytes(0);
    setAlvaraDataUrl('');
    setFormError(null);
    setFormSuccess(null);
    setFormOpen(true);
  };

  const startEditEstablishment = async (est: OndeDormirEstablishment) => {
    setEditingId(est.id);
    setName(est.name);
    setCategoryId(est.categoryId);
    setShortDescription(est.shortDescription);
    setFullDescription(est.fullDescription);
    setProvince(est.province);
    setDistrict(est.district);
    setCity(est.city);
    setMunicipality(est.municipality);
    setNeighborhood(est.neighborhood);
    setFullAddress(est.fullAddress);
    setReferencePoint(est.referencePoint);
    setGps(est.gps);
    setSuggestedGps(est.suggestedGps || null);
    setGpsSource(est.gpsSource);
    setGpsVerificationStatus(
      est.gpsVerificationStatus || (est.gps ? 'owner_confirmed' : 'unverified')
    );
    setGeocodeMsg(null);
    setShowPinMap(Boolean(est.gps || est.suggestedGps));
    setPhone(est.phone);
    setWhatsapp(est.whatsapp);
    setEmail(est.email);
    setWebsiteOrSocial(est.websiteOrSocial);
    setAmenities(est.amenities);
    setCustomAmenitiesInput(est.customAmenities.join(', '));
    setRooms(est.rooms);
    setPhotos(est.photos);
    setPlanTier(est.planTier);
    setOtpPhoneVerified(est.phoneOtpVerified);
    setFormError(null);
    setFormSuccess(null);
    setFormOpen(true);
    const fetchedDoc = await fetchOwnerAlvaraDoc(est.id);
    setExistingDoc(fetchedDoc);
    if (fetchedDoc) {
      setAlvaraType(fetchedDoc.documentType);
      setAlvaraNumber(fetchedDoc.documentNumber);
      setAlvaraAuthority(fetchedDoc.issuingAuthority);
      setAlvaraFileName(fetchedDoc.fileName);
      setAlvaraMimeType(fetchedDoc.mimeType);
      setAlvaraSizeBytes(fetchedDoc.fileSizeBytes);
      setAlvaraDataUrl(fetchedDoc.fileDataUrl);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setFormError('O seu dispositivo não suporta geolocalização GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setSuggestedGps(null);
        setGpsSource('device_gps');
        setGpsVerificationStatus('owner_confirmed');
        setGeocodeMsg(null);
        setShowPinMap(true);
        setFormError(null);
      },
      () => {
        setFormError(
          'Não foi possível obter a localização GPS. Verifique as permissões ou marque a posição no mapa.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSuggestGpsFromAddress = async () => {
    setGeocodeBusy(true);
    setGeocodeMsg(null);
    try {
      const suggestion = await geocodeMozambiqueAddress({
        fullAddress,
        neighborhood,
        district,
        city,
        province,
      });
      if (!suggestion) {
        setGeocodeMsg(
          'Não foi possível encontrar uma sugestão para este endereço. Marque a posição manualmente no mapa.'
        );
        setShowPinMap(true);
        return;
      }
      setSuggestedGps({ lat: suggestion.lat, lng: suggestion.lng });
      if (!isValidGeoPoint(gps)) {
        setGpsVerificationStatus('suggested_pending');
      }
      setGeocodeMsg(
        `Sugestão encontrada (${suggestion.displayName}). Confirme no mapa antes de guardar como localização exacta.`
      );
      setShowPinMap(true);
    } catch {
      setGeocodeMsg(
        'Serviço de geocodificação indisponível no momento. Marque a posição manualmente no mapa.'
      );
      setShowPinMap(true);
    } finally {
      setGeocodeBusy(false);
    }
  };

  const handleConfirmSuggestedGps = () => {
    if (!isValidGeoPoint(suggestedGps)) return;
    setGps(suggestedGps);
    setSuggestedGps(null);
    setGpsSource('geocoded_confirmed');
    setGpsVerificationStatus('owner_confirmed');
    setGeocodeMsg('Posição confirmada pelo proprietário.');
  };

  const handleRequestOtp = async () => {
    setOtpBusy(true);
    setOtpStatusMsg(null);
    const res = await sendVerification({
      rawPhone: phone,
      channel: 'sms',
      recaptchaContainer: recaptchaRef.current,
      existingRecaptchaVerifier: verifierRef.current,
    });
    verifierRef.current = res.recaptchaVerifier;
    setOtpCooldown(res.cooldownSeconds);
    if (res.status === 'already_verified') {
      setOtpPhoneVerified(true);
    } else if (res.success) {
      setOtpChallengeId(res.challengeId);
    }
    setOtpStatusMsg(res.userMessage);
    setOtpBusy(false);
  };

  const handleConfirmOtp = async () => {
    setOtpBusy(true);
    const res = await confirmVerification({
      challengeId: otpChallengeId,
      rawPhone: phone,
      code: otpCode,
    });
    if (res.success && auth.currentUser) {
      await auth.currentUser.getIdToken(true).catch(() => {});
      setOtpPhoneVerified(true);
      setOtpCode('');
    }
    setOtpStatusMsg(res.userMessage);
    setOtpBusy(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const maxAllowed = getPlanMaxPhotos(planTier, config);
    const remaining = maxAllowed - photos.length;
    if (remaining <= 0) {
      setFormError(
        `Limite de ${maxAllowed} fotografias atingido para o plano selecionado.`
      );
      e.target.value = '';
      return;
    }

    const nextItems: OndeDormirPhotoItem[] = [];
    for (let i = 0; i < Math.min(files.length, remaining); i++) {
      const f = files[i];
      try {
        const rawUrl = await fileToDataUrl(f);
        const compressed = await compressImageDataUrl(rawUrl, 1280, 0.78);
        nextItems.push({
          id: `ph_${Date.now()}_${i}`,
          url: compressed,
          category: uploadPhotoCategory,
          isMain: photos.length === 0 && i === 0,
          order: photos.length + i,
        });
      } catch {
        // Skip invalid file
      }
    }
    setPhotos((prev) => [...prev, ...nextItems]);
    setFormError(null);
    e.target.value = '';
  };

  const handleAlvaraFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const validation = validateAlvaraFileUpload(f);
    if (!validation.valid) {
      setFormError(validation.error || 'Ficheiro inválido.');
      e.target.value = '';
      return;
    }
    try {
      let dataUrl = await fileToDataUrl(f);
      if (f.type.startsWith('image/')) {
        dataUrl = await compressImageDataUrl(dataUrl, 1400, 0.8);
      }
      if (dataUrl.length > 840000) {
        setFormError(
          'O documento convertido excede o limite de armazenamento. Utilize um PDF ou imagem mais leve.'
        );
        return;
      }
      setAlvaraFileName(f.name);
      setAlvaraMimeType(f.type || 'application/octet-stream');
      setAlvaraSizeBytes(f.size);
      setAlvaraDataUrl(dataUrl);
      setFormError(null);
    } catch {
      setFormError('Não foi possível ler o Alvará/Licença.');
    }
    e.target.value = '';
  };

  const handleAddRoom = () => {
    if (roomName.trim().length < 2) {
      setFormError('Indique o nome do quarto ou opção (ex: Suite Executiva).');
      return;
    }
    const newRoom: OndeDormirRoomItem = {
      id: `rm_${Date.now()}`,
      name: roomName.trim(),
      categoryType: roomCatType.trim() || 'Standard',
      description: roomDesc.trim(),
      maxGuests: Math.max(1, roomMaxGuests),
      pricePerNightMt: roomPriceNight ? Number(roomPriceNight) : null,
      priceSingleGuestMt: roomPriceSingle ? Number(roomPriceSingle) : null,
      priceTwoGuestsMt: roomPriceDouble ? Number(roomPriceDouble) : null,
      extraGuestFeeMt: roomExtraFee ? Number(roomExtraFee) : null,
      promoPriceMt: roomPromoPrice ? Number(roomPromoPrice) : null,
      breakfastIncluded: roomBreakfast,
      includedServices: roomServicesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      photos: [],
      available: true,
    };
    setRooms((prev) => [...prev, newRoom]);
    setRoomName('');
    setRoomDesc('');
    setRoomPriceNight('');
    setRoomPriceSingle('');
    setRoomPriceDouble('');
    setRoomExtraFee('');
    setRoomPromoPrice('');
    setRoomServicesInput('');
    setRoomBreakfast(false);
    setFormError(null);
  };

  const handleSaveEstablishment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !isRegisteredUser) {
      onRequireAuth();
      return;
    }
    if (name.trim().length < 2) {
      setFormError('Indique o nome comercial do estabelecimento.');
      return;
    }
    if (!otpPhoneVerified) {
      setFormError('Valide primeiro o telefone principal via código SMS OTP.');
      return;
    }
    if (!alvaraDataUrl && !existingDoc) {
      setFormError(
        'O envio do Alvará ou Licença de Exercício de Actividades é obrigatório (PDF, JPG, JPEG ou PNG).'
      );
      return;
    }
    const photoCheck = enforcePhotoLimitForPlan(photos, planTier, config);
    if (!photoCheck.valid) {
      setFormError(photoCheck.message || 'Excesso de fotografias para o plano.');
      return;
    }

    const catObj =
      enabledCategories.find((c) => c.id === categoryId) || enabledCategories[0];
    const customAmenities = customAmenitiesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const { minPriceMt, hasPromo } = computeEstablishmentMinPriceMt(rooms);
    const estId = editingId || `od_${currentUserId.slice(0, 8)}_${Date.now()}`;

    const estPayload: OndeDormirEstablishment = {
      id: estId,
      referenceCode: estId.slice(-8).toUpperCase(),
      ownerId: currentUserId,
      ownerMfCode: currentUserMfCode,
      ownerName: currentUserName || 'Proprietário MOZFÁCIL',
      name: name.trim(),
      categoryId: catObj?.id || categoryId,
      categoryLabel: catObj?.label || 'Alojamento',
      shortDescription: shortDescription.trim(),
      fullDescription: fullDescription.trim(),
      province,
      district,
      city,
      municipality,
      neighborhood: neighborhood.trim(),
      fullAddress: fullAddress.trim(),
      referencePoint: referencePoint.trim(),
      gps,
      gpsVerificationStatus: isValidGeoPoint(gps)
        ? gpsVerificationStatus === 'confirmed'
          ? 'confirmed'
          : 'owner_confirmed'
        : isValidGeoPoint(suggestedGps)
          ? 'suggested_pending'
          : 'unverified',
      gpsSource: isValidGeoPoint(gps) ? gpsSource || 'map_pin' : undefined,
      suggestedGps: isValidGeoPoint(gps) ? null : suggestedGps,
      phone: phone.trim(),
      whatsapp: whatsapp.trim() || phone.trim(),
      email: email.trim(),
      websiteOrSocial: websiteOrSocial.trim(),
      amenities,
      customAmenities,
      rooms,
      minPriceMt,
      hasPromo,
      photos,
      mainPhotoUrl: photos.find((p) => p.isMain)?.url || photos[0]?.url || '',
      phoneOtpVerified: otpPhoneVerified,
      docValidationStatus: 'under_review',
      presencialVerificationStatus: 'none',
      verifiedBadge: false,
      planTier,
      planPaymentStatus: 'none',
      isFeatured: false,
      publicationStatus: 'pending_review',
      viewsCount: 0,
      inquiriesCount: 0,
      favoritesCount: 0,
      reviewsCount: 0,
      averageRating: null,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };

    setSaveBusy(true);
    setFormError(null);
    try {
      await saveOndeDormirEstablishmentInDb({
        establishment: estPayload,
        alvaraDoc: alvaraDataUrl
          ? {
              documentType: alvaraType,
              documentNumber: alvaraNumber,
              issuingAuthority: alvaraAuthority,
              fileName: alvaraFileName || 'alvara_licenca',
              mimeType: alvaraMimeType || 'application/pdf',
              fileSizeBytes: alvaraSizeBytes || alvaraDataUrl.length,
              fileDataUrl: alvaraDataUrl,
            }
          : null,
        actorName: currentUserName,
      });
      setFormSuccess(
        'Estabelecimento e documento confidencial submetidos com sucesso para validação da equipa MOZFÁCIL.'
      );
      setFormOpen(false);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao guardar o estabelecimento.'
      );
    } finally {
      setSaveBusy(false);
    }
  };

  const handleSubmitPlanRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEst = myEstablishments.find((x) => x.id === planTargetEstId);
    if (!targetEst) return;
    if (planPayRef.trim().length < 2) {
      setPlanReqMsg('Informe a referência do pagamento.');
      return;
    }
    const amountMt =
      planReqKind === 'presencial_verification'
        ? config.presencialVerification.priceOneTimeMt
        : config.plans[planReqTier]?.priceMtPerMonth || 0;

    await submitOndeDormirPlanOrVerificationRequestInDb({
      establishmentId: targetEst.id,
      establishmentName: targetEst.name,
      ownerId: currentUserId,
      ownerName: currentUserName,
      requestKind: planReqKind,
      requestedPlanTier: planReqKind === 'commercial_plan' ? planReqTier : undefined,
      amountMt,
      paymentMethod: planPayMethod,
      paymentReference: planPayRef.trim(),
      paymentProofNote: planPayNote.trim(),
    });
    setPlanPayRef('');
    setPlanPayNote('');
    setPlanReqMsg(
      'Solicitação registada para validação de pagamento pela administração MOZFÁCIL.'
    );
  };

  if (!currentUserId || !isRegisteredUser) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-3 shadow-sm">
        <Building2 className="w-10 h-10 text-[#0A2F5A] mx-auto" />
        <h3 className="text-base font-black text-[#0A2F5A]">
          Área do Proprietário de Estabelecimento
        </h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Utilize o seu Cadastro Geral e Código MF para registar hotéis, pensões, guest
          houses, lodges ou resorts e gerir quartos, fotografias e pedidos.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="h-11 px-5 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black cursor-pointer"
        >
          Entrar / Completar Cadastro MF
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div ref={recaptchaRef} />

      {/* Owner Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <span className="text-[11px] font-black uppercase tracking-wide text-[#FF6B00]">
            Área do Proprietário · {currentUserMfCode || 'Identidade MF'}
          </span>
          <h2 className="text-base font-black text-[#0A2F5A]">
            Gestão de Estabelecimentos de Alojamento
          </h2>
        </div>

        <button
          type="button"
          onClick={startNewEstablishment}
          className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Registar Estabelecimento</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-xl">
        {[
          {
            id: 'meus_estabelecimentos',
            label: `Meus Estabelecimentos (${myEstablishments.length})`,
            icon: Building2,
          },
          {
            id: 'pedidos_recebidos',
            label: `Pedidos Recebidos (${ownerInquiries.length})`,
            icon: MessageSquare,
          },
          {
            id: 'planos_verificacao',
            label: 'Planos e Verificação Presencial',
            icon: CreditCard,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as OwnerSubTab)}
              className={`px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                active ? 'bg-[#0A2F5A] text-white' : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {formSuccess && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800">
          {formSuccess}
        </div>
      )}

      {/* EDITOR FORM */}
      {formOpen && (
        <form
          onSubmit={handleSaveEstablishment}
          className="bg-white rounded-3xl border border-slate-200 p-5 space-y-5 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-black text-[#0A2F5A]">
              {editingId ? 'Editar Estabelecimento' : 'Novo Estabelecimento de Alojamento'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Fechar
            </button>
          </div>

          {/* Step 1: SMS OTP Phone Verification */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-[#0A2F5A] inline-flex items-center gap-1.5">
                <Phone className="w-4 h-4 text-[#FF6B00]" />
                1. Validação Obrigatória de Contacto por SMS OTP
              </span>
              <span
                className={`text-[11px] font-black px-2 py-0.5 rounded ${
                  otpPhoneVerified
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {otpPhoneVerified ? 'Número Verificado por SMS' : 'Verificação Pendente'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setOtpPhoneVerified(false);
                }}
                placeholder="+258 84/85/86/87 XXX XXXX"
                className="flex-1 min-w-[200px] h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold"
              />
              {!otpPhoneVerified && (
                <button
                  type="button"
                  disabled={otpBusy || otpCooldown > 0}
                  onClick={otpChallengeId ? handleRequestOtp : handleRequestOtp}
                  className="h-10 px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {otpChallengeId
                    ? otpCooldown > 0
                      ? `Reenviar (${otpCooldown}s)`
                      : 'Reenviar Código SMS'
                    : 'Enviar Código SMS'}
                </button>
              )}
            </div>

            {otpChallengeId && !otpPhoneVerified && (
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Código de 6 dígitos"
                  className="w-44 h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-black tracking-widest"
                />
                <button
                  type="button"
                  disabled={otpBusy}
                  onClick={handleConfirmOtp}
                  className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  Confirmar SMS
                </button>
                <button
                  type="button"
                  disabled={otpBusy}
                  onClick={async () => {
                    setOtpBusy(true);
                    const res = await resendVerification({
                      rawPhone: phone,
                      channel: 'sms',
                      recaptchaContainer: recaptchaRef.current,
                      existingRecaptchaVerifier: verifierRef.current,
                    });
                    setOtpStatusMsg(res.userMessage);
                    setOtpBusy(false);
                  }}
                  className="h-10 px-3 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Novo Código
                </button>
              </div>
            )}

            {otpStatusMsg && (
              <p className="text-[11px] font-bold text-[#0A2F5A]">{otpStatusMsg}</p>
            )}
          </div>

          {/* Step 2: Identificação e Localização */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">
                Nome do Estabelecimento *
              </span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Hotel Baía Azul"
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </label>
            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">Categoria *</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
              >
                {enabledCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block md:col-span-2">
              <span className="font-bold text-slate-700 block mb-1">
                Apresentação Curta *
              </span>
              <input
                type="text"
                required
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="Resumo breve da localização e estilo de hospedagem..."
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </label>

            <label className="block md:col-span-2">
              <span className="font-bold text-slate-700 block mb-1">
                Descrição Completa
              </span>
              <textarea
                rows={3}
                value={fullDescription}
                onChange={(e) => setFullDescription(e.target.value)}
                placeholder="Horários de check-in/check-out, regras da casa, proximidade a transportes ou praias..."
                className="w-full p-2.5 rounded-xl border border-slate-300"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">Província *</span>
              <select
                value={province}
                onChange={(e) => {
                  const nextProv = e.target.value;
                  setProvince(nextProv);
                  const nextOpts = getHierarchicalGeoOptions(
                    config.customLocations,
                    nextProv
                  );
                  const firstDist = nextOpts.districts[0] || '';
                  setDistrict(firstDist);
                  const defaultCity =
                    nextProv === 'Maputo Cidade' ? 'Maputo' : firstDist;
                  setCity(defaultCity);
                  setMunicipality(defaultCity);
                  setNeighborhood('');
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
              >
                {geoOptions.provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">
                Distrito / Distrito Urbano *
              </span>
              <select
                value={district}
                onChange={(e) => {
                  const nextDist = e.target.value;
                  setDistrict(nextDist);
                  const defaultCity =
                    province === 'Maputo Cidade' ? 'Maputo' : nextDist;
                  setCity(defaultCity);
                  setMunicipality(defaultCity);
                  setNeighborhood('');
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
              >
                {geoOptions.districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">
                Cidade / Localidade / Município
              </span>
              <input
                type="text"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setMunicipality(e.target.value);
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">Bairro</span>
              <input
                type="text"
                list="odNeighborhoodHints"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Ex: Polana Cimento A"
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
              <datalist id="odNeighborhoodHints">
                {geoOptions.neighborhoods.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </label>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">
                Endereço Físico Completo
              </span>
              <input
                type="text"
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                placeholder="Av. / Rua e número"
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">
                Ponto de Referência
              </span>
              <input
                type="text"
                value={referencePoint}
                onChange={(e) => setReferencePoint(e.target.value)}
                placeholder="Junto à rotunda / próximo à praia..."
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </label>

            <div className="md:col-span-2 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  className="h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#FF6B00]" />
                  <span>Capturar GPS Atual</span>
                </button>

                <button
                  type="button"
                  onClick={handleSuggestGpsFromAddress}
                  disabled={geocodeBusy}
                  className="h-10 px-3.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0A2F5A] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <span>{geocodeBusy ? 'A procurar endereço...' : 'Sugerir pelo Endereço'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowPinMap((v) => !v)}
                  className="h-10 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2F5A] font-extrabold cursor-pointer"
                >
                  {showPinMap ? 'Ocultar Mapa' : 'Marcar no Mapa'}
                </button>

                {gps && (
                  <button
                    type="button"
                    onClick={() => {
                      setGps(null);
                      setGpsSource(undefined);
                      setGpsVerificationStatus('unverified');
                    }}
                    className="h-10 px-3 rounded-xl text-rose-700 bg-rose-50 hover:bg-rose-100 font-bold cursor-pointer"
                  >
                    Remover GPS
                  </button>
                )}
              </div>

              {gps ? (
                <p className="text-xs font-bold text-emerald-700">
                  GPS confirmado ({gpsSource || 'proprietário'}): {gps.lat}, {gps.lng}
                </p>
              ) : isValidGeoPoint(suggestedGps) ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-900">
                    Sugestão pendente: {suggestedGps.lat}, {suggestedGps.lng} (não visível como localização exacta até confirmar)
                  </span>
                  <button
                    type="button"
                    onClick={handleConfirmSuggestedGps}
                    className="h-9 px-3.5 rounded-lg bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black cursor-pointer"
                  >
                    Confirmar posição sugerida
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Sem coordenadas GPS confirmadas. Use "Capturar GPS Atual", "Sugerir pelo Endereço" ou marque manualmente no mapa.
                </p>
              )}

              {geocodeMsg && (
                <p className="text-[11px] font-semibold text-[#0A2F5A]">{geocodeMsg}</p>
              )}

              {showPinMap && (
                <OndeDormirPinPickerMap
                  gps={gps}
                  suggestedGps={suggestedGps}
                  province={province}
                  onPickPoint={(pt) => {
                    setGps(pt);
                    setSuggestedGps(null);
                    setGpsSource('map_pin');
                    setGpsVerificationStatus('owner_confirmed');
                    setGeocodeMsg('Posição marcada no mapa pelo proprietário.');
                  }}
                />
              )}
            </div>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">WhatsApp</span>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+258 84..."
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </label>
            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">
                Email / Redes Sociais (opcional)
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="reservas@exemplo.co.mz"
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </label>
          </div>

          {/* Step 3: Alvará / Licença Confidencial */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-black text-[#0A2F5A] inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#FF6B00]" />
                  Alvará ou Licença de Exercício de Actividades (Obrigatório · Privado)
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Uso exclusivo de verificação pelo MOZFÁCIL. Nunca exibido ao público.
                  Formatos aceites: PDF, JPG, JPEG ou PNG (máx. 5 MB).
                </p>
              </div>
              {existingDoc && (
                <span className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 font-black text-[#0A2F5A]">
                  Estado: {getDocValidationLabel(existingDoc.status)}
                </span>
              )}
            </div>

            {existingDoc?.status === 'rejected' && existingDoc.rejectionReason && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-rose-800 font-bold">
                Motivo da rejeição: {existingDoc.rejectionReason}. Carregue um novo ficheiro
                abaixo para reanálise.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={alvaraType}
                onChange={(e) =>
                  setAlvaraType(e.target.value as 'alvara' | 'licenca_exercicio')
                }
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
              >
                <option value="alvara">Alvará</option>
                <option value="licenca_exercicio">Licença de Exercício</option>
              </select>
              <input
                type="text"
                value={alvaraNumber}
                onChange={(e) => setAlvaraNumber(e.target.value)}
                placeholder="Número do documento"
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={alvaraAuthority}
                onChange={(e) => setAlvaraAuthority(e.target.value)}
                placeholder="Entidade emissora (ex: Município / MITUR)"
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="h-10 px-4 rounded-xl bg-[#0A2F5A] text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{alvaraFileName ? 'Substituir Ficheiro' : 'Carregar Alvará/Licença'}</span>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={handleAlvaraFileChange}
                  className="hidden"
                />
              </label>
              {alvaraFileName && (
                <span className="font-bold text-emerald-700">
                  Ficheiro anexado: {alvaraFileName}
                </span>
              )}
            </div>
          </div>

          {/* Step 4: Galeria de Fotografias */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-black text-[#0A2F5A]">
                  Galeria de Fotografias ({photos.length} /{' '}
                  {getPlanMaxPhotos(planTier, config)})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Defina a foto principal, organize a ordem ou adicione imagens por área.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={uploadPhotoCategory}
                  onChange={(e) =>
                    setUploadPhotoCategory(e.target.value as OndeDormirPhotoCategory)
                  }
                  className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  <option value="fachada">Fachada</option>
                  <option value="quartos">Quartos</option>
                  <option value="recepcao">Recepção</option>
                  <option value="area_comum">Área comum</option>
                  <option value="outros">Outros</option>
                </select>
                <label className="h-9 px-3 rounded-xl bg-[#FF6B00] text-white font-extrabold inline-flex items-center gap-1 cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  <span>Adicionar Fotos</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {photos.map((p, idx) => (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-1.5 space-y-1.5 ${
                      p.isMain ? 'border-[#FF6B00] bg-orange-50/40' : 'border-slate-200'
                    }`}
                  >
                    <img
                      src={p.url}
                      alt={p.category}
                      className="w-full h-24 object-cover rounded-lg"
                    />
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => setMainGalleryPhoto(prev, p.id))}
                        className={`font-black cursor-pointer ${
                          p.isMain ? 'text-[#FF6B00]' : 'text-[#0A2F5A]'
                        }`}
                      >
                        {p.isMain ? '★ Principal' : 'Definir Principal'}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => reorderGalleryPhotos(prev, idx, idx - 1))
                          }
                          className="p-0.5 rounded bg-slate-100 cursor-pointer"
                          aria-label="Mover para cima"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => reorderGalleryPhotos(prev, idx, idx + 1))
                          }
                          className="p-0.5 rounded bg-slate-100 cursor-pointer"
                          aria-label="Mover para baixo"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => prev.filter((item) => item.id !== p.id))
                          }
                          className="p-0.5 rounded bg-rose-50 text-rose-600 cursor-pointer"
                          aria-label="Eliminar foto"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 5: Quartos e Preços */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
            <h4 className="font-black text-[#0A2F5A]">
              Quartos e Preços por Noite (MT)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Nome do quarto (ex: Duplo Standard)"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="text"
                value={roomCatType}
                onChange={(e) => setRoomCatType(e.target.value)}
                placeholder="Tipo (Standard / Suite / Bungalow)"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="number"
                min={1}
                value={roomMaxGuests}
                onChange={(e) => setRoomMaxGuests(Number(e.target.value || 1))}
                placeholder="Capacidade máx."
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="number"
                min={0}
                value={roomPriceNight}
                onChange={(e) => setRoomPriceNight(e.target.value)}
                placeholder="Preço/noite MT (vazio = CONSULTAR)"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="number"
                min={0}
                value={roomPriceSingle}
                onChange={(e) => setRoomPriceSingle(e.target.value)}
                placeholder="Preço 1 pessoa (opcional)"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="number"
                min={0}
                value={roomPriceDouble}
                onChange={(e) => setRoomPriceDouble(e.target.value)}
                placeholder="Preço 2 pessoas (opcional)"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="number"
                min={0}
                value={roomExtraFee}
                onChange={(e) => setRoomExtraFee(e.target.value)}
                placeholder="Pessoa extra MT (opcional)"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="number"
                min={0}
                value={roomPromoPrice}
                onChange={(e) => setRoomPromoPrice(e.target.value)}
                placeholder="Preço promocional MT (opcional)"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <label className="h-9 px-2.5 rounded-xl border border-slate-200 flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={roomBreakfast}
                  onChange={(e) => setRoomBreakfast(e.target.checked)}
                />
                Pequeno-almoço incluído
              </label>
              <input
                type="text"
                value={roomServicesInput}
                onChange={(e) => setRoomServicesInput(e.target.value)}
                placeholder="Serviços incluídos (ex: Wi-Fi, AC, TV)"
                className="h-9 px-2.5 rounded-xl border border-slate-300 sm:col-span-2"
              />
              <button
                type="button"
                onClick={handleAddRoom}
                className="h-9 px-3 rounded-xl bg-[#0A2F5A] text-white font-extrabold cursor-pointer"
              >
                + Adicionar Quarto
              </button>
            </div>

            {rooms.length > 0 && (
              <div className="space-y-2 pt-2">
                {rooms.map((rm) => (
                  <div
                    key={rm.id}
                    className="rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div>
                      <strong>{rm.name}</strong> ({rm.categoryType}) · Máx. {rm.maxGuests}{' '}
                      · <strong className="text-[#FF6B00]">{formatNightPriceMt(rm.pricePerNightMt)}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setRooms((prev) => prev.filter((item) => item.id !== rm.id))
                      }
                      className="text-rose-600 font-bold cursor-pointer"
                    >
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 6: Comodidades */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
            <h4 className="font-black text-[#0A2F5A]">Comodidades e Serviços</h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {STANDARD_ONDE_DORMIR_AMENITIES.map((am) => {
                const checked = amenities.includes(am.id);
                return (
                  <label
                    key={am.id}
                    className={`p-2 rounded-xl border flex items-center gap-2 cursor-pointer font-semibold ${
                      checked
                        ? 'bg-blue-50 border-[#0A2F5A] text-[#0A2F5A]'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setAmenities((prev) => [...prev, am.id]);
                        } else {
                          setAmenities((prev) => prev.filter((x) => x !== am.id));
                        }
                      }}
                    />
                    <span>{am.label}</span>
                  </label>
                );
              })}
            </div>
            <input
              type="text"
              value={customAmenitiesInput}
              onChange={(e) => setCustomAmenitiesInput(e.target.value)}
              placeholder="Outras comodidades separadas por vírgula (ex: Transfer aeroporto, Vista mar)"
              className="w-full h-10 px-3 rounded-xl border border-slate-300"
            />
          </div>

          {formError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-700">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={saveBusy}
            className="w-full h-12 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-sm font-black cursor-pointer disabled:opacity-60"
          >
            {saveBusy
              ? 'A guardar estabelecimento...'
              : editingId
                ? 'Guardar Alterações'
                : 'Submeter Estabelecimento para Validação'}
          </button>
        </form>
      )}

      {/* SUBTAB: MEUS ESTABELECIMENTOS */}
      {subTab === 'meus_estabelecimentos' && (
        <div className="space-y-3">
          {myEstablishments.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3">
              <BedDouble className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-600">
                Ainda não registou nenhum estabelecimento de alojamento no MOZFÁCIL.
              </p>
              <button
                type="button"
                onClick={startNewEstablishment}
                className="h-10 px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-black cursor-pointer"
              >
                Cadastrar Primeiro Alojamento
              </button>
            </div>
          ) : (
            myEstablishments.map((est) => (
              <div
                key={est.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {est.mainPhotoUrl ? (
                      <img
                        src={est.mainPhotoUrl}
                        alt={est.name}
                        className="w-20 h-16 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-16 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400">
                        <BedDouble className="w-6 h-6" />
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-black text-[#0A2F5A]">{est.name}</h4>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold">
                          {est.categoryLabel}
                        </span>
                        {est.verifiedBadge && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> Verificado
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        {formatEstablishmentLocationLine(est)} ·{' '}
                        <strong className="text-[#FF6B00]">{getPlanTierLabel(est.planTier)}</strong>
                      </p>
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 mt-1">
                        <span>
                          Estado:{' '}
                          <strong>{getPublicationStatusLabel(est.publicationStatus)}</strong>
                        </span>
                        <span>
                          Alvará: <strong>{getDocValidationLabel(est.docValidationStatus)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Eye className="w-3 h-3" /> {est.viewsCount} visualizações
                        </span>
                        <span>{est.inquiriesCount} pedidos</span>
                        <span>{est.favoritesCount} favoritos</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditEstablishment(est)}
                      className="h-9 px-3 rounded-xl bg-[#0A2F5A] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Gerir / Editar
                    </button>
                    {est.publicationStatus === 'published' && (
                      <button
                        type="button"
                        onClick={() =>
                          setEstablishmentPublicationStatusOwner({
                            estId: est.id,
                            ownerId: currentUserId,
                            ownerName: currentUserName,
                            nextStatus: 'suspended',
                          })
                        }
                        className="h-9 px-3 rounded-xl bg-amber-100 text-amber-800 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Suspender</span>
                      </button>
                    )}
                    {est.publicationStatus === 'suspended' &&
                      est.docValidationStatus === 'approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            setEstablishmentPublicationStatusOwner({
                              estId: est.id,
                              ownerId: currentUserId,
                              ownerName: currentUserName,
                              nextStatus: 'published',
                            })
                          }
                          className="h-9 px-3 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>Reativar</span>
                        </button>
                      )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SUBTAB: PEDIDOS RECEBIDOS */}
      {subTab === 'pedidos_recebidos' && (
        <div className="space-y-3">
          {ownerInquiries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
              Ainda não recebeu pedidos de informação para os seus estabelecimentos.
            </div>
          ) : (
            ownerInquiries.map((inq) => (
              <div
                key={inq.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-[#0A2F5A] text-sm">
                      {inq.establishmentName}
                    </strong>
                    {inq.roomName && (
                      <span className="ml-2 px-2 py-0.5 rounded bg-blue-50 text-[#0A2F5A] font-bold">
                        {inq.roomName}
                      </span>
                    )}
                  </div>
                  <span className="px-2.5 py-0.5 rounded bg-slate-100 font-bold">
                    {getInquiryStatusLabel(inq.status)}
                  </span>
                </div>
                <p className="text-slate-700">
                  Cliente: <strong>{inq.requesterName}</strong> · Tel:{' '}
                  <strong>{inq.requesterPhone}</strong> · {inq.guestsCount} hóspede(s)
                  {inq.preferredDateStart ? ` · Datas: ${inq.preferredDateStart}` : ''}
                  {inq.preferredDateEnd ? ` até ${inq.preferredDateEnd}` : ''}
                </p>
                <p className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-slate-700">
                  "{inq.message}"
                </p>

                {inq.ownerReply ? (
                  <p className="text-emerald-700 font-semibold">
                    Resposta enviada: {inq.ownerReply}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={replyDrafts[inq.id] || ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [inq.id]: e.target.value,
                        }))
                      }
                      placeholder="Escreva a resposta de disponibilidade/informação..."
                      className="flex-1 h-9 px-3 rounded-xl border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        replyToOndeDormirInquiryInDb(
                          inq.id,
                          replyDrafts[inq.id] || 'Confirmamos contacto direto via WhatsApp/Telefone.',
                          'respondido'
                        )
                      }
                      className="h-9 px-3 rounded-xl bg-emerald-600 text-white font-extrabold cursor-pointer"
                    >
                      Marcar Respondido
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SUBTAB: PLANOS COMERCIAIS & VERIFICAÇÃO PRESENCIAL */}
      {subTab === 'planos_verificacao' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-blue-50 border border-blue-200 p-3.5 text-xs text-[#0A2F5A] font-semibold">
            Os planos comerciais aumentam a visibilidade e o limite de fotografias, mas{' '}
            <strong>nunca atribuem o selo Verificado automaticamente</strong>. O selo de
            verificação exige validação documental e Verificação Presencial física pela
            equipa MOZFÁCIL.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(['gratuito', 'destaque', 'premium'] as OndeDormirPlanTier[]).map((tier) => {
              const plan = config.plans[tier];
              if (!plan.enabled) return null;
              return (
                <div
                  key={tier}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-[#0A2F5A]">{plan.name}</h4>
                      <Sparkles className="w-4 h-4 text-[#FF6B00]" />
                    </div>
                    <div className="text-lg font-black text-[#FF6B00] mt-1">
                      {plan.priceMtPerMonth === 0
                        ? 'Gratuito'
                        : `${plan.priceMtPerMonth.toLocaleString('pt-PT')} MT / mês`}
                    </div>
                    <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                      Até {plan.maxPhotos} fotografias
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-slate-700">
                      {plan.benefits.map((b, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>

          {config.presencialVerification.enabled && (
            <div className="bg-white rounded-2xl border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-black text-emerald-900 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  {config.presencialVerification.name} —{' '}
                  {config.presencialVerification.priceOneTimeMt.toLocaleString('pt-PT')} MT
                  (pagamento único)
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  {config.presencialVerification.description}
                </p>
              </div>
            </div>
          )}

          {myEstablishments.length > 0 && (
            <form
              onSubmit={handleSubmitPlanRequest}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs"
            >
              <h4 className="text-sm font-black text-[#0A2F5A]">
                Solicitar Ativação de Plano ou Verificação Presencial
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={planTargetEstId}
                  onChange={(e) => setPlanTargetEstId(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  {myEstablishments.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <select
                  value={planReqKind}
                  onChange={(e) =>
                    setPlanReqKind(
                      e.target.value as 'commercial_plan' | 'presencial_verification'
                    )
                  }
                  className="h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  <option value="commercial_plan">Plano Comercial Mensal</option>
                  <option value="presencial_verification">
                    Verificação Presencial ({config.presencialVerification.priceOneTimeMt} MT)
                  </option>
                </select>

                {planReqKind === 'commercial_plan' && (
                  <select
                    value={planReqTier}
                    onChange={(e) =>
                      setPlanReqTier(e.target.value as OndeDormirPlanTier)
                    }
                    className="h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
                  >
                    <option value="destaque">
                      Plano Destaque ({config.plans.destaque.priceMtPerMonth} MT/mês)
                    </option>
                    <option value="premium">
                      Plano Premium ({config.plans.premium.priceMtPerMonth} MT/mês)
                    </option>
                  </select>
                )}

                <select
                  value={planPayMethod}
                  onChange={(e) =>
                    setPlanPayMethod(
                      e.target.value as OndeDormirPlanRequest['paymentMethod']
                    )
                  }
                  className="h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  <option value="mpesa">M-Pesa</option>
                  <option value="emola">e-Mola</option>
                  <option value="transferencia_bancaria">Transferência Bancária</option>
                  <option value="outro">Outro</option>
                </select>

                <input
                  type="text"
                  required
                  value={planPayRef}
                  onChange={(e) => setPlanPayRef(e.target.value)}
                  placeholder="Referência / ID da transação *"
                  className="h-10 px-3 rounded-xl border border-slate-300"
                />
                <input
                  type="text"
                  value={planPayNote}
                  onChange={(e) => setPlanPayNote(e.target.value)}
                  placeholder="Observação / Comprovativo"
                  className="h-10 px-3 rounded-xl border border-slate-300"
                />
              </div>

              {planReqMsg && (
                <p className="text-emerald-700 font-bold">{planReqMsg}</p>
              )}

              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white font-black cursor-pointer"
              >
                Enviar Solicitação para Validação
              </button>
            </form>
          )}

          {ownerPlanRequests.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
              <h4 className="font-black text-[#0A2F5A]">Histórico de Solicitações</h4>
              {ownerPlanRequests.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between border-b border-slate-100 pb-2"
                >
                  <span>
                    <strong>{r.establishmentName}</strong> —{' '}
                    {r.requestKind === 'presencial_verification'
                      ? 'Verificação Presencial'
                      : `Plano ${r.requestedPlanTier}`}{' '}
                    ({r.amountMt} MT)
                  </span>
                  <span className="font-bold">{getPlanRequestStatusLabel(r.status)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
