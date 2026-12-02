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
  getMeetingRoleCapabilities,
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
  syncUserMeetingAvatarToFirestore,
  MEETING_MINUTES_TEMPLATES,
  buildIdempotentTranscriptSegmentId,
  mergeAndDeduplicateTranscriptSegments,
  saveMeetingAiSettingsToFirestore,
  subscribeToMeetingAiSettingsInFirestore,
  saveTranscriptSegmentToFirestore,
  transcribeAudioChunkViaServer,
  generateMeetingStructuredSummary,
  extractTraceableDecisionsAndActionItems,
  generateFormalMeetingMinutesDraft,
  buildContractPrefillFromConfirmedDecisions,
  MeetingMinutesTemplateId,
} from '../../services/meetingService';
import { MeetingAgendaTopicItem, MeetingAgendaItemStatus } from '../../types/meeting';
import { CreditPackageId, CREDIT_PACKAGES } from '../../types/mozfacil';
import { MeetingPresentationCanvas } from './MeetingPresentationCanvas';
import { MeetingMinutesPanel, AssistantInternalSection } from './MeetingMinutesPanel';
import { MeetingChatPanel } from './MeetingChatPanel';
import { MeetingPaymentModal } from './MeetingPaymentModal';
import {
  MeetingRegistrationLobby,
  MeetingRegistrationData,
  MeetingUserProfileRole,
} from './MeetingRegistrationLobby';
import { MeetingCameraMediaPanel } from './MeetingCameraMediaPanel';
import { HorizontalSlideDeck } from './HorizontalSlideDeck';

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
  | 'quadro'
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
    profileRole?: MeetingUserProfileRole;
    stream: MediaStream | null;
    isVideoEnabled: boolean;
    isAudioEnabled: boolean;
    isHandRaised: boolean;
  };
  idx: number;
  trackTick: number;
  isCompact?: boolean;
  customWidth?: number;
  onSelectFocus?: () => void;
  onStepProportionalSize?: () => void;
  onDragProportionalResize?: (deltaPx: number) => void;
  onAudioRef: (peerId: string, node: HTMLAudioElement | null) => void;
  onVideoRef: (node: HTMLVideoElement | null) => void;
}

const RemoteParticipantCardItem: React.FC<RemoteParticipantCardItemProps> = React.memo(({
  peerCard,
  idx,
  trackTick,
  isCompact = false,
  customWidth,
  onSelectFocus,
  onStepProportionalSize,
  onDragProportionalResize,
  onAudioRef,
  onVideoRef,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const handleResizeRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastDelta: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastDelta: 0,
    moved: false,
  });

  const liveVideoTracks = peerCard.stream
    ? peerCard.stream.getVideoTracks().filter((t) => t.readyState === 'live')
    : [];
  const hasLiveVideoTrack = liveVideoTracks.length > 0;
  const hasActiveUnmutedVideo = liveVideoTracks.some((t) => t.enabled && !t.muted);
  const showLiveVideo = Boolean(
    peerCard.stream && hasLiveVideoTrack && (hasActiveUnmutedVideo || peerCard.isVideoEnabled)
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
      if (audioNode.paused && peerCard.stream.getAudioTracks().some((t) => t.readyState === 'live')) {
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
      onClick={onSelectFocus}
      role={onSelectFocus ? 'button' : undefined}
      tabIndex={onSelectFocus ? 0 : undefined}
      title={onSelectFocus ? `Tocar para destacar ${peerCard.name} na tela principal` : undefined}
      className={`relative w-full h-full rounded-2xl overflow-hidden bg-[#131C2E] border-2 transition-all flex flex-col justify-between ${
        onSelectFocus ? 'cursor-pointer hover:border-[#F97316] active:scale-[0.98]' : ''
      } ${
        showLiveVideo || peerCard.isAudioEnabled
          ? 'border-emerald-400/75 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
          : 'border-white/20'
      }`}
    >
      {/* Tracinho superior interativo: Arraste ou toque para redimensionar proporcionalmente sem achatar o vídeo */}
      {(onStepProportionalSize || onDragProportionalResize) && (
        <div
          role="button"
          tabIndex={0}
          data-no-drag="true"
          onClick={(ev) => {
            ev.stopPropagation();
          }}
          onPointerDown={(ev) => {
            ev.stopPropagation();
            handleResizeRef.current = {
              active: true,
              pointerId: ev.pointerId,
              startX: ev.clientX,
              startY: ev.clientY,
              lastDelta: 0,
              moved: false,
            };
            try {
              ev.currentTarget.setPointerCapture(ev.pointerId);
            } catch {}
          }}
          onPointerMove={(ev) => {
            const st = handleResizeRef.current;
            if (!st.active || st.pointerId !== ev.pointerId) return;
            ev.stopPropagation();
            const dx = ev.clientX - st.startX;
            const dy = st.startY - ev.clientY;
            if (Math.hypot(dx, dy) > 5) {
              st.moved = true;
            }
            const rawDelta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
            const stepDelta = rawDelta - st.lastDelta;
            if (Math.abs(stepDelta) >= 2 && onDragProportionalResize) {
              st.lastDelta = rawDelta;
              onDragProportionalResize(stepDelta);
            }
          }}
          onPointerUp={(ev) => {
            const st = handleResizeRef.current;
            if (!st.active || st.pointerId !== ev.pointerId) return;
            ev.stopPropagation();
            st.active = false;
            try {
              ev.currentTarget.releasePointerCapture(ev.pointerId);
            } catch {}
            if (!st.moved && onStepProportionalSize) {
              onStepProportionalSize();
            }
          }}
          onPointerCancel={(ev) => {
            const st = handleResizeRef.current;
            if (!st.active || st.pointerId !== ev.pointerId) return;
            st.active = false;
            try {
              ev.currentTarget.releasePointerCapture(ev.pointerId);
            } catch {}
          }}
          title={`Arraste ou toque no tracinho para ajustar proporcionalmente o tamanho de ${peerCard.name}`}
          className="absolute top-0 inset-x-0 z-30 pt-1.5 pb-2.5 flex flex-col items-center justify-center group cursor-ns-resize touch-none select-none focus:outline-none"
        >
          <span
            className={`${
              customWidth && customWidth > 110
                ? 'w-9 h-1.5 bg-[#F97316]'
                : isCompact
                  ? 'w-6 h-1.5 bg-white/65 group-hover:bg-[#F97316]'
                  : 'w-9 h-1.5 bg-white/55 group-hover:bg-[#F97316]'
            } rounded-full shadow-md transition-all group-hover:scale-110`}
          />
        </div>
      )}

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
        <div className="w-full h-full flex flex-col items-center justify-center p-2.5 bg-gradient-to-b from-[#17233B] to-[#0E1626]">
          <div
            className={`${
              isCompact
                ? 'w-10 h-10 sm:w-12 sm:h-12 text-xs sm:text-sm'
                : 'w-16 h-16 sm:w-20 sm:h-20 text-lg sm:text-xl'
            } rounded-full bg-[#1E3A8A] border-2 border-white/60 flex items-center justify-center text-white font-black shadow-md`}
          >
            {peerCard.name.slice(0, 2).toUpperCase()}
          </div>
        </div>
      )}

      {peerCard.isHandRaised && (
        <div className="absolute top-2 left-2 pointer-events-none">
          <span
            className={`${
              isCompact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
            } rounded-lg bg-[#F97316] text-white font-bold flex items-center gap-1 shadow`}
          >
            <Hand className="w-2.5 h-2.5" />
            {!isCompact && <span>Mão</span>}
          </span>
        </div>
      )}

      <div
        className={`absolute ${
          isCompact
            ? 'bottom-1.5 inset-x-1.5 px-1.5 py-0.5 rounded-lg'
            : 'bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:max-w-[70%] px-3 py-1.5 rounded-xl'
        } bg-black/85 border border-white/10 flex items-center justify-between gap-1.5 pointer-events-none`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span
            className={`${
              isCompact ? 'text-[9px] sm:text-[10px]' : 'text-xs sm:text-sm'
            } font-bold text-white truncate`}
          >
            {isCompact ? peerCard.name.split(' ')[0] : peerCard.name}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isCompact && peerCard.profileRole && (
            <span className="px-1.5 py-0.5 rounded bg-[#EA580C]/85 text-[9px] font-extrabold text-white">
              {peerCard.profileRole}
            </span>
          )}
          {!isCompact && (
            <span className="text-[10px] font-semibold text-emerald-300">
              {peerCard.location || 'Online'}
            </span>
          )}
          {peerCard.isAudioEnabled ? (
            <Mic className={`${isCompact ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} text-emerald-400 shrink-0`} />
          ) : (
            <MicOff className={`${isCompact ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} text-red-400 shrink-0`} />
          )}
        </div>
      </div>
    </div>
  );
});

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

  // Dynamic Google Meet Mobile Stage: Draggable & Proportionally Resizable (3:4) Self-View PiP & Floating Previews
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const pipCardRef = useRef<HTMLDivElement | null>(null);
  const [pipPosition, setPipPosition] = useState<{ x: number; y: number } | null>(null);
  // Strictly proportional 3:4 width (height is always Math.round(pipWidth * 4 / 3) so video is never squished)
  const [pipWidth, setPipWidth] = useState<number>(108);
  const [isPipDragging, setIsPipDragging] = useState(false);
  const [isPipResizing, setIsPipResizing] = useState(false);
  const [isLocalPipVisible, setIsLocalPipVisible] = useState(true);
  const [focusedPeerId, setFocusedPeerId] = useState<string | null>(null);
  const [isGridViewMode, setIsGridViewMode] = useState(false);
  const [remoteCardWidths, setRemoteCardWidths] = useState<Record<string, number>>({});
  const pipDragRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const pipResizeRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startWidth: number;
    originX: number;
    originY: number;
    anchorRightX: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    startWidth: 108,
    originX: 0,
    originY: 0,
    anchorRightX: 0,
    moved: false,
  });

  const clampProportionalPipSizeAndPosition = useCallback(
    (
      requestedWidth: number,
      currentPos: { x: number; y: number } | null,
      anchorRightX?: number
    ): { width: number; pos: { x: number; y: number } | null } => {
      const stageEl = stageContainerRef.current;
      const minW = 80;
      if (!stageEl) {
        const clampedW = Math.min(260, Math.max(minW, Math.round(requestedWidth)));
        return { width: clampedW, pos: currentPos };
      }
      const stageRect = stageEl.getBoundingClientRect();
      // Keep max width strictly within stage width and height at 3:4 aspect ratio so video never squishes
      const maxByStageWidth = Math.max(minW, stageRect.width - 16);
      const maxByStageHeight = Math.max(minW, Math.floor((stageRect.height - 16) * 0.75));
      const maxW = Math.min(300, maxByStageWidth, maxByStageHeight);

      const nextW = Math.round(Math.min(maxW, Math.max(minW, requestedWidth)));
      const nextH = Math.round(nextW * (4 / 3));

      const maxX = Math.max(8, stageRect.width - nextW - 8);
      const maxY = Math.max(8, stageRect.height - nextH - 8);

      if (!currentPos && anchorRightX === undefined) {
        return { width: nextW, pos: null };
      }

      let rawX = currentPos ? currentPos.x : stageRect.width - nextW - 10;
      const rawY = currentPos ? currentPos.y : 10;
      if (anchorRightX !== undefined) {
        rawX = anchorRightX - nextW;
      }

      return {
        width: nextW,
        pos: {
          x: Math.min(maxX, Math.max(8, rawX)),
          y: Math.min(maxY, Math.max(8, rawY)),
        },
      };
    },
    []
  );

  const handleStepLocalPipSize = useCallback(() => {
    const presets = [86, 108, 144, 186, 232];
    const nextPreset = presets.find((p) => p > pipWidth + 8) ?? presets[0];
    const stageEl = stageContainerRef.current;
    const pipEl = pipCardRef.current;
    let anchorRightX: number | undefined;
    if (stageEl && pipEl) {
      const stageRect = stageEl.getBoundingClientRect();
      const pipRect = pipEl.getBoundingClientRect();
      const currentX = pipPosition ? pipPosition.x : pipRect.left - stageRect.left;
      const isRightHalf = currentX + pipRect.width / 2 > stageRect.width / 2;
      if (isRightHalf) {
        anchorRightX = currentX + pipRect.width;
      }
    }
    const res = clampProportionalPipSizeAndPosition(nextPreset, pipPosition, anchorRightX);
    setPipWidth(res.width);
    if (res.pos) {
      setPipPosition(res.pos);
    }
  }, [clampProportionalPipSizeAndPosition, pipPosition, pipWidth]);

  const handlePipResizePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    const stageEl = stageContainerRef.current;
    const pipEl = pipCardRef.current;
    if (!stageEl || !pipEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    const pipRect = pipEl.getBoundingClientRect();
    const currentX = pipPosition ? pipPosition.x : pipRect.left - stageRect.left;
    const currentY = pipPosition ? pipPosition.y : pipRect.top - stageRect.top;

    pipResizeRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWidth: pipWidth,
      originX: currentX,
      originY: currentY,
      anchorRightX: currentX + pipRect.width,
      moved: false,
    };
    setIsPipResizing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePipResizePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const resize = pipResizeRef.current;
    if (!resize.active || resize.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const stageEl = stageContainerRef.current;
    if (!stageEl) return;
    const stageRect = stageEl.getBoundingClientRect();

    const dx = e.clientX - resize.startClientX;
    const dy = e.clientY - resize.startClientY;
    if (Math.hypot(dx, dy) > 5) {
      resize.moved = true;
    }

    const isRightSide = resize.originX + resize.startWidth / 2 > stageRect.width / 2;
    const horizontalDelta = isRightSide ? -dx : dx;
    const verticalDelta = dy * 0.85;
    const dominantDelta =
      Math.abs(horizontalDelta) > Math.abs(verticalDelta) ? horizontalDelta : verticalDelta;

    const res = clampProportionalPipSizeAndPosition(
      resize.startWidth + dominantDelta,
      { x: resize.originX, y: resize.originY },
      isRightSide ? resize.anchorRightX : undefined
    );
    setPipWidth(res.width);
    if (res.pos) {
      setPipPosition(res.pos);
    }
  };

  const handlePipResizePointerUpOrCancel = (
    e: React.PointerEvent<HTMLElement>,
    stepOnTap: boolean
  ) => {
    const resize = pipResizeRef.current;
    if (!resize.active || resize.pointerId !== e.pointerId) return;
    e.stopPropagation();

    resize.active = false;
    setIsPipResizing(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    if (!resize.moved && stepOnTap) {
      handleStepLocalPipSize();
    }
  };

  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow interactive inner buttons (like switch camera or resize handles) to handle their own pointer events
    const target = e.target as HTMLElement;
    if (target.closest('[data-no-drag="true"]')) return;

    const stageEl = stageContainerRef.current;
    const pipEl = pipCardRef.current;
    if (!stageEl || !pipEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    const pipRect = pipEl.getBoundingClientRect();
    const currentX = pipPosition ? pipPosition.x : pipRect.left - stageRect.left;
    const currentY = pipPosition ? pipPosition.y : pipRect.top - stageRect.top;

    pipDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: currentX,
      originY: currentY,
      moved: false,
    };
    setIsPipDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pipDragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const stageEl = stageContainerRef.current;
    const pipEl = pipCardRef.current;
    if (!stageEl || !pipEl) return;

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.hypot(dx, dy) > 6) {
      drag.moved = true;
    }

    const stageRect = stageEl.getBoundingClientRect();
    const pipRect = pipEl.getBoundingClientRect();
    const maxX = Math.max(8, stageRect.width - pipRect.width - 8);
    const maxY = Math.max(8, stageRect.height - pipRect.height - 8);

    const nextX = Math.min(maxX, Math.max(8, drag.originX + dx));
    const nextY = Math.min(maxY, Math.max(8, drag.originY + dy));
    setPipPosition({ x: nextX, y: nextY });
  };

  const handlePipPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pipDragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    drag.active = false;
    setIsPipDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    // Snap horizontally to nearest edge on mobile for a crisp Google Meet feel if within 28px of edge
    const stageEl = stageContainerRef.current;
    const pipEl = pipCardRef.current;
    if (stageEl && pipEl && pipPosition) {
      const stageRect = stageEl.getBoundingClientRect();
      const pipRect = pipEl.getBoundingClientRect();
      const maxX = Math.max(10, stageRect.width - pipRect.width - 10);
      const maxY = Math.max(10, stageRect.height - pipRect.height - 10);
      let snappedX = pipPosition.x;
      if (snappedX < 28) snappedX = 10;
      else if (maxX - snappedX < 28) snappedX = maxX;
      const clampedY = Math.min(maxY, Math.max(10, pipPosition.y));
      setPipPosition({ x: snappedX, y: clampedY });
    }
  };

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

  // Speech Recognition Live Subtitles & Intelligent Meeting Assistant State
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [liveTranslatedSubtitle, setLiveTranslatedSubtitle] = useState<string>('');
  const [isAiTranscriptionActive, setIsAiTranscriptionActive] = useState<boolean>(false);
  const [isAiTranscriptionPaused, setIsAiTranscriptionPaused] = useState<boolean>(false);
  const [aiTranscriptionLanguage, setAiTranscriptionLanguage] = useState<string>('pt-MZ');
  const [aiConsentConfirmed, setAiConsentConfirmed] = useState<boolean>(false);
  const [assistantInitialSection, setAssistantInitialSection] =
    useState<AssistantInternalSection>('acta');
  const [agendaTopicItems, setAgendaTopicItems] = useState<MeetingAgendaTopicItem[]>([
    {
      id: 'ag_1',
      title: 'Abertura e alinhamento do objetivo da reunião',
      status: 'em_discussao',
    },
    {
      id: 'ag_2',
      title: 'Análise de propostas, escopo e condições',
      status: 'pendente',
    },
    {
      id: 'ag_3',
      title: 'Deliberações finais, tarefas e encerramento',
      status: 'pendente',
    },
  ]);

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
  const rtcConfigReadyPromiseRef = useRef<Promise<void>>(Promise.resolve());
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const peerConnectionsMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remotePeerTracksMapRef = useRef<Map<string, Set<MediaStreamTrack>>>(new Map());
  const remotePeerMediaStreamsMapRef = useRef<Map<string, MediaStream>>(new Map());
  const remoteAudioElementsMapRef = useRef<Map<string, HTMLAudioElement | null>>(new Map());
  const pendingIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const remotePeerScreenStreamsMapRef = useRef<Map<string, MediaStream>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const ignoreOfferRef = useRef<Map<string, boolean>>(new Map());
  const iceRestartAttemptedRef = useRef<Map<string, boolean>>(new Map());
  const failedCleanupTimersRef = useRef<Map<string, number>>(new Map());
  const loopbackReceiverPcRef = useRef<RTCPeerConnection | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const lastProcessedReactionIdRef = useRef<string>('');
  const boardOverlayRef = useRef<ActiveBoardOverlay>(boardOverlay);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const roomCodeRef = useRef<string>(meeting.roomCode);
  const emitWebRtcSignalRef = useRef<
    (signal: {
      type: 'webrtc_offer' | 'webrtc_answer' | 'webrtc_ice' | 'peer_join' | 'peer_leave';
      targetPeerId?: string;
      sdp?: RTCSessionDescriptionInit | null;
      candidate?: RTCIceCandidateInit | null;
    }) => void
  >(() => {});
  const isAcquiringCameraRef = useRef<boolean>(false);
  const isAcquiringMicRef = useRef<boolean>(false);
  const slideUploadInputRef = useRef<HTMLInputElement | null>(null);
  const threeDotMenuRef = useRef<HTMLDivElement | null>(null);
  const reactionMenuRef = useRef<HTMLDivElement | null>(null);
  const [remoteTrackUpdateTick, setRemoteTrackUpdateTick] = useState<number>(0);

  useEffect(() => {
    boardOverlayRef.current = boardOverlay;
  }, [boardOverlay]);

  useEffect(() => {
    screenStreamRef.current = screenStream;
  }, [screenStream]);

  useEffect(() => {
    roomCodeRef.current = meeting.roomCode;
  }, [meeting.roomCode]);

  const handleRemoteAudioRef = useCallback((peerId: string, audioNode: HTMLAudioElement | null) => {
    remoteAudioElementsMapRef.current.set(peerId, audioNode);
  }, []);

  const handleRemoteVideoRef = useCallback((node: HTMLVideoElement | null) => {
    remoteVideoTopLeftRef.current = node;
  }, []);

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
    window.addEventListener('touchend', unlockRemoteAudio, { passive: true });
    window.addEventListener('click', unlockRemoteAudio, { passive: true });
    window.addEventListener('keydown', unlockRemoteAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockRemoteAudio);
      window.removeEventListener('touchstart', unlockRemoteAudio);
      window.removeEventListener('touchend', unlockRemoteAudio);
      window.removeEventListener('click', unlockRemoteAudio);
      window.removeEventListener('keydown', unlockRemoteAudio);
    };
  }, []);

  // Load runtime TURN server configuration from Vercel (/api/turn-ice-servers or /api/turn-credentials)
  // or import.meta.env before creating initial offers, and trigger ICE restart on any earlier PeerConnections.
  useEffect(() => {
    let cancelled = false;
    const searchParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const isDebugTurn = Boolean(
      (import.meta as any)?.env?.DEV || searchParams?.get('debugTurn') === '1'
    );
    const forceRelayTest = searchParams?.get('forceTurnRelay') === '1';

    const fetchPromise = fetchRuntimeRtcConfiguration({ forceRelayOnly: forceRelayTest })
      .then(async ({ rtcConfig, diagnostics }) => {
        if (cancelled) return;
        rtcConfigRef.current = rtcConfig;

        peerConnectionsMapRef.current.forEach((pc, peerId) => {
          if (pc.connectionState !== 'closed' && typeof pc.setConfiguration === 'function') {
            const sendLateIceRestartOffer = (attempt = 0) => {
              if (cancelled || pc.connectionState === 'closed' || pc.connectionState === 'connected') {
                return;
              }
              if (pc.signalingState !== 'stable') {
                if (attempt < 4) {
                  window.setTimeout(() => sendLateIceRestartOffer(attempt + 1), 650);
                }
                return;
              }
              if (makingOfferRef.current.get(peerId)) return;
              makingOfferRef.current.set(peerId, true);
              pc.createOffer({ iceRestart: true })
                .then(async (offer) => {
                  await pc.setLocalDescription(offer);
                  emitWebRtcSignalRef.current({
                    type: 'webrtc_offer',
                    targetPeerId: peerId,
                    sdp: offer,
                  });
                })
                .catch(() => {})
                .finally(() => {
                  makingOfferRef.current.set(peerId, false);
                });
            };
            try {
              pc.setConfiguration(rtcConfig);
              if (diagnostics.turnConfigured && typeof pc.restartIce === 'function') {
                pc.restartIce();
                sendLateIceRestartOffer(0);
              }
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

    // Allow up to 4.5s on slower mobile data (3G/4G) so TURN relay servers arrive before initial offers
    rtcConfigReadyPromiseRef.current = Promise.race([
      fetchPromise,
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, 4500);
      }),
    ]);

    return () => {
      cancelled = true;
    };
  }, []);

  const activeRoleCapabilities = getMeetingRoleCapabilities(selectedUserRole);

  const isAuthorizedHost = Boolean(
    selectedUserRole === 'Moderador' &&
      (!roomCreatedBy || roomCreatedBy === actorUserIdRef.current)
  );

  const canControlSessionLifecycle = Boolean(
    isAuthorizedHost || activeRoleCapabilities.canControlSessionLifecycle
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

  // Keep first attendance record synced with localUserName, localUserCity, and selectedUserRole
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
              role: selectedUserRole,
            }
          : item
      )
    );
  }, [localUserName, localUserCity, selectedUserRole]);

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
        profileRole: selectedUserRole,
        status: connectionState === 'reconnecting' ? 'reconnecting' : 'connected',
        isAudioEnabled: !isMicMuted,
        isVideoEnabled: isVideoEnabled || isScreenSharing,
        isScreenSharing,
        isHandRaised,
        avatarUrl: localProfilePhotoUrl || undefined,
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
    localProfilePhotoUrl,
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
      if (remoteData.documentStatuses) {
        setDocumentStatuses((prev) => ({
          ...prev,
          ...remoteData.documentStatuses,
        }));
      }
      if (typeof remoteData.docRecipient === 'string' && remoteData.docRecipient.trim()) {
        setDocRecipient((prev) =>
          remoteData.docRecipient !== undefined && remoteData.docRecipient !== prev
            ? remoteData.docRecipient
            : prev
        );
      }
      if (typeof remoteData.docBodyText === 'string' && remoteData.docBodyText.trim()) {
        setDocBodyText((prev) =>
          remoteData.docBodyText !== undefined && remoteData.docBodyText !== prev
            ? remoteData.docBodyText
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
        const rawTransceivers = typeof pc.getTransceivers === 'function' ? pc.getTransceivers() : [];
        const activeTransceivers = rawTransceivers.filter((tr) => !(tr as any).stopped);
        const transceivers = [
          ...activeTransceivers.filter((tr) => tr.mid !== null),
          ...activeTransceivers.filter((tr) => tr.mid === null),
        ];
        let needsRenegotiation = false;

        // 1. Audio Track Transmission (prefer negotiated transceiver with mid !== null)
        const audioTransceiver =
          transceivers.find(
            (tr) => tr.sender.track?.kind === 'audio' || tr.receiver.track?.kind === 'audio'
          ) || null;
        const audioSender =
          audioTransceiver?.sender ||
          currentSenders.find(
            (s) => s.track?.kind === 'audio' || (s as any)._kind === 'audio'
          ) ||
          null;

        if (audioSender) {
          const hadAudio = Boolean(audioSender.track);
          await audioSender.replaceTrack(audioTrack).catch(() => {});
          if (audioTrack && stream && typeof (audioSender as any).setStreams === 'function') {
            try {
              (audioSender as any).setStreams(stream);
            } catch {}
          }
          if (audioTrack) {
            if (audioTransceiver && audioTransceiver.direction !== 'sendrecv') {
              audioTransceiver.direction = 'sendrecv';
              needsRenegotiation = true;
            } else if (!hadAudio || (audioTransceiver && audioTransceiver.currentDirection !== 'sendrecv')) {
              needsRenegotiation = true;
            }
          }
        } else if (audioTrack && stream) {
          try {
            pc.addTrack(audioTrack, stream);
            needsRenegotiation = true;
          } catch {}
        }

        // 2. Camera Video Track Transmission (prefer negotiated transceivers first)
        const orderedVideoSenders = transceivers
          .filter((tr) => tr.sender.track?.kind === 'video' || tr.receiver.track?.kind === 'video')
          .map((tr) => tr.sender);
        const videoSenders =
          orderedVideoSenders.length > 0
            ? orderedVideoSenders
            : currentSenders.filter((s) => s.track?.kind === 'video');
        const cameraSender = videoSenders[0] || null;
        const cameraTransceiver = cameraSender
          ? transceivers.find((t) => t.sender === cameraSender) || null
          : transceivers.find((t) => t.receiver.track?.kind === 'video') || null;

        if (cameraSender) {
          const hadCamera = Boolean(cameraSender.track);
          await cameraSender.replaceTrack(cameraVideoTrack).catch(() => {});
          if (cameraVideoTrack && stream && typeof (cameraSender as any).setStreams === 'function') {
            try {
              (cameraSender as any).setStreams(stream);
            } catch {}
          }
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
          if (screenVideoTrack && effectiveScreenStream && typeof (screenSender as any).setStreams === 'function') {
            try {
              (screenSender as any).setStreams(effectiveScreenStream);
            } catch {}
          }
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
          const isInAppWebView =
            typeof navigator !== 'undefined' &&
            /WhatsApp|FBAN|FBAV|Instagram|Line|MicroMessenger/i.test(navigator.userAgent || '');
          const msg =
            typeof window !== 'undefined' && window.isSecureContext === false
              ? mapMediaDeviceErrorToPortuguese(new Error('insecure'), 'camera')
              : isInAppWebView
                ? 'Abra este link no navegador Chrome ou Safari para usar a câmara e o microfone.'
                : 'Não foi encontrada uma câmara disponível.';
          pushSubtleNotification(msg);
          setIsVideoEnabled(false);
          return false;
        }

        const isLowEndDevice =
          typeof navigator !== 'undefined' &&
          ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
            ((navigator as any).deviceMemory && (navigator as any).deviceMemory <= 2));
        const widthIdeal = txovaLowData ? 320 : isLowEndDevice ? 480 : 640;
        const heightIdeal = txovaLowData ? 180 : isLowEndDevice ? 360 : 360;
        const frameRateIdeal = txovaLowData ? 15 : isLowEndDevice ? 18 : 24;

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
      setMicVolumeLevel((prev) => (prev !== 0 ? 0 : prev));
      return;
    }

    const audioTracks = localStream
      .getAudioTracks()
      .filter((t) => t.readyState === 'live' && t.enabled);
    if (audioTracks.length === 0) {
      setMicVolumeLevel((prev) => (prev !== 0 ? 0 : prev));
      return;
    }

    let meterIntervalId = 0;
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
          const quantizedLevel = normalized > 15 ? 25 : 0;
          setMicVolumeLevel((prev) => {
            const prevActive = prev > 15;
            const nextActive = quantizedLevel > 15;
            return prevActive === nextActive ? prev : quantizedLevel;
          });
        };
        meterIntervalId = window.setInterval(updateMeter, 300);
      }
    } catch {
      // AudioContext restricted until user gesture
    }

    return () => {
      if (meterIntervalId) window.clearInterval(meterIntervalId);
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

  useEffect(() => {
    emitWebRtcSignalRef.current = emitWebRtcSignal;
  }, [emitWebRtcSignal]);

  const getOrCreatePeerConnection = useCallback(
    (
      remotePeerId: string,
      remoteName: string,
      remoteLocation: string,
      skipDefaultTransceivers = false
    ): RTCPeerConnection => {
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
      iceRestartAttemptedRef.current.delete(remotePeerId);

      // Configure primary bidirectional transceivers when initiating locally;
      // skip when answering an incoming remote offer so setRemoteDescription creates exact matching mids.
      let audioTr: RTCRtpTransceiver | null = null;
      let cameraTr: RTCRtpTransceiver | null = null;
      const activeStream = localStreamRef.current;

      if (!skipDefaultTransceivers) {
        try {
          audioTr = pc.addTransceiver(
            'audio',
            activeStream ? { direction: 'sendrecv', streams: [activeStream] } : { direction: 'sendrecv' }
          );
          cameraTr = pc.addTransceiver(
            'video',
            activeStream ? { direction: 'sendrecv', streams: [activeStream] } : { direction: 'sendrecv' }
          );
        } catch {
          try {
            audioTr = pc.addTransceiver('audio', { direction: 'sendrecv' });
            cameraTr = pc.addTransceiver('video', { direction: 'sendrecv' });
          } catch {}
        }
      }

      // Attach current live local tracks if available with proper MediaStream association
      const camTrack = activeStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
      const micTrack = activeStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;

      if (micTrack && audioTr?.sender) {
        audioTr.sender.replaceTrack(micTrack).catch(() => {});
        if (activeStream && typeof (audioTr.sender as any).setStreams === 'function') {
          try {
            (audioTr.sender as any).setStreams(activeStream);
          } catch {}
        }
      } else if (micTrack && activeStream) {
        try { pc.addTrack(micTrack, activeStream); } catch {}
      }

      if (camTrack && cameraTr?.sender) {
        cameraTr.sender.replaceTrack(camTrack).catch(() => {});
        if (activeStream && typeof (cameraTr.sender as any).setStreams === 'function') {
          try {
            (cameraTr.sender as any).setStreams(activeStream);
          } catch {}
        }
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

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed' && !iceRestartAttemptedRef.current.get(remotePeerId)) {
          iceRestartAttemptedRef.current.set(remotePeerId, true);
          try {
            if (typeof pc.restartIce === 'function') {
              pc.restartIce();
            }
            if (pc.signalingState === 'stable') {
              makingOfferRef.current.set(remotePeerId, true);
              pc.createOffer({ iceRestart: true })
                .then(async (offer) => {
                  await pc.setLocalDescription(offer);
                  emitWebRtcSignal({
                    type: 'webrtc_offer',
                    targetPeerId: remotePeerId,
                    sdp: offer,
                  });
                })
                .catch(() => {})
                .finally(() => {
                  makingOfferRef.current.set(remotePeerId, false);
                });
            }
          } catch {}
        } else if (
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed'
        ) {
          iceRestartAttemptedRef.current.delete(remotePeerId);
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

        // Screen sharing vs camera classification (explicit stream id, label, or 2nd+ video transceiver)
        const streamId = event.streams?.[0]?.id || '';
        const isScreenStreamId = streamId.toLowerCase().includes('screen');
        const isScreenLabel = /screen|window|display|monitor|tab/i.test(incomingTrack.label || '');
        const videoTransceivers =
          typeof pc.getTransceivers === 'function'
            ? pc.getTransceivers().filter((t) => t.receiver.track?.kind === 'video')
            : [];
        const isSecondaryVideoTransceiver =
          incomingTrack.kind === 'video' &&
          videoTransceivers.length > 1 &&
          event.transceiver === videoTransceivers[1];
        const isScreen =
          incomingTrack.kind === 'video' &&
          (isScreenStreamId || isScreenLabel || isSecondaryVideoTransceiver);

        if (isScreen) {
          let screenStreamObj = remotePeerScreenStreamsMapRef.current.get(remotePeerId);
          if (!screenStreamObj) {
            screenStreamObj = new MediaStream([incomingTrack]);
            remotePeerScreenStreamsMapRef.current.set(remotePeerId, screenStreamObj);
          } else {
            screenStreamObj
              .getVideoTracks()
              .filter((t) => t.id !== incomingTrack.id)
              .forEach((oldT) => screenStreamObj!.removeTrack(oldT));
            if (!screenStreamObj.getTracks().some((t) => t.id === incomingTrack.id)) {
              screenStreamObj.addTrack(incomingTrack);
            }
          }
        } else {
          // Dedicated camera & audio stream - retain live tracks without constantly instantiating new streams
          const sameKindTracks = remoteStream.getTracks().filter((t) => t.kind === incomingTrack.kind);
          sameKindTracks.forEach((oldTrack) => {
            if (oldTrack.id !== incomingTrack.id || oldTrack.readyState === 'ended') {
              remoteStream!.removeTrack(oldTrack);
            }
          });
          if (!remoteStream.getTracks().some((t) => t.id === incomingTrack.id)) {
            remoteStream.addTrack(incomingTrack);
          }
        }

        const triggerTrackRefresh = () => {
          setRemoteTrackUpdateTick((t) => t + 1);
          const audioEl = remoteAudioElementsMapRef.current.get(remotePeerId);
          if (audioEl && remoteStream && remoteStream.getAudioTracks().length > 0) {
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
            remoteStream?.removeTrack(incomingTrack);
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
              stream: remoteStream!,
              screenStream: remotePeerScreenStreamsMapRef.current.get(remotePeerId) || null,
            },
          ];
        });

        triggerTrackRefresh();
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        const pendingCleanupTimer = failedCleanupTimersRef.current.get(remotePeerId);

        const cleanupFailedPeer = () => {
          failedCleanupTimersRef.current.delete(remotePeerId);
          if (peerConnectionsMapRef.current.get(remotePeerId) === pc) {
            peerConnectionsMapRef.current.delete(remotePeerId);
          }
          remotePeerTracksMapRef.current.delete(remotePeerId);
          remotePeerMediaStreamsMapRef.current.delete(remotePeerId);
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
        };

        if (state === 'connected' || state === 'connecting') {
          if (pendingCleanupTimer) {
            window.clearTimeout(pendingCleanupTimer);
            failedCleanupTimersRef.current.delete(remotePeerId);
          }
          if (state === 'connected') {
            setIsWebRtcConnected(true);
            setConnectionState((prev) => (prev === 'ended' ? 'ended' : 'connected'));
            const audioEl = remoteAudioElementsMapRef.current.get(remotePeerId);
            if (audioEl) {
              audioEl.muted = false;
              audioEl.play().catch(() => {});
            }
          }
        } else if (state === 'disconnected') {
          setConnectionState((prev) => (prev === 'ended' ? 'ended' : 'reconnecting'));
        } else if (state === 'failed') {
          // Give cellular/CGNAT networks a 7s grace window for ICE restart instead of destroying pc immediately
          setConnectionState((prev) => (prev === 'ended' ? 'ended' : 'reconnecting'));
          if (!iceRestartAttemptedRef.current.get(remotePeerId)) {
            iceRestartAttemptedRef.current.set(remotePeerId, true);
            try {
              if (typeof pc.restartIce === 'function') {
                pc.restartIce();
              }
              if (pc.signalingState === 'stable' && !makingOfferRef.current.get(remotePeerId)) {
                makingOfferRef.current.set(remotePeerId, true);
                pc.createOffer({ iceRestart: true })
                  .then(async (offer) => {
                    await pc.setLocalDescription(offer);
                    emitWebRtcSignal({
                      type: 'webrtc_offer',
                      targetPeerId: remotePeerId,
                      sdp: offer,
                    });
                  })
                  .catch(() => {})
                  .finally(() => {
                    makingOfferRef.current.set(remotePeerId, false);
                  });
              }
            } catch {}
          }
          if (!pendingCleanupTimer) {
            const timerId = window.setTimeout(() => {
              if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
                cleanupFailedPeer();
              } else {
                failedCleanupTimersRef.current.delete(remotePeerId);
              }
            }, 7000);
            failedCleanupTimersRef.current.set(remotePeerId, timerId);
          }
        } else if (state === 'closed') {
          if (pendingCleanupTimer) {
            window.clearTimeout(pendingCleanupTimer);
          }
          cleanupFailedPeer();
        }
      };

      return pc;
    },
    [emitWebRtcSignal]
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

          if (makingOfferRef.current.get(peerId)) return;
          await rtcConfigReadyPromiseRef.current.catch(() => {});
          if (makingOfferRef.current.get(peerId)) return;
          const pc = getOrCreatePeerConnection(peerId, joinedName, joinedCity);
          const isPrimaryInitiator = localPeerIdRef.current > peerId;

          // Only the primary initiator immediately sends the offer to avoid glare collision
          if (isPrimaryInitiator && pc.signalingState === 'stable' && !makingOfferRef.current.get(peerId)) {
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

          await rtcConfigReadyPromiseRef.current.catch(() => {});
          const pc = getOrCreatePeerConnection(peerId, joinedName, joinedCity, true);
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

          // Ensure active local camera and microphone tracks attach to the negotiated (mid !== null) transceivers
          const activeStream = localStreamRef.current;
          const camTrack = activeStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
          const micTrack = activeStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
          const rawTrs = typeof pc.getTransceivers === 'function' ? pc.getTransceivers() : [];
          const hasNegotiatedTrs = rawTrs.some((tr) => tr.mid !== null);
          if (hasNegotiatedTrs) {
            rawTrs.forEach((tr) => {
              if (tr.mid === null && typeof (tr as any).stop === 'function') {
                try {
                  (tr as any).stop();
                } catch {}
              }
            });
          }
          const activeTrs = rawTrs.filter((tr) => !(tr as any).stopped);
          const trs = [
            ...activeTrs.filter((tr) => tr.mid !== null),
            ...activeTrs.filter((tr) => tr.mid === null),
          ];
          const audTr = trs.find((tr) => tr.sender.track?.kind === 'audio' || tr.receiver.track?.kind === 'audio');
          const vidTrs = trs.filter((tr) => tr.sender.track?.kind === 'video' || tr.receiver.track?.kind === 'video');
          const camTr = vidTrs[0];

          if (micTrack && audTr?.sender) {
            await audTr.sender.replaceTrack(micTrack).catch(() => {});
            if (activeStream && typeof (audTr.sender as any).setStreams === 'function') {
              try {
                (audTr.sender as any).setStreams(activeStream);
              } catch {}
            }
            audTr.direction = 'sendrecv';
          }
          if (camTrack && camTr?.sender) {
            await camTr.sender.replaceTrack(camTrack).catch(() => {});
            if (activeStream && typeof (camTr.sender as any).setStreams === 'function') {
              try {
                (camTr.sender as any).setStreams(activeStream);
              } catch {}
            }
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
          const pendingTimer = failedCleanupTimersRef.current.get(peerId);
          if (pendingTimer) {
            window.clearTimeout(pendingTimer);
            failedCleanupTimersRef.current.delete(peerId);
          }
          const pc = peerConnectionsMapRef.current.get(peerId);
          if (pc) {
            try {
              pc.close();
            } catch {}
            peerConnectionsMapRef.current.delete(peerId);
          }
          remotePeerMediaStreamsMapRef.current.delete(peerId);
          remotePeerScreenStreamsMapRef.current.delete(peerId);
          remotePeerTracksMapRef.current.delete(peerId);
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
            if (makingOfferRef.current.get(presence.peerId)) return;
            await rtcConfigReadyPromiseRef.current.catch(() => {});
            if (makingOfferRef.current.get(presence.peerId)) return;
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
            if (pc.signalingState === 'stable' && !makingOfferRef.current.get(presence.peerId)) {
              makingOfferRef.current.set(presence.peerId, true);
              try {
                // Ensure senders are synced with current local tracks before generating offer
                const activeStream = localStreamRef.current;
                const camTrack = activeStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
                const micTrack = activeStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
                const rawTrs = typeof pc.getTransceivers === 'function' ? pc.getTransceivers() : [];
                const activeTrs = rawTrs.filter((tr) => !(tr as any).stopped);
                const trs = [
                  ...activeTrs.filter((tr) => tr.mid !== null),
                  ...activeTrs.filter((tr) => tr.mid === null),
                ];
                const audTr = trs.find((tr) => tr.sender.track?.kind === 'audio' || tr.receiver.track?.kind === 'audio');
                const vidTrs = trs.filter((tr) => tr.sender.track?.kind === 'video' || tr.receiver.track?.kind === 'video');
                const camTr = vidTrs[0];

                if (micTrack && audTr?.sender) {
                  await audTr.sender.replaceTrack(micTrack).catch(() => {});
                  if (activeStream && typeof (audTr.sender as any).setStreams === 'function') {
                    try {
                      (audTr.sender as any).setStreams(activeStream);
                    } catch {}
                  }
                  audTr.direction = 'sendrecv';
                }
                if (camTrack && camTr?.sender) {
                  await camTr.sender.replaceTrack(camTrack).catch(() => {});
                  if (activeStream && typeof (camTr.sender as any).setStreams === 'function') {
                    try {
                      (camTr.sender as any).setStreams(activeStream);
                    } catch {}
                  }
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
    if (!hasCompletedMeetingRegistration) return;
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
            }
            if (report.type === 'inbound-rtp' && typeof report.packetsReceived === 'number') {
              packetsReceived += report.packetsReceived;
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

      setNetworkStats((prev) => {
        const nextStatus = isLoopbackCallActive
          ? 'loopback_test'
          : isWebRtcConnected
            ? 'connected_p2p'
            : meeting.isTxovaMode
              ? 'low_data_txova'
              : 'ready';
        const nextVideoRes = meeting.isTxovaMode ? '320x180' : '640x360';
        const nextActivePeers = attendanceList.length;

        if (
          prev.status === nextStatus &&
          prev.videoResolution === nextVideoRes &&
          prev.activePeersCount === nextActivePeers &&
          prev.rttMs === liveRtt &&
          packetsSent === 0 &&
          packetsReceived === 0
        ) {
          return prev;
        }

        return {
          status: nextStatus,
          rttMs: liveRtt,
          downlinkMbps: baseDownlink,
          effectiveType,
          packetsSent: packetsSent || prev.packetsSent,
          packetsReceived: packetsReceived || prev.packetsReceived,
          videoResolution: nextVideoRes,
          activePeersCount: nextActivePeers,
        };
      });
    }, 6000);

    return () => window.clearInterval(interval);
  }, [
    hasCompletedMeetingRegistration,
    isWebRtcConnected,
    isLoopbackCallActive,
    meeting.isTxovaMode,
    localStream,
    attendanceList.length,
  ]);

  // =========================================================================
  // 5. REAL SPEECH RECOGNITION & WEBRTC TRACK TRANSCRIPTION -> AUTO-ACTA
  // =========================================================================
  const handleAddTranscriptSegment = useCallback(
    (
      spokenText: string,
      options?: {
        speakerName?: string;
        participantUid?: string;
        startTime?: string;
        endTime?: string;
        confidence?: number | null;
      }
    ) => {
      const cleaned = spokenText.trim();
      if (!cleaned) return;

      const nowTime = new Date().toLocaleTimeString('pt-MZ', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const speaker = (options?.speakerName || localUserName || 'Participante').trim();
      const partUid = options?.participantUid || actorUserIdRef.current || '';
      const startTs = options?.startTime || nowTime;
      const endTs = options?.endTime || nowTime;
      const translated = translateTranscriptPtToEn(cleaned);

      const deterministicId = buildIdempotentTranscriptSegmentId({
        meetingId: meeting.roomCode,
        participantUid: partUid,
        speakerName: speaker,
        startTime: startTs,
        text: cleaned,
      });

      const newSeg: MeetingTranscriptSegment = {
        id: deterministicId,
        meetingId: meeting.roomCode,
        participantUid: partUid,
        speakerName: speaker,
        startTime: startTs,
        endTime: endTs,
        text: cleaned,
        originalText: cleaned,
        translatedText: translated,
        timestamp: startTs,
        language: aiTranscriptionLanguage,
        confidence: options?.confidence ?? 0.94,
        correctionStatus: 'original',
        addedToMinutes: true,
      };

      setLiveTranslatedSubtitle(translated);

      setMeeting((prev) => {
        const nextSegments = mergeAndDeduplicateTranscriptSegments(prev.transcriptSegments, [
          newSeg,
        ]);
        const { updatedMinute } = generateSmartSummaryAndDecisions({
          minute: prev.minute,
          chatMessages: prev.chatMessages,
          transcriptSegments: nextSegments,
        });
        saveTranscriptSegmentToFirestore({
          meetingId: prev.roomCode,
          roomCode: prev.roomCode,
          title: prev.title,
          language: aiTranscriptionLanguage,
          activatedByUid: actorUserIdRef.current,
          activatedByName: localUserName || 'Anfitrião',
          segment: newSeg,
          totalSegmentsCount: nextSegments.length,
        }).catch(() => {});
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
    [localUserName, meeting.roomCode, aiTranscriptionLanguage]
  );

  const handleCorrectTranscriptSegment = useCallback(
    (segmentId: string, correctedText: string) => {
      const cleaned = correctedText.trim();
      if (!segmentId || !cleaned) return;
      const nowStr = new Date().toLocaleTimeString('pt-MZ', {
        hour: '2-digit',
        minute: '2-digit',
      });

      setMeeting((prev) => {
        const nextSegments = prev.transcriptSegments.map((seg) =>
          seg.id === segmentId
            ? {
                ...seg,
                text: cleaned,
                translatedText: translateTranscriptPtToEn(cleaned),
                correctionStatus: 'corrected' as const,
                correctedBy: localUserName || 'Participante',
                correctedAt: nowStr,
              }
            : seg
        );
        const correctedSeg = nextSegments.find((s) => s.id === segmentId);
        if (correctedSeg) {
          saveTranscriptSegmentToFirestore({
            meetingId: prev.roomCode,
            roomCode: prev.roomCode,
            title: prev.title,
            language: aiTranscriptionLanguage,
            activatedByUid: actorUserIdRef.current,
            activatedByName: localUserName || 'Participante',
            segment: correctedSeg,
            totalSegmentsCount: nextSegments.length,
          }).catch(() => {});
        }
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
      pushSubtleNotification('Intervenção corrigida na transcrição.');
    },
    [localUserName, aiTranscriptionLanguage]
  );

  // Synchronize AI Transcription state & participant notifications across the meeting room
  useEffect(() => {
    if (!meeting.roomCode) return;
    const unsub = subscribeToMeetingAiSettingsInFirestore(meeting.roomCode, (settings) => {
      setIsAiTranscriptionActive((prevActive) => {
        if (!prevActive && settings.transcriptionActive) {
          pushSubtleNotification(
            `Transcrição de voz iniciada por ${settings.activatedByName || 'Anfitrião'}.`
          );
        } else if (prevActive && !settings.transcriptionActive) {
          pushSubtleNotification('Transcrição de voz encerrada.');
        }
        return Boolean(settings.transcriptionActive);
      });
      setIsAiTranscriptionPaused(Boolean(settings.transcriptionPaused));
      if (settings.language) setAiTranscriptionLanguage(settings.language);
      if (settings.consentConfirmed) setAiConsentConfirmed(true);
    });
    return () => unsub();
  }, [meeting.roomCode]);

  const handleStartAiTranscription = useCallback(() => {
    if (!canControlSessionLifecycle) {
      pushSubtleNotification('Apenas o anfitrião pode ativar a transcrição da reunião.');
      return;
    }
    if (!aiConsentConfirmed) {
      pushSubtleNotification('Confirme o consentimento dos participantes antes de iniciar.');
      return;
    }
    setIsAiTranscriptionActive(true);
    setIsAiTranscriptionPaused(false);
    saveMeetingAiSettingsToFirestore({
      meetingId: meeting.roomCode,
      transcriptionActive: true,
      transcriptionPaused: false,
      activatedByUid: actorUserIdRef.current,
      activatedByName: localUserName || 'Anfitrião',
      language: aiTranscriptionLanguage,
      consentConfirmed: true,
      startedAt: new Date().toISOString(),
    }).catch(() => {});
    pushSubtleNotification('Transcrição de voz ativa para todos os participantes.');
  }, [canControlSessionLifecycle, aiConsentConfirmed, meeting.roomCode, localUserName, aiTranscriptionLanguage]);

  const handlePauseResumeAiTranscription = useCallback(() => {
    if (!canControlSessionLifecycle) return;
    setIsAiTranscriptionPaused((prev) => {
      const nextPaused = !prev;
      saveMeetingAiSettingsToFirestore({
        meetingId: meeting.roomCode,
        transcriptionActive: true,
        transcriptionPaused: nextPaused,
        activatedByUid: actorUserIdRef.current,
        activatedByName: localUserName || 'Anfitrião',
        language: aiTranscriptionLanguage,
        consentConfirmed: true,
      }).catch(() => {});
      pushSubtleNotification(
        nextPaused ? 'Transcrição de voz em pausa.' : 'Transcrição de voz retomada.'
      );
      return nextPaused;
    });
  }, [canControlSessionLifecycle, meeting.roomCode, localUserName, aiTranscriptionLanguage]);

  const handleStopAiTranscription = useCallback(() => {
    if (!canControlSessionLifecycle) return;
    setIsAiTranscriptionActive(false);
    setIsAiTranscriptionPaused(false);
    saveMeetingAiSettingsToFirestore({
      meetingId: meeting.roomCode,
      transcriptionActive: false,
      transcriptionPaused: false,
      activatedByUid: actorUserIdRef.current,
      activatedByName: localUserName || 'Anfitrião',
      language: aiTranscriptionLanguage,
      consentConfirmed: aiConsentConfirmed,
      stoppedAt: new Date().toISOString(),
    }).catch(() => {});
    pushSubtleNotification('Transcrição de voz parada.');
  }, [canControlSessionLifecycle, meeting.roomCode, localUserName, aiTranscriptionLanguage, aiConsentConfirmed]);

  // Real WebRTC Audio Track Chunk Capture -> Server Gemini 3.5 Transcribe (without duplicate getUserMedia)
  useEffect(() => {
    const shouldTranscribeAudio =
      (isAiTranscriptionActive && !isAiTranscriptionPaused) || isTranslating;
    if (!shouldTranscribeAudio || typeof MediaRecorder === 'undefined') return;

    const activeRecorders: MediaRecorder[] = [];
    const startRecorderForParticipantTrack = (
      track: MediaStreamTrack,
      speakerName: string,
      participantUid: string
    ) => {
      if (!track || track.readyState !== 'live' || !track.enabled) return;
      try {
        const clonedTrack = track.clone ? track.clone() : track;
        const singleAudioStream = new MediaStream([clonedTrack]);
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
        const recorder = mimeType
          ? new MediaRecorder(singleAudioStream, { mimeType })
          : new MediaRecorder(singleAudioStream);

        let chunkStartTime = new Date().toLocaleTimeString('pt-MZ', {
          hour: '2-digit',
          minute: '2-digit',
        });

        recorder.ondataavailable = async (evt) => {
          const chunkEndTime = new Date().toLocaleTimeString('pt-MZ', {
            hour: '2-digit',
            minute: '2-digit',
          });
          const prevStart = chunkStartTime;
          chunkStartTime = chunkEndTime;

          if (!evt.data || evt.data.size < 1200) return;
          const result = await transcribeAudioChunkViaServer({
            audioBlob: evt.data,
            speakerName,
            participantUid,
            meetingId: meeting.roomCode,
            startTime: prevStart,
            endTime: chunkEndTime,
            language: aiTranscriptionLanguage,
          });
          if (result.text && result.text.trim()) {
            handleAddTranscriptSegment(result.text.trim(), {
              speakerName,
              participantUid,
              startTime: prevStart,
              endTime: chunkEndTime,
              confidence: result.confidence,
            });
          }
        };

        recorder.start(6000);
        activeRecorders.push(recorder);
      } catch {
        // Ignore if browser restricts MediaRecorder on stream
      }
    };

    // 1. Local participant microphone track from existing WebRTC localStream
    if (localStream && !isMicMuted) {
      const localAudioTrack = localStream
        .getAudioTracks()
        .find((t) => t.readyState === 'live' && t.enabled);
      if (localAudioTrack) {
        startRecorderForParticipantTrack(
          localAudioTrack,
          localUserName || 'Participante',
          actorUserIdRef.current
        );
      }
    }

    // 2. Individual remote participant WebRTC audio tracks (when host is capturing room transcription)
    if (canControlSessionLifecycle && remotePeerStreams.length > 0) {
      for (const peerEntry of remotePeerStreams) {
        const peerAudioTrack = peerEntry.stream
          ?.getAudioTracks()
          ?.find((t) => t.readyState === 'live' && t.enabled);
        if (peerAudioTrack) {
          startRecorderForParticipantTrack(
            peerAudioTrack,
            peerEntry.name || 'Participante',
            peerEntry.peerId
          );
        }
      }
    }

    return () => {
      activeRecorders.forEach((rec) => {
        try {
          if (rec.state !== 'inactive') rec.stop();
        } catch {}
      });
    };
  }, [
    isAiTranscriptionActive,
    isAiTranscriptionPaused,
    isTranslating,
    localStream,
    isMicMuted,
    localUserName,
    canControlSessionLifecycle,
    remotePeerStreams,
    meeting.roomCode,
    aiTranscriptionLanguage,
    handleAddTranscriptSegment,
  ]);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    const shouldRunSpeechRecognition =
      Boolean(SpeechRecognition) &&
      (isTranslating || (isAiTranscriptionActive && !isAiTranscriptionPaused));

    if (shouldRunSpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = aiTranscriptionLanguage === 'en' ? 'en-US' : 'pt-PT';

        recognition.onresult = (event: any) => {
          let interimText = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcriptPiece = event.results[i][0].transcript;
            const confidence =
              typeof event.results[i][0].confidence === 'number'
                ? event.results[i][0].confidence
                : 0.92;
            if (event.results[i].isFinal) {
              handleAddTranscriptSegment(transcriptPiece, {
                speakerName: localUserName || 'Participante',
                participantUid: actorUserIdRef.current,
                confidence,
              });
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
  }, [
    isTranslating,
    isAiTranscriptionActive,
    isAiTranscriptionPaused,
    aiTranscriptionLanguage,
    localUserName,
    handleAddTranscriptSegment,
  ]);

  // =========================================================================
  // 5B. REAL PERSISTED MEETING ELAPSED TIMER (Calculated from startedAt / endedAt)
  // =========================================================================
  useEffect(() => {
    if (!hasCompletedMeetingRegistration) return;
    const updateClockAndTimer = () => {
      const nextElapsed = calculateMeetingElapsedSeconds(startedAtMs, endedAtMs, Date.now());
      setElapsedSeconds((prev) => (prev !== nextElapsed ? nextElapsed : prev));
      const nextTimeStr = new Date().toLocaleTimeString('pt-MZ', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setCurrentTimeStr((prev) => (prev !== nextTimeStr ? nextTimeStr : prev));
    };

    updateClockAndTimer();
    if (meetingStatus === 'ended') return;
    const timer = window.setInterval(updateClockAndTimer, 1000);
    return () => window.clearInterval(timer);
  }, [hasCompletedMeetingRegistration, startedAtMs, endedAtMs, meetingStatus]);

  const formattedMeetingTimer = formatMeetingElapsedClock(elapsedSeconds, meetingStatus);

  const handleStartMeetingByHost = async () => {
    if (!canControlSessionLifecycle) return;
    const nowMs = Date.now();
    setStartedAtMs((prev) => prev ?? nowMs);
    setEndedAtMs(null);
    setMeetingStatus('active');
    setConnectionState('connected');
    await startMeetingRoomByHostInFirestore({
      roomCode: meeting.roomCode,
      actorUserId: actorUserIdRef.current,
    });
    pushSubtleNotification(`Reunião iniciada (${selectedUserRole}).`);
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

  // Full cleanup of media tracks, peer connections, and presence ONLY on leave or true unmount
  const cleanupMeetingResources = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      screenStreamRef.current = null;
    }
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.close();
      } catch {}
      peerConnectionRef.current = null;
    }
    failedCleanupTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    failedCleanupTimersRef.current.clear();
    peerConnectionsMapRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {}
    });
    peerConnectionsMapRef.current.clear();
    remotePeerMediaStreamsMapRef.current.clear();
    remotePeerScreenStreamsMapRef.current.clear();

    emitWebRtcSignalRef.current({ type: 'peer_leave' });
    removeParticipantPresenceFromFirestore(roomCodeRef.current, localPeerIdRef.current).catch(
      () => {}
    );
  }, []);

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
      const isInAppWebView =
        typeof navigator !== 'undefined' &&
        /WhatsApp|FBAN|FBAV|Instagram|Line|MicroMessenger/i.test(navigator.userAgent || '');
      const msg =
        typeof window !== 'undefined' && window.isSecureContext === false
          ? mapMediaDeviceErrorToPortuguese(new Error('insecure'), 'microphone')
          : isInAppWebView
            ? 'Abra este link no navegador Chrome ou Safari para usar a câmara e o microfone.'
            : 'Não foi encontrado um microfone disponível.';
      pushSubtleNotification(msg);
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
    setIsLocalPipVisible(true);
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
    syncUserMeetingAvatarToFirestore(actorUserIdRef.current, photoDataUrl).catch(() => {});
  };

  const handleToggleDocumentStatus = (
    docKey: 'acta' | 'declaracao' | 'requerimento' | 'juramentada'
  ) => {
    if (!activeRoleCapabilities.canManageMinutesAndDocs) {
      pushSubtleNotification(
        'Apenas o Moderador, Co-moderador ou Secretário pode validar documentos oficiais.'
      );
      return;
    }
    setDocumentStatuses((prev) => {
      const next = {
        ...prev,
        [docKey]: prev[docKey] === 'Validado' ? ('Em revisão' as const) : ('Validado' as const),
      };
      syncMeetingSessionToFirestore({
        roomCode: meeting.roomCode,
        documentStatuses: next,
      }).catch(() => {});
      return next;
    });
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
      senderRole: activeRoleCapabilities.systemRole,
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

  const handleDeleteChatMessage = (messageId: string) => {
    setMeeting((prev) => {
      const nextChat = prev.chatMessages.filter((m) => m.id !== messageId);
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

  const handleGenerateStructuredSummary = async () => {
    const summary = await generateMeetingStructuredSummary({
      meetingId: meeting.roomCode,
      title: meeting.minute.title || meeting.title,
      objective: meeting.minute.agendaObjective,
      segments: meeting.transcriptSegments,
    });
    const { updatedMinute } = generateSmartSummaryAndDecisions({
      minute: {
        ...meeting.minute,
        structuredSummary: summary,
      },
      chatMessages: meeting.chatMessages,
      transcriptSegments: meeting.transcriptSegments,
    });
    handleUpdateMinute({
      ...updatedMinute,
      structuredSummary: summary,
    });
    pushSubtleNotification('Resumo estruturado da reunião atualizado.');
  };

  const handleExtractDecisionsAndTasks = async () => {
    const { traceableDecisions, actionItems } = await extractTraceableDecisionsAndActionItems({
      meetingId: meeting.roomCode,
      segments: meeting.transcriptSegments,
    });
    const confirmedTexts = new Set(meeting.minute.decisions.map((d) => d.text.trim().toLowerCase()));
    const additionalDecisions = traceableDecisions
      .filter((d) => d.kind === 'confirmed' && !confirmedTexts.has(d.text.trim().toLowerCase()))
      .map((d) => ({
        id: `dec_${d.id}`,
        text: d.text,
        category: 'Deliberação Confirmada',
        timestamp: d.timestamp,
        source: 'voice_ai' as const,
        authorName: d.speakerName,
      }));

    handleUpdateMinute({
      ...meeting.minute,
      traceableDecisions,
      actionItems,
      decisions: [...meeting.minute.decisions, ...additionalDecisions],
    });
    pushSubtleNotification('Decisões e tarefas extraídas da transcrição.');
  };

  const handleGenerateFormalMinutesWithTemplate = async (
    templateId: MeetingMinutesTemplateId
  ) => {
    const presentNames = attendanceList.map((a) => a.name).filter(Boolean);
    const formal = await generateFormalMeetingMinutesDraft({
      meetingId: meeting.roomCode,
      templateId,
      minute: meeting.minute,
      segments: meeting.transcriptSegments,
      presentParticipants: presentNames,
      summary: meeting.minute.structuredSummary,
      traceableDecisions: meeting.minute.traceableDecisions,
      actionItems: meeting.minute.actionItems,
    });

    handleUpdateMinute({
      ...meeting.minute,
      templateId,
      minuteStatus: 'draft',
      title: formal.title,
      presentParticipants: formal.presentParticipants,
      agendaItems: formal.agendaItems,
      discussionByTopic: formal.discussionByTopic,
      assignedTasksSummary: formal.assignedTasksSummary,
      closingFormula: formal.closingAndApproval,
    });
    pushSubtleNotification('Rascunho da Acta preenchido para revisão.');
  };

  const handlePrefillContractFromDecisions = () => {
    const prefill = buildContractPrefillFromConfirmedDecisions({
      minute: meeting.minute,
      traceableDecisions: meeting.minute.traceableDecisions || [],
      actionItems: meeting.minute.actionItems || [],
    });
    if (prefill.serviceScopeDraft) {
      setDocBodyText(prefill.serviceScopeDraft);
    }
    setIsPaymentModalOpen(true);
    pushSubtleNotification(
      'Minuta de acordo preenchida com as decisões confirmadas. Reveja antes de confirmar.'
    );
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

    const roleCaps = getMeetingRoleCapabilities(selectedUserRole);
    const updatedAttendees: MeetingAttendanceEntry[] = attendanceList.map((item, idx) =>
      item.id === localPeerIdRef.current || item.id === 'att_local' || idx === 0
        ? {
            ...item,
            id: localPeerIdRef.current,
            name: localUserName.trim() || 'Participante',
            location: localUserCity.trim() || 'Maputo',
            role: selectedUserRole,
          }
        : item
    );
    setAttendanceList(updatedAttendees);

    setMeeting((prev) => {
      const nextMinute: MeetingMinuteData = {
        ...prev.minute,
        moderatorName:
          selectedUserRole === 'Moderador'
            ? localUserName.trim() || prev.minute.moderatorName
            : prev.minute.moderatorName,
        moderatorRole:
          selectedUserRole === 'Moderador'
            ? 'Moderador da Sessão'
            : selectedUserRole === 'Co-moderador 1' || selectedUserRole === 'Co-moderador 2'
              ? `${selectedUserRole} da Sessão`
              : prev.minute.moderatorRole,
        secretaryName:
          selectedUserRole === 'Secretário'
            ? localUserName.trim() || prev.minute.secretaryName
            : prev.minute.secretaryName,
      };

      syncMeetingSessionToFirestore({
        roomCode: cleanedCode,
        attendees: updatedAttendees,
        minute: nextMinute,
      }).catch(() => {});

      return {
        ...prev,
        roomCode: cleanedCode,
        minute: nextMinute,
        participants: prev.participants.map((p) =>
          p.id === 'part_local'
            ? {
                ...p,
                name: localUserName.trim() || 'Participante',
                role: roleCaps.systemRole,
                profileRole: selectedUserRole,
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
      };
    });

    saveCachedRoomSession(cleanedCode, {
      localUserName: localUserName.trim() || 'Participante',
      localUserCity: localUserCity.trim() || 'Maputo',
      selectedUserRole,
    });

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
    pushSubtleNotification(`Perfil sincronizado: ${selectedUserRole} (${roleCaps.functionTitle}).`);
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

    const joinedRoleCaps = getMeetingRoleCapabilities(regData.profileRole);

    const updatedAttendees: MeetingAttendanceEntry[] = attendanceList.map((item, idx) =>
      item.id === localPeerIdRef.current || item.id === 'att_local' || idx === 0
        ? {
            ...item,
            id: localPeerIdRef.current,
            name: fullName,
            location: selectedCity,
            joinedAt: joinTimestamp,
            role: regData.profileRole,
          }
        : item
    );
    setAttendanceList(updatedAttendees);

    const isJoiningAsHost =
      (regData.profileRole === 'Moderador' ||
        regData.profileRole === 'Co-moderador 1' ||
        regData.profileRole === 'Co-moderador 2') &&
      inviteMeta.mode !== 'quick_join';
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
          regData.profileRole === 'Moderador'
            ? fullName
            : (regData.profileRole === 'Co-moderador 1' ||
                regData.profileRole === 'Co-moderador 2') &&
              !prev.minute.moderatorName
            ? fullName
            : prev.minute.moderatorName,
        moderatorRole:
          regData.profileRole === 'Moderador'
            ? 'Moderador da Sessão'
            : regData.profileRole === 'Co-moderador 1' || regData.profileRole === 'Co-moderador 2'
              ? `${regData.profileRole} da Sessão`
              : prev.minute.moderatorRole,
        secretaryName:
          regData.profileRole === 'Secretário' ? fullName : prev.minute.secretaryName,
        secretaryRole:
          regData.profileRole === 'Secretário'
            ? 'Secretário(a) da Sessão'
            : prev.minute.secretaryRole,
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
        participants: prev.participants.map((p) =>
          p.id === 'part_local'
            ? {
                ...p,
                name: fullName,
                role: joinedRoleCaps.systemRole,
                profileRole: regData.profileRole,
                location: selectedCity,
              }
            : p
        ),
      };
    });

    if (joinedRoleCaps.defaultToolTab) {
      setActiveContextualPanel(joinedRoleCaps.defaultToolTab);
    }

    setHasCompletedMeetingRegistration(true);
    pushSubtleNotification(
      `Sessão iniciada por ${fullName} como ${regData.profileRole} (${joinedRoleCaps.functionTitle}).`,
      false
    );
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
        profileRole?: MeetingUserProfileRole;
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

    // 1. Process active live WebRTC streams (must check !t.muted because receiver tracks start live+enabled even when camera/mic is off)
    for (const s of remotePeerStreams) {
      if (isLocal(s.peerId, undefined, s.name)) continue;
      const sNameNorm = (s.name || '').trim().toLowerCase();
      const personKey = sNameNorm || `peer_${s.peerId}`;
      const hasLiveVideo = Boolean(
        s.stream &&
          s.stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled && !t.muted)
      );
      const hasLiveAudio = Boolean(
        s.stream &&
          s.stream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled && !t.muted)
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
          activeStream
            .getVideoTracks()
            .some((t) => t.readyState === 'live' && t.enabled && !t.muted)
      );
      const streamHasLiveAudio = Boolean(
        activeStream &&
          activeStream
            .getAudioTracks()
            .some((t) => t.readyState === 'live' && t.enabled && !t.muted)
      );

      const fallbackRole: MeetingUserProfileRole =
        p.profileRole ||
        (p.role === 'moderator'
          ? 'Moderador'
          : p.role === 'secretary'
            ? 'Secretário'
            : 'Participante');

      const resolvedCard = {
        peerId: existing?.peerId || matchingStreamEntry?.peerId || p.peerId,
        name: p.name || existing?.name || 'Participante',
        location: p.location || existing?.location || 'Moçambique',
        profileRole: fallbackRole,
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
          profileRole: att.role || 'Participante',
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
      profileRole?: MeetingUserProfileRole;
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
        selectedRoleProp={selectedUserRole}
        onChangeSelectedRole={(role) => setSelectedUserRole(role)}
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
      <header className="relative z-40 px-2 sm:px-5 py-1.5 sm:py-2 bg-[#0B1220] border-b border-white/10 shrink-0">
        <div className="flex items-center justify-between gap-1 sm:gap-2 max-w-5xl mx-auto w-full min-w-0">
          {/* Left: Faithful MozFácil Meeting Logo */}
          <button
            type="button"
            onClick={handleLeaveMeetingAndBack}
            className="flex items-center gap-1.5 sm:gap-2 pr-1.5 sm:pr-2.5 border-r border-white/15 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            title="Voltar ao MozFácil"
          >
            <div className="w-8 h-7 sm:w-10 sm:h-8 rounded-lg sm:rounded-xl bg-white px-1 py-0.5 flex items-center justify-center shadow-md border border-white/80">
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
          <div className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-white/5 border border-white/10 shrink-0">
            <span
              className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0 ${
                isRecording
                  ? 'bg-red-500 animate-ping'
                  : meetingStatus === 'ended'
                    ? 'bg-red-500'
                    : connectionState === 'reconnecting' || meetingStatus === 'waiting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-emerald-400'
              }`}
            />
            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#F97316] shrink-0" />
            <span
              className="text-[11px] sm:text-sm font-bold font-mono text-white tracking-tight tabular-nums"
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
            {meetingStatus === 'waiting' && canControlSessionLifecycle && (
              <button
                type="button"
                onClick={handleStartMeetingByHost}
                className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#EA580C] hover:bg-[#D9460F] text-[10px] font-bold text-white cursor-pointer"
              >
                Iniciar
              </button>
            )}
            <span className="hidden sm:inline text-[11px] text-slate-400 border-l border-white/15 pl-2">
              {currentTimeStr}
            </span>
            {isAiTranscriptionActive && (
              <button
                type="button"
                onClick={() => {
                  setAssistantInitialSection('transcricao');
                  setBoardOverlay('acta');
                }}
                title="Transcrição de voz ativa na reunião"
                className="ml-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[9.5px] sm:text-[10.5px] font-extrabold text-emerald-300 flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Mic className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-400 animate-pulse" />
                <span className="hidden md:inline">
                  {isAiTranscriptionPaused ? 'Transcrição em pausa' : 'Transcrição ativa'}
                </span>
              </button>
            )}
          </div>

          {/* Right: Synchronized User Profile Badge, Participant Counter, Invite Action, Notification Bell, and Three-Dot Dropdown */}
          <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0">
            {/* Synchronized User Profile Role Badge */}
            <button
              type="button"
              onClick={() => setIsRoomLobbyOpen(true)}
              className="px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-full bg-[#EA580C]/20 hover:bg-[#EA580C]/30 border border-[#F97316]/50 flex items-center gap-1 text-[10px] sm:text-xs font-extrabold text-amber-200 transition-colors cursor-pointer min-w-0 max-w-[74px] sm:max-w-none"
              title={`Perfil ativo: ${selectedUserRole} — ${activeRoleCapabilities.functionTitle}`}
            >
              <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#F97316] shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">{selectedUserRole}</span>
              <span className="md:hidden truncate">
                {selectedUserRole === 'Moderador'
                  ? 'Mod.'
                  : selectedUserRole === 'Participante'
                    ? 'Part.'
                    : selectedUserRole === 'Secretário'
                      ? 'Sec.'
                      : activeRoleCapabilities.shortLabel}
              </span>
            </button>

            {/* Participant Counter */}
            <button
              type="button"
              onClick={() =>
                setActiveContextualPanel((prev) =>
                  prev === 'calendario' ? null : 'calendario'
                )
              }
              className="px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 flex items-center gap-1 text-[11px] sm:text-xs font-bold text-white transition-colors cursor-pointer shrink-0 tabular-nums"
              title="Participantes e Lista de Presença"
            >
              <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#F97316] shrink-0" />
              <span>{totalActiveParticipantsCount}</span>
            </button>

            {/* Invite Participant Button */}
            <button
              type="button"
              onClick={() => setIsRoomLobbyOpen(true)}
              className="w-7 h-7 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 rounded-full bg-[#1E3A8A] hover:bg-[#1D4ED8] border border-blue-400/30 flex items-center justify-center gap-1.5 text-xs font-bold text-white transition-colors cursor-pointer shrink-0"
              title="Convidar participante"
              aria-label="Convidar participante"
            >
              <UserPlus className="w-3.5 h-3.5 text-orange-300 shrink-0" />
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
              className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
              title="Notificações da reunião"
              aria-label="Notificações da reunião"
            >
              <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {notificationHistory.length > 0 && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#F97316]" />
              )}
            </button>

            {/* Three-Dot Menu (Downward Compact Dropdown) */}
            <div ref={threeDotMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsThreeDotMenuOpen((prev) => !prev)}
                aria-expanded={isThreeDotMenuOpen}
                aria-label="Mais opções da reunião"
                className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
                title="Mais opções"
              >
                <MoreVertical className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F97316]" />
              </button>

              {isThreeDotMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-[#111927] border border-white/15 shadow-2xl py-1.5 z-50 text-xs font-semibold text-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setIsThreeDotMenuOpen(false);
                      setIsRoomLobbyOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#F97316]" />
                    <span>Definições da Sala</span>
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
        <div className="fixed bottom-20 right-3 z-40 px-3.5 py-2 rounded-xl bg-[#111927] text-white text-xs font-medium shadow-xl flex items-center gap-2 border border-white/15 max-w-xs">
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
      {/* 2. MAIN WORKSPACE (Interlocutor / Quadro Main Stage + Top-Right PiP)  */}
      {/* ===================================================================== */}
      <main className="relative flex-1 min-h-0 px-3 sm:px-5 py-2 flex flex-col justify-between gap-2 max-w-5xl mx-auto w-full overflow-hidden">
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
        {/* TELA PRINCIPAL (INTERLOCUTOR OU QUADRO DE AULA) + PIP SUPERIOR    */}
        {/* ----------------------------------------------------------------- */}
        <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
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
            const isQuadroOrStageActive = Boolean(
              boardOverlay !== 'none' ||
                isAnyScreenSharingActive ||
                meeting.presentationMode === 'screenshare' ||
                meeting.slides.length > 0 ||
                meeting.presentationMode === 'camera'
            );

            // Resolve which remote participant is currently highlighted in the Main Stage (Google Meet Mobile Spotlight)
            const effectiveFocusedPeerId =
              focusedPeerId === '__local__'
                ? '__local__'
                : remoteParticipantCards.some((p) => p.peerId === focusedPeerId)
                  ? focusedPeerId
                  : remoteParticipantCards[0]?.peerId || null;

            const isLocalOnMainStage =
              !isQuadroOrStageActive &&
              !isGridViewMode &&
              effectiveFocusedPeerId === '__local__' &&
              remoteParticipantCards.length > 0;

            const pipHeight = Math.round(pipWidth * (4 / 3));
            const isLargePip = pipWidth >= 156;

            return (
              <div
                ref={stageContainerRef}
                className="relative flex-1 min-h-0 w-full rounded-2xl overflow-hidden bg-[#131C2E] border border-white/15 shadow-2xl flex flex-col select-none transition-all duration-200"
              >
                {/* ========================================================= */}
                {/* BOTÃO DE ALTERNÂNCIA DESTAQUE / GRELHA (QUANDO HÁ 2+ PEERS) */}
                {/* ========================================================= */}
                {!isQuadroOrStageActive && remoteParticipantCards.length >= 2 && (
                  <div className="absolute top-2.5 left-2.5 z-30 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsGridViewMode((prev) => !prev);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-black/85 hover:bg-black/95 border border-white/20 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-lg cursor-pointer transition-all"
                      title={
                        isGridViewMode
                          ? 'Mudar para Vista em Destaque com Miniaturas Flutuantes'
                          : 'Mudar para Vista em Mosaico (Grelha)'
                      }
                    >
                      <LayoutGrid className="w-3.5 h-3.5 text-[#F97316]" />
                      <span>{isGridViewMode ? 'Modo Destaque' : 'Modo Grelha'}</span>
                    </button>
                  </div>
                )}

                {/* ========================================================= */}
                {/* QUADRADINHO MÓVEL E REDIMENSIONÁVEL PROPORCIONALMENTE     */}
                {/* (VOCÊ / INUX - Com botão X para fechar e botão para       */}
                {/* habilitar de novo a qualquer momento)                     */}
                {/* ========================================================= */}
                {isLocalPipVisible ? (
                  <div
                    ref={pipCardRef}
                    onPointerDown={handlePipPointerDown}
                    onPointerMove={handlePipPointerMove}
                    onPointerUp={handlePipPointerUpOrCancel}
                    onPointerCancel={handlePipPointerUpOrCancel}
                    style={{
                      width: `${pipWidth}px`,
                      height: `${pipHeight}px`,
                      aspectRatio: '3 / 4',
                      ...(pipPosition
                        ? {
                            left: `${pipPosition.x}px`,
                            top: `${pipPosition.y}px`,
                          }
                        : {
                            right: '10px',
                            top: '10px',
                          }),
                    }}
                    className={`absolute z-30 touch-none rounded-2xl ${
                      isPipDragging
                        ? 'cursor-grabbing scale-[1.02] shadow-[0_14px_34px_rgba(0,0,0,0.65)]'
                        : isPipResizing
                          ? 'shadow-[0_14px_34px_rgba(249,115,22,0.45)]'
                          : 'cursor-grab transition-[box-shadow,transform] duration-150'
                    } overflow-hidden bg-[#0E1626]/95 border-2 shadow-2xl flex flex-col justify-between ${
                      micVolumeLevel > 15
                        ? 'border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                        : isVideoEnabled || isPipResizing
                          ? 'border-[#F97316]'
                          : 'border-white/30'
                    }`}
                  >
                    {/* Tracinho de cima interativo: Arraste ou toque para redimensionar proporcionalmente (3:4) */}
                    <div
                      role="button"
                      tabIndex={0}
                      data-no-drag="true"
                      onClick={(ev) => ev.stopPropagation()}
                      onPointerDown={handlePipResizePointerDown}
                      onPointerMove={handlePipResizePointerMove}
                      onPointerUp={(ev) => handlePipResizePointerUpOrCancel(ev, true)}
                      onPointerCancel={(ev) => handlePipResizePointerUpOrCancel(ev, false)}
                      title="Arraste ou toque no tracinho para ajustar proporcionalmente o tamanho sem achatar o vídeo"
                      className="absolute top-0 inset-x-7 z-30 pt-1.5 pb-2.5 flex flex-col items-center justify-center group cursor-ns-resize touch-none select-none focus:outline-none"
                    >
                      <span
                        className={`${
                          isPipResizing || isLargePip
                            ? 'w-10 h-1.5 bg-[#F97316]'
                            : 'w-7 h-1.5 bg-white/70 group-hover:bg-[#F97316]'
                        } rounded-full shadow-md transition-all group-hover:scale-110`}
                      />
                    </div>

                    {/* Canto inferior de redimensionamento proporcional (3:4) */}
                    <div
                      role="button"
                      tabIndex={0}
                      data-no-drag="true"
                      onClick={(ev) => ev.stopPropagation()}
                      onPointerDown={handlePipResizePointerDown}
                      onPointerMove={handlePipResizePointerMove}
                      onPointerUp={(ev) => handlePipResizePointerUpOrCancel(ev, false)}
                      onPointerCancel={(ev) => handlePipResizePointerUpOrCancel(ev, false)}
                      title="Arraste para redimensionar proporcionalmente (3:4)"
                      className="absolute bottom-0 right-0 z-30 w-6 h-6 flex items-end justify-end p-1 cursor-nwse-resize touch-none select-none group"
                    >
                      <span className="w-2.5 h-2.5 border-r-2 border-b-2 border-white/60 group-hover:border-[#F97316] rounded-br-sm transition-colors" />
                    </div>

                    {isVideoEnabled && localStream ? (
                      <video
                        ref={bindLocalVideoPreview}
                        autoPlay
                        playsInline
                        muted
                        onClick={() => {
                          if (pipDragRef.current.moved || pipResizeRef.current.moved) return;
                          if (remoteParticipantCards.length > 0) {
                            setIsGridViewMode(false);
                            setFocusedPeerId((prev) =>
                              prev === '__local__'
                                ? remoteParticipantCards[0]?.peerId || null
                                : '__local__'
                            );
                          }
                        }}
                        className={`w-full h-full object-cover ${
                          cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                        }`}
                      />
                    ) : (
                      <div
                        onClick={() => {
                          if (pipDragRef.current.moved || pipResizeRef.current.moved) return;
                          handleToggleVideo();
                        }}
                        title="Arraste o cartão para mover, use o tracinho superior para redimensionar proporcionalmente, ou toque para ativar a câmara"
                        className="w-full h-full flex flex-col items-center justify-center p-2 bg-gradient-to-b from-[#17233B] to-[#0E1626] hover:from-[#1E2E4D] transition-colors gap-1.5"
                      >
                        {localProfilePhotoUrl ? (
                          <img
                            src={localProfilePhotoUrl}
                            alt={localSlot.name}
                            className={`${
                              isLargePip ? 'w-16 h-16' : 'w-10 h-10 sm:w-12 sm:h-12'
                            } rounded-full object-cover border-2 border-[#F97316] shadow-md pointer-events-none transition-all`}
                          />
                        ) : (
                          <div
                            className={`${
                              isLargePip
                                ? 'w-16 h-16 text-base sm:text-lg'
                                : 'w-10 h-10 sm:w-12 sm:h-12 text-xs sm:text-sm'
                            } rounded-full bg-gradient-to-br from-[#EA580C] to-[#F97316] border border-white/80 flex items-center justify-center text-white font-black shadow-md pointer-events-none transition-all`}
                          >
                            {localSlot.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span
                          className={`${
                            isLargePip ? 'text-xs' : 'text-[9px]'
                          } font-bold text-slate-300 leading-tight text-center pointer-events-none`}
                        >
                          {isLargePip ? `${localSlot.name} (Você)` : 'Você'}
                        </span>
                      </div>
                    )}

                    {/* Top badges inside local PiP: Hand Raised, Switch Camera & Close (X) Button */}
                    <div className="absolute top-1.5 inset-x-1.5 z-30 flex items-center justify-between pointer-events-none">
                      {isHandRaised ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#F97316] text-white text-[9px] font-bold flex items-center gap-0.5 shadow">
                          <Hand className="w-2.5 h-2.5" />
                        </span>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-1 pointer-events-auto">
                        {isVideoEnabled && (
                          <button
                            type="button"
                            data-no-drag="true"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              handleSwitchCameraFacing();
                            }}
                            className="w-6 h-6 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
                            title="Alternar câmara"
                            aria-label="Alternar câmara"
                          >
                            <SwitchCamera className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          data-no-drag="true"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setIsLocalPipVisible(false);
                          }}
                          className="w-6 h-6 rounded-full bg-black/75 hover:bg-red-600/90 text-white border border-white/25 flex items-center justify-center cursor-pointer shadow-md transition-colors"
                          title="Fechar cartão da sua câmara"
                          aria-label="Fechar cartão da sua câmara"
                        >
                          <X className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>

                    {/* Bottom Name & Mic Status inside local PiP */}
                    <div
                      className={`absolute ${
                        isLargePip
                          ? 'bottom-2 inset-x-2 px-2.5 py-1 rounded-xl'
                          : 'bottom-1.5 inset-x-1.5 px-2 py-0.5 rounded-lg'
                      } z-20 bg-black/85 border border-white/10 flex items-center justify-between gap-1 pointer-events-none`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                        <span
                          className={`${
                            isLargePip ? 'text-[11px] sm:text-xs' : 'text-[9px] sm:text-[10px]'
                          } font-bold text-white truncate`}
                        >
                          {isLargePip
                            ? `${localSlot.name} (${selectedUserRole})`
                            : `${localSlot.name.split(' ')[0] || 'Você'} · ${activeRoleCapabilities.shortLabel}`}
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
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsLocalPipVisible(true)}
                    className="absolute top-2.5 right-2.5 z-30 px-2.5 py-1.5 rounded-full bg-[#0E1626]/95 hover:bg-[#17233B] border border-[#F97316]/80 text-white text-[11px] font-extrabold shadow-xl flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                    title="Mostrar novamente o cartão da sua câmara"
                    aria-label="Mostrar cartão da sua câmara"
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isVideoEnabled || !isMicMuted ? 'bg-emerald-400' : 'bg-[#F97316]'
                      }`}
                    />
                    <Video className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                    <span className="truncate max-w-[96px]">
                      {localSlot.name.split(' ')[0] || 'Você'}
                    </span>
                  </button>
                )}

                {/* ========================================================= */}
                {/* CAMADA DE INTERLOCUTORES (PERMANENTEMENTE MONTADA NO DOM) */}
                {/* Alterna dinamicamente entre Tela Principal, Grelha e      */}
                {/* Miniaturas Flutuantes tipo Google Meet Mobile sem         */}
                {/* desmontar os elementos <video> e <audio> WebRTC!          */}
                {/* ========================================================= */}
                {remoteParticipantCards.length > 0 && (
                  <>
                    {/* Se o utilizador tocou no seu próprio cartão para se ver em grande na Tela Principal */}
                    {isLocalOnMainStage && (
                      <div
                        onClick={() =>
                          setFocusedPeerId(remoteParticipantCards[0]?.peerId || null)
                        }
                        className="absolute inset-0 z-10 w-full h-full bg-[#131C2E] flex flex-col items-center justify-center cursor-pointer"
                        title="Toque para voltar a destacar o interlocutor"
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
                          <div className="flex flex-col items-center gap-2">
                            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#EA580C] to-[#F97316] border-2 border-white/80 flex items-center justify-center text-white font-black text-xl shadow-lg">
                              {localSlot.name.slice(0, 2).toUpperCase()}
                            </div>
                            <span className="text-xs font-bold text-white">
                              {localSlot.name} (Você)
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Container Único dos Interlocutores: Mosaico, Tela Principal + Flutuantes, ou Miniaturas sobre o Quadro */}
                    <div
                      className={
                        isQuadroOrStageActive
                          ? 'absolute bottom-2.5 left-2.5 z-30 flex items-end gap-2 overflow-x-auto max-w-[calc(100%-120px)] pb-0.5'
                          : isGridViewMode && remoteParticipantCards.length >= 2
                            ? `flex-1 min-h-0 w-full grid gap-2 p-1.5 ${
                                remoteParticipantCards.length === 2
                                  ? 'grid-cols-1 sm:grid-cols-2'
                                  : 'grid-cols-2'
                              }`
                            : 'relative flex-1 min-h-0 w-full'
                      }
                    >
                      {remoteParticipantCards.slice(0, 6).map((peerCard, idx) => {
                        const isMainSpotlight =
                          !isQuadroOrStageActive &&
                          !isGridViewMode &&
                          !isLocalOnMainStage &&
                          peerCard.peerId === effectiveFocusedPeerId;

                        const isFloatingThumbnail =
                          isQuadroOrStageActive ||
                          (!isGridViewMode && !isMainSpotlight);

                        // Calculate horizontal offset when multiple floating thumbnails exist in Spotlight mode
                        const floatingPeersBefore = remoteParticipantCards
                          .slice(0, idx)
                          .filter(
                            (p) =>
                              isQuadroOrStageActive ||
                              (!isGridViewMode &&
                                (isLocalOnMainStage || p.peerId !== effectiveFocusedPeerId))
                          );

                        const floatingLeftOffset = floatingPeersBefore.reduce(
                          (acc, p) => acc + (remoteCardWidths[p.peerId] || 92) + 8,
                          10
                        );

                        const customThumbW = remoteCardWidths[peerCard.peerId] || 92;
                        const customThumbH = Math.round(customThumbW * (4 / 3));

                        return (
                          <div
                            key={peerCard.peerId}
                            style={
                              isFloatingThumbnail
                                ? {
                                    width: `${customThumbW}px`,
                                    height: `${customThumbH}px`,
                                    aspectRatio: '3 / 4',
                                    ...(!isQuadroOrStageActive
                                      ? {
                                          left: `${floatingLeftOffset}px`,
                                          bottom: '10px',
                                        }
                                      : {}),
                                  }
                                : undefined
                            }
                            className={
                              isMainSpotlight
                                ? 'absolute inset-0 z-10 w-full h-full'
                                : isQuadroOrStageActive
                                  ? 'rounded-2xl overflow-hidden shadow-2xl shrink-0'
                                  : isFloatingThumbnail
                                    ? 'absolute z-20 rounded-2xl overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.65)] ring-2 ring-white/25'
                                    : 'relative w-full h-full min-h-[120px]'
                            }
                          >
                            <RemoteParticipantCardItem
                              peerCard={peerCard}
                              idx={idx}
                              trackTick={remoteTrackUpdateTick}
                              isCompact={isFloatingThumbnail && customThumbW < 140}
                              customWidth={isFloatingThumbnail ? customThumbW : undefined}
                              onStepProportionalSize={
                                isFloatingThumbnail
                                  ? () => {
                                      const presets = [82, 96, 128, 164, 204];
                                      setRemoteCardWidths((prev) => {
                                        const cur = prev[peerCard.peerId] || 92;
                                        const next = presets.find((p) => p > cur + 6) ?? presets[0];
                                        return { ...prev, [peerCard.peerId]: next };
                                      });
                                    }
                                  : undefined
                              }
                              onDragProportionalResize={
                                isFloatingThumbnail
                                  ? (deltaPx) => {
                                      setRemoteCardWidths((prev) => {
                                        const cur = prev[peerCard.peerId] || 92;
                                        const next = Math.round(
                                          Math.min(220, Math.max(76, cur + deltaPx))
                                        );
                                        return { ...prev, [peerCard.peerId]: next };
                                      });
                                    }
                                  : undefined
                              }
                              onSelectFocus={
                                isFloatingThumbnail
                                  ? () => {
                                      setFocusedPeerId(peerCard.peerId);
                                      if (isQuadroOrStageActive) {
                                        setBoardOverlay('none');
                                      }
                                    }
                                  : remoteParticipantCards.length >= 2 && isGridViewMode
                                    ? () => {
                                        setFocusedPeerId(peerCard.peerId);
                                        setIsGridViewMode(false);
                                      }
                                    : undefined
                              }
                              onAudioRef={handleRemoteAudioRef}
                              onVideoRef={handleRemoteVideoRef}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* ========================================================= */}
                {/* CONTEÚDO DA TELA PRINCIPAL:                               */}
                {/* 1) QUADRO / AULA / ECRÃ PARTILHADO / DOCUMENTOS           */}
                {/* 2) OU ECRÃ DE ESPERA QUANDO AINDA NÃO HÁ INTERLOCUTOR     */}
                {/* ========================================================= */}
                {isQuadroOrStageActive ? (
                  <div className="relative z-10 flex-1 min-h-0 overflow-hidden w-full bg-white text-slate-900 flex flex-col">
                    <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 pr-[112px] sm:pr-[144px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-extrabold text-[#0D316E] truncate">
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
                                    : isAnyScreenSharingActive ||
                                        meeting.presentationMode === 'screenshare'
                                      ? 'Quadro / Partilha de Ecrã em Direto'
                                      : 'Quadro de Aula e Apresentação'}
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
                          className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer shrink-0"
                        >
                          Ver Interlocutor
                        </button>
                      </div>
                    </div>

                    <div className="relative flex-1 min-h-0 w-full overflow-y-auto">
                      {boardOverlay === 'acta' ? (
                        <MeetingMinutesPanel
                          minute={meeting.minute}
                          transcriptSegments={meeting.transcriptSegments}
                          currentCredits={creditsBalance}
                          initialSection={assistantInitialSection}
                          isHostOrModerator={canControlSessionLifecycle}
                          canEditMinutes={activeRoleCapabilities.canManageMinutesAndDocs}
                          currentUserName={localUserName || 'Participante'}
                          currentUserUid={actorUserIdRef.current}
                          presentParticipantsList={attendanceList.map((a) => a.name)}
                          isTranscriptionActive={isAiTranscriptionActive}
                          isTranscriptionPaused={isAiTranscriptionPaused}
                          transcriptionLanguage={aiTranscriptionLanguage}
                          transcriptionConsentConfirmed={aiConsentConfirmed}
                          onToggleTranscriptionConsent={setAiConsentConfirmed}
                          onStartTranscription={handleStartAiTranscription}
                          onPauseResumeTranscription={handlePauseResumeAiTranscription}
                          onStopTranscription={handleStopAiTranscription}
                          onChangeTranscriptionLanguage={setAiTranscriptionLanguage}
                          onCorrectTranscriptSegment={handleCorrectTranscriptSegment}
                          onUpdateMinute={handleUpdateMinute}
                          onGenerateSmartSummary={handleGenerateSmartSummary}
                          onGenerateStructuredSummary={handleGenerateStructuredSummary}
                          onGenerateFormalMinutesWithTemplate={
                            handleGenerateFormalMinutesWithTemplate
                          }
                          onExtractDecisionsAndTasks={handleExtractDecisionsAndTasks}
                          onExportActaPdf={handleExportActaWithCredit}
                          onOpenContractModal={() => setIsPaymentModalOpen(true)}
                          onPrefillContractFromDecisions={handlePrefillContractFromDecisions}
                          onAddVoiceSegment={(txt) => handleAddTranscriptSegment(txt)}
                          onClose={() => setBoardOverlay('none')}
                        />
                      ) : boardOverlay === 'chat' ? (
                        <MeetingChatPanel
                          roomCode={meeting.roomCode}
                          messages={meeting.chatMessages}
                          currentUserName={localUserName || 'Participante'}
                          currentUserRole={activeRoleCapabilities.systemRole}
                          currentUserLocation={localUserCity}
                          onSendMessage={handleSendChatMessage}
                          onPinMessageToMinutes={handlePinMessageToMinutes}
                          onLikeMessage={handleLikeChatMessage}
                          onDeleteMessage={handleDeleteChatMessage}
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
                                onBlur={() => {
                                  syncMeetingSessionToFirestore({
                                    roomCode: meeting.roomCode,
                                    docRecipient,
                                    docBodyText,
                                  }).catch(() => {});
                                }}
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
                                onBlur={() => {
                                  syncMeetingSessionToFirestore({
                                    roomCode: meeting.roomCode,
                                    docRecipient,
                                    docBodyText,
                                  }).catch(() => {});
                                }}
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
                          stageMode={
                            isAnyScreenSharingActive ? 'screenshare' : meeting.presentationMode
                          }
                          onChangeStageMode={handleChangeStageMode}
                          activeCameraStream={
                            remotePeerStream &&
                            remotePeerStream
                              .getVideoTracks()
                              .some((t) => t.readyState === 'live' && t.enabled && !t.muted)
                              ? remotePeerStream
                              : isVideoEnabled
                                ? localStream
                                : null
                          }
                          activeCameraLabel={
                            remotePeerStream &&
                            remotePeerStream
                              .getVideoTracks()
                              .some((t) => t.readyState === 'live' && t.enabled && !t.muted)
                              ? remotePeerName
                              : `${localUserName || 'Participante'} (A sua câmara)`
                          }
                          onSwitchCameraFacing={handleSwitchCameraFacing}
                          cameraFacingMode={cameraFacingMode}
                        />
                      )}
                    </div>
                  </div>
                ) : remoteParticipantCards.length === 0 ? (
                  /* TELA PRINCIPAL A AGUARDAR O INTERLOCUTOR (OU ABRIR QUADRO DE AULA) */
                  <div className="flex-1 min-h-0 overflow-hidden w-full flex flex-col items-center justify-center p-4 sm:p-6 bg-gradient-to-b from-[#17233B] to-[#0E1626] text-center gap-3">
                    <button
                      type="button"
                      onClick={() => setIsRoomLobbyOpen(true)}
                      className="group flex flex-col items-center gap-2.5 cursor-pointer focus:outline-none"
                    >
                      <div className="w-16 h-16 rounded-full bg-white/5 group-hover:bg-[#F97316]/15 border-2 border-dashed border-white/25 group-hover:border-[#F97316] flex items-center justify-center text-[#F97316] transition-all shadow-lg">
                        <UserPlus className="w-7 h-7" />
                      </div>
                      <div className="space-y-0.5">
                        <span className="block text-sm font-black text-white group-hover:text-orange-300 transition-colors">
                          Convidar Participante
                        </span>
                        <span className="block text-[11px] text-slate-400 max-w-xs">
                          A imagem do seu interlocutor aparecerá aqui na tela principal
                        </span>
                      </div>
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })()}

        </div>

        {/* ================================================================= */}
        {/* 6. CONVÉS HORIZONTAL DE FERRAMENTAS (Barra de Abas Uniforme +     */}
        {/*    Slides Horizontais Intuitivos Sem Cortes e Sem Barra Branca)   */}
        {/* ================================================================= */}
        <div className="shrink-0 space-y-1.5">
          {activeContextualPanel !== null ? (
            <div className="rounded-2xl bg-[#0B1220] border border-white/10 overflow-hidden">
              {/* Barra Superior de Abas Sem Cortes e Sem Cápsulas */}
              <div className="flex items-stretch border-b border-white/10">
                <div className="grid grid-cols-6 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveContextualPanel((prev) => (prev === 'camara' ? null : 'camara'))
                    }
                    className={`py-2 px-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-[11px] font-bold border-b-2 transition-colors cursor-pointer min-w-0 ${
                      activeContextualPanel === 'camara'
                        ? 'border-[#F97316] text-white bg-white/[0.04]'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                    <span className="truncate max-w-full">Câmara</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveContextualPanel((prev) => (prev === 'galeria' ? null : 'galeria'))
                    }
                    className={`py-2 px-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-[11px] font-bold border-b-2 transition-colors cursor-pointer min-w-0 ${
                      activeContextualPanel === 'galeria'
                        ? 'border-[#F97316] text-white bg-white/[0.04]'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate max-w-full">Galeria</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveContextualPanel((prev) =>
                        prev === 'documentos' ? null : 'documentos'
                      )
                    }
                    className={`py-2 px-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-[11px] font-bold border-b-2 transition-colors cursor-pointer min-w-0 ${
                      activeContextualPanel === 'documentos'
                        ? 'border-[#F97316] text-white bg-white/[0.04]'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span className="hidden sm:inline truncate">Documentos</span>
                    <span className="sm:hidden truncate max-w-full">Docs</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveContextualPanel((prev) =>
                        prev === 'calendario' ? null : 'calendario'
                      )
                    }
                    className={`py-2 px-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-[11px] font-bold border-b-2 transition-colors cursor-pointer min-w-0 ${
                      activeContextualPanel === 'calendario'
                        ? 'border-[#F97316] text-white bg-white/[0.04]'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    <CalendarCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="hidden sm:inline truncate">Calendário</span>
                    <span className="sm:hidden truncate max-w-full">Agenda</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveContextualPanel((prev) =>
                        prev === 'traducao' ? null : 'traducao'
                      )
                    }
                    className={`py-2 px-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-[11px] font-bold border-b-2 transition-colors cursor-pointer min-w-0 ${
                      activeContextualPanel === 'traducao'
                        ? 'border-[#F97316] text-white bg-white/[0.04]'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    <Scale className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                    <span className="truncate max-w-full">Tradução</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveContextualPanel((prev) => (prev === 'notas' ? null : 'notas'))
                    }
                    className={`py-2 px-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-[11px] font-bold border-b-2 transition-colors cursor-pointer min-w-0 ${
                      activeContextualPanel === 'notas'
                        ? 'border-[#F97316] text-white bg-white/[0.04]'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    <NotebookPen className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                    <span className="truncate max-w-full">Notas</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveContextualPanel(null)}
                  className="w-9 shrink-0 border-l border-white/10 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                  title="Minimizar ferramentas"
                  aria-label="Minimizar ferramentas"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Área Inferior de Slides Horizontais (Arrastar, Setas Centrais e Sem Barra Branca) */}
              <div className="py-2.5 w-full overflow-hidden">
                {(() => {
                  const orderedTabs: Array<{
                    id: Exclude<ContextualPanelType, null | 'notificacoes'>;
                    label: string;
                  }> = [
                    { id: 'camara', label: 'Câmara' },
                    { id: 'galeria', label: 'Galeria' },
                    { id: 'documentos', label: 'Documentos' },
                    { id: 'calendario', label: 'Calendário' },
                    { id: 'traducao', label: 'Tradução' },
                    { id: 'notas', label: 'Notas' },
                  ];
                  const currentTabIndex = orderedTabs.findIndex(
                    (t) => t.id === activeContextualPanel
                  );
                  const prevTab =
                    currentTabIndex > 0 ? orderedTabs[currentTabIndex - 1] : null;
                  const nextTab =
                    currentTabIndex >= 0 && currentTabIndex < orderedTabs.length - 1
                      ? orderedTabs[currentTabIndex + 1]
                      : null;
                  const isAtFinalTab =
                    activeContextualPanel === 'notas' ||
                    activeContextualPanel === 'notificacoes';
                  const handlePrevTab = prevTab
                    ? () => setActiveContextualPanel(prevTab.id)
                    : undefined;
                  const handleNextTab = nextTab
                    ? () => setActiveContextualPanel(nextTab.id)
                    : undefined;
                  const handleReturnToFirstTab = () => setActiveContextualPanel('camara');

                  return (
                    <>
                      {(activeContextualPanel === 'camara' ||
                        activeContextualPanel === 'galeria') && (
                        <MeetingCameraMediaPanel
                          activeSection={activeContextualPanel}
                          onChangeSection={(sec) => setActiveContextualPanel(sec)}
                          onClose={() => setActiveContextualPanel(null)}
                          currentParticipantName={localUserName || 'Participante'}
                          currentAvatarUrl={localProfilePhotoUrl}
                          onSaveProfilePhoto={handleSaveProfilePhotoFromCamera}
                          onNotify={(msg) => pushSubtleNotification(msg)}
                          userId={firebaseUserUid || undefined}
                          onPrevTab={handlePrevTab}
                          onNextTab={handleNextTab}
                          onReturnToFirstTab={handleReturnToFirstTab}
                          prevTabLabel={prevTab?.label}
                          nextTabLabel={nextTab?.label}
                        />
                      )}

                      {/* DOCUMENTOS E CONTRATOS: Carrossel Horizontal */}
                      {activeContextualPanel === 'documentos' && (
                        <HorizontalSlideDeck
                          deckKey="documentos"
                          onPrevTab={handlePrevTab}
                          onNextTab={handleNextTab}
                          onReturnToFirstTab={handleReturnToFirstTab}
                          prevTabLabel={prevTab?.label}
                          nextTabLabel={nextTab?.label}
                          isAtFinalTab={isAtFinalTab}
                        >
                    {/* Slide 1: Contrato de Prestação de Serviços */}
                    <div className="snap-start shrink-0 w-[82vw] sm:w-[295px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold text-white truncate">
                            Documentos e Contratos
                          </h3>
                          <span
                            className={`text-[10px] font-semibold shrink-0 ${
                              meeting.contractRecord || meeting.isPaid
                                ? 'text-emerald-400'
                                : 'text-amber-300'
                            }`}
                          >
                            {meeting.contractRecord || meeting.isPaid
                              ? 'Homologado'
                              : 'Em preparação'}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-slate-200">
                          Contrato de Prestação de Serviços
                        </p>
                        <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed">
                          Formalize cláusulas, assinaturas e homologação contratual da sessão atual.
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          3 documentos oficiais
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveContextualPanel(null);
                            setIsPaymentModalOpen(true);
                          }}
                          className="px-3 py-2 rounded-xl bg-[#EA580C] hover:bg-[#D9460F] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                        >
                          <Handshake className="w-3.5 h-3.5" />
                          <span>Fechar Contrato</span>
                        </button>
                      </div>
                    </div>

                    {/* Slides 2..3: Declaração e Requerimento Oficiais */}
                    {[
                      {
                        key: 'declaracao' as const,
                        title: 'Declaração',
                        desc: 'Declaração oficial de participação e subscrição na sessão.',
                        onOpen: () => {
                          const nextText =
                            'Declaro, para os devidos efeitos legais na plataforma MozFácil, que participei na reunião supra identificada e concordo com os termos deliberados pelas partes.';
                          setDocBodyText(nextText);
                          syncMeetingSessionToFirestore({
                            roomCode: meeting.roomCode,
                            docBodyText: nextText,
                          }).catch(() => {});
                          setBoardOverlay('declaracao');
                          setActiveContextualPanel(null);
                        },
                      },
                      {
                        key: 'requerimento' as const,
                        title: 'Requerimento',
                        desc: 'Pedido formal dirigido à entidade contratante ou direcção.',
                        onOpen: () => {
                          const nextText =
                            'Exmo(a). Senhor(a),\nVenho por este meio requerer a homologação e emissão do comprovativo referente às actividades acordadas na presente sessão MozFácil Meeting.';
                          setDocBodyText(nextText);
                          syncMeetingSessionToFirestore({
                            roomCode: meeting.roomCode,
                            docBodyText: nextText,
                          }).catch(() => {});
                          setBoardOverlay('requerimento');
                          setActiveContextualPanel(null);
                        },
                      },
                    ].map((docItem, idx) => (
                      <div
                        key={docItem.key}
                        className="snap-start shrink-0 w-[80vw] sm:w-[265px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                              Documento {idx + 1} / 2
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleDocumentStatus(docItem.key)}
                              className={`text-[10px] font-bold shrink-0 flex items-center gap-1 cursor-pointer transition-colors ${
                                documentStatuses[docItem.key] === 'Validado'
                                  ? 'text-emerald-400 hover:text-emerald-300'
                                  : 'text-amber-300 hover:text-amber-200'
                              }`}
                              title="Alternar estado de validação na sala"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>{documentStatuses[docItem.key]}</span>
                            </button>
                          </div>
                          <p className="text-xs font-bold text-white truncate">{docItem.title}</p>
                          <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed">
                            {docItem.desc}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                          <button
                            type="button"
                            onClick={docItem.onOpen}
                            className="flex-1 py-2 px-3 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            Rever Documento
                          </button>
                          <button
                            type="button"
                            onClick={handleExportActaWithCredit}
                            className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                            title="Exportar / Partilhar PDF"
                          >
                            <Download className="w-3.5 h-3.5 text-[#F97316]" />
                            <span>PDF</span>
                          </button>
                        </div>
                      </div>
                    ))}
                        </HorizontalSlideDeck>
                      )}

                      {/* CALENDÁRIO E LISTA DE PRESENÇA: Carrossel Horizontal */}
                      {activeContextualPanel === 'calendario' && (
                        <HorizontalSlideDeck
                          deckKey="calendario"
                          onPrevTab={handlePrevTab}
                          onNextTab={handleNextTab}
                          onReturnToFirstTab={handleReturnToFirstTab}
                          prevTabLabel={prevTab?.label}
                          nextTabLabel={nextTab?.label}
                          isAtFinalTab={isAtFinalTab}
                        >
                          {/* Slide 1: Resumo de Horário & Exportação */}
                          <div className="snap-start shrink-0 w-[82vw] sm:w-[290px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-xs font-bold text-white tabular-nums">
                                  Calendário e Presenças ({attendanceList.length})
                                </h3>
                                <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                                  {meeting.minute.startTime} – {meeting.minute.endTime}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 mt-1.5 line-clamp-3 leading-relaxed">
                                Lista oficial de presenças da sessão pronta a exportar em PDF ou Excel.
                              </p>
                            </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                        <button
                          type="button"
                          onClick={() =>
                            exportAttendanceListAsPdf({
                              title: meeting.title,
                              roomCode: meeting.roomCode,
                              attendees: attendanceList,
                            })
                          }
                          className="py-2 px-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Exportar (PDF)</span>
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
                          className="py-2 px-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Exportar (Excel)</span>
                        </button>
                      </div>
                    </div>

                    {/* Slide 2: Registo Rápido de Participante */}
                    <form
                      onSubmit={handleAddAttendeeSubmit}
                      className="snap-start shrink-0 w-[80vw] sm:w-[265px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between"
                    >
                      <div className="space-y-1.5">
                        <p className="text-xs font-bold text-white">
                          Registar Participante na Lista
                        </p>
                        <input
                          type="text"
                          value={newAttendeeName}
                          onChange={(e) => setNewAttendeeName(e.target.value)}
                          placeholder="Nome do participante..."
                          className="moz-inline-search w-full bg-[#070B14] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#F97316]"
                        />
                        <input
                          type="text"
                          value={newAttendeeLocation}
                          onChange={(e) => setNewAttendeeLocation(e.target.value)}
                          placeholder="Cidade / Província"
                          className="moz-inline-search w-full bg-[#070B14] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#F97316]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2 rounded-xl bg-[#EA580C] hover:bg-[#D9460F] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        Guardar na Lista de Presença
                      </button>
                    </form>

                    {/* Slides seguintes: Participantes Registados */}
                    {attendanceList.map((item, idx) => (
                      <div
                        key={item.id}
                        className="snap-start shrink-0 w-[70vw] sm:w-[220px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between"
                      >
                        <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                          <span>Presença #{idx + 1}</span>
                          <span className="font-mono text-emerald-400">{item.joinedAt}</span>
                        </div>
                        <div className="my-auto py-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="text-xs font-bold text-white truncate">{item.name}</p>
                            <span className="px-1.5 py-0.5 rounded bg-[#EA580C]/25 border border-[#F97316]/40 text-[9px] font-bold text-amber-200 shrink-0">
                              {item.role || 'Participante'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 truncate">
                            {item.location}
                          </p>
                        </div>
                        <div className="pt-1.5 border-t border-white/10 text-[10px] text-slate-400 flex items-center justify-between">
                          <span>Sincronizado na sala</span>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        </div>
                      </div>
                    ))}
                    {/* Slide de Agenda & Tarefas Confirmadas no Calendário */}
                    <div className="snap-start shrink-0 w-[82vw] sm:w-[290px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-bold text-white">Ordem de Trabalhos e Prazos</p>
                          <span className="text-[10px] font-bold text-emerald-400">
                            {(meeting.minute.actionItems || []).length} tarefa(s)
                          </span>
                        </div>
                        <div className="space-y-1 max-h-[96px] overflow-y-auto pr-1">
                          {agendaTopicItems.map((agItem) => (
                            <div
                              key={agItem.id}
                              className="flex items-center justify-between gap-1.5 text-[10.5px] bg-[#070B14] px-2 py-1 rounded-lg border border-white/10"
                            >
                              <span className="text-slate-200 truncate">{agItem.title}</span>
                              <select
                                value={agItem.status}
                                onChange={(e) => {
                                  const nextSt = e.target.value as MeetingAgendaItemStatus;
                                  setAgendaTopicItems((prev) =>
                                    prev.map((it) =>
                                      it.id === agItem.id ? { ...it, status: nextSt } : it
                                    )
                                  );
                                }}
                                className="bg-slate-800 text-[9.5px] font-bold text-orange-300 rounded px-1 py-0.5 border border-white/15 shrink-0"
                              >
                                <option value="pendente">Pendente</option>
                                <option value="em_discussao">Em discussão</option>
                                <option value="concluido">Concluído</option>
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAssistantInitialSection('tarefas_decisoes');
                          setBoardOverlay('acta');
                          setActiveContextualPanel(null);
                        }}
                        className="w-full py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        Ver Tarefas e Prazos da Reunião
                      </button>
                    </div>
                        </HorizontalSlideDeck>
                      )}

                      {/* TRADUÇÃO E LEGENDAS: Carrossel Horizontal */}
                      {activeContextualPanel === 'traducao' && (
                        <HorizontalSlideDeck
                          deckKey="traducao"
                          onPrevTab={handlePrevTab}
                          onNextTab={handleNextTab}
                          onReturnToFirstTab={handleReturnToFirstTab}
                          prevTabLabel={prevTab?.label}
                          nextTabLabel={nextTab?.label}
                          isAtFinalTab={isAtFinalTab}
                        >
                    {/* Slide 1: Tradução em Texto (Legendas em Direto) */}
                    <div className="snap-start shrink-0 w-[82vw] sm:w-[285px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold text-white">Tradução em Texto</h3>
                          <span
                            className={`text-[10px] font-bold ${
                              isTranslating ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                          >
                            {isTranslating ? 'Ativo' : 'Desativado'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Legendas bilingues em direto · Português ↔ Inglês
                        </p>
                        <p className="text-[10px] text-amber-300 italic truncate pt-1">
                          {liveTranslatedSubtitle || 'Legendas em tempo real desativadas.'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setIsTranslating((prev) => !prev);
                          pushSubtleNotification(
                            !isTranslating
                              ? 'Legendas e tradução em tempo real ativadas.'
                              : 'Legendas e tradução desativadas.'
                          );
                        }}
                        className="w-full py-2 rounded-xl bg-[#EA580C] hover:bg-[#D9460F] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        {isTranslating ? 'Desativar Legendas' : 'Ativar Legendas em Direto'}
                      </button>
                    </div>

                    {/* Slide 2: Tradução Certificada / Juramentada */}
                    <div className="snap-start shrink-0 w-[82vw] sm:w-[285px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-bold text-white">Tradução A Juramentada</h3>
                        <p className="text-[10px] text-slate-400 line-clamp-3 leading-relaxed">
                          Editor de documento oficial bilingue (Português ↔ Inglês) para certificação e exportação em PDF.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setBoardOverlay('juramentada');
                          setActiveContextualPanel(null);
                        }}
                        className="w-full py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        Abrir Documento Bilingue
                      </button>
                      </div>
                        </HorizontalSlideDeck>
                      )}

                      {/* NOTAS DA REUNIÃO: 4 Secções Internas (1. Transcrição, 2. Resumo, 3. Acta, 4. Tarefas e Decisões) */}
                      {activeContextualPanel === 'notas' && (
                        <HorizontalSlideDeck
                          deckKey="notas"
                          onPrevTab={handlePrevTab}
                          onNextTab={handleNextTab}
                          onReturnToFirstTab={handleReturnToFirstTab}
                          prevTabLabel={prevTab?.label}
                          nextTabLabel={nextTab?.label}
                          isAtFinalTab={isAtFinalTab}
                        >
                          {/* Secção 1: Transcrição de Voz & Perguntas */}
                          <div className="snap-start shrink-0 w-[82vw] sm:w-[285px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-xs font-bold text-white">1. Transcrição</h3>
                                <span
                                  className={`text-[10px] font-bold ${
                                    isAiTranscriptionActive
                                      ? 'text-emerald-400'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {isAiTranscriptionActive
                                    ? isAiTranscriptionPaused
                                      ? 'Em pausa'
                                      : 'Ativa'
                                    : `${meeting.transcriptSegments.length} fala(s)`}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed">
                                {meeting.transcriptSegments.length > 0
                                  ? `${meeting.transcriptSegments[meeting.transcriptSegments.length - 1].speakerName}: "${meeting.transcriptSegments[meeting.transcriptSegments.length - 1].text}"`
                                  : 'Sem intervenções transcritas.'}
                              </p>
                              {canControlSessionLifecycle && !isAiTranscriptionActive && (
                                <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer pt-0.5">
                                  <input
                                    type="checkbox"
                                    checked={aiConsentConfirmed}
                                    onChange={(e) => setAiConsentConfirmed(e.target.checked)}
                                    className="rounded border-white/20 text-[#EA580C]"
                                  />
                                  <span className="truncate">Consentimento dos participantes</span>
                                </label>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 pt-2 border-t border-white/10">
                              {canControlSessionLifecycle && (
                                <button
                                  type="button"
                                  onClick={
                                    isAiTranscriptionActive
                                      ? handleStopAiTranscription
                                      : handleStartAiTranscription
                                  }
                                  className={`flex-1 py-2 px-2.5 rounded-xl text-white text-[11px] font-bold cursor-pointer transition-colors ${
                                    isAiTranscriptionActive
                                      ? 'bg-red-600 hover:bg-red-500'
                                      : 'bg-[#EA580C] hover:bg-[#D9460F]'
                                  }`}
                                >
                                  {isAiTranscriptionActive ? 'Parar' : 'Iniciar Voz'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setAssistantInitialSection('transcricao');
                                  setBoardOverlay('acta');
                                  setActiveContextualPanel(null);
                                }}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                Abrir Transcrição
                              </button>
                            </div>
                          </div>

                          {/* Secção 2: Resumo Estruturado */}
                          <div className="snap-start shrink-0 w-[82vw] sm:w-[285px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-xs font-bold text-white">2. Resumo</h3>
                                <span className="text-[10px] font-bold text-orange-300">
                                  {meeting.minute.structuredSummary ? 'Atualizado' : 'Pronto'}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 line-clamp-3 leading-relaxed">
                                {meeting.minute.structuredSummary?.objective ||
                                  meeting.minute.smartSummary?.executiveSummary ||
                                  'Sem resumo gerado.'}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 pt-2 border-t border-white/10">
                              <button
                                type="button"
                                onClick={handleGenerateStructuredSummary}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-[#EA580C] hover:bg-[#D9460F] text-white text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                Gerar Resumo
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAssistantInitialSection('resumo');
                                  setBoardOverlay('acta');
                                  setActiveContextualPanel(null);
                                }}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                Ver Resumo
                              </button>
                            </div>
                          </div>

                          {/* Secção 3: Acta da Reunião */}
                          <div className="snap-start shrink-0 w-[82vw] sm:w-[285px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-xs font-bold text-white">3. Acta da Reunião</h3>
                                <span className="text-[10px] font-bold text-amber-300">
                                  {meeting.minute.minuteStatus === 'approved'
                                    ? 'Aprovada'
                                    : 'Rascunho'}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 line-clamp-3 leading-relaxed">
                                Modelo formal pronto para revisão e exportação em PDF.
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 pt-2 border-t border-white/10">
                              <button
                                type="button"
                                onClick={() => {
                                  setAssistantInitialSection('acta');
                                  setBoardOverlay('acta');
                                  setActiveContextualPanel(null);
                                }}
                                className="flex-1 py-2 px-3 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer transition-colors"
                              >
                                Rever Acta
                              </button>
                              <button
                                type="button"
                                onClick={handleExportActaWithCredit}
                                className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                              >
                                <Download className="w-3.5 h-3.5 text-[#F97316]" />
                                <span>PDF</span>
                              </button>
                            </div>
                          </div>

                          {/* Secção 4: Tarefas e Decisões */}
                          <div className="snap-start shrink-0 w-[82vw] sm:w-[285px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-xs font-bold text-white">
                                  4. Tarefas e Decisões
                                </h3>
                                <span className="text-[10px] font-bold text-emerald-400">
                                  {meeting.minute.decisions.length} dec. •{' '}
                                  {(meeting.minute.actionItems || []).length} tar.
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 line-clamp-3 leading-relaxed">
                                {`${meeting.minute.decisions.length} decisão(ões) e ${(meeting.minute.actionItems || []).length} tarefa(s) registadas.`}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 pt-2 border-t border-white/10">
                              <button
                                type="button"
                                onClick={handleExtractDecisionsAndTasks}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-[#EA580C] hover:bg-[#D9460F] text-white text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                Extrair
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAssistantInitialSection('tarefas_decisoes');
                                  setBoardOverlay('acta');
                                  setActiveContextualPanel(null);
                                }}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                Gerir Tarefas
                              </button>
                            </div>
                          </div>

                          {/* Apontamentos Rápidos da Sala */}
                          <div className="snap-start shrink-0 w-[82vw] sm:w-[285px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-xs font-bold text-white">Apontamentos Rápidos</h3>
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
                                className="px-3 py-1 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-[10px] font-bold cursor-pointer transition-colors"
                              >
                                Enviar para Acta
                              </button>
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
                              placeholder="Escreva aqui os apontamentos da reunião (sincronizados na sala)..."
                              className="w-full flex-1 p-2.5 rounded-xl bg-[#070B14] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#F97316] resize-none"
                            />
                          </div>
                        </HorizontalSlideDeck>
                      )}

                      {/* NOTIFICAÇÕES: Carrossel Horizontal */}
                      {activeContextualPanel === 'notificacoes' && (
                        <HorizontalSlideDeck
                          deckKey="notificacoes"
                          onReturnToFirstTab={handleReturnToFirstTab}
                          isAtFinalTab
                        >
                          {notificationHistory.length === 0 ? (
                            <div className="snap-start shrink-0 w-full sm:w-[300px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-4 flex flex-col items-center justify-center text-center gap-1.5">
                              <Bell className="w-5 h-5 text-[#F97316]" />
                              <p className="text-xs font-bold text-white">Registo de Atividade</p>
                              <p className="text-[11px] text-slate-400">Sem notificações recentes.</p>
                            </div>
                          ) : (
                            notificationHistory.map((item, idx) => (
                              <div
                                key={item.id}
                                className="snap-start shrink-0 w-[76vw] sm:w-[240px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between"
                              >
                                <div className="flex items-center justify-between text-[10px] tabular-nums">
                                  <span className="font-semibold text-orange-400">
                                    Registo #{idx + 1}
                                  </span>
                                  <span className="font-mono text-slate-400">{item.time}</span>
                                </div>
                                <p className="text-xs font-medium text-slate-100 line-clamp-4 my-auto">
                                  {item.text}
                                </p>
                                <span className="text-[10px] text-slate-500">MozFácil Meeting</span>
                              </div>
                            ))
                          )}
                        </HorizontalSlideDeck>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          ) : (
            /* MODO COMPACTO PADRÃO: Botões de Ferramentas Prontos para Abrir em Slide Horizontal */
            <>
              {isSecondaryToolbarOpen && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2 p-2 rounded-2xl bg-[#111927] border border-white/10 shadow-lg">
                  {/* 1. Câmara */}
                  <button
                    type="button"
                    onClick={() => setActiveContextualPanel('camara')}
                    className="py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer bg-white/5 hover:bg-white/10 text-slate-200"
                  >
                    <Camera className="w-4 h-4 text-[#F97316] shrink-0" />
                    <span>Câmara</span>
                  </button>

                  {/* 2. Galeria */}
                  <button
                    type="button"
                    onClick={() => setActiveContextualPanel('galeria')}
                    className="py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer bg-white/5 hover:bg-white/10 text-slate-200"
                  >
                    <ImageIcon className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Galeria</span>
                  </button>

                  {/* 3. Documentos */}
                  <button
                    type="button"
                    onClick={() => setActiveContextualPanel('documentos')}
                    className="py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer bg-white/5 hover:bg-white/10 text-slate-200"
                  >
                    <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>Documentos</span>
                  </button>

                  {/* 4. Calendário */}
                  <button
                    type="button"
                    onClick={() => setActiveContextualPanel('calendario')}
                    className="py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer bg-white/5 hover:bg-white/10 text-slate-200"
                  >
                    <CalendarCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Calendário</span>
                  </button>

                  {/* 5. Tradução */}
                  <button
                    type="button"
                    onClick={() => setActiveContextualPanel('traducao')}
                    className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                      isTranslating
                        ? 'bg-[#EA580C] text-white shadow'
                        : 'bg-white/5 hover:bg-white/10 text-slate-200'
                    }`}
                  >
                    <Scale className="w-4 h-4 text-orange-300 shrink-0" />
                    <span>Tradução</span>
                  </button>

                  {/* 6. Notas */}
                  <button
                    type="button"
                    onClick={() => setActiveContextualPanel('notas')}
                    className="relative py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all cursor-pointer bg-white/5 hover:bg-white/10 text-slate-200"
                    title="Notas da Reunião"
                  >
                    <NotebookPen className="w-4 h-4 text-[#F97316] shrink-0" />
                    <span>Notas</span>
                    {whiteboardText.trim().length > 0 && (
                      <span className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    )}
                  </button>
                </div>
              )}

              {/* Secondary Quick Bar: Quadro / Aula, Gravar & Ferramentas Toggle */}
              <div className="flex items-center justify-between gap-1 sm:gap-2 px-0.5 sm:px-1 w-full min-w-0">
                <div className="flex items-center gap-1 sm:gap-1.5 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      setBoardOverlay((prev) => (prev === 'quadro' ? 'none' : 'quadro'))
                    }
                    className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold flex items-center gap-1 sm:gap-1.5 border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      boardOverlay === 'quadro'
                        ? 'bg-[#EA580C] border-orange-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                    }`}
                    title="Quadro / Aula"
                  >
                    <Monitor className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="sm:hidden">Quadro</span>
                    <span className="hidden sm:inline">Quadro / Aula</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleRecording}
                    className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold flex items-center gap-1 sm:gap-1.5 border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      isRecording
                        ? 'bg-red-600/20 border-red-500 text-red-300'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                    }`}
                    title="Gravar Sessão"
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isRecording ? 'bg-red-500 animate-ping' : 'bg-slate-400'
                      }`}
                    />
                    <span className="sm:hidden">{isRecording ? 'A gravar' : 'Gravar'}</span>
                    <span className="hidden sm:inline">Gravar Sessão</span>
                  </button>

                  {/* Contextual Logical Role Function Shortcut (hidden when Ferramentas grid is already showing Notas) */}
                  {!isSecondaryToolbarOpen && selectedUserRole === 'Secretário' ? (
                    <button
                      type="button"
                      onClick={() =>
                        setBoardOverlay((prev) => (prev === 'acta' ? 'none' : 'acta'))
                      }
                      className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold flex items-center gap-1 sm:gap-1.5 border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        boardOverlay === 'acta'
                          ? 'bg-[#EA580C] border-orange-400 text-white'
                          : 'bg-[#1E3A8A]/60 border-blue-400/40 text-amber-200 hover:text-white'
                      }`}
                      title="Função de Secretário: Redigir e validar Acta Oficial"
                    >
                      <NotebookPen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="sm:hidden">Acta</span>
                      <span className="hidden sm:inline">Secretariado: Acta</span>
                    </button>
                  ) : !isSecondaryToolbarOpen && activeRoleCapabilities.canManageMinutesAndDocs ? (
                    <button
                      type="button"
                      onClick={() =>
                        setBoardOverlay((prev) => (prev === 'acta' ? 'none' : 'acta'))
                      }
                      className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold flex items-center gap-1 sm:gap-1.5 border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        boardOverlay === 'acta'
                          ? 'bg-[#EA580C] border-orange-400 text-white'
                          : 'bg-white/5 border-white/10 text-amber-200 hover:text-white'
                      }`}
                      title={`Função de ${selectedUserRole}: Conduzir e validar Acta da Sessão`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                      <span className="min-[350px]:hidden">Acta</span>
                      <span className="hidden min-[350px]:inline">Acta Oficial</span>
                    </button>
                  ) : !activeRoleCapabilities.canManageMinutesAndDocs ? (
                    <button
                      type="button"
                      onClick={handleToggleHandRaise}
                      className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold flex items-center gap-1 sm:gap-1.5 border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        isHandRaised
                          ? 'bg-[#EA580C] border-orange-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                      }`}
                      title="Função de Participante: Pedir a palavra na reunião"
                    >
                      <Hand className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="sm:hidden">{isHandRaised ? 'Mão' : 'Palavra'}</span>
                      <span className="hidden sm:inline">
                        {isHandRaised ? 'Mão Levantada' : 'Pedir Palavra'}
                      </span>
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => setIsSecondaryToolbarOpen((prev) => !prev)}
                  className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10.5px] sm:text-[11px] font-bold text-slate-300 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                  title="Mostrar ou ocultar ferramentas"
                  aria-label="Mostrar ou ocultar ferramentas"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span className="hidden sm:inline">Ferramentas</span>
                  {isSecondaryToolbarOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
              </div>
            </>
          )}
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
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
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
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Seu Perfil e Função na Reunião:
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      'Moderador',
                      'Co-moderador 1',
                      'Co-moderador 2',
                      'Secretário',
                      'Participante',
                    ] as MeetingUserProfileRole[]
                  ).map((roleOption) => {
                    const isCurrentRole = selectedUserRole === roleOption;
                    const optCaps = getMeetingRoleCapabilities(roleOption);
                    return (
                      <button
                        key={roleOption}
                        type="button"
                        onClick={() => setSelectedUserRole(roleOption)}
                        className={`py-1.5 px-1 rounded-lg border text-[10px] font-extrabold transition-all cursor-pointer truncate ${
                          isCurrentRole
                            ? 'bg-[#EA580C] border-amber-300 text-white shadow'
                            : 'bg-[#070D19] border-white/15 text-slate-300 hover:text-white'
                        }`}
                      >
                        {optCaps.shortLabel}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[10px] text-amber-300 font-semibold">
                  {activeRoleCapabilities.functionTitle}:{' '}
                  <span className="text-slate-300 font-normal">
                    {activeRoleCapabilities.functionSummary}
                  </span>
                </p>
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
