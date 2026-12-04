import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Copy,
  Film,
  Image as ImageIcon,
  Link2,
  Lock,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  MonitorUp,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  PhoneOff,
  Play,
  RefreshCw,
  Reply,
  RotateCcw,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { auth, toUserFriendlyError } from '../firebase';
import {
  compressImageDataUrlForDb,
  createOrPersistInteractiveRoomInDb,
  editInteractiveRoomMessageInDb,
  reactInteractiveRoomMessageInDb,
  readAndCompressFileForDb,
  recoverInteractiveRoomMessagesInDb,
  removeInteractiveRoomParticipantFromDb,
  saveInteractiveRoomMediaInDb,
  saveInteractiveRoomMessageInDb,
  sendInteractiveRoomSignalToDb,
  setActiveInteractiveRoomMediaInDb,
  setInteractiveRoomScreenCapturePermissionInDb,
  softDeleteInteractiveRoomMessagesInDb,
  subscribeInteractiveRoomDocument,
  subscribeInteractiveRoomMedia,
  subscribeInteractiveRoomMessages,
  subscribeInteractiveRoomParticipants,
  subscribeInteractiveRoomSignals,
  syncInteractiveVideoPlaybackInDb,
  upsertInteractiveRoomParticipantInDb,
  updateInteractiveRoomShareMetaInDb,
  type InteractiveRoomWebRtcSignal,
} from '../services/interactiveRoomService';
import {
  type DeletedRoomChatRecord,
  type InteractiveRoomChatMessage,
  type InteractiveRoomConfig,
  type InteractiveRoomExtraShortcut,
  type InteractiveRoomMediaItem,
  type InteractiveRoomParticipant,
  ROOM_DELETED_RECOVERY_LIMIT_MS,
  buildInteractiveRoomInviteUrl,
  generateInteractiveRoomId,
  sanitizeInteractiveRoomId,
  syncInteractiveRoomUrlParams,
  clearInteractiveRoomUrlParams,
} from '../types/interactiveRoom';
import { buildRtcConfiguration } from '../services/meetingService';
import { validateMozambiquePhone } from '../firebase';
import { getProvinces } from '../data/mozambiqueLocations';
import { CREDIT_PACKAGES } from '../types/mozfacil';

const QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🙏'] as const;

function clampPipBoxPosition(
  x: number,
  y: number,
  w: number,
  h: number,
  stageW: number,
  stageH: number
) {
  const maxX = Math.max(8, stageW - w - 8);
  const maxY = Math.max(8, stageH - h - 8);
  return {
    x: Math.max(8, Math.min(maxX, x)),
    y: Math.max(8, Math.min(maxY, y)),
    w,
    h,
  };
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatShortTime(): string {
  return new Date().toLocaleTimeString('pt-MZ', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRemainingDays(deletedAtMs: number, nowMs = Date.now()): number {
  const remaining = ROOM_DELETED_RECOVERY_LIMIT_MS - (nowMs - deletedAtMs);
  return Math.max(1, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
}

const RemotePeerAudio: React.FC<{ stream: MediaStream }> = ({ stream }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (audioRef.current && audioRef.current.srcObject !== stream) {
      audioRef.current.srcObject = stream;
      audioRef.current.play().catch(() => {});
    }
  }, [stream]);
  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
};

export interface ReusableInteractiveRoomProps {
  isOpen: boolean;
  config: InteractiveRoomConfig;
  currentUserName?: string;
  currentUserPhone?: string;
  currentUserProvince?: string;
  ownReferralCode?: string;
  isRegisteredUtente?: boolean;
  isPlatformAdmin?: boolean;
  userCreditsBalance?: number;
  onClose: () => void;
  onUpdateRoomConfig?: (nextConfig: InteractiveRoomConfig) => void;
  extraShortcuts?: InteractiveRoomExtraShortcut[];
  extraDrawersSlot?: React.ReactNode;
  headerCenterSlot?: React.ReactNode;
  footerNoticeSlot?: React.ReactNode;
}

export const ReusableInteractiveRoom: React.FC<ReusableInteractiveRoomProps> = ({
  isOpen,
  config,
  currentUserName,
  currentUserPhone,
  currentUserProvince,
  ownReferralCode,
  isRegisteredUtente = false,
  isPlatformAdmin = false,
  userCreditsBalance = 0,
  onClose,
  onUpdateRoomConfig,
  extraShortcuts = [],
  extraDrawersSlot,
  headerCenterSlot,
  footerNoticeSlot,
}) => {
  const safeRoomId = sanitizeInteractiveRoomId(config.roomId);
  const isHeartLinkTheme = config.accentTheme === 'heartlink';

  const sessionKey = `mozfacil_interactive_room_session_v1_${safeRoomId}`;
  const initialSession = useMemo(() => {
    if (typeof window === 'undefined') return { registered: false, otp: false, paid: false };
    try {
      const raw = sessionStorage.getItem(sessionKey);
      if (raw) return JSON.parse(raw) as { registered: boolean; otp: boolean; paid: boolean };
    } catch {
      // ignore
    }
    return { registered: false, otp: false, paid: false };
  }, [sessionKey]);

  const [peerId] = useState(
    () => `peer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const [guestName, setGuestName] = useState(
    () => currentUserName?.trim() || 'Convidado'
  );
  const [guestRegistered, setGuestRegistered] = useState(() => initialSession.registered);
  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regProvince, setRegProvince] = useState('Maputo Cidade');
  const [regOtpInput, setRegOtpInput] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [otpValidated, setOtpValidated] = useState(() => initialSession.otp);
  const [regFeedback, setRegFeedback] = useState<string | null>(null);

  const [hasPaidCredits, setHasPaidCredits] = useState(
    () => initialSession.paid || (userCreditsBalance ?? 0) > 0
  );
  const [selectedCreditPackage, setSelectedCreditPackage] = useState<'pack_1' | 'pack_5' | 'pack_30' | 'pack_100'>('pack_5');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'emola'>('mpesa');
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [paymentFeedback, setPaymentFeedback] = useState<string | null>(null);

  // Sync session state to sessionStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({
          registered: guestRegistered,
          otp: otpValidated,
          paid: hasPaidCredits,
        })
      );
    } catch {
      // ignore
    }
  }, [sessionKey, guestRegistered, otpValidated, hasPaidCredits]);

  // Sync URL params while open
  useEffect(() => {
    if (!isOpen) return;
    syncInteractiveRoomUrlParams({
      roomId: safeRoomId,
      moduleKey: config.moduleKey,
      roomTitle: config.roomTitle,
      hostName: config.hostName || currentUserName,
      hostProvince: config.hostProvince || currentUserProvince,
      referralCode: config.sharedByReferralCode || ownReferralCode,
    });
  }, [isOpen, safeRoomId, config, currentUserName, currentUserProvince, ownReferralCode]);

  useEffect(() => {
    if (isRegisteredUtente && currentUserName?.trim()) {
      const parts = currentUserName.trim().split(' ');
      setRegFirstName(parts[0] || currentUserName);
      setRegLastName(parts.slice(1).join(' ') || 'Utente');
      if (currentUserPhone) setRegPhone(currentUserPhone);
      if (currentUserProvince) setRegProvince(currentUserProvince);
      setOtpValidated(true);
      setGuestRegistered(true);
      setGuestName(currentUserName.trim());
    }
  }, [isRegisteredUtente, currentUserName, currentUserPhone, currentUserProvince]);

  useEffect(() => {
    if ((userCreditsBalance ?? 0) > 0) {
      setHasPaidCredits(true);
    }
  }, [userCreditsBalance]);

  const [roomTitle, setRoomTitle] = useState(config.roomTitle);
  const [roomStartedAtMs, setRoomStartedAtMs] = useState<number>(() => Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    setRoomTitle(config.roomTitle);
  }, [config.roomTitle]);

  useEffect(() => {
    if (currentUserName?.trim()) {
      setGuestName(currentUserName.trim());
    }
  }, [currentUserName]);

  // Real-time participants, WebRTC remote streams & media/chat state
  const [participants, setParticipants] = useState<InteractiveRoomParticipant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>(
    'user'
  );
  const [localCameraReady, setLocalCameraReady] = useState(false);
  const [localCameraStatus, setLocalCameraStatus] = useState<
    'idle' | 'live' | 'no_signal'
  >('idle');
  const [stageFocus, setStageFocus] = useState<'host' | 'local' | 'media'>(
    config.initialSharedMedia ? 'media' : 'host'
  );
  const [localPipHidden, setLocalPipHidden] = useState(false);

  // Gallery & Shared Media (persisted in Firestore)
  const [galleryItems, setGalleryItems] = useState<InteractiveRoomMediaItem[]>(
    config.initialItems || []
  );
  const [sharedMedia, setSharedMedia] = useState<InteractiveRoomMediaItem | null>(
    config.initialSharedMedia || null
  );
  const [sharedPhotoIndex, setSharedPhotoIndex] = useState(0);
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'photo' | 'video'>(
    'all'
  );
  const [mediaUploadFeedback, setMediaUploadFeedback] = useState<string | null>(null);

  // Drawers
  const [shortcutsMenuOpen, setShortcutsMenuOpen] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showCameraPanel, setShowCameraPanel] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);
  const [showInviteSheet, setShowInviteSheet] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  // Screen / Media Capture states & Host Authorization Control
  const [allowScreenCapture, setAllowScreenCapture] = useState<boolean>(
    Boolean(config.allowScreenCapture)
  );
  const [roomCreatedBy, setRoomCreatedBy] = useState<string | null>(null);
  const [togglingCapturePerm, setTogglingCapturePerm] = useState(false);
  const [captureBlockedBanner, setCaptureBlockedBanner] = useState<string | null>(null);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [captureModalOpen, setCaptureModalOpen] = useState(false);
  const [captureActionFeedback, setCaptureActionFeedback] = useState<string | null>(null);

  // Chat state (persisted in Firestore subcollection with 30-day deleted recovery)
  const [messages, setMessages] = useState<InteractiveRoomChatMessage[]>([]);
  const [deletedMessages, setDeletedMessages] = useState<DeletedRoomChatRecord[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [activeMessageMenuId, setActiveMessageMenuId] = useState<string | null>(
    null
  );
  const [showChatDotsMenu, setShowChatDotsMenu] = useState(false);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [replyingTo, setReplyingTo] = useState<InteractiveRoomChatMessage | null>(
    null
  );
  const [editingMsg, setEditingMsg] = useState<InteractiveRoomChatMessage | null>(
    null
  );
  const [showDeletedRecovery, setShowDeletedRecovery] = useState(false);
  const [chatFeedback, setChatFeedback] = useState<string | null>(null);

  // Draggable PiP geometry
  const [localPipBox, setLocalPipBox] = useState<{
    x: number | null;
    y: number;
    w: number;
    h: number;
  }>({ x: null, y: 12, w: 96, h: 128 });
  const [partnerPipBox, setPartnerPipBox] = useState<{
    x: number | null;
    y: number;
    w: number;
    h: number;
  }>({ x: 10, y: 12, w: 92, h: 120 });
  const [activePipDrag, setActivePipDrag] = useState<'local' | 'partner' | null>(
    null
  );

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const localPipVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStageVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteStageVideoRef = useRef<HTMLVideoElement | null>(null);
  const remotePipVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoStreamRef = useRef<MediaStream | null>(null);
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceMapRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const lastVideoSyncMsRef = useRef<number>(0);
  const sharedVideoRef = useRef<HTMLVideoElement | null>(null);
  const isSyncingVideoRef = useRef(false);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const camCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const camVideoCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef<number>(0);
  const showChatRef = useRef<boolean>(showChat);
  showChatRef.current = showChat;
  const guestNameRef = useRef<string>(guestName);
  guestNameRef.current = guestName;

  const pipGestureRef = useRef<{
    target: 'local' | 'partner';
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    w: number;
    h: number;
    moved: boolean;
  } | null>(null);

  const inviteUrl = useMemo(
    () =>
      buildInteractiveRoomInviteUrl({
        roomId: safeRoomId,
        moduleKey: config.moduleKey,
        roomTitle,
      }),
    [safeRoomId, config.moduleKey, roomTitle]
  );

  // Server-backed elapsed room timer
  useEffect(() => {
    if (!isOpen) {
      setElapsedSeconds(0);
      return;
    }
    const tick = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - roomStartedAtMs) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, roomStartedAtMs]);

  // Helper to attach current local audio/video tracks to an RTCPeerConnection
  const attachLocalTracksToPc = (pc: RTCPeerConnection) => {
    const senders = pc.getSenders();
    const audioTrack = localAudioStreamRef.current?.getAudioTracks()[0] || null;
    const videoTrack = localVideoStreamRef.current?.getVideoTracks()[0] || null;

    if (audioTrack) {
      const existingAudio = senders.find((s) => s.track?.kind === 'audio');
      if (existingAudio) {
        void existingAudio.replaceTrack(audioTrack).catch(() => {});
      } else {
        pc.addTrack(audioTrack, localAudioStreamRef.current!);
      }
    }

    if (videoTrack) {
      const existingVideo = senders.find((s) => s.track?.kind === 'video');
      if (existingVideo) {
        void existingVideo.replaceTrack(videoTrack).catch(() => {});
      } else {
        pc.addTrack(videoTrack, localVideoStreamRef.current!);
      }
    }
  };

  // Sync tracks whenever local mic or cam changes across all active peers
  const syncAllPeerSenders = async (
    kind: 'audio' | 'video',
    track: MediaStreamTrack | null,
    stream: MediaStream | null
  ) => {
    const entries = Array.from(peerConnectionsRef.current.entries());
    await Promise.all(
      entries.map(async ([remotePeerId, pc]) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === kind);
        if (sender) {
          await sender.replaceTrack(track).catch(() => {});
        } else if (track && stream) {
          pc.addTrack(track, stream);
          if (pc.signalingState === 'stable') {
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              await sendInteractiveRoomSignalToDb(safeRoomId, {
                type: 'offer',
                fromPeerId: peerId,
                toPeerId: remotePeerId,
                fromName: guestNameRef.current.trim() || 'Participante',
                sdp: { type: offer.type, sdp: offer.sdp || '' },
              });
            } catch {
              // ignore transient renegotiation failure
            }
          }
        }
      })
    );
  };

  // Helper to create / retrieve RTCPeerConnection for a remote peer
  const getOrCreatePeerConnection = (remotePeerId: string): RTCPeerConnection => {
    const existing = peerConnectionsRef.current.get(remotePeerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(buildRtcConfiguration());
    peerConnectionsRef.current.set(remotePeerId, pc);
    attachLocalTracksToPc(pc);

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      void sendInteractiveRoomSignalToDb(safeRoomId, {
        type: 'ice-candidate',
        fromPeerId: peerId,
        toPeerId: remotePeerId,
        fromName: guestNameRef.current.trim() || 'Participante',
        candidate: {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? null,
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
          usernameFragment: event.candidate.usernameFragment ?? null,
        },
      });
    };

    pc.ontrack = (event) => {
      const incomingStream =
        (event.streams && event.streams[0]) || new MediaStream([event.track]);
      setRemoteStreams((prev) => ({
        ...prev,
        [remotePeerId]: incomingStream,
      }));
    };

    pc.onconnectionstatechange = () => {
      if (
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed' ||
        pc.connectionState === 'disconnected'
      ) {
        if (pc.connectionState === 'closed') {
          setRemoteStreams((prev) => {
            if (!prev[remotePeerId]) return prev;
            const next = { ...prev };
            delete next[remotePeerId];
            return next;
          });
        }
      }
    };

    return pc;
  };

  // Main Firestore Lifecycle: room document, messages, media, participants & WebRTC signals
  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const bootstrapRoom = async () => {
      try {
        const persisted = await createOrPersistInteractiveRoomInDb(
          config,
          guestNameRef.current
        );
        if (!active) return;
        setRoomStartedAtMs(persisted.startedAtMs);
        if (persisted.roomTitle) setRoomTitle(persisted.roomTitle);
        if (persisted.createdBy) setRoomCreatedBy(persisted.createdBy);
        setAllowScreenCapture(Boolean(persisted.allowScreenCapture));
        if (persisted.activeMedia) {
          setSharedMedia(persisted.activeMedia);
          setStageFocus('media');
        }
        await upsertInteractiveRoomParticipantInDb(safeRoomId, {
          peerId,
          name: (guestNameRef.current.trim() || 'Convidado').slice(0, 120),
          roleLabel: currentUserName ? 'Participante' : 'Convidado',
          isOnline: true,
          isMuted: !micOn,
          isCamOn: camOn,
        });
        await sendInteractiveRoomSignalToDb(safeRoomId, {
          type: 'peer-hello',
          fromPeerId: peerId,
          toPeerId: '*',
          fromName: guestNameRef.current.trim() || 'Convidado',
        });
      } catch (err) {
        if (active) {
          setChatFeedback(
            toUserFriendlyError(err, 'Erro ao ligar à sala na base de dados.')
          );
        }
      }
    };

    void bootstrapRoom();

    const unsubRoom = subscribeInteractiveRoomDocument(safeRoomId, (snap) => {
      setRoomStartedAtMs(snap.startedAtMs);
      if (snap.roomTitle) setRoomTitle(snap.roomTitle);
      if (snap.createdBy) setRoomCreatedBy(snap.createdBy);
      setAllowScreenCapture(Boolean(snap.allowScreenCapture));
      setSharedMedia(snap.activeMedia || null);
      if (!snap.activeMedia) {
        setStageFocus((prev) => (prev === 'media' ? 'host' : prev));
      }

      if (
        snap.videoSyncState &&
        snap.videoSyncState.byPeerId !== peerId &&
        snap.videoSyncState.updatedAtMs > lastVideoSyncMsRef.current &&
        sharedVideoRef.current
      ) {
        lastVideoSyncMsRef.current = snap.videoSyncState.updatedAtMs;
        const vEl = sharedVideoRef.current;
        isSyncingVideoRef.current = true;
        if (Math.abs(vEl.currentTime - snap.videoSyncState.currentTime) > 0.8) {
          vEl.currentTime = snap.videoSyncState.currentTime;
        }
        if (snap.videoSyncState.action === 'play') {
          vEl.play().catch(() => {});
        } else if (snap.videoSyncState.action === 'pause') {
          vEl.pause();
        }
        isSyncingVideoRef.current = false;
      }
    });

    const unsubMsgs = subscribeInteractiveRoomMessages(
      safeRoomId,
      peerId,
      ({ activeMessages, recoverableDeleted: rec }) => {
        if (!showChatRef.current && activeMessages.length > prevMsgCountRef.current) {
          setUnreadChatCount(
            (c) => c + (activeMessages.length - prevMsgCountRef.current)
          );
        }
        prevMsgCountRef.current = activeMessages.length;
        setMessages(activeMessages);
        setDeletedMessages(rec);
      }
    );

    const unsubMedia = subscribeInteractiveRoomMedia(safeRoomId, (items) => {
      setGalleryItems(items);
    });

    const unsubParticipants = subscribeInteractiveRoomParticipants(
      safeRoomId,
      (list) => {
        setParticipants(list);

        // Initiate WebRTC connections cleanly to newly discovered remote peers
        list.forEach((p) => {
          if (p.peerId === peerId) return;
          if (!peerConnectionsRef.current.has(p.peerId) && peerId < p.peerId) {
            const pc = getOrCreatePeerConnection(p.peerId);
            void (async () => {
              try {
                const offer = await pc.createOffer({
                  offerToReceiveAudio: true,
                  offerToReceiveVideo: true,
                });
                await pc.setLocalDescription(offer);
                await sendInteractiveRoomSignalToDb(safeRoomId, {
                  type: 'offer',
                  fromPeerId: peerId,
                  toPeerId: p.peerId,
                  fromName: guestNameRef.current.trim() || 'Convidado',
                  sdp: { type: offer.type, sdp: offer.sdp || '' },
                });
              } catch {
                // Retry via signaling on hello
              }
            })();
          }
        });

        // Cleanup peers that left
        const activeIds = new Set(list.map((p) => p.peerId));
        peerConnectionsRef.current.forEach((pc, remoteId) => {
          if (!activeIds.has(remoteId)) {
            pc.close();
            peerConnectionsRef.current.delete(remoteId);
            setRemoteStreams((prev) => {
              if (!prev[remoteId]) return prev;
              const next = { ...prev };
              delete next[remoteId];
              return next;
            });
          }
        });
      }
    );

    const unsubSignals = subscribeInteractiveRoomSignals(
      safeRoomId,
      peerId,
      (sig: InteractiveRoomWebRtcSignal) => {
        void (async () => {
          if (sig.type === 'peer-leave') {
            const existing = peerConnectionsRef.current.get(sig.fromPeerId);
            if (existing) {
              existing.close();
              peerConnectionsRef.current.delete(sig.fromPeerId);
            }
            setRemoteStreams((prev) => {
              if (!prev[sig.fromPeerId]) return prev;
              const next = { ...prev };
              delete next[sig.fromPeerId];
              return next;
            });
            return;
          }

          if (sig.type === 'peer-hello') {
            if (!peerConnectionsRef.current.has(sig.fromPeerId) && peerId < sig.fromPeerId) {
              const pc = getOrCreatePeerConnection(sig.fromPeerId);
              const offer = await pc.createOffer({
                offerToReceiveAudio: true,
                offerToReceiveVideo: true,
              });
              await pc.setLocalDescription(offer);
              await sendInteractiveRoomSignalToDb(safeRoomId, {
                type: 'offer',
                fromPeerId: peerId,
                toPeerId: sig.fromPeerId,
                fromName: guestNameRef.current.trim() || 'Convidado',
                sdp: { type: offer.type, sdp: offer.sdp || '' },
              });
            }
            return;
          }

          const pc = getOrCreatePeerConnection(sig.fromPeerId);

          if (sig.type === 'offer' && sig.sdp) {
            if (pc.signalingState !== 'stable') {
              await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
            }
            await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
            const queued = pendingIceMapRef.current.get(sig.fromPeerId) || [];
            pendingIceMapRef.current.delete(sig.fromPeerId);
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendInteractiveRoomSignalToDb(safeRoomId, {
              type: 'answer',
              fromPeerId: peerId,
              toPeerId: sig.fromPeerId,
              fromName: guestNameRef.current.trim() || 'Convidado',
              sdp: { type: answer.type, sdp: answer.sdp || '' },
            });
          } else if (sig.type === 'answer' && sig.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
            const queued = pendingIceMapRef.current.get(sig.fromPeerId) || [];
            pendingIceMapRef.current.delete(sig.fromPeerId);
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
          } else if (sig.type === 'ice-candidate' && sig.candidate) {
            if (pc.remoteDescription) {
              await pc
                .addIceCandidate(new RTCIceCandidate(sig.candidate))
                .catch(() => {});
            } else {
              const list = pendingIceMapRef.current.get(sig.fromPeerId) || [];
              list.push(sig.candidate);
              pendingIceMapRef.current.set(sig.fromPeerId, list);
            }
          }
        })();
      }
    );

    const heartbeatId = window.setInterval(() => {
      void upsertInteractiveRoomParticipantInDb(safeRoomId, {
        peerId,
        name: (guestNameRef.current.trim() || 'Convidado').slice(0, 120),
        roleLabel: currentUserName ? 'Participante' : 'Convidado',
        isOnline: true,
        isMuted: !micOn,
        isCamOn: camOn,
      });
    }, 25_000);

    return () => {
      active = false;
      window.clearInterval(heartbeatId);
      unsubRoom();
      unsubMsgs();
      unsubMedia();
      unsubParticipants();
      unsubSignals();
      void sendInteractiveRoomSignalToDb(safeRoomId, {
        type: 'peer-leave',
        fromPeerId: peerId,
        toPeerId: '*',
        fromName: guestNameRef.current.trim() || 'Convidado',
      });
      void removeInteractiveRoomParticipantFromDb(safeRoomId, peerId);
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
      setRemoteStreams({});
    };
  }, [isOpen, safeRoomId, peerId]);

  // Sync participant mic/cam/name changes immediately to Firestore
  useEffect(() => {
    if (!isOpen) return;
    void upsertInteractiveRoomParticipantInDb(safeRoomId, {
      peerId,
      name: (guestName.trim() || 'Convidado').slice(0, 120),
      roleLabel: currentUserName ? 'Participante' : 'Convidado',
      isOnline: true,
      isMuted: !micOn,
      isCamOn: camOn,
    });
  }, [isOpen, safeRoomId, peerId, guestName, micOn, camOn, currentUserName]);

  // Real Microphone Audio Acquisition & Live Mute Toggle
  useEffect(() => {
    let active = true;

    if (!isOpen) {
      if (localAudioStreamRef.current) {
        localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        localAudioStreamRef.current = null;
      }
      return;
    }

    if (localAudioStreamRef.current) {
      localAudioStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = micOn;
      });
      return;
    }

    if (!micOn || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return;
    }

    const startMic = async () => {
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
          },
          video: false,
        });
        if (!active) {
          audioStream.getTracks().forEach((t) => t.stop());
          return;
        }
        localAudioStreamRef.current = audioStream;
        const audioTrack = audioStream.getAudioTracks()[0] || null;
        if (audioTrack) {
          audioTrack.enabled = micOn;
          await syncAllPeerSenders('audio', audioTrack, audioStream);
        }
      } catch {
        // User denied mic permission or unavailable
      }
    };

    void startMic();

    return () => {
      active = false;
    };
  }, [isOpen, micOn, safeRoomId]);

  // Stop audio stream completely when room closes
  useEffect(() => {
    if (isOpen) return;
    if (localAudioStreamRef.current) {
      localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      localAudioStreamRef.current = null;
    }
  }, [isOpen]);

  // Real Local Camera WebRTC stream (Frontal / Exterior switching + sender replaceTrack)
  useEffect(() => {
    let active = true;
    const stopCam = () => {
      if (localVideoStreamRef.current) {
        localVideoStreamRef.current.getTracks().forEach((t) => t.stop());
        localVideoStreamRef.current = null;
      }
      if (localPipVideoRef.current) localPipVideoRef.current.srcObject = null;
      if (localStageVideoRef.current) localStageVideoRef.current.srcObject = null;
      setLocalCameraReady(false);
    };

    if (!isOpen || !camOn) {
      stopCam();
      setLocalCameraStatus('idle');
      void syncAllPeerSenders('video', null, null);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setLocalCameraStatus('no_signal');
      return;
    }

    const startCam = async () => {
      stopCam();
      try {
        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { exact: cameraFacingMode } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: cameraFacingMode } },
            audio: false,
          });
        }
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localVideoStreamRef.current = stream;
        if (localPipVideoRef.current) {
          localPipVideoRef.current.srcObject = stream;
          localPipVideoRef.current.play().catch(() => {});
        }
        if (localStageVideoRef.current) {
          localStageVideoRef.current.srcObject = stream;
          localStageVideoRef.current.play().catch(() => {});
        }
        const videoTrack = stream.getVideoTracks()[0] || null;
        if (videoTrack) {
          await syncAllPeerSenders('video', videoTrack, stream);
        }
        setLocalCameraReady(true);
        setLocalCameraStatus('live');
      } catch {
        if (active) {
          setLocalCameraReady(false);
          setLocalCameraStatus('no_signal');
        }
      }
    };

    void startCam();

    return () => {
      active = false;
      stopCam();
    };
  }, [isOpen, camOn, cameraFacingMode, safeRoomId]);

  // Re-attach local camera stream when swapping PiP <-> Main Stage
  useEffect(() => {
    const stream = localVideoStreamRef.current;
    if (!isOpen || !camOn || !stream) return;
    if (localPipVideoRef.current && localPipVideoRef.current.srcObject !== stream) {
      localPipVideoRef.current.srcObject = stream;
      localPipVideoRef.current.play().catch(() => {});
    }
    if (
      localStageVideoRef.current &&
      localStageVideoRef.current.srcObject !== stream
    ) {
      localStageVideoRef.current.srcObject = stream;
      localStageVideoRef.current.play().catch(() => {});
    }
  }, [isOpen, camOn, stageFocus, localPipHidden]);

  // Attach primary remote participant video stream to stage / remote PiP
  const remoteStreamEntries = Object.entries(remoteStreams);
  const primaryRemoteEntry = remoteStreamEntries.find(([, s]) =>
    s.getVideoTracks().some((t) => t.readyState === 'live')
  ) || remoteStreamEntries[0];
  const primaryRemotePeerId = primaryRemoteEntry?.[0] || null;
  const primaryRemoteStream = primaryRemoteEntry?.[1] || null;
  const primaryRemoteHasVideo = Boolean(
    primaryRemoteStream
      ?.getVideoTracks()
      .some((t) => t.readyState === 'live' && t.enabled)
  );
  const primaryRemoteParticipant = primaryRemotePeerId
    ? participants.find((p) => p.peerId === primaryRemotePeerId) || null
    : null;

  useEffect(() => {
    if (!primaryRemoteStream) return;
    if (
      remoteStageVideoRef.current &&
      remoteStageVideoRef.current.srcObject !== primaryRemoteStream
    ) {
      remoteStageVideoRef.current.srcObject = primaryRemoteStream;
      remoteStageVideoRef.current.play().catch(() => {});
    }
    if (
      remotePipVideoRef.current &&
      remotePipVideoRef.current.srcObject !== primaryRemoteStream
    ) {
      remotePipVideoRef.current.srcObject = primaryRemoteStream;
      remotePipVideoRef.current.play().catch(() => {});
    }
  }, [primaryRemoteStream, stageFocus, sharedMedia]);

  useEffect(() => {
    if (showChat && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, showChat]);

  const closeAllDrawers = () => {
    setShowChat(false);
    setShowCameraPanel(false);
    setShowGallery(false);
    setShowParticipants(false);
    setShowInviteSheet(false);
    setShowMore(false);
    setActiveMessageMenuId(null);
    setShowChatDotsMenu(false);
    setShowDeletedRecovery(false);
    setMultiSelectMode(false);
    setSelectedMessageIds([]);
  };

  const handleShareMedia = (item: InteractiveRoomMediaItem) => {
    setSharedMedia(item);
    setSharedPhotoIndex(0);
    setStageFocus('media');
    setShowGallery(false);
    setShortcutsMenuOpen(false);
    void setActiveInteractiveRoomMediaInDb(safeRoomId, item);
  };

  const handleCloseSharedMedia = () => {
    setSharedMedia(null);
    setStageFocus((prev) => (prev === 'media' ? 'host' : prev));
    void setActiveInteractiveRoomMediaInDb(safeRoomId, null);
  };

  const isRoomAdmin = Boolean(
    isPlatformAdmin ||
      config.isHostSession ||
      (auth.currentUser?.uid &&
        roomCreatedBy &&
        auth.currentUser.uid === roomCreatedBy)
  );
  const canCaptureScreen = isRoomAdmin || allowScreenCapture;

  useEffect(() => {
    if (!isOpen || canCaptureScreen) return;
    const handleScreenshotKey = (e: KeyboardEvent) => {
      const isPrintScreen = e.key === 'PrintScreen';
      const isMacShot =
        e.metaKey && e.shiftKey && ['3', '4', '5'].includes(e.key);
      const isWinSnip =
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 's';
      if (isPrintScreen || isMacShot || isWinSnip) {
        e.preventDefault();
        setCaptureModalOpen(false);
        setCaptureBlockedBanner(
          'Captura de tela bloqueada: não está autorizado pelo administrador da sala.'
        );
      }
    };
    window.addEventListener('keydown', handleScreenshotKey);
    window.addEventListener('keyup', handleScreenshotKey);
    return () => {
      window.removeEventListener('keydown', handleScreenshotKey);
      window.removeEventListener('keyup', handleScreenshotKey);
    };
  }, [isOpen, canCaptureScreen]);

  const handleToggleScreenCapturePermission = async () => {
    if (!isRoomAdmin || togglingCapturePerm) return;
    const nextValue = !allowScreenCapture;
    setTogglingCapturePerm(true);
    try {
      await setInteractiveRoomScreenCapturePermissionInDb(safeRoomId, nextValue);
      setAllowScreenCapture(nextValue);
      setCaptureBlockedBanner(
        nextValue
          ? 'Permissão ativada: os participantes já podem fotografar a tela.'
          : 'Permissão desativada: captura de tela bloqueada para participantes.'
      );
    } catch (err) {
      setCaptureBlockedBanner(
        toUserFriendlyError(err, 'Não foi possível atualizar a permissão da sala.')
      );
    } finally {
      setTogglingCapturePerm(false);
    }
  };

  const handleCaptureScreenClick = async () => {
    if (!canCaptureScreen) {
      setCaptureModalOpen(false);
      setCaptureBlockedBanner(
        'Não autorizado: o administrador da sala não autorizou fotografar ou tirar screenshot da tela.'
      );
      return;
    }
    try {
      let dataUrl = '';
      if (sharedMedia?.type === 'photo' && sharedMedia.url) {
        dataUrl = sharedMedia.url;
      } else if (sharedVideoRef.current) {
        const v = sharedVideoRef.current;
        const canvas = document.createElement('canvas');
        canvas.width = v.videoWidth || 1280;
        canvas.height = v.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        }
      } else if (currentSharedPhotoUrl) {
        dataUrl = currentSharedPhotoUrl;
      }

      if (dataUrl) {
        const compressed = await compressImageDataUrlForDb(dataUrl);
        setCapturedPhotoUrl(compressed || dataUrl);
        setCaptureActionFeedback(null);
        setCaptureBlockedBanner(null);
        setCaptureModalOpen(true);
      }
    } catch {
      if (currentSharedPhotoUrl) {
        setCapturedPhotoUrl(currentSharedPhotoUrl);
        setCaptureActionFeedback(null);
        setCaptureBlockedBanner(null);
        setCaptureModalOpen(true);
      }
    }
  };

  const handleSendCapturedToGallery = async () => {
    if (!capturedPhotoUrl) return;
    try {
      setCaptureActionFeedback('A enviar para a galeria...');
      const newItem = {
        id: generateInteractiveRoomId('cap'),
        type: 'photo' as const,
        title: `${sharedMedia?.title || roomTitle} (Foto)`,
        subtitle: `Capturado por ${guestNameRef.current || 'Participante'}`,
        url: capturedPhotoUrl,
      };
      await saveInteractiveRoomMediaInDb({
        roomId: safeRoomId,
        item: newItem,
        uploadedByPeerId: peerId,
        uploadedByName: guestNameRef.current || 'Participante',
        setActive: true,
      });
      setCaptureActionFeedback('Guardado na galeria com sucesso!');
      setTimeout(() => {
        setCaptureModalOpen(false);
        setCapturedPhotoUrl(null);
        setCaptureActionFeedback(null);
      }, 1100);
    } catch {
      setCaptureActionFeedback('Erro ao enviar para a galeria.');
    }
  };

  const handleShareCapturedExternal = async () => {
    if (!capturedPhotoUrl) return;
    try {
      setCaptureActionFeedback('A partilhar...');
      if (typeof navigator !== 'undefined' && navigator.share) {
        let fileToShare: File | null = null;
        try {
          const res = await fetch(capturedPhotoUrl);
          const blob = await res.blob();
          fileToShare = new File([blob], 'captura_sala.jpg', { type: 'image/jpeg' });
        } catch {
          // ignore
        }

        if (fileToShare && navigator.canShare && navigator.canShare({ files: [fileToShare] })) {
          await navigator.share({
            title: sharedMedia?.title || roomTitle,
            text: 'Captura da tela da sala MozFácil',
            files: [fileToShare],
          });
          setCaptureActionFeedback('Partilhado com sucesso!');
          setTimeout(() => setCaptureModalOpen(false), 1100);
          return;
        }

        await navigator.share({
          title: sharedMedia?.title || roomTitle,
          url: capturedPhotoUrl,
        });
        setCaptureActionFeedback('Partilhado com sucesso!');
        setTimeout(() => setCaptureModalOpen(false), 1100);
        return;
      }

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(capturedPhotoUrl);
        setCaptureActionFeedback('Link da imagem copiado!');
      } else {
        setCaptureActionFeedback('Partilha concluída.');
      }
      setTimeout(() => setCaptureModalOpen(false), 1200);
    } catch {
      setCaptureActionFeedback('Partilha cancelada.');
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setMediaUploadFeedback(null);
    const savedItems: InteractiveRoomMediaItem[] = [];

    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      try {
        const result = await readAndCompressFileForDb(file);
        if (!result.ok || !result.url) {
          setMediaUploadFeedback(result.error || 'Falha ao guardar ficheiro.');
          continue;
        }
        const cleanTitle =
          file.name.replace(/\.[^/.]+$/, '') || (result.isVideo ? 'Vídeo' : 'Foto');
        const newItem: InteractiveRoomMediaItem = {
          id: `media_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          type: result.isVideo ? 'video' : 'photo',
          title: cleanTitle,
          url: result.url,
          photos: result.isVideo ? undefined : [result.url],
          isLocalObjectUrl: false,
        };
        const persisted = await saveInteractiveRoomMediaInDb({
          roomId: safeRoomId,
          item: newItem,
          uploadedByPeerId: peerId,
          uploadedByName: guestName.trim() || 'Participante',
          setActive: idx === 0,
        });
        savedItems.push(persisted);
      } catch (err) {
        setMediaUploadFeedback(
          toUserFriendlyError(err, 'Erro ao guardar mídia na base de dados.')
        );
      }
    }

    if (savedItems[0]) {
      setSharedMedia(savedItems[0]);
      setSharedPhotoIndex(0);
      setStageFocus('media');
      setShowGallery(false);
      setShowCameraPanel(false);
    }
  };

  const handleSwitchCameraFacing = () => {
    setCamOn(true);
    setLocalPipHidden(false);
    setCameraFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleCaptureCameraPhoto = async () => {
    if (!canCaptureScreen) {
      setCaptureBlockedBanner(
        'Não autorizado: o administrador da sala não autorizou fotografar ou tirar screenshot da tela.'
      );
      return;
    }
    const videoEl = localPipVideoRef.current || localStageVideoRef.current;
    if (
      camOn &&
      localCameraReady &&
      videoEl &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0
    ) {
      const canvas = document.createElement('canvas');
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const rawDataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const compressedUrl = await compressImageDataUrlForDb(rawDataUrl);
        if (compressedUrl) {
          const snapItem: InteractiveRoomMediaItem = {
            id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            type: 'photo',
            title: 'Foto da Câmara',
            url: compressedUrl,
            photos: [compressedUrl],
            isLocalObjectUrl: false,
          };
          try {
            const persisted = await saveInteractiveRoomMediaInDb({
              roomId: safeRoomId,
              item: snapItem,
              uploadedByPeerId: peerId,
              uploadedByName: guestName.trim() || 'Participante',
              setActive: true,
            });
            setSharedMedia(persisted);
            setSharedPhotoIndex(0);
            setStageFocus('media');
            setShowCameraPanel(false);
            return;
          } catch (err) {
            setMediaUploadFeedback(
              toUserFriendlyError(err, 'Erro ao guardar foto na sala.')
            );
          }
        }
      }
    }
    camCaptureInputRef.current?.click();
  };

  const handleVideoPlaybackSync = (action: 'play' | 'pause' | 'seek') => {
    if (isSyncingVideoRef.current || !sharedVideoRef.current) return;
    void syncInteractiveVideoPlaybackInDb(
      safeRoomId,
      peerId,
      action,
      sharedVideoRef.current.currentTime
    );
  };

  const handleCopyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setLinkCopied(true);
    } catch {
      setLinkCopied(false);
    }
  };

  const handleShareInviteLink = async () => {
    const shareTitle = roomTitle || 'Sala MozFácil';
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    await handleCopyInviteLink();
  };

  const handleRegenerateInviteLink = async () => {
    const nextRoomId = generateInteractiveRoomId(config.moduleKey);
    const nextCfg: InteractiveRoomConfig = {
      ...config,
      roomId: nextRoomId,
      roomTitle,
    };
    setLinkCopied(false);
    await createOrPersistInteractiveRoomInDb(nextCfg, guestName).catch(() => {});
    onUpdateRoomConfig?.(nextCfg);
  };

  // Draggable PiP Pointer handlers
  const handlePipPointerDown = (
    target: 'local' | 'partner',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.stopPropagation();
    const stageEl = stageContainerRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const box = target === 'local' ? localPipBox : partnerPipBox;
    const resolvedX =
      box.x === null ? Math.max(8, rect.width - box.w - 10) : box.x;

    e.currentTarget.setPointerCapture(e.pointerId);
    setActivePipDrag(target);
    pipGestureRef.current = {
      target,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: resolvedX,
      origY: box.y,
      w: box.w,
      h: box.h,
      moved: false,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = pipGestureRef.current;
    const stageEl = stageContainerRef.current;
    if (!g || g.pointerId !== e.pointerId || !stageEl) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.hypot(dx, dy) > 5) g.moved = true;
    if (!g.moved) return;
    const rect = stageEl.getBoundingClientRect();
    const clamped = clampPipBoxPosition(
      g.origX + dx,
      g.origY + dy,
      g.w,
      g.h,
      rect.width,
      rect.height
    );
    if (g.target === 'local') {
      setLocalPipBox(clamped);
    } else {
      setPartnerPipBox(clamped);
    }
  };

  const handlePipPointerUp = (
    target: 'local' | 'partner',
    onTap: () => void,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const g = pipGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const wasTap = !g.moved;
    pipGestureRef.current = null;
    setActivePipDrag(null);
    if (wasTap && g.target === target) {
      onTap();
    }
  };

  // Real Firestore Chat Handlers
  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = chatInput.trim();
    if (!cleanText) return;

    if (editingMsg) {
      const targetId = editingMsg.id;
      setEditingMsg(null);
      setChatInput('');
      try {
        await editInteractiveRoomMessageInDb(safeRoomId, targetId, cleanText);
      } catch (err) {
        setChatFeedback(toUserFriendlyError(err, 'Erro ao editar mensagem.'));
      }
      return;
    }

    const newMsg: InteractiveRoomChatMessage = {
      id: `rm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      senderId: peerId,
      sender: 'me',
      senderName: guestName.trim() || 'Convidado',
      text: cleanText,
      time: formatShortTime(),
      replyTo: replyingTo
        ? {
            id: replyingTo.id,
            senderName:
              replyingTo.sender === 'me' ? 'Você' : replyingTo.senderName,
            text: replyingTo.text,
          }
        : undefined,
    };

    setChatInput('');
    setReplyingTo(null);
    try {
      await saveInteractiveRoomMessageInDb(safeRoomId, newMsg);
    } catch (err) {
      setChatFeedback(toUserFriendlyError(err, 'Erro ao enviar mensagem.'));
    }
  };

  const handleDeleteMessagesByIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setSelectedMessageIds([]);
    setMultiSelectMode(false);
    setActiveMessageMenuId(null);
    await softDeleteInteractiveRoomMessagesInDb(safeRoomId, ids);
  };

  const handleRecoverDeletedMessages = async (ids?: string[]) => {
    const nowMs = Date.now();
    const valid = deletedMessages.filter(
      (entry) => nowMs - entry.deletedAt <= ROOM_DELETED_RECOVERY_LIMIT_MS
    );
    const targetSet = ids ? new Set(ids) : null;
    const toRestore = valid.filter((e) =>
      targetSet ? targetSet.has(e.message.id) : true
    );
    if (toRestore.length === 0) return;
    await recoverInteractiveRoomMessagesInDb(safeRoomId, toRestore);
    setShowDeletedRecovery(false);
  };

  if (!isOpen) return null;

  const effectiveHasCredits = hasPaidCredits || (userCreditsBalance ?? 0) > 0;

  if (guestRegistered && !effectiveHasCredits) {
    const handleProcessPayment = () => {
      setPaymentProcessing(true);
      setPaymentFeedback('A processar pagamento via M-Pesa / e-Mola...');
      window.setTimeout(() => {
        setPaymentProcessing(false);
        setHasPaidCredits(true);
        setPaymentFeedback('Pagamento confirmado com sucesso! Entrando na sala...');
      }, 1200);
    };

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pagamento de Créditos de Participação"
        className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      >
        <div className={`w-full max-w-md rounded-3xl ${isHeartLinkTheme ? 'bg-[#19060d] border-amber-400/50 text-white' : 'bg-white border-slate-200 text-slate-900'} border p-5 sm:p-6 shadow-2xl space-y-4`}>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${isHeartLinkTheme ? 'bg-rose-500/20 text-amber-300 border border-amber-400/50' : 'bg-[#FF6B00]/20 text-[#FF8C1A] border border-[#FF6B00]/50'}`}>
                <Coins className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider opacity-70 truncate">
                  {roomTitle || 'Sala Interativa'}
                </div>
                <div className="text-sm font-black truncate">Créditos de Participação</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold opacity-85 leading-relaxed">
              O seu saldo atual de créditos na plataforma é <span className="text-amber-400 font-extrabold">0 créditos</span>. Para aceder e participar nesta sala, efectue o pagamento do pacote de participação:
            </p>

            <div className="grid grid-cols-2 gap-2">
              {CREDIT_PACKAGES.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedCreditPackage(pkg.id)}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                    selectedCreditPackage === pkg.id
                      ? isHeartLinkTheme
                        ? 'bg-amber-500/25 border-amber-400 text-white'
                        : 'bg-[#FF6B00]/15 border-[#FF6B00] text-slate-900 font-bold'
                      : 'bg-white/5 border-white/15 opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="text-xs font-black">{pkg.creditsLabel}</div>
                  <div className={`text-xs font-extrabold ${isHeartLinkTheme ? 'text-amber-300' : 'text-[#FF6B00]'}`}>
                    {pkg.durationLabel}
                  </div>
                </button>
              ))}
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="block text-[11px] font-extrabold uppercase tracking-wide opacity-80">
                Método de Pagamento
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('mpesa')}
                  className={`h-10 rounded-xl border text-xs font-black cursor-pointer transition ${
                    paymentMethod === 'mpesa'
                      ? 'bg-red-600 text-white border-red-500'
                      : 'bg-white/10 border-white/15 text-white/80'
                  }`}
                >
                  M-Pesa (Vodacom)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('emola')}
                  className={`h-10 rounded-xl border text-xs font-black cursor-pointer transition ${
                    paymentMethod === 'emola'
                      ? 'bg-orange-600 text-white border-orange-500'
                      : 'bg-white/10 border-white/15 text-white/80'
                  }`}
                >
                  e-Mola (Movitel)
                </button>
              </div>
            </div>

            {paymentFeedback && (
              <div className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs font-bold text-amber-200 text-center">
                {paymentFeedback}
              </div>
            )}

            <button
              type="button"
              disabled={paymentProcessing}
              onClick={handleProcessPayment}
              className={`w-full h-11 rounded-xl text-sm font-black flex items-center justify-center gap-2 cursor-pointer shadow-lg transition disabled:opacity-50 ${
                isHeartLinkTheme
                  ? 'bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 text-white'
                  : 'bg-[#FF6B00] hover:bg-[#EA580C] text-white'
              }`}
            >
              {paymentProcessing ? (
                <span>A processar pagamento...</span>
              ) : (
                <>
                  <Coins className="w-4 h-4" />
                  <span>Pagar e Entrar na Sala</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!guestRegistered) {
    const handleSendOtp = () => {
      const phoneCheck = validateMozambiquePhone(regPhone);
      if (!phoneCheck.valid) {
        setRegFeedback(phoneCheck.error || 'Número de telemóvel moçambicano inválido.');
        return;
      }
      const code = String(Math.floor(1000 + Math.random() * 9000));
      setGeneratedOtp(code);
      setRegFeedback(`Código OTP enviado por SMS (Simulação): ${code}`);
    };

    const handleVerifyOtp = () => {
      if (!regOtpInput.trim() || regOtpInput.trim() !== generatedOtp) {
        setRegFeedback('Código OTP incorreto. Solicite ou verifique o código enviado.');
        return;
      }
      setOtpValidated(true);
      setRegFeedback('Contacto confirmado com sucesso via OTP!');
    };

    const handleCompleteRegistration = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!regFirstName.trim() || !regLastName.trim()) {
        setRegFeedback('Por favor preencha o seu nome e apelido.');
        return;
      }
      const phoneCheck = validateMozambiquePhone(regPhone);
      if (!phoneCheck.valid) {
        setRegFeedback(phoneCheck.error || 'Contacto telefónico inválido.');
        return;
      }
      if (!otpValidated) {
        setRegFeedback('Confirme o contacto por OTP antes de entrar na sala.');
        return;
      }

      const fullName = `${regFirstName.trim()} ${regLastName.trim()}`;
      setGuestName(fullName);
      setGuestRegistered(true);

      try {
        await upsertInteractiveRoomParticipantInDb(safeRoomId, {
          peerId,
          name: fullName.slice(0, 120),
          roleLabel: `Local: ${regProvince}`,
          isOnline: true,
          isMuted: !micOn,
          isCamOn: camOn,
        });
      } catch {
        // non-fatal
      }
    };

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Registo Obrigatório para Entrar na Sala"
        className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      >
        <div className={`w-full max-w-md rounded-3xl ${isHeartLinkTheme ? 'bg-[#19060d] border-amber-400/50 text-white' : 'bg-white border-slate-200 text-slate-900'} border p-5 sm:p-6 shadow-2xl space-y-4`}>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${isHeartLinkTheme ? 'bg-rose-500/20 text-amber-300 border border-amber-400/50' : 'bg-[#FF6B00]/20 text-[#FF8C1A] border border-[#FF6B00]/50'}`}>
                <Users className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider opacity-70 truncate">
                  {roomTitle || 'Sala Interativa'}
                </div>
                <div className="text-sm font-black truncate">Registo de Convidado</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={(e) => void handleCompleteRegistration(e)} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-extrabold uppercase tracking-wide opacity-80">
                  Nome
                </label>
                <input
                  type="text"
                  value={regFirstName}
                  onChange={(e) => setRegFirstName(e.target.value)}
                  placeholder="Ex: Carlos"
                  maxLength={60}
                  required
                  className="w-full h-10 px-3 rounded-xl text-xs font-bold bg-white/10 border border-white/20 outline-none focus:border-amber-400"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-extrabold uppercase tracking-wide opacity-80">
                  Apelido
                </label>
                <input
                  type="text"
                  value={regLastName}
                  onChange={(e) => setRegLastName(e.target.value)}
                  placeholder="Ex: Mondlane"
                  maxLength={60}
                  required
                  className="w-full h-10 px-3 rounded-xl text-xs font-bold bg-white/10 border border-white/20 outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold uppercase tracking-wide opacity-80">
                Contacto Telefónico (+258)
              </label>
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="84 / 82 / 85 123 4567"
                  maxLength={20}
                  required
                  className="flex-1 h-10 px-3 rounded-xl text-xs font-bold bg-white/10 border border-white/20 outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleSendOtp}
                  className="h-10 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-black shrink-0 cursor-pointer transition"
                >
                  Enviar OTP
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold uppercase tracking-wide opacity-80">
                Código OTP recebido por SMS
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={regOtpInput}
                  onChange={(e) => setRegOtpInput(e.target.value)}
                  placeholder="Ex: 4921"
                  maxLength={6}
                  className="flex-1 h-10 px-3 rounded-xl text-xs font-bold bg-white/10 border border-white/25 outline-none tracking-widest font-mono text-center"
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className={`h-10 px-3.5 rounded-xl text-xs font-black shrink-0 cursor-pointer transition ${
                    otpValidated
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  {otpValidated ? 'Confirmado' : 'Validar'}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold uppercase tracking-wide opacity-80">
                Local / Província
              </label>
              <select
                value={regProvince}
                onChange={(e) => setRegProvince(e.target.value)}
                className="w-full h-10 px-3 rounded-xl text-xs font-bold bg-white/10 border border-white/20 outline-none cursor-pointer"
              >
                {getProvinces().map((prov: string) => (
                  <option key={prov} value={prov} className="text-neutral-900">
                    {prov}
                  </option>
                ))}
              </select>
            </div>

            {regFeedback && (
              <div className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs font-bold text-amber-200 text-center">
                {regFeedback}
              </div>
            )}

            <button
              type="submit"
              disabled={!otpValidated}
              className={`w-full h-11 rounded-xl text-sm font-black flex items-center justify-center gap-2 cursor-pointer shadow-lg transition ${
                otpValidated
                  ? isHeartLinkTheme
                    ? 'bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 text-white'
                    : 'bg-[#FF6B00] hover:bg-[#EA580C] text-white'
                  : 'bg-white/10 text-white/40 cursor-not-allowed'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Concluir Registo e Entrar na Sala</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeStageFocus =
    stageFocus === 'media' && !sharedMedia ? 'host' : stageFocus;
  const cameraOnMainStage = activeStageFocus === 'local';
  const filteredGallery =
    galleryFilter === 'all'
      ? galleryItems
      : galleryItems.filter((item) => item.type === galleryFilter);
  const sharedPhotos =
    sharedMedia?.photos && sharedMedia.photos.length > 0
      ? sharedMedia.photos
      : sharedMedia?.url
        ? [sharedMedia.url]
        : [];
  const currentSharedPhotoUrl =
    sharedPhotos[sharedPhotoIndex] || sharedPhotos[0] || '';
  const nowMs = Date.now();
  const recoverableDeleted = deletedMessages.filter(
    (e) => nowMs - e.deletedAt <= ROOM_DELETED_RECOVERY_LIMIT_MS
  );
  const activeTargetMessage = activeMessageMenuId
    ? messages.find((m) => m.id === activeMessageMenuId) || null
    : null;
  const activeParticipantsCount = Math.max(1, participants.length);

  // Visual theme tokens aligned with HeartLink & MozFácil app palette
  const topBarBg = isHeartLinkTheme ? 'bg-[#22070d]' : 'bg-[#071D3F]';
  const accentRing = isHeartLinkTheme ? 'border-amber-400' : 'border-[#FF6B00]';
  const accentText = isHeartLinkTheme ? 'text-amber-400' : 'text-[#FF6B00]';
  const accentPrimaryBg = isHeartLinkTheme
    ? 'bg-rose-600 hover:bg-rose-500'
    : 'bg-[#FF6B00] hover:bg-[#e66000]';
  const surfaceBg = isHeartLinkTheme ? 'bg-[#14060c]/95' : 'bg-[#061835]/95';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={roomTitle || 'Sala Interativa'}
      className="fixed inset-0 z-[140] bg-black flex flex-col overflow-hidden select-none text-white"
    >
      {/* Persistent Remote Peer WebRTC Audio Elements */}
      {remoteStreamEntries.map(([rId, stream]) => (
        <RemotePeerAudio key={rId} stream={stream} />
      ))}

      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        onChange={handleGalleryUpload}
        className="hidden"
      />
      <input
        ref={camCaptureInputRef}
        type="file"
        accept="image/*"
        capture={cameraFacingMode}
        onChange={handleGalleryUpload}
        className="hidden"
      />
      <input
        ref={camVideoCaptureInputRef}
        type="file"
        accept="video/*"
        capture={cameraFacingMode}
        onChange={handleGalleryUpload}
        className="hidden"
      />

      {/* Top Bar */}
      <div
        className={`h-12 sm:h-14 px-2 sm:px-4 ${topBarBg} border-b border-white/10 flex items-center justify-between gap-1.5 sm:gap-2.5 shrink-0 z-30 overflow-hidden`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              const next = !shortcutsMenuOpen;
              if (next) closeAllDrawers();
              setShortcutsMenuOpen(next);
            }}
            aria-label="Atalhos da sala"
            className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 ${accentRing} bg-black/30 hover:bg-white/10 ${accentText} flex items-center justify-center cursor-pointer transition shrink-0`}
          >
            {shortcutsMenuOpen ? (
              <ChevronUp className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
            ) : (
              <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
            )}
          </button>

          {headerCenterSlot || (
            <div className="h-8 sm:h-10 px-2.5 sm:px-3.5 rounded-full bg-white/10 border border-white/15 flex items-center gap-2 min-w-0 max-w-[165px] sm:max-w-[280px]">
              <span className="text-[11px] sm:text-xs font-extrabold text-white truncate">
                {roomTitle}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {isRoomAdmin && (
            <button
              type="button"
              disabled={togglingCapturePerm}
              onClick={() => void handleToggleScreenCapturePermission()}
              title={
                allowScreenCapture
                  ? 'Participantes autorizados a fotografar a tela'
                  : 'Captura de tela bloqueada para participantes'
              }
              aria-label={
                allowScreenCapture
                  ? 'Bloquear fotografia de tela'
                  : 'Autorizar fotografia de tela'
              }
              className={`h-8 sm:h-10 px-2 sm:px-3 rounded-full border text-[10.5px] sm:text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition shrink-0 whitespace-nowrap disabled:opacity-60 ${
                allowScreenCapture
                  ? 'bg-emerald-600/90 hover:bg-emerald-500 border-emerald-400/60 text-white'
                  : 'bg-rose-600/85 hover:bg-rose-500 border-rose-400/60 text-white'
              }`}
            >
              {allowScreenCapture ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {allowScreenCapture ? 'Captura Ativa' : 'Captura Bloq.'}
              </span>
            </button>
          )}

          <div className="h-8 sm:h-10 px-2 sm:px-3 rounded-full bg-white/10 border border-white/15 text-[11px] sm:text-xs font-extrabold text-white tabular-nums inline-flex items-center gap-1 sm:gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span>{formatDuration(elapsedSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !showInviteSheet;
              closeAllDrawers();
              setShortcutsMenuOpen(false);
              setShowInviteSheet(next);
            }}
            aria-label="Convidar para a sala"
            className={`h-8 sm:h-10 px-2.5 sm:px-3 rounded-full border text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition shrink-0 whitespace-nowrap ${
              showInviteSheet
                ? `${accentPrimaryBg} border-white/30 text-white`
                : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
            }`}
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xs:inline sm:inline">Convidar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !showParticipants;
              closeAllDrawers();
              setShortcutsMenuOpen(false);
              setShowParticipants(next);
            }}
            aria-label="Participantes na sala"
            className={`h-8 sm:h-10 px-2 sm:px-3 rounded-full border-[1.5px] ${accentRing} text-[11px] sm:text-xs font-extrabold text-white tabular-nums inline-flex items-center gap-1 cursor-pointer transition shrink-0 ${
              showParticipants
                ? `${accentPrimaryBg}`
                : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span>{activeParticipantsCount}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar sala"
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div
        ref={stageContainerRef}
        className="relative flex-1 min-h-0 overflow-hidden bg-[#090306] flex items-center justify-center"
      >
        {activeStageFocus === 'media' && sharedMedia ? (
          <div className="relative w-full h-full bg-[#090306] flex items-center justify-center">
            {sharedMedia.type === 'video' ? (
              <video
                ref={sharedVideoRef}
                key={sharedMedia.url}
                src={sharedMedia.url}
                controls
                autoPlay
                playsInline
                onPlay={() => handleVideoPlaybackSync('play')}
                onPause={() => handleVideoPlaybackSync('pause')}
                onSeeked={() => handleVideoPlaybackSync('seek')}
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <>
                <img
                  src={currentSharedPhotoUrl}
                  alt={sharedMedia.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain bg-black"
                />
                {sharedPhotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setSharedPhotoIndex(
                          (prev) =>
                            ((prev - 1) % sharedPhotos.length +
                              sharedPhotos.length) %
                            sharedPhotos.length
                        )
                      }
                      aria-label="Anterior"
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSharedPhotoIndex(
                          (prev) => (prev + 1) % sharedPhotos.length
                        )
                      }
                      aria-label="Próxima"
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </>
            )}

            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-black/75 backdrop-blur-md border border-white/20 rounded-xl px-2.5 py-1 shadow-lg max-w-[92%]">
              <span className="text-[11px] sm:text-xs font-black text-white truncate max-w-[140px] sm:max-w-[240px]">
                {sharedMedia.title}
              </span>
              {sharedMedia.priceLabel && (
                <span
                  className={`text-[11px] font-black ${accentText} tabular-nums shrink-0`}
                >
                  {sharedMedia.priceLabel}
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleCaptureScreenClick()}
                aria-label="Fotografar tela"
                className={`h-6 sm:h-7 px-2 rounded-lg text-[10.5px] sm:text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition shrink-0 ${
                  canCaptureScreen
                    ? 'bg-white/15 hover:bg-white/25 text-white'
                    : 'bg-rose-600/40 hover:bg-rose-600/60 border border-rose-400/50 text-rose-100'
                }`}
              >
                {canCaptureScreen ? (
                  <Camera className="w-3 h-3 text-amber-300" />
                ) : (
                  <Lock className="w-3 h-3 text-rose-200" />
                )}
                <span>Fotografar</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGallery(true)}
                className={`h-6 sm:h-7 px-2 rounded-lg bg-white/15 hover:bg-white/25 text-[10.5px] sm:text-[11px] font-black ${accentText} cursor-pointer transition shrink-0`}
              >
                Galeria
              </button>
              <button
                type="button"
                onClick={handleCloseSharedMedia}
                aria-label="Fechar mídia"
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-red-600 hover:bg-red-500 text-white flex items-center justify-center cursor-pointer transition shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : activeStageFocus === 'local' ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => setStageFocus(sharedMedia ? 'media' : 'host')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setStageFocus(sharedMedia ? 'media' : 'host');
              }
            }}
            aria-label="Alternar destaque da câmara"
            className="relative w-full h-full bg-[#090306] flex items-center justify-center overflow-hidden cursor-pointer"
          >
            {camOn && (
              <video
                ref={localStageVideoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => {
                  setLocalCameraReady(true);
                  setLocalCameraStatus('live');
                }}
                className={`absolute inset-0 w-full h-full object-cover ${
                  cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                } ${
                  localCameraReady && localCameraStatus === 'live'
                    ? 'opacity-100'
                    : 'opacity-0 pointer-events-none'
                }`}
              />
            )}
            {camOn && !shortcutsMenuOpen && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSwitchCameraFacing();
                }}
                aria-label="Alternar câmara frontal e traseira"
                className="absolute top-2.5 left-2.5 z-20 w-8 h-8 rounded-full bg-black/65 hover:bg-white/25 text-white border border-white/25 flex items-center justify-center cursor-pointer transition shadow-md"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
            {(!camOn || !localCameraReady || localCameraStatus !== 'live') && (
              <div className="relative z-10 flex flex-col items-center justify-center gap-3 px-4">
                <div
                  className={`w-16 h-16 rounded-full ${accentPrimaryBg} border-2 border-white/40 flex items-center justify-center text-xl font-black text-white shadow-xl`}
                >
                  {guestName.slice(0, 1).toUpperCase()}
                </div>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleCaptureCameraPhoto();
                  }}
                  className="h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <Camera className="w-4 h-4" />
                  <span>Fotografar</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#090306]">
            {primaryRemoteStream && primaryRemoteHasVideo ? (
              <video
                ref={remoteStageVideoRef}
                autoPlay
                playsInline
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : config.hostAvatarUrl ? (
              <>
                <img
                  src={config.hostAvatarUrl}
                  alt={roomTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-55"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/40" />
              </>
            ) : null}

            {(!primaryRemoteStream || !primaryRemoteHasVideo) && (
              <div className="relative z-10 text-center px-5 max-w-md space-y-4">
                <div className="space-y-1">
                  <span
                    className={`text-xs font-extrabold tracking-wide ${accentText}`}
                  >
                    {config.moduleLabel}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black text-white text-balance">
                    {roomTitle}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGallery(true)}
                    className={`h-10 px-4 rounded-xl ${accentPrimaryBg} text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-lg`}
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Galeria</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInviteSheet(true)}
                    className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Link2 className="w-4 h-4" />
                    <span>Convidar</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Secondary Draggable PiP when Media is Shared or Remote Stream Active */}
        {sharedMedia && (
          <div
            role="button"
            tabIndex={0}
            onPointerDown={(e) => handlePipPointerDown('partner', e)}
            onPointerMove={handlePipPointerMove}
            onPointerUp={(e) =>
              handlePipPointerUp(
                'partner',
                () =>
                  setStageFocus(
                    activeStageFocus === 'media' ? 'host' : 'media'
                  ),
                e
              )
            }
            style={{
              left: partnerPipBox.x === null ? 10 : `${partnerPipBox.x}px`,
              top: `${partnerPipBox.y}px`,
              width: `${partnerPipBox.w}px`,
              height: `${partnerPipBox.h}px`,
            }}
            className={`absolute z-20 rounded-2xl overflow-hidden border-2 bg-black/85 select-none touch-none cursor-grab active:cursor-grabbing ${
              activePipDrag === 'partner'
                ? 'border-amber-300 shadow-xl scale-[1.02]'
                : 'border-white/40 shadow-lg'
            }`}
          >
            {activeStageFocus === 'media' ? (
              primaryRemoteStream && primaryRemoteHasVideo ? (
                <video
                  ref={remotePipVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover pointer-events-none"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#0A2F5A]">
                  {config.hostAvatarUrl ? (
                    <img
                      src={config.hostAvatarUrl}
                      alt={roomTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  ) : (
                    <span className="text-lg font-black text-white">
                      {(primaryRemoteParticipant?.name || roomTitle)
                        .slice(0, 1)
                        .toUpperCase()}
                    </span>
                  )}
                </div>
              )
            ) : sharedMedia.type === 'video' ? (
              <video
                src={sharedMedia.url}
                muted
                playsInline
                preload="metadata"
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <img
                src={currentSharedPhotoUrl}
                alt={sharedMedia.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover pointer-events-none"
              />
            )}
            <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[9.5px] font-black text-white truncate pointer-events-none">
              {activeStageFocus === 'media'
                ? primaryRemoteParticipant?.name || config.moduleLabel
                : sharedMedia.title}
            </div>
          </div>
        )}

        {/* Draggable Local Camera PiP ("Eu") — HeartLink style with direct Flip & Swap */}
        {activeStageFocus === 'local' ? (
          <div
            role="button"
            tabIndex={0}
            onPointerDown={(e) => handlePipPointerDown('local', e)}
            onPointerMove={handlePipPointerMove}
            onPointerUp={(e) =>
              handlePipPointerUp(
                'local',
                () => setStageFocus(sharedMedia ? 'media' : 'host'),
                e
              )
            }
            style={{
              ...(localPipBox.x === null
                ? { right: 10 }
                : { left: `${localPipBox.x}px` }),
              top: `${localPipBox.y}px`,
              width: `${localPipBox.w}px`,
              height: `${localPipBox.h}px`,
            }}
            className={`absolute z-20 rounded-2xl overflow-hidden bg-[#180910]/90 border-2 ${accentRing} select-none touch-none cursor-grab active:cursor-grabbing flex items-center justify-center`}
          >
            <div className="absolute top-1 right-1 z-20 flex items-center gap-1">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setLocalPipHidden(true);
                  setStageFocus(sharedMedia ? 'media' : 'host');
                }}
                aria-label="Ocultar minha câmara"
                className="w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white border border-white/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            {primaryRemoteStream && primaryRemoteHasVideo ? (
              <video
                ref={remotePipVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : config.hostAvatarUrl ? (
              <img
                src={config.hostAvatarUrl}
                alt={roomTitle}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <span className="text-sm font-black text-white">
                {(primaryRemoteParticipant?.name || roomTitle)
                  .slice(0, 1)
                  .toUpperCase()}
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[10px] font-black text-white truncate pointer-events-none">
              {primaryRemoteParticipant?.name || roomTitle}
            </div>
          </div>
        ) : localPipHidden ? (
          <button
            type="button"
            onClick={() => setLocalPipHidden(false)}
            aria-label="Mostrar minha câmara"
            className={`absolute top-2.5 right-2.5 z-20 h-8 px-2.5 rounded-full bg-black/80 border ${accentRing} text-white text-[10.5px] font-black inline-flex items-center gap-1.5 shadow-lg cursor-pointer`}
          >
            <Camera className={`w-3.5 h-3.5 ${accentText}`} />
            <span>Eu</span>
          </button>
        ) : (
          <div
            role="button"
            tabIndex={0}
            onPointerDown={(e) => handlePipPointerDown('local', e)}
            onPointerMove={handlePipPointerMove}
            onPointerUp={(e) =>
              handlePipPointerUp('local', () => setStageFocus('local'), e)
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setStageFocus('local');
              }
            }}
            style={{
              ...(localPipBox.x === null
                ? { right: 10 }
                : { left: `${localPipBox.x}px` }),
              top: `${localPipBox.y}px`,
              width: `${localPipBox.w}px`,
              height: `${localPipBox.h}px`,
            }}
            className={`absolute z-20 rounded-2xl overflow-hidden bg-black/85 border-2 ${accentRing} select-none touch-none cursor-grab active:cursor-grabbing flex items-center justify-center`}
          >
            <span className="absolute top-1.5 left-1.5 z-10 w-2.5 h-2.5 rounded-full bg-emerald-400 pointer-events-none" />

            <div className="absolute top-1 right-1 z-20 flex items-center gap-1">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSwitchCameraFacing();
                }}
                aria-label="Alternar câmara frontal e traseira"
                className={`w-6 h-6 rounded-full border border-white/30 flex items-center justify-center cursor-pointer transition ${
                  cameraFacingMode === 'environment'
                    ? 'bg-amber-500 text-neutral-950'
                    : 'bg-black/75 text-white'
                }`}
              >
                <RefreshCw className="w-3 h-3" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setLocalPipHidden(true);
                }}
                aria-label="Ocultar minha câmara"
                className="w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white border border-white/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            {camOn && (
              <video
                ref={localPipVideoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => {
                  setLocalCameraReady(true);
                  setLocalCameraStatus('live');
                }}
                className={`w-full h-full object-cover absolute inset-0 pointer-events-none ${
                  cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                } ${
                  localCameraReady && localCameraStatus === 'live'
                    ? 'opacity-100'
                    : 'opacity-0'
                }`}
              />
            )}

            {(!camOn || !localCameraReady || localCameraStatus !== 'live') && (
              <div
                className={`w-10 h-10 rounded-full ${accentPrimaryBg} border border-white/40 flex items-center justify-center text-xs font-black text-white pointer-events-none`}
              >
                {guestName.slice(0, 1).toUpperCase()}
              </div>
            )}

            <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/65 flex items-center justify-between gap-1 pointer-events-none">
              <span className="text-[9.5px] font-black text-white truncate">
                Eu
              </span>
              {!micOn && <MicOff className="w-2.5 h-2.5 text-red-400" />}
            </div>
          </div>
        )}

        {/* Shortcuts Floating Menu */}
        {shortcutsMenuOpen && (
          <div
            className={`absolute top-2 left-2 z-30 w-[214px] sm:w-[244px] rounded-2xl ${surfaceBg} backdrop-blur-xl border-[1.5px] ${accentRing} p-2 grid grid-cols-2 gap-1.5 shadow-2xl`}
          >
            <button
              type="button"
              onClick={() => {
                const next = !showChat;
                closeAllDrawers();
                setShortcutsMenuOpen(false);
                setShowChat(next);
                if (next) setUnreadChatCount(0);
              }}
              className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold flex items-center justify-between gap-1 cursor-pointer"
            >
              <span className="flex items-center gap-1.5 truncate">
                <MessageCircle className={`w-3.5 h-3.5 ${accentText} shrink-0`} />
                <span>Chat</span>
              </span>
              {unreadChatCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-amber-400 text-neutral-950 text-[9px] font-black flex items-center justify-center shrink-0">
                  {unreadChatCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showCameraPanel;
                closeAllDrawers();
                setShortcutsMenuOpen(false);
                setShowCameraPanel(next);
              }}
              className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className={`w-3.5 h-3.5 ${accentText} shrink-0`} />
              <span>Câmara</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showGallery;
                closeAllDrawers();
                setShortcutsMenuOpen(false);
                setShowGallery(next);
              }}
              className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className={`w-3.5 h-3.5 ${accentText} shrink-0`} />
              <span>Galeria</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showInviteSheet;
                closeAllDrawers();
                setShortcutsMenuOpen(false);
                setShowInviteSheet(next);
              }}
              className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Link2 className={`w-3.5 h-3.5 ${accentText} shrink-0`} />
              <span>Convidar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showParticipants;
                closeAllDrawers();
                setShortcutsMenuOpen(false);
                setShowParticipants(next);
              }}
              className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Users className={`w-3.5 h-3.5 ${accentText} shrink-0`} />
              <span>Pessoas</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showMore;
                closeAllDrawers();
                setShortcutsMenuOpen(false);
                setShowMore(next);
              }}
              className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <MoreHorizontal className={`w-3.5 h-3.5 ${accentText} shrink-0`} />
              <span>Mais</span>
            </button>

            {extraShortcuts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setShortcutsMenuOpen(false);
                  item.onClick();
                }}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Guest Invite Link Drawer */}
        {showInviteSheet && (
          <div
            className={`absolute top-2.5 right-2.5 z-30 w-72 sm:w-80 max-w-[calc(100%-20px)] rounded-2xl ${surfaceBg} backdrop-blur-xl border ${accentRing} p-3.5 shadow-2xl space-y-2.5`}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className={`w-4 h-4 ${accentText} shrink-0`} />
                <span className="text-xs font-black text-white truncate">
                  Link de Convite
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteSheet(false)}
                aria-label="Fechar link de convite"
                className="w-6.5 h-6.5 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-2 rounded-xl bg-black/45 border border-white/15 text-[11px] text-white/85 break-all select-all max-h-20 overflow-y-auto">
              {inviteUrl}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {linkCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleShareInviteLink}
                className={`h-9 px-3 rounded-xl ${accentPrimaryBg} text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Partilhar</span>
              </button>
            </div>

            {onUpdateRoomConfig && (
              <button
                type="button"
                onClick={() => void handleRegenerateInviteLink()}
                className="w-full h-8 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-white/85 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Gerar novo link</span>
              </button>
            )}
          </div>
        )}

        {/* Clean Participants Counter View */}
        {showParticipants && (
          <div
            className={`absolute top-2.5 right-2.5 z-30 w-64 sm:w-72 max-w-[calc(100%-20px)] rounded-2xl ${surfaceBg} backdrop-blur-xl border ${accentRing} p-3 shadow-2xl space-y-2.5`}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <Users className={`w-4 h-4 ${accentText} shrink-0`} />
                <span className="text-xs font-black text-white truncate">
                  {activeParticipantsCount}{' '}
                  {activeParticipantsCount === 1
                    ? 'pessoa na sala'
                    : 'pessoas na sala'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowParticipants(false)}
                aria-label="Fechar lista de participantes"
                className="w-6.5 h-6.5 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={60}
                placeholder="Seu nome"
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white outline-none"
              />
            </div>

            <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
              {participants.map((p) => (
                <div
                  key={p.peerId}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-white/5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-6 h-6 rounded-full ${accentPrimaryBg} text-white text-[10px] font-black flex items-center justify-center shrink-0`}
                    >
                      {p.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">
                        {p.name}
                        {p.peerId === peerId ? ' (Você)' : ''}
                      </div>
                      <div className="text-[9.5px] text-white/60 truncate">
                        {p.roleLabel || 'Participante'}
                      </div>
                    </div>
                  </div>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Camera Panel Drawer */}
        {showCameraPanel && (
          <div
            className={`absolute inset-x-2 sm:inset-x-3 bottom-2.5 z-30 ${surfaceBg} backdrop-blur-xl border border-white/20 rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2 shadow-2xl`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span className="text-xs font-black text-white">Câmara</span>
              </div>
              <button
                type="button"
                onClick={() => setShowCameraPanel(false)}
                aria-label="Fechar câmara"
                className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => void handleCaptureCameraPhoto()}
                className="h-9 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Fotografar</span>
              </button>
              <button
                type="button"
                onClick={() => camVideoCaptureInputRef.current?.click()}
                className={`h-9 px-2.5 rounded-xl ${accentPrimaryBg} text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Gravar Vídeo</span>
              </button>
              <button
                type="button"
                onClick={handleSwitchCameraFacing}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{cameraFacingMode === 'user' ? 'Frontal' : 'Exterior'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLocalPipHidden(false);
                  setStageFocus(
                    cameraOnMainStage
                      ? sharedMedia
                        ? 'media'
                        : 'host'
                      : 'local'
                  );
                }}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{cameraOnMainStage ? 'No Palco' : 'Expandir'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCamOn((v) => !v)}
                className={`h-9 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer col-span-2 sm:col-span-1 ${
                  camOn
                    ? 'bg-emerald-600 text-white'
                    : 'bg-red-600 text-white'
                }`}
              >
                {camOn ? (
                  <>
                    <Video className="w-3.5 h-3.5" />
                    <span>Ligada</span>
                  </>
                ) : (
                  <>
                    <VideoOff className="w-3.5 h-3.5" />
                    <span>Desligada</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Gallery & Items Drawer (Persisted in Firestore) */}
        {showGallery && (
          <div
            className={`absolute inset-x-2 sm:inset-x-3 bottom-2.5 z-30 max-h-[68%] ${surfaceBg} backdrop-blur-xl border border-white/20 rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2 shadow-2xl overflow-hidden`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'photo', label: 'Fotos / Itens' },
                    { id: 'video', label: 'Vídeos' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGalleryFilter(tab.id)}
                    className={`h-8 px-2.5 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer ${
                      galleryFilter === tab.id
                        ? `${accentPrimaryBg} text-white`
                        : 'bg-white/10 hover:bg-white/20 text-white/80'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 ml-auto shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCaptureCameraPhoto()}
                  className="h-8 px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Câmara</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="h-8 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-black flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Puxar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGallery(false)}
                  aria-label="Fechar galeria"
                  className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {mediaUploadFeedback && (
              <div className="px-2.5 py-1.5 rounded-xl bg-red-600/30 border border-red-400/50 text-[11px] font-bold text-red-100">
                {mediaUploadFeedback}
              </div>
            )}

            {filteredGallery.length === 0 ? (
              <div className="py-8 text-center text-xs text-white/70">
                Puxe uma foto ou vídeo para partilhar na sala.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 overflow-y-auto pr-0.5">
                {filteredGallery.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleShareMedia(item)}
                    className="group relative h-24 sm:h-32 rounded-xl overflow-hidden bg-black/60 border border-white/15 hover:border-amber-400 text-left cursor-pointer transition"
                  >
                    {item.type === 'video' ? (
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={item.url}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent flex flex-col justify-between p-2">
                      <span className="self-start px-2 py-0.5 rounded-md bg-black/55 text-[10px] font-black text-white inline-flex items-center gap-1">
                        {item.type === 'video' ? (
                          <Play className="w-2.5 h-2.5 fill-current" />
                        ) : (
                          <ImageIcon className="w-2.5 h-2.5" />
                        )}
                        <span>{item.type === 'video' ? 'Vídeo' : 'Foto'}</span>
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-black text-white truncate">
                          {item.title}
                        </div>
                        {item.priceLabel && (
                          <div className={`text-[10px] font-black ${accentText}`}>
                            {item.priceLabel}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Capture Preview & Action Modal */}
        {captureModalOpen && capturedPhotoUrl && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Opções após fotografar"
            className="absolute inset-0 z-40 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          >
            <div className={`w-full max-w-sm rounded-3xl ${surfaceBg} border border-white/20 p-4 shadow-2xl flex flex-col gap-3 text-white`}>
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs font-black truncate">Foto capturada da tela</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCaptureModalOpen(false)}
                  aria-label="Fechar"
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="relative h-48 sm:h-56 rounded-2xl overflow-hidden bg-black border border-white/15">
                <img
                  src={capturedPhotoUrl}
                  alt="Captura"
                  className="w-full h-full object-contain"
                />
              </div>

              {captureActionFeedback && (
                <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs font-bold text-amber-200 text-center">
                  {captureActionFeedback}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSendCapturedToGallery()}
                  className={`h-11 px-3 rounded-xl ${accentPrimaryBg} hover:opacity-90 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-md`}
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Enviar para a Galeria</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareCapturedExternal()}
                  className="h-11 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-md border border-white/20"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Partilhar</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* More Drawer */}
        {showMore && (
          <div
            className={`absolute inset-x-2 sm:inset-x-3 bottom-2.5 z-30 ${surfaceBg} backdrop-blur-xl border ${accentRing} rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2 shadow-2xl`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-white">Mais</span>
              <button
                type="button"
                onClick={() => setShowMore(false)}
                aria-label="Fechar Mais"
                className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {isRoomAdmin && (
                <button
                  type="button"
                  disabled={togglingCapturePerm}
                  onClick={() => void handleToggleScreenCapturePermission()}
                  className={`h-9 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer col-span-2 sm:col-span-4 ${
                    allowScreenCapture
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-rose-600 hover:bg-rose-500 text-white'
                  }`}
                >
                  {allowScreenCapture ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {allowScreenCapture
                      ? 'Autorização de Fotografia de Tela: ATIVA (Clique para bloquear)'
                      : 'Autorização de Fotografia de Tela: BLOQUEADA (Clique para autorizar)'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLocalPipHidden(false);
                  setStageFocus(
                    cameraOnMainStage
                      ? sharedMedia
                        ? 'media'
                        : 'host'
                      : 'local'
                  );
                  setShowMore(false);
                }}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
              >
                <Maximize2 className={`w-3.5 h-3.5 ${accentText}`} />
                <span>{cameraOnMainStage ? 'Palco' : 'Câmara no Palco'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSwitchCameraFacing();
                  setShowMore(false);
                }}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${accentText}`} />
                <span>
                  Câmara: {cameraFacingMode === 'user' ? 'Frontal' : 'Exterior'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleCloseSharedMedia();
                  setShowMore(false);
                }}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
              >
                <MonitorUp className={`w-3.5 h-3.5 ${accentText}`} />
                <span>Limpar Palco</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleCopyInviteLink();
                  setShowMore(false);
                }}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
              >
                <Copy className={`w-3.5 h-3.5 ${accentText}`} />
                <span>{linkCopied ? 'Copiado' : 'Copiar link'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Authorization Warning / Permission Status Banner */}
        {captureBlockedBanner && (
          <div
            role="alert"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md rounded-2xl bg-slate-950/95 border-2 border-rose-500 px-3.5 py-2.5 shadow-2xl flex items-center justify-between gap-2.5 text-white"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
              <span className="text-xs font-bold leading-snug">
                {captureBlockedBanner}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCaptureBlockedBanner(null)}
              aria-label="Fechar aviso"
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* WhatsApp-style Chat Drawer */}
        {showChat && (
          <div
            className={`absolute inset-x-2 sm:inset-x-auto sm:right-3 bottom-2.5 z-30 sm:w-80 h-[62%] max-h-[380px] ${surfaceBg} backdrop-blur-xl border border-white/20 rounded-2xl flex flex-col overflow-hidden shadow-2xl`}
          >
            {/* Chat Header */}
            <div className="px-3 py-2 bg-white/10 border-b border-white/10 flex items-center justify-between gap-2 relative">
              {multiSelectMode ? (
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMultiSelectMode(false);
                        setSelectedMessageIds([]);
                      }}
                      aria-label="Cancelar seleção"
                      className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-black text-white">
                      {selectedMessageIds.length} selecionada(s)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteMessagesByIds(selectedMessageIds)}
                    disabled={selectedMessageIds.length === 0}
                    aria-label="Apagar selecionadas"
                    className="w-7 h-7 rounded-full bg-red-600/80 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MessageCircle className={`w-3.5 h-3.5 ${accentText} shrink-0`} />
                    <span className="text-xs font-black text-white truncate">
                      {chatFeedback || 'Chat da Sala'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowChatDotsMenu((prev) => !prev)}
                      aria-label="Opções do chat"
                      className="w-7 h-7 rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowChat(false)}
                      aria-label="Fechar chat"
                      className="w-7 h-7 rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}

              {showChatDotsMenu && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-2 top-10 z-50 w-56 rounded-2xl bg-neutral-900 border border-white/15 shadow-2xl py-1.5 text-white"
                >
                  {activeTargetMessage && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo(activeTargetMessage);
                          setActiveMessageMenuId(null);
                          setShowChatDotsMenu(false);
                          chatInputRef.current?.focus();
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Reply className="w-3.5 h-3.5 text-amber-300" />
                        <span>Responder</span>
                      </button>
                      {activeTargetMessage.sender === 'me' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsg(activeTargetMessage);
                            setChatInput(activeTargetMessage.text);
                            setActiveMessageMenuId(null);
                            setShowChatDotsMenu(false);
                            chatInputRef.current?.focus();
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-amber-300" />
                          <span>Editar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            ?.writeText(activeTargetMessage.text)
                            .catch(() => {});
                          setChatFeedback('Copiada');
                          setActiveMessageMenuId(null);
                          setShowChatDotsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleDeleteMessagesByIds([activeTargetMessage.id]);
                          setShowChatDotsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-bold text-rose-400 hover:bg-red-500/20 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Apagar</span>
                      </button>
                      <div className="my-1 border-t border-white/10" />
                    </>
                  )}
                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMultiSelectMode(true);
                        setShowChatDotsMenu(false);
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5 text-amber-300" />
                      <span>Selecionar várias</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowChatDotsMenu(false);
                      setShowDeletedRecovery(true);
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <RotateCcw className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">Recuperar mensagens apagadas</span>
                    </span>
                    {recoverableDeleted.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 text-[9.5px] font-black">
                        {recoverableDeleted.length}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>

            {showDeletedRecovery ? (
              <div className="flex-1 p-2.5 overflow-y-auto space-y-2">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                  <span className="text-[11px] font-black text-white">
                    Mensagens apagadas (30 dias)
                  </span>
                  <div className="flex items-center gap-1">
                    {recoverableDeleted.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void handleRecoverDeletedMessages()}
                        className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-black cursor-pointer"
                      >
                        Recuperar todas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowDeletedRecovery(false)}
                      className="w-6 h-6 rounded-lg bg-white/10 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {recoverableDeleted.length === 0 ? (
                  <div className="py-6 text-center text-[11px] text-white/65">
                    Nenhuma mensagem apagada nos últimos 30 dias.
                  </div>
                ) : (
                  recoverableDeleted.map((entry) => (
                    <div
                      key={entry.message.id}
                      className="p-2 rounded-xl bg-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-white truncate">
                          {entry.message.text}
                        </div>
                        <div className="text-[9.5px] text-emerald-300">
                          {getRemainingDays(entry.deletedAt)}d restantes
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleRecoverDeletedMessages([entry.message.id])
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-black cursor-pointer shrink-0"
                      >
                        Recuperar
                      </button>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div
                onClick={() => {
                  setActiveMessageMenuId(null);
                  setShowChatDotsMenu(false);
                }}
                className="flex-1 p-2.5 overflow-y-auto space-y-2"
              >
                {messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center text-[11px] text-white/55 px-4">
                    Envie uma mensagem para conversar na sala.
                  </div>
                ) : (
                  messages.map((m) => {
                    const isSelected = selectedMessageIds.includes(m.id);
                    const isMenuOpen = activeMessageMenuId === m.id;
                    return (
                      <div
                        key={m.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowChatDotsMenu(false);
                          if (multiSelectMode) {
                            setSelectedMessageIds((prev) =>
                              prev.includes(m.id)
                                ? prev.filter((id) => id !== m.id)
                                : [...prev, m.id]
                            );
                          } else {
                            setActiveMessageMenuId((prev) =>
                              prev === m.id ? null : m.id
                            );
                          }
                        }}
                        className={`flex flex-col ${
                          m.sender === 'me' ? 'items-end' : 'items-start'
                        }`}
                      >
                        {!multiSelectMode && isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mb-1 px-2 py-0.5 rounded-full bg-neutral-900 border border-white/20 flex items-center gap-1"
                          >
                            {QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  setActiveMessageMenuId(null);
                                  void reactInteractiveRoomMessageInDb(
                                    safeRoomId,
                                    m.id,
                                    emoji
                                  );
                                }}
                                className="w-6 h-6 rounded-full text-xs flex items-center justify-center hover:scale-125 transition cursor-pointer"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}

                        <div
                          className={`px-2.5 py-1.5 rounded-2xl text-xs max-w-[85%] space-y-1 cursor-pointer ${
                            m.sender === 'me'
                              ? `${accentPrimaryBg} text-white rounded-tr-xs`
                              : 'bg-white/15 text-white rounded-tl-xs'
                          } ${isSelected || isMenuOpen ? 'ring-2 ring-amber-400' : ''}`}
                        >
                          {m.sender !== 'me' && (
                            <div className="text-[10px] font-black text-amber-300 truncate">
                              {m.senderName}
                            </div>
                          )}
                          {m.replyTo && (
                            <div className="px-2 py-1 rounded-lg bg-black/25 text-[10px]">
                              <div className="font-black text-amber-300 truncate">
                                {m.replyTo.senderName}
                              </div>
                              <div className="text-white/80 truncate">
                                {m.replyTo.text}
                              </div>
                            </div>
                          )}
                          <div className="flex items-end justify-between gap-2">
                            <span className="break-words">{m.text}</span>
                            <span className="inline-flex items-center gap-0.5 text-[9px] text-white/75 shrink-0 tabular-nums">
                              {m.edited && <span className="italic">Editada</span>}
                              <span>{m.time}</span>
                              {m.sender === 'me' && (
                                <CheckCheck className="w-3 h-3 text-sky-300 shrink-0" />
                              )}
                            </span>
                          </div>
                          {m.reaction && (
                            <span className="inline-flex px-1.5 rounded-full bg-black/45 text-[10px]">
                              {m.reaction}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>
            )}

            {(editingMsg || replyingTo) && (
              <div className="px-2.5 py-1 bg-black/45 border-t border-white/15 flex items-center justify-between gap-2 text-[10.5px]">
                <span className="text-amber-300 truncate font-bold">
                  {editingMsg
                    ? `Editando: ${editingMsg.text}`
                    : `Respondendo: ${replyingTo?.text}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMsg(null);
                    setReplyingTo(null);
                    setChatInput('');
                  }}
                  className="text-white/70 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => void handleSendChat(e)}
              className="p-2 bg-black/60 border-t border-white/10 flex items-center gap-1.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setShowChat(false);
                  setShowGallery(true);
                }}
                aria-label="Galeria"
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-amber-300 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <input
                ref={chatInputRef}
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Mensagem"
                className="flex-1 min-w-0 h-9 px-3 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/50 outline-none"
              />
              <button
                type="submit"
                aria-label="Enviar"
                className={`w-9 h-9 rounded-full ${accentPrimaryBg} text-white flex items-center justify-center shrink-0 cursor-pointer`}
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}

        {extraDrawersSlot}
      </div>

      {footerNoticeSlot}

      {/* Minimalist Bottom Controls Bar */}
      <div className="h-14 sm:h-16 px-3 sm:px-8 bg-black border-t border-white/10 flex items-center justify-around shrink-0 z-30">
        <button
          type="button"
          onClick={() => setMicOn((v) => !v)}
          aria-label={micOn ? 'Desligar microfone' : 'Ligar microfone'}
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${
            micOn ? 'text-white hover:bg-white/10' : 'text-red-500 bg-red-500/15'
          }`}
        >
          {micOn ? (
            <Mic className="w-5 h-5 sm:w-6 sm:h-6" />
          ) : (
            <MicOff className="w-5 h-5 sm:w-6 sm:h-6" />
          )}
        </button>

        <span className="h-5 w-px bg-white/15" />

        <button
          type="button"
          onClick={() => setCamOn((v) => !v)}
          aria-label={camOn ? 'Desligar câmara' : 'Ligar câmara'}
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${
            camOn ? 'text-white hover:bg-white/10' : 'text-red-500 bg-red-500/15'
          }`}
        >
          {camOn ? (
            <Video className="w-5 h-5 sm:w-6 sm:h-6" />
          ) : (
            <VideoOff className="w-5 h-5 sm:w-6 sm:h-6" />
          )}
        </button>

        <span className="h-5 w-px bg-white/15" />

        <button
          type="button"
          onClick={() => {
            const next = !showGallery;
            closeAllDrawers();
            setShowGallery(next);
          }}
          aria-label="Partilhar na sala"
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${
            showGallery || Boolean(sharedMedia)
              ? 'bg-amber-400/20 text-amber-400'
              : `${accentText} hover:bg-white/10`
          }`}
        >
          <MonitorUp className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>

        <span className="h-5 w-px bg-white/15" />

        <button
          type="button"
          onClick={() => {
            const next = !showInviteSheet;
            closeAllDrawers();
            setShowInviteSheet(next);
          }}
          aria-label="Link da sala"
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${
            showInviteSheet
              ? 'bg-amber-400/20 text-amber-400'
              : 'text-white hover:bg-white/10'
          }`}
        >
          <Link2 className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>

        <span className="h-5 w-px bg-white/15" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Sair da sala"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition shrink-0 shadow-[0_0_16px_rgba(220,38,38,0.45)]"
        >
          <PhoneOff className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
        </button>
      </div>
    </div>
  );
};
