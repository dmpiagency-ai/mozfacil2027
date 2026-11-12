export interface MeetingParticipant {
  id: string;
  name: string;
  role: 'moderator' | 'secretary' | 'participant';
  location: string;
  avatarUrl: string;
  isMuted: boolean;
  isVideoEnabled: boolean;
  isScreenSharing?: boolean;
  isSpeaking?: boolean;
  isRemotePeer?: boolean;
  connectionQuality?: 'excellent' | 'good' | 'txova_saver';
}

export interface MeetingSlide {
  id: string;
  title: string;
  subtitle?: string;
  category?: string;
  keyPoints?: string[];
  highlightStat?: { label: string; value: string };
  imageUrl?: string;
  pageNumber: number;
}

export interface MeetingDecision {
  id: string;
  text: string;
  category?: string;
  timestamp: string;
  source?: 'manual' | 'chat' | 'voice_ai';
  authorName?: string;
}

export type MeetingChatCategory = 'geral' | 'proposta' | 'duvida' | 'decisao';

export interface MeetingChatMessage {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  senderRole: 'moderator' | 'secretary' | 'participant';
  senderLocation: string;
  category: MeetingChatCategory;
  text: string;
  timestamp: string;
  pinnedToMinutes: boolean;
  likes: number;
}

export interface MeetingTranscriptSegment {
  id: string;
  speakerName: string;
  text: string;
  translatedText?: string;
  timestamp: string;
  addedToMinutes: boolean;
}

export interface MeetingSmartSummaryData {
  lastGeneratedAt: string;
  executiveSummary: string;
  keyTopics: string[];
  detectedValuesMt: string[];
  autoDecisionsCount: number;
}

export interface MeetingNetworkStats {
  status: 'connected_p2p' | 'ready' | 'loopback_test' | 'low_data_txova';
  rttMs: number;
  downlinkMbps: number;
  effectiveType: string;
  packetsSent: number;
  packetsReceived: number;
  videoResolution: string;
  activePeersCount: number;
}

export interface MeetingMinuteData {
  actaNumber: string;
  year: number;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  duration: string;
  location: string;
  agendaObjective: string;
  smartSummary?: MeetingSmartSummaryData;
  decisions: MeetingDecision[];
  moderatorName: string;
  moderatorRole: string;
  secretaryName: string;
  secretaryRole: string;
  secretaryAvatarUrl: string;
  closingFormula: string;
}

export type MeetingCreditTaskType =
  | 'close_contract'
  | 'export_contract_pdf'
  | 'export_acta_pdf'
  | 'smart_summary_acta';

export interface MeetingCreditTransaction {
  id: string;
  taskType: MeetingCreditTaskType;
  taskLabel: string;
  creditsUsed: number;
  balanceAfter: number;
  timestamp: string;
}

export interface MeetingContractRecord {
  id: string;
  meetingId: string;
  contractNumber: string;
  clientName: string;
  clientPhone: string;
  professionalName: string;
  professionalRole: string;
  serviceScope: string;
  agreedAmountMt: number;
  deadlineLabel: string;
  warrantyTerms: string;
  confirmedAt: string;
  creditsConsumed: number;
}

export interface MeetingPaymentRecord {
  id: string;
  meetingId: string;
  amountMt: number;
  paymentMethod: 'mpesa' | 'emola' | 'credits';
  phoneNumber: string;
  clientName: string;
  confirmedAt: string;
  receiptNumber: string;
  contractSubject: string;
  contractRecord?: MeetingContractRecord;
}

export type MeetingStageMode = 'slides' | 'screenshare' | 'camera';

export type MeetingLifecycleStatus = 'waiting' | 'active' | 'ended';

export type MeetingConnectionState =
  | 'joining'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'ended';

export interface MeetingReactionEvent {
  id: string;
  senderPeerId: string;
  senderName: string;
  emoji: string;
  timestampMs: number;
}

export interface MeetingPresenceRecord {
  peerId: string;
  userId: string;
  name: string;
  location: string;
  role: 'moderator' | 'secretary' | 'participant';
  status: 'connected' | 'reconnecting' | 'disconnected';
  isAudioEnabled: boolean;
  isVideoEnabled: boolean;
  isScreenSharing?: boolean;
  isHandRaised?: boolean;
  joinedAt: string;
  updatedAt?: unknown;
  lastHeartbeat?: number;
}

export interface MeetingWebRtcSignal {
  id: string;
  roomCode: string;
  type: 'webrtc_offer' | 'webrtc_answer' | 'webrtc_ice' | 'peer_join' | 'peer_leave';
  senderPeerId: string;
  targetPeerId: string;
  senderName: string;
  senderLocation: string;
  sdp?: RTCSessionDescriptionInit | null;
  candidate?: RTCIceCandidateInit | null;
  createdAt?: unknown;
}

export interface MozFacilMeetingSession {
  id: string;
  roomCode: string;
  title: string;
  scheduledTime: string;
  remainingSeconds: number;
  status?: MeetingLifecycleStatus;
  startedAtMs?: number | null;
  endedAtMs?: number | null;
  createdBy?: string | null;
  isTxovaMode: boolean;
  txovaDataUsageMb: number;
  participants: MeetingParticipant[];
  presentationMode: MeetingStageMode;
  pinnedParticipantId?: string | null;
  currentSlideIndex: number;
  slides: MeetingSlide[];
  chatMessages: MeetingChatMessage[];
  transcriptSegments: MeetingTranscriptSegment[];
  minute: MeetingMinuteData;
  isPaid: boolean;
  paymentRecord?: MeetingPaymentRecord;
  contractRecord?: MeetingContractRecord;
  creditHistory?: MeetingCreditTransaction[];
}

