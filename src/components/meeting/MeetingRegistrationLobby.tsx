import React, { useState, useRef } from 'react';
import {
  Users,
  Crown,
  Star,
  FileEdit,
  UserPlus,
  User,
  MapPin,
  Phone,
  ShieldCheck,
  Clock,
  Calendar,
  Check,
  Save,
  Link2,
  Share2,
  Video,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  FileText,
  Upload,
} from 'lucide-react';
import { getProvinces } from '../../data/mozambiqueLocations';
import { getMeetingRoleCapabilities } from '../../types/meeting';
import { validateMozambiquePhone } from '../../firebase';

export type MeetingUserProfileRole =
  | 'Moderador'
  | 'Co-moderador 1'
  | 'Co-moderador 2'
  | 'Secretário'
  | 'Participante';

export interface MeetingRegistrationData {
  profileRole: MeetingUserProfileRole;
  firstName: string;
  lastName: string;
  province: string;
  contactIdCode: string;
  phoneNumber: string;
  otpValidated: boolean;
  startTime: string;
  endTime: string;
  agendaFileName: string;
  agendaFileSizeKb: number;
  agendaDataUrl?: string;
}

interface MeetingRegistrationLobbyProps {
  initialMode?: 'register_setup' | 'quick_join';
  roomCode: string;
  selectedRoleProp?: MeetingUserProfileRole;
  onChangeSelectedRole?: (role: MeetingUserProfileRole) => void;
  defaultUserName?: string | null;
  defaultUserPhone?: string | null;
  defaultUserProvince?: string | null;
  isPhoneVerified?: boolean;
  invitedByHostName?: string;
  invitedByProvince?: string;
  invitedStartTime?: string;
  invitedEndTime?: string;
  onBackToApp: () => void;
  onCompleteRegistrationAndJoin: (data: MeetingRegistrationData) => void;
}

const PROFILE_ROLES: {
  number: number;
  role: MeetingUserProfileRole;
  mobileShort: string;
  icon: 'crown' | 'comoderator' | 'secretary' | 'participant';
}[] = [
  { number: 1, role: 'Moderador', mobileShort: 'Moderador', icon: 'crown' },
  { number: 2, role: 'Co-moderador 1', mobileShort: 'Co-mod. 1', icon: 'comoderator' },
  { number: 3, role: 'Co-moderador 2', mobileShort: 'Co-mod. 2', icon: 'comoderator' },
  { number: 4, role: 'Secretário', mobileShort: 'Secretário', icon: 'secretary' },
  { number: 5, role: 'Participante', mobileShort: 'Participante', icon: 'participant' },
];

function normalizeMozPhoneInput(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/^\+?258\s*/, '').trim();
}

export const MeetingRegistrationLobby: React.FC<MeetingRegistrationLobbyProps> = ({
  initialMode = 'register_setup',
  roomCode,
  selectedRoleProp,
  onChangeSelectedRole,
  defaultUserName,
  defaultUserPhone,
  defaultUserProvince,
  isPhoneVerified = false,
  invitedByHostName,
  invitedByProvince = 'Maputo',
  invitedStartTime,
  invitedEndTime,
  onBackToApp,
  onCompleteRegistrationAndJoin,
}) => {
  const provinces = getProvinces();

  const now = new Date();
  const defaultStart =
    invitedStartTime ||
    now.toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
  const defaultEnd =
    invitedEndTime ||
    new Date(now.getTime() + 60 * 60 * 1000).toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });

  const cleanDefaultName = (defaultUserName || '').trim();
  const parsedParts = cleanDefaultName ? cleanDefaultName.split(/\s+/) : [];
  const initialFirst = parsedParts[0] || '';
  const initialLast = parsedParts.slice(1).join(' ') || '';
  const initialPhone = normalizeMozPhoneInput(defaultUserPhone);

  const [entryMode, setEntryMode] = useState<'register_setup' | 'quick_join'>(initialMode);
  const [selectedRole, setSelectedRole] = useState<MeetingUserProfileRole>(
    selectedRoleProp || (initialMode === 'quick_join' ? 'Participante' : 'Moderador')
  );

  const handleSelectRole = (nextRole: MeetingUserProfileRole) => {
    setSelectedRole(nextRole);
    onChangeSelectedRole?.(nextRole);
  };

  const activeRoleCapabilities = getMeetingRoleCapabilities(selectedRole);

  // Organizer / Full Registration state (Real User State, no fake pre-filled values)
  const [firstName, setFirstName] = useState<string>(initialFirst);
  const [lastName, setLastName] = useState<string>(initialLast);
  const [province, setProvince] = useState<string>(
    defaultUserProvince || invitedByProvince || 'Maputo'
  );
  const [phoneNumber, setPhoneNumber] = useState<string>(initialPhone);
  const [otpValidated, setOtpValidated] = useState<boolean>(Boolean(isPhoneVerified));
  const [startTime, setStartTime] = useState<string>(defaultStart);
  const [endTime, setEndTime] = useState<string>(defaultEnd);
  const [agendaFileName, setAgendaFileName] = useState<string>('');
  const [agendaFileSizeKb, setAgendaFileSizeKb] = useState<number>(0);
  const [agendaDataUrl, setAgendaDataUrl] = useState<string | undefined>(undefined);

  // Quick Join state
  const [quickFirstName, setQuickFirstName] = useState<string>(initialFirst);
  const [quickLastName, setQuickLastName] = useState<string>(initialLast);
  const [quickProvince, setQuickProvince] = useState<string>(
    defaultUserProvince || invitedByProvince || 'Maputo'
  );
  const [quickPhone, setQuickPhone] = useState<string>(initialPhone);
  const [quickOtpDigits, setQuickOtpDigits] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);

  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState<boolean>(false);

  const agendaInputRef = useRef<HTMLInputElement | null>(null);
  const otpBoxRefs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];

  const handleAgendaFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    setAgendaFileName(file.name);
    setAgendaFileSizeKb(sizeKb);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAgendaDataUrl(reader.result);
      }
      setStatusToast(`Documento "${file.name}" (${sizeKb} KB) carregado com sucesso.`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const buildInviteLink = () => {
    if (typeof window === 'undefined') return `/meeting?meetingRoom=${roomCode}&invite=1`;
    const hostFull = `${firstName.trim()} ${lastName.trim()}`.trim() || 'Anfitrião MozFácil';
    const params = new URLSearchParams({
      meetingRoom: roomCode,
      invite: '1',
      host: hostFull,
      province: province || 'Maputo',
      start: startTime || defaultStart,
      end: endTime || defaultEnd,
    });
    return `${window.location.origin}/meeting?${params.toString()}`;
  };

  const handleValidateSessionContact = () => {
    const check = validateMozambiquePhone(phoneNumber);
    if (!check.valid) {
      setOtpValidated(false);
      setStatusToast(
        check.error || 'Introduza um número de telemóvel válido de Moçambique (+258).'
      );
      return;
    }

    setPhoneNumber(check.localDigits);
    setOtpValidated(true);
    setStatusToast(`Contacto ${check.formattedDisplay} validado para a sessão.`);
  };

  const handleSaveSetup = () => {
    if (!firstName.trim()) {
      setStatusToast('Por favor preencha o seu Nome antes de guardar.');
      return;
    }
    const check = validateMozambiquePhone(phoneNumber);
    if (!check.valid) {
      setStatusToast(check.error || 'Por favor indique um número de contacto válido (+258).');
      return;
    }
    setIsSaved(true);
    setStatusToast('Configuração da reunião guardada com sucesso.');
  };

  const handleCopyInviteLink = () => {
    const url = buildInviteLink();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        setStatusToast('Link de convite copiado para a área de transferência.');
      });
    } else {
      setStatusToast(`Link da reunião: ${url}`);
    }
  };

  const handleShareInviteLink = async () => {
    const url = buildInviteLink();
    const hostFull = `${firstName.trim()} ${lastName.trim()}`.trim() || 'Anfitrião MozFácil';
    const shareText = `Convite MozFácil Meeting • ${hostFull} (${province}) • ${startTime}–${endTime}. Entre na reunião:`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'MozFácil Meeting - Convite de Reunião',
          text: shareText,
          url,
        });
        setStatusToast('Convite partilhado com sucesso.');
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    if (navigator.clipboard) {
      await navigator.clipboard.writeText(`${shareText} ${url}`);
    }
    setStatusToast('Link de partilha copiado. Pode colar no WhatsApp ou enviar aos participantes.');
  };

  const handleJoinFromSetup = () => {
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    if (!cleanFirst) {
      setStatusToast('Por favor introduza o seu Nome para entrar na reunião.');
      return;
    }
    const phoneCheck = validateMozambiquePhone(phoneNumber);
    if (!phoneCheck.valid) {
      setStatusToast(
        phoneCheck.error || 'Por favor introduza um número de contacto válido (+258).'
      );
      return;
    }

    onCompleteRegistrationAndJoin({
      profileRole: selectedRole,
      firstName: cleanFirst,
      lastName: cleanLast,
      province: province || 'Maputo',
      contactIdCode: '+258',
      phoneNumber: phoneCheck.formattedDisplay,
      otpValidated: otpValidated || Boolean(isPhoneVerified),
      startTime: startTime || defaultStart,
      endTime: endTime || defaultEnd,
      agendaFileName,
      agendaFileSizeKb,
      agendaDataUrl,
    });
  };

  const handleQuickOtpChange = (index: number, val: string) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next: [string, string, string, string] = [...quickOtpDigits] as [
      string,
      string,
      string,
      string,
    ];
    next[index] = digit;
    setQuickOtpDigits(next);

    if (digit && index < 3) {
      otpBoxRefs[index + 1].current?.focus();
    }
  };

  const handleJoinFromQuickAccess = (e: React.FormEvent) => {
    e.preventDefault();
    const finalFirst = quickFirstName.trim() || firstName.trim();
    const finalLast = quickLastName.trim() || lastName.trim();
    if (!finalFirst) {
      setStatusToast('Por favor preencha o seu Nome para entrar na reunião.');
      return;
    }
    const rawPhone = quickPhone.trim() || phoneNumber.trim();
    const phoneCheck = validateMozambiquePhone(rawPhone);
    if (!phoneCheck.valid) {
      setStatusToast(
        phoneCheck.error || 'Por favor introduza um número de contacto válido (+258).'
      );
      return;
    }

    const expectedPin = roomCode.replace(/\D/g, '').padEnd(4, '0').slice(0, 4);
    const enteredPin = quickOtpDigits.join('');
    if (enteredPin.length !== 4) {
      setStatusToast('Introduza os 4 dígitos do PIN da sala ou toque em «Preencher PIN da sala».');
      return;
    }
    if (enteredPin !== expectedPin) {
      setStatusToast('O PIN da sala introduzido não corresponde ao código da reunião.');
      return;
    }

    const finalProvince = quickProvince || province || 'Maputo';

    onCompleteRegistrationAndJoin({
      profileRole: selectedRole,
      firstName: finalFirst,
      lastName: finalLast,
      province: finalProvince,
      contactIdCode: '+258',
      phoneNumber: phoneCheck.formattedDisplay,
      otpValidated: Boolean(isPhoneVerified),
      startTime: startTime || defaultStart,
      endTime: endTime || defaultEnd,
      agendaFileName,
      agendaFileSizeKb,
      agendaDataUrl,
    });
  };

  const renderRoleIcon = (
    iconType: 'crown' | 'comoderator' | 'secretary' | 'participant',
    isActive: boolean
  ) => {
    if (iconType === 'crown') {
      return (
        <Crown
          className={`w-5 h-5 sm:w-6 sm:h-6 shrink-0 ${
            isActive ? 'text-yellow-300 fill-yellow-300' : 'text-amber-400 fill-amber-400'
          }`}
        />
      );
    }
    if (iconType === 'comoderator') {
      return (
        <div className="relative flex items-center justify-center shrink-0">
          <User
            className={`w-5 h-5 sm:w-6 sm:h-6 ${
              isActive ? 'text-white fill-white' : 'text-sky-400 fill-sky-400'
            }`}
          />
          <Star
            className={`w-3 h-3 -ml-1.5 mt-2 ${
              isActive ? 'text-yellow-300 fill-yellow-300' : 'text-sky-300 fill-sky-300'
            }`}
          />
        </div>
      );
    }
    if (iconType === 'secretary') {
      return (
        <FileEdit
          className={`w-5 h-5 sm:w-6 sm:h-6 shrink-0 ${
            isActive ? 'text-white' : 'text-slate-100'
          }`}
        />
      );
    }
    return (
      <Users
        className={`w-5 h-5 sm:w-6 sm:h-6 shrink-0 ${
          isActive ? 'text-white fill-white/20' : 'text-sky-400 fill-sky-400/20'
        }`}
      />
    );
  };

  // ===========================================================================
  // SCREEN 2: ENTRAR NA REUNIÃO • ACESSO RÁPIDO (Guest / Quick Join View)
  // ===========================================================================
  if (entryMode === 'quick_join') {
    const activeHostName =
      `${firstName.trim()} ${lastName.trim()}`.trim() || invitedByHostName || '';
    const hostDisplay = activeHostName
      ? `${activeHostName} • ${province || invitedByProvince}`
      : province || invitedByProvince;

    return (
      <div className="h-full max-h-dvh flex-1 min-h-0 w-full bg-gradient-to-b from-[#001D66] via-[#002680] to-[#001752] text-white flex flex-col items-center justify-between px-3 py-2 sm:py-3 select-none overflow-hidden font-sans">
        {/* Top Navigation & Mode Switch Bar */}
        <div className="w-full max-w-md flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white border border-white/20 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar
          </button>

          <button
            type="button"
            onClick={() => setEntryMode('register_setup')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F97316]/20 hover:bg-[#F97316]/30 text-xs font-bold text-amber-300 border border-[#F97316]/50 transition-colors cursor-pointer"
          >
            Configurar Reunião
          </button>
        </div>

        {/* Faithful MozFácil Meeting Logo */}
        <div className="flex items-center justify-center gap-2.5 shrink-0 my-1">
          <div className="w-12 h-9 sm:w-14 sm:h-10 rounded-xl bg-white px-1.5 py-1 flex items-center justify-center shadow-md border border-white/80">
            <img
              src="/assets/aistudio/image_8b1dbfae.png"
              alt="MozFácil Meeting"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="text-2xl sm:text-3xl font-extrabold italic text-white drop-shadow tracking-tight">
            Meeting
          </span>
        </div>

        {statusToast && (
          <div className="w-full max-w-md px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-300/50 text-amber-100 text-xs font-bold flex items-center justify-between gap-2 shrink-0">
            <span>{statusToast}</span>
            <button
              type="button"
              onClick={() => setStatusToast(null)}
              className="text-white font-black text-xs cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* Main White Rounded Card (Zero-Scroll Mobile Viewport) */}
        <form
          onSubmit={handleJoinFromQuickAccess}
          className="w-full max-w-md flex-1 min-h-0 bg-white text-[#071739] rounded-[22px] shadow-[0_16px_48px_rgba(0,0,0,0.45)] px-3.5 py-2.5 sm:px-5 sm:py-3.5 my-1 border border-white/80 flex flex-col justify-between overflow-hidden"
        >
          {/* Header & Host Invitation */}
          <div className="shrink-0">
            <h1 className="text-base sm:text-xl font-black text-[#071739] leading-tight tracking-tight">
              Entrar na Reunião • Acesso Rápido
            </h1>

            <div className="flex items-center gap-2 mt-1 mb-1.5 text-[11px] sm:text-xs text-[#071739] bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1">
              <div className="w-5 h-5 rounded-lg bg-orange-50 border border-orange-200 flex items-center justify-center text-[#F97316] shrink-0">
                <Calendar className="w-3 h-3" />
              </div>
              <div className="leading-tight truncate">
                <span className="font-medium text-slate-700">
                  Sessão MozFácil Meeting •{' '}
                  <strong className="font-bold text-[#071739]">{hostDisplay}</strong>
                </span>
                <span className="mx-1.5 text-slate-400">•</span>
                <span className="font-extrabold text-[#071739]">
                  {startTime}–{endTime}
                </span>
              </div>
            </div>
          </div>

          {/* Profile Selection (Single 5-col row on mobile + Function Badge) */}
          <div className="shrink-0 mb-1.5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] sm:text-xs font-extrabold text-[#071739]">
                Seleccione o seu perfil<span className="text-red-600">*</span>
              </label>
              <span className="text-[10px] font-bold text-[#0D316E] bg-blue-50 px-2 py-0.5 rounded-md truncate">
                {activeRoleCapabilities.functionTitle}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {PROFILE_ROLES.map((item) => {
                const isSelected = selectedRole === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => handleSelectRole(item.role)}
                    className={`flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-xl border text-[10px] sm:text-xs font-bold transition-all cursor-pointer min-w-0 ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#F97316] to-[#FB923C] text-white border-[#EA580C] shadow-xs'
                        : 'bg-white text-[#071739] border-[#1E3A8A]/35 hover:border-[#1E3A8A]'
                    }`}
                  >
                    <span className="flex items-center gap-0.5">
                      {item.icon === 'crown' && (
                        <Crown
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-white fill-white' : 'text-[#071739]'
                          }`}
                        />
                      )}
                      {item.icon === 'comoderator' && (
                        <Star
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-white fill-white' : 'text-[#071739]'
                          }`}
                        />
                      )}
                      {item.icon === 'secretary' && (
                        <FileEdit
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-white' : 'text-[#071739]'
                          }`}
                        />
                      )}
                      {item.icon === 'participant' && (
                        <Users
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-white' : 'text-[#071739]'
                          }`}
                        />
                      )}
                    </span>
                    <span className="truncate max-w-full leading-tight">
                      <span className="sm:hidden">{item.mobileShort}</span>
                      <span className="hidden sm:inline">{item.role}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[10px] text-slate-600 font-medium truncate">
              {activeRoleCapabilities.functionSummary}
            </p>
          </div>

          {/* Form Fields */}
          <div className="space-y-1.5 shrink-0">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-extrabold text-[#071739] mb-0.5">
                  Nome<span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={quickFirstName}
                  onChange={(e) => setQuickFirstName(e.target.value)}
                  placeholder="Insira o seu nome"
                  className="w-full h-8 sm:h-9 px-2.5 rounded-xl border border-[#1E3A8A]/45 text-xs sm:text-sm text-[#071739] placeholder:text-slate-400 focus:outline-none focus:border-[#002680]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-[#071739] mb-0.5">
                  Apelido<span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={quickLastName}
                  onChange={(e) => setQuickLastName(e.target.value)}
                  placeholder="Insira o seu apelido"
                  className="w-full h-8 sm:h-9 px-2.5 rounded-xl border border-[#1E3A8A]/45 text-xs sm:text-sm text-[#071739] placeholder:text-slate-400 focus:outline-none focus:border-[#002680]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-extrabold text-[#071739] mb-0.5">
                  Província<span className="text-red-600">*</span>
                </label>
                <div className="relative flex items-center">
                  <MapPin className="w-3.5 h-3.5 text-[#071739] absolute left-2 pointer-events-none" />
                  <select
                    value={quickProvince}
                    onChange={(e) => setQuickProvince(e.target.value)}
                    className="w-full h-8 sm:h-9 pl-7 pr-6 rounded-xl border border-[#1E3A8A]/45 text-xs sm:text-sm text-[#071739] bg-white appearance-none focus:outline-none focus:border-[#002680] truncate"
                  >
                    {provinces.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#071739] absolute right-2 pointer-events-none" />
                </div>
              </div>

              <div className="sm:col-span-7">
                <label className="block text-[11px] font-extrabold text-[#071739] mb-0.5">
                  Contacto<span className="text-red-600">*</span>
                </label>
                <div className="flex items-center h-8 sm:h-9 px-1.5 rounded-xl border border-[#1E3A8A]/45 bg-white">
                  <span className="px-1.5 py-0.5 rounded-lg bg-[#1D4ED8] text-white text-[10px] font-extrabold shrink-0">
                    +258
                  </span>
                  <input
                    type="tel"
                    required
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    placeholder="84 / 82 / 86 ..."
                    className="w-full px-1.5 text-xs sm:text-sm font-medium text-[#071739] focus:outline-none font-mono min-w-0"
                  />
                </div>
              </div>
            </div>

            {/* PIN da Sala - 4 dígitos */}
            <div>
              <div className="flex items-baseline justify-between mb-0.5">
                <label className="text-[11px] font-extrabold text-[#071739]">
                  PIN da Sala (4 dígitos)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const roomDigits = roomCode.replace(/\D/g, '').padEnd(4, '0').slice(0, 4);
                    setQuickOtpDigits([
                      roomDigits[0] || '2',
                      roomDigits[1] || '0',
                      roomDigits[2] || '2',
                      roomDigits[3] || '6',
                    ]);
                    setStatusToast(`PIN da sala (${roomCode}) preenchido automaticamente.`);
                  }}
                  className="text-[10px] font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  Preencher PIN da sala
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[0, 1, 2, 3].map((idx) => (
                  <input
                    key={idx}
                    ref={otpBoxRefs[idx]}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={quickOtpDigits[idx]}
                    onChange={(e) => handleQuickOtpChange(idx, e.target.value)}
                    placeholder="•"
                    className="w-full h-8 sm:h-10 text-center text-sm sm:text-lg font-extrabold text-[#071739] rounded-xl border border-[#1E3A8A]/40 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-500/20 focus:outline-none font-mono"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Green Primary CTA Button */}
          <button
            type="submit"
            className="w-full mt-1.5 py-2 sm:py-2.5 px-5 rounded-2xl bg-gradient-to-r from-[#058743] via-[#06964B] to-[#04783B] hover:brightness-110 text-white font-extrabold text-xs sm:text-base shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
          >
            <span>Entrar na Reunião ({selectedRole})</span>
            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
          </button>
        </form>

        {/* Bottom Legal Notice */}
        <p className="text-[10px] sm:text-xs text-white/85 text-center shrink-0">
          Ao continuar, você concorda com os Termos e Política de Privacidade
        </p>
      </div>
    );
  }

  // ===========================================================================
  // SCREEN 1: REGISTO / DADOS DA CONTA E REUNIÃO (ZERO-SCROLL MOBILE VIEWPORT)
  // ===========================================================================
  return (
    <div className="h-full max-h-dvh flex-1 min-h-0 w-full bg-gradient-to-br from-[#020A1E] via-[#041844] to-[#020B22] text-white flex flex-col justify-between px-2 sm:px-6 py-1.5 sm:py-3 select-none overflow-hidden font-sans relative">
      {/* Hidden file input for Agenda PDF / Slide upload */}
      <input
        ref={agendaInputRef}
        type="file"
        accept=".pdf,application/pdf,image/*"
        onChange={handleAgendaFileUpload}
        className="hidden"
      />

      {/* Ambient decorative glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -bottom-24 -left-20 w-96 h-96 rounded-full bg-[#F97316]/20 blur-3xl" />
        <div className="absolute -top-24 right-0 w-96 h-96 rounded-full bg-sky-500/20 blur-3xl" />
      </div>

      {/* Top Header: Faithful MF Meeting Logo + Mode Switcher + Back */}
      <header className="relative z-10 w-full max-w-6xl mx-auto flex items-center justify-between gap-2 pb-1 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-10 h-7 sm:w-14 sm:h-10 rounded-xl bg-white px-1.5 py-0.5 flex items-center justify-center shadow-md border border-white/80 shrink-0">
            <img
              src="/assets/aistudio/image_8b1dbfae.png"
              alt="MozFácil Meeting"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="text-base sm:text-2xl font-black text-white tracking-wide drop-shadow truncate">
            MEETING
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setEntryMode('quick_join')}
            className="px-2.5 py-1 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-[11px] sm:text-xs font-extrabold text-sky-200 transition-all cursor-pointer whitespace-nowrap"
          >
            Acesso Rápido
          </button>
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-[11px] sm:text-xs font-bold text-white transition-all cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      {/* Status Toast Notification */}
      {statusToast && (
        <div className="relative z-20 w-full max-w-2xl mx-auto my-0.5 px-3 py-1 rounded-xl bg-emerald-950/95 border border-emerald-400/60 text-emerald-200 text-[11px] font-bold flex items-center justify-between gap-2 shadow-lg shrink-0">
          <span className="truncate">{statusToast}</span>
          <button
            type="button"
            onClick={() => setStatusToast(null)}
            className="text-emerald-300 hover:text-white font-black text-[11px] cursor-pointer shrink-0"
          >
            OK
          </button>
        </div>
      )}

      {/* Main Two-Column Registration Area (Zero-Scroll Mobile + Desktop) */}
      <main className="relative z-10 w-full max-w-6xl mx-auto flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-1.5 sm:gap-4 items-stretch overflow-hidden">
        {/* LEFT CARD: Perfis de Utilizadores (Single 5-col bar on mobile, vertical list on desktop) */}
        <section className="lg:col-span-4 bg-gradient-to-b from-[#061B49]/95 via-[#041233]/95 to-[#030D26]/95 rounded-[18px] sm:rounded-[26px] border-2 border-sky-400/60 shadow-[0_0_24px_rgba(56,189,248,0.18)] p-2 sm:p-3.5 flex flex-col justify-between overflow-hidden shrink-0">
          <div className="flex items-center justify-between gap-2 px-2.5 py-1 sm:py-1.5 rounded-xl bg-gradient-to-r from-[#0A255C] via-[#0D317A] to-[#0A255C] border border-sky-300/60 shadow-inner mb-1.5 sm:mb-2.5 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 fill-amber-400/20 shrink-0" />
              <h2 className="text-[11px] sm:text-sm font-extrabold text-white tracking-tight truncate">
                Perfis de Utilizadores
              </h2>
            </div>
            <span className="text-[10px] font-extrabold text-amber-300 bg-white/10 px-2 py-0.5 rounded-md truncate shrink-0">
              {selectedRole}
            </span>
          </div>

          <div className="grid grid-cols-5 lg:grid-cols-1 gap-1 sm:gap-1.5 lg:gap-2 my-auto">
            {PROFILE_ROLES.map((item) => {
              const isActive = selectedRole === item.role;
              const itemCaps = getMeetingRoleCapabilities(item.role);
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => handleSelectRole(item.role)}
                  className={`w-full flex flex-col lg:flex-row items-center justify-center lg:justify-start rounded-xl sm:rounded-2xl p-1 lg:p-1.5 border transition-all cursor-pointer min-w-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#F97316] via-[#FB923C] to-[#EA580C] border-amber-200 shadow-[0_0_14px_rgba(249,115,22,0.5)]'
                      : 'bg-gradient-to-r from-[#071D49] to-[#051436] border-sky-400/40 hover:border-sky-300/80'
                  }`}
                >
                  <div className="flex items-center gap-1 lg:gap-2">
                    <div
                      className={`w-5 h-5 sm:w-7 sm:h-7 lg:w-9 lg:h-9 rounded-lg flex items-center justify-center text-[10px] sm:text-xs lg:text-base font-black shrink-0 ${
                        isActive
                          ? 'bg-[#EA580C]/70 text-white border border-amber-200/60'
                          : 'bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white shadow'
                      }`}
                    >
                      {item.number}
                    </div>
                    <span className="lg:hidden">{renderRoleIcon(item.icon, isActive)}</span>
                  </div>

                  <div className="flex flex-col lg:flex-row lg:items-center gap-0.5 lg:gap-2 px-0.5 lg:px-2.5 py-0.5 text-center lg:text-left min-w-0 w-full overflow-hidden">
                    <span className="hidden lg:inline-flex shrink-0">
                      {renderRoleIcon(item.icon, isActive)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[9.5px] sm:text-xs lg:text-sm font-extrabold text-white truncate leading-tight">
                        <span className="sm:hidden">{item.mobileShort}</span>
                        <span className="hidden sm:inline">{item.role}</span>
                      </span>
                      <span className="hidden lg:block text-[10px] text-sky-100/85 truncate">
                        {itemCaps.functionTitle}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Dynamic Logical Role Function Banner */}
          <div className="mt-1.5 pt-1.5 border-t border-sky-400/25 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-sky-100 shrink-0">
            <span className="font-bold text-amber-300 shrink-0">
              {activeRoleCapabilities.functionTitle}:
            </span>
            <span className="truncate text-slate-200 flex-1 text-right lg:text-left">
              {activeRoleCapabilities.functionSummary}
            </span>
          </div>
        </section>

        {/* RIGHT CARD: Dados da Conta / Reunião */}
        <section className="lg:col-span-8 bg-white text-[#071739] rounded-[18px] sm:rounded-[28px] border-[2.5px] sm:border-[3px] border-[#F97316] shadow-[0_0_28px_rgba(249,115,22,0.3)] p-2.5 sm:p-4 flex flex-col justify-between relative overflow-hidden min-h-0">
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#04143A] via-[#0A2563] to-[#04143A] border border-sky-400/70 text-white shadow-sm mb-1.5 sm:mb-2.5 w-full shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5 text-white shrink-0" />
              <h2 className="text-xs sm:text-base font-extrabold tracking-tight truncate">
                Dados da Conta / Reunião
              </h2>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-[#F97316] text-white text-[10px] font-black shrink-0">
              {selectedRole}
            </span>
          </div>

          <div className="space-y-1.5 sm:space-y-2 my-auto">
            {/* Row 1: Nome* e Sobrenome* (Side-by-side on mobile & desktop) */}
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-1.5 sm:gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-0.5 sm:gap-3 min-w-0">
                <label className="sm:col-span-4 flex items-center gap-1 text-[10.5px] sm:text-xs font-extrabold text-[#071739]">
                  <User className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0A2563] fill-[#0A2563] shrink-0" />
                  <span className="truncate">
                    Nome<span className="text-red-600">*</span>
                  </span>
                </label>
                <div className="sm:col-span-8 flex items-center justify-between h-8 sm:h-9 px-2.5 rounded-full border border-slate-300 bg-slate-50/70 focus-within:border-[#0A2563] focus-within:bg-white min-w-0">
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full min-w-0 text-xs sm:text-sm font-bold text-slate-800 bg-transparent focus:outline-none"
                  />
                  {firstName.trim().length >= 2 && (
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 ml-1">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-0.5 sm:gap-3 min-w-0">
                <label className="sm:col-span-4 flex items-center gap-1 text-[10.5px] sm:text-xs font-extrabold text-[#071739]">
                  <User className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0A2563] fill-[#0A2563] shrink-0" />
                  <span className="truncate">
                    Sobrenome<span className="text-red-600">*</span>
                  </span>
                </label>
                <div className="sm:col-span-8 flex items-center justify-between h-8 sm:h-9 px-2.5 rounded-full border border-slate-300 bg-slate-50/70 focus-within:border-[#0A2563] focus-within:bg-white min-w-0">
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Seu apelido"
                    className="w-full min-w-0 text-xs sm:text-sm font-bold text-slate-800 bg-transparent focus:outline-none"
                  />
                  {lastName.trim().length >= 2 && (
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 ml-1">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Row 2: Província* e Contacto* (Side-by-side 2 cols on mobile to save vertical space) */}
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-1.5 sm:gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-0.5 sm:gap-3 min-w-0">
                <label className="sm:col-span-4 flex items-center gap-1 text-[10.5px] sm:text-xs font-extrabold text-[#071739]">
                  <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0A2563] shrink-0" />
                  <span className="truncate">
                    Província<span className="text-red-600">*</span>
                  </span>
                </label>
                <div className="sm:col-span-8 flex items-center justify-between h-8 sm:h-9 px-2.5 rounded-full border border-slate-300 bg-slate-50/70 min-w-0">
                  <div className="relative flex-1 flex items-center min-w-0">
                    <select
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="w-full text-[11px] sm:text-sm font-bold text-slate-800 bg-transparent appearance-none focus:outline-none pr-4 cursor-pointer truncate"
                    >
                      {provinces.map((prov) => (
                        <option key={prov} value={prov}>
                          {prov}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-700 absolute right-0.5 pointer-events-none" />
                  </div>
                  <span className="hidden sm:flex w-4 h-4 rounded-full bg-emerald-600 text-white items-center justify-center shrink-0 ml-1">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-0.5 sm:gap-3 min-w-0">
                <label className="sm:col-span-4 flex items-center gap-1 text-[10.5px] sm:text-xs font-extrabold text-[#071739]">
                  <Phone className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0A2563] fill-[#0A2563] shrink-0" />
                  <span className="truncate">
                    Contacto<span className="text-red-600">*</span>
                  </span>
                </label>
                <div className="sm:col-span-8 flex items-center justify-between h-8 sm:h-9 px-2 rounded-full border border-slate-300 bg-slate-50/70 focus-within:border-[#0A2563] focus-within:bg-white gap-1.5 min-w-0">
                  <span className="px-1.5 py-0.5 rounded-full bg-[#0A2563] text-white text-[10px] font-extrabold shrink-0">
                    +258
                  </span>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      if (!isPhoneVerified) setOtpValidated(false);
                    }}
                    placeholder="84/82/86..."
                    className="w-full min-w-0 text-[11px] sm:text-sm font-extrabold text-slate-800 bg-transparent focus:outline-none"
                  />
                  {phoneNumber.replace(/\D/g, '').length >= 9 && (
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Row 3: Validação +258* */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-0.5 sm:gap-3 min-w-0">
              <label className="sm:col-span-4 flex items-center gap-1 text-[10.5px] sm:text-xs font-extrabold text-[#071739]">
                <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0A2563] shrink-0" />
                <span>
                  Validação +258<span className="text-red-600">*</span>
                </span>
              </label>
              <div className="sm:col-span-8 flex items-center gap-1.5 min-w-0">
                <div className="flex-1 min-w-0 h-8 sm:h-9 px-3 rounded-full border border-slate-300 bg-slate-50/70 flex items-center overflow-hidden">
                  {isPhoneVerified ? (
                    <span className="text-xs font-bold text-emerald-700 truncate">
                      Contacto verificado na conta
                    </span>
                  ) : otpValidated ? (
                    <span className="text-xs font-bold text-emerald-700 truncate">
                      Número +258 validado para a sessão
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-slate-500 truncate">
                      Validar número +258 para a sessão
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleValidateSessionContact}
                  className="h-8 sm:h-9 px-3 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 hover:brightness-110 text-white text-xs font-extrabold flex items-center gap-1 shadow shrink-0 cursor-pointer"
                >
                  <Check className="w-3 h-3 stroke-[3]" />
                  <span>{otpValidated ? 'Validado' : 'Validar'}</span>
                </button>
              </div>
            </div>

            {/* Row 4: Hora de início* e Hora de término* */}
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-1.5 sm:gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-0.5 sm:gap-3 min-w-0">
                <label className="sm:col-span-4 flex items-center gap-1 text-[10.5px] sm:text-xs font-extrabold text-[#071739]">
                  <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0A2563] shrink-0" />
                  <span className="truncate">
                    Hora de início<span className="text-red-600">*</span>
                  </span>
                </label>
                <div className="sm:col-span-8 flex items-center justify-between h-8 sm:h-9 px-2.5 rounded-full border border-slate-300 bg-slate-50/70 min-w-0">
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full min-w-0 text-xs sm:text-sm font-extrabold text-slate-800 bg-transparent focus:outline-none"
                  />
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 ml-1">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-0.5 sm:gap-3 min-w-0">
                <label className="sm:col-span-4 flex items-center gap-1 text-[10.5px] sm:text-xs font-extrabold text-[#071739]">
                  <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0A2563] shrink-0" />
                  <span className="truncate">
                    Hora de término<span className="text-red-600">*</span>
                  </span>
                </label>
                <div className="sm:col-span-8 flex items-center justify-between h-8 sm:h-9 px-2.5 rounded-full border border-slate-300 bg-slate-50/70 min-w-0">
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full min-w-0 text-xs sm:text-sm font-extrabold text-slate-800 bg-transparent focus:outline-none"
                  />
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 ml-1">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                </div>
              </div>
            </div>

            {/* Row 5: Agenda da reunião */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-0.5 sm:gap-3 min-w-0">
              <label className="sm:col-span-4 flex items-center gap-1 text-[10.5px] sm:text-xs font-extrabold text-[#071739]">
                <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0A2563] shrink-0" />
                <span>Agenda da reunião</span>
              </label>
              <div className="sm:col-span-8 flex items-center gap-1.5 min-w-0 w-full">
                <div
                  onClick={() => agendaInputRef.current?.click()}
                  className="flex-1 min-w-0 h-8 sm:h-9 flex items-center justify-between px-2.5 rounded-full border border-slate-300 bg-slate-50/70 hover:bg-slate-100 cursor-pointer overflow-hidden"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black uppercase flex items-center gap-0.5 shrink-0">
                      <FileText className="w-2.5 h-2.5" />
                      PDF
                    </span>
                    <span className="text-[11px] sm:text-xs font-bold text-slate-700 truncate">
                      {agendaFileName
                        ? `${agendaFileName} (${agendaFileSizeKb} KB)`
                        : 'Documento PDF'}
                    </span>
                  </div>
                  {agendaFileName && (
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 ml-1">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => agendaInputRef.current?.click()}
                  className="h-8 sm:h-9 px-3 rounded-full bg-gradient-to-b from-[#0A2563] to-[#04143A] hover:brightness-110 text-white text-xs font-extrabold flex items-center gap-1 shadow shrink-0 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>{agendaFileName ? 'Alterar' : 'Carregar'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Bottom 4-Step Action Bar: Single 4-col row on mobile & desktop so zero vertical scroll is needed */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto pt-1.5 shrink-0">
        <div className="grid grid-cols-4 items-center gap-1.5 sm:gap-3">
          {/* 1. Guardar */}
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={handleSaveSetup}
              className={`flex-1 min-w-0 flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 p-1.5 sm:pr-3 rounded-xl sm:rounded-2xl border-2 transition-all cursor-pointer ${
                isSaved
                  ? 'bg-gradient-to-r from-emerald-900/90 to-[#071D49] border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.4)]'
                  : 'bg-gradient-to-r from-[#071D49] to-[#04102C] border-sky-300/70 hover:border-emerald-400 shadow-md'
              }`}
            >
              <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-b from-emerald-400 to-green-700 flex items-center justify-center text-white shadow shrink-0">
                <Save className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="text-left leading-tight min-w-0">
                <span className="block text-[10px] sm:text-sm font-extrabold text-white truncate">
                  Guardar
                </span>
                <span className="hidden sm:block text-[10px] font-medium text-slate-300 truncate">
                  Dados
                </span>
              </div>
            </button>
            <ChevronRight className="hidden lg:block w-4 h-4 text-[#F97316] stroke-[3] shrink-0" />
          </div>

          {/* 2. Copiar Link */}
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="flex-1 min-w-0 flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 p-1.5 sm:pr-3 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#071D49] to-[#04102C] border-2 border-sky-300/70 hover:border-sky-400 shadow-md transition-all cursor-pointer"
            >
              <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-b from-sky-400 to-blue-700 flex items-center justify-center text-white shadow shrink-0">
                <Link2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="text-left leading-tight min-w-0">
                <span className="block text-[10px] sm:text-sm font-extrabold text-white truncate">
                  Copiar
                </span>
                <span className="hidden sm:block text-[10px] font-medium text-slate-300 truncate">
                  Link
                </span>
              </div>
            </button>
            <ChevronRight className="hidden lg:block w-4 h-4 text-[#F97316] stroke-[3] shrink-0" />
          </div>

          {/* 3. Partilhar Link */}
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={handleShareInviteLink}
              className="flex-1 min-w-0 flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 p-1.5 sm:pr-3 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#071D49] to-[#04102C] border-2 border-sky-300/70 hover:border-sky-400 shadow-md transition-all cursor-pointer"
            >
              <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-b from-blue-500 to-indigo-800 flex items-center justify-center text-white shadow shrink-0">
                <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="text-left leading-tight min-w-0">
                <span className="block text-[10px] sm:text-sm font-extrabold text-white truncate">
                  Partilhar
                </span>
                <span className="hidden sm:block text-[10px] font-medium text-slate-300 truncate">
                  Convite
                </span>
              </div>
            </button>
            <ChevronRight className="hidden lg:block w-4 h-4 text-[#F97316] stroke-[3] shrink-0" />
          </div>

          {/* 4. Entrar na Reunião */}
          <div className="flex items-center min-w-0">
            <button
              type="button"
              onClick={handleJoinFromSetup}
              className="w-full min-w-0 flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 p-1.5 sm:pr-3 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#C2410C] border-2 border-amber-200 hover:brightness-110 shadow-[0_0_20px_rgba(249,115,22,0.45)] transition-all cursor-pointer"
            >
              <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-white/20 flex items-center justify-center text-white shadow shrink-0">
                <Video className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
              </div>
              <div className="text-left leading-tight min-w-0">
                <span className="block text-[10px] sm:text-sm font-extrabold text-white truncate">
                  Entrar
                </span>
                <span className="hidden sm:block text-[10px] font-bold text-amber-100 truncate">
                  {selectedRole}
                </span>
              </div>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
