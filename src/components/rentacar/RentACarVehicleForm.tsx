import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  LocateFixed,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MOZAMBIQUE_LOCATIONS } from '../../data/mozambiqueLocations';
import {
  PHOTO_SLOT_TEMPLATES,
  RENTAL_CLASS_LIST,
  RENTAL_PURPOSE_LIST,
  RentACarVehicle,
  RentalClassId,
  RentalModalityOption,
  RentalPurposeId,
  VEHICLE_BODY_TYPE_LIST,
  VehicleBodyType,
  VehicleFuelType,
  VehiclePhotoSlot,
  VehicleTransmissionType,
  VehicleTractionType,
} from '../../types/rentACar';
import {
  compressImageDataUrl,
  validateMozambiquePhone,
  validateMozambiquePlate,
  verifyRealAssetPhoto,
} from '../../utils/moduleSecurityVerification';
import { resolveMozambiqueCoords } from '../../utils/geoDistance';
import {
  buildPhotoSlotsFromArray,
  extractValidPhotosFromSlots,
  getBodyTypeLabel,
  mapBodyTypeToLegacyCategory,
} from '../../utils/rentACarValidation';
import { saveRentACarVehicleInDb } from '../../services/rentACarService';

interface RentACarVehicleFormProps {
  initialVehicle?: RentACarVehicle | null;
  currentUserId: string;
  currentUserName: string;
  currentUserPhone: string;
  onSaved: (saved: RentACarVehicle) => void;
  onCancel: () => void;
}

export const RentACarVehicleForm: React.FC<RentACarVehicleFormProps> = ({
  initialVehicle,
  currentUserId,
  currentUserName,
  currentUserPhone,
  onSaved,
  onCancel,
}) => {
  const isEdit = Boolean(initialVehicle);

  // Secção A: Identificação da viatura
  const [brand, setBrand] = useState(initialVehicle?.brand || '');
  const [model, setModel] = useState(initialVehicle?.model || '');
  const [year, setYear] = useState(String(initialVehicle?.year || 2023));
  const [plateNumber, setPlateNumber] = useState(initialVehicle?.plateNumber || '');
  const [hidePlatePublicly, setHidePlatePublicly] = useState(
    Boolean(initialVehicle?.hidePlatePublicly)
  );
  const [color, setColor] = useState(initialVehicle?.color || '');
  const [vehicleType, setVehicleType] = useState<VehicleBodyType>(
    initialVehicle?.vehicleType || 'suvs'
  );
  const [rentalClasses, setRentalClasses] = useState<RentalClassId[]>(
    initialVehicle?.rentalClasses || ['executiva']
  );
  const [purposes, setPurposes] = useState<RentalPurposeId[]>(
    initialVehicle?.purposes || ['uso_pessoal', 'viagens']
  );
  const [seats, setSeats] = useState(String(initialVehicle?.seats || 5));
  const [doors, setDoors] = useState(String(initialVehicle?.doors || 4));

  // Secção B: Características técnicas
  const [fuel, setFuel] = useState<VehicleFuelType>(
    initialVehicle?.fuel || 'Gasóleo'
  );
  const [transmission, setTransmission] = useState<VehicleTransmissionType>(
    initialVehicle?.transmission || 'Automática'
  );
  const [traction, setTraction] = useState<VehicleTractionType>(
    initialVehicle?.traction || 'Simples'
  );
  const [engineCc, setEngineCc] = useState(initialVehicle?.engineCc || '');
  const [trunkCapacity, setTrunkCapacity] = useState(
    initialVehicle?.trunkCapacity || ''
  );
  const [hasAc, setHasAc] = useState(
    initialVehicle?.hasAc !== undefined ? initialVehicle.hasAc : true
  );
  const [equipmentsText, setEquipmentsText] = useState(
    (initialVehicle?.equipments || ['Ar Condicionado']).join(', ')
  );

  // Secção C: Modalidade de aluguer & Casamentos
  const [rentalModality, setRentalModality] = useState<RentalModalityOption>(
    initialVehicle?.rentalModality || 'ambos'
  );
  const [driverIncluded, setDriverIncluded] = useState(
    Boolean(initialVehicle?.pricing?.driverIncluded)
  );
  const [selfMinAge, setSelfMinAge] = useState(
    String(initialVehicle?.selfDriveRequirements?.minAge || 21)
  );
  const [selfMinLicenseYears, setSelfMinLicenseYears] = useState(
    String(initialVehicle?.selfDriveRequirements?.minLicenseYears || 2)
  );
  const [selfReqBi, setSelfReqBi] = useState(
    initialVehicle?.selfDriveRequirements?.requiresBiOrPassport ?? true
  );
  const [selfReqDeposit, setSelfReqDeposit] = useState(
    initialVehicle?.selfDriveRequirements?.requiresSecurityDeposit ?? true
  );

  // Casamentos & Cerimónias
  const [especialCasamentos, setEspecialCasamentos] = useState(
    Boolean(initialVehicle?.weddingFeatures?.especialCasamentos)
  );
  const [motoristaUniformizado, setMotoristaUniformizado] = useState(
    Boolean(initialVehicle?.weddingFeatures?.motoristaUniformizado)
  );
  const [decoracaoEspecial, setDecoracaoEspecial] = useState(
    Boolean(initialVehicle?.weddingFeatures?.decoracaoEspecial)
  );
  const [transporteNoivos, setTransporteNoivos] = useState(
    Boolean(initialVehicle?.weddingFeatures?.transporteNoivos)
  );
  const [transporteConvidados, setTransporteConvidados] = useState(
    Boolean(initialVehicle?.weddingFeatures?.transporteConvidados)
  );
  const [servicoCortejo, setServicoCortejo] = useState(
    Boolean(initialVehicle?.weddingFeatures?.servicoCortejo)
  );
  const [pacotesEventos, setPacotesEventos] = useState(
    Boolean(initialVehicle?.weddingFeatures?.pacotesEventos)
  );

  // Secção D: Preços (MT) configuráveis por toggle
  const [enableHour, setEnableHour] = useState(
    Boolean(initialVehicle?.pricing?.perHour)
  );
  const [priceHour, setPriceHour] = useState(
    initialVehicle?.pricing?.perHour ? String(initialVehicle.pricing.perHour) : ''
  );
  const [enableDay, setEnableDay] = useState(
    initialVehicle?.pricing?.perDay !== undefined
      ? Boolean(initialVehicle.pricing.perDay)
      : true
  );
  const [priceDay, setPriceDay] = useState(
    initialVehicle?.pricing?.perDay
      ? String(initialVehicle.pricing.perDay)
      : initialVehicle?.ratePerDay
      ? String(initialVehicle.ratePerDay)
      : ''
  );
  const [enableWeek, setEnableWeek] = useState(
    Boolean(initialVehicle?.pricing?.perWeek)
  );
  const [priceWeek, setPriceWeek] = useState(
    initialVehicle?.pricing?.perWeek ? String(initialVehicle.pricing.perWeek) : ''
  );
  const [enableMonth, setEnableMonth] = useState(
    Boolean(initialVehicle?.pricing?.perMonth)
  );
  const [priceMonth, setPriceMonth] = useState(
    initialVehicle?.pricing?.perMonth
      ? String(initialVehicle.pricing.perMonth)
      : ''
  );
  const [enableInterprov, setEnableInterprov] = useState(
    Boolean(initialVehicle?.pricing?.interprovincial)
  );
  const [priceInterprov, setPriceInterprov] = useState(
    initialVehicle?.pricing?.interprovincial
      ? String(initialVehicle.pricing.interprovincial)
      : ''
  );
  const [enableWeddingPrice, setEnableWeddingPrice] = useState(
    Boolean(initialVehicle?.pricing?.wedding)
  );
  const [priceWedding, setPriceWedding] = useState(
    initialVehicle?.pricing?.wedding ? String(initialVehicle.pricing.wedding) : ''
  );
  const [enableEventPrice, setEnableEventPrice] = useState(
    Boolean(initialVehicle?.pricing?.event)
  );
  const [priceEvent, setPriceEvent] = useState(
    initialVehicle?.pricing?.event ? String(initialVehicle.pricing.event) : ''
  );
  const [driverFeePerDay, setDriverFeePerDay] = useState(
    initialVehicle?.pricing?.driverFeePerDay
      ? String(initialVehicle.pricing.driverFeePerDay)
      : ''
  );
  const [extraKmFee, setExtraKmFee] = useState(
    initialVehicle?.pricing?.extraKmFee
      ? String(initialVehicle.pricing.extraKmFee)
      : ''
  );
  const [securityDeposit, setSecurityDeposit] = useState(
    initialVehicle?.pricing?.securityDeposit
      ? String(initialVehicle.pricing.securityDeposit)
      : ''
  );

  // Secção E: Localização & GPS
  const [province, setProvince] = useState(
    initialVehicle?.province || 'Maputo Cidade'
  );
  const [district, setDistrict] = useState(initialVehicle?.district || 'KaMpfumo');
  const [municipality, setMunicipality] = useState(
    initialVehicle?.municipality || initialVehicle?.city || 'Maputo'
  );
  const [neighborhood, setNeighborhood] = useState(
    initialVehicle?.neighborhood || ''
  );
  const [address, setAddress] = useState(initialVehicle?.address || '');
  const [referencePoint, setReferencePoint] = useState(
    initialVehicle?.referencePoint || ''
  );
  const [deliveryAvailable, setDeliveryAvailable] = useState(
    Boolean(initialVehicle?.deliveryAvailable)
  );
  const [lat, setLat] = useState<string>(
    initialVehicle?.lat !== undefined ? String(initialVehicle.lat) : ''
  );
  const [lng, setLng] = useState<string>(
    initialVehicle?.lng !== undefined ? String(initialVehicle.lng) : ''
  );
  const [gpsLoading, setGpsLoading] = useState(false);

  // Secção F: Descrição + Contacto + Docs privados + 5 Slots Fotográficos
  const [description, setDescription] = useState(initialVehicle?.description || '');
  const [ownerName, setOwnerName] = useState(
    initialVehicle?.ownerName || currentUserName || ''
  );
  const [phone, setPhone] = useState(
    initialVehicle?.phone || currentUserPhone || ''
  );
  const [whatsapp, setWhatsapp] = useState(
    initialVehicle?.whatsapp || currentUserPhone || ''
  );
  const [ownerBiFileName, setOwnerBiFileName] = useState(
    isEdit ? 'documento_bi_existente' : ''
  );
  const [livreteFileName, setLivreteFileName] = useState(
    isEdit ? 'livrete_existente' : ''
  );
  const [ownershipAccepted, setOwnershipAccepted] = useState(isEdit);

  const [photoSlots, setPhotoSlots] = useState<VehiclePhotoSlot[]>(() =>
    initialVehicle?.photoSlots?.length === 5
      ? initialVehicle.photoSlots
      : buildPhotoSlotsFromArray(initialVehicle?.photos || [])
  );
  const [mainPhotoIndex, setMainPhotoIndex] = useState(
    initialVehicle?.mainPhotoIndex || 0
  );
  const [slotUploadingIdx, setSlotUploadingIdx] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const districtsForProvince = useMemo(() => {
    return (
      MOZAMBIQUE_LOCATIONS.find((p) => p.name === province)?.districts || []
    );
  }, [province]);

  const toggleRentalClass = (id: RentalClassId) => {
    setRentalClasses((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const togglePurpose = (id: RentalPurposeId) => {
    setPurposes((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCaptureCurrentGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocalização não suportada neste dispositivo.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setGpsLoading(false);
      },
      () => {
        const resolved = resolveMozambiqueCoords({
          neighborhood,
          city: municipality,
          district,
          province,
        });
        setLat(resolved.lat.toFixed(6));
        setLng(resolved.lng.toFixed(6));
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSlotPhotoUpload = async (
    slotIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      setErrorMsg('Formato inválido. Use apenas fotografias JPG, PNG ou WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('A fotografia excede o limite de 10 MB.');
      return;
    }

    setSlotUploadingIdx(slotIdx);
    setErrorMsg(null);

    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compressed = await compressImageDataUrl(reader.result, 1280, 0.82);
        const check = await verifyRealAssetPhoto(compressed);
        if (!check.ok) {
          setSlotUploadingIdx(null);
          setErrorMsg(check.message || 'Fotografia não passou na verificação.');
          return;
        }
        setPhotoSlots((prev) =>
          prev.map((slot, i) =>
            i === slotIdx ? { ...slot, url: compressed } : slot
          )
        );
      }
      setSlotUploadingIdx(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveSlotPhoto = (slotIdx: number) => {
    setPhotoSlots((prev) =>
      prev.map((slot, i) => (i === slotIdx ? { ...slot, url: '' } : slot))
    );
    if (mainPhotoIndex === slotIdx) {
      setMainPhotoIndex(0);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!brand.trim() || !model.trim()) {
      setErrorMsg('Informe a marca e o modelo da viatura.');
      return;
    }
    const cleanPlate = plateNumber.trim().toUpperCase();
    if (!validateMozambiquePlate(cleanPlate)) {
      setErrorMsg('Informe uma matrícula moçambicana válida (Ex: AKZ-412-MC).');
      return;
    }
    if (!ownerName.trim()) {
      setErrorMsg('Informe o nome do proprietário ou da frota.');
      return;
    }
    if (whatsapp.trim() && !validateMozambiquePhone(whatsapp)) {
      setErrorMsg('O número WhatsApp deve seguir o formato +258 8X XXX XXXX.');
      return;
    }
    if (!ownerBiFileName || !livreteFileName) {
      setErrorMsg(
        'Por segurança patrimonial, anexe o BI do proprietário e o Livrete da viatura (guardados apenas para verificação administrativa).'
      );
      return;
    }
    if (!ownershipAccepted) {
      setErrorMsg('Confirme a declaração de legitimidade da viatura.');
      return;
    }

    const extracted = extractValidPhotosFromSlots(photoSlots, mainPhotoIndex);
    if (extracted.photos.length === 0) {
      setErrorMsg('Carregue pelo menos 1 fotografia real da viatura (até 5 fotografias).');
      return;
    }

    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    const fallbackCoords = resolveMozambiqueCoords({
      neighborhood,
      city: municipality || district,
      district,
      province,
    });

    const parsedPerDay = enableDay && Number(priceDay) > 0 ? Number(priceDay) : 0;

    const fullVehicle: RentACarVehicle = {
      id: initialVehicle?.id || `car-${Date.now()}`,
      brand: brand.trim(),
      model: model.trim(),
      year: Math.max(1985, Math.min(2030, Number(year) || 2023)),
      plateNumber: cleanPlate,
      hidePlatePublicly,
      color: color.trim() || 'Não especificada',
      vehicleType,
      category: mapBodyTypeToLegacyCategory(vehicleType),
      categoryLabel: getBodyTypeLabel(vehicleType),
      rentalClasses:
        rentalClasses.length > 0 ? rentalClasses : (['economica'] as RentalClassId[]),
      purposes:
        purposes.length > 0 ? purposes : (['uso_pessoal'] as RentalPurposeId[]),
      seats: Math.max(1, Number(seats) || 5),
      doors: Math.max(2, Number(doors) || 4),
      fuel,
      transmission,
      traction,
      engineCc: engineCc.trim(),
      trunkCapacity: trunkCapacity.trim(),
      hasAc,
      equipments: equipmentsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      rentalModality,
      withDriverAvailable:
        rentalModality === 'com_motorista' || rentalModality === 'ambos',
      selfDriveRequirements:
        rentalModality === 'sem_motorista' || rentalModality === 'ambos'
          ? {
              minAge: Number(selfMinAge) || 21,
              minLicenseYears: Number(selfMinLicenseYears) || 1,
              requiresBiOrPassport: selfReqBi,
              requiresSecurityDeposit: selfReqDeposit,
            }
          : undefined,
      pricing: {
        perHour: enableHour && Number(priceHour) > 0 ? Number(priceHour) : null,
        perDay: parsedPerDay > 0 ? parsedPerDay : null,
        perWeek: enableWeek && Number(priceWeek) > 0 ? Number(priceWeek) : null,
        perMonth: enableMonth && Number(priceMonth) > 0 ? Number(priceMonth) : null,
        interprovincial:
          enableInterprov && Number(priceInterprov) > 0
            ? Number(priceInterprov)
            : null,
        wedding:
          enableWeddingPrice && Number(priceWedding) > 0
            ? Number(priceWedding)
            : null,
        event:
          enableEventPrice && Number(priceEvent) > 0 ? Number(priceEvent) : null,
        driverFeePerDay:
          Number(driverFeePerDay) > 0 ? Number(driverFeePerDay) : null,
        driverIncluded,
        extraKmFee: Number(extraKmFee) > 0 ? Number(extraKmFee) : null,
        securityDeposit:
          Number(securityDeposit) > 0 ? Number(securityDeposit) : null,
      },
      ratePerDay: parsedPerDay,
      province,
      district: district.trim() || province,
      municipality: municipality.trim() || district.trim() || province,
      city: municipality.trim() || district.trim() || province,
      neighborhood: neighborhood.trim() || district.trim() || province,
      address: address.trim(),
      referencePoint: referencePoint.trim(),
      lat: Number.isFinite(parsedLat) && parsedLat !== 0 ? parsedLat : fallbackCoords.lat,
      lng: Number.isFinite(parsedLng) && parsedLng !== 0 ? parsedLng : fallbackCoords.lng,
      deliveryAvailable,
      description: description.trim(),
      photo: extracted.photo,
      photos: extracted.photos,
      photoSlots,
      mainPhotoIndex: extracted.normalizedMainIndex,
      availabilityStatus: initialVehicle?.availabilityStatus || 'disponivel',
      approvalStatus: initialVehicle?.approvalStatus || 'aprovada',
      verified: initialVehicle?.verified ?? true,
      isPremium: initialVehicle?.isPremium || false,
      weddingFeatures: {
        especialCasamentos,
        motoristaUniformizado,
        decoracaoEspecial,
        transporteNoivos,
        transporteConvidados,
        servicoCortejo,
        pacotesEventos,
      },
      ownerId: initialVehicle?.ownerId || currentUserId,
      ownerName: ownerName.trim(),
      ownerRating: initialVehicle?.ownerRating || 4.9,
      vehicleRating: initialVehicle?.vehicleRating || 4.9,
      reviewsCount: initialVehicle?.reviewsCount || 0,
      viewsCount: initialVehicle?.viewsCount || 0,
      bookingsCount: initialVehicle?.bookingsCount || 0,
      tenure: initialVehicle?.tenure || 'Proprietário Verificado',
      phone: phone.trim(),
      whatsapp: whatsapp.replace(/\D/g, ''),
      createdAt: initialVehicle?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setSubmitting(true);
    try {
      await saveRentACarVehicleInDb({
        vehicle: fullVehicle,
        ownerBiFileName,
        livreteFileName,
        isEdit,
      });
      onSaved(fullVehicle);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao guardar os dados da viatura.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-neutral-200 shadow-sm p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-[#0A2F5A]">
            {isEdit ? `Editar Viatura: ${initialVehicle?.model}` : 'Anunciar Nova Viatura'}
          </h2>
          <p className="text-xs text-neutral-500">
            Preencha os dados por secção e carregue até 5 fotografias reais da viatura.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 text-xs">
        {/* SECÇÃO A: IDENTIFICAÇÃO DA VIATURA */}
        <section className="space-y-3 bg-neutral-50/70 p-4 rounded-2xl border border-neutral-200/80">
          <h3 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
            Secção A — Identificação da Viatura
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Marca *</label>
              <input
                required
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Ex: Toyota"
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Modelo completo *</label>
              <input
                required
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Ex: Toyota Hilux 2.8 4x4"
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Ano de fabrico *</label>
              <input
                required
                type="number"
                min={1985}
                max={2030}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Matrícula *</label>
              <input
                required
                type="text"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                placeholder="AKZ-412-MC"
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-mono font-bold uppercase"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Cor</label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Ex: Branco Pérola"
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Tipo / Categoria *</label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleBodyType)}
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-bold"
              >
                {VEHICLE_BODY_TYPE_LIST.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-neutral-700 block mb-1">Lugares</label>
                <input
                  type="number"
                  min={1}
                  max={65}
                  value={seats}
                  onChange={(e) => setSeats(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-neutral-700 block mb-1">Portas</label>
                <input
                  type="number"
                  min={2}
                  max={6}
                  value={doors}
                  onChange={(e) => setDoors(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-semibold"
                />
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={hidePlatePublicly}
              onChange={(e) => setHidePlatePublicly(e.target.checked)}
              className="w-4 h-4 accent-[#FF6B00]"
            />
            <span>Ocultar matrícula completa ao público (mostrar apenas após reserva)</span>
          </label>

          {/* Classes comerciais independentes */}
          <div className="pt-2">
            <label className="font-bold text-neutral-700 block mb-1.5">
              Classes de aluguer associadas (pode escolher várias):
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RENTAL_CLASS_LIST.map((c) => {
                const active = rentalClasses.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleRentalClass(c.id)}
                    className={`h-8 px-3 rounded-lg font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                        : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Finalidades */}
          <div className="pt-1">
            <label className="font-bold text-neutral-700 block mb-1.5">
              Finalidades permitidas para esta viatura:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RENTAL_PURPOSE_LIST.map((p) => {
                const active = purposes.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePurpose(p.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                        : 'bg-white text-neutral-600 border-neutral-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECÇÃO B: CARACTERÍSTICAS TÉCNICAS */}
        <section className="space-y-3 bg-neutral-50/70 p-4 rounded-2xl border border-neutral-200/80">
          <h3 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
            Secção B — Características Técnicas
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Combustível</label>
              <select
                value={fuel}
                onChange={(e) => setFuel(e.target.value as VehicleFuelType)}
                className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-bold"
              >
                <option value="Gasolina">Gasolina</option>
                <option value="Gasóleo">Gasóleo</option>
                <option value="Gás">Gás</option>
                <option value="Eléctrico">Eléctrico</option>
                <option value="Outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Transmissão</label>
              <select
                value={transmission}
                onChange={(e) =>
                  setTransmission(e.target.value as VehicleTransmissionType)
                }
                className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-bold"
              >
                <option value="Automática">Automática</option>
                <option value="Manual">Manual</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Tracção</label>
              <select
                value={traction}
                onChange={(e) => setTraction(e.target.value as VehicleTractionType)}
                className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-bold"
              >
                <option value="Simples">Simples</option>
                <option value="4x4">4x4</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Cilindrada</label>
              <input
                type="text"
                value={engineCc}
                onChange={(e) => setEngineCc(e.target.value)}
                placeholder="Ex: 2.8L"
                className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Bagageira</label>
              <input
                type="text"
                value={trunkCapacity}
                onChange={(e) => setTrunkCapacity(e.target.value)}
                placeholder="Ex: 520 L"
                className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-bold text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hasAc}
                onChange={(e) => setHasAc(e.target.checked)}
                className="w-4 h-4 accent-[#0A2F5A]"
              />
              <span>Ar Condicionado funcional</span>
            </label>

            <div className="flex-1 min-w-[220px]">
              <input
                type="text"
                value={equipmentsText}
                onChange={(e) => setEquipmentsText(e.target.value)}
                placeholder="Outros equipamentos separados por vírgula (Bluetooth, Câmara, GPS...)"
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
          </div>
        </section>

        {/* SECÇÃO C: MODALIDADE DE ALUGUER & CASAMENTOS */}
        <section className="space-y-3 bg-neutral-50/70 p-4 rounded-2xl border border-neutral-200/80">
          <h3 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
            Secção C — Modalidade de Aluguer &amp; Eventos
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                { id: 'com_motorista', label: 'Apenas com motorista' },
                { id: 'sem_motorista', label: 'Apenas sem motorista' },
                { id: 'ambos', label: 'Com ou sem motorista' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRentalModality(opt.id)}
                className={`h-10 px-3 rounded-xl font-bold border transition cursor-pointer ${
                  rentalModality === opt.id
                    ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                    : 'bg-white text-neutral-700 border-neutral-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {rentalModality !== 'sem_motorista' && (
            <label className="inline-flex items-center gap-2 font-semibold text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={driverIncluded}
                onChange={(e) => setDriverIncluded(e.target.checked)}
                className="w-4 h-4 accent-[#FF6B00]"
              />
              <span>Motorista incluído na tarifa base (sem custo separado)</span>
            </label>
          )}

          {rentalModality !== 'com_motorista' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-white border border-neutral-200">
              <div>
                <label className="font-bold text-neutral-600 block mb-1">Idade mínima</label>
                <input
                  type="number"
                  min={18}
                  value={selfMinAge}
                  onChange={(e) => setSelfMinAge(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-neutral-50 border border-neutral-200 font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-neutral-600 block mb-1">Anos de carta</label>
                <input
                  type="number"
                  min={0}
                  value={selfMinLicenseYears}
                  onChange={(e) => setSelfMinLicenseYears(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-neutral-50 border border-neutral-200 font-semibold"
                />
              </div>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={selfReqBi}
                  onChange={(e) => setSelfReqBi(e.target.checked)}
                  className="accent-[#0A2F5A]"
                />
                <span>Exige BI/Passaporte</span>
              </label>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={selfReqDeposit}
                  onChange={(e) => setSelfReqDeposit(e.target.checked)}
                  className="accent-[#0A2F5A]"
                />
                <span>Exige caução</span>
              </label>
            </div>
          )}

          {/* Casamentos & Cerimónias flags */}
          <div className="pt-2 border-t border-neutral-200/80 space-y-2">
            <span className="font-bold text-[#0A2F5A] block">
              Opções para Casamentos, Cerimónias e Eventos:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-semibold">
              {[
                { label: 'Especial para casamentos', checked: especialCasamentos, set: setEspecialCasamentos },
                { label: 'Motorista uniformizado', checked: motoristaUniformizado, set: setMotoristaUniformizado },
                { label: 'Decoração especial disponível', checked: decoracaoEspecial, set: setDecoracaoEspecial },
                { label: 'Transporte de noivos', checked: transporteNoivos, set: setTransporteNoivos },
                { label: 'Transporte de convidados', checked: transporteConvidados, set: setTransporteConvidados },
                { label: 'Serviço para cortejo', checked: servicoCortejo, set: setServicoCortejo },
                { label: 'Pacotes para eventos', checked: pacotesEventos, set: setPacotesEventos },
              ].map((item) => (
                <label
                  key={item.label}
                  className="flex items-center gap-2 p-2 rounded-lg bg-white border border-neutral-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.set(e.target.checked)}
                    className="accent-[#FF6B00]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        </section>

        {/* SECÇÃO D: PREÇOS (MT) */}
        <section className="space-y-3 bg-neutral-50/70 p-4 rounded-2xl border border-neutral-200/80">
          <h3 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
            Secção D — Preços em Meticais (MT)
          </h3>
          <p className="text-[11px] text-neutral-500">
            Active apenas as modalidades de preço que pretende apresentar publicamente. Valores não configurados ficam como &ldquo;Sob confirmação do proprietário&rdquo;.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { label: 'Por hora (MT)', enabled: enableHour, setEnabled: setEnableHour, val: priceHour, setVal: setPriceHour },
              { label: 'Por dia (MT)', enabled: enableDay, setEnabled: setEnableDay, val: priceDay, setVal: setPriceDay },
              { label: 'Por semana (MT)', enabled: enableWeek, setEnabled: setEnableWeek, val: priceWeek, setVal: setPriceWeek },
              { label: 'Por mês (MT)', enabled: enableMonth, setEnabled: setEnableMonth, val: priceMonth, setVal: setPriceMonth },
              { label: 'Interprovincial (MT)', enabled: enableInterprov, setEnabled: setEnableInterprov, val: priceInterprov, setVal: setPriceInterprov },
              { label: 'Casamentos (MT)', enabled: enableWeddingPrice, setEnabled: setEnableWeddingPrice, val: priceWedding, setVal: setPriceWedding },
              { label: 'Eventos (MT)', enabled: enableEventPrice, setEnabled: setEnableEventPrice, val: priceEvent, setVal: setPriceEvent },
            ].map((row) => (
              <div
                key={row.label}
                className="p-2.5 rounded-xl bg-white border border-neutral-200 space-y-1.5"
              >
                <label className="flex items-center justify-between font-bold text-neutral-700 cursor-pointer">
                  <span>{row.label}</span>
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(e) => row.setEnabled(e.target.checked)}
                    className="accent-[#FF6B00]"
                  />
                </label>
                {row.enabled && (
                  <input
                    type="number"
                    min={0}
                    value={row.val}
                    onChange={(e) => row.setVal(e.target.value)}
                    placeholder="Ex: 5500"
                    className="w-full h-9 px-2.5 rounded-lg bg-neutral-50 border border-neutral-200 font-bold"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="font-bold text-neutral-700 block mb-1">
                Taxa motorista/dia (se à parte)
              </label>
              <input
                type="number"
                min={0}
                value={driverFeePerDay}
                onChange={(e) => setDriverFeePerDay(e.target.value)}
                placeholder="Ex: 1500"
                className="w-full h-9 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Taxa por km adicional (MT)</label>
              <input
                type="number"
                min={0}
                value={extraKmFee}
                onChange={(e) => setExtraKmFee(e.target.value)}
                placeholder="Ex: 25"
                className="w-full h-9 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Caução / depósito (MT)</label>
              <input
                type="number"
                min={0}
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
                placeholder="Ex: 15000"
                className="w-full h-9 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
          </div>
        </section>

        {/* SECÇÃO E: LOCALIZAÇÃO */}
        <section className="space-y-3 bg-neutral-50/70 p-4 rounded-2xl border border-neutral-200/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
              Secção E — Localização e Levantamento
            </h3>
            <button
              type="button"
              onClick={handleCaptureCurrentGps}
              className="h-8 px-3 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FF6B00] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>{gpsLoading ? 'A obter GPS...' : 'Capturar GPS de levantamento'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Província *</label>
              <select
                value={province}
                onChange={(e) => {
                  const nextProv = e.target.value;
                  setProvince(nextProv);
                  const firstDist =
                    MOZAMBIQUE_LOCATIONS.find((p) => p.name === nextProv)
                      ?.districts[0]?.name || '';
                  setDistrict(firstDist);
                }}
                className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-bold"
              >
                {MOZAMBIQUE_LOCATIONS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Distrito *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl bg-white border border-neutral-200 font-bold"
              >
                {districtsForProvince.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
                {!districtsForProvince.some((d) => d.name === district) && district && (
                  <option value={district}>{district}</option>
                )}
              </select>
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Município / Cidade</label>
              <input
                type="text"
                value={municipality}
                onChange={(e) => setMunicipality(e.target.value)}
                placeholder="Ex: Maputo / Matola"
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Bairro *</label>
              <input
                required
                type="text"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Ex: Polana Cimento"
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Endereço / Avenida (opcional)"
              className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
            />
            <input
              type="text"
              value={referencePoint}
              onChange={(e) => setReferencePoint(e.target.value)}
              placeholder="Ponto de referência (opcional)"
              className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
            />
          </div>

          <label className="inline-flex items-center gap-2 font-semibold text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={deliveryAvailable}
              onChange={(e) => setDeliveryAvailable(e.target.checked)}
              className="w-4 h-4 accent-[#FF6B00]"
            />
            <span>Possibilidade de entrega noutro local mediante acordo</span>
          </label>
        </section>

        {/* SECÇÃO F: GALERIA DE 5 FOTOGRAFIAS + DESCRIÇÃO + DOCUMENTAÇÃO PRIVADA */}
        <section className="space-y-4 bg-neutral-50/70 p-4 rounded-2xl border border-neutral-200/80">
          <div>
            <h3 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
              Secção F — Galeria Obrigatória (Máximo 5 Fotografias) &amp; Descrição
            </h3>
            <p className="text-[11px] text-neutral-500">
              Cada viatura pode ter até 5 fotografias organizadas por ângulo. Escolha qual será a fotografia principal do catálogo.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {PHOTO_SLOT_TEMPLATES.map((tpl, idx) => {
              const slot = photoSlots[idx] || {
                slotKey: tpl.slotKey,
                label: tpl.label,
                url: '',
              };
              const isMain = mainPhotoIndex === idx;

              return (
                <div
                  key={tpl.slotKey}
                  className={`rounded-2xl border p-2.5 bg-white flex flex-col justify-between gap-2 ${
                    isMain ? 'border-[#FF6B00] ring-1 ring-[#FF6B00]/40' : 'border-neutral-200'
                  }`}
                >
                  <div className="text-[11px] font-bold text-[#0A2F5A] leading-tight">
                    {tpl.label}
                    <span className="block text-[10px] font-normal text-neutral-400">
                      {tpl.hint}
                    </span>
                  </div>

                  {slot.url ? (
                    <div className="relative h-28 rounded-xl overflow-hidden bg-neutral-100">
                      <img
                        src={slot.url}
                        alt={tpl.label}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveSlotPhoto(idx)}
                        aria-label={`Remover ${tpl.label}`}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <label className="h-28 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 hover:bg-orange-50/40 flex flex-col items-center justify-center gap-1 cursor-pointer text-center p-2">
                      <Camera className="w-5 h-5 text-[#FF6B00]" />
                      <span className="text-[10.5px] font-bold text-neutral-600">
                        {slotUploadingIdx === idx ? 'A processar...' : 'Carregar foto'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleSlotPhotoUpload(idx, e)}
                        className="hidden"
                      />
                    </label>
                  )}

                  <div className="flex items-center justify-between gap-1">
                    {slot.url && (
                      <button
                        type="button"
                        onClick={() => setMainPhotoIndex(idx)}
                        className={`flex-1 h-7 px-2 rounded-lg text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          isMain
                            ? 'bg-[#FF6B00] text-white'
                            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        <Star className="w-3 h-3" />
                        <span>{isMain ? 'Principal' : 'Usar capa'}</span>
                      </button>
                    )}
                    <label className="h-7 px-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-[10px] font-bold inline-flex items-center justify-center cursor-pointer">
                      <span>{slot.url ? 'Substituir' : 'Escolher'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleSlotPhotoUpload(idx, e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <label className="font-bold text-neutral-700 block mb-1">Descrição curta da viatura</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Estado geral, pontos fortes, regras de quilometragem ou recomendações de utilização..."
              className="w-full p-3 rounded-xl bg-white border border-neutral-200 font-semibold resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Nome do Proprietário / Frota *</label>
              <input
                required
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">Telefone para Chamadas</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+258 84 ..."
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
            <div>
              <label className="font-bold text-neutral-700 block mb-1">WhatsApp do Proprietário</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+258 84 ..."
                className="w-full h-10 px-3 rounded-xl bg-white border border-neutral-200 font-semibold"
              />
            </div>
          </div>

          {/* Documentação Restrita Anti-Fraude (BI + Livrete) */}
          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
            <div className="flex items-center gap-1.5 font-extrabold text-[#0A2F5A]">
              <ShieldCheck className="w-4 h-4 text-[#FF6B00]" />
              <span>Verificação Documental Privada (não visível ao público)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="p-2.5 rounded-xl border border-dashed border-orange-400 bg-white hover:bg-orange-50/50 cursor-pointer flex items-center justify-center gap-2 font-bold text-neutral-800">
                <Upload className="w-4 h-4 text-[#FF6B00]" />
                <span>{ownerBiFileName ? `✓ BI: ${ownerBiFileName}` : 'Carregar BI do Proprietário *'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setOwnerBiFileName(e.target.files?.[0]?.name || '')}
                  className="hidden"
                />
              </label>

              <label className="p-2.5 rounded-xl border border-dashed border-orange-400 bg-white hover:bg-orange-50/50 cursor-pointer flex items-center justify-center gap-2 font-bold text-neutral-800">
                <Upload className="w-4 h-4 text-[#FF6B00]" />
                <span>{livreteFileName ? `✓ Livrete: ${livreteFileName}` : 'Carregar Livrete da Viatura *'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setLivreteFileName(e.target.files?.[0]?.name || '')}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <label className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={ownershipAccepted}
              onChange={(e) => setOwnershipAccepted(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#FF6B00]"
            />
            <span className="font-semibold text-neutral-700 leading-snug">
              Declaro ser o legítimo proprietário ou gestor autorizado desta viatura com documentação legal válida em Moçambique.
            </span>
          </label>
        </section>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 px-5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-11 px-6 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] disabled:opacity-60 text-white font-black inline-flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {submitting
                ? 'A guardar viatura...'
                : isEdit
                ? 'Guardar Alterações'
                : 'Publicar Viatura no MOZFÁCIL'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
