import React, { useState } from 'react';
import {
  CheckSquare,
  Printer,
  Download,
  Plus,
  X,
  FileCheck,
  Share2,
  Sparkles,
  Mic,
  MessageSquare,
  Coins,
  Handshake,
} from 'lucide-react';
import {
  MeetingMinuteData,
  MeetingDecision,
  MeetingTranscriptSegment,
} from '../../types/meeting';

interface MeetingMinutesPanelProps {
  minute: MeetingMinuteData;
  transcriptSegments?: MeetingTranscriptSegment[];
  currentCredits?: number;
  onUpdateMinute: (updated: MeetingMinuteData) => void;
  onGenerateSmartSummary?: () => void;
  onExportActaPdf?: () => void;
  onOpenContractModal?: () => void;
  onAddVoiceSegment?: (text: string) => void;
  onClose?: () => void;
}

export const MeetingMinutesPanel: React.FC<MeetingMinutesPanelProps> = ({
  minute,
  transcriptSegments = [],
  currentCredits = 0,
  onUpdateMinute,
  onGenerateSmartSummary,
  onExportActaPdf,
  onOpenContractModal,
  onAddVoiceSegment,
  onClose,
}) => {
  const [newDecisionText, setNewDecisionText] = useState('');
  const [isAddingDecision, setIsAddingDecision] = useState(false);
  const [manualVoiceNote, setManualVoiceNote] = useState('');
  const [showVoiceHistory, setShowVoiceHistory] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const handleAddDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDecisionText.trim()) return;

    const newDec: MeetingDecision = {
      id: `dec_${Date.now()}`,
      text: newDecisionText.trim(),
      category: 'Deliberação Manual',
      timestamp: new Date().toLocaleTimeString('pt-MZ', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      source: 'manual',
      authorName: minute.moderatorName,
    };

    onUpdateMinute({
      ...minute,
      decisions: [...minute.decisions, newDec],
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

  const handleCopySummary = () => {
    const smartBlock = minute.smartSummary
      ? `\n*Resumo Inteligente:* ${minute.smartSummary.executiveSummary}\n*Valores Identificados:* ${minute.smartSummary.detectedValuesMt.join(', ')}\n`
      : '';
    const summaryText = `*MOZFÁCIL MEETING - RESUMO DA ACTA N.º ${minute.actaNumber}/${minute.year}*\n\n*Título:* ${minute.title}\n*Data:* ${minute.date} às ${minute.startTime}\n*Local:* ${minute.location}${smartBlock}\n*Decisões Tomadas:*\n${minute.decisions.map((d, i) => `${i + 1}. ${d.text}`).join('\n')}\n\n*Moderador:* ${minute.moderatorName}\n*Secretária:* ${minute.secretaryName}\n\nDocumento oficial gerado na plataforma MozFácil.`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(summaryText).then(() => {
        setIsCopied(true);
      });
    }
  };

  return (
    <aside
      aria-label="Painel de Acta da Reunião e Resumo Inteligente"
      className="w-full h-full bg-white rounded-2xl border-2 border-orange-200/80 shadow-2xl flex flex-col justify-between overflow-hidden text-slate-900 select-text"
    >
      {/* 1. Header Bar */}
      <div className="bg-gradient-to-r from-orange-50 to-white px-3.5 py-2.5 border-b border-orange-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-xs">
            <CheckSquare className="w-4 h-4 stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-black text-[#07214E] leading-tight truncate">
              Acta da Reunião
            </h3>
            <span className="text-[10.5px] text-slate-600 font-bold flex items-center gap-1">
              <Coins className="w-3 h-3 text-[#EA580C]" />
              <span>Saldo: {currentCredits} {currentCredits === 1 ? 'crédito' : 'créditos'}</span>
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
              aria-label="Fechar painel da Acta"
              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer lg:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Scrollable Document Area */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3 font-serif text-[13px] leading-relaxed">
        {/* Document Header & Number */}
        <div className="border-b border-slate-200 pb-2 text-center">
          <div className="text-[17px] font-black tracking-tight text-[#07214E] font-sans">
            ACTA N.º {minute.actaNumber || '_____'} /{minute.year || 2026}
          </div>
          <div className="text-[11px] font-bold text-[#EA580C] uppercase tracking-wider font-sans mt-0.5">
            ACTA DA REUNIÃO DE {minute.title || '____________________'}
          </div>
        </div>

        {/* INTELLIGENT SUMMARY CARD (Voz + Chat -> Acta) */}
        <div className="rounded-xl bg-gradient-to-br from-[#07214E] to-[#04122E] text-white p-3 font-sans space-y-2 border border-orange-400/50 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#FB923C] shrink-0" />
              <span className="text-[11px] font-black uppercase tracking-wider text-orange-300">
                Resumo Inteligente (Voz &amp; Chat)
              </span>
            </div>
            {onGenerateSmartSummary && (
              <button
                type="button"
                onClick={onGenerateSmartSummary}
                className="px-2 py-0.5 rounded-md bg-[#EA580C] hover:bg-[#C2410C] text-white text-[10px] font-extrabold transition-colors cursor-pointer"
              >
                Gerar (-1 Créd.)
              </button>
            )}
          </div>

          <p className="text-[11.5px] text-slate-100 leading-relaxed text-justify">
            {minute.smartSummary?.executiveSummary ||
              'Clique em "Gerar (-1 Créd.)" para converter automaticamente as falas da reunião e comentários do chat em deliberações oficiais da Acta.'}
          </p>

          {minute.smartSummary && (
            <div className="pt-1 border-t border-white/15 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
              <div className="flex items-center gap-1 text-emerald-300 font-bold">
                <Coins className="w-3 h-3" />
                <span>Valores: {minute.smartSummary.detectedValuesMt.join(' • ')}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowVoiceHistory((prev) => !prev)}
                className="text-sky-300 hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <Mic className="w-3 h-3" />
                <span>
                  {showVoiceHistory
                    ? 'Ocultar Transcrições'
                    : `Ver Transcrições (${transcriptSegments.length})`}
                </span>
              </button>
            </div>
          )}

          {showVoiceHistory && (
            <div className="pt-2 border-t border-white/15 space-y-1.5">
              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                {transcriptSegments.map((seg) => (
                  <div
                    key={seg.id}
                    className="bg-white/10 rounded-lg p-1.5 text-[10.5px] text-slate-200"
                  >
                    <div className="flex justify-between font-bold text-orange-300 text-[9.5px]">
                      <span>{seg.speakerName}</span>
                      <span>{seg.timestamp}</span>
                    </div>
                    <p className="leading-snug">{seg.text}</p>
                  </div>
                ))}
              </div>

              {onAddVoiceSegment && (
                <form onSubmit={handleAddManualTranscript} className="flex gap-1 pt-1">
                  <input
                    type="text"
                    value={manualVoiceNote}
                    onChange={(e) => setManualVoiceNote(e.target.value)}
                    placeholder="Registar nota falada para o resumo..."
                    className="flex-1 px-2 py-1 rounded bg-black/40 border border-white/20 text-[10.5px] text-white placeholder-slate-400 focus:outline-none focus:border-orange-400"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                  >
                    + Voz
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* INFORMAÇÕES GERAIS EDITÁVEIS */}
        <div className="space-y-2 font-sans">
          <div className="text-[11px] font-black text-[#07214E] uppercase tracking-wider border-b border-slate-200 pb-0.5">
            DADOS DA REUNIÃO
          </div>
          <div className="space-y-1.5 text-[11.5px] text-slate-700">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                Título da Reunião:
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
                  Local / Cidade:
                </label>
                <input
                  type="text"
                  value={minute.location}
                  onChange={(e) => onUpdateMinute({ ...minute, location: e.target.value })}
                  placeholder="Cidade ou Sala"
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                  Data &amp; Hora:
                </label>
                <div className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700 font-medium">
                  {minute.date} • {minute.startTime}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* PAUTA / OBJECTIVO EDITÁVEL */}
        <div className="space-y-1 font-sans">
          <div className="text-[11px] font-black text-[#07214E] uppercase tracking-wider border-b border-slate-200 pb-0.5">
            PAUTA / OBJECTIVO
          </div>
          <textarea
            rows={2}
            value={minute.agendaObjective}
            onChange={(e) => onUpdateMinute({ ...minute, agendaObjective: e.target.value })}
            placeholder="Descreva o objetivo principal desta reunião..."
            className="w-full p-2 rounded-lg border border-slate-300 text-[11.5px] text-slate-800 leading-relaxed focus:outline-none focus:border-[#EA580C]"
          />
        </div>

        {/* DECISÕES */}
        <div className="space-y-1.5 font-sans">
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
            <form onSubmit={handleAddDecision} className="bg-orange-50/60 p-2 rounded-lg border border-orange-200 space-y-1.5">
              <input
                type="text"
                value={newDecisionText}
                onChange={(e) => setNewDecisionText(e.target.value)}
                placeholder="Ex: Aprovar cronograma de pagamentos..."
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
                Nenhuma decisão registada ainda. Adicione manualmente ou fixe comentários do chat.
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

        {/* RESPONSÁVEIS PELA ACTA */}
        <div className="pt-2 border-t border-slate-200 font-sans space-y-2">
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
        </div>
      </div>

      {/* 3. Action Footer: Single Clean Export PDF Acta Button (-1 Credit) */}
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
