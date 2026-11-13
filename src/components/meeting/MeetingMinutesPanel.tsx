import React, { useState } from 'react';
import {
  CheckSquare,
  Download,
  Plus,
  X,
  FileCheck,
  Share2,
  Sparkles,
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  MessageSquare,
  Coins,
  Handshake,
  Check,
  Edit3,
  HelpCircle,
  ListChecks,
  FileText,
  ArrowUpRight,
  AlertCircle,
  ShieldCheck,
  Clock,
  UserCheck,
} from 'lucide-react';
import {
  MeetingMinuteData,
  MeetingDecision,
  MeetingTranscriptSegment,
  MeetingStructuredSummary,
  MeetingMinutesTemplateId,
  MeetingTraceableDecision,
  MeetingActionItem,
  MeetingActionItemStatus,
  MeetingTranscriptQaResponse,
} from '../../types/meeting';
import {
  MEETING_MINUTES_TEMPLATES,
  getMeetingMinutesTemplateById,
  askMeetingTranscriptQuestion,
} from '../../services/meetingService';

export type AssistantInternalSection =
  | 'transcricao'
  | 'resumo'
  | 'acta'
  | 'tarefas_decisoes';

interface MeetingMinutesPanelProps {
  minute: MeetingMinuteData;
  transcriptSegments?: MeetingTranscriptSegment[];
  currentCredits?: number;
  initialSection?: AssistantInternalSection;
  isHostOrModerator?: boolean;
  canEditMinutes?: boolean;
  currentUserName?: string;
  currentUserUid?: string;
  presentParticipantsList?: string[];
  isTranscriptionActive?: boolean;
  isTranscriptionPaused?: boolean;
  transcriptionLanguage?: string;
  transcriptionConsentConfirmed?: boolean;
  onToggleTranscriptionConsent?: (confirmed: boolean) => void;
  onStartTranscription?: () => void;
  onPauseResumeTranscription?: () => void;
  onStopTranscription?: () => void;
  onChangeTranscriptionLanguage?: (lang: string) => void;
  onCorrectTranscriptSegment?: (segmentId: string, correctedText: string) => void;
  onUpdateMinute: (updated: MeetingMinuteData) => void;
  onGenerateSmartSummary?: () => void;
  onGenerateStructuredSummary?: () => Promise<void> | void;
  onGenerateFormalMinutesWithTemplate?: (templateId: MeetingMinutesTemplateId) => Promise<void> | void;
  onExtractDecisionsAndTasks?: () => Promise<void> | void;
  onExportActaPdf?: () => void;
  onOpenContractModal?: () => void;
  onPrefillContractFromDecisions?: () => void;
  onAddVoiceSegment?: (text: string) => void;
  onClose?: () => void;
}

const ACTION_STATUS_LABELS: Record<MeetingActionItemStatus, string> = {
  awaiting_confirmation: 'A aguardar confirmação',
  confirmed: 'Confirmada',
  in_progress: 'Em curso',
  completed: 'Concluída',
  overdue: 'Em atraso',
};

const ACTION_STATUS_BADGE_CLASSES: Record<MeetingActionItemStatus, string> = {
  awaiting_confirmation: 'bg-amber-100 text-amber-800 border-amber-300',
  confirmed: 'bg-blue-100 text-blue-800 border-blue-300',
  in_progress: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  overdue: 'bg-red-100 text-red-800 border-red-300',
};

export const MeetingMinutesPanel: React.FC<MeetingMinutesPanelProps> = ({
  minute,
  transcriptSegments = [],
  currentCredits = 0,
  initialSection = 'acta',
  isHostOrModerator = true,
  canEditMinutes = true,
  currentUserName = 'Participante',
  currentUserUid = '',
  presentParticipantsList = [],
  isTranscriptionActive = false,
  isTranscriptionPaused = false,
  transcriptionLanguage = 'pt-MZ',
  transcriptionConsentConfirmed = false,
  onToggleTranscriptionConsent,
  onStartTranscription,
  onPauseResumeTranscription,
  onStopTranscription,
  onChangeTranscriptionLanguage,
  onCorrectTranscriptSegment,
  onUpdateMinute,
  onGenerateSmartSummary,
  onGenerateStructuredSummary,
  onGenerateFormalMinutesWithTemplate,
  onExtractDecisionsAndTasks,
  onExportActaPdf,
  onOpenContractModal,
  onPrefillContractFromDecisions,
  onAddVoiceSegment,
  onClose,
}) => {
  const [activeSection, setActiveSection] = useState<AssistantInternalSection>(initialSection);
  const [newDecisionText, setNewDecisionText] = useState('');
  const [isAddingDecision, setIsAddingDecision] = useState(false);
  const [manualVoiceNote, setManualVoiceNote] = useState('');
  const [isCopied, setIsCopied] = useState(false);

  // Transcript inline correction state
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [editingSegmentText, setEditingSegmentText] = useState('');
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<string | null>(null);

  // Grounded Q&A state
  const [qaQuestion, setQaQuestion] = useState('');
  const [isAskingQa, setIsAskingQa] = useState(false);
  const [qaHistory, setQaHistory] = useState<MeetingTranscriptQaResponse[]>([]);

  // New Task form state
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskResponsible, setNewTaskResponsible] = useState('');
  const [newTaskDeadline, setNewTaskDeadline] = useState('');

  // Editing existing Task state
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskDesc, setEditTaskDesc] = useState('');
  const [editTaskResp, setEditTaskResp] = useState('');
  const [editTaskDeadline, setEditTaskDeadline] = useState('');

  const structuredSummary: MeetingStructuredSummary | undefined = minute.structuredSummary;
  const traceableDecisions: MeetingTraceableDecision[] = minute.traceableDecisions || [];
  const actionItems: MeetingActionItem[] = minute.actionItems || [];
  const selectedTemplateId: MeetingMinutesTemplateId = minute.templateId || 'reuniao_geral';
  const currentMinuteStatus = minute.minuteStatus || 'draft';

  const handleJumpToSegment = (segmentId: string) => {
    if (!segmentId) return;
    setActiveSection('transcricao');
    setHighlightedSegmentId(segmentId);
  };

  const handleSaveSegmentCorrection = (seg: MeetingTranscriptSegment) => {
    const cleaned = editingSegmentText.trim();
    if (!cleaned) return;
    if (onCorrectTranscriptSegment) {
      onCorrectTranscriptSegment(seg.id, cleaned);
    }
    setEditingSegmentId(null);
    setEditingSegmentText('');
  };

  const handleAskQuestion = async (e?: React.FormEvent, presetQuestion?: string) => {
    if (e) e.preventDefault();
    const q = (presetQuestion ?? qaQuestion).trim();
    if (!q) return;
    setIsAskingQa(true);
    try {
      const ans = await askMeetingTranscriptQuestion({
        meetingId: minute.actaNumber || 'room',
        question: q,
        segments: transcriptSegments,
        actionItems,
        traceableDecisions,
      });
      setQaHistory((prev) => [ans, ...prev.slice(0, 5)]);
      if (!presetQuestion) setQaQuestion('');
    } finally {
      setIsAskingQa(false);
    }
  };

  const handleAddDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDecisionText.trim()) return;

    const nowStr = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const newDec: MeetingDecision = {
      id: `dec_${Date.now()}`,
      text: newDecisionText.trim(),
      category: 'Deliberação Registada',
      timestamp: nowStr,
      source: 'manual',
      authorName: currentUserName || minute.moderatorName,
    };

    const newTraceable: MeetingTraceableDecision = {
      id: `tdec_manual_${Date.now()}`,
      meetingId: minute.actaNumber || 'room',
      kind: 'confirmed',
      text: newDecisionText.trim(),
      speakerName: currentUserName || minute.moderatorName || 'Moderador',
      participantUid: currentUserUid,
      timestamp: nowStr,
      segmentId: transcriptSegments[transcriptSegments.length - 1]?.id || '',
      transcriptExcerpt: newDecisionText.trim(),
      confirmedByHost: isHostOrModerator,
    };

    onUpdateMinute({
      ...minute,
      decisions: [...minute.decisions, newDec],
      traceableDecisions: [...traceableDecisions, newTraceable],
    });

    setNewDecisionText('');
    setIsAddingDecision(false);
  };

  const handleAddManualTranscript = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualVoiceNote.trim();
    if (!trimmed || !onAddVoiceSegment) return;
    onAddVoiceSegment(trimmed);
    setManualVoiceNote('');
  };

  const handleRemoveDecision = (id: string) => {
    onUpdateMinute({
      ...minute,
      decisions: minute.decisions.filter((d) => d.id !== id),
    });
  };

  const handlePromoteProposalToConfirmed = (decId: string) => {
    const nextTraceable = traceableDecisions.map((d) =>
      d.id === decId ? { ...d, kind: 'confirmed' as const, confirmedByHost: true } : d
    );
    const promoted = nextTraceable.find((d) => d.id === decId);
    const nextDecisions =
      promoted && !minute.decisions.some((m) => m.text === promoted.text)
        ? [
            ...minute.decisions,
            {
              id: `dec_${promoted.id}`,
              text: promoted.text,
              category: 'Deliberação Confirmada',
              timestamp: promoted.timestamp,
              source: 'voice_ai' as const,
              authorName: promoted.speakerName,
            },
          ]
        : minute.decisions;

    onUpdateMinute({
      ...minute,
      traceableDecisions: nextTraceable,
      decisions: nextDecisions,
    });
  };

  const handleAddActionItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskDesc.trim()) return;
    const nowTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const latestSeg = transcriptSegments[transcriptSegments.length - 1];
    const newItem: MeetingActionItem = {
      id: `task_manual_${Date.now()}`,
      meetingId: minute.actaNumber || 'room',
      description: newTaskDesc.trim(),
      responsibleName: newTaskResponsible.trim() || currentUserName || 'Participante',
      responsibleUid: currentUserUid,
      deadline: newTaskDeadline.trim(),
      sourceTimestamp: latestSeg?.timestamp || nowTime,
      sourceSegmentId: latestSeg?.id || '',
      sourceSpeakerName: currentUserName || 'Participante',
      transcriptExcerpt: latestSeg?.text || newTaskDesc.trim(),
      status: 'awaiting_confirmation',
      confirmedByParticipant: false,
      updatedAt: new Date().toISOString(),
    };

    onUpdateMinute({
      ...minute,
      actionItems: [...actionItems, newItem],
    });
    setNewTaskDesc('');
    setNewTaskResponsible('');
    setNewTaskDeadline('');
    setIsAddingTask(false);
  };

  const handleUpdateTaskStatus = (taskId: string, status: MeetingActionItemStatus) => {
    const nextItems = actionItems.map((item) =>
      item.id === taskId
        ? {
            ...item,
            status,
            confirmedByParticipant:
              status === 'confirmed' || status === 'in_progress' || status === 'completed'
                ? true
                : item.confirmedByParticipant,
            updatedAt: new Date().toISOString(),
          }
        : item
    );
    onUpdateMinute({
      ...minute,
      actionItems: nextItems,
    });
  };

  const handleSaveTaskEdit = (taskId: string) => {
    if (!editTaskDesc.trim()) return;
    const nextItems = actionItems.map((item) =>
      item.id === taskId
        ? {
            ...item,
            description: editTaskDesc.trim(),
            responsibleName: editTaskResp.trim() || item.responsibleName,
            deadline: editTaskDeadline.trim(),
            updatedAt: new Date().toISOString(),
          }
        : item
    );
    onUpdateMinute({
      ...minute,
      actionItems: nextItems,
    });
    setEditingTaskId(null);
  };

  const handleToggleMinuteApproval = () => {
    const nextStatus = currentMinuteStatus === 'approved' ? 'draft' : 'approved';
    onUpdateMinute({
      ...minute,
      minuteStatus: nextStatus,
      approvedByName: nextStatus === 'approved' ? currentUserName || minute.moderatorName : undefined,
      approvedAt:
        nextStatus === 'approved'
          ? new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })
          : undefined,
    });
  };

  const handleCopySummary = () => {
    const smartBlock = minute.smartSummary
      ? `\n*Resumo:* ${minute.smartSummary.executiveSummary}\n`
      : '';
    const summaryText = `*MOZFÁCIL MEETING - ACTA N.º ${minute.actaNumber}/${minute.year}*\n*Estado:* ${
      currentMinuteStatus === 'approved' ? 'Aprovada' : 'Rascunho'
    }\n*Título:* ${minute.title}\n*Data:* ${minute.date} às ${minute.startTime}\n*Local:* ${minute.location}${smartBlock}\n*Decisões Tomadas:*\n${minute.decisions.map((d, i) => `${i + 1}. ${d.text}`).join('\n')}\n\n*Moderador:* ${minute.moderatorName}\n*Secretário(a):* ${minute.secretaryName}`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(summaryText).then(() => {
        setIsCopied(true);
      });
    }
  };

  const confirmedDecisionsList = traceableDecisions.filter((d) => d.kind === 'confirmed');
  const proposalsList = traceableDecisions.filter((d) => d.kind === 'proposal');
  const pendingQuestionsList = traceableDecisions.filter((d) => d.kind === 'pending_question');

  return (
    <aside
      aria-label="Assistente de Reunião, Transcrição, Resumo, Acta e Tarefas"
      className="w-full h-full bg-white rounded-2xl border-2 border-orange-200/80 shadow-2xl flex flex-col justify-between overflow-hidden text-slate-900 select-text"
    >
      {/* 1. Header Bar */}
      <div className="bg-gradient-to-r from-orange-50 to-white px-3.5 py-2 border-b border-orange-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-xs">
            <CheckSquare className="w-4 h-4 stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs sm:text-sm font-black text-[#07214E] leading-tight truncate">
                Notas e Assistente da Reunião
              </h3>
              <span
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold uppercase ${
                  currentMinuteStatus === 'approved'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}
              >
                {currentMinuteStatus === 'approved' ? 'Acta Aprovada' : 'Rascunho'}
              </span>
            </div>
            <span className="text-[10.5px] text-slate-600 font-bold flex items-center gap-1">
              <Coins className="w-3 h-3 text-[#EA580C]" />
              <span>
                Saldo: {currentCredits} {currentCredits === 1 ? 'crédito' : 'créditos'}
              </span>
              {isTranscriptionActive && (
                <span className="ml-1.5 inline-flex items-center gap-1 text-emerald-700 font-extrabold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {isTranscriptionPaused ? 'Transcrição em pausa' : 'Transcrição ativa'}
                </span>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopySummary}
            title="Copiar resumo da Acta"
            className="px-2.5 py-1 rounded-lg bg-orange-100/80 hover:bg-orange-200 text-[#EA580C] text-[10.5px] font-extrabold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Copiar</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel de Notas"
              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Internal 4-Section Navigation Tabs inside Notes */}
      <div className="grid grid-cols-4 gap-1 px-2.5 py-1.5 bg-slate-100 border-b border-slate-200 shrink-0 font-sans">
        <button
          type="button"
          onClick={() => setActiveSection('transcricao')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
            activeSection === 'transcricao'
              ? 'bg-[#07214E] text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Mic className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">1. Transcrição</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('resumo')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
            activeSection === 'resumo'
              ? 'bg-[#07214E] text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">2. Resumo</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('acta')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
            activeSection === 'acta'
              ? 'bg-[#07214E] text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">3. Acta</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('tarefas_decisoes')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
            activeSection === 'tarefas_decisoes'
              ? 'bg-[#07214E] text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ListChecks className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">4. Tarefas</span>
        </button>
      </div>

      {/* 3. Scrollable Section Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3 font-sans text-xs leading-relaxed">
        {/* =================================================================
            SECTION 1: TRANSCRIÇÃO E PERGUNTAS SOBRE A REUNIÃO
           ================================================================= */}
        {activeSection === 'transcricao' && (
          <div className="space-y-3">
            {/* Consent & Host Activation Card */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black text-[#07214E] uppercase tracking-wider">
                    Transcrição de Voz da Reunião
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Converte as intervenções de voz em texto atribuído a cada participante. Independente da gravação de vídeo da sessão.
                  </p>
                </div>
                <select
                  value={transcriptionLanguage}
                  onChange={(e) => onChangeTranscriptionLanguage?.(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-800"
                  aria-label="Idioma da transcrição"
                >
                  <option value="pt-MZ">Português (Moçambique)</option>
                  <option value="pt-PT">Português (Padrão)</option>
                  <option value="en">Inglês</option>
                </select>
              </div>

              {isHostOrModerator ? (
                <div className="space-y-2 pt-1 border-t border-slate-200">
                  <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={transcriptionConsentConfirmed}
                      onChange={(e) => onToggleTranscriptionConsent?.(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#EA580C] focus:ring-[#EA580C]"
                    />
                    <span>
                      Confirmo que todos os participantes foram informados e autorizam a transcrição de voz para elaboração do resumo e da acta.
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isTranscriptionActive ? (
                      <button
                        type="button"
                        disabled={!transcriptionConsentConfirmed}
                        onClick={onStartTranscription}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer ${
                          transcriptionConsentConfirmed
                            ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
                            : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <Mic className="w-3.5 h-3.5" />
                        <span>Iniciar Transcrição</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={onPauseResumeTranscription}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          {isTranscriptionPaused ? (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              <span>Retomar</span>
                            </>
                          ) : (
                            <>
                              <Pause className="w-3.5 h-3.5" />
                              <span>Pausar</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={onStopTranscription}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" />
                          <span>Parar Transcrição</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pt-1 border-t border-slate-200 text-[11px] text-slate-600 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#07214E] shrink-0" />
                  <span>
                    {isTranscriptionActive
                      ? 'O anfitrião ativou a transcrição de voz desta reunião.'
                      : 'Apenas o anfitrião da reunião pode iniciar a transcrição de voz.'}
                  </span>
                </div>
              )}
            </div>

            {/* Manual Note / Spoken Entry Form */}
            {onAddVoiceSegment && (
              <form onSubmit={handleAddManualTranscript} className="flex gap-1.5">
                <input
                  type="text"
                  value={manualVoiceNote}
                  onChange={(e) => setManualVoiceNote(e.target.value)}
                  placeholder="Adicionar intervenção ou apontamento à transcrição..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#EA580C]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#07214E] hover:bg-[#0D316E] text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Registar
                </button>
              </form>
            )}

            {/* Transcript Segments List with Manual Word Correction */}
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                <span className="text-[11px] font-black text-[#07214E] uppercase tracking-wider">
                  Falas Registadas ({transcriptSegments.length})
                </span>
                {highlightedSegmentId && (
                  <button
                    type="button"
                    onClick={() => setHighlightedSegmentId(null)}
                    className="text-[10.5px] font-bold text-[#EA580C] hover:underline cursor-pointer"
                  >
                    Limpar destaque
                  </button>
                )}
              </div>

              {transcriptSegments.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-slate-500 text-xs">
                  Nenhuma intervenção transcrita até ao momento. Quando a transcrição está ativa, as falas dos participantes surgem aqui com identificação do orador e hora.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {transcriptSegments.map((seg) => {
                    const isHighlighted = highlightedSegmentId === seg.id;
                    const isEditing = editingSegmentId === seg.id;
                    return (
                      <div
                        key={seg.id}
                        className={`rounded-xl p-2.5 border transition-colors ${
                          isHighlighted
                            ? 'bg-orange-50 border-[#EA580C] ring-2 ring-orange-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <div className="flex items-center gap-1.5 font-extrabold text-[#07214E]">
                            <span>{seg.speakerName}</span>
                            {seg.correctionStatus === 'corrected' && (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[9.5px] font-bold">
                                Corrigido
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-slate-500">
                            <span className="font-mono">
                              {seg.startTime && seg.endTime && seg.startTime !== seg.endTime
                                ? `${seg.startTime} – ${seg.endTime}`
                                : seg.timestamp}
                            </span>
                            {!isEditing && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSegmentId(seg.id);
                                  setEditingSegmentText(seg.text);
                                }}
                                title="Corrigir nome, valor ou termo"
                                className="text-[#EA580C] hover:underline flex items-center gap-0.5 font-bold cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Corrigir</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="mt-1.5 space-y-1.5">
                            <textarea
                              rows={2}
                              value={editingSegmentText}
                              onChange={(e) => setEditingSegmentText(e.target.value)}
                              className="w-full p-1.5 rounded border border-orange-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#EA580C]"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingSegmentId(null)}
                                className="px-2 py-0.5 text-[10.5px] text-slate-600 hover:text-slate-900"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveSegmentCorrection(seg)}
                                className="px-2.5 py-0.5 rounded bg-[#EA580C] text-white text-[10.5px] font-bold cursor-pointer"
                              >
                                Guardar Correção
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-800 mt-1 leading-snug">{seg.text}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Grounded Transcript Question Answering */}
            <div className="rounded-xl bg-slate-900 text-white p-3 space-y-2 border border-slate-700">
              <div className="flex items-center gap-1.5 text-orange-300 font-black text-[11px] uppercase tracking-wider">
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>Perguntas sobre a Reunião</span>
              </div>
              <p className="text-[11px] text-slate-300">
                Consulte o que foi dito, decidido ou atribuído com base exclusiva na transcrição.
              </p>

              <div className="flex flex-wrap gap-1">
                {[
                  'O que ficou decidido?',
                  'Quais são as minhas tarefas?',
                  'Que prazos foram combinados?',
                  'Que assuntos ficaram pendentes?',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAskQuestion(undefined, preset)}
                    className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-200 cursor-pointer transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form onSubmit={(e) => handleAskQuestion(e)} className="flex gap-1.5 pt-1">
                <input
                  type="text"
                  value={qaQuestion}
                  onChange={(e) => setQaQuestion(e.target.value)}
                  placeholder="Ex.: O que foi dito sobre o orçamento?"
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/20 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-orange-400"
                />
                <button
                  type="submit"
                  disabled={isAskingQa}
                  className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  {isAskingQa ? 'A consultar...' : 'Perguntar'}
                </button>
              </form>

              {qaHistory.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/15 max-h-44 overflow-y-auto">
                  {qaHistory.map((item, idx) => (
                    <div key={`${item.answeredAt}_${idx}`} className="rounded-lg bg-white/10 p-2 space-y-1">
                      <div className="text-[10.5px] font-bold text-orange-300">
                        Pergunta: {item.question}
                      </div>
                      <p className="text-xs text-slate-100">{item.answer}</p>
                      {item.references.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {item.references.map((ref, rIdx) => (
                            <button
                              key={`${ref.segmentId}_${rIdx}`}
                              type="button"
                              onClick={() => handleJumpToSegment(ref.segmentId)}
                              className="px-1.5 py-0.5 rounded bg-orange-500/20 border border-orange-400/40 text-[10px] text-orange-200 font-bold flex items-center gap-0.5 hover:bg-orange-500/30 cursor-pointer"
                            >
                              <span>
                                {ref.speakerName} ({ref.timestamp})
                              </span>
                              <ArrowUpRight className="w-2.5 h-2.5" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            SECTION 2: RESUMO INTELIGENTE DA REUNIÃO
           ================================================================= */}
        {activeSection === 'resumo' && (
          <div className="space-y-3">
            <div className="rounded-xl bg-gradient-to-br from-[#07214E] to-[#04122E] text-white p-3 space-y-2 border border-orange-400/50 shadow-md">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#FB923C] shrink-0" />
                  <span className="text-[11px] font-black uppercase tracking-wider text-orange-300">
                    Resumo Estruturado da Reunião
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onGenerateStructuredSummary) {
                      onGenerateStructuredSummary();
                    } else if (onGenerateSmartSummary) {
                      onGenerateSmartSummary();
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-[10.5px] font-extrabold transition-colors cursor-pointer"
                >
                  {structuredSummary ? 'Atualizar Resumo' : 'Gerar Resumo'}
                </button>
              </div>

              <p className="text-[11.5px] text-slate-200 leading-relaxed">
                {structuredSummary
                  ? `Gerado às ${structuredSummary.generatedAt} com base em ${structuredSummary.basedOnSegmentsCount} intervenção(ões) reais.`
                  : minute.smartSummary?.executiveSummary ||
                    'Gere o resumo para organizar automaticamente o objetivo, tópicos discutidos, decisões, acordos, pendências e próximos passos a partir da transcrição.'}
              </p>
            </div>

            {structuredSummary ? (
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10.5px] font-black text-[#07214E] uppercase">
                    1. Objetivo da Reunião
                  </div>
                  <p className="text-xs text-slate-800 mt-0.5">{structuredSummary.objective}</p>
                </div>

                {[
                  { title: '2. Principais Tópicos Discutidos', items: structuredSummary.mainTopics },
                  { title: '3. Informações Importantes Mencionadas', items: structuredSummary.importantInfo },
                  { title: '4. Decisões Tomadas', items: structuredSummary.decisions },
                  { title: '5. Acordos Estabelecidos', items: structuredSummary.agreements },
                  { title: '6. Questões Pendentes ou Sem Consenso', items: structuredSummary.unresolvedIssues },
                  { title: '7. Próximos Passos', items: structuredSummary.nextSteps },
                ].map((block) => (
                  <div key={block.title} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10.5px] font-black text-[#07214E] uppercase">
                      {block.title}
                    </div>
                    {block.items.length === 0 ? (
                      <p className="text-[11px] text-slate-500 italic mt-0.5">
                        Não identificado na transcrição até ao momento.
                      </p>
                    ) : (
                      <ul className="list-disc pl-4 mt-1 space-y-0.5 text-xs text-slate-800">
                        {block.items.map((it, i) => (
                          <li key={i}>{it}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}

                {structuredSummary.uncertainties.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300">
                    <div className="flex items-center gap-1 text-[10.5px] font-black text-amber-900 uppercase">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-700" />
                      <span>Pontos que Requerem Confirmação</span>
                    </div>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[11.5px] text-amber-900">
                      {structuredSummary.uncertainties.map((u, i) => (
                        <li key={i}>{u}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              minute.smartSummary && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-[11px] font-black text-[#07214E] uppercase">
                    Síntese Executiva
                  </div>
                  <p className="text-xs text-slate-800">{minute.smartSummary.executiveSummary}</p>
                  {minute.smartSummary.detectedValuesMt.length > 0 && (
                    <p className="text-[11px] font-bold text-emerald-700">
                      Valores mencionados: {minute.smartSummary.detectedValuesMt.join(' • ')}
                    </p>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* =================================================================
            SECTION 3: ACTA DA REUNIÃO (6 MODELOS + 12 CAMPOS FORMAIS)
           ================================================================= */}
        {activeSection === 'acta' && (
          <div className="space-y-3">
            {/* Template Selector & Draft/Approval Bar */}
            <div className="p-2.5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-black text-[#07214E] uppercase">
                  Modelo de Acta:
                </label>
                {canEditMinutes && (
                  <button
                    type="button"
                    onClick={handleToggleMinuteApproval}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold flex items-center gap-1 cursor-pointer ${
                      currentMinuteStatus === 'approved'
                        ? 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                        : 'bg-emerald-600 text-white hover:bg-emerald-500'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {currentMinuteStatus === 'approved'
                        ? 'Reabrir como Rascunho'
                        : 'Aprovar Acta Oficial'}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-1.5">
                <select
                  value={selectedTemplateId}
                  onChange={(e) => {
                    const nextTpl = e.target.value as MeetingMinutesTemplateId;
                    const tplMeta = getMeetingMinutesTemplateById(nextTpl);
                    onUpdateMinute({
                      ...minute,
                      templateId: nextTpl,
                      minuteStatus: 'draft',
                      agendaObjective: minute.agendaObjective || tplMeta.defaultObjectivePrompt,
                      closingFormula: tplMeta.defaultClosingFormula,
                    });
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                >
                  {MEETING_MINUTES_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.label}
                    </option>
                  ))}
                </select>

                {onGenerateFormalMinutesWithTemplate && (
                  <button
                    type="button"
                    onClick={() => onGenerateFormalMinutesWithTemplate(selectedTemplateId)}
                    className="px-3 py-1.5 rounded-lg bg-[#07214E] hover:bg-[#0D316E] text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                  >
                    Preencher pela Transcrição
                  </button>
                )}
              </div>
              <p className="text-[10.5px] text-slate-600">
                {getMeetingMinutesTemplateById(selectedTemplateId).description}
              </p>
            </div>

            {/* Document Header & Number */}
            <div className="border-b border-slate-200 pb-2 text-center">
              <div className="text-[16px] font-black tracking-tight text-[#07214E]">
                ACTA N.º {minute.actaNumber || '01'} /{minute.year || 2026}
              </div>
              <div className="text-[11px] font-bold text-[#EA580C] uppercase tracking-wider mt-0.5">
                ACTA DA REUNIÃO DE {minute.title || '____________________'}
              </div>
            </div>

            {/* 1–6: DADOS GERAIS DA REUNIÃO */}
            <div className="space-y-2">
              <div className="text-[11px] font-black text-[#07214E] uppercase tracking-wider border-b border-slate-200 pb-0.5">
                DADOS DA REUNIÃO
              </div>
              <div className="space-y-1.5 text-[11.5px] text-slate-700">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    1. Título da Reunião:
                  </label>
                  <input
                    type="text"
                    value={minute.title}
                    onChange={(e) => onUpdateMinute({ ...minute, title: e.target.value })}
                    placeholder="Indique o tema da reunião"
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      2. Data e Hora (Início / Fim):
                    </label>
                    <div className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700 font-medium">
                      {minute.date} • {minute.startTime} – {minute.endTime}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      3. Duração e Modalidade / Local:
                    </label>
                    <input
                      type="text"
                      value={minute.location}
                      onChange={(e) => onUpdateMinute({ ...minute, location: e.target.value })}
                      placeholder="Cidade ou Sala Virtual"
                      className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 7. PARTICIPANTES PRESENTES */}
            <div className="space-y-1">
              <div className="text-[11px] font-black text-[#07214E] uppercase tracking-wider border-b border-slate-200 pb-0.5">
                PARTICIPANTES PRESENTES
              </div>
              <p className="text-[11px] text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-200">
                {(minute.presentParticipants && minute.presentParticipants.length > 0
                  ? minute.presentParticipants
                  : presentParticipantsList.length > 0
                    ? presentParticipantsList
                    : [minute.moderatorName, minute.secretaryName].filter(Boolean)
                ).join(' • ') || 'Participantes registados na lista de presença da sala.'}
              </p>
            </div>

            {/* 8. PAUTA / OBJECTIVO EDITÁVEL */}
            <div className="space-y-1">
              <div className="text-[11px] font-black text-[#07214E] uppercase tracking-wider border-b border-slate-200 pb-0.5">
                PAUTA / OBJECTIVO
              </div>
              <textarea
                rows={2}
                value={minute.agendaObjective}
                onChange={(e) => onUpdateMinute({ ...minute, agendaObjective: e.target.value })}
                placeholder="Descreva a ordem de trabalhos e objetivo principal..."
                className="w-full p-2 rounded-lg border border-slate-300 text-[11.5px] text-slate-800 leading-relaxed focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            {/* 9. SÍNTESE DAS DISCUSSÕES POR TEMA */}
            <div className="space-y-1">
              <div className="text-[11px] font-black text-[#07214E] uppercase tracking-wider border-b border-slate-200 pb-0.5">
                SÍNTESE DAS DISCUSSÕES
              </div>
              <textarea
                rows={3}
                value={
                  minute.discussionByTopic ??
                  (transcriptSegments.length > 0
                    ? transcriptSegments
                        .map((s) => `[${s.timestamp}] ${s.speakerName}: ${s.text}`)
                        .join('\n')
                    : '')
                }
                onChange={(e) => onUpdateMinute({ ...minute, discussionByTopic: e.target.value })}
                placeholder="Síntese dos temas abordados pelos intervenientes..."
                className="w-full p-2 rounded-lg border border-slate-300 text-[11.5px] text-slate-800 leading-relaxed focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            {/* 10. DECISÕES */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-0.5">
                <span className="text-[11px] font-black text-[#07214E] uppercase tracking-wider">
                  DECISÕES ({minute.decisions.length})
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingDecision(true)}
                  className="text-[10.5px] font-bold text-[#EA580C] hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Adicionar</span>
                </button>
              </div>

              {isAddingDecision && (
                <form
                  onSubmit={handleAddDecision}
                  className="bg-orange-50/60 p-2 rounded-lg border border-orange-200 space-y-1.5"
                >
                  <input
                    type="text"
                    value={newDecisionText}
                    onChange={(e) => setNewDecisionText(e.target.value)}
                    placeholder="Ex: Aprovar cronograma de execução..."
                    className="w-full text-xs p-1.5 rounded border border-slate-300 focus:ring-1 focus:ring-orange-500 focus:outline-hidden"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsAddingDecision(false)}
                      className="px-2 py-0.5 text-[10px] text-slate-600 hover:text-slate-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-2.5 py-0.5 text-[10px] bg-[#EA580C] text-white font-bold rounded"
                    >
                      Salvar
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-1.5">
                {minute.decisions.length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic py-2 text-center bg-slate-50 rounded-lg border border-slate-200/70">
                    Nenhuma decisão registada ainda. Adicione manualmente ou extraia da transcrição.
                  </p>
                ) : (
                  minute.decisions.map((dec) => (
                    <div
                      key={dec.id}
                      className="flex items-start justify-between gap-1.5 text-[11.5px] text-slate-800 leading-tight group bg-slate-50/80 p-1.5 rounded-lg border border-slate-100"
                    >
                      <div className="flex items-start gap-1.5 min-w-0">
                        <span className="text-emerald-600 font-black mt-0.5">✓</span>
                        <div className="min-w-0">
                          <span className="block break-words">{dec.text}</span>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[9.5px] text-slate-500">
                            {dec.source === 'chat' && (
                              <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-blue-50 text-blue-700 font-bold">
                                <MessageSquare className="w-2.5 h-2.5" />
                                Chat
                              </span>
                            )}
                            {dec.source === 'voice_ai' && (
                              <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-orange-50 text-orange-700 font-bold">
                                <Mic className="w-2.5 h-2.5" />
                                Voz
                              </span>
                            )}
                            {dec.authorName && <span>• {dec.authorName}</span>}
                            <span>• {dec.timestamp}</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveDecision(dec.id)}
                        title="Remover decisão"
                        className="opacity-60 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-opacity shrink-0 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* 11 & 12: ENCERRAMENTO E INTERVENIENTES / ASSINATURAS */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="text-[11px] font-black text-[#07214E] uppercase tracking-wider">
                INTERVENIENTES / ASSINATURAS
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    Moderador / Responsável:
                  </label>
                  <input
                    type="text"
                    value={minute.moderatorName}
                    onChange={(e) => onUpdateMinute({ ...minute, moderatorName: e.target.value })}
                    placeholder="Nome do Moderador"
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    Secretário(a) / 2.ª Parte:
                  </label>
                  <input
                    type="text"
                    value={minute.secretaryName}
                    onChange={(e) => onUpdateMinute({ ...minute, secretaryName: e.target.value })}
                    placeholder="Nome do 2.º Interveniente"
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                  Fórmula de Encerramento e Aprovação:
                </label>
                <textarea
                  rows={2}
                  value={minute.closingFormula}
                  onChange={(e) => onUpdateMinute({ ...minute, closingFormula: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 text-[11px] text-slate-700 focus:outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>
          </div>
        )}

        {/* =================================================================
            SECTION 4: TAREFAS E DECISÕES RASTREÁVEIS
           ================================================================= */}
        {activeSection === 'tarefas_decisoes' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <div>
                <h4 className="text-xs font-black text-[#07214E] uppercase">
                  Decisões Rastreáveis e Tarefas
                </h4>
                <p className="text-[10.5px] text-slate-600">
                  Cada decisão e tarefa está ligada ao participante, hora e excerto da transcrição.
                </p>
              </div>
              {onExtractDecisionsAndTasks && (
                <button
                  type="button"
                  onClick={onExtractDecisionsAndTasks}
                  className="px-2.5 py-1 rounded-lg bg-[#07214E] hover:bg-[#0D316E] text-white text-[10.5px] font-extrabold cursor-pointer"
                >
                  Extrair da Transcrição
                </button>
              )}
            </div>

            {/* A. Decisões Confirmadas vs Propostas vs Questões Pendentes */}
            <div className="space-y-2">
              <div className="text-[11px] font-black text-emerald-800 uppercase border-b border-emerald-200 pb-0.5">
                Decisões Confirmadas ({confirmedDecisionsList.length})
              </div>
              {confirmedDecisionsList.length === 0 ? (
                <p className="text-[11px] text-slate-500 italic">
                  Nenhuma decisão confirmada a partir da transcrição até ao momento.
                </p>
              ) : (
                confirmedDecisionsList.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1"
                  >
                    <p className="text-xs font-bold text-slate-900">{item.text}</p>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-slate-600">
                      <span>
                        Orador: <strong>{item.speakerName}</strong> • {item.timestamp}
                      </span>
                      {item.segmentId && (
                        <button
                          type="button"
                          onClick={() => handleJumpToSegment(item.segmentId)}
                          className="text-[#EA580C] font-extrabold hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>Ver na transcrição</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}

              {/* Propostas em Análise */}
              {proposalsList.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-black text-amber-800 uppercase border-b border-amber-200 pb-0.5">
                    Propostas em Análise ({proposalsList.length})
                  </div>
                  {proposalsList.map((prop) => (
                    <div
                      key={prop.id}
                      className="p-2 rounded-xl bg-amber-50 border border-amber-200 space-y-1"
                    >
                      <p className="text-xs text-slate-800">{prop.text}</p>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-600">
                        <span>
                          Proposto por <strong>{prop.speakerName}</strong> às {prop.timestamp}
                        </span>
                        <div className="flex items-center gap-2">
                          {prop.segmentId && (
                            <button
                              type="button"
                              onClick={() => handleJumpToSegment(prop.segmentId)}
                              className="text-[#07214E] font-bold hover:underline cursor-pointer"
                            >
                              Ver fala
                            </button>
                          )}
                          {canEditMinutes && (
                            <button
                              type="button"
                              onClick={() => handlePromoteProposalToConfirmed(prop.id)}
                              className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                            >
                              Confirmar Decisão
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Questões Pendentes */}
              {pendingQuestionsList.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-black text-slate-700 uppercase border-b border-slate-200 pb-0.5">
                    Questões Pendentes ({pendingQuestionsList.length})
                  </div>
                  {pendingQuestionsList.map((qItem) => (
                    <div
                      key={qItem.id}
                      className="p-2 rounded-xl bg-slate-100 border border-slate-200 space-y-1"
                    >
                      <p className="text-xs text-slate-800">{qItem.text}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-600">
                        <span>
                          {qItem.speakerName} • {qItem.timestamp}
                        </span>
                        {qItem.segmentId && (
                          <button
                            type="button"
                            onClick={() => handleJumpToSegment(qItem.segmentId)}
                            className="text-[#EA580C] font-bold hover:underline cursor-pointer"
                          >
                            Ver na transcrição
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* B. Tarefas Atribuídas (Action Items) */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-[#07214E] uppercase">
                  Tarefas Atribuídas ({actionItems.length})
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingTask((prev) => !prev)}
                  className="text-[10.5px] font-bold text-[#EA580C] hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Nova Tarefa</span>
                </button>
              </div>

              {isAddingTask && (
                <form
                  onSubmit={handleAddActionItem}
                  className="p-2.5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-2"
                >
                  <input
                    type="text"
                    value={newTaskDesc}
                    onChange={(e) => setNewTaskDesc(e.target.value)}
                    placeholder="Descrição da tarefa..."
                    className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={newTaskResponsible}
                      onChange={(e) => setNewTaskResponsible(e.target.value)}
                      placeholder="Participante responsável"
                      className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={newTaskDeadline}
                      onChange={(e) => setNewTaskDeadline(e.target.value)}
                      placeholder="Prazo (apenas se acordado)"
                      className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsAddingTask(false)}
                      className="px-2 py-1 text-[10.5px] text-slate-600"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 rounded bg-[#EA580C] text-white text-[10.5px] font-bold cursor-pointer"
                    >
                      Registar Tarefa
                    </button>
                  </div>
                </form>
              )}

              {actionItems.length === 0 ? (
                <p className="text-[11px] text-slate-500 italic py-2 text-center bg-slate-50 rounded-lg border border-slate-200">
                  Nenhuma tarefa registada. Extraia da transcrição ou registe uma nova tarefa.
                </p>
              ) : (
                <div className="space-y-2">
                  {actionItems.map((task) => {
                    const isEditingThis = editingTaskId === task.id;
                    return (
                      <div
                        key={task.id}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                      >
                        {isEditingThis ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editTaskDesc}
                              onChange={(e) => setEditTaskDesc(e.target.value)}
                              className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                            />
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={editTaskResp}
                                onChange={(e) => setEditTaskResp(e.target.value)}
                                placeholder="Responsável"
                                className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                              />
                              <input
                                type="text"
                                value={editTaskDeadline}
                                onChange={(e) => setEditTaskDeadline(e.target.value)}
                                placeholder="Prazo"
                                className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                              />
                            </div>
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                className="px-2 py-0.5 text-[10px] text-slate-600"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveTaskEdit(task.id)}
                                className="px-2.5 py-0.5 rounded bg-[#EA580C] text-white text-[10px] font-bold cursor-pointer"
                              >
                                Guardar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900">{task.description}</p>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTaskId(task.id);
                                  setEditTaskDesc(task.description);
                                  setEditTaskResp(task.responsibleName);
                                  setEditTaskDeadline(task.deadline);
                                }}
                                className="text-[10px] font-bold text-slate-500 hover:text-[#EA580C] shrink-0 cursor-pointer"
                              >
                                Editar
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-slate-700">
                              <span className="inline-flex items-center gap-1">
                                <UserCheck className="w-3 h-3 text-[#07214E]" />
                                <strong>{task.responsibleName}</strong>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[#EA580C]" />
                                <span>
                                  Prazo: {task.deadline ? task.deadline : 'Não especificado na fala'}
                                </span>
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-200/80">
                              <select
                                value={task.status}
                                onChange={(e) =>
                                  handleUpdateTaskStatus(
                                    task.id,
                                    e.target.value as MeetingActionItemStatus
                                  )
                                }
                                className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${
                                  ACTION_STATUS_BADGE_CLASSES[task.status]
                                }`}
                              >
                                {(
                                  Object.keys(ACTION_STATUS_LABELS) as MeetingActionItemStatus[]
                                ).map((st) => (
                                  <option key={st} value={st}>
                                    {ACTION_STATUS_LABELS[st]}
                                  </option>
                                ))}
                              </select>

                              {task.sourceSegmentId && (
                                <button
                                  type="button"
                                  onClick={() => handleJumpToSegment(task.sourceSegmentId)}
                                  className="text-[10px] font-bold text-[#EA580C] hover:underline flex items-center gap-0.5 cursor-pointer"
                                >
                                  <span>Origem ({task.sourceTimestamp})</span>
                                  <ArrowUpRight className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* C. Connect Confirmed Decisions to Draft Service Agreement */}
            {(onPrefillContractFromDecisions || onOpenContractModal) && (
              <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                <div className="text-[11px] text-slate-700">
                  <strong className="text-[#07214E] block">
                    Minuta de Acordo de Prestação de Serviços
                  </strong>
                  <span>
                    Pré-preenche o rascunho do acordo com as decisões confirmadas (sujeito a revisão e confirmação humana).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onPrefillContractFromDecisions || onOpenContractModal}
                  className="px-2.5 py-1.5 rounded-lg bg-[#07214E] hover:bg-[#0D316E] text-white text-[10.5px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Handshake className="w-3.5 h-3.5" />
                  <span>Rever Acordo</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Action Footer: Export PDF Acta Button (-1 Credit) */}
      <div className="p-2.5 bg-slate-50 border-t border-slate-200 shrink-0 flex flex-col gap-1.5 font-sans">
        {isCopied && (
          <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
            <FileCheck className="w-3.5 h-3.5" />
            Copiado para a área de transferência!
          </span>
        )}

        <button
          type="button"
          onClick={onExportActaPdf}
          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#FB923C] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Exportar PDF da Acta (-1 Crédito)</span>
        </button>
      </div>
    </aside>
  );
};
