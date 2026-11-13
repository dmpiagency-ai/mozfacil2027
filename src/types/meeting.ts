export type MeetingProfileRole =
  | 'Moderador'
  | 'Co-moderador 1'
  | 'Co-moderador 2'
  | 'Secretário'
  | 'Participante';

export interface MeetingRoleCapabilities {
  profileRole: MeetingProfileRole;
  systemRole: 'moderator' | 'secretary' | 'participant';
  shortLabel: string;
  functionTitle: string;
  functionSummary: string;
  canControlSessionLifecycle: boolean;
  canModeratePresentation: boolean;
  canManageMinutesAndDocs: boolean;
  canManageAttendanceList: boolean;
  defaultToolTab: 'documentos' | 'notas' | 'calendario' | null;
}

export function getMeetingRoleCapabilities(
  role: MeetingProfileRole = 'Participante'
): MeetingRoleCapabilities {
  switch (role) {
    case 'Moderador':
      return {
        profileRole: 'Moderador',
        systemRole: 'moderator',
        shortLabel: 'Moderador',
        functionTitle: 'Anfitrião e Direcção da Sessão',
        functionSummary:
          'Inicia/encerra a reunião, conduz a agenda e quadro, valida documentos e homologa contratos.',
        canControlSessionLifecycle: true,
        canModeratePresentation: true,
        canManageMinutesAndDocs: true,
        canManageAttendanceList: true,
        defaultToolTab: null,
      };
    case 'Co-moderador 1':
      return {
        profileRole: 'Co-moderador 1',
        systemRole: 'moderator',
        shortLabel: 'Co-mod. 1',
        functionTitle: 'Co-moderação e Apresentação',
        functionSummary:
          'Auxilia a direcção da sala, gere o quadro/slides, apoia deliberações e valida documentos.',
        canControlSessionLifecycle: true,
        canModeratePresentation: true,
        canManageMinutesAndDocs: true,
        canManageAttendanceList: true,
        defaultToolTab: null,
      };
    case 'Co-moderador 2':
      return {
        profileRole: 'Co-moderador 2',
        systemRole: 'moderator',
        shortLabel: 'Co-mod. 2',
        functionTitle: 'Co-moderação e Apoio Técnico',
        functionSummary:
          'Apoia a moderação, partilha slides/quadro, organiza intervenções e valida documentos.',
        canControlSessionLifecycle: true,
        canModeratePresentation: true,
        canManageMinutesAndDocs: true,
        canManageAttendanceList: true,
        defaultToolTab: null,
      };
    case 'Secretário':
      return {
        profileRole: 'Secretário',
        systemRole: 'secretary',
        shortLabel: 'Secretário',
        functionTitle: 'Secretariado, Acta e Presenças',
        functionSummary:
          'Redige e assina a Acta Oficial, regista notas e deliberações e gere a Lista de Presença.',
        canControlSessionLifecycle: false,
        canModeratePresentation: true,
        canManageMinutesAndDocs: true,
        canManageAttendanceList: true,
        defaultToolTab: 'notas',
      };
    case 'Participante':
    default:
      return {
        profileRole: 'Participante',
        systemRole: 'participant',
        shortLabel: 'Participante',
        functionTitle: 'Intervenção e Subscrição',
        functionSummary:
          'Intervém por voz, vídeo e chat, pede a palavra (mão), consulta documentos e assina presença.',
        canControlSessionLifecycle: false,
        canModeratePresentation: false,
        canManageMinutesAndDocs: false,
        canManageAttendanceList: false,
        defaultToolTab: null,
      };
  }
}

export interface MeetingParticipant {
  id: string;
  name: string;
  role: 'moderator' | 'secretary' | 'participant';
  profileRole?: MeetingProfileRole;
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

export type MeetingTranscriptCorrectionStatus = 'original' | 'corrected';

export interface MeetingTranscriptSegment {
  id: string;
  meetingId?: string;
  participantUid?: string;
  speakerName: string;
  startTime?: string;
  endTime?: string;
  text: string;
  originalText?: string;
  translatedText?: string;
  timestamp: string;
  language?: string;
  confidence?: number | null;
  correctionStatus?: MeetingTranscriptCorrectionStatus;
  correctedBy?: string;
  correctedAt?: string;
  addedToMinutes: boolean;
}

export interface MeetingAiSettings {
  meetingId: string;
  transcriptionActive: boolean;
  transcriptionPaused?: boolean;
  activatedByUid: string;
  activatedByName: string;
  language: string;
  consentConfirmed: boolean;
  privacyNoticeText?: string;
  startedAt?: string | null;
  stoppedAt?: string | null;
  updatedAt?: string;
}

export interface MeetingTranscriptMeta {
  meetingId: string;
  roomCode: string;
  title: string;
  language: string;
  status: 'inactive' | 'active' | 'paused' | 'stopped';
  activatedByUid: string;
  activatedByName: string;
  segmentsCount: number;
  lastUpdatedAt: string;
}

export interface MeetingStructuredSummary {
  meetingId: string;
  generatedAt: string;
  basedOnSegmentsCount: number;
  objective: string;
  mainTopics: string[];
  importantInfo: string[];
  decisions: string[];
  agreements: string[];
  unresolvedIssues: string[];
  nextSteps: string[];
  uncertainties: string[];
}

export type MeetingMinutesTemplateId =
  | 'coordenacao_projeto'
  | 'reuniao_negocios'
  | 'prestacao_servicos'
  | 'reuniao_administrativa'
  | 'reuniao_comunitaria'
  | 'reuniao_geral';

export interface MeetingMinutesTemplateOption {
  id: MeetingMinutesTemplateId;
  label: string;
  description: string;
  defaultObjectivePrompt: string;
  defaultClosingFormula: string;
}

export type MeetingFormalMinutesStatus = 'draft' | 'approved';

export interface MeetingFormalMinutes {
  meetingId: string;
  actaNumber: string;
  year: number;
  templateId: MeetingMinutesTemplateId;
  status: MeetingFormalMinutesStatus;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  duration: string;
  location: string;
  moderatorName: string;
  moderatorRole: string;
  secretaryName: string;
  secretaryRole: string;
  presentParticipants: string[];
  agendaItems: string[];
  discussionByTopic: string;
  deliberations: string[];
  assignedTasksSummary: string[];
  closingAndApproval: string;
  updatedAt: string;
}

export type MeetingTraceableDecisionKind =
  | 'confirmed'
  | 'proposal'
  | 'pending_question';

export interface MeetingTraceableDecision {
  id: string;
  meetingId: string;
  kind: MeetingTraceableDecisionKind;
  text: string;
  speakerName: string;
  participantUid?: string;
  timestamp: string;
  segmentId: string;
  transcriptExcerpt: string;
  confirmedByHost?: boolean;
}

export type MeetingActionItemStatus =
  | 'awaiting_confirmation'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'overdue';

export interface MeetingActionItem {
  id: string;
  meetingId: string;
  description: string;
  responsibleName: string;
  responsibleUid?: string;
  deadline: string;
  sourceTimestamp: string;
  sourceSegmentId: string;
  sourceSpeakerName: string;
  transcriptExcerpt: string;
  status: MeetingActionItemStatus;
  confirmedByParticipant?: boolean;
  updatedAt: string;
}

export type MeetingAgendaItemStatus = 'pendente' | 'em_discussao' | 'concluido';

export interface MeetingAgendaTopicItem {
  id: string;
  title: string;
  status: MeetingAgendaItemStatus;
  notes?: string;
  linkedSegmentIds?: string[];
}

export interface MeetingTranscriptQaReference {
  segmentId: string;
  speakerName: string;
  timestamp: string;
  excerpt: string;
}

export interface MeetingTranscriptQaResponse {
  question: string;
  answer: string;
  canConfirm: boolean;
  references: MeetingTranscriptQaReference[];
  answeredAt: string;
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
  templateId?: MeetingMinutesTemplateId;
  minuteStatus?: MeetingFormalMinutesStatus;
  approvedByName?: string;
  approvedAt?: string;
  presentParticipants?: string[];
  agendaItems?: string[];
  discussionByTopic?: string;
  assignedTasksSummary?: string[];
  smartSummary?: MeetingSmartSummaryData;
  structuredSummary?: MeetingStructuredSummary;
  decisions: MeetingDecision[];
  traceableDecisions?: MeetingTraceableDecision[];
  actionItems?: MeetingActionItem[];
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

export type MeetingDocumentStatusValue = 'Em revisão' | 'Validado';

export type MeetingDocumentStatuses = Record<
  'acta' | 'declaracao' | 'requerimento' | 'juramentada',
  MeetingDocumentStatusValue
>;

export interface MeetingPresenceRecord {
  peerId: string;
  userId: string;
  name: string;
  location: string;
  role: 'moderator' | 'secretary' | 'participant';
  profileRole?: MeetingProfileRole;
  status: 'connected' | 'reconnecting' | 'disconnected';
  isAudioEnabled: boolean;
  isVideoEnabled: boolean;
  isScreenSharing?: boolean;
  isHandRaised?: boolean;
  avatarUrl?: string;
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
  documentStatuses?: MeetingDocumentStatuses;
  docRecipient?: string;
  docBodyText?: string;
  isPaid: boolean;
  paymentRecord?: MeetingPaymentRecord;
  contractRecord?: MeetingContractRecord;
  creditHistory?: MeetingCreditTransaction[];
}

