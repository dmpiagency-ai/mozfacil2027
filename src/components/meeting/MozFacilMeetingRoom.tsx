import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  Video,
  VideoOff,
  Clock,
  Users,
  Leaf,
  Monitor,
  Share2,
  FileCheck,
  ClipboardList,
  MessageSquare,
  Copy,
  Check,
  RefreshCw,
  Camera,
  X,
  Handshake,
  Coins,
  Download,
  FileText,
  Scale,
  Hand,
  Smile,
  LogOut,
  Plus,
  CalendarCheck,
  Upload,
  Sparkles,
  UserPlus,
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
} from '../../types/meeting';
import {
  INITIAL_MEETING_DATA,
  MEETING_CREDIT_COSTS,
  MeetingAttendanceEntry,
  createAvatarSvg,
  saveMeetingMinuteToFirestore,
  generateSmartSummaryAndDecisions,
  translateTranscriptPtToEn,
  performMeetingTaskCreditDebit,
  printOrExportActaAsDocument,
  exportAttendanceListAsPdf,
  exportAttendanceListAsExcelCsv,
  exportOfficialMeetingDocumentAsPdf,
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

interface MozFacilMeetingRoomProps {
  onBackToApp: () => void;
  initialMeetingId?: string;
  userCredits?: number;
  firebaseUserUid?: string | null;
  userName?: string | null;
  onActivateCreditPackage?: (pkgId: CreditPackageId) => Promise<void>;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function resolveInitialRoomCodeFromUrl(fallbackCode: string): string {
  if (typeof window === 'undefined') return fallbackCode;
  const params = new URLSearchParams(window.location.search);
  const rawRoom = params.get('meetingRoom') || params.get('sala') || '';
  const cleaned = rawRoom.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return cleaned.length >= 3 ? cleaned : fallbackCode;
}

function resolveInviteMetadataFromUrl(): {
  mode: 'register_setup' | 'quick_join';
  host: string;
  province: string;
  start: string;
  end: string;
} {
  if (typeof window === 'undefined') {
    return {
      mode: 'register_setup',
      host: 'Pedro Ngale',
      province: 'Maputo',
      start: '09:00',
      end: '10:00',
    };
  }
  const params = new URLSearchParams(window.location.search);
  const isInvite = params.get('invite') === '1' || params.get('quickJoin') === '1';
  return {
    mode: isInvite ? 'quick_join' : 'register_setup',
    host: params.get('host') || 'Pedro Ngale',
    province: params.get('province') || 'Maputo',
    start: params.get('start') || '09:00',
    end: params.get('end') || '10:00',
  };
}

type RightPopoverType = 'presenca' | 'documentos' | 'traducao' | null;
type ActiveBoardOverlay =
  | 'none'
  | 'acta'
  | 'chat'
  | 'declaracao'
  | 'requerimento'
  | 'juramentada';

export const MozFacilMeetingRoom: React.FC<MozFacilMeetingRoomProps> = ({
  onBackToApp,
  userCredits,
  firebaseUserUid,
  userName,
  onActivateCreditPackage,
}) => {
  const [meeting, setMeeting] = useState<MozFacilMeetingSession>(() => {
    const initialCode = resolveInitialRoomCodeFromUrl(INITIAL_MEETING_DATA.roomCode);
    return {
      ...INITIAL_MEETING_DATA,
      roomCode: initialCode,
    };
  });

  // MozFácil Credit Balance (1 Crédito = 1 MT)
  const [creditsBalance, setCreditsBalance] = useState<number>(() =>
    typeof userCredits === 'number' ? userCredits : 10
  );

  useEffect(() => {
    if (typeof userCredits === 'number') {
      setCreditsBalance(userCredits);
    }
  }, [userCredits]);

  const [remainingSeconds, setRemainingSeconds] = useState(meeting.remainingSeconds);
  const [currentTimeStr, setCurrentTimeStr] = useState(() =>
    new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })
  );

  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [isTranslating, setIsTranslating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [activeReaction, setActiveReaction] = useState<string | null>(null);
  const [micVolumeLevel, setMicVolumeLevel] = useState(0);

  // Floating Menus & Popovers matching the exact UX design
  const [isRightToolbarOpen, setIsRightToolbarOpen] = useState(true);
  const [activeRightPopover, setActiveRightPopover] = useState<RightPopoverType>(null);
  const [isBottomQuickBarOpen, setIsBottomQuickBarOpen] = useState(true);
  const [boardOverlay, setBoardOverlay] = useState<ActiveBoardOverlay>('none');
  const [isEditingTopic, setIsEditingTopic] = useState(false);

  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Modals
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isRoomLobbyOpen, setIsRoomLobbyOpen] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  // Pre-Meeting Registration Gate: Users accessing Meeting from Profissionais must first complete Registration / Setup
  const [hasCompletedMeetingRegistration, setHasCompletedMeetingRegistration] =
    useState<boolean>(false);
  const [inviteMeta] = useState(() => resolveInviteMetadataFromUrl());
  const [, setSelectedUserRole] = useState<MeetingUserProfileRole>('Moderador');

  // Room Join / Customization Inputs
  const [roomCodeInput, setRoomCodeInput] = useState(meeting.roomCode);
  const [localUserName, setLocalUserName] = useState(userName || 'Pedro Ngale');
  const [localUserCity, setLocalUserCity] = useState('Maputo');

  // Attendance List (Lista de Presença) initialized with current user and updated dynamically as peers join or are added
  const [attendanceList, setAttendanceList] = useState<MeetingAttendanceEntry[]>(() => {
    const joinTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    return [
      {
        id: 'att_local',
        name: userName || 'Titular MozFácil',
        location: 'Maputo',
        joinedAt: joinTime,
      },
    ];
  });
  const [newAttendeeName, setNewAttendeeName] = useState('');
  const [newAttendeeLocation, setNewAttendeeLocation] = useState('Maputo');
  const [isAddingAttendee, setIsAddingAttendee] = useState(false);

  // Official Documents State (Declaração, Requerimento, Tradução Juramentada)
  const [docRecipient, setDocRecipient] = useState(
    'Direcção do Projecto / Entidade Contratante'
  );
  const [docBodyText, setDocBodyText] = useState(
    'Declaro, para os devidos efeitos legais e contratuais na plataforma MozFácil, que participei na sessão de trabalho supra identificada, tendo tomado conhecimento e subscrito as deliberações constantes da respectiva Acta.'
  );

  // Whiteboard interactive notes
  const [whiteboardText, setWhiteboardText] = useState('');

  // Media Streams & Call State
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remotePeerStream, setRemotePeerStream] = useState<MediaStream | null>(null);
  const [remotePeerName, setRemotePeerName] = useState<string>('Convidado Remoto');
  const [isWebRtcConnected, setIsWebRtcConnected] = useState(false);
  const [isLoopbackCallActive, setIsLoopbackCallActive] = useState(false);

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
  const localPeerIdRef = useRef<string>(`peer_${Math.random().toString(36).slice(2, 9)}`);
  const localVideoBottomRightRef = useRef<HTMLVideoElement | null>(null);
  const localVideoTopCenterRef = useRef<HTMLVideoElement | null>(null);
  const localVideoBottomLeftRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoTopLeftRef = useRef<HTMLVideoElement | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const loopbackReceiverPcRef = useRef<RTCPeerConnection | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const slideUploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  // Keep first attendance record synced with localUserName
  useEffect(() => {
    setAttendanceList((prev) =>
      prev.map((item) =>
        item.id === 'att_local'
          ? { ...item, name: localUserName, location: localUserCity }
          : item
      )
    );
  }, [localUserName, localUserCity]);

  // =========================================================================
  // 1. REAL CAMERA & MICROPHONE INITIALIZATION
  // =========================================================================
  const initOrUpdateCamera = useCallback(
    async (facing: 'user' | 'environment', txovaLowData: boolean) => {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const widthIdeal = txovaLowData ? 320 : 640;
          const heightIdeal = txovaLowData ? 180 : 360;
          const frameRateIdeal = txovaLowData ? 15 : 24;

          let newStream: MediaStream;
          try {
            newStream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: facing,
                width: { ideal: widthIdeal },
                height: { ideal: heightIdeal },
                frameRate: { ideal: frameRateIdeal },
              },
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });
          } catch {
            try {
              newStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: facing },
                audio: true,
              });
            } catch {
              try {
                newStream = await navigator.mediaDevices.getUserMedia({
                  video: true,
                  audio: true,
                });
              } catch {
                newStream = await navigator.mediaDevices.getUserMedia({
                  video: true,
                  audio: false,
                });
              }
            }
          }

          newStream.getAudioTracks().forEach((t) => {
            t.enabled = !isMicMuted;
          });
          newStream.getVideoTracks().forEach((t) => {
            t.enabled = isVideoEnabled;
          });

          if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((t) => t.stop());
          }

          setLocalStream(newStream);

          if (peerConnectionRef.current) {
            const senders = peerConnectionRef.current.getSenders();
            const videoTrack = newStream.getVideoTracks()[0];
            const audioTrack = newStream.getAudioTracks()[0];
            senders.forEach((sender) => {
              if (sender.track?.kind === 'video' && videoTrack && !isScreenSharing) {
                sender.replaceTrack(videoTrack).catch(() => {});
              }
              if (sender.track?.kind === 'audio' && audioTrack) {
                sender.replaceTrack(audioTrack).catch(() => {});
              }
            });
          }

          setNetworkStats((prev) => ({
            ...prev,
            videoResolution: `${widthIdeal}x${heightIdeal}`,
          }));
        }
      } catch {
        // User denied camera permission or headless browser
      }
    },
    [isMicMuted, isVideoEnabled, isScreenSharing]
  );

  useEffect(() => {
    initOrUpdateCamera(cameraFacingMode, meeting.isTxovaMode);
    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cameraFacingMode]);

  // Bind localStream to video elements with guaranteed play()
  useEffect(() => {
    if (localVideoBottomRightRef.current && localStream) {
      localVideoBottomRightRef.current.srcObject = localStream;
      localVideoBottomRightRef.current.play().catch(() => {});
    }
    if (localVideoTopCenterRef.current && localStream) {
      localVideoTopCenterRef.current.srcObject = localStream;
      localVideoTopCenterRef.current.play().catch(() => {});
    }
    if (localVideoBottomLeftRef.current && (remotePeerStream || localStream)) {
      localVideoBottomLeftRef.current.srcObject = remotePeerStream || localStream;
      localVideoBottomLeftRef.current.play().catch(() => {});
    }
  }, [localStream, remotePeerStream, isVideoEnabled, hasCompletedMeetingRegistration]);

  // Bind remotePeerStream to remoteVideoTopLeftRef with guaranteed play()
  useEffect(() => {
    if (remoteVideoTopLeftRef.current && remotePeerStream) {
      remoteVideoTopLeftRef.current.srcObject = remotePeerStream;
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

    const audioTracks = localStream.getAudioTracks();
    if (audioTracks.length === 0) return;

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
  // 3. REAL MULTI-TAB / MULTI-PEER WEBRTC SIGNALING & ROOM SYNC
  // =========================================================================
  const setupPeerConnectionForRoom = useCallback(
    (channel: BroadcastChannel, targetPeerName?: string) => {
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionRef.current = pc;

      const activeStream = localStreamRef.current;
      if (activeStream) {
        activeStream.getTracks().forEach((track) => {
          pc.addTrack(track, activeStream);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          channel.postMessage({
            type: 'webrtc_ice',
            senderPeerId: localPeerIdRef.current,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          setRemotePeerStream(stream);
          setIsWebRtcConnected(true);
          if (targetPeerName) {
            setRemotePeerName(targetPeerName);
          }
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          setIsWebRtcConnected(true);
        } else if (state === 'disconnected' || state === 'failed' || state === 'closed') {
          setIsWebRtcConnected(false);
        }
      };

      return pc;
    },
    []
  );

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;

    const channelName = `mozfacil_webrtc_${meeting.roomCode}`;
    const channel = new BroadcastChannel(channelName);
    broadcastChannelRef.current = channel;

    channel.onmessage = async (event) => {
      const data = event.data;
      if (!data || data.senderPeerId === localPeerIdRef.current) return;

      try {
        if (data.type === 'peer_join') {
          const joinedName = data.userName || 'Participante';
          const joinedCity = data.userCity || 'Moçambique';
          setRemotePeerName(`${joinedName} • ${joinedCity}`);
          setNotificationMessage(`${joinedName} entrou na sala ${meeting.roomCode}!`);

          const joinTimestamp = new Date().toLocaleTimeString('pt-MZ', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setAttendanceList((prev) => {
            if (prev.some((a) => a.id === data.senderPeerId)) return prev;
            return [
              ...prev,
              {
                id: data.senderPeerId,
                name: joinedName,
                location: joinedCity,
                joinedAt: joinTimestamp,
              },
            ];
          });

          const pc = setupPeerConnectionForRoom(channel, `${joinedName} • ${joinedCity}`);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          channel.postMessage({
            type: 'webrtc_offer',
            senderPeerId: localPeerIdRef.current,
            userName: localUserName,
            userCity: localUserCity,
            sdp: offer,
          });
        } else if (data.type === 'webrtc_offer') {
          const joinedName = data.userName || 'Participante';
          const joinedCity = data.userCity || 'Moçambique';
          setRemotePeerName(`${joinedName} • ${joinedCity}`);
          const joinTimestamp = new Date().toLocaleTimeString('pt-MZ', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setAttendanceList((prev) => {
            if (prev.some((a) => a.id === data.senderPeerId)) return prev;
            return [
              ...prev,
              {
                id: data.senderPeerId,
                name: joinedName,
                location: joinedCity,
                joinedAt: joinTimestamp,
              },
            ];
          });

          const pc = setupPeerConnectionForRoom(channel, `${joinedName} • ${joinedCity}`);
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          channel.postMessage({
            type: 'webrtc_answer',
            senderPeerId: localPeerIdRef.current,
            userName: localUserName,
            userCity: localUserCity,
            sdp: answer,
          });
        } else if (data.type === 'webrtc_answer') {
          if (peerConnectionRef.current) {
            await peerConnectionRef.current.setRemoteDescription(
              new RTCSessionDescription(data.sdp)
            );
            setIsWebRtcConnected(true);
          }
        } else if (data.type === 'webrtc_ice') {
          if (peerConnectionRef.current && data.candidate) {
            await peerConnectionRef.current.addIceCandidate(
              new RTCIceCandidate(data.candidate)
            );
          }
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
      } catch {
        // Ignore transient signaling race conditions
      }
    };

    channel.postMessage({
      type: 'peer_join',
      senderPeerId: localPeerIdRef.current,
      userName: localUserName,
      userCity: localUserCity,
    });

    return () => {
      channel.close();
      broadcastChannelRef.current = null;
    };
  }, [meeting.roomCode, localUserName, localUserCity, setupPeerConnectionForRoom]);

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

      if (peerConnectionRef.current) {
        try {
          const stats = await peerConnectionRef.current.getStats();
          stats.forEach((report) => {
            if (report.type === 'outbound-rtp' && typeof report.packetsSent === 'number') {
              packetsSent += report.packetsSent;
            }
            if (report.type === 'inbound-rtp' && typeof report.packetsReceived === 'number') {
              packetsReceived += report.packetsReceived;
            }
            if (
              report.type === 'candidate-pair' &&
              report.state === 'succeeded' &&
              typeof report.currentRoundTripTime === 'number'
            ) {
              liveRtt = Math.max(1, Math.round(report.currentRoundTripTime * 1000));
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
  }, [isWebRtcConnected, isLoopbackCallActive, meeting.isTxovaMode, localStream, attendanceList.length]);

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
        speakerName: localUserName,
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

  // Countdown timer & Current Clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setCurrentTimeStr(
        new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formatHoursMinutesSeconds = (totalSecs: number) => {
    const hrs = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
    const mins = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
    const secs = String(totalSecs % 60).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  };

  // =========================================================================
  // 6. INTERACTIVE HANDLERS
  // =========================================================================
  const handleToggleMic = () => {
    setIsMicMuted((prev) => {
      const next = !prev;
      if (localStream) {
        localStream.getAudioTracks().forEach((track) => {
          track.enabled = !next;
        });
      }
      return next;
    });
  };

  const handleToggleVideo = () => {
    setIsVideoEnabled((prev) => {
      const next = !prev;
      if (localStream && localStream.getVideoTracks().length > 0) {
        localStream.getVideoTracks().forEach((track) => {
          track.enabled = next;
        });
      }
      if (next && (!localStream || localStream.getVideoTracks().every((t) => t.readyState === 'ended'))) {
        initOrUpdateCamera(cameraFacingMode, meeting.isTxovaMode);
      }
      return next;
    });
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
    } else {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
          const stream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false,
          });
          stream.getVideoTracks()[0].onended = () => {
            setScreenStream(null);
            setIsScreenSharing(false);
            setMeeting((prev) => ({ ...prev, presentationMode: 'slides' }));
          };
          setScreenStream(stream);
          setIsScreenSharing(true);
          setBoardOverlay('none');
          setMeeting((prev) => ({ ...prev, presentationMode: 'screenshare' }));

          if (peerConnectionRef.current) {
            const screenTrack = stream.getVideoTracks()[0];
            const videoSender = peerConnectionRef.current
              .getSenders()
              .find((s) => s.track?.kind === 'video');
            if (videoSender && screenTrack) {
              videoSender.replaceTrack(screenTrack).catch(() => {});
            }
          }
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
      return {
        ...prev,
        currentSlideIndex: index,
      };
    });
  };

  const handleAddSlide = (slide: MeetingSlide) => {
    setMeeting((prev) => {
      const nextSlides = [...prev.slides, slide];
      broadcastChannelRef.current?.postMessage({
        type: 'slide_sync',
        senderPeerId: localPeerIdRef.current,
        slideIndex: nextSlides.length - 1,
        slides: nextSlides,
      });
      return {
        ...prev,
        slides: nextSlides,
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
        handleSelectSlide(meeting.slides.length);
        setBoardOverlay('none');
        setMeeting((prev) => ({ ...prev, presentationMode: 'slides' }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleChangeStageMode = (mode: MeetingStageMode) => {
    setMeeting((prev) => ({
      ...prev,
      presentationMode: mode,
    }));
  };

  // Trigger Live Reaction
  const handleTriggerReaction = () => {
    const emojis = ['👍', '👏', '🤝', '✅', '💡'];
    const chosen = emojis[Math.floor(Math.random() * emojis.length)];
    setActiveReaction(`${localUserName}: ${chosen}`);
    broadcastChannelRef.current?.postMessage({
      type: 'reaction_sync',
      senderPeerId: localPeerIdRef.current,
      userName: localUserName,
      emoji: chosen,
    });
    setNotificationMessage(`Reação enviada na sala: ${chosen}`);
  };

  // Toggle Raise Hand
  const handleToggleHandRaise = () => {
    setIsHandRaised((prev) => {
      const next = !prev;
      setNotificationMessage(
        next
          ? `${localUserName} pediu a palavra (Mão Levantada ✋)`
          : 'Mão baixada.'
      );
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
    setAttendanceList((prev) => [
      ...prev,
      {
        id: `att_${Date.now()}`,
        name: newAttendeeName.trim(),
        location: newAttendeeLocation.trim() || 'Moçambique',
        joinedAt: joinTimestamp,
      },
    ]);
    setNewAttendeeName('');
    setIsAddingAttendee(false);
    setNotificationMessage('Participante registado na Lista de Presença.');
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
      senderId: 'part_pedro',
      senderName: localUserName,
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
        return {
          ...prev,
          chatMessages: nextChat,
          minute: updatedMinute,
        };
      }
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

    setNotificationMessage('Comentário fixado e convertido em decisão na Acta Oficial!');
  };

  const handleLikeChatMessage = (messageId: string) => {
    setMeeting((prev) => ({
      ...prev,
      chatMessages: prev.chatMessages.map((m) =>
        m.id === messageId ? { ...m, likes: m.likes + 1 } : m
      ),
    }));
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
        userName: localUserName,
        currentBalance: creditsBalance,
        taskType,
      });

      if (result.success) {
        setCreditsBalance(result.remainingCredits);
        setNotificationMessage(
          `${result.taskLabel}: -${result.creditsUsed} crédito consumido • Saldo: ${result.remainingCredits} crédito(s)`
        );
      } else {
        setNotificationMessage(
          result.error || 'Saldo de créditos insuficiente para esta tarefa.'
        );
      }

      return {
        success: result.success,
        remainingCredits: result.remainingCredits,
        error: result.error,
      };
    },
    [firebaseUserUid, localUserName, creditsBalance]
  );

  const handleTopUpPackage = async (pkgId: CreditPackageId) => {
    const pkg = CREDIT_PACKAGES.find((p) => p.id === pkgId);
    if (!pkg) return;

    if (firebaseUserUid && onActivateCreditPackage) {
      await onActivateCreditPackage(pkgId);
    }
    setCreditsBalance((prev) => prev + pkg.credits);
    setNotificationMessage(
      `Pacote ${pkg.creditsLabel} ativado (+${pkg.credits} créditos)! Saldo atual: ${creditsBalance + pkg.credits} créditos.`
    );
  };

  const handleExportActaWithCredit = async () => {
    if (creditsBalance < MEETING_CREDIT_COSTS.export_acta_pdf.credits) {
      setIsPaymentModalOpen(true);
      setNotificationMessage(
        'Saldo insuficiente para exportar o PDF da Acta. Recarregue créditos na janela Fechar Contrato.'
      );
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
      setNotificationMessage(
        'Saldo insuficiente (1 crédito necessário). Recarregue créditos na janela Fechar Contrato.'
      );
      return;
    }
    const res = await handleConsumeCreditForTask('export_acta_pdf');
    if (res.success) {
      exportOfficialMeetingDocumentAsPdf({
        docType,
        meetingTitle: meeting.title,
        authorName: localUserName,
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
      setNotificationMessage(
        'Saldo insuficiente para gerar o Resumo Inteligente (-1 crédito). Recarregue créditos para continuar.'
      );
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
      broadcastChannelRef.current?.postMessage({
        type: 'minute_sync',
        senderPeerId: localPeerIdRef.current,
        minute: updatedMinute,
      });
      setNotificationMessage(
        newDecisionsAdded > 0
          ? `Resumo Inteligente gerado (-1 crédito)! ${newDecisionsAdded} nova(s) deliberação(ões) na Acta. Saldo: ${res.remainingCredits} créd.`
          : `Resumo Inteligente atualizado (-1 crédito)! Saldo: ${res.remainingCredits} créd.`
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
    setNotificationMessage(
      contract
        ? `Contrato N.º ${contract.contractNumber} fechado com sucesso! Pode exportar o PDF quando desejar.`
        : `Contrato e Acta N.º ${meeting.minute.actaNumber} homologados com sucesso!`
    );
  };

  const buildShareableRoomUrl = (code: string) => {
    if (typeof window === 'undefined') return `/meeting?meetingRoom=${code}`;
    const baseUrl = `${window.location.origin}/meeting?meetingRoom=${encodeURIComponent(code)}`;
    return baseUrl;
  };

  const handleCopyRoomInvite = () => {
    const inviteUrl = buildShareableRoomUrl(meeting.roomCode);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(inviteUrl).then(() => {
        setLinkCopied(true);
        setNotificationMessage('Link de convite copiado! Envie ao participante para entrar na reunião.');
      });
    }
  };

  const handleApplyRoomJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode =
      roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'SALA-01';

    setMeeting((prev) => ({
      ...prev,
      roomCode: cleanedCode,
      participants: prev.participants.map((p) =>
        p.id === 'part_pedro'
          ? {
              ...p,
              name: localUserName.trim() || 'Titular',
              location: localUserCity.trim() || 'Maputo',
              avatarUrl: createAvatarSvg(
                (localUserName.trim() || 'TM').slice(0, 2),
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
    setNotificationMessage('Dados da reunião atualizados.');
  };

  const handleGenerateRandomRoom = () => {
    const randNum = Math.floor(1000 + Math.random() * 9000);
    const nextCode = `SALA-${randNum}`;
    setRoomCodeInput(nextCode);
  };

  const handleCompleteRegistrationAndJoin = (regData: MeetingRegistrationData) => {
    const fullName = `${regData.firstName} ${regData.lastName}`.trim() || 'Pedro Ngale';
    const selectedCity = regData.province || 'Maputo';
    const joinTimestamp = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setLocalUserName(fullName);
    setLocalUserCity(selectedCity);
    setSelectedUserRole(regData.profileRole);

    setAttendanceList((prev) => {
      const updated = prev.map((item) =>
        item.id === 'att_local'
          ? {
              ...item,
              name: fullName,
              location: selectedCity,
              joinedAt: joinTimestamp,
            }
          : item
      );
      return updated;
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

      return {
        ...prev,
        slides: nextSlides,
        currentSlideIndex: 0,
        minute: {
          ...prev.minute,
          startTime: regData.startTime || prev.minute.startTime,
          endTime: regData.endTime || prev.minute.endTime,
          locationOrMode: `${selectedCity} • MozFácil Meeting`,
          moderatorName:
            regData.profileRole === 'Moderador' ? fullName : prev.minute.moderatorName,
          secretaryName:
            regData.profileRole === 'Secretário' ? fullName : prev.minute.secretaryName,
        },
      };
    });

    setHasCompletedMeetingRegistration(true);
    initOrUpdateCamera(cameraFacingMode, meeting.isTxovaMode);
    setNotificationMessage(
      `Bem-vindo(a), ${fullName} (${regData.profileRole})! Sessão iniciada.`
    );
  };

  const topSlot1 = attendanceList[1] || null;
  const topSlot2 = attendanceList[0] || {
    id: 'att_local',
    name: localUserName,
    location: localUserCity,
    joinedAt: currentTimeStr,
  };
  const topSlot3 = attendanceList[2] || null;
  const bottomLeftSlot = attendanceList[3] || topSlot1 || topSlot2;

  if (!hasCompletedMeetingRegistration) {
    return (
      <MeetingRegistrationLobby
        initialMode={inviteMeta.mode}
        roomCode={meeting.roomCode}
        defaultUserName={localUserName}
        invitedByHostName={inviteMeta.host}
        invitedByProvince={inviteMeta.province}
        invitedStartTime={inviteMeta.start}
        invitedEndTime={inviteMeta.end}
        onBackToApp={onBackToApp}
        onCompleteRegistrationAndJoin={handleCompleteRegistrationAndJoin}
      />
    );
  }

  return (
    <div className="relative h-full max-h-dvh flex-1 min-h-0 w-full bg-[#010510] text-white flex flex-col justify-between select-none overflow-hidden font-sans">
      <input
        ref={slideUploadInputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={handleQuickSlideUpload}
        className="hidden"
      />

      {/* ===================================================================== */}
      {/* 1. TOP HEADER BAR (MF Conexões Rápidas | Fim da Reunião | Hora | 👥 | +) */}
      {/* ===================================================================== */}
      <header className="relative z-30 px-2.5 sm:px-4 pt-2 pb-1.5 bg-black border-b border-white/15 shrink-0">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 max-w-5xl mx-auto">
          {/* Left: MF Conexões Rápidas Logo Button (Click to go back) */}
          <button
            type="button"
            onClick={onBackToApp}
            className="flex flex-col items-start pr-2 sm:pr-3 border-r border-white/40 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            title="Voltar ao MozFácil"
          >
            <div className="flex items-center leading-none">
              <span className="text-2xl sm:text-3xl font-black tracking-tighter bg-gradient-to-b from-[#FBBF24] via-[#F97316] to-[#EA580C] bg-clip-text text-transparent">
                MF
              </span>
            </div>
            <span className="text-[9px] sm:text-[10px] font-bold text-white tracking-tight leading-none mt-0.5">
              Conexões Rápidas
            </span>
          </button>

          {/* Pill 1: Fim da Reunião Countdown */}
          <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-2xl border border-white/75 bg-black/90 shadow-inner shrink-0">
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#F97316] flex items-center justify-center text-[#F97316] shrink-0">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <div className="flex flex-col items-center leading-none">
              <span className="text-[8px] sm:text-[9px] text-white font-semibold tracking-tight">
                Fim da Reunião
              </span>
              <span className="text-sm sm:text-lg font-black text-[#F97316] font-mono tracking-tight leading-tight">
                {formatHoursMinutesSeconds(remainingSeconds)}
              </span>
              <span className="text-[6.5px] sm:text-[7.5px] text-white/90 font-bold uppercase tracking-tighter">
                HORAS MINUTOS SEGUNDOS
              </span>
            </div>
          </div>

          {/* Pill 2: Current Local Clock (14:32) */}
          <div className="hidden xs:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-2xl border border-white/75 bg-black/90 shrink-0">
            <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-[#F97316] flex items-center justify-center text-[#F97316] shrink-0">
              <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </div>
            <span className="text-sm sm:text-lg font-black text-white font-mono leading-none">
              {currentTimeStr}
            </span>
          </div>

          {/* Pill 3: Participant Counter (👥 N) */}
          <button
            type="button"
            onClick={() => {
              setIsRightToolbarOpen(true);
              setActiveRightPopover((prev) => (prev === 'presenca' ? null : 'presenca'));
            }}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-2xl border border-white/75 hover:border-[#F97316] bg-black/90 cursor-pointer transition-colors shrink-0"
            title="Lista de Presença"
          >
            <Users className="w-4 h-4 sm:w-5 sm:h-5 text-white shrink-0" />
            <span className="text-sm sm:text-lg font-black text-white leading-none">
              {attendanceList.length}
            </span>
          </button>

          {/* Top-Right Orange '+' Button (Toggles the Right Vertical Floating Toolbar) */}
          <button
            type="button"
            onClick={() => {
              setIsRightToolbarOpen((prev) => {
                if (prev) setActiveRightPopover(null);
                return !prev;
              });
            }}
            aria-label="Menu de ferramentas da reunião"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#FBBF24] via-[#F97316] to-[#EA580C] border-2 border-amber-200 shadow-[0_0_18px_rgba(249,115,22,0.85)] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <Plus className="w-6 h-6 stroke-[3]" />
          </button>
        </div>
      </header>

      {/* Toast Notification */}
      {notificationMessage && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-2xl flex items-center gap-2 border border-emerald-300 max-w-[92vw]">
          <FileCheck className="w-4 h-4 shrink-0" />
          <span className="truncate">{notificationMessage}</span>
          <button
            type="button"
            onClick={() => setNotificationMessage(null)}
            className="ml-1 hover:opacity-80 font-mono text-sm cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Floating Reaction Banner */}
      {activeReaction && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full bg-black/90 border-2 border-[#F97316] text-white text-xs font-black shadow-[0_0_20px_rgba(249,115,22,0.7)] flex items-center gap-2 animate-bounce">
          <span>{activeReaction}</span>
          <button
            type="button"
            onClick={() => setActiveReaction(null)}
            className="text-slate-400 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. MAIN WORKSPACE (Top 3 Video Cards + Topic Pill + White Board + Bottom) */}
      {/* ===================================================================== */}
      <main className="relative flex-1 min-h-0 px-2.5 sm:px-4 py-1.5 flex flex-col justify-between gap-1.5 max-w-5xl mx-auto w-full overflow-hidden">
        {/* ----------------------------------------------------------------- */}
        {/* A. TOP 3 VIDEO CARDS STRIP (Rounded White-Bordered Cards)         */}
        {/* ----------------------------------------------------------------- */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0 h-[108px] sm:h-[138px]">
          {/* Card 1: Remote Peer or Slot 1 */}
          <div
            onClick={() => setIsRoomLobbyOpen(true)}
            className="relative h-full rounded-2xl border-2 border-white overflow-hidden bg-gradient-to-b from-[#D8EEF8] via-[#B8DDF0] to-[#0A192F] shadow-lg cursor-pointer group"
          >
            {isWebRtcConnected && remotePeerStream ? (
              <video
                ref={remoteVideoTopLeftRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-gradient-to-b from-[#CBE7F5] to-[#8BBAD6]">
                <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-[#0D316E] border-2 border-white flex items-center justify-center text-white font-black text-sm sm:text-base shadow-md">
                  {topSlot1
                    ? topSlot1.name.slice(0, 2).toUpperCase()
                    : 'C1'}
                </div>
                {!topSlot1 && (
                  <span className="mt-1 text-[9px] font-extrabold text-[#071F4A] bg-white/80 px-2 py-0.5 rounded-full">
                    + Convidar
                  </span>
                )}
              </div>
            )}
            <div className="absolute bottom-0 inset-x-0 bg-black/95 py-1 px-2 flex items-center justify-center gap-1.5 border-t border-white/20">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 shadow-[0_0_6px_#10b981]" />
              <span className="text-[10px] sm:text-xs font-bold text-white truncate">
                {isWebRtcConnected
                  ? remotePeerName
                  : topSlot1
                    ? `${topSlot1.name} • ${topSlot1.location}`
                    : 'Convidar • Sala'}
              </span>
            </div>
          </div>

          {/* Card 2: Center Main Participant (Local User Camera) */}
          <div
            onClick={() => handleSwitchCameraFacing()}
            className={`relative h-full rounded-2xl border-2 overflow-hidden bg-gradient-to-b from-[#D8EEF8] to-[#8BBAD6] shadow-lg cursor-pointer ${
              micVolumeLevel > 15 ? 'border-emerald-400' : 'border-white'
            }`}
          >
            {isVideoEnabled && localStream ? (
              <video
                ref={localVideoTopCenterRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-2 bg-gradient-to-b from-[#CBE7F5] to-[#8BBAD6]">
                <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-[#EA580C] border-2 border-white flex items-center justify-center text-white font-black text-sm sm:text-base shadow-md">
                  {topSlot2.name.slice(0, 2).toUpperCase()}
                </div>
              </div>
            )}
            {isHandRaised && (
              <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-lg bg-[#F97316] text-white text-[10px] font-black flex items-center gap-1 shadow-md">
                <Hand className="w-3 h-3" />
                <span>Mão</span>
              </div>
            )}
            <div className="absolute bottom-0 inset-x-0 bg-black/95 py-1 px-2 flex items-center justify-center gap-1.5 border-t border-white/20">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 shadow-[0_0_6px_#10b981]" />
              <span className="text-[10px] sm:text-xs font-bold text-white truncate">
                {topSlot2.name}
              </span>
            </div>
          </div>

          {/* Card 3: Slot 3 or Add Participant */}
          <div
            onClick={() => {
              setIsRightToolbarOpen(true);
              setActiveRightPopover('presenca');
            }}
            className="relative h-full rounded-2xl border-2 border-white overflow-hidden bg-gradient-to-b from-[#CBE7F5] to-[#8BBAD6] shadow-lg cursor-pointer"
          >
            <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center">
              <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-[#092B6B] border-2 border-white flex items-center justify-center text-white font-black text-sm sm:text-base shadow-md">
                {topSlot3 ? topSlot3.name.slice(0, 2).toUpperCase() : <UserPlus className="w-5 h-5" />}
              </div>
            </div>
            <div className="absolute bottom-0 inset-x-0 bg-black/95 py-1 px-2 flex items-center justify-center gap-1.5 border-t border-white/20">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 shadow-[0_0_6px_#10b981]" />
              <span className="text-[10px] sm:text-xs font-bold text-white truncate">
                {topSlot3
                  ? `${topSlot3.name} • ${topSlot3.location}`
                  : 'Presença • Sala'}
              </span>
            </div>
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* B. MEETING TOPIC PILL BAR (Planeamento das Actividades... >>>)    */}
        {/* ----------------------------------------------------------------- */}
        <div className="shrink-0 w-full rounded-full border-2 border-white/85 bg-black px-3.5 sm:px-5 py-1 sm:py-1.5 flex items-center justify-between gap-2 shadow-md">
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
              onBlur={() => setIsEditingTopic(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setIsEditingTopic(false);
              }}
              className="flex-1 bg-transparent text-xs sm:text-sm font-extrabold text-white focus:outline-none border-b border-orange-400"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingTopic(true)}
              className="flex-1 text-center text-xs sm:text-sm font-extrabold text-white truncate hover:text-amber-200 cursor-pointer"
              title="Clique para editar o tema da reunião"
            >
              {meeting.title}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setBoardOverlay((prev) => (prev === 'acta' ? 'none' : 'acta'))
            }
            className="text-[#F97316] font-black text-sm sm:text-base tracking-tighter leading-none hover:scale-105 transition-transform cursor-pointer shrink-0"
            title="Abrir Acta da Reunião"
          >
            &gt;&gt;&gt;
          </button>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* C. CENTRAL WHITE INTERACTIVE STAGE + FLOATING POPOVERS            */}
        {/* ----------------------------------------------------------------- */}
        <div className="relative flex-1 min-h-0 w-full rounded-3xl p-[3px] bg-gradient-to-br from-[#FBBF24] via-[#F97316] to-[#00A8FF] shadow-[0_0_24px_rgba(0,168,255,0.3)] flex flex-col overflow-visible">
          <div className="relative flex-1 min-h-0 w-full h-full bg-white text-slate-900 rounded-[21px] overflow-hidden flex flex-col">
            {/* Top subtle control strip inside the White Board */}
            <div className="px-3 py-1.5 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Fechar Contrato (Handshake Icon + 1 Crédito logic) */}
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(true)}
                  className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#EA580C] to-emerald-600 hover:from-[#F97316] hover:to-emerald-500 text-white text-[10px] sm:text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Handshake className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {meeting.contractRecord || meeting.isPaid
                      ? 'Contrato Homologado'
                      : 'Fechar Contrato'}
                  </span>
                </button>

                {/* Credit Wallet Pill */}
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(true)}
                  className="px-2 py-1 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 text-[10px] sm:text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Coins className="w-3 h-3 text-[#EA580C]" />
                  <span>{creditsBalance} Créd.</span>
                </button>

                {isRecording && (
                  <span className="px-2 py-0.5 rounded-full bg-red-100 border border-red-300 text-red-700 text-[10px] font-black flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-red-600 animate-ping" />
                    REC
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {boardOverlay === 'none' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (meeting.presentationMode === 'camera') {
                        handleChangeStageMode('slides');
                      } else {
                        if (!isVideoEnabled) setIsVideoEnabled(true);
                        handleChangeStageMode('camera');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-xl text-[10px] sm:text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      meeting.presentationMode === 'camera'
                        ? 'bg-[#EA580C] text-white shadow-sm'
                        : 'bg-slate-800 hover:bg-slate-700 text-white'
                    }`}
                    title="Alternar entre Quadro e Câmara Principal (Google Meet / Zoom)"
                  >
                    <Video className="w-3 h-3 text-orange-300" />
                    <span>{meeting.presentationMode === 'camera' ? 'Ver Quadro' : 'Modo Câmara'}</span>
                  </button>
                )}
                {boardOverlay !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setBoardOverlay('none')}
                    className="px-2.5 py-1 rounded-xl bg-slate-800 text-white text-[10px] sm:text-xs font-bold cursor-pointer"
                  >
                    Quadro Branco
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsRoomLobbyOpen(true)}
                  className="px-2.5 py-1 rounded-xl bg-[#0D316E] hover:bg-[#1E4B9B] text-white text-[10px] sm:text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3 h-3 text-orange-300" />
                  <span>Sala {meeting.roomCode}</span>
                </button>
              </div>
            </div>

            {/* Live Speech-to-Text Subtitle Banner inside Board when Tradução -> Texto is active */}
            {isTranslating && (
              <div className="px-3 py-1.5 bg-emerald-950 text-white text-xs flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/40 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] text-emerald-300 font-black uppercase shrink-0">
                    Tradução / Texto Ativo
                  </span>
                  <span className="font-medium text-emerald-100 truncate">
                    {liveTranscript || 'A escutar microfone... Fale para transcrever e traduzir.'}
                  </span>
                </div>
                {liveTranslatedSubtitle && (
                  <span className="text-[11px] text-amber-300 font-semibold italic">
                    {liveTranslatedSubtitle}
                  </span>
                )}
              </div>
            )}

            {/* Dynamic Content inside the White Board */}
            <div className="relative flex-1 min-h-0 w-full h-full overflow-y-auto">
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
                  currentUserName={localUserName}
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
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <h3 className="text-sm sm:text-base font-black text-[#0D316E] uppercase">
                      {boardOverlay === 'declaracao'
                        ? 'Declaração Oficial MozFácil'
                        : boardOverlay === 'requerimento'
                          ? 'Requerimento Oficial MozFácil'
                          : 'Tradução A Juramentada (PT ↔ EN)'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setBoardOverlay('none')}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Fechar ×
                    </button>
                  </div>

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
              ) : isScreenSharing || meeting.slides.length > 0 || meeting.presentationMode === 'camera' ? (
                <MeetingPresentationCanvas
                  slides={meeting.slides}
                  currentSlideIndex={meeting.currentSlideIndex}
                  onSelectSlide={handleSelectSlide}
                  onAddSlide={handleAddSlide}
                  isScreenSharing={isScreenSharing}
                  onToggleScreenShare={handleToggleScreenShare}
                  screenStream={screenStream}
                  stageMode={meeting.presentationMode}
                  onChangeStageMode={handleChangeStageMode}
                  activeCameraStream={localStream || remotePeerStream}
                  activeCameraLabel={localStream ? `${localUserName} (A sua câmara)` : remotePeerName}
                  onSwitchCameraFacing={handleSwitchCameraFacing}
                  cameraFacingMode={cameraFacingMode}
                />
              ) : (
                /* Clean White Canvas exactly like the screenshots, allowing live notes or slide upload */
                <div className="w-full h-full flex flex-col justify-between bg-white overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100 border-b border-slate-200 text-xs shrink-0">
                    <span className="font-bold text-slate-700 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#0D316E]" />
                      Quadro de Notas da Reunião
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isVideoEnabled) setIsVideoEnabled(true);
                        handleChangeStageMode('camera');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#EA580C] hover:bg-[#F97316] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                      title="Ver a sua câmara filmando em direto no ecrã principal (estilo Google Meet / Zoom / WhatsApp)"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Ver Minha Câmara (Modo Chamada)</span>
                    </button>
                  </div>
                  <div className="flex-1 p-3 sm:p-5 flex flex-col">
                    <textarea
                      value={whiteboardText}
                      onChange={(e) => setWhiteboardText(e.target.value)}
                      placeholder="Quadro de Apresentação e Notas da Reunião (escreva aqui ou utilize a barra lateral direita para Presença, Documentos, Partilha de Ecrã e Tradução)..."
                      className="w-full flex-1 resize-none bg-transparent text-slate-800 placeholder:text-slate-300 text-xs sm:text-sm font-medium focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* =============================================================== */}
          {/* FLOATING POPOVER 1: PRESENÇA (Matches Screenshot 2)             */}
          {/* =============================================================== */}
          {isRightToolbarOpen && activeRightPopover === 'presenca' && (
            <div className="absolute right-14 sm:right-16 top-2 z-40 w-[290px] sm:w-[360px] rounded-3xl bg-black/95 border-2 border-[#F97316] shadow-[0_0_30px_rgba(249,115,22,0.75)] p-3 sm:p-4 text-white">
              {/* Right pointer arrow pointing to Presença icon */}
              <div className="hidden sm:block absolute -right-2.5 top-16 w-4 h-4 bg-black border-t-2 border-r-2 border-[#F97316] rotate-45" />

              {/* Close Red X */}
              <button
                type="button"
                onClick={() => setActiveRightPopover(null)}
                className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-red-600 hover:bg-red-500 border border-white flex items-center justify-center text-white cursor-pointer"
                aria-label="Fechar Presença"
              >
                <X className="w-3.5 h-3.5 stroke-[3]" />
              </button>

              {/* Header */}
              <div className="flex items-center justify-center gap-2 pb-2">
                <Users className="w-6 h-6 text-[#FBBF24]" />
                <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                  Presença
                </h3>
              </div>

              {/* Blue Pill Subheader */}
              <div className="w-full rounded-full bg-gradient-to-r from-[#0A2E73] via-[#1346A8] to-[#0A2E73] border border-[#F59E0B] py-1 px-3 flex items-center justify-between mb-2">
                <span className="text-xs sm:text-sm font-extrabold text-white mx-auto">
                  Lista de Presença ({attendanceList.length})
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingAttendee((prev) => !prev)}
                  className="text-[10px] font-black text-amber-300 hover:underline cursor-pointer"
                >
                  {isAddingAttendee ? 'Cancelar' : '+ Registar'}
                </button>
              </div>

              {isAddingAttendee && (
                <form
                  onSubmit={handleAddAttendeeSubmit}
                  className="mb-2 p-2 rounded-xl bg-white/10 border border-orange-400/50 flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={newAttendeeName}
                    onChange={(e) => setNewAttendeeName(e.target.value)}
                    placeholder="Nome do participante..."
                    className="flex-1 bg-black/80 border border-white/25 rounded-lg px-2 py-1 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newAttendeeLocation}
                    onChange={(e) => setNewAttendeeLocation(e.target.value)}
                    placeholder="Cidade"
                    className="w-20 bg-black/80 border border-white/25 rounded-lg px-2 py-1 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-lg bg-[#EA580C] text-white text-xs font-black cursor-pointer"
                  >
                    OK
                  </button>
                </form>
              )}

              {/* Attendance Table */}
              <div className="rounded-xl border border-[#F59E0B]/80 overflow-hidden bg-black/90 max-h-[165px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                  <thead>
                    <tr className="border-b border-[#F59E0B]/80 text-[#FBBF24] font-extrabold">
                      <th className="py-1 px-2 w-9 text-center border-r border-[#F59E0B]/50">
                        Nº
                      </th>
                      <th className="py-1 px-2 border-r border-[#F59E0B]/50">
                        Participante
                      </th>
                      <th className="py-1 px-2 text-right">Hora de Subscrição</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/20">
                    {attendanceList.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-white/5">
                        <td className="py-1 px-2 text-center border-r border-white/15">
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded border border-white/70 text-[10px] font-black text-white">
                            {idx + 1}
                          </span>
                        </td>
                        <td className="py-1 px-2 border-r border-white/15 font-bold text-white">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                            <span className="truncate">{item.name}</span>
                          </div>
                        </td>
                        <td className="py-1 px-2 text-right font-mono font-bold text-white">
                          {item.joinedAt}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Export Buttons: Exportar (PDF) & Exportar (Excel) */}
              <div className="grid grid-cols-2 gap-2 mt-2.5">
                <button
                  type="button"
                  onClick={() =>
                    exportAttendanceListAsPdf({
                      title: meeting.title,
                      roomCode: meeting.roomCode,
                      attendees: attendanceList,
                    })
                  }
                  className="py-1.5 px-2.5 rounded-full bg-gradient-to-r from-[#0D316E] to-[#1E4B9B] hover:from-[#1E4B9B] hover:to-[#2563EB] border border-white/80 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-white shrink-0" />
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
                  className="py-1.5 px-2.5 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500 hover:from-emerald-600 hover:to-emerald-400 border border-white/80 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <span className="px-1 rounded bg-white text-emerald-800 font-black text-[10px]">
                    X
                  </span>
                  <span>Exportar (Excel)</span>
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* FLOATING POPOVER 2: DOCUMENTOS (Matches Screenshot 3)           */}
          {/* =============================================================== */}
          {isRightToolbarOpen && activeRightPopover === 'documentos' && (
            <div className="absolute right-14 sm:right-16 top-16 z-40 w-[240px] sm:w-[270px] rounded-3xl bg-black/95 border-2 border-[#F97316] shadow-[0_0_30px_rgba(249,115,22,0.75)] p-3.5 text-white">
              <div className="hidden sm:block absolute -right-2.5 top-28 w-4 h-4 bg-black border-t-2 border-r-2 border-[#F97316] rotate-45" />

              <button
                type="button"
                onClick={() => setActiveRightPopover(null)}
                className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-red-600 hover:bg-red-500 border border-white flex items-center justify-center text-white cursor-pointer"
                aria-label="Fechar Documentos"
              >
                <X className="w-3.5 h-3.5 stroke-[3]" />
              </button>

              <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/30">
                <FileText className="w-6 h-6 text-[#FBBF24]" />
                <h3 className="text-base sm:text-lg font-black text-white">
                  Documentos
                </h3>
              </div>

              <div className="divide-y divide-white/30 text-sm font-extrabold">
                <button
                  type="button"
                  onClick={() => {
                    setBoardOverlay('acta');
                    setActiveRightPopover(null);
                  }}
                  className="w-full py-2.5 px-2 flex items-center gap-3 hover:bg-white/10 transition-colors text-left cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-white shrink-0" />
                  <span>Acta</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDocBodyText(
                      'Declaro, para os devidos efeitos legais na plataforma MozFácil, que participei na reunião supra identificada e concordo com os termos deliberados pelas partes.'
                    );
                    setBoardOverlay('declaracao');
                    setActiveRightPopover(null);
                  }}
                  className="w-full py-2.5 px-2 flex items-center gap-3 hover:bg-white/10 transition-colors text-left cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-white shrink-0" />
                  <span>Declaração</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDocBodyText(
                      'Exmo(a). Senhor(a),\nVenho por este meio requerer a homologação e emissão do comprovativo referente às actividades acordadas na presente sessão MozFácil Meeting.'
                    );
                    setBoardOverlay('requerimento');
                    setActiveRightPopover(null);
                  }}
                  className="w-full py-2.5 px-2 flex items-center gap-3 hover:bg-white/10 transition-colors text-left cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-white shrink-0" />
                  <span>Requerimento</span>
                </button>
              </div>

              {/* Bottom ••• / Fechar Contrato action */}
              <button
                type="button"
                onClick={() => {
                  setIsPaymentModalOpen(true);
                  setActiveRightPopover(null);
                }}
                className="w-full pt-2 mt-1 border-t border-white/30 flex items-center justify-center gap-1.5 text-xs font-black text-[#FBBF24] hover:text-white cursor-pointer"
                title="Fechar Contrato Oficial"
              >
                <Handshake className="w-4 h-4" />
                <span>Fechar Contrato •••</span>
              </button>
            </div>
          )}

          {/* =============================================================== */}
          {/* FLOATING POPOVER 3: TRADUÇÃO (Matches Screenshot 1)             */}
          {/* =============================================================== */}
          {isRightToolbarOpen && activeRightPopover === 'traducao' && (
            <div className="absolute right-14 sm:right-16 top-20 z-40 w-[240px] sm:w-[270px] rounded-3xl bg-black/95 border-2 border-[#F97316] shadow-[0_0_30px_rgba(249,115,22,0.75)] p-3.5 text-white">
              <div className="hidden sm:block absolute -right-2.5 top-32 w-4 h-4 bg-black border-t-2 border-r-2 border-[#F97316] rotate-45" />

              <button
                type="button"
                onClick={() => setActiveRightPopover(null)}
                className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-red-600 hover:bg-red-500 border border-white flex items-center justify-center text-white cursor-pointer"
                aria-label="Fechar Tradução"
              >
                <X className="w-3.5 h-3.5 stroke-[3]" />
              </button>

              <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/30">
                <div className="px-1.5 py-0.5 rounded-lg bg-[#F59E0B] text-black font-black text-xs leading-tight">
                  A/文
                </div>
                <h3 className="text-base sm:text-lg font-black text-white">
                  Tradução
                </h3>
              </div>

              <div className="divide-y divide-white/30 text-sm font-extrabold">
                <button
                  type="button"
                  onClick={() => {
                    setIsTranslating((prev) => !prev);
                    setActiveRightPopover(null);
                    setNotificationMessage(
                      !isTranslating
                        ? 'Tradução em Texto ativada (Voz ➔ Texto e Legendas).'
                        : 'Tradução em Texto desativada.'
                    );
                  }}
                  className="w-full py-2.5 px-2 flex items-center justify-between hover:bg-white/10 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-white shrink-0" />
                    <span>Texto</span>
                  </div>
                  {isTranslating && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[9px] font-black">
                      ON
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBoardOverlay('juramentada');
                    setActiveRightPopover(null);
                  }}
                  className="w-full py-2.5 px-2 flex items-center gap-3 hover:bg-white/10 transition-colors text-left cursor-pointer"
                >
                  <Scale className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>A Juramentada</span>
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* BOTTOM FLOATING 3-ICON INTERACTION BOX (Chat, Emoji, Raise Hand) */}
          {/* =============================================================== */}
          {isBottomQuickBarOpen && (
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 rounded-3xl bg-black/95 border-2 border-[#F97316] shadow-[0_0_25px_rgba(249,115,22,0.75)] px-4 sm:px-5 py-2.5 flex items-center gap-3 sm:gap-4">
              {/* Top-Right Close (X) */}
              <button
                type="button"
                onClick={() => setIsBottomQuickBarOpen(false)}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-black border-2 border-white flex items-center justify-center text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Ocultar barra rápida"
              >
                <X className="w-3.5 h-3.5 stroke-[3]" />
              </button>

              {/* Bottom Triangle Pointer */}
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-black border-b-2 border-r-2 border-[#F97316] rotate-45" />

              {/* 1. Chat Button (Speech bubble with 3 dots) */}
              <button
                type="button"
                onClick={() => {
                  setBoardOverlay((prev) => (prev === 'chat' ? 'none' : 'chat'));
                  setUnreadChatCount(0);
                }}
                className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-b from-[#2A1810] to-black border-2 border-[#F97316] shadow-[0_0_14px_rgba(249,115,22,0.65)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer"
                title="Chat e Comentários da Reunião"
              >
                <div className="w-7 h-6 sm:w-8 sm:h-7 rounded-full bg-white flex items-center justify-center gap-0.5 text-black font-black">
                  <span className="w-1.5 h-1.5 rounded-full bg-black" />
                  <span className="w-1.5 h-1.5 rounded-full bg-black" />
                  <span className="w-1.5 h-1.5 rounded-full bg-black" />
                </div>
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[9px] font-black">
                    +{unreadChatCount}
                  </span>
                )}
              </button>

              {/* 2. Smile Reaction Button */}
              <button
                type="button"
                onClick={handleTriggerReaction}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-b from-[#2A1810] to-black border-2 border-[#F97316] shadow-[0_0_14px_rgba(249,115,22,0.65)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer"
                title="Enviar reação na sala"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-b from-yellow-300 to-amber-500 flex items-center justify-center text-black shadow-md">
                  <Smile className="w-6 h-6 stroke-[2.5]" />
                </div>
              </button>

              {/* 3. Raise Hand Button */}
              <button
                type="button"
                onClick={handleToggleHandRaise}
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 shadow-[0_0_14px_rgba(249,115,22,0.65)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer ${
                  isHandRaised
                    ? 'bg-[#EA580C] border-white'
                    : 'bg-gradient-to-b from-[#2A1810] to-black border-[#F97316]'
                }`}
                title="Levantar a mão / Pedir a palavra"
              >
                <Hand className="w-7 h-7 text-white fill-white" />
              </button>
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* RIGHT VERTICAL FLOATING TOOLBAR (Anchored under '+' Button)       */}
        {/* ================================================================= */}
        {isRightToolbarOpen && (
          <aside className="absolute right-2.5 sm:right-4 top-1.5 z-30 w-12 sm:w-14 rounded-3xl bg-black/95 border-2 border-[#F59E0B] shadow-[0_0_24px_rgba(249,115,22,0.6)] py-2.5 px-1.5 flex flex-col items-center gap-2">
            {/* Top Triangle Pointer pointing up to '+' button */}
            <div className="absolute -top-2 right-3 w-3.5 h-3.5 bg-black border-t-2 border-l-2 border-[#F59E0B] rotate-45" />

            {/* 1. MozFácil Leaf / Main Stage */}
            <button
              type="button"
              onClick={() => {
                setBoardOverlay('none');
                setActiveRightPopover(null);
              }}
              className="w-full pb-2 border-b border-white/25 flex items-center justify-center text-[#F59E0B] hover:scale-110 transition-transform cursor-pointer"
              title="Quadro Principal MozFácil"
            >
              <Leaf className="w-6 h-6 fill-[#F59E0B]" />
            </button>

            {/* 2. Download / Export */}
            <button
              type="button"
              onClick={handleExportActaWithCredit}
              className="w-full pb-2 border-b border-white/25 flex items-center justify-center text-[#F59E0B] hover:scale-110 transition-transform cursor-pointer"
              title="Transferir / Exportar Acta (PDF)"
            >
              <Download className="w-6 h-6 stroke-[2.5]" />
            </button>

            {/* 3. Presença (Calendar + People) */}
            <button
              type="button"
              onClick={() =>
                setActiveRightPopover((prev) =>
                  prev === 'presenca' ? null : 'presenca'
                )
              }
              className={`w-full py-1.5 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                activeRightPopover === 'presenca'
                  ? 'border-2 border-[#F97316] bg-[#F97316]/20 shadow-[0_0_12px_rgba(249,115,22,0.8)] text-[#FBBF24]'
                  : 'border-b border-white/25 text-[#F59E0B] hover:scale-110'
              }`}
              title="Lista de Presença"
            >
              <CalendarCheck className="w-6 h-6" />
            </button>

            {/* 4. REC / Presenter */}
            <button
              type="button"
              onClick={() => {
                setIsRecording((prev) => !prev);
                setNotificationMessage(
                  !isRecording
                    ? 'Gravação e registo de sessão ativados (•REC).'
                    : 'Gravação de sessão pausada.'
                );
              }}
              className={`w-full pb-2 border-b border-white/25 flex flex-col items-center justify-center cursor-pointer ${
                isRecording ? 'text-red-400' : 'text-slate-300 hover:text-white'
              }`}
              title="Modo Apresentador / Gravação (•REC)"
            >
              <span className="px-1 py-0.2 rounded border border-current text-[8px] font-black leading-none">
                •REC
              </span>
            </button>

            {/* 5. Screen Share / Upload Presentation (Monitor with Up Arrow) */}
            <button
              type="button"
              onClick={handleToggleScreenShare}
              className="w-full pb-2 border-b border-white/25 flex items-center justify-center text-[#F59E0B] hover:scale-110 transition-transform cursor-pointer"
              title="Partilhar Ecrã ou Apresentar Ficheiro"
            >
              <Monitor className="w-6 h-6" />
            </button>

            {/* 6. Documentos (Acta, Declaração, Requerimento) */}
            <button
              type="button"
              onClick={() =>
                setActiveRightPopover((prev) =>
                  prev === 'documentos' ? null : 'documentos'
                )
              }
              className={`w-full py-1.5 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                activeRightPopover === 'documentos'
                  ? 'border-2 border-[#F97316] bg-[#F97316]/20 shadow-[0_0_12px_rgba(249,115,22,0.8)] text-[#FBBF24]'
                  : 'border-b border-white/25 text-[#F59E0B] hover:scale-110'
              }`}
              title="Documentos (Acta, Declaração, Requerimento)"
            >
              <FileText className="w-6 h-6" />
            </button>

            {/* 7. Tradução (A / 文) */}
            <button
              type="button"
              onClick={() =>
                setActiveRightPopover((prev) =>
                  prev === 'traducao' ? null : 'traducao'
                )
              }
              className={`w-full py-1.5 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                activeRightPopover === 'traducao'
                  ? 'border-2 border-[#F97316] bg-[#F97316]/20 shadow-[0_0_12px_rgba(249,115,22,0.8)] text-[#FBBF24]'
                  : 'border-b border-white/25 text-[#F59E0B] hover:scale-110'
              }`}
              title="Tradução (Texto e A Juramentada)"
            >
              <span className="px-1 py-0.5 rounded bg-[#F59E0B] text-black font-black text-[10px] leading-none">
                A/文
              </span>
            </button>

            {/* 8. Close Toolbar (X) */}
            <button
              type="button"
              onClick={() => {
                setActiveRightPopover(null);
                setIsRightToolbarOpen(false);
              }}
              className="w-6 h-6 rounded-full border-2 border-white/80 flex items-center justify-center text-white hover:bg-white/20 cursor-pointer mt-0.5"
              title="Fechar menu lateral"
            >
              <X className="w-3.5 h-3.5 stroke-[3]" />
            </button>
          </aside>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* D. THREE ORANGE DOTS PILL ( • • • )                               */}
        {/* ----------------------------------------------------------------- */}
        <div className="shrink-0 flex justify-center">
          <button
            type="button"
            onClick={() => setIsBottomQuickBarOpen((prev) => !prev)}
            className="px-4 py-1 rounded-full border border-white/80 bg-black hover:border-[#F97316] flex items-center gap-2 shadow-md cursor-pointer"
            title="Mostrar / ocultar atalhos de Chat, Reações e Levantar a Mão"
          >
            <span className="w-2 h-2 rounded-full bg-[#F97316]" />
            <span className="w-2 h-2 rounded-full bg-[#F97316]" />
            <span className="w-2 h-2 rounded-full bg-[#F97316]" />
          </button>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* E. BOTTOM ROW (Left Video + 3 Center Call Buttons + Right Circle) */}
        {/* ----------------------------------------------------------------- */}
        <div className="shrink-0 flex items-end justify-between gap-2 pt-0.5 pb-1">
          {/* Bottom-Left: Rounded-Square Participant Video Card */}
          <div
            onClick={() => slideUploadInputRef.current?.click()}
            className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-2xl border-2 border-white overflow-hidden bg-gradient-to-b from-[#CBE7F5] to-[#8BBAD6] shadow-lg cursor-pointer shrink-0"
            title="Clique para carregar slide ou apresentação"
          >
            {isWebRtcConnected && remotePeerStream ? (
              <video
                ref={localVideoBottomLeftRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-2">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#071F4A] border-2 border-white flex items-center justify-center text-white font-black text-xs sm:text-sm">
                  {bottomLeftSlot.name.slice(0, 2).toUpperCase()}
                </div>
              </div>
            )}
            <div className="absolute bottom-0 inset-x-0 bg-black/95 py-0.5 px-1.5 flex items-center justify-center gap-1 border-t border-white/20">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-[9px] sm:text-[11px] font-bold text-white truncate">
                {bottomLeftSlot.name}
              </span>
            </div>
          </div>

          {/* Bottom-Center: 3 Call Control Buttons (Mic, Video, Exit) */}
          <div className="flex items-center justify-center gap-2 sm:gap-3 pb-1">
            {/* 1. Microphone Toggle with Red Diagonal Slash */}
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={isMicMuted ? 'Ativar microfone' : 'Silenciar microfone'}
              className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 border-white bg-black hover:bg-slate-900 flex items-center justify-center shadow-lg cursor-pointer active:scale-95 transition-transform"
            >
              <Mic className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
              {isMicMuted && (
                <span className="absolute w-10 h-1 bg-red-600 rotate-[-45deg] rounded-full shadow-[0_0_6px_#dc2626]" />
              )}
            </button>

            {/* 2. Camera Toggle with Red Diagonal Slash */}
            <button
              type="button"
              onClick={handleToggleVideo}
              aria-label={isVideoEnabled ? 'Desligar câmara' : 'Ligar câmara'}
              className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 border-white bg-black hover:bg-slate-900 flex items-center justify-center shadow-lg cursor-pointer active:scale-95 transition-transform"
            >
              <Video className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
              {!isVideoEnabled && (
                <span className="absolute w-10 h-1 bg-red-600 rotate-[-45deg] rounded-full shadow-[0_0_6px_#dc2626]" />
              )}
            </button>

            {/* 3. Red Exit / Leave Call Button ([->) */}
            <button
              type="button"
              onClick={onBackToApp}
              aria-label="Sair da reunião"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 border-white bg-gradient-to-br from-red-500 to-red-700 hover:from-red-600 hover:to-red-800 shadow-[0_0_18px_rgba(239,68,68,0.85)] flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <LogOut className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
            </button>
          </div>

          {/* Bottom-Right: Circular Host / Active Camera Video Frame */}
          <div
            onClick={handleSwitchCameraFacing}
            className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-full border-2 border-white overflow-hidden bg-gradient-to-b from-[#CBE7F5] to-[#8BBAD6] shadow-[0_0_20px_rgba(0,168,255,0.45)] cursor-pointer shrink-0"
            title="Clique para alternar câmara frontal / traseira"
          >
            {isVideoEnabled && localStream ? (
              <video
                ref={localVideoBottomRightRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center">
                <VideoOff className="w-6 h-6 text-[#071F4A]" />
              </div>
            )}
            <div className="absolute bottom-1 inset-x-2 rounded-full bg-black/95 border border-white/60 py-0.5 px-2 flex items-center justify-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-[9px] sm:text-[10px] font-bold text-white truncate">
                {localUserName}
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* ===================================================================== */}
      {/* MODAL: CONVIDAR PARTICIPANTE PARA A REUNIÃO                           */}
      {/* ===================================================================== */}
      {isRoomLobbyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Convidar para a Reunião"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-[#051739] border-2 border-[#EA580C] rounded-2xl max-w-md w-full p-5 text-white shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <div>
                <h3 className="text-base font-black text-white">
                  Convidar para a Reunião
                </h3>
                <p className="text-xs text-slate-300">
                  Partilhe o link para outra pessoa entrar na chamada consigo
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
            <div className="bg-[#092252] border border-orange-500/40 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={buildShareableRoomUrl(meeting.roomCode)}
                  className="flex-1 bg-[#03112B] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-slate-200"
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

            {/* Form to customize user name & room */}
            <form onSubmit={handleApplyRoomJoin} className="space-y-3 border-t border-white/15 pt-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">Seu Nome:</label>
                  <input
                    type="text"
                    value={localUserName}
                    onChange={(e) => setLocalUserName(e.target.value)}
                    className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">Sua Cidade:</label>
                  <input
                    type="text"
                    value={localUserCity}
                    onChange={(e) => setLocalUserCity(e.target.value)}
                    className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-200">
                    Código da Sala:
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateRandomRoom}
                    className="text-[11px] font-bold text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Nova Sala</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-2 text-xs font-mono text-white uppercase focus:outline-none focus:border-orange-400"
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
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs cursor-pointer"
              >
                Abrir Ecrã de Registo / Dados da Reunião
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
