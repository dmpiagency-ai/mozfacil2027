import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  ImagePlus,
  Loader2,
  MapPin,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  getDistrictsByProvince,
  getLocalitiesByDistrict,
  getNeighborhoodsByDistrict,
  getProvinces,
} from '../../data/mozambiqueLocations';
import { toUserFriendlyError, validateMozambiquePhone } from '../../firebase';
import { compressImageDataUrlForDb } from '../../services/interactiveRoomService';
import { createOrUpdatePropertyListingInDb } from '../../services/imoveisService';
import {
  CONSERVATION_STATE_LABELS,
  HOUSE_TYPE_LABELS,
  IMOVEIS_LEGAL_DISCLAIMER,
  LAND_CATEGORY_LABELS,
  LAND_DOC_DECLARED_LABELS,
  PROPERTY_PURPOSE_BADGES,
  PROPERTY_PURPOSE_LABELS,
  type HouseConservationState,
  type HousePropertyType,
  type LandCategory,
  type LandLegalDocDeclared,
  type PropertyGeoPoint,
  type PropertyListing,
  type PropertyPhotoItem,
  type PropertyPlanConfig,
  type PropertyPlanTier,
  type PropertyPurpose,
  formatMznNumber,
  formatPropertyPriceMzn,
  generatePropertyReferenceCode,
} from '../../types/imoveis';

interface PropertyRegistrationWizardProps {
  currentUserId: string;
  currentUserName: string;
  currentUserPhone?: string;
  plansConfig: Record<PropertyPlanTier, PropertyPlanConfig>;
  initialProperty?: PropertyListing | null;
  onSuccess: (saved: PropertyListing) => void;
  onCancel: () => void;
}

const STEP_LABELS = [
  'Tipo de Anúncio',
  'Identificação',
  'Características',
  'Fotografias & Vídeo',
  'Localização & GPS',
  'Preço & Condições',
  'Contactos',
  'Documentação Privada',
  'Pré-visualização',
] as const;

export const PropertyRegistrationWizard: React.FC<PropertyRegistrationWizardProps> = ({
  currentUserId,
  currentUserName,
  currentUserPhone = '',
  plansConfig,
  initialProperty,
  onSuccess,
  onCancel,
}) => {
  const isEditing = Boolean(initialProperty);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // Step 1
  const [purpose, setPurpose] = useState<PropertyPurpose>(
    initialProperty?.purpose || 'rent_house'
  );
  const [ownerRole, setOwnerRole] = useState<'proprietario' | 'agente' | 'agencia'>(
    initialProperty?.ownerRole || 'proprietario'
  );
  const [ownerName, setOwnerName] = useState(
    initialProperty?.ownerName || currentUserName || ''
  );
  const [planTier, setPlanTier] = useState<PropertyPlanTier>(
    initialProperty?.planTier || 'gratuito'
  );

  // Step 2
  const [referenceCode] = useState(
    () =>
      initialProperty?.referenceCode ||
      generatePropertyReferenceCode(initialProperty?.purpose || 'rent_house')
  );
  const [title, setTitle] = useState(initialProperty?.title || '');
  const [description, setDescription] = useState(initialProperty?.description || '');
  const [houseType, setHouseType] = useState<HousePropertyType>(
    initialProperty?.houseType || 'casa'
  );
  const [landCategory, setLandCategory] = useState<LandCategory>(
    initialProperty?.landCategory || 'talhao_residencial'
  );

  // Step 3 — Características dinâmicas
  const [bedrooms, setBedrooms] = useState(
    initialProperty?.bedrooms ? String(initialProperty.bedrooms) : ''
  );
  const [bathrooms, setBathrooms] = useState(
    initialProperty?.bathrooms ? String(initialProperty.bathrooms) : ''
  );
  const [builtAreaM2, setBuiltAreaM2] = useState(
    initialProperty?.builtAreaM2 ? String(initialProperty.builtAreaM2) : ''
  );
  const [landAreaM2, setLandAreaM2] = useState(
    initialProperty?.landAreaM2 ? String(initialProperty.landAreaM2) : ''
  );
  const [floors, setFloors] = useState(
    initialProperty?.floors ? String(initialProperty.floors) : '1'
  );
  const [conservationState, setConservationState] = useState<HouseConservationState>(
    initialProperty?.conservationState || 'bom_estado'
  );
  const [furnished, setFurnished] = useState<boolean>(
    Boolean(initialProperty?.furnished)
  );
  const [hasYard, setHasYard] = useState(Boolean(initialProperty?.hasYard));
  const [hasGarage, setHasGarage] = useState(Boolean(initialProperty?.hasGarage));
  const [hasParking, setHasParking] = useState(Boolean(initialProperty?.hasParking));
  const [hasPool, setHasPool] = useState(Boolean(initialProperty?.hasPool));
  const [hasSecurity, setHasSecurity] = useState(Boolean(initialProperty?.hasSecurity));
  const [hasPipedWater, setHasPipedWater] = useState(
    initialProperty ? Boolean(initialProperty.hasPipedWater) : true
  );
  const [hasElectricity, setHasElectricity] = useState(
    initialProperty ? Boolean(initialProperty.hasElectricity) : true
  );
  const [hasAirConditioning, setHasAirConditioning] = useState(
    Boolean(initialProperty?.hasAirConditioning)
  );
  const [hasEquippedKitchen, setHasEquippedKitchen] = useState(
    Boolean(initialProperty?.hasEquippedKitchen)
  );
  const [hasInternet, setHasInternet] = useState(Boolean(initialProperty?.hasInternet));
  const [petsAllowed, setPetsAllowed] = useState(Boolean(initialProperty?.petsAllowed));
  const [hasRoadAccess, setHasRoadAccess] = useState(
    initialProperty ? Boolean(initialProperty.hasRoadAccess) : true
  );

  // Land manual dimensions (never auto-calculated from partial values)
  const [landDimensionsText, setLandDimensionsText] = useState(
    initialProperty?.landDimensionsText || ''
  );
  const [landWidthM, setLandWidthM] = useState(
    initialProperty?.landWidthM ? String(initialProperty.landWidthM) : ''
  );
  const [landLengthM, setLandLengthM] = useState(
    initialProperty?.landLengthM ? String(initialProperty.landLengthM) : ''
  );
  const [isUrbanLand, setIsUrbanLand] = useState<boolean>(
    initialProperty?.isUrbanLand ?? true
  );
  const [isFenced, setIsFenced] = useState<boolean>(
    Boolean(initialProperty?.isFenced)
  );
  const [declaredDocumentStatus, setDeclaredDocumentStatus] =
    useState<LandLegalDocDeclared>(
      initialProperty?.declaredDocumentStatus || 'duat_declarado'
    );

  // Step 4 — Photos & Video
  const [photos, setPhotos] = useState<PropertyPhotoItem[]>(
    initialProperty?.photos || []
  );
  const [mainPhotoIndex, setMainPhotoIndex] = useState(
    initialProperty?.mainPhotoIndex || 0
  );
  const [videoUrl, setVideoUrl] = useState(initialProperty?.videoUrl || '');
  const [photoUploading, setPhotoUploading] = useState(false);

  // Step 5 — Geographic location
  const provinces = useMemo(() => getProvinces(), []);
  const [province, setProvince] = useState(
    initialProperty?.province || provinces[0] || 'Maputo Cidade'
  );
  const districts = useMemo(() => getDistrictsByProvince(province), [province]);
  const [district, setDistrict] = useState(
    initialProperty?.district || districts[0] || ''
  );
  const localities = useMemo(
    () => getLocalitiesByDistrict(province, district),
    [province, district]
  );
  const neighborhoods = useMemo(
    () => getNeighborhoodsByDistrict(province, district),
    [province, district]
  );
  const [locality, setLocality] = useState(
    initialProperty?.locality || localities[0] || ''
  );
  const [neighborhood, setNeighborhood] = useState(
    initialProperty?.neighborhood || neighborhoods[0] || ''
  );
  const [zone, setZone] = useState(initialProperty?.zone || '');
  const [streetAddress, setStreetAddress] = useState(
    initialProperty?.streetAddress || ''
  );
  const [hideExactAddress, setHideExactAddress] = useState(
    Boolean(initialProperty?.hideExactAddress)
  );
  const [gps, setGps] = useState<PropertyGeoPoint | null>(
    initialProperty?.gps || null
  );

  // Step 6 — Price & Conditions
  const [consultPrice, setConsultPrice] = useState(
    Boolean(initialProperty?.consultPrice)
  );
  const [priceMzn, setPriceMzn] = useState(
    initialProperty?.priceMzn ? String(initialProperty.priceMzn) : ''
  );
  const [negotiable, setNegotiable] = useState(
    Boolean(initialProperty?.negotiable)
  );
  const [depositMzn, setDepositMzn] = useState(
    initialProperty?.depositMzn ? String(initialProperty.depositMzn) : ''
  );
  const [advanceMonths, setAdvanceMonths] = useState(
    initialProperty?.advanceMonths ? String(initialProperty.advanceMonths) : ''
  );
  const [entryAmountMzn, setEntryAmountMzn] = useState(
    initialProperty?.entryAmountMzn ? String(initialProperty.entryAmountMzn) : ''
  );

  // Step 7 — Contacts
  const [contactPhone, setContactPhone] = useState(
    initialProperty?.contactPhone || currentUserPhone || ''
  );
  const [contactWhatsapp, setContactWhatsapp] = useState(
    initialProperty?.contactWhatsapp || currentUserPhone || ''
  );
  const [contactEmail, setContactEmail] = useState(
    initialProperty?.contactEmail || ''
  );
  const [allowInquiryForm, setAllowInquiryForm] = useState(
    initialProperty ? initialProperty.allowInquiryForm !== false : true
  );

  // Step 8 — Private docs & declaration
  const [biNumberMasked, setBiNumberMasked] = useState('');
  const [biFrontDataUrl, setBiFrontDataUrl] = useState('');
  const [propertyDocNumber, setPropertyDocNumber] = useState('');
  const [propertyDocDataUrl, setPropertyDocDataUrl] = useState('');
  const [legitimacyDeclared, setLegitimacyDeclared] = useState(isEditing);

  const activePlan = plansConfig[planTier] || plansConfig.gratuito;
  const maxPhotosAllowed = activePlan.maxPhotos;

  const handleProvinceChange = (nextProv: string) => {
    setProvince(nextProv);
    const nextDists = getDistrictsByProvince(nextProv);
    const nextD = nextDists[0] || '';
    setDistrict(nextD);
    const nextLocs = getLocalitiesByDistrict(nextProv, nextD);
    const nextNeighs = getNeighborhoodsByDistrict(nextProv, nextD);
    setLocality(nextLocs[0] || '');
    setNeighborhood(nextNeighs[0] || '');
  };

  const handleDistrictChange = (nextDist: string) => {
    setDistrict(nextDist);
    const nextLocs = getLocalitiesByDistrict(province, nextDist);
    const nextNeighs = getNeighborhoodsByDistrict(province, nextDist);
    setLocality(nextLocs[0] || '');
    setNeighborhood(nextNeighs[0] || '');
  };

  const readCompressedImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const compressed = await compressImageDataUrlForDb(
          String(reader.result || ''),
          1100,
          0.78
        );
        resolve(compressed || String(reader.result || ''));
      };
      reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
      reader.readAsDataURL(file);
    });

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setErrorMsg(null);
    setPhotoUploading(true);
    try {
      const remaining = maxPhotosAllowed - photos.length;
      if (remaining <= 0) {
        setErrorMsg(
          `O plano ${activePlan.name} permite no máximo ${maxPhotosAllowed} fotografias.`
        );
        return;
      }
      const nextItems: PropertyPhotoItem[] = [];
      for (const file of files.slice(0, remaining)) {
        const url = await readCompressedImage(file);
        if (url) {
          nextItems.push({
            id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            url,
            caption: file.name.replace(/\.[^/.]+$/, '').slice(0, 80),
          });
        }
      }
      setPhotos((prev) => [...prev, ...nextItems]);
    } catch (err) {
      setErrorMsg(toUserFriendlyError(err, 'Erro ao carregar fotografias.'));
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleReplacePhoto = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploading(true);
    try {
      const url = await readCompressedImage(file);
      if (url) {
        setPhotos((prev) =>
          prev.map((item, i) => (i === idx ? { ...item, url } : item))
        );
      }
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleMovePhoto = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= photos.length) return;
    const copy = [...photos];
    const temp = copy[idx];
    copy[idx] = copy[targetIdx];
    copy[targetIdx] = temp;
    setPhotos(copy);
    if (mainPhotoIndex === idx) setMainPhotoIndex(targetIdx);
    else if (mainPhotoIndex === targetIdx) setMainPhotoIndex(idx);
  };

  const handleRemovePhoto = (idx: number) => {
    const copy = photos.filter((_, i) => i !== idx);
    setPhotos(copy);
    if (mainPhotoIndex >= copy.length) {
      setMainPhotoIndex(0);
    }
  };

  const handlePrivateFileUpload = async (
    target: 'bi' | 'doc',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = await readCompressedImage(file);
    if (target === 'bi') setBiFrontDataUrl(url);
    else setPropertyDocDataUrl(url);
  };

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Geolocalização não disponível neste dispositivo.');
      return;
    }
    setGpsStatus('A obter coordenadas GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus('Coordenadas GPS capturadas com sucesso.');
      },
      () => {
        setGpsStatus(
          'Não foi possível obter o GPS automático. Pode prosseguir com a seleção manual.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const validateCurrentStep = (): string | null => {
    if (step === 1) {
      if (!ownerName.trim()) return 'Indique o nome do proprietário ou anunciante.';
    }
    if (step === 2) {
      if (title.trim().length < 5) {
        return 'Indique um título descritivo com pelo menos 5 caracteres.';
      }
      if (description.trim().length < 12) {
        return 'Adicione uma breve descrição do imóvel (mínimo 12 caracteres).';
      }
    }
    if (step === 4) {
      if (photos.length === 0) {
        return 'Adicione pelo menos 1 fotografia real do imóvel para publicar.';
      }
    }
    if (step === 5) {
      if (!province || !district) {
        return 'Selecione a província e o distrito do imóvel.';
      }
    }
    if (step === 6) {
      if (!consultPrice && (!Number(priceMzn) || Number(priceMzn) <= 0)) {
        return 'Indique o preço em MZN ou selecione "Consultar Preço".';
      }
    }
    if (step === 7) {
      if (contactPhone.trim()) {
        const res = validateMozambiquePhone(contactPhone);
        if (!res.valid) return res.error || 'Número de telefone inválido.';
      }
      if (contactWhatsapp.trim()) {
        const res = validateMozambiquePhone(contactWhatsapp);
        if (!res.valid) return res.error || 'Número de WhatsApp inválido.';
      }
      if (!contactPhone.trim() && !contactWhatsapp.trim() && !allowInquiryForm) {
        return 'Ative pelo menos um canal de contacto (Telefone, WhatsApp ou Pedidos na plataforma).';
      }
    }
    if (step === 8) {
      if (!legitimacyDeclared) {
        return 'Confirme a declaração de legitimidade antes de avançar para a pré-visualização.';
      }
    }
    return null;
  };

  const handleNextStep = () => {
    const err = validateCurrentStep();
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setStep((s) => Math.min(9, s + 1));
  };

  const previewListing: PropertyListing = {
    id: initialProperty?.id || `imovel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    referenceCode,
    ownerId: currentUserId,
    ownerName: ownerName.trim() || currentUserName,
    ownerRole,
    purpose,
    title: title.trim() || 'Imóvel sem título',
    description: description.trim(),
    houseType: purpose !== 'buy_land' ? houseType : undefined,
    landCategory: purpose === 'buy_land' ? landCategory : undefined,
    province,
    district,
    municipality: district,
    neighborhood: neighborhood || locality || district,
    locality: locality || district,
    zone: zone.trim() || undefined,
    streetAddress: !hideExactAddress && streetAddress.trim() ? streetAddress.trim() : undefined,
    hideExactAddress,
    gps,
    priceMzn: consultPrice ? null : Number(priceMzn) || null,
    consultPrice,
    negotiable,
    depositMzn: purpose === 'rent_house' && Number(depositMzn) > 0 ? Number(depositMzn) : null,
    advanceMonths:
      purpose === 'rent_house' && Number(advanceMonths) > 0 ? Number(advanceMonths) : null,
    entryAmountMzn:
      purpose !== 'rent_house' && Number(entryAmountMzn) > 0 ? Number(entryAmountMzn) : null,
    bedrooms: purpose !== 'buy_land' && Number(bedrooms) > 0 ? Number(bedrooms) : null,
    bathrooms: purpose !== 'buy_land' && Number(bathrooms) > 0 ? Number(bathrooms) : null,
    builtAreaM2:
      purpose !== 'buy_land' && Number(builtAreaM2) > 0 ? Number(builtAreaM2) : null,
    landAreaM2: Number(landAreaM2) > 0 ? Number(landAreaM2) : null,
    floors: purpose === 'buy_house' && Number(floors) > 0 ? Number(floors) : null,
    conservationState: purpose !== 'buy_land' ? conservationState : undefined,
    furnished: purpose !== 'buy_land' ? furnished : null,
    hasYard,
    hasGarage,
    hasParking,
    hasPool,
    hasSecurity,
    hasPipedWater,
    hasElectricity,
    hasAirConditioning,
    hasEquippedKitchen,
    hasInternet,
    petsAllowed: purpose === 'rent_house' ? petsAllowed : null,
    hasRoadAccess,
    landDimensionsText:
      purpose === 'buy_land' && landDimensionsText.trim()
        ? landDimensionsText.trim()
        : undefined,
    landWidthM:
      purpose === 'buy_land' && Number(landWidthM) > 0 ? Number(landWidthM) : null,
    landLengthM:
      purpose === 'buy_land' && Number(landLengthM) > 0 ? Number(landLengthM) : null,
    isUrbanLand: purpose === 'buy_land' ? isUrbanLand : null,
    isFenced: purpose === 'buy_land' ? isFenced : null,
    declaredDocumentStatus: purpose === 'buy_land' ? declaredDocumentStatus : undefined,
    photos,
    mainPhotoIndex,
    videoUrl: activePlan.allowVideo && videoUrl.trim() ? videoUrl.trim() : undefined,
    contactPhone: contactPhone.trim() || undefined,
    contactWhatsapp: contactWhatsapp.trim() || undefined,
    contactEmail: contactEmail.trim() || undefined,
    allowInquiryForm,
    planTier,
    isFeatured: planTier === 'premium' || planTier === 'patrocinado',
    verificationStatus: initialProperty?.verificationStatus || 'pendente_analise',
    status: initialProperty?.status || 'available',
    viewsCount: initialProperty?.viewsCount || 0,
    inquiriesCount: initialProperty?.inquiriesCount || 0,
    createdAtMs: initialProperty?.createdAtMs || Date.now(),
    updatedAtMs: Date.now(),
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const saved = await createOrUpdatePropertyListingInDb(
        previewListing,
        legitimacyDeclared
          ? {
              biNumberMasked: biNumberMasked.trim(),
              biFrontDataUrl,
              propertyDocNumber: propertyDocNumber.trim(),
              propertyDocDataUrl,
              legitimacyDeclared: true,
            }
          : undefined
      );
      onSuccess(saved);
    } catch (err) {
      setErrorMsg(toUserFriendlyError(err, 'Erro ao guardar anúncio do imóvel.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-[#0A2F5A] text-white px-4 py-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Voltar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold text-[#FF8C1A] uppercase tracking-wider">
              {isEditing ? 'Editar Anúncio' : 'Cadastro de Imóvel'} · Passo {step} de 9
            </div>
            <h2 className="text-sm sm:text-base font-black truncate">
              {STEP_LABELS[step - 1]}
            </h2>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-mono font-bold shrink-0">
          {referenceCode}
        </span>
      </div>

      {/* Progress Strip */}
      <div className="grid grid-cols-9 gap-1 px-4 pt-3">
        {STEP_LABELS.map((label, idx) => {
          const stepNum = idx + 1;
          const active = stepNum === step;
          const done = stepNum < step;
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (stepNum < step) setStep(stepNum);
              }}
              aria-label={label}
              className={`h-1.5 rounded-full transition-colors ${
                active
                  ? 'bg-[#FF6B00]'
                  : done
                    ? 'bg-[#0A2F5A] cursor-pointer'
                    : 'bg-slate-200'
              }`}
            />
          );
        })}
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-[#0A2F5A] uppercase">
                O que pretende anunciar?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['rent_house', 'buy_house', 'buy_land'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setPurpose(opt)}
                    className={`p-3.5 rounded-2xl border-2 text-left cursor-pointer transition ${
                      purpose === opt
                        ? 'border-[#FF6B00] bg-[#FF6B00]/10 text-[#0A2F5A]'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-sm font-black">{PROPERTY_PURPOSE_LABELS[opt]}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {opt === 'rent_house'
                        ? 'Casas, flats e vivendas para renda mensal'
                        : opt === 'buy_house'
                          ? 'Habitações disponíveis para compra definitiva'
                          : 'Terrenos urbanos, rurais, talhões e lotes'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Nome do Anunciante / Imobiliária
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  maxLength={100}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold outline-none focus:border-[#0A2F5A]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Perfil do Anunciante
                </label>
                <select
                  value={ownerRole}
                  onChange={(e) =>
                    setOwnerRole(
                      e.target.value as 'proprietario' | 'agente' | 'agencia'
                    )
                  }
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white outline-none focus:border-[#0A2F5A]"
                >
                  <option value="proprietario">Proprietário</option>
                  <option value="agente">Agente Imobiliário</option>
                  <option value="agencia">Agência Imobiliária</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-[#0A2F5A] uppercase">
                Plano de Visibilidade
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(['gratuito', 'basico', 'premium', 'patrocinado'] as const).map(
                  (tier) => {
                    const p = plansConfig[tier];
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setPlanTier(tier)}
                        className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                          planTier === tier
                            ? 'border-[#0A2F5A] bg-[#0A2F5A]/5 ring-1 ring-[#0A2F5A]'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#0A2F5A]">
                            {p.name}
                          </span>
                          <span className="text-xs font-black text-[#FF6B00]">
                            {p.priceMzn === 0 ? 'Grátis' : formatMznNumber(p.priceMzn)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">{p.description}</p>
                      </button>
                    );
                  }
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Nota: O plano selecionado aumenta apenas o alcance e limite de fotografias, não atribuindo verificação documental ou jurídica automática.
              </p>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-3.5">
            {purpose !== 'buy_land' ? (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Tipologia da Casa
                </label>
                <select
                  value={houseType}
                  onChange={(e) => setHouseType(e.target.value as HousePropertyType)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white outline-none focus:border-[#0A2F5A]"
                >
                  {(Object.keys(HOUSE_TYPE_LABELS) as HousePropertyType[]).map((k) => (
                    <option key={k} value={k}>
                      {HOUSE_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Categoria do Terreno
                </label>
                <select
                  value={landCategory}
                  onChange={(e) => setLandCategory(e.target.value as LandCategory)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white outline-none focus:border-[#0A2F5A]"
                >
                  {(Object.keys(LAND_CATEGORY_LABELS) as LandCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {LAND_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Título do Anúncio
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  purpose === 'buy_land'
                    ? 'Ex: Talhão 20x30m bem localizado em Marracuene'
                    : 'Ex: Vivenda T3 com quintal amplo na Matola'
                }
                maxLength={140}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold outline-none focus:border-[#0A2F5A]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Descrição Completa
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descreva os principais pontos do imóvel, acessos, vizinhança e estado geral..."
                maxLength={2000}
                className="w-full p-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-[#0A2F5A]"
              />
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-4">
            {purpose !== 'buy_land' ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Quartos
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bedrooms}
                      onChange={(e) => setBedrooms(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Casas de banho
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bathrooms}
                      onChange={(e) => setBathrooms(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Área construída (m²)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={builtAreaM2}
                      onChange={(e) => setBuiltAreaM2(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Área do terreno (m²)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={landAreaM2}
                      onChange={(e) => setLandAreaM2(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Estado de Conservação
                    </label>
                    <select
                      value={conservationState}
                      onChange={(e) =>
                        setConservationState(e.target.value as HouseConservationState)
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                    >
                      {(
                        Object.keys(CONSERVATION_STATE_LABELS) as HouseConservationState[]
                      ).map((k) => (
                        <option key={k} value={k}>
                          {CONSERVATION_STATE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  {purpose === 'buy_house' && (
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Número de Pisos
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={floors}
                        onChange={(e) => setFloors(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  {[
                    { label: 'Casa mobilada', val: furnished, set: setFurnished },
                    { label: 'Quintal', val: hasYard, set: setHasYard },
                    { label: 'Garagem', val: hasGarage, set: setHasGarage },
                    { label: 'Estacionamento', val: hasParking, set: setHasParking },
                    { label: 'Segurança', val: hasSecurity, set: setHasSecurity },
                    { label: 'Água canalizada', val: hasPipedWater, set: setHasPipedWater },
                    { label: 'Energia eléctrica', val: hasElectricity, set: setHasElectricity },
                    { label: 'Acesso rodoviário', val: hasRoadAccess, set: setHasRoadAccess },
                    ...(purpose === 'rent_house'
                      ? [
                          { label: 'Ar condicionado', val: hasAirConditioning, set: setHasAirConditioning },
                          { label: 'Cozinha equipada', val: hasEquippedKitchen, set: setHasEquippedKitchen },
                          { label: 'Internet', val: hasInternet, set: setHasInternet },
                          { label: 'Animais permitidos', val: petsAllowed, set: setPetsAllowed },
                        ]
                      : [{ label: 'Piscina', val: hasPool, set: setHasPool }]),
                  ].map((item) => (
                    <label
                      key={item.label}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        item.val
                          ? 'bg-[#0A2F5A]/5 border-[#0A2F5A] text-[#0A2F5A]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={item.val}
                        onChange={(e) => item.set(e.target.checked)}
                        className="accent-[#FF6B00] w-4 h-4"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Área Total Declarada (m²)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={landAreaM2}
                      onChange={(e) => setLandAreaM2(e.target.value)}
                      placeholder="Ex: 600"
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Dimensões (Texto livre)
                    </label>
                    <input
                      type="text"
                      value={landDimensionsText}
                      onChange={(e) => setLandDimensionsText(e.target.value)}
                      placeholder="Ex: 20m x 30m"
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Largura aproximada (m)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={landWidthM}
                      onChange={(e) => setLandWidthM(e.target.value)}
                      placeholder="Opcional"
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Comprimento aproximado (m)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={landLengthM}
                      onChange={(e) => setLandLengthM(e.target.value)}
                      placeholder="Opcional"
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Situação Documental Declarada
                  </label>
                  <select
                    value={declaredDocumentStatus}
                    onChange={(e) =>
                      setDeclaredDocumentStatus(e.target.value as LandLegalDocDeclared)
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                  >
                    {(Object.keys(LAND_DOC_DECLARED_LABELS) as LandLegalDocDeclared[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {LAND_DOC_DECLARED_LABELS[k]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { label: 'Terreno urbano', val: isUrbanLand, set: setIsUrbanLand },
                    { label: 'Terreno vedado', val: isFenced, set: setIsFenced },
                    { label: 'Acesso à estrada', val: hasRoadAccess, set: setHasRoadAccess },
                    { label: 'Água disponível', val: hasPipedWater, set: setHasPipedWater },
                    { label: 'Energia disponível', val: hasElectricity, set: setHasElectricity },
                  ].map((item) => (
                    <label
                      key={item.label}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        item.val
                          ? 'bg-[#0A2F5A]/5 border-[#0A2F5A] text-[#0A2F5A]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={item.val}
                        onChange={(e) => item.set(e.target.checked)}
                        className="accent-[#FF6B00] w-4 h-4"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 4 — Fotos & Vídeo */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black text-[#0A2F5A]">
                  Fotografias do Imóvel ({photos.length}/{maxPhotosAllowed})
                </div>
                <p className="text-[11px] text-slate-500">
                  Escolha a fotografia principal e organize a ordem de apresentação.
                </p>
              </div>
              <label className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer">
                {photoUploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImagePlus className="w-4 h-4" />
                )}
                <span>Adicionar Fotos</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => void handleUploadPhotos(e)}
                  className="hidden"
                />
              </label>
            </div>

            {photos.length === 0 ? (
              <div className="py-10 rounded-2xl border-2 border-dashed border-slate-300 text-center space-y-2">
                <Camera className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-600">
                  Ainda não adicionou fotografias. Adicione fotos nítidas do imóvel.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {photos.map((photo, idx) => {
                  const isMain = idx === mainPhotoIndex;
                  return (
                    <div
                      key={photo.id}
                      className={`rounded-2xl overflow-hidden border-2 bg-slate-50 ${
                        isMain ? 'border-[#FF6B00]' : 'border-slate-200'
                      }`}
                    >
                      <div className="relative h-28 bg-slate-200">
                        <img
                          src={photo.url}
                          alt={photo.caption || `Foto ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {isMain && (
                          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-[#FF6B00] text-white text-[10px] font-black">
                            Principal
                          </span>
                        )}
                      </div>
                      <div className="p-2 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => setMainPhotoIndex(idx)}
                          title="Definir como principal"
                          className={`p-1.5 rounded-lg text-xs cursor-pointer ${
                            isMain
                              ? 'bg-[#FF6B00]/15 text-[#FF6B00]'
                              : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMovePhoto(idx, -1)}
                            className="p-1.5 rounded-lg bg-slate-200 disabled:opacity-40 text-slate-700 cursor-pointer"
                            aria-label="Mover para esquerda"
                          >
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === photos.length - 1}
                            onClick={() => handleMovePhoto(idx, 1)}
                            className="p-1.5 rounded-lg bg-slate-200 disabled:opacity-40 text-slate-700 cursor-pointer"
                            aria-label="Mover para direita"
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <label
                            title="Substituir foto"
                            className="p-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleReplacePhoto(idx, e)}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            className="p-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 cursor-pointer"
                            aria-label="Remover foto"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activePlan.allowVideo && (
              <div className="space-y-1 pt-2 border-t border-slate-200">
                <label className="block text-xs font-bold text-slate-700">
                  Link de Vídeo de Apresentação (Opcional — Plano {activePlan.name})
                </label>
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://... (.mp4 ou tour virtual)"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-semibold"
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 5 — Geo Location & GPS */}
        {step === 5 && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Província
                </label>
                <select
                  value={province}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                >
                  {provinces.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Distrito / Município
                </label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                >
                  {districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Localidade / Posto
                </label>
                <select
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                >
                  {localities.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Bairro
                </label>
                <select
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                >
                  {neighborhoods.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Zona / Ponto de Referência
                </label>
                <input
                  type="text"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="Ex: Próximo à rotunda..."
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Rua / Avenida (Opcional)
                </label>
                <input
                  type="text"
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="Ex: Av. 24 de Julho, nº ..."
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={hideExactAddress}
                onChange={(e) => setHideExactAddress(e.target.checked)}
                className="accent-[#0A2F5A] w-4 h-4"
              />
              <span>
                Ocultar endereço exacto (exibir apenas província, distrito e bairro ao público)
              </span>
            </label>

            <div className="p-3 rounded-2xl bg-[#0A2F5A]/5 border border-[#0A2F5A]/20 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-black text-[#0A2F5A] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#FF6B00]" />
                  <span>Localização GPS do Imóvel (Opcional)</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {gps
                    ? `Registado: ${gps.lat}, ${gps.lng}`
                    : gpsStatus || 'Ajuda visitantes a ver a distância em "Perto de mim".'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="h-10 px-3.5 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3c74] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>Capturar GPS</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 6 — Price & Financial Terms */}
        {step === 6 && (
          <div className="space-y-4">
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={consultPrice}
                onChange={(e) => setConsultPrice(e.target.checked)}
                className="accent-[#FF6B00] w-4 h-4"
              />
              <span>Mostrar como &quot;CONSULTAR PREÇO&quot;</span>
            </label>

            {!consultPrice && (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  {purpose === 'rent_house'
                    ? 'Valor da Renda Mensal (MZN)'
                    : 'Preço de Venda (MZN)'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={priceMzn}
                  onChange={(e) => setPriceMzn(e.target.value)}
                  placeholder="Ex: 25000"
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-black"
                />
              </div>
            )}

            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={negotiable}
                onChange={(e) => setNegotiable(e.target.checked)}
                className="accent-[#0A2F5A] w-4 h-4"
              />
              <span>Valor negociável</span>
            </label>

            {purpose === 'rent_house' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Caução / Depósito (MZN — Opcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={depositMzn}
                    onChange={(e) => setDepositMzn(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Meses Adiantados (Opcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={advanceMonths}
                    onChange={(e) => setAdvanceMonths(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Valor de Entrada Inicial (MZN — Opcional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={entryAmountMzn}
                  onChange={(e) => setEntryAmountMzn(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 7 — Direct Contact Channels */}
        {step === 7 && (
          <div className="space-y-3.5">
            <p className="text-xs text-slate-600">
              Apenas os canais que preencher abaixo ficarão visíveis no perfil do imóvel.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Telefone para Chamadas (+258)
                </label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Ex: 84 123 4567"
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  WhatsApp (+258)
                </label>
                <input
                  type="tel"
                  value={contactWhatsapp}
                  onChange={(e) => setContactWhatsapp(e.target.value)}
                  placeholder="Ex: 84 123 4567"
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Email de Contacto (Opcional)
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="email@exemplo.co.mz"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={allowInquiryForm}
                onChange={(e) => setAllowInquiryForm(e.target.checked)}
                className="accent-[#0A2F5A] w-4 h-4"
              />
              <span>Receber pedidos de informação na caixa &quot;Meus Pedidos&quot;</span>
            </label>
          </div>
        )}

        {/* STEP 8 — Private Documentation & Legitimacy */}
        {step === 8 && (
          <div className="space-y-4">
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-black">Privacidade & Segurança Documental</div>
                <p>
                  Os documentos carregados aqui são guardados em área privada e nunca ficam visíveis ao público. Servem apenas para análise administrativa interna.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Número do BI (Privado / Opcional)
                </label>
                <input
                  type="text"
                  value={biNumberMasked}
                  onChange={(e) => setBiNumberMasked(e.target.value)}
                  placeholder="Opcional"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
                <label className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0A2F5A] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{biFrontDataUrl ? 'BI Anexado' : 'Anexar Foto do BI'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePrivateFileUpload('bi', e)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Nº DUAT / Título / Procuração (Privado)
                </label>
                <input
                  type="text"
                  value={propertyDocNumber}
                  onChange={(e) => setPropertyDocNumber(e.target.value)}
                  placeholder="Opcional"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
                <label className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0A2F5A] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {propertyDocDataUrl ? 'Documento Anexado' : 'Anexar Comprovativo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePrivateFileUpload('doc', e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#0A2F5A]/5 border border-[#0A2F5A]/20 cursor-pointer text-xs text-slate-800">
              <input
                type="checkbox"
                checked={legitimacyDeclared}
                onChange={(e) => setLegitimacyDeclared(e.target.checked)}
                className="accent-[#FF6B00] w-4 h-4 mt-0.5 shrink-0"
              />
              <span className="font-semibold leading-relaxed">
                Declaro sob minha responsabilidade que tenho legitimidade para anunciar este imóvel, que os dados e fotos são verdadeiros e compreendo que {IMOVEIS_LEGAL_DISCLAIMER.toLowerCase()}
              </span>
            </label>
          </div>
        )}

        {/* STEP 9 — Final Preview */}
        {step === 9 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
              {photos[mainPhotoIndex]?.url && (
                <img
                  src={photos[mainPhotoIndex].url}
                  alt={previewListing.title}
                  className="w-full h-48 object-cover"
                />
              )}
              <div className="p-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded bg-[#0A2F5A] text-white text-[10px] font-black">
                    {PROPERTY_PURPOSE_BADGES[previewListing.purpose]}
                  </span>
                  <span className="text-xs font-mono text-slate-500">
                    Ref: {previewListing.referenceCode}
                  </span>
                  <span className="text-xs font-bold text-[#FF6B00]">
                    Plano: {activePlan.name}
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900">
                  {previewListing.title}
                </h3>
                <div className="text-lg font-black text-[#FF6B00]">
                  {formatPropertyPriceMzn(previewListing)}
                </div>
                <div className="text-xs text-slate-600 font-semibold">
                  {previewListing.neighborhood}, {previewListing.district} · {previewListing.province}
                </div>
                <p className="text-xs text-slate-600 line-clamp-3">
                  {previewListing.description}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              if (step === 1) onCancel();
              else setStep((s) => s - 1);
            }}
            className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{step === 1 ? 'Cancelar' : 'Anterior'}</span>
          </button>

          {step < 9 ? (
            <button
              type="button"
              onClick={handleNextStep}
              className="h-11 px-5 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3c74] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Continuar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit()}
              className="h-11 px-5 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{isEditing ? 'Guardar Alterações' : 'Publicar Imóvel'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
