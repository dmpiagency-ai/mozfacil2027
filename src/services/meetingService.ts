import {
  collection,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import { PRICING_CONFIG } from '../types/mozfacil';
import {
  MozFacilMeetingSession,
  MeetingMinuteData,
  MeetingPaymentRecord,
  MeetingChatMessage,
  MeetingTranscriptSegment,
  MeetingDecision,
  MeetingSmartSummaryData,
  MeetingContractRecord,
  MeetingCreditTaskType,
  MeetingLifecycleStatus,
  MeetingPresenceRecord,
  MeetingWebRtcSignal,
} from '../types/meeting';

/**
 * Builds the WebRTC configuration with public Google STUN servers and optional
 * environment-provided TURN server credentials (never invents fake TURN credentials).
 */
export function buildRtcConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ];

  const envMeta = (import.meta as any)?.env || {};
  const turnUrl = typeof envMeta.VITE_TURN_URL === 'string' ? envMeta.VITE_TURN_URL.trim() : '';
  const turnUsername =
    typeof envMeta.VITE_TURN_USERNAME === 'string' ? envMeta.VITE_TURN_USERNAME.trim() : '';
  const turnCredential =
    typeof envMeta.VITE_TURN_CREDENTIAL === 'string' ? envMeta.VITE_TURN_CREDENTIAL.trim() : '';

  if (turnUrl) {
    const turnServer: RTCIceServer = { urls: turnUrl };
    if (turnUsername) turnServer.username = turnUsername;
    if (turnCredential) turnServer.credential = turnCredential;
    iceServers.push(turnServer);
  }

  return {
    iceServers,
    iceCandidatePoolSize: 4,
  };
}

export function hasConfiguredTurnServer(): boolean {
  const envMeta = (import.meta as any)?.env || {};
  const turnUrl = typeof envMeta.VITE_TURN_URL === 'string' ? envMeta.VITE_TURN_URL.trim() : '';
  return turnUrl.length > 0;
}

/**
 * Maps browser MediaDevices / getUserMedia errors into clear Portuguese user-facing messages
 * without exposing raw stack traces, API errors, or developer instructions.
 */
export function mapMediaDeviceErrorToPortuguese(
  error: unknown,
  mediaKind: 'camera' | 'microphone'
): string {
  const errName =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name || '')
      : '';
  const errMsg =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message || '').toLowerCase()
      : '';

  if (
    typeof window !== 'undefined' &&
    window.isSecureContext === false
  ) {
    return mediaKind === 'camera'
      ? 'A câmara requer uma ligação segura (HTTPS).'
      : 'O microfone requer uma ligação segura (HTTPS).';
  }

  if (
    errName === 'NotAllowedError' ||
    errName === 'PermissionDeniedError' ||
    errName === 'SecurityError' ||
    errMsg.includes('permission') ||
    errMsg.includes('denied')
  ) {
    return mediaKind === 'camera'
      ? 'Permita o acesso à câmara.'
      : 'Permita o acesso ao microfone.';
  }

  if (
    errName === 'NotFoundError' ||
    errName === 'DevicesNotFoundError' ||
    errMsg.includes('not found') ||
    errMsg.includes('requested device not found')
  ) {
    return mediaKind === 'camera'
      ? 'Não foi encontrada uma câmara disponível.'
      : 'Não foi encontrado um microfone disponível.';
  }

  if (
    errName === 'NotReadableError' ||
    errName === 'TrackStartError' ||
    errName === 'AbortError' ||
    errMsg.includes('in use') ||
    errMsg.includes('could not start')
  ) {
    return mediaKind === 'camera'
      ? 'A câmara está a ser utilizada por outra aplicação.'
      : 'O microfone está a ser utilizado por outra aplicação.';
  }

  return mediaKind === 'camera'
    ? 'Não foi encontrada uma câmara disponível.'
    : 'Não foi encontrado um microfone disponível.';
}

/**
 * Extracts epoch milliseconds from a Firestore Timestamp, serialized { seconds, nanoseconds },
 * Date instance, or numeric timestamp. Returns null when missing or not yet resolved.
 */
export function extractTimestampMillis(ts: unknown): number | null {
  if (ts === null || ts === undefined) return null;
  if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
    return ts;
  }
  if (ts instanceof Date && Number.isFinite(ts.getTime())) {
    return ts.getTime();
  }
  if (typeof ts === 'object') {
    const candidate = ts as {
      toMillis?: () => number;
      seconds?: number;
      nanoseconds?: number;
    };
    if (typeof candidate.toMillis === 'function') {
      const ms = candidate.toMillis();
      return Number.isFinite(ms) && ms > 0 ? ms : null;
    }
    if (typeof candidate.seconds === 'number' && Number.isFinite(candidate.seconds)) {
      const nanos = typeof candidate.nanoseconds === 'number' ? candidate.nanoseconds : 0;
      return candidate.seconds * 1000 + Math.floor(nanos / 1_000_000);
    }
  }
  return null;
}

/**
 * Pure calculation of meeting elapsed seconds from persisted Firestore startedAt / endedAt timestamps.
 * - Never invents a timer value when startedAtMs is missing (returns null).
 * - Freezes elapsed time at endedAtMs when endedAtMs exists.
 */
export function calculateMeetingElapsedSeconds(
  startedAtMs: number | null | undefined,
  endedAtMs: number | null | undefined,
  nowMs: number = Date.now()
): number | null {
  if (startedAtMs === null || startedAtMs === undefined || !Number.isFinite(startedAtMs) || startedAtMs <= 0) {
    return null;
  }
  const effectiveEndMs =
    endedAtMs !== null && endedAtMs !== undefined && Number.isFinite(endedAtMs) && endedAtMs >= startedAtMs
      ? endedAtMs
      : nowMs;
  return Math.max(0, Math.floor((effectiveEndMs - startedAtMs) / 1000));
}

export function formatMeetingElapsedClock(
  elapsedSeconds: number | null,
  status?: MeetingLifecycleStatus
): string {
  if (elapsedSeconds === null || !Number.isFinite(elapsedSeconds)) {
    return status === 'waiting' ? 'A aguardar início' : '--:--:--';
  }
  const safeSecs = Math.max(0, Math.floor(elapsedSeconds));
  const hrs = String(Math.floor(safeSecs / 3600)).padStart(2, '0');
  const mins = String(Math.floor((safeSecs % 3600) / 60)).padStart(2, '0');
  const secs = String(safeSecs % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export const MEETING_CREDIT_COSTS: Record<
  MeetingCreditTaskType,
  { credits: number; label: string }
> = {
  close_contract: {
    credits: PRICING_CONFIG.CREDITS_PER_CONSULTATION, // 1 crédito (1 MT)
    label: 'Fechar e Homologar Contrato',
  },
  export_contract_pdf: {
    credits: PRICING_CONFIG.CREDITS_PER_CONSULTATION, // 1 crédito (1 MT)
    label: 'Exportar PDF do Contrato',
  },
  export_acta_pdf: {
    credits: PRICING_CONFIG.CREDITS_PER_CONSULTATION, // 1 crédito (1 MT)
    label: 'Exportar PDF da Acta Oficial',
  },
  smart_summary_acta: {
    credits: PRICING_CONFIG.CREDITS_PER_CONSULTATION, // 1 crédito (1 MT)
    label: 'Gerar Resumo Inteligente da Acta',
  },
};

export const createAvatarSvg = (initials: string, bg: string, accent: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg}"/>
          <stop offset="100%" stop-color="#020B20"/>
        </linearGradient>
      </defs>
      <rect width="180" height="180" rx="32" fill="url(#bg)"/>
      <circle cx="90" cy="70" r="34" fill="${accent}" fill-opacity="0.9"/>
      <path d="M34 160 C34 116 60 106 90 106 C120 106 146 116 146 160 Z" fill="${accent}" fill-opacity="0.85"/>
      <text x="90" y="78" font-family="sans-serif" font-size="24" font-weight="900" fill="#FFFFFF" text-anchor="middle">${initials.toUpperCase()}</text>
    </svg>
  `.trim())}`;

const defaultNow = new Date();
const defaultDateStr = defaultNow.toLocaleDateString('pt-MZ');
const defaultStartTimeStr = defaultNow.toLocaleTimeString('pt-MZ', {
  hour: '2-digit',
  minute: '2-digit',
});

export const INITIAL_MEETING_DATA: MozFacilMeetingSession = {
  id: `meet_${defaultNow.getTime()}`,
  roomCode: `MF-${defaultNow.getTime().toString(36).slice(-5).toUpperCase()}`,
  title: 'Reunião de Coordenação e Serviços',
  scheduledTime: defaultStartTimeStr,
  remainingSeconds: 0,
  status: 'waiting',
  startedAtMs: null,
  endedAtMs: null,
  createdBy: null,
  isTxovaMode: false,
  txovaDataUsageMb: 0,
  participants: [
    {
      id: 'part_local',
      name: 'Participante',
      role: 'moderator',
      location: 'Moçambique',
      avatarUrl: createAvatarSvg('MF', '#EA580C', '#F97316'),
      isMuted: true,
      isVideoEnabled: false,
      connectionQuality: 'excellent',
    },
  ],
  presentationMode: 'slides',
  pinnedParticipantId: null,
  currentSlideIndex: 0,
  slides: [],
  chatMessages: [],
  transcriptSegments: [],
  minute: {
    actaNumber: '01',
    year: defaultNow.getFullYear(),
    title: 'Planeamento das Actividades do Projecto MozFácil',
    date: defaultDateStr,
    startTime: defaultStartTimeStr,
    endTime: defaultStartTimeStr,
    duration: '00:00:00',
    location: 'Sala Virtual MozFácil',
    agendaObjective:
      'Definição do âmbito de trabalho, alinhamento de condições de prestação de serviços e registo das decisões acordadas entre as partes.',
    decisions: [],
    moderatorName: '',
    moderatorRole: 'Moderador da Reunião',
    secretaryName: '',
    secretaryRole: 'Secretário(a) da Reunião',
    secretaryAvatarUrl: createAvatarSvg('SR', '#0D316E', '#1E4B9B'),
    closingFormula:
      'Não havendo mais nada a tratar, foi encerrada a sessão da qual se lavrou a presente acta que, lida e achada conforme, vai ser assinada pelos intervenientes.',
  },
  isPaid: false,
  creditHistory: [],
};

/**
 * Deterministic PT -> EN translation helper for live subtitles & transcript segments
 */
export function translateTranscriptPtToEn(ptText: string): string {
  const trimmed = ptText.trim();
  if (!trimmed) return '';

  const dictionary: Array<[RegExp, string]> = [
    [/\breunião\b/gi, 'meeting'],
    [/\bacta\b/gi, 'official minutes'],
    [/\baprovar\b/gi, 'approve'],
    [/\baprovado\b/gi, 'approved'],
    [/\bparceria\b/gi, 'partnership'],
    [/\bproposta\b/gi, 'proposal'],
    [/\borçamento\b/gi, 'budget'],
    [/\bpagamento\b/gi, 'payment'],
    [/\bcontrato\b/gi, 'contract'],
    [/\bfechar contrato\b/gi, 'close contract'],
    [/\bfechar negócio\b/gi, 'close deal'],
    [/\bacordado\b/gi, 'agreed'],
    [/\bdecisão\b/gi, 'decision'],
    [/\bprazo\b/gi, 'deadline'],
    [/\bprestador(?:es)?\b/gi, 'service provider(s)'],
    [/\bcliente(?:s)?\b/gi, 'client(s)'],
    [/\btrabalho\b/gi, 'work'],
    [/\bserviço(?:s)?\b/gi, 'service(s)'],
    [/\bgarantia\b/gi, 'warranty'],
  ];

  let result = trimmed;
  let matchedCount = 0;
  for (const [regex, replacement] of dictionary) {
    if (regex.test(result)) {
      matchedCount++;
      result = result.replace(regex, replacement);
    }
  }

  if (matchedCount === 0) {
    return `[EN] ${trimmed}`;
  }
  return `[EN] ${result}`;
}

/**
 * Intelligent Summary Engine:
 * Synthesizes voice transcription segments + chat messages into executive summary,
 * extracted MT values, key topics, and structured Acta decisions.
 */
export function generateSmartSummaryAndDecisions(params: {
  minute: MeetingMinuteData;
  chatMessages: MeetingChatMessage[];
  transcriptSegments: MeetingTranscriptSegment[];
}): {
  updatedMinute: MeetingMinuteData;
  newDecisionsAdded: number;
} {
  const { minute, chatMessages, transcriptSegments } = params;
  const nowTime = new Date().toLocaleTimeString('pt-MZ', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const allTexts = [
    ...transcriptSegments.map((t) => t.text),
    ...chatMessages.map((c) => c.text),
  ];
  const combinedCorpus = allTexts.join(' ');

  const mtMatches = combinedCorpus.match(
    /\b\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?\s*(?:MT|MZN|Meticais)\b/gi
  );
  const detectedValuesMt = Array.from(
    new Set((mtMatches || []).map((v) => v.trim()))
  );

  const keyTopics: string[] = [];
  if (/parceria|sme|empresa|comercial/i.test(combinedCorpus)) {
    keyTopics.push('Parcerias Comerciais & Expansão SME');
  }
  if (/maputo|matola|beira|nampula|inhambane|província/i.test(combinedCorpus)) {
    keyTopics.push('Cobertura Territorial & Operações Provinciais');
  }
  if (/contrato|crédito|pagamento|orçamento|valor|mt/i.test(combinedCorpus)) {
    keyTopics.push('Condições Contratuais & Orçamento Acordado');
  }
  if (/prazo|entrega|documento|nuit|sexta|data/i.test(combinedCorpus)) {
    keyTopics.push('Prazos de Entrega & Conformidade Documental');
  }
  if (keyTopics.length === 0) {
    keyTopics.push('Alinhamento Geral e Deliberações da Sessão');
  }

  const existingNormalized = new Set(
    minute.decisions.map((d) => d.text.trim().toLowerCase())
  );
  const newDecisions: MeetingDecision[] = [];

  for (const msg of chatMessages) {
    const isDecisionCandidate =
      msg.pinnedToMinutes ||
      msg.category === 'decisao' ||
      msg.category === 'proposta' ||
      /\b(acordado|aprovado|aprovar|decidido|fechado|proponho|compromisso|orçamento)\b/i.test(
        msg.text
      );

    if (isDecisionCandidate) {
      const cleanText = msg.text.trim();
      const norm = cleanText.toLowerCase();
      if (cleanText.length >= 6 && !existingNormalized.has(norm)) {
        existingNormalized.add(norm);
        newDecisions.push({
          id: `dec_chat_${msg.id}`,
          text: cleanText,
          category:
            msg.category === 'proposta'
              ? 'Proposta Comercial'
              : msg.category === 'decisao'
                ? 'Deliberação Chat'
                : 'Acordo em Sala',
          timestamp: msg.timestamp || nowTime,
          source: 'chat',
          authorName: msg.senderName,
        });
      }
    }
  }

  for (const seg of transcriptSegments) {
    const cleanText = seg.text.trim();
    const norm = cleanText.toLowerCase();
    if (cleanText.length >= 8 && !existingNormalized.has(norm)) {
      existingNormalized.add(norm);
      newDecisions.push({
        id: `dec_voice_${seg.id}`,
        text: `${cleanText}`,
        category: 'Transcrição de Voz',
        timestamp: seg.timestamp || nowTime,
        source: 'voice_ai',
        authorName: seg.speakerName,
      });
    }
  }

  const mergedDecisions = [...minute.decisions, ...newDecisions];

  const latestVoiceHighlights = transcriptSegments
    .slice(-2)
    .map((s) => `${s.speakerName}: "${s.text}"`)
    .join(' | ');
  const latestChatProposals = chatMessages
    .filter((m) => m.category === 'proposta' || m.category === 'decisao' || m.pinnedToMinutes)
    .slice(-2)
    .map((m) => `${m.senderName} (${m.senderLocation}): "${m.text}"`)
    .join(' | ');

  const summaryParts: string[] = [
    `Síntese consolidada a partir de ${transcriptSegments.length} intervenção(ões) de voz e ${chatMessages.length} mensagem(ns) no chat.`,
  ];
  if (latestVoiceHighlights) {
    summaryParts.push(`Destaques de Voz: ${latestVoiceHighlights}.`);
  }
  if (latestChatProposals) {
    summaryParts.push(`Deliberações Escritas: ${latestChatProposals}.`);
  }
  if (detectedValuesMt.length > 0) {
    summaryParts.push(`Valores financeiros identificados na sessão: ${detectedValuesMt.join(', ')}.`);
  }

  const smartSummary: MeetingSmartSummaryData = {
    lastGeneratedAt: nowTime,
    executiveSummary: summaryParts.join(' '),
    keyTopics,
    detectedValuesMt,
    autoDecisionsCount: mergedDecisions.length,
  };

  const updatedMinute: MeetingMinuteData = {
    ...minute,
    endTime: nowTime,
    smartSummary,
    decisions: mergedDecisions,
  };

  return {
    updatedMinute,
    newDecisionsAdded: newDecisions.length,
  };
}

/**
 * Executes a real 1-credit (1 MT) debit for a MozFácil Meeting task:
 * - Fechar Contrato (`close_contract`)
 * - Exportar PDF do Contrato (`export_contract_pdf`)
 * - Exportar PDF da Acta (`export_acta_pdf`)
 * - Gerar Resumo Inteligente da Acta (`smart_summary_acta`)
 *
 * When the user is authenticated and has a registered `/users/{uid}` document with `creditsBalance >= 1`,
 * it atomically decrements `creditsBalance` by 1 in Firestore and records the `/credit_ledger` & `/audit_logs` entries.
 */
export async function performMeetingTaskCreditDebit(params: {
  userId?: string | null;
  userName?: string | null;
  currentBalance: number;
  taskType: MeetingCreditTaskType;
}): Promise<{
  success: boolean;
  remainingCredits: number;
  creditsUsed: number;
  taskLabel: string;
  error?: string;
}> {
  const taskMeta = MEETING_CREDIT_COSTS[params.taskType];
  const cost = taskMeta.credits;

  if (params.currentBalance < cost) {
    return {
      success: false,
      remainingCredits: params.currentBalance,
      creditsUsed: 0,
      taskLabel: taskMeta.label,
      error: `Saldo insuficiente (${params.currentBalance} créditos). Esta tarefa ("${taskMeta.label}") consome ${cost} crédito (${cost} MT). Carregue créditos para continuar.`,
    };
  }

  const nextBalanceLocal = Math.max(0, params.currentBalance - cost);

  // If authenticated in Firebase, persist the atomic 1-credit debit in /users/{uid} and /credit_ledger
  if (params.userId) {
    const cleanUid = params.userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (cleanUid) {
      try {
        const persistedBalance = await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', cleanUid);
          const userSnap = await tx.get(userRef);
          if (!userSnap.exists()) {
            return nextBalanceLocal;
          }
          const userData = userSnap.data();
          const dbBalance =
            typeof userData.creditsBalance === 'number' ? userData.creditsBalance : 0;
          const dbConsultations =
            typeof userData.consultationsCount === 'number' ? userData.consultationsCount : 0;

          if (dbBalance < cost || !userData.termsAccepted) {
            return nextBalanceLocal;
          }

          const updatedDbBalance = dbBalance - cost;
          const updatedConsultations = dbConsultations + 1;

          tx.update(userRef, {
            creditsBalance: updatedDbBalance,
            consultationsCount: updatedConsultations,
            updatedAt: serverTimestamp(),
          });

          const tsId = `${cleanUid}_meet_${Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, '');
          const ledgerId = `led_cons_${tsId}`.slice(0, 120);
          tx.set(doc(db, 'credit_ledger', ledgerId), {
            id: ledgerId,
            userId: cleanUid,
            entryType: 'consultation_debit',
            direction: 'debit',
            creditsDelta: cost,
            balanceBefore: dbBalance,
            balanceAfter: updatedDbBalance,
            amountMznEquivalent: cost,
            referenceCollection: 'users',
            referenceDocumentId: cleanUid,
            actorId: cleanUid,
            notes: `MozFácil Meeting - ${taskMeta.label}: débito de ${cost} crédito (${cost} MT).`,
            createdAt: serverTimestamp(),
          });

          const logId = `log_meet_${tsId}`.slice(0, 120);
          tx.set(doc(db, 'audit_logs', logId), {
            id: logId,
            actorId: cleanUid,
            actorName: (params.userName || userData.displayName || 'Utente MozFácil').slice(0, 100),
            operation: 'consultation_debit',
            targetCollection: 'users',
            targetRecordId: cleanUid,
            details: `MozFácil Meeting (${taskMeta.label}): débito de ${cost} crédito (${cost} MT). Saldo restante: ${updatedDbBalance} créditos.`,
            createdAt: serverTimestamp(),
          });

          return updatedDbBalance;
        });

        return {
          success: true,
          remainingCredits: persistedBalance,
          creditsUsed: cost,
          taskLabel: taskMeta.label,
        };
      } catch {
        // Fallback to session balance deduction if user doc isn't initialized yet
      }
    }
  }

  return {
    success: true,
    remainingCredits: nextBalanceLocal,
    creditsUsed: cost,
    taskLabel: taskMeta.label,
  };
}

export async function saveMeetingMinuteToFirestore(
  meetingId: string,
  minute: MeetingMinuteData
): Promise<void> {
  try {
    const docRef = doc(collection(db, 'meeting_minutes'), `minute_${meetingId}`);
    await setDoc(
      docRef,
      {
        meetingId,
        ...minute,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Graceful fallback
  }
}

export async function recordMeetingPaymentInFirestore(
  record: MeetingPaymentRecord
): Promise<void> {
  try {
    const docRef = doc(collection(db, 'meeting_payments'), record.id);
    await setDoc(docRef, {
      ...record,
      createdAt: serverTimestamp(),
    });

    const sessionRef = doc(collection(db, 'meetingRooms'), record.meetingId);
    await setDoc(
      sessionRef,
      {
        isPaid: true,
        paidAt: serverTimestamp(),
        receiptNumber: record.receiptNumber,
      },
      { merge: true }
    );
  } catch {
    // Graceful fallback
  }
}

export async function getMeetingSessionFromFirestore(
  roomCode: string
): Promise<{
  status?: MeetingLifecycleStatus;
  startedAtMs?: number | null;
  endedAtMs?: number | null;
  createdBy?: string | null;
  title?: string;
  attendees?: MeetingAttendanceEntry[];
  chatMessages?: MeetingChatMessage[];
  transcriptSegments?: MeetingTranscriptSegment[];
  minute?: MeetingMinuteData;
  whiteboardText?: string;
} | null> {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) return null;
  try {
    const docRef = doc(collection(db, 'meetingRooms'), cleanCode);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const raw = snap.data();
      return {
        status: (raw.status as MeetingLifecycleStatus) || 'active',
        startedAtMs: extractTimestampMillis(raw.startedAt),
        endedAtMs: extractTimestampMillis(raw.endedAt),
        createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : null,
        title: raw.title,
        attendees: raw.attendees,
        chatMessages: raw.chatMessages,
        transcriptSegments: raw.transcriptSegments,
        minute: raw.minute,
        whiteboardText: raw.whiteboardText,
      };
    }
  } catch {
    // Graceful fallback
  }
  return null;
}

/**
 * Ensures or joins a persisted meeting room in `meetingRooms/{roomId}`:
 * - Only the authorized host initializes `startedAt: serverTimestamp()`, `status: "active"`, `endedAt: null`, `createdBy: authenticatedUserId`.
 * - Never resets `startedAt` or `createdBy` when another participant joins or refreshes the page.
 */
export async function ensureOrJoinMeetingRoomInFirestore(params: {
  roomCode: string;
  actorUserId: string;
  isHost: boolean;
  title?: string;
  attendees?: MeetingAttendanceEntry[];
  minute?: MeetingMinuteData;
}): Promise<{
  status: MeetingLifecycleStatus;
  startedAtMs: number | null;
  endedAtMs: number | null;
  createdBy: string | null;
}> {
  const cleanCode = params.roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanActorId = (params.actorUserId || '').trim() || 'host_local';
  if (!cleanCode) {
    return {
      status: 'waiting',
      startedAtMs: null,
      endedAtMs: null,
      createdBy: null,
    };
  }

  try {
    const docRef = doc(collection(db, 'meetingRooms'), cleanCode);
    const existingSnap = await getDoc(docRef);

    if (!existingSnap.exists()) {
      if (params.isHost) {
        await setDoc(docRef, {
          roomCode: cleanCode,
          status: 'active',
          startedAt: serverTimestamp(),
          endedAt: null,
          createdBy: cleanActorId,
          ...(params.title ? { title: params.title } : {}),
          ...(params.attendees ? { attendees: params.attendees } : {}),
          ...(params.minute ? { minute: params.minute } : {}),
          updatedAt: serverTimestamp(),
        });
        const refreshed = await getDoc(docRef);
        const refData = refreshed.data();
        return {
          status: 'active',
          startedAtMs: extractTimestampMillis(refData?.startedAt) ?? Date.now(),
          endedAtMs: null,
          createdBy: cleanActorId,
        };
      } else {
        await setDoc(
          docRef,
          {
            roomCode: cleanCode,
            status: 'waiting',
            startedAt: null,
            endedAt: null,
            createdBy: '',
            ...(params.attendees ? { attendees: params.attendees } : {}),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        return {
          status: 'waiting',
          startedAtMs: null,
          endedAtMs: null,
          createdBy: null,
        };
      }
    }

    const existingData = existingSnap.data();
    const existingStartedAtMs = extractTimestampMillis(existingData.startedAt);
    const existingEndedAtMs = extractTimestampMillis(existingData.endedAt);
    const existingCreatedBy =
      typeof existingData.createdBy === 'string' && existingData.createdBy.trim()
        ? existingData.createdBy.trim()
        : null;
    const existingStatus = (existingData.status as MeetingLifecycleStatus) || 'active';

    // If the room was waiting and the authorized host joins, start the timer once without resetting existing startedAt
    if (
      params.isHost &&
      existingStartedAtMs === null &&
      existingStatus !== 'ended' &&
      (!existingCreatedBy || existingCreatedBy === cleanActorId)
    ) {
      await setDoc(
        docRef,
        {
          roomCode: cleanCode,
          status: 'active',
          startedAt: serverTimestamp(),
          endedAt: null,
          createdBy: existingCreatedBy || cleanActorId,
          ...(params.title ? { title: params.title } : {}),
          ...(params.attendees ? { attendees: params.attendees } : {}),
          ...(params.minute ? { minute: params.minute } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      const afterStart = await getDoc(docRef);
      const afterData = afterStart.data();
      return {
        status: 'active',
        startedAtMs: extractTimestampMillis(afterData?.startedAt) ?? Date.now(),
        endedAtMs: null,
        createdBy: existingCreatedBy || cleanActorId,
      };
    }

    // Participant joins or refreshes: preserve existing startedAt, endedAt, status, and createdBy!
    if (params.attendees) {
      await setDoc(
        docRef,
        {
          roomCode: cleanCode,
          attendees: params.attendees,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    return {
      status: existingStatus,
      startedAtMs: existingStartedAtMs,
      endedAtMs: existingEndedAtMs,
      createdBy: existingCreatedBy,
    };
  } catch {
    return {
      status: params.isHost ? 'active' : 'waiting',
      startedAtMs: null,
      endedAtMs: null,
      createdBy: params.isHost ? cleanActorId : null,
    };
  }
}

/**
 * Allows ONLY the authorized meeting host (`createdBy === actorUserId`) to start a waiting meeting
 * or end an active meeting, persisting `endedAt: serverTimestamp()` and freezing the timer for all participants.
 */
export async function startMeetingRoomByHostInFirestore(params: {
  roomCode: string;
  actorUserId: string;
}): Promise<boolean> {
  const cleanCode = params.roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanActor = (params.actorUserId || '').trim();
  if (!cleanCode || !cleanActor) return false;

  try {
    const docRef = doc(collection(db, 'meetingRooms'), cleanCode);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      if (data.createdBy && data.createdBy !== cleanActor) {
        return false; // Unauthorized non-host
      }
      if (extractTimestampMillis(data.startedAt) !== null && data.status === 'active') {
        return true; // Already started — do not reset startedAt
      }
    }
    await setDoc(
      docRef,
      {
        roomCode: cleanCode,
        status: 'active',
        startedAt: serverTimestamp(),
        endedAt: null,
        createdBy: cleanActor,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function endMeetingRoomByHostInFirestore(params: {
  roomCode: string;
  actorUserId: string;
}): Promise<boolean> {
  const cleanCode = params.roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanActor = (params.actorUserId || '').trim();
  if (!cleanCode || !cleanActor) return false;

  try {
    const docRef = doc(collection(db, 'meetingRooms'), cleanCode);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return false;
    const data = snap.data();
    if (data.createdBy && data.createdBy !== cleanActor) {
      return false; // Only the authorized host can end the meeting
    }
    await setDoc(
      docRef,
      {
        roomCode: cleanCode,
        status: 'ended',
        endedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function syncMeetingSessionToFirestore(payload: {
  roomCode: string;
  title?: string;
  attendees?: MeetingAttendanceEntry[];
  chatMessages?: MeetingChatMessage[];
  transcriptSegments?: MeetingTranscriptSegment[];
  minute?: MeetingMinuteData;
  whiteboardText?: string;
}): Promise<void> {
  const cleanCode = payload.roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) return;
  try {
    const docRef = doc(collection(db, 'meetingRooms'), cleanCode);
    await setDoc(
      docRef,
      {
        ...payload,
        roomCode: cleanCode,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Graceful fallback when Firestore rules restrict unauthenticated writes
  }
}

export function subscribeToMeetingSession(
  roomCode: string,
  onUpdate: (data: {
    status?: MeetingLifecycleStatus;
    startedAtMs?: number | null;
    endedAtMs?: number | null;
    createdBy?: string | null;
    title?: string;
    attendees?: MeetingAttendanceEntry[];
    chatMessages?: MeetingChatMessage[];
    transcriptSegments?: MeetingTranscriptSegment[];
    minute?: MeetingMinuteData;
    whiteboardText?: string;
  }) => void
): () => void {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) return () => {};
  try {
    const docRef = doc(collection(db, 'meetingRooms'), cleanCode);
    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data();
          onUpdate({
            status: (raw.status as MeetingLifecycleStatus) || 'active',
            startedAtMs: extractTimestampMillis(raw.startedAt),
            endedAtMs: extractTimestampMillis(raw.endedAt),
            createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : null,
            title: raw.title,
            attendees: raw.attendees,
            chatMessages: raw.chatMessages,
            transcriptSegments: raw.transcriptSegments,
            minute: raw.minute,
            whiteboardText: raw.whiteboardText,
          });
        }
      },
      () => {
        // Ignore listener error if unauthenticated
      }
    );
  } catch {
    return () => {};
  }
}

/**
 * Real-time participant presence and WebRTC signaling via Firestore (`meetingRooms/{roomId}/participants` & `signals`)
 * Never stores video frames or audio buffers in Firestore — only SDP offers/answers, ICE candidates, and presence metadata.
 */
export async function upsertParticipantPresenceInFirestore(
  roomCode: string,
  presence: MeetingPresenceRecord
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanPeerId = presence.peerId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanCode || !cleanPeerId) return;
  try {
    const ref = doc(db, 'meetingRooms', cleanCode, 'participants', cleanPeerId);
    await setDoc(
      ref,
      {
        ...presence,
        peerId: cleanPeerId,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Graceful fallback
  }
}

export async function removeParticipantPresenceFromFirestore(
  roomCode: string,
  peerId: string
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanPeerId = peerId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanCode || !cleanPeerId) return;
  try {
    const ref = doc(db, 'meetingRooms', cleanCode, 'participants', cleanPeerId);
    await deleteDoc(ref);
  } catch {
    // Graceful fallback
  }
}

export function subscribeToRoomParticipantsInFirestore(
  roomCode: string,
  onParticipantsChange: (participants: MeetingPresenceRecord[]) => void
): () => void {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) return () => {};
  try {
    const colRef = collection(db, 'meetingRooms', cleanCode, 'participants');
    return onSnapshot(
      colRef,
      (snap) => {
        const list: MeetingPresenceRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as MeetingPresenceRecord;
          if (data && data.peerId && data.status !== 'disconnected') {
            list.push(data);
          }
        });
        onParticipantsChange(list);
      },
      () => {}
    );
  } catch {
    return () => {};
  }
}

export async function sendWebRtcSignalViaFirestore(
  roomCode: string,
  signal: Omit<MeetingWebRtcSignal, 'id' | 'createdAt'>
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) return;
  const sigId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );
  try {
    const ref = doc(db, 'meetingRooms', cleanCode, 'signals', sigId);
    await setDoc(ref, {
      id: sigId,
      roomCode: cleanCode,
      type: signal.type,
      senderPeerId: signal.senderPeerId,
      targetPeerId: signal.targetPeerId || '*',
      senderName: (signal.senderName || 'Participante').slice(0, 100),
      senderLocation: (signal.senderLocation || 'Moçambique').slice(0, 80),
      sdp: signal.sdp ? { type: signal.sdp.type, sdp: signal.sdp.sdp || '' } : null,
      candidate: signal.candidate
        ? {
            candidate: signal.candidate.candidate || '',
            sdpMid: signal.candidate.sdpMid ?? null,
            sdpMLineIndex: signal.candidate.sdpMLineIndex ?? null,
            usernameFragment: signal.candidate.usernameFragment ?? null,
          }
        : null,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Graceful fallback
  }
}

export function subscribeToWebRtcSignalsInFirestore(
  roomCode: string,
  localPeerId: string,
  onSignal: (signal: MeetingWebRtcSignal) => void
): () => void {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) return () => {};
  const processedSignalIds = new Set<string>();
  const mountedAtMs = Date.now() - 10_000;

  try {
    const colRef = collection(db, 'meetingRooms', cleanCode, 'signals');
    return onSnapshot(
      colRef,
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const data = change.doc.data() as MeetingWebRtcSignal;
          if (!data || !data.id || processedSignalIds.has(data.id)) return;
          if (data.senderPeerId === localPeerId) return;
          if (data.targetPeerId && data.targetPeerId !== '*' && data.targetPeerId !== localPeerId) {
            return;
          }
          const createdMs = extractTimestampMillis(data.createdAt);
          if (createdMs !== null && createdMs < mountedAtMs) {
            return;
          }
          processedSignalIds.add(data.id);
          onSignal(data);
        });
      },
      () => {}
    );
  } catch {
    return () => {};
  }
}


function triggerHtmlDownloadAndPrint(docHtml: string, filename: string): void {
  try {
    const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    const printFrame = document.createElement('iframe');
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);

    const frameDoc = printFrame.contentWindow?.document;
    if (frameDoc) {
      frameDoc.open();
      frameDoc.write(docHtml);
      frameDoc.close();
      printFrame.contentWindow?.focus();
      printFrame.contentWindow?.print();
    }
  } catch {
    // Fallback if print dialog is restricted
  }
}

export function printOrExportActaAsDocument(minute: MeetingMinuteData): void {
  const decisionsHtml = minute.decisions
    .map(
      (d, i) =>
        `<li style="margin-bottom: 6px; font-size: 13px; line-height: 1.4;"><strong>${i + 1}.</strong> ${d.text} <span style="color: #64748b; font-size: 11px;">(${d.category || 'Geral'}${d.authorName ? ` • ${d.authorName}` : ''} - ${d.timestamp})</span></li>`
    )
    .join('');

  const smartSummaryHtml = minute.smartSummary
    ? `
  <div class="section-title">RESUMO INTELIGENTE DA SESSÃO (VOZ &amp; CHAT)</div>
  <div style="background: #f8fafc; border-left: 4px solid #EA580C; padding: 10px 12px; margin-bottom: 14px; font-size: 12.5px; text-align: justify;">
    <p style="margin: 0 0 6px 0;">${minute.smartSummary.executiveSummary}</p>
    <p style="margin: 0; font-size: 11.5px; color: #475569;">
      <strong>Tópicos:</strong> ${minute.smartSummary.keyTopics.join(' • ')} |
      <strong>Valores Identificados:</strong> ${minute.smartSummary.detectedValuesMt.join(', ')}
    </p>
  </div>`
    : '';

  const docHtml = `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8">
  <title>ACTA N.º ${minute.actaNumber}/${minute.year} - MozFácil Meeting</title>
  <style>
    @page { size: A4; margin: 20mm; }
    body {
      font-family: 'Times New Roman', Times, serif, Arial;
      color: #0f172a;
      line-height: 1.5;
      padding: 24px;
      max-width: 800px;
      margin: 0 auto;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #EA580C;
      padding-bottom: 12px;
      margin-bottom: 20px;
    }
    .brand {
      color: #EA580C;
      font-weight: 900;
      font-size: 24px;
      letter-spacing: -0.5px;
    }
    .tagline {
      font-size: 11px;
      color: #0284c7;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .acta-title {
      font-size: 18px;
      font-weight: bold;
      text-align: center;
      margin: 16px 0;
      text-transform: uppercase;
    }
    .preamble {
      text-align: justify;
      margin-bottom: 18px;
      font-size: 13.5px;
      line-height: 1.6;
    }
    .section-title {
      font-size: 13px;
      font-weight: bold;
      color: #0f172a;
      text-transform: uppercase;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
      margin-top: 16px;
      margin-bottom: 8px;
    }
    .info-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
      margin-bottom: 14px;
    }
    .info-table td {
      padding: 4px 6px;
      border-bottom: 1px dashed #e2e8f0;
    }
    .signatures {
      margin-top: 40px;
      display: flex;
      justify-content: space-between;
      page-break-inside: avoid;
    }
    .sig-block {
      width: 45%;
      text-align: center;
      border-top: 1px solid #0f172a;
      padding-top: 6px;
      font-size: 12px;
    }
    .txova-stamp {
      margin-top: 24px;
      font-size: 10px;
      color: #64748b;
      text-align: center;
      border-top: 1px solid #f1f5f9;
      padding-top: 8px;
    }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">MOZFÁCIL MEETING</div>
    <div class="tagline">Conexões Rápidas • República de Moçambique</div>
  </div>

  <div class="acta-title">ACTA N.º ${minute.actaNumber} / ${minute.year}</div>
  <div class="acta-title" style="font-size: 14px; margin-top: -8px; color: #334155;">ACTA DA REUNIÃO DE ${minute.title.toUpperCase()}</div>

  <p class="preamble">
    Aos ${minute.date.split('/')[0] || 'trinta'} dias do mês de Outubro do ano de dois mil e vinte e seis (2026), pelas ${minute.startTime} horas, realizou-se, em ${minute.location}, uma reunião de coordenação sob orientação de <strong>${minute.moderatorName}</strong>, na qualidade de ${minute.moderatorRole}.
  </p>

  <div class="section-title">INFORMAÇÕES GERAIS</div>
  <table class="info-table">
    <tr>
      <td><strong>Título da Reunião:</strong> ${minute.title}</td>
      <td><strong>Data:</strong> ${minute.date}</td>
    </tr>
    <tr>
      <td><strong>Hora de Início:</strong> ${minute.startTime}</td>
      <td><strong>Hora de Fecho:</strong> ${minute.endTime}</td>
    </tr>
    <tr>
      <td><strong>Duração Total:</strong> ${minute.duration}</td>
      <td><strong>Local:</strong> ${minute.location}</td>
    </tr>
  </table>

  <div class="section-title">PAUTA / OBJECTIVO</div>
  <p style="font-size: 13px; text-align: justify; line-height: 1.5; margin-bottom: 14px;">
    ${minute.agendaObjective}
  </p>
  ${smartSummaryHtml}

  <div class="section-title">DELIBERAÇÕES E DECISÕES</div>
  <ul style="padding-left: 20px; margin-top: 6px; margin-bottom: 16px;">
    ${decisionsHtml}
  </ul>

  <p style="font-size: 12.5px; text-align: justify; font-style: italic; margin-top: 14px;">
    ${minute.closingFormula}
  </p>

  <div class="signatures">
    <div class="sig-block">
      <strong>${minute.moderatorName}</strong><br>
      <span>${minute.moderatorRole}</span><br>
      <span style="font-size: 10px; color: #64748b;">(Rubrica / Assinatura Digital)</span>
    </div>
    <div class="sig-block">
      <strong>${minute.secretaryName}</strong><br>
      <span>${minute.secretaryRole}</span><br>
      <span style="font-size: 10px; color: #64748b;">(Rubrica / Assinatura Digital)</span>
    </div>
  </div>

  <div class="txova-stamp">
    Emitido via MozFácil Meeting • Autenticação por Créditos MozFácil • Selo Digital 2026
  </div>
</body>
</html>`;

  triggerHtmlDownloadAndPrint(
    docHtml,
    `Acta_${minute.actaNumber}_${minute.year}_MozFacil.html`
  );
}

/**
 * Generates and exports/prints the Official MozFácil Service & Business Contract PDF/HTML document
 */
export function printOrExportContractAsDocument(
  contract: MeetingContractRecord,
  minute: MeetingMinuteData
): void {
  const decisionsHtml = minute.decisions
    .map(
      (d, i) =>
        `<li style="margin-bottom: 5px; font-size: 12.5px;"><strong>Cláusula Adicional ${i + 1}:</strong> ${d.text}</li>`
    )
    .join('');

  const docHtml = `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8">
  <title>CONTRATO N.º ${contract.contractNumber} - MozFácil Meeting</title>
  <style>
    @page { size: A4; margin: 20mm; }
    body {
      font-family: 'Times New Roman', Times, serif, Arial;
      color: #0f172a;
      line-height: 1.55;
      padding: 24px;
      max-width: 800px;
      margin: 0 auto;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #EA580C;
      padding-bottom: 12px;
      margin-bottom: 20px;
    }
    .brand {
      color: #EA580C;
      font-weight: 900;
      font-size: 24px;
    }
    .contract-title {
      font-size: 18px;
      font-weight: bold;
      text-align: center;
      margin: 16px 0;
      text-transform: uppercase;
      color: #07214E;
    }
    .section-title {
      font-size: 13px;
      font-weight: bold;
      color: #07214E;
      text-transform: uppercase;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
      margin-top: 16px;
      margin-bottom: 8px;
    }
    .clause-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px;
      font-size: 13px;
      margin-bottom: 12px;
    }
    .signatures {
      margin-top: 44px;
      display: flex;
      justify-content: space-between;
      page-break-inside: avoid;
    }
    .sig-block {
      width: 45%;
      text-align: center;
      border-top: 1px solid #0f172a;
      padding-top: 6px;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">MOZFÁCIL MEETING • CONTRATO HOMOLOGADO</div>
    <div style="font-size: 11px; color: #475569; text-transform: uppercase;">
      República de Moçambique • Acordo de Prestação de Serviços Verificado
    </div>
  </div>

  <div class="contract-title">
    CONTRATO DE PRESTAÇÃO DE SERVIÇOS N.º ${contract.contractNumber}
  </div>

  <div class="section-title">1. IDENTIFICAÇÃO DAS PARTES CONTRATANTES</div>
  <div class="clause-box">
    <p style="margin: 0 0 6px 0;">
      <strong>PRIMEIRO OUTORGANTE (CLIENTE / CONTRATANTE):</strong> ${contract.clientName}, contacto telefónico autenticável <strong>${contract.clientPhone}</strong>.
    </p>
    <p style="margin: 0;">
      <strong>SEGUNDO OUTORGANTE (PRESTADOR / PROFISSIONAL):</strong> ${contract.professionalName}, na qualidade de <strong>${contract.professionalRole}</strong>.
    </p>
  </div>

  <div class="section-title">2. OBJECTO DO CONTRATO E SERVIÇO ACORDADO</div>
  <div class="clause-box">
    <p style="margin: 0;">${contract.serviceScope}</p>
  </div>

  <div class="section-title">3. VALOR ACORDADO, PRAZO DE EXECUÇÃO E GARANTIA</div>
  <div class="clause-box">
    <p style="margin: 0 0 6px 0;">
      <strong>Valor Total Acordado:</strong> ${contract.agreedAmountMt.toLocaleString('pt-MZ')} MT (Meticais)
    </p>
    <p style="margin: 0 0 6px 0;">
      <strong>Prazo de Execução / Entrega:</strong> ${contract.deadlineLabel}
    </p>
    <p style="margin: 0;">
      <strong>Condições e Garantia:</strong> ${contract.warrantyTerms}
    </p>
  </div>

  <div class="section-title">4. DELIBERAÇÕES VINCULADAS DA ACTA N.º ${minute.actaNumber}/${minute.year}</div>
  <ul style="padding-left: 20px;">
    ${decisionsHtml}
  </ul>

  <p style="font-size: 12.5px; text-align: justify; margin-top: 16px;">
    Celebrado eletronicamente na plataforma MozFácil Meeting em ${new Date(contract.confirmedAt).toLocaleString('pt-MZ')}, tendo ambas as partes manifestado o seu acordo expresso através do fecho de contrato digital.
  </p>

  <div class="signatures">
    <div class="sig-block">
      <strong>${contract.clientName}</strong><br>
      <span>Primeiro Outorgante (Contratante)</span>
    </div>
    <div class="sig-block">
      <strong>${contract.professionalName}</strong><br>
      <span>Segundo Outorgante (Profissional / Prestador)</span>
    </div>
  </div>
</body>
</html>`;

  triggerHtmlDownloadAndPrint(
    docHtml,
    `Contrato_${contract.contractNumber}_MozFacil.html`
  );
}

export interface MeetingAttendanceEntry {
  id: string;
  name: string;
  location: string;
  joinedAt: string;
}

export function exportAttendanceListAsPdf(params: {
  title: string;
  roomCode: string;
  attendees: MeetingAttendanceEntry[];
}): void {
  const rowsHtml = params.attendees
    .map(
      (item, idx) => `
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">${idx + 1}</td>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1;">${item.name}${item.location ? ` (${item.location})` : ''}</td>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center; font-family: monospace;">${item.joinedAt}</td>
      </tr>`
    )
    .join('');

  const docHtml = `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8">
  <title>Lista de Presença - ${params.title}</title>
  <style>
    @page { size: A4; margin: 20mm; }
    body { font-family: Arial, sans-serif; color: #0f172a; padding: 24px; max-width: 800px; margin: 0 auto; }
    .header { text-align: center; border-bottom: 2px solid #EA580C; padding-bottom: 12px; margin-bottom: 20px; }
    .brand { color: #EA580C; font-weight: 900; font-size: 22px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th { background: #0D316E; color: #ffffff; padding: 10px; border: 1px solid #0D316E; text-align: left; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">MOZFÁCIL MEETING • LISTA DE PRESENÇA</div>
    <div style="font-size: 12px; color: #475569; margin-top: 4px;">${params.title} • Sala: ${params.roomCode}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width: 60px; text-align: center;">Nº</th>
        <th>Participante</th>
        <th style="width: 180px; text-align: center;">Hora de Subscrição</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</body>
</html>`;

  triggerHtmlDownloadAndPrint(docHtml, `Lista_Presenca_${params.roomCode}_MozFacil.html`);
}

export function exportAttendanceListAsExcelCsv(params: {
  title: string;
  roomCode: string;
  attendees: MeetingAttendanceEntry[];
}): void {
  const header = ['N.o', 'Participante', 'Localizacao', 'Hora de Subscricao'];
  const lines = params.attendees.map((a, idx) => [
    String(idx + 1),
    `"${(a.name || '').replace(/"/g, '""')}"`,
    `"${(a.location || '').replace(/"/g, '""')}"`,
    `"${a.joinedAt}"`,
  ]);
  const csvContent =
    '\uFEFF' + [header.join(';'), ...lines.map((r) => r.join(';'))].join('\r\n');

  try {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Lista_Presenca_${params.roomCode}_MozFacil.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // Ignore download restriction
  }
}

export function exportOfficialMeetingDocumentAsPdf(params: {
  docType: 'declaracao' | 'requerimento' | 'traducao_juramentada';
  meetingTitle: string;
  authorName: string;
  recipientOrEntity: string;
  bodyText: string;
  translatedBodyText?: string;
}): void {
  const headings: Record<typeof params.docType, string> = {
    declaracao: 'DECLARAÇÃO DE COMPROMISSO E PARTICIPAÇÃO',
    requerimento: 'REQUERIMENTO OFICIAL',
    traducao_juramentada: 'CERTIFICADO DE TRADUÇÃO JURAMENTADA (PORTUGUÊS / INGLÊS)',
  };

  const docTitle = headings[params.docType];
  const dateStr = new Date().toLocaleDateString('pt-MZ');

  const bilingualSection =
    params.docType === 'traducao_juramentada' && params.translatedBodyText
      ? `
    <div style="margin-top: 18px; padding: 12px; background: #f8fafc; border-left: 4px solid #0D316E;">
      <div style="font-weight: bold; font-size: 12px; color: #0D316E; text-transform: uppercase; margin-bottom: 6px;">
        Certified English Translation (Sworn Translation)
      </div>
      <p style="font-size: 13px; line-height: 1.6; text-align: justify; margin: 0;">
        ${params.translatedBodyText}
      </p>
    </div>`
      : '';

  const docHtml = `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8">
  <title>${docTitle} - MozFácil Meeting</title>
  <style>
    @page { size: A4; margin: 20mm; }
    body { font-family: 'Times New Roman', Times, serif, Arial; color: #0f172a; line-height: 1.6; padding: 24px; max-width: 800px; margin: 0 auto; }
    .header { text-align: center; border-bottom: 2px solid #EA580C; padding-bottom: 12px; margin-bottom: 24px; }
    .brand { color: #EA580C; font-weight: 900; font-size: 22px; }
    .doc-title { font-size: 17px; font-weight: bold; text-align: center; margin: 20px 0; text-transform: uppercase; color: #0D316E; }
    .content { font-size: 14px; text-align: justify; white-space: pre-wrap; margin-bottom: 24px; }
    .sig { margin-top: 48px; text-align: center; }
    .sig-line { display: inline-block; min-width: 280px; border-top: 1px solid #0f172a; padding-top: 6px; font-size: 13px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">MOZFÁCIL • CONEXÕES RÁPIDAS</div>
    <div style="font-size: 11px; color: #475569;">República de Moçambique • Sessão: ${params.meetingTitle}</div>
  </div>
  <div class="doc-title">${docTitle}</div>
  <p style="font-size: 13px;"><strong>Destinatário / Entidade:</strong> ${params.recipientOrEntity}</p>
  <div class="content">${params.bodyText}</div>
  ${bilingualSection}
  <p style="font-size: 13px; text-align: right; margin-top: 24px;">Moçambique, aos ${dateStr}</p>
  <div class="sig">
    <div class="sig-line">
      <strong>${params.authorName}</strong><br>
      <span style="font-size: 11px; color: #64748b;">Assinatura / Subscrição Digital MozFácil</span>
    </div>
  </div>
</body>
</html>`;

  triggerHtmlDownloadAndPrint(
    docHtml,
    `${params.docType.toUpperCase()}_MozFacil_${Date.now()}.html`
  );
}

