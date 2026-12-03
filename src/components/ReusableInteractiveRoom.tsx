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
  Copy,
  Film,
  Forward,
  Image as ImageIcon,
  Link2,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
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
  Trash2,
  Upload,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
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
} from '../types/interactiveRoom';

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
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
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

export interface ReusableInteractiveRoomProps {
  isOpen: boolean;
  config: InteractiveRoomConfig;
  currentUserName?: string;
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
  onClose,
  onUpdateRoomConfig,
  extraShortcuts = [],
  extraDrawersSlot,
  headerCenterSlot,
  footerNoticeSlot,
}) => {
  const safeRoomId = sanitizeInteractiveRoomId(config.roomId);
  const isHeartLinkTheme = config.accentTheme === 'heartlink';

  const [peerId] = useState(
    () => `peer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const [guestName, setGuestName] = useState(
    () => currentUserName?.trim() || 'Convidado'
  );
  const [roomTitle, setRoomTitle] = useState(config.roomTitle);

  useEffect(() => {
    setRoomTitle(config.roomTitle);
  }, [config.roomTitle]);

  useEffect(() => {
    if (currentUserName?.trim()) {
      setGuestName(currentUserName.trim());
    }
  }, [currentUserName]);

  // Real-time participants & media/chat state
  const [participants, setParticipants] = useState<InteractiveRoomParticipant[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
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

  // Gallery & Shared Media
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

  // Drawers
  const [shortcutsMenuOpen, setShortcutsMenuOpen] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showCameraPanel, setShowCameraPanel] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);
  const [showInviteSheet, setShowInviteSheet] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  // Chat state (with WhatsApp 3-dots & 30-day deleted recovery)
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
  const localStreamRef = useRef<MediaStream | null>(null);
  const sharedVideoRef = useRef<HTMLVideoElement | null>(null);
  const isSyncingVideoRef = useRef(false);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const camCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const camVideoCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const objectUrlsRef = useRef<string[]>([]);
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

  // Reset gallery & media when opening a different room/module
  useEffect(() => {
    setGalleryItems(config.initialItems || []);
    if (config.initialSharedMedia) {
      setSharedMedia(config.initialSharedMedia);
      setStageFocus('media');
    } else if (config.initialItems && config.initialItems.length > 0) {
      setSharedMedia(config.initialItems[0]);
      setStageFocus('media');
    } else {
      setSharedMedia(null);
      setStageFocus('host');
    }
    setSharedPhotoIndex(0);
  }, [safeRoomId, config.initialItems, config.initialSharedMedia]);

  // Cleanup created ObjectURLs on unmount
  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      objectUrlsRef.current = [];
    };
  }, []);

  // Live timer
  useEffect(() => {
    if (!isOpen) {
      setElapsedSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  // Dual Real-Time Sync: BroadcastChannel + Firestore meetingRooms/{roomId}
  useEffect(() => {
    if (!isOpen) return;

    // 1. BroadcastChannel for instant zero-latency local multi-tab interaction
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(`mozfacil_interactive_room_${safeRoomId}`);
      channelRef.current = channel;
      channel.onmessage = (event) => {
        const data = event.data;
        if (!data || typeof data !== 'object') return;
        if (data.type === 'room_media_share') {
          setSharedMedia(data.media || null);
          setSharedPhotoIndex(data.photoIndex ?? 0);
          if (data.media) setStageFocus('media');
        } else if (data.type === 'room_media_close') {
          setSharedMedia(null);
          setStageFocus((prev) => (prev === 'media' ? 'host' : prev));
        } else if (data.type === 'room_photo_index') {
          setSharedPhotoIndex(Number(data.photoIndex || 0));
        } else if (data.type === 'room_video_sync' && sharedVideoRef.current) {
          const videoEl = sharedVideoRef.current;
          isSyncingVideoRef.current = true;
          if (
            typeof data.currentTime === 'number' &&
            Math.abs(videoEl.currentTime - data.currentTime) > 0.8
          ) {
            videoEl.currentTime = data.currentTime;
          }
          if (data.action === 'play') {
            videoEl.play().catch(() => {});
          } else if (data.action === 'pause') {
            videoEl.pause();
          }
          isSyncingVideoRef.current = false;
        } else if (data.type === 'room_chat_msg' && data.message) {
          const incoming = data.message as InteractiveRoomChatMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [
              ...prev,
              {
                ...incoming,
                sender: incoming.senderId === peerId ? 'me' : 'other',
              },
            ];
          });
          if (!showChat) {
            setUnreadChatCount((c) => c + 1);
          }
        } else if (data.type === 'room_chat_edit' && data.messageId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === data.messageId
                ? { ...m, text: data.text, edited: true }
                : m
            )
          );
        } else if (
          data.type === 'room_chat_delete' &&
          Array.isArray(data.messageIds)
        ) {
          const removeSet = new Set<string>(data.messageIds);
          setMessages((prev) => prev.filter((m) => !removeSet.has(m.id)));
        }
      };
    }

    // 2. Firestore room document + participants subcollection for guest links
    const roomDocRef = doc(db, 'meetingRooms', safeRoomId);
    const participantDocRef = doc(
      db,
      'meetingRooms',
      safeRoomId,
      'participants',
      peerId
    );

    const initFirestoreRoom = async () => {
      try {
        const snap = await getDoc(roomDocRef);
        if (!snap.exists()) {
          await setDoc(roomDocRef, {
            roomId: safeRoomId,
            status: 'active',
            createdBy: auth.currentUser?.uid || peerId,
            startedAt: serverTimestamp(),
            moduleKey: config.moduleKey,
            roomTitle,
            activeMedia:
              config.initialSharedMedia &&
              !config.initialSharedMedia.isLocalObjectUrl
                ? config.initialSharedMedia
                : null,
            chatMessages: [],
            updatedAt: serverTimestamp(),
          });
        }
        await setDoc(participantDocRef, {
          peerId,
          name: (guestName || 'Convidado').slice(0, 120),
          roleLabel: currentUserName ? 'Participante' : 'Convidado',
          isOnline: true,
          isMuted: !micOn,
          isCamOn: camOn,
          updatedAtMs: Date.now(),
        });
      } catch {
        // Resilient fallback: room works locally even if offline
      }
    };

    void initFirestoreRoom();

    const unsubRoom = onSnapshot(
      roomDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        if (typeof data.roomTitle === 'string' && data.roomTitle.trim()) {
          setRoomTitle(data.roomTitle);
        }
        if (data.activeMedia && typeof data.activeMedia === 'object') {
          const remoteMedia = data.activeMedia as InteractiveRoomMediaItem;
          setSharedMedia((prev) => {
            if (prev?.id === remoteMedia.id && prev?.isLocalObjectUrl) {
              return prev;
            }
            return remoteMedia;
          });
        }
        if (Array.isArray(data.chatMessages)) {
          const remoteMsgs = data.chatMessages as InteractiveRoomChatMessage[];
          setMessages((prev) => {
            const byId = new Map<string, InteractiveRoomChatMessage>();
            prev.forEach((m) => byId.set(m.id, m));
            remoteMsgs.forEach((m) => {
              if (!m || !m.id) return;
              byId.set(m.id, {
                ...m,
                sender: m.senderId === peerId ? 'me' : 'other',
              });
            });
            return Array.from(byId.values());
          });
        }
      },
      () => {}
    );

    const unsubParticipants = onSnapshot(
      collection(db, 'meetingRooms', safeRoomId, 'participants'),
      (snap) => {
        const list: InteractiveRoomParticipant[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          if (!d?.peerId || !d?.name) return;
          list.push({
            peerId: String(d.peerId),
            name: String(d.name),
            roleLabel:
              typeof d.roleLabel === 'string' ? d.roleLabel : 'Participante',
            isOnline: d.isOnline !== false,
            isMuted: Boolean(d.isMuted),
            isCamOn: Boolean(d.isCamOn),
            updatedAtMs: Number(d.updatedAtMs || Date.now()),
          });
        });
        setParticipants(list);
      },
      () => {}
    );

    return () => {
      if (channel) {
        channel.close();
        channelRef.current = null;
      }
      unsubRoom();
      unsubParticipants();
      void deleteDoc(participantDocRef).catch(() => {});
    };
  }, [isOpen, safeRoomId, peerId]);

  // Sync participant audio/cam/name changes cleanly
  useEffect(() => {
    if (!isOpen) return;
    const participantDocRef = doc(
      db,
      'meetingRooms',
      safeRoomId,
      'participants',
      peerId
    );
    void setDoc(
      participantDocRef,
      {
        peerId,
        name: (guestName.trim() || 'Convidado').slice(0, 120),
        roleLabel: currentUserName ? 'Participante' : 'Convidado',
        isOnline: true,
        isMuted: !micOn,
        isCamOn: camOn,
        updatedAtMs: Date.now(),
      },
      { merge: true }
    ).catch(() => {});
  }, [isOpen, safeRoomId, peerId, guestName, micOn, camOn, currentUserName]);

  // Local Camera WebRTC stream (Frontal / Exterior switching)
  useEffect(() => {
    let active = true;
    const stopCam = () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (localPipVideoRef.current) localPipVideoRef.current.srcObject = null;
      if (localStageVideoRef.current)
        localStageVideoRef.current.srcObject = null;
      setLocalCameraReady(false);
    };

    if (!isOpen || !camOn) {
      stopCam();
      setLocalCameraStatus('idle');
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
        localStreamRef.current = stream;
        if (localPipVideoRef.current) {
          localPipVideoRef.current.srcObject = stream;
          localPipVideoRef.current.play().catch(() => {});
        }
        if (localStageVideoRef.current) {
          localStageVideoRef.current.srcObject = stream;
          localStageVideoRef.current.play().catch(() => {});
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
  }, [isOpen, camOn, cameraFacingMode]);

  // Re-attach camera stream when swapping PiP <-> Main Stage
  useEffect(() => {
    const stream = localStreamRef.current;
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

  const persistMessagesToRoom = async (nextMsgs: InteractiveRoomChatMessage[]) => {
    try {
      const compactMsgs = nextMsgs
        .slice(-50)
        .map((m) => ({
          ...m,
          media:
            m.media && !m.media.isLocalObjectUrl
              ? m.media
              : undefined,
        }));
      await updateDoc(doc(db, 'meetingRooms', safeRoomId), {
        chatMessages: compactMsgs,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // keep channel + local state synchronized
    }
  };

  const handleShareMedia = (item: InteractiveRoomMediaItem) => {
    setSharedMedia(item);
    setSharedPhotoIndex(0);
    setStageFocus('media');
    setShowGallery(false);
    setShortcutsMenuOpen(false);
    channelRef.current?.postMessage({
      type: 'room_media_share',
      media: item,
      photoIndex: 0,
    });
    if (!item.isLocalObjectUrl && !item.url.startsWith('data:')) {
      void updateDoc(doc(db, 'meetingRooms', safeRoomId), {
        activeMedia: item,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleCloseSharedMedia = () => {
    setSharedMedia(null);
    setStageFocus((prev) => (prev === 'media' ? 'host' : prev));
    channelRef.current?.postMessage({ type: 'room_media_close' });
  };

  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const uploaded: InteractiveRoomMediaItem[] = files.map((file, idx) => {
      const isVideo = file.type.startsWith('video/');
      const objectUrl = URL.createObjectURL(file);
      objectUrlsRef.current.push(objectUrl);
      const cleanTitle =
        file.name.replace(/\.[^/.]+$/, '') || (isVideo ? 'Vídeo' : 'Foto');
      return {
        id: `room-media-${Date.now()}-${idx}`,
        type: isVideo ? 'video' : 'photo',
        title: cleanTitle,
        url: objectUrl,
        photos: isVideo ? undefined : [objectUrl],
        isLocalObjectUrl: true,
      };
    });

    setGalleryItems((prev) => [...uploaded, ...prev]);
    if (uploaded[0]) {
      handleShareMedia(uploaded[0]);
    }
    setShowCameraPanel(false);
    e.target.value = '';
  };

  const handleSwitchCameraFacing = () => {
    setCamOn(true);
    setLocalPipHidden(false);
    setCameraFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleCaptureCameraPhoto = () => {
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
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        const snapItem: InteractiveRoomMediaItem = {
          id: `cam-snap-${Date.now()}`,
          type: 'photo',
          title: 'Foto da Câmara',
          url: dataUrl,
          photos: [dataUrl],
        };
        setGalleryItems((prev) => [snapItem, ...prev]);
        handleShareMedia(snapItem);
        setShowCameraPanel(false);
        return;
      }
    }
    camCaptureInputRef.current?.click();
  };

  const handleVideoPlaybackSync = (action: 'play' | 'pause' | 'seek') => {
    if (isSyncingVideoRef.current || !sharedVideoRef.current) return;
    channelRef.current?.postMessage({
      type: 'room_video_sync',
      action,
      currentTime: sharedVideoRef.current.currentTime,
    });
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
          text: `Entre na sala ${shareTitle}`,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback to WhatsApp URL
      }
    }
    window.location.assign(
      `https://wa.me/?text=${encodeURIComponent(`${shareTitle}: ${inviteUrl}`)}`
    );
  };

  const handleRegenerateInviteLink = () => {
    const nextRoomId = generateInteractiveRoomId(config.moduleKey);
    setLinkCopied(false);
    onUpdateRoomConfig?.({
      ...config,
      roomId: nextRoomId,
      roomTitle,
    });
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

  // Chat Handlers
  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = chatInput.trim();
    if (!cleanText) return;

    if (editingMsg) {
      const next = messages.map((m) =>
        m.id === editingMsg.id ? { ...m, text: cleanText, edited: true } : m
      );
      setMessages(next);
      channelRef.current?.postMessage({
        type: 'room_chat_edit',
        messageId: editingMsg.id,
        text: cleanText,
      });
      void persistMessagesToRoom(next);
      setEditingMsg(null);
      setChatInput('');
      return;
    }

    const newMsg: InteractiveRoomChatMessage = {
      id: `rm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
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

    const next = [...messages, newMsg];
    setMessages(next);
    channelRef.current?.postMessage({
      type: 'room_chat_msg',
      message: newMsg,
    });
    void persistMessagesToRoom(next);
    setChatInput('');
    setReplyingTo(null);
  };

  const handleDeleteMessagesByIds = (ids: string[]) => {
    if (ids.length === 0) return;
    const nowMs = Date.now();
    const removeSet = new Set(ids);
    const removedEntries = messages
      .filter((m) => removeSet.has(m.id))
      .map((m) => ({ message: m, deletedAt: nowMs }));

    const next = messages.filter((m) => !removeSet.has(m.id));
    setMessages(next);
    setDeletedMessages((prev) => [
      ...removedEntries,
      ...prev.filter((d) => nowMs - d.deletedAt <= ROOM_DELETED_RECOVERY_LIMIT_MS),
    ]);
    setSelectedMessageIds([]);
    setMultiSelectMode(false);
    setActiveMessageMenuId(null);
    channelRef.current?.postMessage({
      type: 'room_chat_delete',
      messageIds: ids,
    });
    void persistMessagesToRoom(next);
  };

  const handleRecoverDeletedMessages = (ids?: string[]) => {
    const nowMs = Date.now();
    const valid = deletedMessages.filter(
      (entry) => nowMs - entry.deletedAt <= ROOM_DELETED_RECOVERY_LIMIT_MS
    );
    const targetSet = ids ? new Set(ids) : null;
    const toRestore = valid.filter((e) =>
      targetSet ? targetSet.has(e.message.id) : true
    );
    const remainingDeleted = valid.filter((e) =>
      targetSet ? !targetSet.has(e.message.id) : false
    );
    if (toRestore.length === 0) return;

    const existingIds = new Set(messages.map((m) => m.id));
    const restored = toRestore
      .map((e) => e.message)
      .filter((m) => !existingIds.has(m.id));
    const next = [...messages, ...restored];
    setMessages(next);
    setDeletedMessages(remainingDeleted);
    setShowDeletedRecovery(false);
    void persistMessagesToRoom(next);
  };

  if (!isOpen) return null;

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
                    handleCaptureCameraPhoto();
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
            {config.hostAvatarUrl ? (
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
          </div>
        )}

        {/* Secondary Draggable PiP when Media is Shared */}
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
                    {roomTitle.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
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
              {activeStageFocus === 'media' ? config.moduleLabel : sharedMedia.title}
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
                  setStageFocus(sharedMedia ? 'media' : 'host');
                }}
                aria-label="Minimizar minha câmara"
                className="w-6 h-6 rounded-full bg-black/75 text-white border border-white/30 flex items-center justify-center cursor-pointer"
              >
                <Minimize2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setStageFocus(sharedMedia ? 'media' : 'host');
                  setLocalPipHidden(true);
                }}
                aria-label="Ocultar minha câmara"
                className="w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white border border-white/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            {config.hostAvatarUrl ? (
              <img
                src={config.hostAvatarUrl}
                alt={roomTitle}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <span className="text-sm font-black text-white">
                {roomTitle.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[10px] font-black text-white truncate pointer-events-none">
              {roomTitle}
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
                onClick={handleRegenerateInviteLink}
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
                onClick={handleCaptureCameraPhoto}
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

        {/* Gallery & Items Drawer */}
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
                  onClick={handleCaptureCameraPhoto}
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
                    onClick={() => handleDeleteMessagesByIds(selectedMessageIds)}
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
                          handleDeleteMessagesByIds([activeTargetMessage.id]);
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
                        onClick={() => handleRecoverDeletedMessages()}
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
                          handleRecoverDeletedMessages([entry.message.id])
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
                                  const next = messages.map((msg) =>
                                    msg.id === m.id
                                      ? { ...msg, reaction: emoji }
                                      : msg
                                  );
                                  setMessages(next);
                                  setActiveMessageMenuId(null);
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
                  {editingMsg ? `Editando: ${editingMsg.text}` : `Respondendo: ${replyingTo?.text}`}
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
              onSubmit={handleSendChat}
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
