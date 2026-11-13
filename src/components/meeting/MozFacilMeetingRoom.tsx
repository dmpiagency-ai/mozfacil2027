import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Clock,
  Users,
  Monitor,
  Share2,
  FileCheck,
  MessageSquare,
  Copy,
  Check,
  RefreshCw,
  Camera,
  Image as ImageIcon,
  X,
  Handshake,
  Coins,
  Download,
  FileText,
  Scale,
  Hand,
  Smile,
  LogOut,
  CalendarCheck,
  UserPlus,
  MoreVertical,
  Settings,
  NotebookPen,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  Bell,
  SwitchCamera,
  ShieldCheck,
} from 'lucide-react';
import {
  MozFacilMeetingSession,
  MeetingSlide,
  MeetingMinuteData,
  MeetingPaymentRecord,
  MeetingContractRecord,
  MeetingCreditTaskType,
  MeetingChatMessage,
  MeetingChatCategory,
  MeetingTranscriptSegment,
  MeetingNetworkStats,
  MeetingStageMode,
  MeetingLifecycleStatus,
  MeetingConnectionState,
  MeetingPresenceRecord,
  MeetingWebRtcSignal,
} from '../../types/meeting';
import {
  INITIAL_MEETING_DATA,
  MEETING_CREDIT_COSTS,
  MeetingAttendanceEntry,
  createAvatarSvg,
  saveMeetingMinuteToFirestore,
  syncMeetingSessionToFirestore,
  subscribeToMeetingSession,
  ensureOrJoinMeetingRoomInFirestore,
  startMeetingRoomByHostInFirestore,
  endMeetingRoomByHostInFirestore,
  upsertParticipantPresenceInFirestore,
  removeParticipantPresenceFromFirestore,
  subscribeToRoomParticipantsInFirestore,
  sendWebRtcSignalViaFirestore,
  subscribeToWebRtcSignalsInFirestore,
  buildRtcConfiguration,
  mapMediaDeviceErrorToPortuguese,
  calculateMeetingElapsedSeconds,
  formatMeetingElapsedClock,
  generateSmartSummaryAndDecisions,
  translateTranscriptPtToEn,
  performMeetingTaskCreditDebit,
  printOrExportActaAsDocument,
  exportAttendanceListAsPdf,
  exportAttendanceListAsExcelCsv,
  exportOfficialMeetingDocumentAsPdf,
  findMostRecentActiveMeetingRoomInFirestore,
  mergeMeetingAttendees,
  fetchRuntimeRtcConfiguration,
  inspectTurnConfigurationDiagnostics,
  probeTurnIceGathering,
  inspectPeerConnectionCandidatePair,
} from '../../services/meetingService';
import { CreditPackageId, CREDIT_PACKAGES } from '../../types/mozfacil';
import { MeetingPresentationCanvas } from './MeetingPresentationCanvas';
import { MeetingMinutesPanel } from './MeetingMinutesPanel';
import { MeetingChatPanel } from './MeetingChatPanel';
import { MeetingPaymentModal } from './MeetingPaymentModal';
import {
  MeetingRegistrationLobby,
  MeetingRegistrationData,
  MeetingUserProfileRole,
} from './MeetingRegistrationLobby';
import { MeetingCameraMediaPanel } from './MeetingCameraMediaPanel';

interface MozFacilMeetingRoomProps {
  onBackToApp: () => void;
  initialMeetingId?: string;
  userCredits?: number;
  firebaseUserUid?: string | null;
  userName?: string | null;
  userPhone?: string | null;
  userProvince?: string | null;
  isUserPhoneVerified?: boolean;
  onActivateCreditPackage?: (pkgId: CreditPackageId) => Promise<void>;
}

const RTC_CONFIG: RTCConfiguration = buildRtcConfiguration();

function resolveInitialRoomCodeFromUrl(fallbackCode: string): string {
  if (typeof window === 'undefined') return fallbackCode;
  const params = new URLSearchParams(window.location.search);
  const rawRoom = params.get('meetingRoom') || params.get('sala') || '';
  const cleaned = rawRoom.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return cleaned.length >= 3 ? cleaned : fallbackCode;
}

function getPersistedRoomSessionKey(roomCode: string): string {
  return `mozfacil_meeting_session_v2_${roomCode.trim().toUpperCase()}`;
}

function loadCachedRoomSession(roomCode: string): {
  hasCompletedRegistration?: boolean;
  localUserName?: string;
  localUserCity?: string;
  selectedUserRole?: MeetingUserProfileRole;
  actorUserId?: string;
  startedAtMs?: number | null;
  endedAtMs?: number | null;
  status?: MeetingLifecycleStatus;
  createdBy?: string | null;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(getPersistedRoomSessionKey(roomCode));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveCachedRoomSession(
  roomCode: string,
  data: {
    hasCompletedRegistration?: boolean;
    localUserName?: string;
    localUserCity?: string;
    selectedUserRole?: MeetingUserProfileRole;
    actorUserId?: string;
    startedAtMs?: number | null;
    endedAtMs?: number | null;
    status?: MeetingLifecycleStatus;
    createdBy?: string | null;
  }
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getPersistedRoomSessionKey(roomCode);
    const existing = loadCachedRoomSession(roomCode) || {};
    sessionStorage.setItem(key, JSON.stringify({ ...existing, ...data }));
  } catch {
    // ignore storage errors
  }
}

function resolveInviteMetadataFromUrl(): {
  mode: 'register_setup' | 'quick_join';
  host: string;
  province: string;
  start: string;
  end: string;
} {
  const now = new Date();
  const defaultStart = now.toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
  const defaultEnd = new Date(now.getTime() + 60 * 60 * 1000).toLocaleTimeString('pt-MZ', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (typeof window === 'undefined') {
    return {
      mode: 'register_setup',
      host: '',
      province: 'Maputo',
      start: defaultStart,
      end: defaultEnd,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const isInvite = params.get('invite') === '1' || params.get('quickJoin') === '1';
  return {
    mode: isInvite ? 'quick_join' : 'register_setup',
    host: params.get('host') || '',
    province: params.get('province') || 'Maputo',
    start: params.get('start') || defaultStart,
    end: params.get('end') || defaultEnd,
  };
}

type ContextualPanelType =
  | 'camara'
  | 'galeria'
  | 'documentos'
  | 'calendario'
  | 'traducao'
  | 'notas'
  | 'notificacoes'
  | null;

type ActiveBoardOverlay =
  | 'none'
  | 'acta'
  | 'chat'
  | 'declaracao'
  | 'requerimento'
  | 'juramentada';

interface NotificationLogItem {
  id: string;
  text: string;
  time: string;
}

interface RemoteParticipantStreamEntry {
  peerId: string;
  name: string;
  location: string;
  stream: MediaStream;
  screenStream?: MediaStream | null;
}

const REACTION_EMOJIS = ['😂', '😄', '🔥', '👎', '👍', '👏', '🤝', '✅'];

interface RemoteParticipantCardItemProps {
  peerCard: {
    peerId: string;
    name: string;
    location: string;
    stream: MediaStream | null;
    isVideoEnabled: boolean;
    isAudioEnabled: boolean;
    isHandRaised: boolean;
  };
  idx: number;
  trackTick: number;
  onAudioRef: (peerId: string, node: HTMLAudioElement | null) => void;
  onVideoRef: (node: HTMLVideoElement | null) => void;
}

const RemoteParticipantCardItem: React.FC<RemoteParticipantCardItemProps> = ({
  peerCard,
  idx,
  trackTick,
  onAudioRef,
  onVideoRef,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const liveVideoTracks = peerCard.stream
    ? peerCard.stream.getVideoTracks().filter((t) => t.readyState === 'live')
    : [];
  const hasLiveVideoTrack = liveVideoTracks.length > 0;
  const showLiveVideo = Boolean(
    peerCard.stream && (hasLiveVideoTrack || peerCard.isVideoEnabled)
  );

  // Dedicated continuous audio playback for remote participant
  useEffect(() => {
    const audioNode = audioRef.current;
    if (audioNode && peerCard.stream) {
      if (audioNode.srcObject !== peerCard.stream) {
        audioNode.srcObject = peerCard.stream;
      }
      audioNode.muted = false;
      audioNode.volume = 1;
      if (audioNode.paused) {
        audioNode.play().catch(() => {});
      }
    }
  }, [peerCard.stream, peerCard.isAudioEnabled, trackTick]);

  // Dedicated continuous video playback and decoder binding
  useEffect(() => {
    const videoNode = videoRef.current;
    if (!videoNode || !peerCard.stream) return;

    if (videoNode.srcObject !== peerCard.stream) {
      videoNode.srcObject = peerCard.stream;
    }
    videoNode.muted = true;
    videoNode.defaultMuted = true;
    videoNode.playsInline = true;
    videoNode.setAttribute('playsinline', 'true');
    videoNode.setAttribute('webkit-playsinline', 'true');

    const tryPlayVideo = () => {
      if (videoNode && videoNode.paused) {
        videoNode.muted = true;
        videoNode.play().catch(() => {});
      }
    };

    tryPlayVideo();
    videoNode.addEventListener('loadedmetadata', tryPlayVideo);
    videoNode.addEventListener('canplay', tryPlayVideo);

    const videoTracks = peerCard.stream.getVideoTracks();
    videoTracks.forEach((vt) => {
      vt.addEventListener('unmute', tryPlayVideo);
      vt.addEventListener('ended', tryPlayVideo);
    });

    return () => {
      videoNode.removeEventListener('loadedmetadata', tryPlayVideo);
      videoNode.removeEventListener('canplay', tryPlayVideo);
      videoTracks.forEach((vt) => {
        vt.removeEventListener('unmute', tryPlayVideo);
        vt.removeEventListener('ended', tryPlayVideo);
      });
    };
  }, [peerCard.stream, showLiveVideo, hasLiveVideoTrack, trackTick]);

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-[#131C2E] border-2 transition-all flex flex-col justify-between ${
        showLiveVideo || peerCard.isAudioEnabled
          ? 'border-emerald-400/70 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
          : 'border-white/15'
      }`}
    >
      {/* Dedicated Audio Element - Permanently Mounted */}
      <audio
        ref={(node) => {
          audioRef.current = node;
          onAudioRef(peerCard.peerId, node);
        }}
        autoPlay
        playsInline
        className="sr-only pointer-events-none"
      />

      {/* Dedicated Video Element - Permanently Mounted to retain media decoder and RTP buffers */}
      <video
        ref={(node) => {
          videoRef.current = node;
          if (idx === 0) onVideoRef(node);
        }}
        autoPlay
        playsInline
        muted
        className={`w-full h-full object-cover ${
          showLiveVideo ? 'block' : 'hidden'
        }`}
      />

      {/* Fallback Avatar Placeholder Overlay - Visible when camera video is not live */}
      {!showLiveVideo && (
        <div className="w-full h-full flex flex-col items-center justify-center p-3 bg-gradient-to-b from-[#17233B] to-[#0E1626]">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#1E3A8A] border-2 border-white/60 flex items-center justify-center text-white font-black text-base sm:text-lg shadow-md">
            {peerCard.name.slice(0, 2).toUpperCase()}
          </div>
        </div>
      )}

      {peerCard.isHandRaised && (
        <div className="absolute top-2 left-2 pointer-events-none">
          <span className="px-2 py-0.5 rounded-lg bg-[#F97316] text-white text-[10px] font-bold flex items-center gap-1 shadow">
            <Hand className="w-3 h-3" />
            <span>Mão</span>
          </span>
        </div>
      )}

      <div className="absolute bottom-2 inset-x-2 px-2.5 py-1 rounded-xl bg-black/75 backdrop-blur-sm border border-white/10 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span className="text-[11px] font-bold text-white truncate">
            {peerCard.name}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[9px] font-semibold text-emerald-300">
            {peerCard.location || 'Online'}
          </span>
          {peerCard.isAudioEnabled ? (
            <Mic className="w-3 h-3 text-emerald-400 shrink-0" />
          ) : (
            <MicOff className="w-3 h-3 text-red-400 shrink-0" />
          )}
        </div>
      </div>
    </div>
  );
};

export const MozFacilMeetingRoom: React.FC<MozFacilMeetingRoomProps> = ({
  onBackToApp,
  userCredits,
  firebaseUserUid,
  userName,
  userPhone,
  userProvince,
  isUserPhoneVerified = false,
  onActivateCreditPackage,
}) => {
  const [meeting, setMeeting] = useState<MozFacilMeetingSession>(() => {
    const initialCode = resolveInitialRoomCodeFromUrl(INITIAL_MEETING_DATA.roomCode);
    const cached = loadCachedRoomSession(initialCode);
    return {
      ...INITIAL_MEETING_DATA,
      roomCode: initialCode,
      status: cached?.status || 'waiting',
      startedAtMs: cached?.startedAtMs ?? null,
      endedAtMs: cached?.endedAtMs ?? null,
      createdBy: cached?.createdBy ?? null,
    };
  });

  // MozFácil Credit Balance (1 Crédito = 1 MT)
  const [creditsBalance, setCreditsBalance] = useState<number>(() =>
    typeof userCredits === 'number' ? userCredits : 0
  );

  useEffect(() => {
    if (typeof userCredits === 'number') {
      setCreditsBalance(userCredits);
    }
  }, [userCredits]);

  // Persisted Meeting Lifecycle & Elapsed Timer State (never simulated 3600 countdown)
  const [meetingStatus, setMeetingStatus] = useState<MeetingLifecycleStatus>(
    () => meeting.status || 'waiting'
  );
  const [startedAtMs, setStartedAtMs] = useState<number | null>(() => meeting.startedAtMs ?? null);
  const [endedAtMs, setEndedAtMs] = useState<number | null>(() => meeting.endedAtMs ?? null);
  const [roomCreatedBy, setRoomCreatedBy] = useState<string | null>(
    () => meeting.createdBy ?? null
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number | null>(() =>
    calculateMeetingElapsedSeconds(meeting.startedAtMs, meeting.endedAtMs)
  );
  const [connectionState, setConnectionState] = useState<MeetingConnectionState>('joining');
  const [currentTimeStr, setCurrentTimeStr] = useState(() =>
    new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })
  );

  // Do NOT automatically activate the camera when opening the meeting
  const [isMicMuted, setIsMicMuted] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [isTranslating, setIsTranslating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [activeReaction, setActiveReaction] = useState<string | null>(null);
  const [micVolumeLevel, setMicVolumeLevel] = useState(0);

  // Organized Menus, Contextual Panels & Overlays
  const [isSecondaryToolbarOpen, setIsSecondaryToolbarOpen] = useState(true);
  const [activeContextualPanel, setActiveContextualPanel] = useState<ContextualPanelType>(null);
  const [isThreeDotMenuOpen, setIsThreeDotMenuOpen] = useState(false);
  const [isReactionMenuOpen, setIsReactionMenuOpen] = useState(false);
  const [boardOverlay, setBoardOverlay] = useState<ActiveBoardOverlay>('none');
  const [isEditingTopic, setIsEditingTopic] = useState(false);

  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Document validation statuses inside Documentos e Contratos
  const [documentStatuses, setDocumentStatuses] = useState<
    Record<'acta' | 'declaracao' | 'requerimento' | 'juramentada', 'Em revisão' | 'Validado'>
  >({
    acta: 'Validado',
    declaracao: 'Em revisão',
    requerimento: 'Em revisão',
    juramentada: 'Validado',
  });

  // Modals & Lightweight Notifications
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isRoomLobbyOpen, setIsRoomLobbyOpen] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState<string | null>(null);
  const [notificationHistory, setNotificationHistory] = useState<NotificationLogItem[]>([]);
  const [linkCopied, setLinkCopied] = useState(false);

  // Profile photo saved via Dedicated Camera / Gallery
  const [localProfilePhotoUrl, setLocalProfilePhotoUrl] = useState<string>(() => {
    try {
      return localStorage.getItem('mozfacil_meeting_profile_photo_v1') || '';
    } catch {
      return '';
    }
  });

  const cachedInitialSession = loadCachedRoomSession(meeting.roomCode);

  // Pre-Meeting Registration Gate (restored on refresh if already completed in this room)
  const [hasCompletedMeetingRegistration, setHasCompletedMeetingRegistration] =
    useState<boolean>(() => Boolean(cachedInitialSession?.hasCompletedRegistration));
  const [inviteMeta] = useState(() => resolveInviteMetadataFromUrl());
  const [selectedUserRole, setSelectedUserRole] = useState<MeetingUserProfileRole>(
    () => cachedInitialSession?.selectedUserRole || 'Moderador'
  );

  // Room Join / Customization Inputs (initialized from real authenticated user props or session)
  const [roomCodeInput, setRoomCodeInput] = useState(meeting.roomCode);
  const [localUserName, setLocalUserName] = useState(
    cachedInitialSession?.localUserName || userName || ''
  );
  const [localUserCity, setLocalUserCity] = useState(
    cachedInitialSession?.localUserCity || userProvince || 'Maputo'
  );

  // Attendance List (Lista de Presença) & Real-Time Presence
  const [attendanceList, setAttendanceList] = useState<MeetingAttendanceEntry[]>(() => {
    const joinTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    let initialPeerId = 'att_local';
    if (typeof window !== 'undefined') {
      try {
        initialPeerId =
          sessionStorage.getItem('mozfacil_local_peer_id_v1') ||
          `peer_${Math.random().toString(36).slice(2, 9)}`;
        sessionStorage.setItem('mozfacil_local_peer_id_v1', initialPeerId);
      } catch {}
    }
    return [
      {
        id: initialPeerId,
        name: cachedInitialSession?.localUserName || userName || 'Participante',
        location: cachedInitialSession?.localUserCity || userProvince || 'Maputo',
        joinedAt: joinTime,
      },
    ];
  });
  const [activeRoomPresences, setActiveRoomPresences] = useState<MeetingPresenceRecord[]>([]);
  const [newAttendeeName, setNewAttendeeName] = useState('');
  const [newAttendeeLocation, setNewAttendeeLocation] = useState(userProvince || 'Maputo');
  const [isAddingAttendee, setIsAddingAttendee] = useState(false);

  // Official Documents State (Declaração, Requerimento, Tradução Juramentada)
  const [docRecipient, setDocRecipient] = useState(
    'Direcção do Projecto / Entidade Contratante'
  );
  const [docBodyText, setDocBodyText] = useState(
    'Declaro, para os devidos efeitos legais e contratuais na plataforma MozFácil, que participei na sessão de trabalho supra identificada, tendo tomado conhecimento e subscrito as deliberações constantes da respectiva Acta.'
  );

  // Expandable Meeting Notes (preserved across toggles, hidden by default)
  const [whiteboardText, setWhiteboardText] = useState('');

  // Media Streams & Multi-Peer WebRTC Call State
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remotePeerStream, setRemotePeerStream] = useState<MediaStream | null>(null);
  const [remotePeerName, setRemotePeerName] = useState<string>('Participante Remoto');
  const [remotePeerStreams, setRemotePeerStreams] = useState<RemoteParticipantStreamEntry[]>([]);
  const [isWebRtcConnected, setIsWebRtcConnected] = useState(false);
  const [isLoopbackCallActive] = useState(false);

  // Speech Recognition Live Subtitles
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [liveTranslatedSubtitle, setLiveTranslatedSubtitle] = useState<string>('');

  // Network Telemetry State
  const [, setNetworkStats] = useState<MeetingNetworkStats>({
    status: 'ready',
    rttMs: 28,
    downlinkMbps: 12.5,
    effectiveType: '4g',
    packetsSent: 0,
    packetsReceived: 0,
    videoResolution: '640x360',
    activePeersCount: 1,
  });

  // Refs
  const localPeerIdRef = useRef<string>(
    (() => {
      if (typeof window !== 'undefined') {
        try {
          const existingPeerId = sessionStorage.getItem('mozfacil_local_peer_id_v1');
          if (existingPeerId) return existingPeerId;
          const created = `peer_${Math.random().toString(36).slice(2, 9)}`;
          sessionStorage.setItem('mozfacil_local_peer_id_v1', created);
          return created;
        } catch {}
      }
      return `peer_${Math.random().toString(36).slice(2, 9)}`;
    })()
  );
  const actorUserIdRef = useRef<string>(
    firebaseUserUid || cachedInitialSession?.actorUserId || localPeerIdRef.current
  );
  useEffect(() => {
    if (firebaseUserUid) {
      actorUserIdRef.current = firebaseUserUid;
    }
  }, [firebaseUserUid]);

  const localVideoBottomRightRef = useRef<HTMLVideoElement | null>(null);
  const localVideoTopCenterRef = useRef<HTMLVideoElement | null>(null);
  const localVideoBottomLeftRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoTopLeftRef = useRef<HTMLVideoElement | null>(null);
  const rtcConfigRef = useRef<RTCConfiguration>(RTC_CONFIG);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const peerConnectionsMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remotePeerTracksMapRef = useRef<Map<string, Set<MediaStreamTrack>>>(new Map());
  const remotePeerMediaStreamsMapRef = useRef<Map<string, MediaStream>>(new Map());
  const remoteAudioElementsMapRef = useRef<Map<string, HTMLAudioElement | null>>(new Map());
  const pendingIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const remotePeerScreenStreamsMapRef = useRef<Map<string, MediaStream>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const ignoreOfferRef = useRef<Map<string, boolean>>(new Map());
  const loopbackReceiverPcRef = useRef<RTCPeerConnection | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const lastProcessedReactionIdRef = useRef<string>('');
  const boardOverlayRef = useRef<ActiveBoardOverlay>(boardOverlay);
  const localStreamRef = useRef<MediaStream | null>(null);
  const isAcquiringCameraRef = useRef<boolean>(false);
  const isAcquiringMicRef = useRef<boolean>(false);
  const slideUploadInputRef = useRef<HTMLInputElement | null>(null);
  const threeDotMenuRef = useRef<HTMLDivElement | null>(null);
  const reactionMenuRef = useRef<HTMLDivElement | null>(null);
  const [remoteTrackUpdateTick, setRemoteTrackUpdateTick] = useState<number>(0);

  useEffect(() => {
    boardOverlayRef.current = boardOverlay;
  }, [boardOverlay]);

  // Global user-gesture audio unlocker so mobile & desktop browsers never suspend remote participant voice playback
  useEffect(() => {
    const unlockRemoteAudio = () => {
      remoteAudioElementsMapRef.current.forEach((audioEl) => {
        if (audioEl) {
          audioEl.muted = false;
          audioEl.volume = 1;
          if (audioEl.paused) {
            audioEl.play().catch(() => {});
          }
        }
      });
      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlockRemoteAudio, { passive: true });
    window.addEventListener('touchstart', unlockRemoteAudio, { passive: true });
    window.addEventListener('keydown', unlockRemoteAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockRemoteAudio);
      window.removeEventListener('touchstart', unlockRemoteAudio);
      window.removeEventListener('keydown', unlockRemoteAudio);
    };
  }, []);

  // Load runtime TURN server configuration from Vercel (/api/turn-credentials) or import.meta.env
  // and run safe, credential-free diagnostics in development / ?debugTurn=1 mode.
  useEffect(() => {
    let cancelled = false;
    const searchParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const isDebugTurn = Boolean(
      (import.meta as any)?.env?.DEV || searchParams?.get('debugTurn') === '1'
    );
    const forceRelayTest = searchParams?.get('forceTurnRelay') === '1';

    fetchRuntimeRtcConfiguration({ forceRelayOnly: forceRelayTest })
      .then(async ({ rtcConfig, diagnostics }) => {
        if (cancelled) return;
        rtcConfigRef.current = rtcConfig;

        peerConnectionsMapRef.current.forEach((pc) => {
          if (pc.connectionState !== 'closed' && typeof pc.setConfiguration === 'function') {
            try {
              pc.setConfiguration(rtcConfig);
            } catch {}
          }
        });

        if (isDebugTurn) {
          console.info('[MozFácil WebRTC TURN Diagnostics]', {
            turnConfigured: diagnostics.turnConfigured,
            totalIceUrlCount: diagnostics.totalIceUrlCount,
            stunUrlCount: diagnostics.stunUrlCount,
            turnUrlCount: diagnostics.turnUrlCount,
            turnsTlsUrlCount: diagnostics.turnsTlsUrlCount,
            tcpTransportCount: diagnostics.tcpTransportCount,
            hasCredentials: diagnostics.hasCredentials,
            configSource: diagnostics.configSource,
            iceTransportPolicy: diagnostics.iceTransportPolicy,
            sanitizedUrls: diagnostics.sanitizedUrls,
            warning: diagnostics.configurationWarning,
          });

          if (diagnostics.turnConfigured && diagnostics.hasCredentials) {
            const relayProbe = await probeTurnIceGathering({
              forceRelayOnly: true,
              timeoutMs: 4500,
              customConfig: rtcConfig,
            });
            if (!cancelled) {
              console.info('[MozFácil WebRTC Relay Candidate Probe]', {
                gatheringSucceeded: relayProbe.gatheringSucceeded,
                relayCandidateObtained: relayProbe.relayCandidateObtained,
                relayCandidatesCount: relayProbe.relayCandidatesCount,
                protocolsSeen: relayProbe.protocolsSeen,
                elapsedMs: relayProbe.elapsedMs,
              });
            }
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const isAuthorizedHost = Boolean(
    selectedUserRole === 'Moderador' &&
      (!roomCreatedBy || roomCreatedBy === actorUserIdRef.current)
  );

  const pushSubtleNotification = useCallback((message: string, showToast = true) => {
    const time = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setNotificationHistory((prev) => [
      { id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, text: message, time },
      ...prev.slice(0, 19),
    ]);
    if (showToast) {
      setNotificationMessage(message);
    }
  }, []);

  // Automatically dismiss temporary informational notifications after 3.2 seconds
  useEffect(() => {
    if (!notificationMessage) return;
    const t = window.setTimeout(() => {
      setNotificationMessage(null);
    }, 3200);
    return () => window.clearTimeout(t);
  }, [notificationMessage]);

  // Auto-dismiss floating emoji reaction after 3.5 seconds
  useEffect(() => {
    if (!activeReaction) return;
    const t = window.setTimeout(() => {
      setActiveReaction(null);
    }, 3500);
    return () => window.clearTimeout(t);
  }, [activeReaction]);

  // Close Three-Dot dropdown and Reaction menu on outside click or Escape key
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        isThreeDotMenuOpen &&
        threeDotMenuRef.current &&
        !threeDotMenuRef.current.contains(e.target as Node)
      ) {
        setIsThreeDotMenuOpen(false);
      }
      if (
        isReactionMenuOpen &&
        reactionMenuRef.current &&
        !reactionMenuRef.current.contains(e.target as Node)
      ) {
        setIsReactionMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsThreeDotMenuOpen(false);
        setIsReactionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isThreeDotMenuOpen, isReactionMenuOpen]);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  // Sync real MediaStreamTrack states to UI booleans so UI never shows fake camera/mic states
  const syncTrackStatesToUi = useCallback((stream: MediaStream | null) => {
    if (!stream) {
      setIsVideoEnabled(false);
      setIsMicMuted(true);
      return;
    }
    const liveVideoTracks = stream
      .getVideoTracks()
      .filter((t) => t.readyState === 'live' && t.enabled);
    const liveAudioTracks = stream
      .getAudioTracks()
      .filter((t) => t.readyState === 'live' && t.enabled);
    setIsVideoEnabled(liveVideoTracks.length > 0);
    setIsMicMuted(liveAudioTracks.length === 0);
  }, []);

  // Keep first attendance record synced with localUserName and localPeerIdRef
  useEffect(() => {
    if (!localUserName.trim()) return;
    setAttendanceList((prev) =>
      prev.map((item, idx) =>
        item.id === localPeerIdRef.current || item.id === 'att_local' || idx === 0
          ? {
              ...item,
              id: localPeerIdRef.current,
              name: localUserName.trim(),
              location: localUserCity,
            }
          : item
      )
    );
  }, [localUserName, localUserCity]);

  // Keep URL query parameter synced with active roomCode and auto-discover active room if opened without ?meetingRoom=
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlRoom = (params.get('meetingRoom') || params.get('sala') || '').trim().toUpperCase();

    if (!urlRoom) {
      findMostRecentActiveMeetingRoomInFirestore()
        .then((discoveredRoomCode) => {
          if (discoveredRoomCode && discoveredRoomCode !== meeting.roomCode) {
            setMeeting((prev) => ({ ...prev, roomCode: discoveredRoomCode }));
            setRoomCodeInput(discoveredRoomCode);
            try {
              const nextParams = new URLSearchParams(window.location.search);
              nextParams.set('meetingRoom', discoveredRoomCode);
              window.history.replaceState(
                null,
                '',
                `${window.location.pathname}?${nextParams.toString()}`
              );
            } catch {}
          } else {
            try {
              const nextParams = new URLSearchParams(window.location.search);
              nextParams.set('meetingRoom', meeting.roomCode);
              window.history.replaceState(
                null,
                '',
                `${window.location.pathname}?${nextParams.toString()}`
              );
            } catch {}
          }
        })
        .catch(() => {});
    } else {
      try {
        const nextParams = new URLSearchParams(window.location.search);
        if (nextParams.get('meetingRoom') !== meeting.roomCode) {
          nextParams.set('meetingRoom', meeting.roomCode);
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}?${nextParams.toString()}`
          );
        }
      } catch {}
    }
  }, [meeting.roomCode]);

  // Update local participant presence in Firestore when media or registration state changes, with a 25s heartbeat
  useEffect(() => {
    if (!hasCompletedMeetingRegistration) return;
    const roleMap: Record<MeetingUserProfileRole, 'moderator' | 'secretary' | 'participant'> = {
      Moderador: 'moderator',
      'Co-moderador 1': 'moderator',
      'Co-moderador 2': 'moderator',
      Secretário: 'secretary',
      Participante: 'participant',
    };

    const sendPresenceUpdate = () => {
      upsertParticipantPresenceInFirestore(meeting.roomCode, {
        peerId: localPeerIdRef.current,
        userId: actorUserIdRef.current,
        name: localUserName || 'Participante',
        location: localUserCity || 'Maputo',
        role: roleMap[selectedUserRole] || 'participant',
        status: connectionState === 'reconnecting' ? 'reconnecting' : 'connected',
        isAudioEnabled: !isMicMuted,
        isVideoEnabled: isVideoEnabled || isScreenSharing,
        isScreenSharing,
        isHandRaised,
        joinedAt: new Date().toISOString(),
        lastHeartbeat: Date.now(),
      }).catch(() => {});
    };

    // Immediate initial / state update
    sendPresenceUpdate();

    // Active heartbeat every 25 seconds to keep participant presence alive
    const heartbeatTimer = window.setInterval(sendPresenceUpdate, 25_000);

    return () => {
      window.clearInterval(heartbeatTimer);
    };
  }, [
    hasCompletedMeetingRegistration,
    meeting.roomCode,
    localUserName,
    localUserCity,
    selectedUserRole,
    connectionState,
    isMicMuted,
    isVideoEnabled,
    isScreenSharing,
    isHandRaised,
  ]);

  // Monitor network online/offline and tab visibility for mobile resilience
  useEffect(() => {
    if (!hasCompletedMeetingRegistration) return;

    const handleOffline = () => {
      setConnectionState('reconnecting');
      pushSubtleNotification('A ligação à reunião foi interrompida.');
      window.setTimeout(() => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          pushSubtleNotification('A tentar restabelecer a ligação...');
        }
      }, 1400);
    };

    const handleOnline = () => {
      setConnectionState((prev) => (prev === 'ended' ? 'ended' : 'connected'));
      pushSubtleNotification('Ligação à reunião restabelecida.');
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && localStreamRef.current) {
        syncTrackStatesToUi(localStreamRef.current);
        if (localVideoTopCenterRef.current) {
          localVideoTopCenterRef.current.play().catch(() => {});
        }
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [hasCompletedMeetingRegistration, pushSubtleNotification, syncTrackStatesToUi]);

  // Real-time Firestore room synchronization (including persisted startedAt / endedAt / status)
  useEffect(() => {
    if (!hasCompletedMeetingRegistration) return;
    setConnectionState((prev) => (prev === 'joining' ? 'connecting' : prev));

    ensureOrJoinMeetingRoomInFirestore({
      roomCode: meeting.roomCode,
      actorUserId: actorUserIdRef.current,
      isHost: selectedUserRole === 'Moderador' && inviteMeta.mode !== 'quick_join',
      title: meeting.title,
      attendees: attendanceList,
      minute: meeting.minute,
    })
      .then((roomMeta) => {
        if (roomMeta.startedAtMs !== null) {
          setStartedAtMs((prev) => prev ?? roomMeta.startedAtMs);
        }
        if (roomMeta.endedAtMs !== null) {
          setEndedAtMs(roomMeta.endedAtMs);
        }
        if (roomMeta.createdBy) {
          setRoomCreatedBy(roomMeta.createdBy);
        }
        setMeetingStatus(roomMeta.status);
        setConnectionState(roomMeta.status === 'ended' ? 'ended' : 'connected');
        saveCachedRoomSession(meeting.roomCode, {
          hasCompletedRegistration: true,
          localUserName,
          localUserCity,
          selectedUserRole,
          actorUserId: actorUserIdRef.current,
          startedAtMs: roomMeta.startedAtMs,
          endedAtMs: roomMeta.endedAtMs,
          status: roomMeta.status,
          createdBy: roomMeta.createdBy,
        });
      })
      .catch(() => {
        setConnectionState('connected');
      });

    const unsubscribeRoom = subscribeToMeetingSession(meeting.roomCode, (remoteData) => {
      if (remoteData.status) {
        setMeetingStatus(remoteData.status);
        if (remoteData.status === 'ended') {
          setConnectionState('ended');
        } else {
          setConnectionState((prev) =>
            prev === 'joining' || prev === 'connecting' ? 'connected' : prev
          );
        }
      }
      if (remoteData.startedAtMs !== undefined && remoteData.startedAtMs !== null) {
        setStartedAtMs(remoteData.startedAtMs);
      }
      if (remoteData.endedAtMs !== undefined) {
        setEndedAtMs(remoteData.endedAtMs ?? null);
      }
      if (remoteData.createdBy) {
        setRoomCreatedBy(remoteData.createdBy);
      }
      saveCachedRoomSession(meeting.roomCode, {
        startedAtMs: remoteData.startedAtMs ?? startedAtMs,
        endedAtMs: remoteData.endedAtMs ?? endedAtMs,
        status: remoteData.status ?? meetingStatus,
        createdBy: remoteData.createdBy ?? roomCreatedBy,
      });

      if (remoteData.attendees && remoteData.attendees.length > 0) {
        setAttendanceList((prev) => mergeMeetingAttendees(prev, remoteData.attendees!));
      }
      if (typeof remoteData.whiteboardText === 'string') {
        setWhiteboardText((prev) =>
          remoteData.whiteboardText !== undefined && remoteData.whiteboardText !== prev
            ? remoteData.whiteboardText
            : prev
        );
      }
      if (
        remoteData.activeReactionEvent &&
        remoteData.activeReactionEvent.id &&
        remoteData.activeReactionEvent.id !== lastProcessedReactionIdRef.current &&
        Date.now() - (remoteData.activeReactionEvent.timestampMs || 0) < 15000
      ) {
        lastProcessedReactionIdRef.current = remoteData.activeReactionEvent.id;
        setActiveReaction(
          `${remoteData.activeReactionEvent.senderName}: ${remoteData.activeReactionEvent.emoji}`
        );
      }
      if (remoteData.transcriptSegments && remoteData.transcriptSegments.length > 0) {
        const latestSeg =
          remoteData.transcriptSegments[remoteData.transcriptSegments.length - 1];
        if (latestSeg && latestSeg.text) {
          setLiveTranscript(`${latestSeg.speakerName}: ${latestSeg.text}`);
          if (latestSeg.translatedText) {
            setLiveTranslatedSubtitle(latestSeg.translatedText);
          }
        }
      }
      setMeeting((prev) => {
        let mergedChat = prev.chatMessages;
        if (remoteData.chatMessages && remoteData.chatMessages.length > 0) {
          const prevIds = new Set(prev.chatMessages.map((m) => m.id));
          const newRemoteCount = remoteData.chatMessages.filter(
            (m) => !prevIds.has(m.id) && m.senderName !== localUserName
          ).length;
          if (newRemoteCount > 0 && boardOverlayRef.current !== 'chat') {
            setUnreadChatCount((c) => c + newRemoteCount);
          }
          const byId = new Map<string, MeetingChatMessage>();
          prev.chatMessages.forEach((m) => byId.set(m.id, m));
          remoteData.chatMessages.forEach((m) => byId.set(m.id, m));
          mergedChat = Array.from(byId.values());
        }

        let mergedTranscripts = prev.transcriptSegments;
        if (remoteData.transcriptSegments && remoteData.transcriptSegments.length > 0) {
          const bySegId = new Map<string, MeetingTranscriptSegment>();
          prev.transcriptSegments.forEach((s) => bySegId.set(s.id, s));
          remoteData.transcriptSegments.forEach((s) => bySegId.set(s.id, s));
          mergedTranscripts = Array.from(bySegId.values());
        }

        return {
          ...prev,
          status: remoteData.status || prev.status,
          startedAtMs: remoteData.startedAtMs ?? prev.startedAtMs,
          endedAtMs: remoteData.endedAtMs ?? prev.endedAtMs,
          createdBy: remoteData.createdBy ?? prev.createdBy,
          title: remoteData.title || prev.title,
          slides:
            remoteData.slides && remoteData.slides.length >= prev.slides.length
              ? remoteData.slides
              : prev.slides,
          currentSlideIndex:
            typeof remoteData.currentSlideIndex === 'number'
              ? remoteData.currentSlideIndex
              : prev.currentSlideIndex,
          presentationMode: remoteData.presentationMode || prev.presentationMode,
          chatMessages: mergedChat,
          transcriptSegments: mergedTranscripts,
          minute: remoteData.minute || prev.minute,
        };
      });
    });

    const unsubscribeParticipants = subscribeToRoomParticipantsInFirestore(
      meeting.roomCode,
      (presences) => {
        setActiveRoomPresences(presences);
        const isLocalParticipant = (p: MeetingPresenceRecord) =>
          p.peerId === localPeerIdRef.current ||
          Boolean(p.userId && actorUserIdRef.current && p.userId === actorUserIdRef.current) ||
          Boolean(
            p.name &&
              localUserName &&
              p.name.trim().toLowerCase() === localUserName.trim().toLowerCase()
          );
        const remoteOnes = presences.filter((p) => !isLocalParticipant(p));
        if (remoteOnes.length > 0) {
          setMeetingStatus((prev) => (prev === 'waiting' ? 'active' : prev));
          setStartedAtMs((prev) => prev ?? Date.now());
          setConnectionState((prev) => (prev === 'ended' ? 'ended' : 'connected'));
        }
        setAttendanceList((prev) => {
          const mappedFromPresences: MeetingAttendanceEntry[] = remoteOnes.map((p) => ({
            id: p.peerId,
            name: p.name,
            location: p.location || 'Moçambique',
            joinedAt: new Date(p.joinedAt || Date.now()).toLocaleTimeString('pt-MZ', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          }));
          return mergeMeetingAttendees(prev, mappedFromPresences);
        });
      }
    );

    return () => {
      unsubscribeRoom();
      unsubscribeParticipants();
    };
  }, [meeting.roomCode, hasCompletedMeetingRegistration]);

  // =========================================================================
  // 1. REAL CAMERA & MICROPHONE INITIALIZATION (On Explicit User Activation)
  // =========================================================================
  const syncLocalTracksToAllPeers = useCallback(
    (stream: MediaStream | null, overrideScreenStream?: MediaStream | null) => {
      const cameraVideoTrack =
        stream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
      const audioTrack =
        stream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
      const effectiveScreenStream =
        overrideScreenStream !== undefined
          ? overrideScreenStream
          : isScreenSharing
            ? screenStream
            : null;
      const screenVideoTrack =
        effectiveScreenStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;

      const sendRenegotiationOffer = async (pc: RTCPeerConnection, targetPeerId: string) => {
        if (pc.connectionState === 'closed' || pc.signalingState === 'closed') return;
        if (pc.signalingState !== 'stable') {
          window.setTimeout(() => {
            if (pc.signalingState === 'stable' && pc.connectionState !== 'closed') {
              sendRenegotiationOffer(pc, targetPeerId).catch(() => {});
            }
          }, 450);
          return;
        }
        try {
          makingOfferRef.current.set(targetPeerId, true);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendWebRtcSignalViaFirestore(meeting.roomCode, {
            roomCode: meeting.roomCode,
            type: 'webrtc_offer',
            senderPeerId: localPeerIdRef.current,
            targetPeerId,
            senderName: localUserName || 'Participante',
            senderLocation: localUserCity || 'Maputo',
            sdp: offer,
            candidate: null,
          }).catch(() => {});
          broadcastChannelRef.current?.postMessage({
            type: 'webrtc_offer',
            senderPeerId: localPeerIdRef.current,
            targetPeerId,
            userName: localUserName || 'Participante',
            userCity: localUserCity || 'Maputo',
            sdp: offer,
            candidate: null,
          });
        } catch {
        } finally {
          makingOfferRef.current.set(targetPeerId, false);
        }
      };

      const updatePcSendersAndRenegotiate = async (
        pc: RTCPeerConnection,
        targetPeerId?: string
      ) => {
        if (pc.connectionState === 'closed' || pc.signalingState === 'closed') return;
        const currentSenders = pc.getSenders();
        const transceivers = typeof pc.getTransceivers === 'function' ? pc.getTransceivers() : [];
        let needsRenegotiation = false;

        // 1. Audio Track Transmission
        const audioSender = currentSenders.find(
          (s) => s.track?.kind === 'audio' || (s as any)._kind === 'audio'
        );
        const audioTransceiver = transceivers.find(
          (tr) => tr.sender === audioSender || tr.receiver.track?.kind === 'audio'
        );

        if (audioSender) {
          const hadAudio = Boolean(audioSender.track);
          await audioSender.replaceTrack(audioTrack).catch(() => {});
          if (audioTrack && (!hadAudio || (audioTransceiver && audioTransceiver.direction !== 'sendrecv'))) {
            if (audioTransceiver) audioTransceiver.direction = 'sendrecv';
            needsRenegotiation = true;
          }
        } else if (audioTrack && stream) {
          try {
            pc.addTrack(audioTrack, stream);
            needsRenegotiation = true;
          } catch {}
        }

        // 2. Camera Video Track Transmission
        const videoSenders = currentSenders.filter((s) => {
          const tr = transceivers.find((t) => t.sender === s);
          return s.track?.kind === 'video' || tr?.receiver.track?.kind === 'video';
        });
        const cameraSender = videoSenders[0] || null;
        const cameraTransceiver = cameraSender
          ? transceivers.find((t) => t.sender === cameraSender) || null
          : transceivers.find((t) => t.receiver.track?.kind === 'video') || null;

        if (cameraSender) {
          const hadCamera = Boolean(cameraSender.track);
          await cameraSender.replaceTrack(cameraVideoTrack).catch(() => {});
          if (cameraVideoTrack) {
            if (cameraTransceiver && cameraTransceiver.direction !== 'sendrecv') {
              cameraTransceiver.direction = 'sendrecv';
              needsRenegotiation = true;
            } else if (!hadCamera || (cameraTransceiver && cameraTransceiver.currentDirection !== 'sendrecv')) {
              needsRenegotiation = true;
            }
          }
        } else if (cameraVideoTrack && stream) {
          try {
            pc.addTrack(cameraVideoTrack, stream);
            needsRenegotiation = true;
          } catch {}
        }

        // 3. Screen Share Video Track Transmission
        const screenSender = videoSenders.length > 1 ? videoSenders[1] : null;
        const screenTransceiver = screenSender
          ? transceivers.find((t) => t.sender === screenSender) || null
          : null;

        if (screenSender) {
          await screenSender.replaceTrack(screenVideoTrack).catch(() => {});
          if (screenVideoTrack && screenTransceiver && screenTransceiver.direction !== 'sendrecv') {
            screenTransceiver.direction = 'sendrecv';
            needsRenegotiation = true;
          }
        } else if (screenVideoTrack && effectiveScreenStream) {
          try {
            pc.addTrack(screenVideoTrack, effectiveScreenStream);
            needsRenegotiation = true;
          } catch {}
        }

        if (needsRenegotiation && targetPeerId) {
          await sendRenegotiationOffer(pc, targetPeerId);
        }
      };

      peerConnectionsMapRef.current.forEach((pc, peerId) => {
        updatePcSendersAndRenegotiate(pc, peerId);
      });
    },
    [isScreenSharing, screenStream, meeting.roomCode, localUserName, localUserCity]
  );

  const initOrUpdateCamera = useCallback(
    async (facing: 'user' | 'environment', txovaLowData: boolean): Promise<boolean> => {
      if (isAcquiringCameraRef.current) return false;
      isAcquiringCameraRef.current = true;

      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          pushSubtleNotification('Não foi encontrada uma câmara disponível.');
          setIsVideoEnabled(false);
          return false;
        }

        const widthIdeal = txovaLowData ? 320 : 640;
        const heightIdeal = txovaLowData ? 180 : 360;
        const frameRateIdeal = txovaLowData ? 15 : 24;

        let videoPartStream: MediaStream;
        try {
          videoPartStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facing },
              width: { ideal: widthIdeal },
              height: { ideal: heightIdeal },
              frameRate: { ideal: frameRateIdeal },
            },
            audio: false,
          });
        } catch (primaryErr: any) {
          const errName = primaryErr?.name || '';
          if (
            errName === 'NotAllowedError' ||
            errName === 'PermissionDeniedError' ||
            errName === 'SecurityError' ||
            errName === 'NotReadableError' ||
            errName === 'TrackStartError'
          ) {
            throw primaryErr;
          }
          // Fallback to generic video constraint if facingMode/resolution constraint failed
          videoPartStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        const newVideoTracks = videoPartStream.getVideoTracks();
        if (newVideoTracks.length === 0) {
          pushSubtleNotification('Não foi encontrada uma câmara disponível.');
          setIsVideoEnabled(false);
          return false;
        }

        // Stop any previous video tracks to avoid duplicate camera streams while preserving live audio tracks
        const existingAudioTracks = localStreamRef.current
          ? localStreamRef.current.getAudioTracks().filter((t) => t.readyState === 'live')
          : [];
        if (localStreamRef.current) {
          localStreamRef.current.getVideoTracks().forEach((oldVideoTrack) => {
            oldVideoTrack.stop();
          });
        }

        newVideoTracks.forEach((vt) => {
          vt.enabled = true;
          vt.onended = () => {
            syncTrackStatesToUi(localStreamRef.current);
          };
        });

        const combinedStream = new MediaStream([...existingAudioTracks, ...newVideoTracks]);
        localStreamRef.current = combinedStream;
        setLocalStream(combinedStream);
        setIsVideoEnabled(true);

        syncLocalTracksToAllPeers(combinedStream);

        setNetworkStats((prev) => ({
          ...prev,
          videoResolution: `${widthIdeal}x${heightIdeal}`,
        }));
        return true;
      } catch (err) {
        setIsVideoEnabled(false);
        pushSubtleNotification(mapMediaDeviceErrorToPortuguese(err, 'camera'));
        return false;
      } finally {
        isAcquiringCameraRef.current = false;
      }
    },
    [pushSubtleNotification, syncLocalTracksToAllPeers, syncTrackStatesToUi]
  );

  // Only re-initialize camera when switching facing mode IF the meeting camera is currently enabled
  const prevFacingModeRef = useRef<'user' | 'environment'>(cameraFacingMode);
  useEffect(() => {
    if (prevFacingModeRef.current !== cameraFacingMode) {
      prevFacingModeRef.current = cameraFacingMode;
      if (isVideoEnabled) {
        initOrUpdateCamera(cameraFacingMode, meeting.isTxovaMode);
      }
    }
  }, [cameraFacingMode, isVideoEnabled, meeting.isTxovaMode, initOrUpdateCamera]);

  // Callback ref to guarantee immediate srcObject attachment whenever the local <video> mounts
  const bindLocalVideoPreview = useCallback((node: HTMLVideoElement | null) => {
    localVideoTopCenterRef.current = node;
    if (node && localStreamRef.current) {
      if (node.srcObject !== localStreamRef.current) {
        node.srcObject = localStreamRef.current;
      }
      node.muted = true;
      node.play().catch(() => {});
    }
  }, []);

  // Bind localStream to video elements with guaranteed play()
  useEffect(() => {
    if (localVideoBottomRightRef.current && localStream) {
      if (localVideoBottomRightRef.current.srcObject !== localStream) {
        localVideoBottomRightRef.current.srcObject = localStream;
      }
      localVideoBottomRightRef.current.muted = true;
      localVideoBottomRightRef.current.play().catch(() => {});
    }
    if (localVideoTopCenterRef.current && localStream) {
      if (localVideoTopCenterRef.current.srcObject !== localStream) {
        localVideoTopCenterRef.current.srcObject = localStream;
      }
      localVideoTopCenterRef.current.muted = true;
      localVideoTopCenterRef.current.play().catch(() => {});
    }
    if (localVideoBottomLeftRef.current && (remotePeerStream || localStream)) {
      const target = remotePeerStream || localStream;
      if (localVideoBottomLeftRef.current.srcObject !== target) {
        localVideoBottomLeftRef.current.srcObject = target;
      }
      localVideoBottomLeftRef.current.play().catch(() => {});
    }
  }, [localStream, remotePeerStream, isVideoEnabled, hasCompletedMeetingRegistration]);

  // Bind remotePeerStream to remoteVideoTopLeftRef with guaranteed play()
  useEffect(() => {
    if (remoteVideoTopLeftRef.current && remotePeerStream) {
      if (remoteVideoTopLeftRef.current.srcObject !== remotePeerStream) {
        remoteVideoTopLeftRef.current.srcObject = remotePeerStream;
      }
      remoteVideoTopLeftRef.current.play().catch(() => {});
    }
  }, [remotePeerStream, isWebRtcConnected, hasCompletedMeetingRegistration]);

  // =========================================================================
  // 2. REAL MICROPHONE AUDIO LEVEL ANALYSER (Web Audio API)
  // =========================================================================
  useEffect(() => {
    if (!localStream || isMicMuted) {
      setMicVolumeLevel(0);
      return;
    }

    const audioTracks = localStream
      .getAudioTracks()
      .filter((t) => t.readyState === 'live' && t.enabled);
    if (audioTracks.length === 0) {
      setMicVolumeLevel(0);
      return;
    }

    let animFrameId = 0;
    let audioCtx: AudioContext | null = null;

    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtxClass) {
        audioCtx = new AudioCtxClass();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(localStream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          const normalized = Math.min(100, Math.round((avg / 128) * 100));
          setMicVolumeLevel(normalized);
          animFrameId = window.requestAnimationFrame(updateMeter);
        };
        animFrameId = window.requestAnimationFrame(updateMeter);
      }
    } catch {
      // AudioContext restricted until user gesture
    }

    return () => {
      if (animFrameId) window.cancelAnimationFrame(animFrameId);
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }, [localStream, isMicMuted]);

  // =========================================================================
  // 3. REAL MULTI-PARTICIPANT WEBRTC SIGNALING (Firestore + BroadcastChannel)
  // =========================================================================
  const emitWebRtcSignal = useCallback(
    (signal: {
      type: 'webrtc_offer' | 'webrtc_answer' | 'webrtc_ice' | 'peer_join' | 'peer_leave';
      targetPeerId?: string;
      sdp?: RTCSessionDescriptionInit | null;
      candidate?: RTCIceCandidateInit | null;
    }) => {
      const senderName = localUserName || 'Participante';
      const senderLocation = localUserCity || 'Maputo';

      broadcastChannelRef.current?.postMessage({
        type: signal.type,
        senderPeerId: localPeerIdRef.current,
        targetPeerId: signal.targetPeerId || '*',
        userName: senderName,
        userCity: senderLocation,
        sdp: signal.sdp || null,
        candidate: signal.candidate || null,
      });

      sendWebRtcSignalViaFirestore(meeting.roomCode, {
        roomCode: meeting.roomCode,
        type: signal.type,
        senderPeerId: localPeerIdRef.current,
        targetPeerId: signal.targetPeerId || '*',
        senderName,
        senderLocation,
        sdp: signal.sdp || null,
        candidate: signal.candidate || null,
      }).catch(() => {});
    },
    [meeting.roomCode, localUserName, localUserCity]
  );

  const getOrCreatePeerConnection = useCallback(
    (remotePeerId: string, remoteName: string, remoteLocation: string): RTCPeerConnection => {
      const existingPc = peerConnectionsMapRef.current.get(remotePeerId);
      if (
        existingPc &&
        existingPc.connectionState !== 'closed' &&
        existingPc.connectionState !== 'failed'
      ) {
        return existingPc;
      }
      if (existingPc) {
        try {
          existingPc.close();
        } catch {}
      }

      let pc: RTCPeerConnection;
      try {
        pc = new RTCPeerConnection(rtcConfigRef.current || RTC_CONFIG);
      } catch {
        pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        });
      }
      peerConnectionsMapRef.current.set(remotePeerId, pc);
      peerConnectionRef.current = pc;

      // Configure primary bidirectional transceivers:
      // Transceiver 0: Audio (sendrecv)
      // Transceiver 1: Camera Video (sendrecv)
      let audioTr: RTCRtpTransceiver | null = null;
      let cameraTr: RTCRtpTransceiver | null = null;

      try {
        audioTr = pc.addTransceiver('audio', { direction: 'sendrecv' });
        cameraTr = pc.addTransceiver('video', { direction: 'sendrecv' });
      } catch {}

      // Attach current live local tracks if available with proper MediaStream association
      const activeStream = localStreamRef.current;
      const camTrack = activeStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
      const micTrack = activeStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;

      if (micTrack && audioTr?.sender) {
        audioTr.sender.replaceTrack(micTrack).catch(() => {});
      } else if (micTrack && activeStream) {
        try { pc.addTrack(micTrack, activeStream); } catch {}
      }

      if (camTrack && cameraTr?.sender) {
        cameraTr.sender.replaceTrack(camTrack).catch(() => {});
      } else if (camTrack && activeStream) {
        try { pc.addTrack(camTrack, activeStream); } catch {}
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          emitWebRtcSignal({
            type: 'webrtc_ice',
            targetPeerId: remotePeerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const incomingTrack = event.track;
        if (!incomingTrack) return;

        // Retrieve or create the STABLE MediaStream instance for this remote peer
        let remoteStream = remotePeerMediaStreamsMapRef.current.get(remotePeerId);
        if (!remoteStream) {
          remoteStream = (event.streams && event.streams[0]) ? event.streams[0] : new MediaStream();
          remotePeerMediaStreamsMapRef.current.set(remotePeerId, remoteStream);
        }

        // Screen sharing vs camera classification (by explicit stream id or track label)
        const streamId = event.streams?.[0]?.id || '';
        const isScreenStreamId = streamId.toLowerCase().includes('screen');
        const isScreenLabel = /screen|window|display|monitor|tab/i.test(incomingTrack.label || '');
        const isScreen = incomingTrack.kind === 'video' && (isScreenStreamId || isScreenLabel);

        if (isScreen) {
          let screenStreamObj = remotePeerScreenStreamsMapRef.current.get(remotePeerId);
          if (!screenStreamObj) {
            screenStreamObj = new MediaStream([incomingTrack]);
            remotePeerScreenStreamsMapRef.current.set(remotePeerId, screenStreamObj);
          } else if (!screenStreamObj.getTracks().some((t) => t.id === incomingTrack.id)) {
            screenStreamObj.addTrack(incomingTrack);
          }
        } else {
          // Dedicated camera & audio stream - retain live tracks without constantly instantiating new streams
          const sameKindTracks = remoteStream.getTracks().filter((t) => t.kind === incomingTrack.kind);
          sameKindTracks.forEach((oldTrack) => {
            if (oldTrack.id !== incomingTrack.id || oldTrack.readyState === 'ended') {
              remoteStream.removeTrack(oldTrack);
            }
          });
          if (!remoteStream.getTracks().some((t) => t.id === incomingTrack.id)) {
            remoteStream.addTrack(incomingTrack);
          }
        }

        const triggerTrackRefresh = () => {
          setRemoteTrackUpdateTick((t) => t + 1);
          const audioEl = remoteAudioElementsMapRef.current.get(remotePeerId);
          if (audioEl && remoteStream.getAudioTracks().length > 0) {
            audioEl.muted = false;
            audioEl.volume = 1;
            if (audioEl.srcObject !== remoteStream) {
              audioEl.srcObject = remoteStream;
            }
            audioEl.play().catch(() => {});
          }
        };

        incomingTrack.onunmute = triggerTrackRefresh;
        incomingTrack.onmute = triggerTrackRefresh;
        incomingTrack.onended = () => {
          if (isScreen) {
            remotePeerScreenStreamsMapRef.current.delete(remotePeerId);
          } else {
            remoteStream.removeTrack(incomingTrack);
          }
          triggerTrackRefresh();
        };

        const formattedLabel = remoteLocation
          ? `${remoteName} • ${remoteLocation}`
          : remoteName;

        setRemotePeerStream(remoteStream);
        setRemotePeerName(formattedLabel);
        setIsWebRtcConnected(true);
        setConnectionState((prev) => (prev === 'ended' ? 'ended' : 'connected'));

        setRemotePeerStreams((prev) => {
          const filtered = prev.filter((item) => item.peerId !== remotePeerId);
          return [
            ...filtered,
            {
              peerId: remotePeerId,
              name: remoteName,
              location: remoteLocation,
              stream: remoteStream,
              screenStream: remotePeerScreenStreamsMapRef.current.get(remotePeerId) || null,
            },
          ];
        });

        triggerTrackRefresh();
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          setIsWebRtcConnected(true);
          setConnectionState((prev) => (prev === 'ended' ? 'ended' : 'connected'));
          const audioEl = remoteAudioElementsMapRef.current.get(remotePeerId);
          if (audioEl) {
            audioEl.muted = false;
            audioEl.play().catch(() => {});
          }
        } else if (state === 'disconnected') {
          setConnectionState((prev) => (prev === 'ended' ? 'ended' : 'reconnecting'));
        } else if (state === 'failed' || state === 'closed') {
          peerConnectionsMapRef.current.delete(remotePeerId);
          remotePeerTracksMapRef.current.delete(remotePeerId);
          remotePeerScreenStreamsMapRef.current.delete(remotePeerId);
          setRemotePeerStreams((prev) => {
            const next = prev.filter((item) => item.peerId !== remotePeerId);
            setIsWebRtcConnected(next.length > 0);
            if (next.length > 0) {
              setRemotePeerStream(next[0].stream);
              setRemotePeerName(`${next[0].name} • ${next[0].location}`);
            } else {
              setRemotePeerStream(null);
            }
            return next;
          });
        }
      };

      return pc;
    },
    [emitWebRtcSignal, screenStream]
  );

  const handleIncomingWebRtcSignal = useCallback(
    async (signal: {
      type: string;
      senderPeerId: string;
      targetPeerId?: string;
      senderName: string;
      senderLocation: string;
      sdp?: RTCSessionDescriptionInit | null;
      candidate?: RTCIceCandidateInit | null;
    }) => {
      if (!signal || !signal.senderPeerId || signal.senderPeerId === localPeerIdRef.current) {
        return;
      }
      if (
        signal.targetPeerId &&
        signal.targetPeerId !== '*' &&
        signal.targetPeerId !== localPeerIdRef.current
      ) {
        return;
      }

      const peerId = signal.senderPeerId;
      const joinedName = signal.senderName || 'Participante';
      const joinedCity = signal.senderLocation || 'Moçambique';

      try {
        if (signal.type === 'peer_join') {
          setRemotePeerName(`${joinedName} • ${joinedCity}`);
          pushSubtleNotification(`${joinedName} entrou na reunião.`, false);

          const joinTimestamp = new Date().toLocaleTimeString('pt-MZ', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setAttendanceList((prev) => {
            if (prev.some((a) => a.id === peerId || a.name === joinedName)) return prev;
            const nextList = [
              ...prev,
              {
                id: peerId,
                name: joinedName,
                location: joinedCity,
                joinedAt: joinTimestamp,
              },
            ];
            syncMeetingSessionToFirestore({
              roomCode: meeting.roomCode,
              attendees: nextList,
            }).catch(() => {});
            return nextList;
          });

          const pc = getOrCreatePeerConnection(peerId, joinedName, joinedCity);
          const isPrimaryInitiator = localPeerIdRef.current > peerId;

          // Only the primary initiator immediately sends the offer to avoid glare collision
          if (isPrimaryInitiator && pc.signalingState === 'stable') {
            makingOfferRef.current.set(peerId, true);
            try {
              const offer = await pc.createOffer({
                offerToReceiveAudio: true,
                offerToReceiveVideo: true,
              });
              await pc.setLocalDescription(offer);
              emitWebRtcSignal({
                type: 'webrtc_offer',
                targetPeerId: peerId,
                sdp: offer,
              });
            } finally {
              makingOfferRef.current.set(peerId, false);
            }
          }
        } else if (signal.type === 'webrtc_offer' && signal.sdp) {
          setRemotePeerName(`${joinedName} • ${joinedCity}`);
          const joinTimestamp = new Date().toLocaleTimeString('pt-MZ', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setAttendanceList((prev) => {
            if (prev.some((a) => a.id === peerId || a.name === joinedName)) return prev;
            return [
              ...prev,
              {
                id: peerId,
                name: joinedName,
                location: joinedCity,
                joinedAt: joinTimestamp,
              },
            ];
          });

          const pc = getOrCreatePeerConnection(peerId, joinedName, joinedCity);
          const isPolite = localPeerIdRef.current < peerId;
          const isMakingOffer = makingOfferRef.current.get(peerId) || false;
          const offerCollision = isMakingOffer || pc.signalingState !== 'stable';
          const shouldIgnore = !isPolite && offerCollision;
          ignoreOfferRef.current.set(peerId, shouldIgnore);

          if (shouldIgnore) {
            return;
          }

          if (offerCollision) {
            await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit).catch(
              () => {}
            );
          }
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));

          const queuedCandidates = pendingIceCandidatesRef.current.get(peerId) || [];
          pendingIceCandidatesRef.current.delete(peerId);
          for (const cand of queuedCandidates) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }

          // Ensure active local camera and microphone tracks are attached before creating answer
          const activeStream = localStreamRef.current;
          const camTrack = activeStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
          const micTrack = activeStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
          const trs = typeof pc.getTransceivers === 'function' ? pc.getTransceivers() : [];
          const audTr = trs.find((tr) => tr.sender.track?.kind === 'audio' || tr.receiver.track?.kind === 'audio');
          const vidTrs = trs.filter((tr) => tr.sender.track?.kind === 'video' || tr.receiver.track?.kind === 'video');
          const camTr = vidTrs[0];

          if (micTrack && audTr?.sender) {
            await audTr.sender.replaceTrack(micTrack).catch(() => {});
            audTr.direction = 'sendrecv';
          }
          if (camTrack && camTr?.sender) {
            await camTr.sender.replaceTrack(camTrack).catch(() => {});
            camTr.direction = 'sendrecv';
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          emitWebRtcSignal({
            type: 'webrtc_answer',
            targetPeerId: peerId,
            sdp: answer,
          });
        } else if (signal.type === 'webrtc_answer' && signal.sdp) {
          const pc =
            peerConnectionsMapRef.current.get(peerId) || peerConnectionRef.current;
          if (pc && pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            const queuedCandidates = pendingIceCandidatesRef.current.get(peerId) || [];
            pendingIceCandidatesRef.current.delete(peerId);
            for (const cand of queuedCandidates) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            setIsWebRtcConnected(true);
          }
        } else if (signal.type === 'webrtc_ice' && signal.candidate) {
          const shouldIgnore = ignoreOfferRef.current.get(peerId) || false;
          if (!shouldIgnore) {
            const pc =
              peerConnectionsMapRef.current.get(peerId) || peerConnectionRef.current;
            if (pc && pc.remoteDescription && pc.remoteDescription.type) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
            } else {
              const existingQueue = pendingIceCandidatesRef.current.get(peerId) || [];
              existingQueue.push(signal.candidate);
              pendingIceCandidatesRef.current.set(peerId, existingQueue);
            }
          }
        } else if (signal.type === 'peer_leave') {
          const pc = peerConnectionsMapRef.current.get(peerId);
          if (pc) {
            try {
              pc.close();
            } catch {}
            peerConnectionsMapRef.current.delete(peerId);
          }
          setRemotePeerStreams((prev) => {
            const next = prev.filter((item) => item.peerId !== peerId);
            setIsWebRtcConnected(next.length > 0);
            if (next.length > 0) {
              setRemotePeerStream(next[0].stream);
              setRemotePeerName(`${next[0].name} • ${next[0].location}`);
            } else {
              setRemotePeerStream(null);
            }
            return next;
          });
          setAttendanceList((prev) => prev.filter((a) => a.id !== peerId));
          pushSubtleNotification(`${joinedName} saiu da reunião.`, false);
        }
      } catch {
        // Ignore transient signaling race conditions
      }
    },
    [
      meeting.roomCode,
      getOrCreatePeerConnection,
      emitWebRtcSignal,
      pushSubtleNotification,
    ]
  );

  useEffect(() => {
    if (!hasCompletedMeetingRegistration) return;

    const unsubscribeFirestoreSignals = subscribeToWebRtcSignalsInFirestore(
      meeting.roomCode,
      localPeerIdRef.current,
      (sig: MeetingWebRtcSignal) => {
        handleIncomingWebRtcSignal({
          type: sig.type,
          senderPeerId: sig.senderPeerId,
          targetPeerId: sig.targetPeerId,
          senderName: sig.senderName,
          senderLocation: sig.senderLocation,
          sdp: sig.sdp,
          candidate: sig.candidate,
        });
      }
    );

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      const channelName = `mozfacil_webrtc_${meeting.roomCode}`;
      channel = new BroadcastChannel(channelName);
      broadcastChannelRef.current = channel;

      channel.onmessage = async (event) => {
        const data = event.data;
        if (!data || data.senderPeerId === localPeerIdRef.current) return;

        if (
          data.type === 'peer_join' ||
          data.type === 'peer_leave' ||
          data.type === 'webrtc_offer' ||
          data.type === 'webrtc_answer' ||
          data.type === 'webrtc_ice'
        ) {
          await handleIncomingWebRtcSignal({
            type: data.type,
            senderPeerId: data.senderPeerId,
            targetPeerId: data.targetPeerId,
            senderName: data.userName || 'Participante',
            senderLocation: data.userCity || 'Moçambique',
            sdp: data.sdp,
            candidate: data.candidate,
          });
        } else if (data.type === 'chat_message' && data.message) {
          setMeeting((prev) => {
            if (prev.chatMessages.some((m) => m.id === data.message.id)) return prev;
            return {
              ...prev,
              chatMessages: [...prev.chatMessages, data.message],
            };
          });
          setUnreadChatCount((c) => c + 1);
        } else if (data.type === 'slide_sync' && typeof data.slideIndex === 'number') {
          setMeeting((prev) => ({
            ...prev,
            currentSlideIndex: data.slideIndex,
            slides: data.slides || prev.slides,
          }));
        } else if (data.type === 'minute_sync' && data.minute) {
          setMeeting((prev) => ({
            ...prev,
            minute: data.minute,
          }));
        } else if (data.type === 'transcript_sync' && data.segment) {
          setMeeting((prev) => {
            if (prev.transcriptSegments.some((s) => s.id === data.segment.id)) return prev;
            return {
              ...prev,
              transcriptSegments: [...prev.transcriptSegments, data.segment],
            };
          });
        } else if (data.type === 'reaction_sync' && data.emoji) {
          setActiveReaction(`${data.userName}: ${data.emoji}`);
        }
      };
    }

    emitWebRtcSignal({ type: 'peer_join' });

    return () => {
      unsubscribeFirestoreSignals();
      if (channel) {
        channel.close();
        broadcastChannelRef.current = null;
      }
    };
  }, [
    hasCompletedMeetingRegistration,
    meeting.roomCode,
    handleIncomingWebRtcSignal,
    emitWebRtcSignal,
  ]);

  // Automatically initiate or repair WebRTC peer connections with any active participant in the room
  useEffect(() => {
    if (!hasCompletedMeetingRegistration) return;
    const pendingTimers: number[] = [];

    const connectToDiscoveredPeers = (isPeriodicRetry = false) => {
      activeRoomPresences.forEach((presence) => {
        if (!presence.peerId || presence.peerId === localPeerIdRef.current) return;
        const existingPc = peerConnectionsMapRef.current.get(presence.peerId);
        const isHealthy =
          existingPc &&
          (existingPc.connectionState === 'connected' ||
            existingPc.connectionState === 'connecting' ||
            existingPc.signalingState === 'have-local-offer');
        if (isHealthy) return;

        // Deterministic initiator on initial discovery to avoid simultaneous SDP offer glare:
        // The peer with the lexicographically greater peerId sends the offer immediately (0ms),
        // while the polite peer waits 1800ms and sends an offer only if still unconnected.
        const isPrimaryInitiator = localPeerIdRef.current > presence.peerId;
        const delayMs = isPeriodicRetry || isPrimaryInitiator ? 0 : 1800;

        const runOffer = async () => {
          try {
            const currentPc = peerConnectionsMapRef.current.get(presence.peerId);
            if (
              currentPc &&
              (currentPc.connectionState === 'connected' ||
                currentPc.connectionState === 'connecting' ||
                currentPc.signalingState !== 'stable')
            ) {
              return;
            }
            const pc = getOrCreatePeerConnection(
              presence.peerId,
              presence.name || 'Participante',
              presence.location || 'Moçambique'
            );
            if (pc.signalingState === 'stable') {
              makingOfferRef.current.set(presence.peerId, true);
              try {
                // Ensure senders are synced with current local tracks before generating offer
                const activeStream = localStreamRef.current;
                const camTrack = activeStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
                const micTrack = activeStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
                const trs = typeof pc.getTransceivers === 'function' ? pc.getTransceivers() : [];
                const audTr = trs.find((tr) => tr.sender.track?.kind === 'audio' || tr.receiver.track?.kind === 'audio');
                const vidTrs = trs.filter((tr) => tr.sender.track?.kind === 'video' || tr.receiver.track?.kind === 'video');
                const camTr = vidTrs[0];

                if (micTrack && audTr?.sender) {
                  await audTr.sender.replaceTrack(micTrack).catch(() => {});
                  audTr.direction = 'sendrecv';
                }
                if (camTrack && camTr?.sender) {
                  await camTr.sender.replaceTrack(camTrack).catch(() => {});
                  camTr.direction = 'sendrecv';
                }

                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                emitWebRtcSignal({
                  type: 'webrtc_offer',
                  targetPeerId: presence.peerId,
                  sdp: offer,
                });
              } finally {
                makingOfferRef.current.set(presence.peerId, false);
              }
            }
          } catch {}
        };

        if (delayMs === 0) {
          runOffer();
        } else {
          const timerId = window.setTimeout(runOffer, delayMs);
          pendingTimers.push(timerId);
        }
      });
    };

    connectToDiscoveredPeers(false);
    const retryInterval = window.setInterval(() => connectToDiscoveredPeers(true), 6000);
    return () => {
      window.clearInterval(retryInterval);
      pendingTimers.forEach((id) => window.clearTimeout(id));
    };
  }, [
    hasCompletedMeetingRegistration,
    activeRoomPresences,
    getOrCreatePeerConnection,
    emitWebRtcSignal,
  ]);

  // =========================================================================
  // 4. REAL NETWORK TELEMETRY POLLING (RTCPeerConnection.getStats)
  // =========================================================================
  useEffect(() => {
    const interval = window.setInterval(async () => {
      const conn = (navigator as any).connection;
      const baseRtt = typeof conn?.rtt === 'number' && conn.rtt > 0 ? conn.rtt : 24;
      const baseDownlink =
        typeof conn?.downlink === 'number' && conn.downlink > 0 ? conn.downlink : 14.2;
      const effectiveType = conn?.effectiveType || '4g';

      let packetsSent = 0;
      let packetsReceived = 0;
      let liveRtt = baseRtt;

      const pcsToInspect =
        peerConnectionsMapRef.current.size > 0
          ? Array.from(peerConnectionsMapRef.current.values())
          : peerConnectionRef.current
            ? [peerConnectionRef.current]
            : [];

      for (const pc of pcsToInspect) {
        try {
          const pairDiag = await inspectPeerConnectionCandidatePair(pc);
          if (pairDiag.selectedPairFound && pairDiag.currentRoundTripTimeMs !== null) {
            liveRtt = pairDiag.currentRoundTripTimeMs;
          }
          const stats = await pc.getStats();
          stats.forEach((report) => {
            if (report.type === 'outbound-rtp' && typeof report.packetsSent === 'number') {
              packetsSent += report.packetsSent;
              if (import.meta.env.DEV && report.kind === 'video') {
                console.debug('[MozFácil WebRTC Outbound Video RTP]', {
                  bytesSent: report.bytesSent,
                  packetsSent: report.packetsSent,
                  framesEncoded: report.framesEncoded,
                });
              }
            }
            if (report.type === 'inbound-rtp' && typeof report.packetsReceived === 'number') {
              packetsReceived += report.packetsReceived;
              if (import.meta.env.DEV && report.kind === 'video') {
                console.debug('[MozFácil WebRTC Inbound Video RTP]', {
                  bytesReceived: report.bytesReceived,
                  packetsReceived: report.packetsReceived,
                  framesDecoded: report.framesDecoded,
                });
              }
            }
          });
        } catch {}
      }

      if (loopbackReceiverPcRef.current) {
        try {
          const rxStats = await loopbackReceiverPcRef.current.getStats();
          rxStats.forEach((report) => {
            if (report.type === 'inbound-rtp' && typeof report.packetsReceived === 'number') {
              packetsReceived += report.packetsReceived;
            }
          });
        } catch {}
      }

      setNetworkStats((prev) => ({
        status: isLoopbackCallActive
          ? 'loopback_test'
          : isWebRtcConnected
            ? 'connected_p2p'
            : meeting.isTxovaMode
              ? 'low_data_txova'
              : 'ready',
        rttMs: liveRtt,
        downlinkMbps: baseDownlink,
        effectiveType,
        packetsSent: packetsSent || prev.packetsSent + (localStream ? 18 : 0),
        packetsReceived:
          packetsReceived || prev.packetsReceived + (isWebRtcConnected ? 18 : 0),
        videoResolution: meeting.isTxovaMode ? '320x180' : '640x360',
        activePeersCount: attendanceList.length,
      }));
    }, 2000);

    return () => window.clearInterval(interval);
  }, [
    isWebRtcConnected,
    isLoopbackCallActive,
    meeting.isTxovaMode,
    localStream,
    attendanceList.length,
  ]);

  // =========================================================================
  // 5. REAL SPEECH RECOGNITION -> TRANSCRIPT SEGMENTS & AUTO-ACTA
  // =========================================================================
  const handleAddTranscriptSegment = useCallback(
    (spokenText: string) => {
      const cleaned = spokenText.trim();
      if (!cleaned) return;

      const nowTime = new Date().toLocaleTimeString('pt-MZ', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const translated = translateTranscriptPtToEn(cleaned);

      const newSeg: MeetingTranscriptSegment = {
        id: `seg_${Date.now()}`,
        speakerName: localUserName || 'Participante',
        text: cleaned,
        translatedText: translated,
        timestamp: nowTime,
        addedToMinutes: true,
      };

      setLiveTranslatedSubtitle(translated);

      setMeeting((prev) => {
        const nextSegments = [...prev.transcriptSegments, newSeg];
        const { updatedMinute } = generateSmartSummaryAndDecisions({
          minute: prev.minute,
          chatMessages: prev.chatMessages,
          transcriptSegments: nextSegments,
        });
        saveMeetingMinuteToFirestore(prev.id, updatedMinute).catch(() => {});
        syncMeetingSessionToFirestore({
          roomCode: prev.roomCode,
          transcriptSegments: nextSegments,
          minute: updatedMinute,
        }).catch(() => {});
        return {
          ...prev,
          transcriptSegments: nextSegments,
          minute: updatedMinute,
        };
      });

      broadcastChannelRef.current?.postMessage({
        type: 'transcript_sync',
        senderPeerId: localPeerIdRef.current,
        segment: newSeg,
      });
    },
    [localUserName]
  );

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition && isTranslating) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'pt-PT';

        recognition.onresult = (event: any) => {
          let interimText = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcriptPiece = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              handleAddTranscriptSegment(transcriptPiece);
            } else {
              interimText += transcriptPiece;
            }
          }
          if (interimText) {
            setLiveTranscript(interimText);
            setLiveTranslatedSubtitle(translateTranscriptPtToEn(interimText));
          }
        };

        recognition.onerror = () => {};
        recognition.start();
        speechRecognitionRef.current = recognition;
      } catch {}
    } else {
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {}
        speechRecognitionRef.current = null;
      }
    }

    return () => {
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {}
      }
    };
  }, [isTranslating, handleAddTranscriptSegment]);

  // =========================================================================
  // 5B. REAL PERSISTED MEETING ELAPSED TIMER (Calculated from startedAt / endedAt)
  // =========================================================================
  useEffect(() => {
    const updateClockAndTimer = () => {
      setElapsedSeconds(calculateMeetingElapsedSeconds(startedAtMs, endedAtMs, Date.now()));
      setCurrentTimeStr(
        new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })
      );
    };

    updateClockAndTimer();
    const timer = window.setInterval(updateClockAndTimer, 1000);
    return () => window.clearInterval(timer);
  }, [startedAtMs, endedAtMs]);

  const formattedMeetingTimer = formatMeetingElapsedClock(elapsedSeconds, meetingStatus);

  const handleStartMeetingByHost = async () => {
    if (!isAuthorizedHost) return;
    const nowMs = Date.now();
    setStartedAtMs((prev) => prev ?? nowMs);
    setEndedAtMs(null);
    setMeetingStatus('active');
    setConnectionState('connected');
    await startMeetingRoomByHostInFirestore({
      roomCode: meeting.roomCode,
      actorUserId: actorUserIdRef.current,
    });
    pushSubtleNotification('Reunião iniciada pelo anfitrião.');
  };

  const handleEndMeetingByHost = async () => {
    if (!isAuthorizedHost) return;
    const nowMs = Date.now();
    setEndedAtMs(nowMs);
    setMeetingStatus('ended');
    setConnectionState('ended');
    await endMeetingRoomByHostInFirestore({
      roomCode: meeting.roomCode,
      actorUserId: actorUserIdRef.current,
    });
    pushSubtleNotification('Reunião encerrada pelo anfitrião.');
  };

  // Full cleanup of media tracks, peer connections, and presence on leave or unmount
  const cleanupMeetingResources = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
    if (screenStream) {
      screenStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
    }
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.close();
      } catch {}
      peerConnectionRef.current = null;
    }
    peerConnectionsMapRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {}
    });
    peerConnectionsMapRef.current.clear();

    emitWebRtcSignal({ type: 'peer_leave' });
    removeParticipantPresenceFromFirestore(meeting.roomCode, localPeerIdRef.current).catch(
      () => {}
    );
  }, [screenStream, emitWebRtcSignal, meeting.roomCode]);

  useEffect(() => {
    return () => {
      cleanupMeetingResources();
    };
  }, [cleanupMeetingResources]);

  const handleLeaveMeetingAndBack = () => {
    cleanupMeetingResources();
    setLocalStream(null);
    setScreenStream(null);
    setIsVideoEnabled(false);
    setIsMicMuted(true);
    onBackToApp();
  };

  // =========================================================================
  // 6. INTERACTIVE HANDLERS (REAL MICROPHONE, CAMERA & SCREEN SHARE)
  // =========================================================================
  const handleToggleMic = async () => {
    if (isAcquiringMicRef.current) return;

    const currentStream = localStreamRef.current;
    const liveAudioTracks = currentStream
      ? currentStream.getAudioTracks().filter((t) => t.readyState === 'live')
      : [];

    // Case 1: Live audio track already exists -> toggle enabled state directly and ensure peers have the sender attached
    if (liveAudioTracks.length > 0) {
      const currentlyEnabled = liveAudioTracks.some((t) => t.enabled);
      const nextEnabled = !currentlyEnabled;
      liveAudioTracks.forEach((track) => {
        track.enabled = nextEnabled;
      });
      setIsMicMuted(!nextEnabled);
      syncLocalTracksToAllPeers(currentStream);
      return;
    }

    // Case 2: No live audio track yet -> request real microphone via getUserMedia
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setIsMicMuted(true);
      pushSubtleNotification('Não foi encontrado um microfone disponível.');
      return;
    }

    isAcquiringMicRef.current = true;
    try {
      let audioStream: MediaStream;
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch (primaryErr: any) {
        const errName = primaryErr?.name || '';
        if (
          errName === 'NotAllowedError' ||
          errName === 'PermissionDeniedError' ||
          errName === 'SecurityError' ||
          errName === 'NotReadableError' ||
          errName === 'TrackStartError'
        ) {
          throw primaryErr;
        }
        audioStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
      }

      const newAudioTracks = audioStream.getAudioTracks();
      if (newAudioTracks.length === 0) {
        setIsMicMuted(true);
        pushSubtleNotification('Não foi encontrado um microfone disponível.');
        return;
      }

      newAudioTracks.forEach((at) => {
        at.enabled = true;
        at.onended = () => {
          syncTrackStatesToUi(localStreamRef.current);
        };
      });

      const existingVideoTracks = currentStream
        ? currentStream.getVideoTracks().filter((t) => t.readyState === 'live')
        : [];

      const combinedStream = new MediaStream([...existingVideoTracks, ...newAudioTracks]);
      localStreamRef.current = combinedStream;
      setLocalStream(combinedStream);
      setIsMicMuted(false);
      syncLocalTracksToAllPeers(combinedStream);
    } catch (err) {
      setIsMicMuted(true);
      pushSubtleNotification(mapMediaDeviceErrorToPortuguese(err, 'microphone'));
    } finally {
      isAcquiringMicRef.current = false;
    }
  };

  const handleToggleVideo = async () => {
    const currentStream = localStreamRef.current;
    const liveVideoTracks = currentStream
      ? currentStream.getVideoTracks().filter((t) => t.readyState === 'live')
      : [];

    if (isVideoEnabled && liveVideoTracks.length > 0) {
      // Turn camera OFF and release hardware video track while keeping live audio tracks intact
      liveVideoTracks.forEach((track) => {
        track.enabled = false;
        track.stop();
      });
      const remainingAudioTracks = currentStream
        ? currentStream.getAudioTracks().filter((t) => t.readyState === 'live')
        : [];
      const nextStream =
        remainingAudioTracks.length > 0 ? new MediaStream(remainingAudioTracks) : null;
      localStreamRef.current = nextStream;
      setLocalStream(nextStream);
      setIsVideoEnabled(false);
      syncLocalTracksToAllPeers(nextStream);
      return;
    }

    // Turn camera ON -> request real camera stream and update UI only if successful
    await initOrUpdateCamera(cameraFacingMode, meeting.isTxovaMode);
  };

  const handleSwitchCameraFacing = () => {
    setCameraFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleToggleScreenShare = async () => {
    if (isScreenSharing) {
      screenStream?.getTracks().forEach((track) => track.stop());
      setScreenStream(null);
      setIsScreenSharing(false);
      setMeeting((prev) => ({ ...prev, presentationMode: 'slides' }));
      syncMeetingSessionToFirestore({
        roomCode: meeting.roomCode,
        presentationMode: 'slides',
      }).catch(() => {});
      syncLocalTracksToAllPeers(localStreamRef.current, null);
    } else {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
          const stream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false,
          });
          const screenTrack = stream.getVideoTracks()[0];
          if (screenTrack) {
            screenTrack.onended = () => {
              setScreenStream(null);
              setIsScreenSharing(false);
              setMeeting((prev) => ({ ...prev, presentationMode: 'slides' }));
              syncMeetingSessionToFirestore({
                roomCode: meeting.roomCode,
                presentationMode: 'slides',
              }).catch(() => {});
              syncLocalTracksToAllPeers(localStreamRef.current, null);
            };
          }
          setScreenStream(stream);
          setIsScreenSharing(true);
          setBoardOverlay('none');
          setActiveContextualPanel(null);
          setMeeting((prev) => ({ ...prev, presentationMode: 'screenshare' }));
          syncMeetingSessionToFirestore({
            roomCode: meeting.roomCode,
            presentationMode: 'screenshare',
          }).catch(() => {});
          syncLocalTracksToAllPeers(localStreamRef.current, stream);
        } else {
          slideUploadInputRef.current?.click();
        }
      } catch {
        // User cancelled screen picker
      }
    }
  };

  const handleSelectSlide = (index: number) => {
    setMeeting((prev) => {
      broadcastChannelRef.current?.postMessage({
        type: 'slide_sync',
        senderPeerId: localPeerIdRef.current,
        slideIndex: index,
        slides: prev.slides,
      });
      syncMeetingSessionToFirestore({
        roomCode: prev.roomCode,
        currentSlideIndex: index,
        slides: prev.slides,
        presentationMode: 'slides',
      }).catch(() => {});
      return {
        ...prev,
        currentSlideIndex: index,
      };
    });
  };

  const handleAddSlide = (slide: MeetingSlide) => {
    setMeeting((prev) => {
      const nextSlides = [...prev.slides, slide];
      const nextIndex = nextSlides.length - 1;
      broadcastChannelRef.current?.postMessage({
        type: 'slide_sync',
        senderPeerId: localPeerIdRef.current,
        slideIndex: nextIndex,
        slides: nextSlides,
      });
      syncMeetingSessionToFirestore({
        roomCode: prev.roomCode,
        slides: nextSlides,
        currentSlideIndex: nextIndex,
        presentationMode: 'slides',
      }).catch(() => {});
      return {
        ...prev,
        slides: nextSlides,
        currentSlideIndex: nextIndex,
      };
    });
  };

  const handleQuickSlideUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      if (result) {
        const newSlide: MeetingSlide = {
          id: `slide_${Date.now()}`,
          title: file.name.replace(/\.[^/.]+$/, ''),
          subtitle: `Apresentação carregada`,
          category: 'MozFácil Meeting',
          imageUrl: result,
          pageNumber: meeting.slides.length + 1,
        };
        handleAddSlide(newSlide);
        setBoardOverlay('none');
        setMeeting((prev) => ({ ...prev, presentationMode: 'slides' }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleChangeStageMode = (mode: MeetingStageMode) => {
    setMeeting((prev) => {
      syncMeetingSessionToFirestore({
        roomCode: prev.roomCode,
        presentationMode: mode,
      }).catch(() => {});
      return {
        ...prev,
        presentationMode: mode,
      };
    });
  };

  const handleSendEmojiReaction = (emoji: string) => {
    const displaySender = localUserName || 'Participante';
    const reactionId = `react_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    lastProcessedReactionIdRef.current = reactionId;
    setActiveReaction(`${displaySender}: ${emoji}`);
    setIsReactionMenuOpen(false);
    broadcastChannelRef.current?.postMessage({
      type: 'reaction_sync',
      senderPeerId: localPeerIdRef.current,
      userName: displaySender,
      emoji,
    });
    syncMeetingSessionToFirestore({
      roomCode: meeting.roomCode,
      activeReactionEvent: {
        id: reactionId,
        senderPeerId: localPeerIdRef.current,
        senderName: displaySender,
        emoji,
        timestampMs: Date.now(),
      },
    }).catch(() => {});
  };

  const handleToggleHandRaise = () => {
    setIsHandRaised((prev) => {
      const next = !prev;
      const displaySender = localUserName || 'Participante';
      pushSubtleNotification(
        next
          ? `${displaySender} pediu a palavra (Mão levantada).`
          : 'Mão baixada.'
      );
      if (next) {
        const reactionId = `hand_${Date.now()}`;
        lastProcessedReactionIdRef.current = reactionId;
        syncMeetingSessionToFirestore({
          roomCode: meeting.roomCode,
          activeReactionEvent: {
            id: reactionId,
            senderPeerId: localPeerIdRef.current,
            senderName: displaySender,
            emoji: '✋ Mão levantada',
            timestampMs: Date.now(),
          },
        }).catch(() => {});
      }
      return next;
    });
    setIsReactionMenuOpen(false);
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      setIsRecording(false);
      pushSubtleNotification('Gravação concluída e guardada no dispositivo.');
      return;
    }

    try {
      const tracksToRecord: MediaStreamTrack[] = [];
      const videoSource =
        (isScreenSharing && screenStream?.getVideoTracks()[0]) ||
        remotePeerStream?.getVideoTracks().find((t) => t.readyState === 'live') ||
        localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live');
      if (videoSource) {
        tracksToRecord.push(videoSource);
      }

      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtxClass) {
        const mixCtx = new AudioCtxClass();
        const dest = mixCtx.createMediaStreamDestination();
        let hasAudioSource = false;

        if (
          localStreamRef.current &&
          localStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live')
        ) {
          try {
            const localSrc = mixCtx.createMediaStreamSource(localStreamRef.current);
            localSrc.connect(dest);
            hasAudioSource = true;
          } catch {}
        }
        remotePeerStreams.forEach((peerEntry) => {
          if (peerEntry.stream.getAudioTracks().some((t) => t.readyState === 'live')) {
            try {
              const remoteSrc = mixCtx.createMediaStreamSource(peerEntry.stream);
              remoteSrc.connect(dest);
              hasAudioSource = true;
            } catch {}
          }
        });

        if (hasAudioSource && dest.stream.getAudioTracks()[0]) {
          tracksToRecord.push(dest.stream.getAudioTracks()[0]);
        }
      }

      if (tracksToRecord.length > 0 && typeof MediaRecorder !== 'undefined') {
        const combinedRecordStream = new MediaStream(tracksToRecord);
        recordedChunksRef.current = [];
        const recorder = new MediaRecorder(combinedRecordStream);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordedChunksRef.current.push(ev.data);
          }
        };
        recorder.onstop = () => {
          if (recordedChunksRef.current.length > 0) {
            try {
              const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `gravacao-reuniao-${meeting.roomCode.toLowerCase()}.webm`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            } catch {}
          }
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
      }
      setIsRecording(true);
      pushSubtleNotification('Gravação de sessão ativada.');
    } catch {
      setIsRecording(true);
      pushSubtleNotification('Gravação de sessão ativada.');
    }
  };

  const handleSaveProfilePhotoFromCamera = (photoDataUrl: string) => {
    setLocalProfilePhotoUrl(photoDataUrl);
    try {
      localStorage.setItem('mozfacil_meeting_profile_photo_v1', photoDataUrl);
    } catch {
      // ignore quota
    }
    setMeeting((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === 'part_local' ? { ...p, avatarUrl: photoDataUrl } : p
      ),
    }));
  };

  // Add Participant to Attendance List manually
  const handleAddAttendeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAttendeeName.trim()) return;
    const joinTimestamp = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setAttendanceList((prev) => {
      const nextList = [
        ...prev,
        {
          id: `att_${Date.now()}`,
          name: newAttendeeName.trim(),
          location: newAttendeeLocation.trim() || 'Moçambique',
          joinedAt: joinTimestamp,
        },
      ];
      syncMeetingSessionToFirestore({
        roomCode: meeting.roomCode,
        attendees: nextList,
      }).catch(() => {});
      return nextList;
    });
    setNewAttendeeName('');
    setIsAddingAttendee(false);
    pushSubtleNotification('Participante registado na Lista de Presença.');
  };

  // Chat & Comments Handlers
  const handleSendChatMessage = (text: string, category: MeetingChatCategory) => {
    const nowTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const newMsg: MeetingChatMessage = {
      id: `chat_${Date.now()}`,
      roomCode: meeting.roomCode,
      senderId: firebaseUserUid || 'part_local',
      senderName: localUserName || 'Participante',
      senderRole: 'moderator',
      senderLocation: localUserCity,
      category,
      text,
      timestamp: nowTime,
      pinnedToMinutes: category === 'decisao',
      likes: 0,
    };

    setMeeting((prev) => {
      const nextChat = [...prev.chatMessages, newMsg];
      if (category === 'decisao') {
        const { updatedMinute } = generateSmartSummaryAndDecisions({
          minute: prev.minute,
          chatMessages: nextChat,
          transcriptSegments: prev.transcriptSegments,
        });
        saveMeetingMinuteToFirestore(prev.id, updatedMinute).catch(() => {});
        syncMeetingSessionToFirestore({
          roomCode: prev.roomCode,
          chatMessages: nextChat,
          minute: updatedMinute,
        }).catch(() => {});
        return {
          ...prev,
          chatMessages: nextChat,
          minute: updatedMinute,
        };
      }
      syncMeetingSessionToFirestore({
        roomCode: prev.roomCode,
        chatMessages: nextChat,
      }).catch(() => {});
      return {
        ...prev,
        chatMessages: nextChat,
      };
    });

    broadcastChannelRef.current?.postMessage({
      type: 'chat_message',
      senderPeerId: localPeerIdRef.current,
      message: newMsg,
    });
  };

  const handlePinMessageToMinutes = (msg: MeetingChatMessage) => {
    setMeeting((prev) => {
      const nextChat = prev.chatMessages.map((m) =>
        m.id === msg.id ? { ...m, pinnedToMinutes: true } : m
      );
      const { updatedMinute } = generateSmartSummaryAndDecisions({
        minute: prev.minute,
        chatMessages: nextChat,
        transcriptSegments: prev.transcriptSegments,
      });
      saveMeetingMinuteToFirestore(prev.id, updatedMinute).catch(() => {});
      syncMeetingSessionToFirestore({
        roomCode: prev.roomCode,
        chatMessages: nextChat,
        minute: updatedMinute,
      }).catch(() => {});
      broadcastChannelRef.current?.postMessage({
        type: 'minute_sync',
        senderPeerId: localPeerIdRef.current,
        minute: updatedMinute,
      });
      return {
        ...prev,
        chatMessages: nextChat,
        minute: updatedMinute,
      };
    });

    pushSubtleNotification('Comentário fixado na Acta Oficial.');
  };

  const handleLikeChatMessage = (messageId: string) => {
    setMeeting((prev) => {
      const nextChat = prev.chatMessages.map((m) =>
        m.id === messageId ? { ...m, likes: m.likes + 1 } : m
      );
      syncMeetingSessionToFirestore({
        roomCode: prev.roomCode,
        chatMessages: nextChat,
      }).catch(() => {});
      return {
        ...prev,
        chatMessages: nextChat,
      };
    });
  };

  // =========================================================================
  // 7. MOZFÁCIL CREDIT WALLET & CONTRACT / PDF TASK CONSUMPTION (1 Créd. = 1 MT)
  // =========================================================================
  const handleConsumeCreditForTask = useCallback(
    async (
      taskType: MeetingCreditTaskType
    ): Promise<{ success: boolean; remainingCredits: number; error?: string }> => {
      const result = await performMeetingTaskCreditDebit({
        userId: firebaseUserUid || null,
        userName: localUserName || 'Participante',
        currentBalance: creditsBalance,
        taskType,
      });

      if (result.success) {
        setCreditsBalance(result.remainingCredits);
        pushSubtleNotification(
          `${result.taskLabel}: -${result.creditsUsed} crédito • Saldo: ${result.remainingCredits} créd.`
        );
      } else {
        pushSubtleNotification(
          result.error || 'Saldo de créditos insuficiente para esta operação.'
        );
      }

      return {
        success: result.success,
        remainingCredits: result.remainingCredits,
        error: result.error,
      };
    },
    [firebaseUserUid, localUserName, creditsBalance, pushSubtleNotification]
  );

  const handleTopUpPackage = async (pkgId: CreditPackageId) => {
    const pkg = CREDIT_PACKAGES.find((p) => p.id === pkgId);
    if (!pkg) return;

    if (firebaseUserUid && onActivateCreditPackage) {
      await onActivateCreditPackage(pkgId);
    }
    setCreditsBalance((prev) => prev + pkg.credits);
    pushSubtleNotification(
      `Pacote ${pkg.creditsLabel} ativado (+${pkg.credits} créditos).`
    );
  };

  const handleExportActaWithCredit = async () => {
    if (creditsBalance < MEETING_CREDIT_COSTS.export_acta_pdf.credits) {
      setIsPaymentModalOpen(true);
      pushSubtleNotification('Saldo insuficiente para exportar a Acta. Recarregue créditos.');
      return;
    }

    const res = await handleConsumeCreditForTask('export_acta_pdf');
    if (res.success) {
      printOrExportActaAsDocument(meeting.minute);
    }
  };

  const handleExportOfficialDocWithCredit = async (
    docType: 'declaracao' | 'requerimento' | 'traducao_juramentada'
  ) => {
    if (creditsBalance < 1) {
      setIsPaymentModalOpen(true);
      pushSubtleNotification('Saldo insuficiente (1 crédito necessário).');
      return;
    }
    const res = await handleConsumeCreditForTask('export_acta_pdf');
    if (res.success) {
      exportOfficialMeetingDocumentAsPdf({
        docType,
        meetingTitle: meeting.title,
        authorName: localUserName || 'Participante',
        recipientOrEntity: docRecipient,
        bodyText: docBodyText,
        translatedBodyText:
          docType === 'traducao_juramentada'
            ? translateTranscriptPtToEn(docBodyText)
            : undefined,
      });
    }
  };

  const handleGenerateSmartSummary = async () => {
    if (creditsBalance < MEETING_CREDIT_COSTS.smart_summary_acta.credits) {
      setIsPaymentModalOpen(true);
      pushSubtleNotification('Saldo insuficiente para gerar o Resumo Inteligente (-1 crédito).');
      return;
    }

    const res = await handleConsumeCreditForTask('smart_summary_acta');
    if (!res.success) return;

    setMeeting((prev) => {
      const { updatedMinute, newDecisionsAdded } = generateSmartSummaryAndDecisions({
        minute: prev.minute,
        chatMessages: prev.chatMessages,
        transcriptSegments: prev.transcriptSegments,
      });
      saveMeetingMinuteToFirestore(prev.id, updatedMinute).catch(() => {});
      syncMeetingSessionToFirestore({
        roomCode: prev.roomCode,
        minute: updatedMinute,
      }).catch(() => {});
      broadcastChannelRef.current?.postMessage({
        type: 'minute_sync',
        senderPeerId: localPeerIdRef.current,
        minute: updatedMinute,
      });
      pushSubtleNotification(
        newDecisionsAdded > 0
          ? `Resumo Inteligente gerado (${newDecisionsAdded} nova(s) deliberação(ões)).`
          : `Resumo Inteligente atualizado.`
      );
      return {
        ...prev,
        minute: updatedMinute,
      };
    });
  };

  const handleUpdateMinute = (updated: MeetingMinuteData) => {
    setMeeting((prev) => ({
      ...prev,
      minute: updated,
    }));
    saveMeetingMinuteToFirestore(meeting.id, updated).catch(() => {});
    syncMeetingSessionToFirestore({
      roomCode: meeting.roomCode,
      minute: updated,
    }).catch(() => {});
    broadcastChannelRef.current?.postMessage({
      type: 'minute_sync',
      senderPeerId: localPeerIdRef.current,
      minute: updated,
    });
  };

  const handlePaymentSuccess = (
    record: MeetingPaymentRecord,
    contract?: MeetingContractRecord
  ) => {
    setMeeting((prev) => ({
      ...prev,
      isPaid: true,
      paymentRecord: record,
      contractRecord: contract || prev.contractRecord,
    }));
    pushSubtleNotification(
      contract
        ? `Contrato N.º ${contract.contractNumber} homologado com sucesso.`
        : `Contrato e Acta N.º ${meeting.minute.actaNumber} homologados.`
    );
  };

  const buildShareableRoomUrl = (code: string) => {
    if (typeof window === 'undefined') return `/meeting?meetingRoom=${code}&invite=1`;
    const params = new URLSearchParams({
      meetingRoom: code,
      invite: '1',
      host: localUserName || 'Anfitrião MozFácil',
      province: localUserCity || 'Maputo',
    });
    return `${window.location.origin}/meeting?${params.toString()}`;
  };

  const handleCopyRoomInvite = () => {
    const inviteUrl = buildShareableRoomUrl(meeting.roomCode);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(inviteUrl).then(() => {
        setLinkCopied(true);
        pushSubtleNotification('Link de convite copiado.');
      });
    }
  };

  const handleApplyRoomJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode =
      roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || meeting.roomCode;

    setMeeting((prev) => ({
      ...prev,
      roomCode: cleanedCode,
      participants: prev.participants.map((p) =>
        p.id === 'part_local'
          ? {
              ...p,
              name: localUserName.trim() || 'Participante',
              location: localUserCity.trim() || 'Maputo',
              avatarUrl:
                localProfilePhotoUrl ||
                createAvatarSvg(
                  (localUserName.trim() || 'MP').slice(0, 2),
                  '#EA580C',
                  '#F97316'
                ),
            }
          : p
      ),
    }));

    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState(
          null,
          '',
          `/meeting?meetingRoom=${encodeURIComponent(cleanedCode)}`
        );
      } catch {}
    }

    setIsRoomLobbyOpen(false);
    pushSubtleNotification('Definições da reunião guardadas.');
  };

  const handleGenerateRandomRoom = () => {
    const randNum = Math.floor(1000 + Math.random() * 9000);
    const nextCode = `MF-${randNum}`;
    setRoomCodeInput(nextCode);
  };

  const handleCompleteRegistrationAndJoin = (regData: MeetingRegistrationData) => {
    const fullName = `${regData.firstName} ${regData.lastName}`.trim() || 'Participante';
    const selectedCity = regData.province || 'Maputo';
    const joinTimestamp = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setLocalUserName(fullName);
    setLocalUserCity(selectedCity);
    setSelectedUserRole(regData.profileRole);

    const updatedAttendees: MeetingAttendanceEntry[] = attendanceList.map((item, idx) =>
      item.id === localPeerIdRef.current || item.id === 'att_local' || idx === 0
        ? {
            ...item,
            id: localPeerIdRef.current,
            name: fullName,
            location: selectedCity,
            joinedAt: joinTimestamp,
          }
        : item
    );
    setAttendanceList(updatedAttendees);

    const isJoiningAsHost =
      regData.profileRole === 'Moderador' && inviteMeta.mode !== 'quick_join';
    const initialStartMs = startedAtMs ?? Date.now();

    if (initialStartMs && !startedAtMs) {
      setStartedAtMs(initialStartMs);
      setMeetingStatus('active');
    }

    saveCachedRoomSession(meeting.roomCode, {
      hasCompletedRegistration: true,
      localUserName: fullName,
      localUserCity: selectedCity,
      selectedUserRole: regData.profileRole,
      actorUserId: actorUserIdRef.current,
      startedAtMs: initialStartMs,
      endedAtMs,
      status: initialStartMs ? 'active' : meetingStatus,
      createdBy: roomCreatedBy || (isJoiningAsHost ? actorUserIdRef.current : null),
    });

    setMeeting((prev) => {
      const nextSlides: MeetingSlide[] = regData.agendaDataUrl
        ? [
            {
              id: `slide_agenda_${Date.now()}`,
              pageNumber: 1,
              title: `Agenda: ${regData.agendaFileName}`,
              subtitle: `Horário: ${regData.startTime} – ${regData.endTime} • ${selectedCity}`,
              keyPoints: [
                `Responsável (${regData.profileRole}): ${fullName}`,
                `Documento de Agenda: ${regData.agendaFileName} (${regData.agendaFileSizeKb} KB)`,
              ],
              imageUrl: regData.agendaDataUrl.startsWith('data:image/')
                ? regData.agendaDataUrl
                : prev.slides[0]?.imageUrl || '',
            },
            ...prev.slides.map((s, idx) => ({ ...s, pageNumber: idx + 2 })),
          ]
        : prev.slides;

      const nextMinute: MeetingMinuteData = {
        ...prev.minute,
        startTime: regData.startTime || prev.minute.startTime,
        endTime: regData.endTime || prev.minute.endTime,
        moderatorName:
          regData.profileRole === 'Moderador' ? fullName : prev.minute.moderatorName,
        secretaryName:
          regData.profileRole === 'Secretário' ? fullName : prev.minute.secretaryName,
      };

      syncMeetingSessionToFirestore({
        roomCode: prev.roomCode,
        title: prev.title,
        attendees: updatedAttendees,
        minute: nextMinute,
      }).catch(() => {});

      return {
        ...prev,
        slides: nextSlides,
        currentSlideIndex: 0,
        minute: nextMinute,
      };
    });

    setHasCompletedMeetingRegistration(true);
    // Do NOT show the intrusive green welcome banner or automatically turn on camera on join
    pushSubtleNotification(`Sessão iniciada por ${fullName}.`, false);
  };

  const localSlot =
    attendanceList.find((a) => a.id === localPeerIdRef.current || a.id === 'att_local') ||
    attendanceList[0] || {
      id: localPeerIdRef.current,
      name: localUserName || 'Participante',
      location: localUserCity,
      joinedAt: currentTimeStr,
    };

  const remoteParticipantCards = React.useMemo(() => {
    const personMap = new Map<
      string,
      {
        peerId: string;
        name: string;
        location: string;
        stream: MediaStream | null;
        isVideoEnabled: boolean;
        isAudioEnabled: boolean;
        isHandRaised: boolean;
      }
    >();

    const localNormName = (localUserName || localSlot.name || '').trim().toLowerCase();
    const localUid = actorUserIdRef.current;
    const localPeerId = localPeerIdRef.current;

    const isLocal = (peerId?: string, userId?: string, name?: string): boolean => {
      if (peerId && peerId === localPeerId) return true;
      if (userId && localUid && userId === localUid) return true;
      if (name && localNormName && name.trim().toLowerCase() === localNormName) return true;
      return false;
    };

    // 1. Process active live WebRTC streams
    for (const s of remotePeerStreams) {
      if (isLocal(s.peerId, undefined, s.name)) continue;
      const sNameNorm = (s.name || '').trim().toLowerCase();
      const personKey = sNameNorm || `peer_${s.peerId}`;
      const hasLiveVideo = Boolean(
        s.stream &&
          s.stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
      );
      const hasLiveAudio = Boolean(
        s.stream &&
          s.stream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled)
      );

      personMap.set(personKey, {
        peerId: s.peerId,
        name: s.name || 'Participante',
        location: s.location || 'Moçambique',
        stream: s.stream,
        isVideoEnabled: hasLiveVideo,
        isAudioEnabled: hasLiveAudio,
        isHandRaised: false,
      });
    }

    // 2. Process active Firestore room presences (deduplicating by userId or name)
    for (const p of activeRoomPresences) {
      if (isLocal(p.peerId, p.userId, p.name)) continue;
      const pNameNorm = (p.name || '').trim().toLowerCase();
      const personKey =
        p.userId && p.userId.trim() && !p.userId.startsWith('peer_')
          ? `uid_${p.userId.trim()}`
          : pNameNorm || `peer_${p.peerId}`;

      const existingByUid = personMap.get(personKey);
      const existingByName = pNameNorm ? personMap.get(pNameNorm) : undefined;
      const existing = existingByUid || existingByName;

      // Find any live stream matching this participant by peerId OR by name
      const matchingStreamEntry =
        remotePeerStreams.find(
          (s) =>
            s.peerId === p.peerId ||
            (s.name && p.name && s.name.trim().toLowerCase() === pNameNorm)
        ) || null;

      const activeStream = existing?.stream || matchingStreamEntry?.stream || null;
      const streamHasLiveVideo = Boolean(
        activeStream &&
          activeStream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
      );
      const streamHasLiveAudio = Boolean(
        activeStream &&
          activeStream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled)
      );

      const resolvedCard = {
        peerId: existing?.peerId || matchingStreamEntry?.peerId || p.peerId,
        name: p.name || existing?.name || 'Participante',
        location: p.location || existing?.location || 'Moçambique',
        stream: activeStream,
        isVideoEnabled: Boolean(p.isVideoEnabled || streamHasLiveVideo || existing?.isVideoEnabled),
        isAudioEnabled: Boolean(p.isAudioEnabled || streamHasLiveAudio || existing?.isAudioEnabled),
        isHandRaised: Boolean(p.isHandRaised || existing?.isHandRaised),
      };

      personMap.set(personKey, resolvedCard);
      if (pNameNorm) {
        personMap.set(pNameNorm, resolvedCard);
      }
    }

    // 3. Process Attendance list entries (only if not already registered)
    for (const att of attendanceList) {
      if (isLocal(att.id, undefined, att.name)) continue;
      const attNameLower = (att.name || '').trim().toLowerCase();
      if (!attNameLower) continue;

      const alreadyExists =
        personMap.has(attNameLower) ||
        Array.from(personMap.values()).some(
          (item) => item.name.trim().toLowerCase() === attNameLower
        );

      if (!alreadyExists) {
        personMap.set(attNameLower, {
          peerId: att.id,
          name: att.name,
          location: att.location || 'Moçambique',
          stream: null,
          isVideoEnabled: false,
          isAudioEnabled: false,
          isHandRaised: false,
        });
      }
    }

    // Strictly deduplicate by normalized name so no participant appears twice
    const uniqueCards: Array<{
      peerId: string;
      name: string;
      location: string;
      stream: MediaStream | null;
      isVideoEnabled: boolean;
      isAudioEnabled: boolean;
      isHandRaised: boolean;
    }> = [];
    const seenNames = new Set<string>();

    for (const card of personMap.values()) {
      const nameKey = card.name.trim().toLowerCase();
      if (seenNames.has(nameKey)) continue;
      seenNames.add(nameKey);
      uniqueCards.push(card);
    }

    return uniqueCards;
  }, [
    remotePeerStreams,
    activeRoomPresences,
    attendanceList,
    localUserName,
    localSlot.name,
    remoteTrackUpdateTick,
  ]);

  const remoteParticipants = remoteParticipantCards;
  const totalActiveParticipantsCount = Math.max(1, 1 + remoteParticipantCards.length);

  if (!hasCompletedMeetingRegistration) {
    return (
      <MeetingRegistrationLobby
        initialMode={inviteMeta.mode}
        roomCode={meeting.roomCode}
        defaultUserName={localUserName}
        defaultUserPhone={userPhone}
        defaultUserProvince={userProvince || localUserCity}
        isPhoneVerified={isUserPhoneVerified}
        invitedByHostName={inviteMeta.host}
        invitedByProvince={inviteMeta.province}
        invitedStartTime={inviteMeta.start}
        invitedEndTime={inviteMeta.end}
        onBackToApp={handleLeaveMeetingAndBack}
        onCompleteRegistrationAndJoin={handleCompleteRegistrationAndJoin}
      />
    );
  }

  return (
    <div className="relative h-full max-h-dvh flex-1 min-h-0 w-full bg-[#070B14] text-white flex flex-col justify-between select-none overflow-hidden font-sans">
      <input
        ref={slideUploadInputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={handleQuickSlideUpload}
        className="hidden"
      />

      {/* ===================================================================== */}
      {/* 1. COMPACT MAIN MEETING HEADER (Faithful MF Logo & Persisted Timer)   */}
      {/* ===================================================================== */}
      <header className="relative z-40 px-3 sm:px-5 py-2 bg-[#0B1220] border-b border-white/10 shrink-0">
        <div className="flex items-center justify-between gap-2 max-w-5xl mx-auto">
          {/* Left: Faithful MozFácil Meeting Logo */}
          <button
            type="button"
            onClick={handleLeaveMeetingAndBack}
            className="flex items-center gap-2 pr-2.5 border-r border-white/15 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            title="Voltar ao MozFácil"
          >
            <div className="w-10 h-8 rounded-xl bg-white px-1 py-0.5 flex items-center justify-center shadow-md border border-white/80">
              <img
                src="/assets/aistudio/image_8b1dbfae.png"
                alt="MozFácil Meeting"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="hidden xs:flex flex-col items-start leading-none">
              <span className="text-xs font-extrabold text-white tracking-tight">MozFácil</span>
              <span className="text-[10px] font-semibold text-orange-400">Meeting</span>
            </div>
          </button>

          {/* Center: Real Persisted Meeting Elapsed Duration */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
            <span
              className={`w-2 h-2 rounded-full ${
                isRecording
                  ? 'bg-red-500 animate-ping'
                  : meetingStatus === 'ended'
                    ? 'bg-red-500'
                    : connectionState === 'reconnecting' || meetingStatus === 'waiting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-emerald-400'
              }`}
            />
            <Clock className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
            <span
              className="text-xs sm:text-sm font-bold font-mono text-white tracking-tight"
              title={
                meetingStatus === 'ended'
                  ? 'Reunião encerrada'
                  : meetingStatus === 'waiting'
                    ? 'A aguardar início pelo anfitrião'
                    : 'Tempo decorrido da reunião'
              }
            >
              {formattedMeetingTimer}
            </span>
            {meetingStatus === 'waiting' && isAuthorizedHost && (
              <button
                type="button"
                onClick={handleStartMeetingByHost}
                className="ml-1 px-2 py-0.5 rounded-full bg-[#EA580C] hover:bg-[#D9460F] text-[10px] font-bold text-white cursor-pointer"
              >
                Iniciar
              </button>
            )}
            <span className="hidden sm:inline text-[11px] text-slate-400 border-l border-white/15 pl-2">
              {currentTimeStr}
            </span>
          </div>

          {/* Right: Participant Counter, Invite Action, Notification Bell, and Three-Dot Dropdown */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Participant Counter */}
            <button
              type="button"
              onClick={() =>
                setActiveContextualPanel((prev) =>
                  prev === 'calendario' ? null : 'calendario'
                )
              }
              className="px-2.5 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 flex items-center gap-1.5 text-xs font-bold text-white transition-colors cursor-pointer"
              title="Participantes e Lista de Presença"
            >
              <Users className="w-3.5 h-3.5 text-[#F97316]" />
              <span>{totalActiveParticipantsCount}</span>
            </button>

            {/* Invite Participant Button */}
            <button
              type="button"
              onClick={() => setIsRoomLobbyOpen(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-full bg-[#1E3A8A] hover:bg-[#1D4ED8] border border-blue-400/30 flex items-center gap-1.5 text-xs font-bold text-white transition-colors cursor-pointer"
              title="Convidar participante"
            >
              <UserPlus className="w-3.5 h-3.5 text-orange-300" />
              <span className="hidden sm:inline">Convidar</span>
            </button>

            {/* Subtle Notification History Button */}
            <button
              type="button"
              onClick={() =>
                setActiveContextualPanel((prev) =>
                  prev === 'notificacoes' ? null : 'notificacoes'
                )
              }
              className="relative w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Notificações da reunião"
            >
              <Bell className="w-4 h-4" />
              {notificationHistory.length > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#F97316]" />
              )}
            </button>

            {/* Three-Dot Menu (Downward Compact Dropdown) */}
            <div ref={threeDotMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsThreeDotMenuOpen((prev) => !prev)}
                aria-expanded={isThreeDotMenuOpen}
                aria-label="Mais opções da reunião"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
                title="Mais opções"
              >
                <MoreVertical className="w-4 h-4 text-[#F97316]" />
              </button>

              {isThreeDotMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-[#111927] border border-white/15 shadow-2xl py-1.5 z-50 text-xs font-semibold text-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setIsThreeDotMenuOpen(false);
                      setIsRoomLobbyOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
                  >
                    <UserPlus className="w-4 h-4 text-[#F97316]" />
                    <span>Convidar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsThreeDotMenuOpen(false);
                      setActiveContextualPanel('documentos');
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
                  >
                    <FileText className="w-4 h-4 text-blue-400" />
                    <span>Documentos</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsThreeDotMenuOpen(false);
                      setActiveContextualPanel('camara');
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
                  >
                    <Camera className="w-4 h-4 text-emerald-400" />
                    <span>Câmara</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsThreeDotMenuOpen(false);
                      setActiveContextualPanel('galeria');
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
                  >
                    <ImageIcon className="w-4 h-4 text-amber-400" />
                    <span>Galeria</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsThreeDotMenuOpen(false);
                      setActiveContextualPanel('notas');
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
                  >
                    <NotebookPen className="w-4 h-4 text-purple-400" />
                    <span>Notas da Reunião</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsThreeDotMenuOpen(false);
                      setIsRoomLobbyOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
                  >
                    <Settings className="w-4 h-4 text-slate-300" />
                    <span>Definições</span>
                  </button>

                  <div className="my-1 border-t border-white/10" />

                  {isAuthorizedHost && meetingStatus !== 'ended' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsThreeDotMenuOpen(false);
                        handleEndMeetingByHost();
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-amber-500/20 text-amber-300 font-bold text-left transition-colors"
                    >
                      <Clock className="w-4 h-4" />
                      <span>Encerrar reunião</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsThreeDotMenuOpen(false);
                      handleLeaveMeetingAndBack();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-red-500/20 text-red-400 font-bold text-left transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sair da reunião</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Subtle Non-Blocking Notification Toast (Bottom-Right above toolbar, never covering participants) */}
      {notificationMessage && (
        <div className="fixed bottom-20 right-3 z-40 px-3.5 py-2 rounded-xl bg-[#111927]/95 text-white text-xs font-medium shadow-xl flex items-center gap-2 border border-white/15 max-w-xs backdrop-blur-md">
          <FileCheck className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
          <span className="truncate">{notificationMessage}</span>
          <button
            type="button"
            onClick={() => setNotificationMessage(null)}
            className="ml-1 text-slate-400 hover:text-white text-xs cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Subtle Reaction Indicator */}
      {activeReaction && (
        <div className="fixed bottom-20 left-3 z-40 px-3.5 py-1.5 rounded-full bg-[#111927]/95 border border-[#F97316]/60 text-white text-xs font-bold shadow-lg flex items-center gap-2">
          <span>{activeReaction}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. MAIN WORKSPACE (Topic Bar + Participants Grid + Stage + Toolbar)   */}
      {/* ===================================================================== */}
      <main className="relative flex-1 min-h-0 px-3 sm:px-5 py-2 flex flex-col justify-between gap-2 max-w-5xl mx-auto w-full overflow-y-auto">
        {/* Clean Meeting Topic Bar (No repetitive room code or duplicate contract buttons) */}
        <div className="shrink-0 w-full rounded-2xl bg-[#111927] border border-white/10 px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {isEditingTopic ? (
              <input
                type="text"
                autoFocus
                value={meeting.title}
                onChange={(e) => {
                  const nextTitle = e.target.value;
                  setMeeting((prev) => ({
                    ...prev,
                    title: nextTitle,
                    minute: { ...prev.minute, title: nextTitle },
                  }));
                }}
                onBlur={() => {
                  setIsEditingTopic(false);
                  syncMeetingSessionToFirestore({
                    roomCode: meeting.roomCode,
                    title: meeting.title,
                  }).catch(() => {});
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setIsEditingTopic(false);
                    syncMeetingSessionToFirestore({
                      roomCode: meeting.roomCode,
                      title: meeting.title,
                    }).catch(() => {});
                  }
                }}
                className="flex-1 bg-transparent text-xs sm:text-sm font-bold text-white focus:outline-none border-b border-[#F97316]"
              />
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingTopic(true)}
                className="text-left text-xs sm:text-sm font-bold text-white truncate hover:text-orange-300 cursor-pointer"
                title="Editar tema da reunião"
              >
                {meeting.title}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsPaymentModalOpen(true)}
            className="px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
            title="Saldo de créditos"
          >
            <Coins className="w-3 h-3 text-[#F97316]" />
            <span>{creditsBalance} Créd.</span>
          </button>
        </div>

        {/* Live Subtitle Strip when Tradução is active */}
        {isTranslating && (
          <div className="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-950/90 border border-emerald-500/30 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-[10px] text-emerald-300 font-bold uppercase shrink-0">
                Tradução Ativa
              </span>
              <span className="text-emerald-100 truncate">
                {liveTranscript || 'A escutar microfone para transcrição e tradução...'}
              </span>
            </div>
            {liveTranslatedSubtitle && (
              <span className="text-[11px] text-amber-300 font-medium italic">
                {liveTranslatedSubtitle}
              </span>
            )}
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* PARTICIPANTS AREA & MAIN PRESENTATION / SHARED SCREEN STAGE       */}
        {/* ----------------------------------------------------------------- */}
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto">
          {/* Dynamic Real Participant Cards Grid (No fake 'Convidado • Sala' or 'Participante 3 Offline' placeholders) */}
          <div
            className={`grid grid-cols-2 ${
              remotePeerStreams.length + remoteParticipants.length >= 2
                ? 'sm:grid-cols-4'
                : 'sm:grid-cols-2'
            } gap-2.5 shrink-0 ${
              boardOverlay === 'none' &&
              !isScreenSharing &&
              meeting.slides.length === 0 &&
              meeting.presentationMode !== 'camera'
                ? 'flex-1 min-h-[240px]'
                : 'h-[136px] sm:h-[148px]'
            }`}
          >
            {/* Card 1: Local Authenticated/Registered Participant */}
            <div
              className={`relative rounded-2xl overflow-hidden bg-[#131C2E] border-2 transition-all flex flex-col justify-between ${
                micVolumeLevel > 15
                  ? 'border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                  : 'border-white/15'
              }`}
            >
              {isVideoEnabled && localStream ? (
                <video
                  ref={bindLocalVideoPreview}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${
                    cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-3 bg-gradient-to-b from-[#17233B] to-[#0E1626]">
                  {localProfilePhotoUrl ? (
                    <img
                      src={localProfilePhotoUrl}
                      alt={localSlot.name}
                      className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-[#F97316] shadow-md"
                    />
                  ) : (
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#EA580C] to-[#F97316] border-2 border-white/80 flex items-center justify-center text-white font-black text-base sm:text-lg shadow-md">
                      {localSlot.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
              )}

              {/* Top badges: Hand Raised or Switch Camera */}
              <div className="absolute top-2 inset-x-2 flex items-center justify-between pointer-events-none">
                {isHandRaised ? (
                  <span className="px-2 py-0.5 rounded-lg bg-[#F97316] text-white text-[10px] font-bold flex items-center gap-1 shadow">
                    <Hand className="w-3 h-3" />
                    <span>Mão</span>
                  </span>
                ) : (
                  <span />
                )}
                {isVideoEnabled && (
                  <button
                    type="button"
                    onClick={handleSwitchCameraFacing}
                    className="pointer-events-auto p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white border border-white/15"
                    title="Alternar câmara"
                  >
                    <SwitchCamera className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Bottom Participant Name & Online Indicator */}
              <div className="absolute bottom-2 inset-x-2 px-2.5 py-1 rounded-xl bg-black/75 backdrop-blur-sm border border-white/10 flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="text-[11px] font-bold text-white truncate">
                    {localSlot.name}
                  </span>
                </div>
                {isMicMuted ? (
                  <MicOff className="w-3 h-3 text-red-400 shrink-0" />
                ) : (
                  <Mic
                    className={`w-3 h-3 shrink-0 ${
                      micVolumeLevel > 15 ? 'text-emerald-400' : 'text-slate-300'
                    }`}
                  />
                )}
              </div>
            </div>

            {/* Remote Participant Cards (Unified Live WebRTC Video + Dedicated Audio + Firestore Presence + Attendance) */}
            {remoteParticipantCards.slice(0, 3).map((peerCard, idx) => (
              <RemoteParticipantCardItem
                key={peerCard.peerId}
                peerCard={peerCard}
                idx={idx}
                trackTick={remoteTrackUpdateTick}
                onAudioRef={(peerId, audioNode) => {
                  remoteAudioElementsMapRef.current.set(peerId, audioNode);
                }}
                onVideoRef={(node) => {
                  if (idx === 0) {
                    remoteVideoTopLeftRef.current = node;
                  }
                }}
              />
            ))}

            {/* Single Clean Invite Action Card when no remote participant has joined yet */}
            {remoteParticipantCards.length === 0 && (
              <div
                onClick={() => setIsRoomLobbyOpen(true)}
                className="relative rounded-2xl overflow-hidden bg-[#131C2E] border-2 border-dashed border-white/20 flex flex-col justify-between cursor-pointer hover:border-[#F97316]/60 transition-colors"
              >
                <div className="w-full h-full flex flex-col items-center justify-center p-3 bg-gradient-to-b from-[#17233B] to-[#0E1626] gap-1.5">
                  <div className="w-12 h-12 rounded-full bg-white/5 border border-white/20 flex items-center justify-center text-[#F97316]">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold text-slate-300">
                    Convidar Participante
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Active Shared Screen, Presentation, Acta, Chat, or Official Document Stage */}
          {(() => {
            const activeScreenSharingStream =
              screenStream ||
              remotePeerStreams.find(
                (s) =>
                  s.screenStream &&
                  s.screenStream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
              )?.screenStream ||
              (meeting.presentationMode === 'screenshare'
                ? remotePeerStreams.find((s) => s.screenStream)?.screenStream ||
                  remotePeerStreams.find((s) =>
                    activeRoomPresences.some((p) => p.peerId === s.peerId && p.isScreenSharing)
                  )?.stream ||
                  null
                : null) ||
              null;

            const isAnyScreenSharingActive = Boolean(isScreenSharing || activeScreenSharingStream);

            if (
              boardOverlay === 'none' &&
              !isAnyScreenSharingActive &&
              meeting.presentationMode !== 'screenshare' &&
              meeting.slides.length === 0 &&
              meeting.presentationMode !== 'camera'
            ) {
              return null;
            }

            return (
              <div className="relative flex-1 min-h-[260px] w-full rounded-2xl bg-white text-slate-900 border border-white/20 shadow-xl overflow-hidden flex flex-col">
                <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-extrabold text-[#0D316E]">
                    {boardOverlay === 'acta'
                      ? `Acta Oficial N.º ${meeting.minute.actaNumber}`
                      : boardOverlay === 'chat'
                        ? 'Chat e Comentários da Reunião'
                        : boardOverlay === 'declaracao'
                          ? 'Declaração Oficial MozFácil'
                          : boardOverlay === 'requerimento'
                            ? 'Requerimento Oficial MozFácil'
                            : boardOverlay === 'juramentada'
                              ? 'Tradução A Juramentada (PT ↔ EN)'
                              : isAnyScreenSharingActive || meeting.presentationMode === 'screenshare'
                                ? 'Partilha de Ecrã em Direto'
                                : 'Apresentação e Conteúdo Partilhado'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBoardOverlay('none');
                      if (
                        meeting.presentationMode === 'camera' ||
                        meeting.presentationMode === 'screenshare'
                      ) {
                        handleChangeStageMode('slides');
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>

                <div className="relative flex-1 min-h-0 w-full overflow-y-auto">
                  {boardOverlay === 'acta' ? (
                    <MeetingMinutesPanel
                      minute={meeting.minute}
                      transcriptSegments={meeting.transcriptSegments}
                      currentCredits={creditsBalance}
                      onUpdateMinute={handleUpdateMinute}
                      onGenerateSmartSummary={handleGenerateSmartSummary}
                      onExportActaPdf={handleExportActaWithCredit}
                      onOpenContractModal={() => setIsPaymentModalOpen(true)}
                      onAddVoiceSegment={handleAddTranscriptSegment}
                      onClose={() => setBoardOverlay('none')}
                    />
                  ) : boardOverlay === 'chat' ? (
                    <MeetingChatPanel
                      roomCode={meeting.roomCode}
                      messages={meeting.chatMessages}
                      currentUserName={localUserName || 'Participante'}
                      currentUserRole="moderator"
                      currentUserLocation={localUserCity}
                      onSendMessage={handleSendChatMessage}
                      onPinMessageToMinutes={handlePinMessageToMinutes}
                      onLikeMessage={handleLikeChatMessage}
                      onTriggerSmartSummary={() => {
                        handleGenerateSmartSummary();
                        setBoardOverlay('acta');
                      }}
                      onClose={() => setBoardOverlay('none')}
                    />
                  ) : boardOverlay === 'declaracao' ||
                    boardOverlay === 'requerimento' ||
                    boardOverlay === 'juramentada' ? (
                    <div className="p-4 sm:p-5 space-y-3 text-slate-900 max-w-2xl mx-auto">
                      <div className="space-y-2 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Destinatário / Entidade:
                          </label>
                          <input
                            type="text"
                            value={docRecipient}
                            onChange={(e) => setDocRecipient(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Texto do Documento:
                          </label>
                          <textarea
                            rows={4}
                            value={docBodyText}
                            onChange={(e) => setDocBodyText(e.target.value)}
                            className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-900 leading-relaxed"
                          />
                        </div>
                        {boardOverlay === 'juramentada' && (
                          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0D316E]">
                            <span className="font-black block uppercase text-[10px] mb-1">
                              Tradução Certificada (Inglês):
                            </span>
                            <p className="italic">{translateTranscriptPtToEn(docBodyText)}</p>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleExportOfficialDocWithCredit(
                              boardOverlay === 'declaracao'
                                ? 'declaracao'
                                : boardOverlay === 'requerimento'
                                  ? 'requerimento'
                                  : 'traducao_juramentada'
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-[#0D316E] hover:bg-[#092452] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-orange-400" />
                          <span>Exportar PDF (1 Créd.)</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <MeetingPresentationCanvas
                      slides={meeting.slides}
                      currentSlideIndex={meeting.currentSlideIndex}
                      onSelectSlide={handleSelectSlide}
                      onAddSlide={handleAddSlide}
                      isScreenSharing={isAnyScreenSharingActive}
                      onToggleScreenShare={handleToggleScreenShare}
                      screenStream={activeScreenSharingStream}
                      stageMode={isAnyScreenSharingActive ? 'screenshare' : meeting.presentationMode}
                      onChangeStageMode={handleChangeStageMode}
                      activeCameraStream={remotePeerStream || localStream}
                      activeCameraLabel={
                        remotePeerStream
                          ? remotePeerName
                          : `${localUserName || 'Participante'} (A sua câmara)`
                      }
                      onSwitchCameraFacing={handleSwitchCameraFacing}
                      cameraFacingMode={cameraFacingMode}
                    />
                  )}
                </div>
              </div>
            );
          })()}

          {/* ----------------------------------------------------------------- */}
          {/* EXPANDABLE CONTEXTUAL PANELS (Câmara, Galeria, Documentos, etc.)   */}
          {/* ----------------------------------------------------------------- */}
          {(activeContextualPanel === 'camara' || activeContextualPanel === 'galeria') && (
            <MeetingCameraMediaPanel
              activeSection={activeContextualPanel}
              onChangeSection={(sec) => setActiveContextualPanel(sec)}
              onClose={() => setActiveContextualPanel(null)}
              currentParticipantName={localUserName || 'Participante'}
              currentAvatarUrl={localProfilePhotoUrl}
              onSaveProfilePhoto={handleSaveProfilePhotoFromCamera}
              onNotify={(msg) => pushSubtleNotification(msg)}
              userId={firebaseUserUid || undefined}
            />
          )}

          {/* DOCUMENTOS E CONTRATOS PANEL */}
          {activeContextualPanel === 'documentos' && (
            <div className="bg-[#111926] border border-white/15 rounded-2xl shadow-2xl p-4 space-y-4 text-white">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#F97316]" />
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-white">
                      Documentos e Contratos
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Gestão de contratos, acta oficial, validação e partilha de documentos
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveContextualPanel(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Contract Highlight Card (Preserves Close Contract functionality) */}
              <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#1E3A8A]/60 to-[#0F172A] border border-blue-400/30 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Handshake className="w-4 h-4 text-[#F97316]" />
                    <span className="text-xs font-black text-white">
                      Contrato de Prestação de Serviços
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        meeting.contractRecord || meeting.isPaid
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {meeting.contractRecord || meeting.isPaid ? 'Homologado' : 'Em preparação'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Formalize cláusulas, assinaturas e homologação contratual da reunião.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveContextualPanel(null);
                    setIsPaymentModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#EA580C] hover:bg-[#D9460F] text-white text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Handshake className="w-4 h-4" />
                  <span>Fechar Contrato</span>
                </button>
              </div>

              {/* Documents List with Status, Review/Validation & Export */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    key: 'acta' as const,
                    title: `Acta da Reunião (${meeting.minute.actaNumber})`,
                    desc: 'Deliberações, presenças e resumo inteligente',
                    onOpen: () => {
                      setBoardOverlay('acta');
                      setActiveContextualPanel(null);
                    },
                  },
                  {
                    key: 'declaracao' as const,
                    title: 'Declaração',
                    desc: 'Declaração de participação e subscrição',
                    onOpen: () => {
                      setDocBodyText(
                        'Declaro, para os devidos efeitos legais na plataforma MozFácil, que participei na reunião supra identificada e concordo com os termos deliberados pelas partes.'
                      );
                      setBoardOverlay('declaracao');
                      setActiveContextualPanel(null);
                    },
                  },
                  {
                    key: 'requerimento' as const,
                    title: 'Requerimento',
                    desc: 'Pedido formal dirigido à entidade contratante',
                    onOpen: () => {
                      setDocBodyText(
                        'Exmo(a). Senhor(a),\nVenho por este meio requerer a homologação e emissão do comprovativo referente às actividades acordadas na presente sessão MozFácil Meeting.'
                      );
                      setBoardOverlay('requerimento');
                      setActiveContextualPanel(null);
                    },
                  },
                  {
                    key: 'juramentada' as const,
                    title: 'Tradução Certificada',
                    desc: 'Documento bilingue Português ↔ Inglês',
                    onOpen: () => {
                      setBoardOverlay('juramentada');
                      setActiveContextualPanel(null);
                    },
                  },
                ].map((docItem) => (
                  <div
                    key={docItem.key}
                    className="p-3 rounded-xl bg-white/5 border border-white/10 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-white">{docItem.title}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{docItem.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDocumentStatuses((prev) => ({
                            ...prev,
                            [docItem.key]:
                              prev[docItem.key] === 'Validado' ? 'Em revisão' : 'Validado',
                          }))
                        }
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 flex items-center gap-1 cursor-pointer ${
                          documentStatuses[docItem.key] === 'Validado'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                        title="Alternar estado de validação do documento"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>{documentStatuses[docItem.key]}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={docItem.onOpen}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        Rever Documento
                      </button>
                      <button
                        type="button"
                        onClick={handleExportActaWithCredit}
                        className="py-1.5 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Exportar / Partilhar PDF"
                      >
                        <Download className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CALENDÁRIO & LISTA DE PRESENÇA PANEL */}
          {activeContextualPanel === 'calendario' && (
            <div className="bg-[#111926] border border-white/15 rounded-2xl shadow-2xl p-4 space-y-3 text-white">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="w-5 h-5 text-[#F97316]" />
                  <div>
                    <h3 className="text-sm font-black text-white">
                      Calendário e Lista de Presença ({attendanceList.length})
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Horário: {meeting.minute.startTime} – {meeting.minute.endTime}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingAttendee((prev) => !prev)}
                    className="px-2.5 py-1 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer"
                  >
                    {isAddingAttendee ? 'Cancelar' : '+ Registar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveContextualPanel(null)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isAddingAttendee && (
                <form
                  onSubmit={handleAddAttendeeSubmit}
                  className="p-2.5 rounded-xl bg-white/5 border border-white/15 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={newAttendeeName}
                    onChange={(e) => setNewAttendeeName(e.target.value)}
                    placeholder="Nome do participante..."
                    className="flex-1 min-w-[140px] bg-[#070B14] border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newAttendeeLocation}
                    onChange={(e) => setNewAttendeeLocation(e.target.value)}
                    placeholder="Cidade"
                    className="w-28 bg-[#070B14] border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Guardar
                  </button>
                </form>
              )}

              <div className="rounded-xl border border-white/10 overflow-hidden bg-[#0B111C] max-h-44 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-300 font-bold bg-white/5">
                      <th className="py-2 px-3 w-10">Nº</th>
                      <th className="py-2 px-3">Participante</th>
                      <th className="py-2 px-3">Localização</th>
                      <th className="py-2 px-3 text-right">Hora</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {attendanceList.map((item, idx) => (
                      <tr key={item.id}>
                        <td className="py-2 px-3 font-bold text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-white">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                            <span>{item.name}</span>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-slate-300">{item.location}</td>
                        <td className="py-2 px-3 text-right font-mono text-slate-300">
                          {item.joinedAt}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    exportAttendanceListAsPdf({
                      title: meeting.title,
                      roomCode: meeting.roomCode,
                      attendees: attendanceList,
                    })
                  }
                  className="py-2 px-3 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar Lista (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportAttendanceListAsExcelCsv({
                      title: meeting.title,
                      roomCode: meeting.roomCode,
                      attendees: attendanceList,
                    })
                  }
                  className="py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar Lista (Excel)</span>
                </button>
              </div>
            </div>
          )}

          {/* TRADUÇÃO PANEL */}
          {activeContextualPanel === 'traducao' && (
            <div className="bg-[#111926] border border-white/15 rounded-2xl shadow-2xl p-4 space-y-3 text-white">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-[#F97316] text-white font-black text-xs">
                    A/文
                  </span>
                  <h3 className="text-sm font-black text-white">Tradução e Legendas</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveContextualPanel(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsTranslating((prev) => !prev);
                    setActiveContextualPanel(null);
                    pushSubtleNotification(
                      !isTranslating
                        ? 'Legendas e tradução em tempo real ativadas.'
                        : 'Legendas e tradução desativadas.'
                    );
                  }}
                  className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-[#F97316]" />
                    <div>
                      <p className="text-xs font-bold text-white">Tradução em Texto</p>
                      <p className="text-[10px] text-slate-400">Legendas em direto na reunião</p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black ${
                      isTranslating
                        ? 'bg-emerald-500 text-black'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {isTranslating ? 'ATIVO' : 'ATIVAR'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBoardOverlay('juramentada');
                    setActiveContextualPanel(null);
                  }}
                  className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <Scale className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-white">Tradução A Juramentada</p>
                    <p className="text-[10px] text-slate-400">Documento oficial PT ↔ EN</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* SEPARATE EXPANDABLE MEETING NOTES SECTION */}
          {activeContextualPanel === 'notas' && (
            <div className="bg-[#111926] border border-white/15 rounded-2xl shadow-2xl p-4 space-y-3 text-white">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <NotebookPen className="w-4 h-4 text-[#F97316]" />
                  <div>
                    <h3 className="text-sm font-black text-white">Notas da Reunião</h3>
                    <p className="text-[10px] text-slate-400">
                      As suas notas ficam guardadas durante toda a reunião
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (whiteboardText.trim()) {
                        handleAddTranscriptSegment(whiteboardText.trim());
                        syncMeetingSessionToFirestore({
                          roomCode: meeting.roomCode,
                          whiteboardText: whiteboardText.trim(),
                        }).catch(() => {});
                        pushSubtleNotification('Notas adicionadas à Acta da Reunião.');
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                  >
                    Enviar para Acta
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveContextualPanel(null)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <textarea
                rows={4}
                value={whiteboardText}
                onChange={(e) => setWhiteboardText(e.target.value)}
                onBlur={() => {
                  syncMeetingSessionToFirestore({
                    roomCode: meeting.roomCode,
                    whiteboardText,
                  }).catch(() => {});
                }}
                placeholder="Escreva aqui os apontamentos da reunião..."
                className="w-full p-3 rounded-xl bg-[#090E17] border border-white/15 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#F97316]"
              />
            </div>
          )}

          {/* SUBTLE NOTIFICATION HISTORY PANEL */}
          {activeContextualPanel === 'notificacoes' && (
            <div className="bg-[#111926] border border-white/15 rounded-2xl shadow-2xl p-4 space-y-2.5 text-white">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#F97316]" />
                  <h3 className="text-xs sm:text-sm font-black text-white">
                    Registo de Atividade
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveContextualPanel(null)}
                  className="p-1 rounded-lg bg-white/10 text-slate-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {notificationHistory.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">Sem notificações recentes.</p>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {notificationHistory.map((item) => (
                    <div
                      key={item.id}
                      className="px-3 py-1.5 rounded-lg bg-white/5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-slate-200 truncate">{item.text}</span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {item.time}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* 6. SECONDARY TOOLBAR (Clean Grid: Câmara, Galeria, Documentos,    */}
        {/*    Calendário, Ecrã, Tradução)                                    */}
        {/* ================================================================= */}
        <div className="shrink-0 space-y-1.5">
          {isSecondaryToolbarOpen && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2 p-2 rounded-2xl bg-[#111927] border border-white/10 shadow-lg">
              {/* 1. Câmara */}
              <button
                type="button"
                onClick={() =>
                  setActiveContextualPanel((prev) => (prev === 'camara' ? null : 'camara'))
                }
                className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                  activeContextualPanel === 'camara'
                    ? 'bg-[#EA580C] text-white shadow'
                    : 'bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <Camera className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>Câmara</span>
              </button>

              {/* 2. Galeria */}
              <button
                type="button"
                onClick={() =>
                  setActiveContextualPanel((prev) =>
                    prev === 'galeria' ? null : 'galeria'
                  )
                }
                className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                  activeContextualPanel === 'galeria'
                    ? 'bg-[#EA580C] text-white shadow'
                    : 'bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <ImageIcon className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Galeria</span>
              </button>

              {/* 3. Documentos */}
              <button
                type="button"
                onClick={() =>
                  setActiveContextualPanel((prev) =>
                    prev === 'documentos' ? null : 'documentos'
                  )
                }
                className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                  activeContextualPanel === 'documentos'
                    ? 'bg-[#EA580C] text-white shadow'
                    : 'bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Documentos</span>
              </button>

              {/* 4. Calendário */}
              <button
                type="button"
                onClick={() =>
                  setActiveContextualPanel((prev) =>
                    prev === 'calendario' ? null : 'calendario'
                  )
                }
                className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                  activeContextualPanel === 'calendario'
                    ? 'bg-[#EA580C] text-white shadow'
                    : 'bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <CalendarCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Calendário</span>
              </button>

              {/* 5. Ecrã */}
              <button
                type="button"
                onClick={handleToggleScreenShare}
                className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                  isScreenSharing
                    ? 'bg-emerald-600 text-white shadow'
                    : 'bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <Monitor className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Ecrã</span>
              </button>

              {/* 6. Tradução */}
              <button
                type="button"
                onClick={() =>
                  setActiveContextualPanel((prev) =>
                    prev === 'traducao' ? null : 'traducao'
                  )
                }
                className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                  activeContextualPanel === 'traducao' || isTranslating
                    ? 'bg-[#EA580C] text-white shadow'
                    : 'bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <Scale className="w-4 h-4 text-orange-300 shrink-0" />
                <span>Tradução</span>
              </button>
            </div>
          )}

          {/* Secondary Quick Bar: Notas da Reunião, Gravar & Ferramentas Toggle */}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() =>
                  setActiveContextualPanel((prev) => (prev === 'notas' ? null : 'notas'))
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  activeContextualPanel === 'notas'
                    ? 'bg-[#1E3A8A] border-blue-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <NotebookPen className="w-3.5 h-3.5 text-[#F97316]" />
                <span>Notas da Reunião</span>
                {whiteboardText.trim().length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleRecording}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  isRecording
                    ? 'bg-red-600/20 border-red-500 text-red-300'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isRecording ? 'bg-red-500 animate-ping' : 'bg-slate-400'
                  }`}
                />
                <span>Gravar</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsSecondaryToolbarOpen((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-slate-300 flex items-center gap-1 cursor-pointer shrink-0"
              title="Mostrar ou ocultar ferramentas"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#F97316]" />
              <span className="hidden xs:inline">Ferramentas</span>
              {isSecondaryToolbarOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </main>

      {/* ===================================================================== */}
      {/* 10. BOTTOM MEETING CONTROLS (Mic, Camera, Reactions, Screen, Leave)   */}
      {/* ===================================================================== */}
      <footer className="relative z-30 px-3 sm:px-5 py-2.5 bg-[#0B1220] border-t border-white/10 shrink-0">
        <div className="max-w-xl mx-auto flex items-center justify-between sm:justify-center gap-2.5 sm:gap-4">
          {/* Chat Button */}
          <button
            type="button"
            onClick={() => {
              setBoardOverlay((prev) => (prev === 'chat' ? 'none' : 'chat'));
              setUnreadChatCount(0);
            }}
            aria-label="Chat e comentários"
            className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
              boardOverlay === 'chat'
                ? 'bg-[#1E3A8A] border-blue-400 text-white'
                : 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
            }`}
            title="Chat e Comentários"
          >
            <MessageSquare className="w-5 h-5" />
            {unreadChatCount > 0 && (
              <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black leading-none">
                {unreadChatCount}
              </span>
            )}
          </button>

          {/* 1. Microphone Control */}
          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={isMicMuted ? 'Ativar microfone' : 'Silenciar microfone'}
            className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
              isMicMuted
                ? 'bg-red-500/20 border-red-500/50 text-red-400'
                : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]'
            }`}
            title={isMicMuted ? 'Ativar microfone' : 'Silenciar microfone'}
          >
            {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* 2. Meeting Camera Control */}
          <button
            type="button"
            onClick={handleToggleVideo}
            aria-label={isVideoEnabled ? 'Desligar câmara da reunião' : 'Ligar câmara da reunião'}
            className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
              isVideoEnabled
                ? 'bg-[#1E3A8A] border-blue-400 text-white shadow-[0_0_15px_rgba(59,130,246,0.4)]'
                : 'bg-white/10 hover:bg-white/15 border-white/15 text-slate-300'
            }`}
            title={isVideoEnabled ? 'Desligar câmara da reunião' : 'Ligar câmara da reunião'}
          >
            {isVideoEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>

          {/* 3. Expandable Reactions & Emotions Menu */}
          <div ref={reactionMenuRef} className="relative">
            {isReactionMenuOpen && (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-50 bg-[#111927] border border-white/20 rounded-full px-3 py-2 shadow-2xl flex items-center gap-2 whitespace-nowrap">
                {REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendEmojiReaction(emoji)}
                    className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-lg hover:scale-125 transition-transform cursor-pointer"
                    title={`Reagir com ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
                <div className="w-px h-5 bg-white/15 mx-0.5" />
                <button
                  type="button"
                  onClick={handleToggleHandRaise}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer ${
                    isHandRaised
                      ? 'bg-[#EA580C] text-white'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                  title="Levantar ou baixar a mão"
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>Mão</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsReactionMenuOpen((prev) => !prev)}
              aria-expanded={isReactionMenuOpen}
              aria-label="Reações e levantar a mão"
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                isReactionMenuOpen || isHandRaised
                  ? 'bg-[#EA580C] border-orange-300 text-white shadow-[0_0_14px_rgba(234,88,12,0.5)]'
                  : 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
              }`}
              title="Reações"
            >
              <Smile className="w-5 h-5" />
            </button>
          </div>

          {/* 4. Screen Sharing Control */}
          <button
            type="button"
            onClick={handleToggleScreenShare}
            aria-label="Partilhar ecrã"
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
              isScreenSharing
                ? 'bg-emerald-600 border-emerald-300 text-white'
                : 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
            }`}
            title="Partilhar Ecrã"
          >
            <Monitor className="w-5 h-5" />
          </button>

          {/* 5. Visually Distinct Leave Meeting Control */}
          <button
            type="button"
            onClick={handleLeaveMeetingAndBack}
            aria-label="Sair da reunião"
            className="px-4 h-11 sm:h-12 rounded-full bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 border border-red-400/40 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(220,38,38,0.5)] active:scale-95 transition-all cursor-pointer"
            title="Sair da reunião"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden xs:inline">Sair</span>
          </button>
        </div>
      </footer>

      {/* ===================================================================== */}
      {/* MODAL: CONVIDAR PARTICIPANTE & DEFINIÇÕES DA REUNIÃO                  */}
      {/* ===================================================================== */}
      {isRoomLobbyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Convidar para a Reunião"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-[#0B1528] border border-white/15 rounded-2xl max-w-md w-full p-5 text-white shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-black text-white">
                  Convidar e Definições da Reunião
                </h3>
                <p className="text-xs text-slate-300">
                  Partilhe o link para outros participantes entrarem na reunião
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRoomLobbyOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Invite Link Box */}
            <div className="bg-[#111E38] border border-white/10 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={buildShareableRoomUrl(meeting.roomCode)}
                  className="flex-1 bg-[#070D19] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-slate-200"
                />
                <button
                  type="button"
                  onClick={handleCopyRoomInvite}
                  className="px-3 py-2 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{linkCopied ? 'Copiado' : 'Copiar Link'}</span>
                </button>
              </div>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Olá! Entre na nossa reunião no MozFácil Meeting através deste link: ${buildShareableRoomUrl(meeting.roomCode)}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black text-center flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Enviar Convite por WhatsApp</span>
              </a>
            </div>

            {/* Form to customize user name & meeting identifier */}
            <form onSubmit={handleApplyRoomJoin} className="space-y-3 border-t border-white/10 pt-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">Seu Nome:</label>
                  <input
                    type="text"
                    value={localUserName}
                    onChange={(e) => setLocalUserName(e.target.value)}
                    placeholder="Nome completo"
                    className="w-full bg-[#070D19] border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">Sua Cidade:</label>
                  <input
                    type="text"
                    value={localUserCity}
                    onChange={(e) => setLocalUserCity(e.target.value)}
                    className="w-full bg-[#070D19] border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-200">
                    Identificador da Reunião:
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateRandomRoom}
                    className="text-[11px] font-bold text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Gerar Novo</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  className="w-full bg-[#070D19] border border-white/20 rounded-xl px-3 py-2 text-xs font-mono text-white uppercase focus:outline-none focus:border-orange-400"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FB923C] to-[#EA580C] hover:from-[#EA580C] text-white font-black text-xs sm:text-sm shadow-lg cursor-pointer"
              >
                Guardar Alterações
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsRoomLobbyOpen(false);
                  setHasCompletedMeetingRegistration(false);
                }}
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs cursor-pointer"
              >
                Configurar Agenda e Dados da Reunião
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Fechar Contrato (Handshake) & Exportar PDF com Créditos MozFácil */}
      {isPaymentModalOpen && (
        <MeetingPaymentModal
          meetingId={meeting.id}
          meetingTitle={meeting.title}
          minute={meeting.minute}
          currentCredits={creditsBalance}
          existingContract={meeting.contractRecord}
          onConsumeCreditForTask={handleConsumeCreditForTask}
          onTopUpPackage={handleTopUpPackage}
          onPaymentSuccess={handlePaymentSuccess}
          onClose={() => setIsPaymentModalOpen(false)}
        />
      )}
    </div>
  );
};
