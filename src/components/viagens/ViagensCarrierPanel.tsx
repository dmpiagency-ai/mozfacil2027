import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Users,
  XCircle,
} from 'lucide-react';
import { getProvinces } from '../../data/mozambiqueLocations';
import { toUserFriendlyError } from '../../firebase';
import {
  BoardingValidationColor,
  SeatLayoutType,
  ViagensAdminConfig,
  ViagensBoardingValidationLog,
  ViagensCarrier,
  ViagensDigitalTicket,
  ViagensReservation,
  ViagensTrip,
  ViagensVehicle,
} from '../../types/viagens';
import {
  canCarrierPublishTrip,
  computeTripAvailableSeats,
  formatViagensMzn,
  getPaymentStatusLabel,
  getReservationStageLabel,
} from '../../utils/viagensLogic';
import {
  confirmStage2AndIssueTicket,
  publishCarrierTrip,
  saveCarrierProfile,
  saveCarrierVehicle,
  validateTicketAtBoarding,
} from '../../services/viagensService';

type CarrierSubTab = 'boarding' | 'trips' | 'reservations' | 'profile';

interface ViagensCarrierPanelProps {
  isAuthenticated: boolean;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  adminConfig: ViagensAdminConfig;
  carrier: ViagensCarrier | null;
  vehicles: ViagensVehicle[];
  trips: ViagensTrip[];
  reservations: ViagensReservation[];
  tickets: ViagensDigitalTicket[];
  boardingLogs: ViagensBoardingValidationLog[];
  onRequireAuth: () => void;
}

export const ViagensCarrierPanel: React.FC<ViagensCarrierPanelProps> = ({
  isAuthenticated,
  userId,
  userName,
  userEmail,
  userPhone,
  adminConfig,
  carrier,
  vehicles,
  trips,
  reservations,
  tickets,
  boardingLogs,
  onRequireAuth,
}) => {
  const provinces = useMemo(() => getProvinces(), []);
  const [subTab, setSubTab] = useState<CarrierSubTab>(carrier ? 'boarding' : 'profile');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Carrier Form State
  const [companyName, setCompanyName] = useState(carrier?.companyName || '');
  const [nuit, setNuit] = useState(carrier?.nuit || '');
  const [licenseNumber, setLicenseNumber] = useState(carrier?.licenseNumber || '');
  const [address, setAddress] = useState(carrier?.address || '');
  const [province, setProvince] = useState(carrier?.province || 'Maputo Cidade');
  const [district, setDistrict] = useState(carrier?.district || '');
  const [phone, setPhone] = useState(carrier?.phone || userPhone || '');
  const [whatsapp, setWhatsapp] = useState(carrier?.whatsapp || userPhone || '');
  const [email, setEmail] = useState(carrier?.email || userEmail || '');
  const [logoUrl, setLogoUrl] = useState(carrier?.logoUrl || '');
  const [responsibleName, setResponsibleName] = useState(carrier?.responsibleName || userName || '');
  const [responsibleRole, setResponsibleRole] = useState(carrier?.responsibleRole || 'Gerente');

  // Payout Accounts
  const [bankName, setBankName] = useState(carrier?.payoutAccounts.bankAccount.bankName || '');
  const [accountHolder, setAccountHolder] = useState(
    carrier?.payoutAccounts.bankAccount.accountHolder || ''
  );
  const [accountNumber, setAccountNumber] = useState(
    carrier?.payoutAccounts.bankAccount.accountNumber || ''
  );
  const [nib, setNib] = useState(carrier?.payoutAccounts.bankAccount.nib || '');
  const [mpesaNumber, setMpesaNumber] = useState(carrier?.payoutAccounts.mpesa.number || '');
  const [mpesaHolder, setMpesaHolder] = useState(carrier?.payoutAccounts.mpesa.holderName || '');
  const [emolaNumber, setEmolaNumber] = useState(carrier?.payoutAccounts.emola.number || '');
  const [emolaHolder, setEmolaHolder] = useState(carrier?.payoutAccounts.emola.holderName || '');
  const [otherWallets, setOtherWallets] = useState(carrier?.payoutAccounts.otherWallets || '');

  useEffect(() => {
    if (!carrier) return;
    setCompanyName(carrier.companyName);
    setNuit(carrier.nuit);
    setLicenseNumber(carrier.licenseNumber);
    setAddress(carrier.address);
    setProvince(carrier.province);
    setDistrict(carrier.district);
    setPhone(carrier.phone);
    setWhatsapp(carrier.whatsapp);
    setEmail(carrier.email);
    setLogoUrl(carrier.logoUrl);
    setResponsibleName(carrier.responsibleName);
    setResponsibleRole(carrier.responsibleRole);
    setBankName(carrier.payoutAccounts.bankAccount.bankName);
    setAccountHolder(carrier.payoutAccounts.bankAccount.accountHolder);
    setAccountNumber(carrier.payoutAccounts.bankAccount.accountNumber);
    setNib(carrier.payoutAccounts.bankAccount.nib);
    setMpesaNumber(carrier.payoutAccounts.mpesa.number);
    setMpesaHolder(carrier.payoutAccounts.mpesa.holderName);
    setEmolaNumber(carrier.payoutAccounts.emola.number);
    setEmolaHolder(carrier.payoutAccounts.emola.holderName);
    setOtherWallets(carrier.payoutAccounts.otherWallets);
  }, [carrier]);

  // Vehicle Form State
  const [vehName, setVehName] = useState('');
  const [vehBrandModel, setVehBrandModel] = useState('');
  const [vehPlate, setVehPlate] = useState('');
  const [vehType, setVehType] = useState('Autocarro Executivo');
  const [vehTotalSeats, setVehTotalSeats] = useState(44);
  const [vehSeatLayout, setVehSeatLayout] = useState<SeatLayoutType>('coach_2_2');
  const [vehAmenities, setVehAmenities] = useState('AC, Bagagem, USB');

  // Trip Form State
  const [tripVehicleId, setTripVehicleId] = useState('');
  const [tripOriginProvince, setTripOriginProvince] = useState('Maputo Cidade');
  const [tripOriginTerminal, setTripOriginTerminal] = useState('Terminal da Junta');
  const [tripDestProvince, setTripDestProvince] = useState('Inhambane');
  const [tripDestTerminal, setTripDestTerminal] = useState('Terminal Rodoviário de Maxixe');
  const [tripDate, setTripDate] = useState(new Date().toISOString().slice(0, 10));
  const [tripDepartureTime, setTripDepartureTime] = useState('06:00');
  const [tripEtaTime, setTripEtaTime] = useState('13:30');
  const [tripPrice, setTripPrice] = useState(1200);
  const [tripNotes, setTripNotes] = useState('');

  // Boarding Scanner State
  const [selectedBoardingTripId, setSelectedBoardingTripId] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [scanResult, setScanResult] = useState<{
    color: BoardingValidationColor;
    statusLabel: string;
    reason: string;
    ticket: ViagensDigitalTicket | null;
  } | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedBoardingTripId && trips.length > 0) {
      setSelectedBoardingTripId(trips[0].id);
    }
  }, [trips, selectedBoardingTripId]);

  useEffect(() => {
    if (!tripVehicleId && vehicles.length > 0) {
      setTripVehicleId(vehicles[0].id);
    }
  }, [vehicles, tripVehicleId]);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  if (!isAuthenticated || !userId) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <Bus className="w-10 h-10 text-[#FF6B00] mx-auto" />
        <h3 className="text-base font-black text-[#0A2F5A]">Painel da Transportadora</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Inicie sessão com o seu Cadastro Geral MOZFÁCIL para registar a sua empresa de transportes, publicar viagens e validar bilhetes no embarque.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A2F5A] hover:bg-[#082446] text-white text-xs font-extrabold cursor-pointer"
        >
          Entrar com Cadastro Geral MOZFÁCIL
        </button>
      </div>
    );
  }

  const publishCheck = canCarrierPublishTrip(carrier);

  const handleSaveCarrier = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (companyName.trim().length < 2 || nuit.trim().length < 5 || licenseNumber.trim().length < 2) {
      setFeedback({
        type: 'err',
        text: 'Preencha o nome da empresa, NUIT e número de licença de transporte.',
      });
      return;
    }
    setBusy(true);
    try {
      await saveCarrierProfile({
        existingCarrier: carrier,
        companyName,
        nuit,
        licenseNumber,
        address,
        province,
        district,
        phone,
        whatsapp,
        email,
        logoUrl,
        responsibleName,
        responsibleRole,
        payoutAccounts: {
          bankAccount: { bankName, accountHolder, accountNumber, nib },
          mpesa: { number: mpesaNumber, holderName: mpesaHolder },
          emola: { number: emolaNumber, holderName: emolaHolder },
          otherWallets,
        },
        actorName: userName || responsibleName,
        defaultMonthlyFeeMzn: adminConfig.defaultMonthlyFeeMzn,
      });
      setFeedback({
        type: 'ok',
        text: carrier
          ? 'Dados da transportadora guardados. Alterações em contas de recebimento requerem nova verificação administrativa.'
          : 'Transportadora registada com sucesso! Aguarda aprovação da administração do MOZFÁCIL.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao guardar transportadora.') });
    } finally {
      setBusy(false);
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!carrier) return;
    setFeedback(null);
    if (vehName.trim().length < 2 || vehPlate.trim().length < 4) {
      setFeedback({ type: 'err', text: 'Informe o nome e matrícula da viatura.' });
      return;
    }
    setBusy(true);
    try {
      const created = await saveCarrierVehicle({
        carrier,
        name: vehName,
        brandModel: vehBrandModel || vehName,
        plateNumber: vehPlate,
        vehicleType: vehType,
        totalSeats: Number(vehTotalSeats),
        seatLayout: vehSeatLayout,
        amenities: vehAmenities
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setTripVehicleId(created.id);
      setVehName('');
      setVehBrandModel('');
      setVehPlate('');
      setFeedback({ type: 'ok', text: `Viatura ${created.name} (${created.plateNumber}) registada.` });
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao registar viatura.') });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!carrier) return;
    setFeedback(null);
    const vehicle = vehicles.find((v) => v.id === tripVehicleId);
    if (!vehicle) {
      setFeedback({ type: 'err', text: 'Selecione ou registe uma viatura antes de publicar a viagem.' });
      return;
    }
    if (tripOriginProvince === tripDestProvince) {
      setFeedback({ type: 'err', text: 'A província de origem e destino devem ser diferentes.' });
      return;
    }
    setBusy(true);
    try {
      await publishCarrierTrip({
        carrier,
        vehicle,
        originProvince: tripOriginProvince,
        originTerminal: tripOriginTerminal,
        destinationProvince: tripDestProvince,
        destinationTerminal: tripDestTerminal,
        departureDate: tripDate,
        departureTime: tripDepartureTime,
        estimatedArrivalTime: tripEtaTime,
        pricePerSeatMzn: Number(tripPrice),
        notes: tripNotes,
      });
      setTripNotes('');
      setFeedback({ type: 'ok', text: 'Viagem interprovincial publicada com sucesso!' });
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao publicar viagem.') });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmStage2 = async (resId: string, approved: boolean) => {
    setBusy(true);
    setFeedback(null);
    try {
      const out = await confirmStage2AndIssueTicket({
        reservationId: resId,
        approved,
        actorName: carrier?.companyName || userName,
        rejectionReason: approved ? undefined : 'Referência não localizada na conta da transportadora.',
      });
      setFeedback({
        type: 'ok',
        text: approved
          ? `Pagamento confirmado e bilhete ${out.ticket?.mfCode} emitido!`
          : 'Pagamento marcado como recusado.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao processar pagamento.') });
    } finally {
      setBusy(false);
    }
  };

  const handleValidateTicket = async (inputOverride?: string) => {
    if (!carrier) return;
    const raw = (inputOverride ?? scanInput).trim();
    if (!raw) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await validateTicketAtBoarding({
        rawInput: raw,
        targetTripId: selectedBoardingTripId,
        carrier,
        carrierTickets: tickets,
        carrierReservations: reservations,
        validatorName: userName || carrier.responsibleName || carrier.companyName,
      });
      setScanResult(res);
      setScanInput('');
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao validar bilhete no embarque.') });
    } finally {
      setBusy(false);
    }
  };

  const startQrCamera = async () => {
    setFeedback(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setFeedback({
        type: 'err',
        text: 'Câmara indisponível neste dispositivo. Utilize o campo de Código MF / Leitor USB.',
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        const tick = async () => {
          if (!videoRef.current || !streamRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const value = codes[0]?.rawValue;
            if (value) {
              stopCamera();
              await handleValidateTicket(value);
              return;
            }
          } catch {
            // Continue scanning frames
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setFeedback({
          type: 'ok',
          text: 'Câmara ligada. Se o navegador não suportar deteção nativa de QR, insira o Código MF manualmente abaixo.',
        });
      }
    } catch {
      stopCamera();
      setFeedback({
        type: 'err',
        text: 'Permissão de câmara recusada. Insira o Código MF manualmente abaixo.',
      });
    }
  };

  const boardingTripTickets = tickets.filter(
    (t) => !selectedBoardingTripId || t.tripId === selectedBoardingTripId
  );

  return (
    <div className="space-y-4">
      {/* Carrier Status Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-[#0A2F5A]">
              {carrier ? carrier.companyName : 'Registo de Transportadora'}
            </h3>
            <p className="text-xs text-slate-500">
              {carrier
                ? `Licença: ${carrier.licenseNumber} · NUIT: ${carrier.nuit} · ${carrier.province}`
                : 'Registe a sua empresa de transporte interprovincial no MOZFÁCIL.'}
            </p>
          </div>

          {carrier && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`px-2.5 py-1 rounded-lg font-extrabold border ${
                  carrier.approvalStatus === 'approved'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : carrier.approvalStatus === 'suspended' || carrier.approvalStatus === 'rejected'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                Empresa:{' '}
                {carrier.approvalStatus === 'approved'
                  ? 'Aprovada'
                  : carrier.approvalStatus === 'pending'
                    ? 'Pendente'
                    : carrier.approvalStatus}
              </span>

              <span
                className={`px-2.5 py-1 rounded-lg font-extrabold border ${
                  carrier.payoutVerified
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                Contas: {carrier.payoutVerified ? 'Verificadas' : 'Por verificar'}
              </span>

              <span
                className={`px-2.5 py-1 rounded-lg font-extrabold border ${
                  publishCheck.allowed
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
              >
                Mensalidade:{' '}
                {carrier.subscription.status === 'active'
                  ? `Activa (até ${carrier.subscription.endAtIso.slice(0, 10)})`
                  : carrier.subscription.status === 'expired'
                    ? 'Vencida'
                    : 'Pendente'}
              </span>
            </div>
          )}
        </div>

        {/* Sub-Navigation */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {[
            { id: 'boarding' as const, label: 'Embarque (QR / MF)', icon: QrCode, disabled: !carrier },
            { id: 'reservations' as const, label: 'Reservas & Pagamentos', icon: CreditCard, disabled: !carrier },
            { id: 'trips' as const, label: 'Viagens & Frota', icon: Bus, disabled: !carrier },
            { id: 'profile' as const, label: 'Empresa, Contas & Mensalidade', icon: ShieldCheck, disabled: false },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={tab.disabled}
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  subTab === tab.id
                    ? 'bg-[#0A2F5A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl p-3 text-xs border flex items-start gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SUBTAB 1: EMBARQUE & LEITOR QR / CÓDIGO MF */}
      {subTab === 'boarding' && carrier && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-black text-[#0A2F5A] flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#FF6B00]" />
                <span>Validação de Bilhete no Embarque</span>
              </h4>
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startQrCamera}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0A2F5A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Ler QR com Câmara</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  Parar Câmara
                </button>
              )}
            </div>

            {cameraActive && (
              <div className="rounded-xl overflow-hidden bg-black aspect-video border-2 border-[#FF6B00]">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Viagem em embarque:
              </label>
              <select
                value={selectedBoardingTripId}
                onChange={(e) => setSelectedBoardingTripId(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">Todas as viagens da transportadora</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.originProvince} → {t.destinationProvince} ({t.departureDate} · {t.departureTime})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Digite ou leia o Código MF (ex.: MF-VM-2026-...)"
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => handleValidateTicket()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] text-white text-xs font-black cursor-pointer shrink-0"
              >
                {busy ? 'A validar...' : 'Validar Embarque'}
              </button>
            </div>

            {/* Resultado Semafórico VERDE / VERMELHO / LARANJA */}
            {scanResult && (
              <div
                className={`rounded-2xl p-4 border-2 space-y-1.5 ${
                  scanResult.color === 'green'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                    : scanResult.color === 'orange'
                      ? 'bg-orange-50 border-[#FF6B00] text-orange-950'
                      : 'bg-red-50 border-red-500 text-red-950'
                }`}
              >
                <div className="flex items-center gap-2 font-black text-sm">
                  {scanResult.color === 'green' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : scanResult.color === 'orange' ? (
                    <Clock className="w-5 h-5 text-[#FF6B00] shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                  )}
                  <span>{scanResult.statusLabel}</span>
                </div>
                <p className="text-xs font-medium">{scanResult.reason}</p>
                {scanResult.ticket && (
                  <p className="text-xs font-bold pt-1">
                    Passageiro: {scanResult.ticket.passengerName} · Código MF:{' '}
                    <span className="font-mono">{scanResult.ticket.mfCode}</span> · Lugar(es):{' '}
                    {scanResult.ticket.seatNumbers.join(', ')}
                  </p>
                )}
              </div>
            )}

            {/* Recent Boarding Attempts */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <h5 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Registos Recentes de Embarque ({boardingLogs.length})
              </h5>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {boardingLogs.slice(0, 10).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-[#0A2F5A]">{log.mfCode}</span>
                      <p className="text-[11px] text-slate-500 truncate">{log.reason}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-extrabold uppercase text-[10px] shrink-0 ${
                        log.resultColor === 'green'
                          ? 'bg-emerald-100 text-emerald-800'
                          : log.resultColor === 'orange'
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {log.resultColor === 'green'
                        ? 'VERDE'
                        : log.resultColor === 'orange'
                          ? 'LARANJA'
                          : 'VERMELHO'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Passenger Manifest scoped strictly to carrier trips */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-black text-[#0A2F5A] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FF6B00]" />
              <span>Passageiros desta Viagem ({boardingTripTickets.length})</span>
            </h4>
            <div className="space-y-2 max-h-[420px] overflow-y-auto">
              {boardingTripTickets.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhum bilhete emitido para esta viagem.</p>
              ) : (
                boardingTripTickets.map((tkt) => (
                  <div
                    key={tkt.id}
                    className="rounded-xl border border-slate-200 p-2.5 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0A2F5A] truncate">{tkt.passengerName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{tkt.mfCode}</p>
                      <p className="text-[11px] text-slate-600">
                        Assento(s): <strong>{tkt.seatNumbers.join(', ')}</strong>
                      </p>
                    </div>
                    <span
                      className={`px-2 py-1 rounded-lg font-extrabold text-[10px] uppercase shrink-0 ${
                        tkt.status === 'used'
                          ? 'bg-slate-200 text-slate-700'
                          : tkt.status === 'valid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {tkt.status === 'used'
                        ? 'Utilizado'
                        : tkt.status === 'valid'
                          ? 'Válido'
                          : 'Cancelado'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: RESERVAS & CONFIRMAÇÃO PAGAMENTO BILHETE */}
      {subTab === 'reservations' && carrier && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h4 className="text-sm font-black text-[#0A2F5A] flex items-center gap-2">
            <Ticket className="w-4 h-4 text-[#FF6B00]" />
            <span>Reservas Recebidas & Confirmação de Bilhetes ({reservations.length})</span>
          </h4>
          {reservations.length === 0 ? (
            <p className="text-xs text-slate-500">Ainda não existem reservas nas suas viagens.</p>
          ) : (
            <div className="space-y-2.5">
              {reservations.map((res) => (
                <div
                  key={res.id}
                  className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm text-[#0A2F5A]">{res.passengerName}</strong>
                      <span className="font-mono text-slate-500">{res.passengerMzfId}</span>
                    </div>
                    <p className="text-slate-700">
                      {res.originProvince} → {res.destinationProvince} · {res.departureDate} ({res.departureTime}) · Assentos:{' '}
                      <strong>{res.seatNumbers.join(', ')}</strong>
                    </p>
                    <p className="text-slate-600">
                      1º Pagamento (Taxa MF): <strong>{getPaymentStatusLabel(res.stage1Status)}</strong> · 2º Pagamento (Bilhete {formatViagensMzn(res.ticketTotalMzn)}):{' '}
                      <strong className="text-[#FF6B00]">{getPaymentStatusLabel(res.stage2Status)}</strong>
                      {res.stage2OperationRef ? ` · Ref: ${res.stage2OperationRef}` : ''}
                    </p>
                    <p className="text-[11px] font-bold text-[#0A2F5A]">
                      {getReservationStageLabel(res.stage)}
                      {res.mfCode ? ` · Código MF: ${res.mfCode}` : ''}
                    </p>
                  </div>

                  {res.stage1Status === 'confirmed' && res.stage2Status === 'pending_verification' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleConfirmStage2(res.id, true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                      >
                        Confirmar & Emitir Bilhete
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleConfirmStage2(res.id, false)}
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-red-300 text-red-700 font-bold hover:bg-red-50 cursor-pointer"
                      >
                        Recusar
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: VIAGENS & FROTA */}
      {subTab === 'trips' && carrier && (
        <div className="space-y-4">
          {!publishCheck.allowed && (
            <div className="rounded-2xl bg-red-50 border-2 border-red-300 p-4 flex items-start gap-3 text-xs text-red-900">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-black text-sm">Publicação de novas viagens bloqueada</p>
                <p className="mt-0.5">{publishCheck.reason}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Register Vehicle */}
            <form
              onSubmit={handleAddVehicle}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
            >
              <h4 className="text-sm font-black text-[#0A2F5A] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#FF6B00]" />
                <span>Registar Viatura da Frota ({vehicles.length})</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  value={vehName}
                  onChange={(e) => setVehName(e.target.value)}
                  placeholder="Nome/Unidade (ex.: Autocarro 01)"
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300"
                />
                <input
                  type="text"
                  value={vehPlate}
                  onChange={(e) => setVehPlate(e.target.value)}
                  placeholder="Matrícula (ex.: ABC-123-MP)"
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300"
                />
                <input
                  type="text"
                  value={vehBrandModel}
                  onChange={(e) => setVehBrandModel(e.target.value)}
                  placeholder="Marca / Modelo (ex.: Marcopolo)"
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300"
                />
                <input
                  type="text"
                  value={vehType}
                  onChange={(e) => setVehType(e.target.value)}
                  placeholder="Tipo de viatura"
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300"
                />
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Nº total de lugares
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={80}
                    value={vehTotalSeats}
                    onChange={(e) => setVehTotalSeats(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Disposição dos assentos
                  </label>
                  <select
                    value={vehSeatLayout}
                    onChange={(e) => setVehSeatLayout(e.target.value as SeatLayoutType)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="coach_2_2">Autocarro 2+2 (Corredor central)</option>
                    <option value="coaster_2_1">Coaster 2+1</option>
                    <option value="minibus_3_row">Mini-Bus 3 por fila</option>
                  </select>
                </div>
              </div>
              <input
                type="text"
                value={vehAmenities}
                onChange={(e) => setVehAmenities(e.target.value)}
                placeholder="Comodidades (AC, Bagagem, USB)"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[42px] rounded-xl bg-[#0A2F5A] hover:bg-[#082446] text-white text-xs font-extrabold cursor-pointer"
              >
                Guardar Viatura na Frota
              </button>
            </form>

            {/* Publish Trip */}
            <form
              onSubmit={handlePublishTrip}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
            >
              <h4 className="text-sm font-black text-[#0A2F5A] flex items-center gap-2">
                <Bus className="w-4 h-4 text-[#FF6B00]" />
                <span>Publicar Nova Viagem</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Viatura
                  </label>
                  <select
                    value={tripVehicleId}
                    onChange={(e) => setTripVehicleId(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
                  >
                    {vehicles.length === 0 && <option value="">Registe uma viatura primeiro</option>}
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.plateNumber}) — {v.totalSeats} lugares
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Origem</label>
                  <select
                    value={tripOriginProvince}
                    onChange={(e) => setTripOriginProvince(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
                  >
                    {provinces.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Terminal de Partida
                  </label>
                  <input
                    type="text"
                    value={tripOriginTerminal}
                    onChange={(e) => setTripOriginTerminal(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Destino</label>
                  <select
                    value={tripDestProvince}
                    onChange={(e) => setTripDestProvince(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
                  >
                    {provinces.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Terminal de Chegada
                  </label>
                  <input
                    type="text"
                    value={tripDestTerminal}
                    onChange={(e) => setTripDestTerminal(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Data</label>
                  <input
                    type="date"
                    value={tripDate}
                    onChange={(e) => setTripDate(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Preço por lugar (MT)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={tripPrice}
                    onChange={(e) => setTripPrice(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Hora de Partida
                  </label>
                  <input
                    type="time"
                    value={tripDepartureTime}
                    onChange={(e) => setTripDepartureTime(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Chegada Estimada
                  </label>
                  <input
                    type="time"
                    value={tripEtaTime}
                    onChange={(e) => setTripEtaTime(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || !publishCheck.allowed}
                className="w-full min-h-[42px] rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] disabled:opacity-50 text-white text-xs font-black cursor-pointer"
              >
                Publicar Viagem Interprovincial
              </button>
            </form>
          </div>

          {/* Published Trips List */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h4 className="text-sm font-black text-[#0A2F5A]">
              Viagens Publicadas ({trips.length})
            </h4>
            <div className="space-y-2">
              {trips.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <strong className="text-sm text-[#0A2F5A]">
                      {t.originProvince} → {t.destinationProvince}
                    </strong>
                    <p className="text-slate-600">
                      {t.departureDate} · {t.departureTime} - {t.estimatedArrivalTime} · {t.vehicleLabel}
                    </p>
                  </div>
                  <div className="text-right">
                    <strong className="text-[#FF6B00] text-sm">{formatViagensMzn(t.pricePerSeatMzn)}</strong>
                    <p className="text-slate-600 tabular-nums">
                      {computeTripAvailableSeats(t)} / {t.totalSeats} lugares livres
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: EMPRESA, CONTAS & MENSALIDADE */}
      {subTab === 'profile' && (
        <form
          onSubmit={handleSaveCarrier}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 text-xs"
        >
          <div className="border-b border-slate-100 pb-2">
            <h4 className="text-sm font-black text-[#0A2F5A]">
              Dados da Transportadora & Contas de Recebimento
            </h4>
            <p className="text-slate-500">
              A activação da empresa e qualquer alteração nos dados bancários / carteiras exigem verificação pela Administração MOZFÁCIL.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Nome da Empresa *</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">NUIT *</label>
              <input
                type="text"
                value={nuit}
                onChange={(e) => setNuit(e.target.value)}
                required
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Licença / Alvará Transporte *</label>
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                required
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Província Sede *</label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              >
                {provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Distrito / Cidade</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Endereço Físico</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Telefone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">WhatsApp</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Responsável</label>
              <input
                type="text"
                value={responsibleName}
                onChange={(e) => setResponsibleName(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Cargo</label>
              <input
                type="text"
                value={responsibleRole}
                onChange={(e) => setResponsibleRole(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">URL do Logótipo (opcional)</label>
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
          </div>

          {/* Payout Accounts Section */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <h5 className="font-black text-[#0A2F5A] text-xs uppercase tracking-wider">
              Contas para Pagamento Directo de Bilhetes (M-Pesa, e-Mola, Banco)
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                value={mpesaNumber}
                onChange={(e) => setMpesaNumber(e.target.value)}
                placeholder="Número M-Pesa"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={mpesaHolder}
                onChange={(e) => setMpesaHolder(e.target.value)}
                placeholder="Titular M-Pesa"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={emolaNumber}
                onChange={(e) => setEmolaNumber(e.target.value)}
                placeholder="Número e-Mola"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={emolaHolder}
                onChange={(e) => setEmolaHolder(e.target.value)}
                placeholder="Titular e-Mola"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Banco (ex.: Millennium BIM)"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                placeholder="Titular da Conta Bancária"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Número de Conta"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={nib}
                onChange={(e) => setNib(e.target.value)}
                placeholder="NIB (21 dígitos)"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
            </div>
            <input
              type="text"
              value={otherWallets}
              onChange={(e) => setOtherWallets(e.target.value)}
              placeholder="Outras carteiras móveis ou observações de conta (opcional)"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
            />
          </div>

          {/* Subscription History */}
          {carrier && (
            <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
              <h5 className="font-black text-[#0A2F5A]">
                Mensalidade da Transportadora ({formatViagensMzn(carrier.subscription.monthlyFeeMzn)} / mês)
              </h5>
              <p className="text-slate-600">
                Estado actual: <strong>{carrier.subscription.status}</strong>{' '}
                {carrier.subscription.startAtIso && carrier.subscription.endAtIso
                  ? `(${carrier.subscription.startAtIso.slice(0, 10)} até ${carrier.subscription.endAtIso.slice(0, 10)})`
                  : ''}
              </p>
              {carrier.subscription.paymentHistory.length > 0 && (
                <div className="space-y-1 pt-1">
                  {carrier.subscription.paymentHistory.slice(0, 5).map((ph) => (
                    <div
                      key={ph.id}
                      className="flex items-center justify-between text-[11px] bg-slate-50 px-2.5 py-1.5 rounded-lg"
                    >
                      <span>
                        {ph.periodStartIso.slice(0, 10)} → {ph.periodEndIso.slice(0, 10)} ({ph.method} · {ph.reference})
                      </span>
                      <strong className="text-[#0A2F5A]">{formatViagensMzn(ph.amountMzn)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] text-white font-black text-xs cursor-pointer"
          >
            {busy ? 'A guardar...' : carrier ? 'Atualizar Dados da Transportadora' : 'Submeter Registo da Transportadora'}
          </button>
        </form>
      )}
    </div>
  );
};
