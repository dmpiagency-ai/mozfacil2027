import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Send,
  Pin,
  CheckCircle2,
  ThumbsUp,
  Sparkles,
  Filter,
  HelpCircle,
  Briefcase,
  CheckSquare,
  X,
} from 'lucide-react';
import {
  MeetingChatMessage,
  MeetingChatCategory,
} from '../../types/meeting';

interface MeetingChatPanelProps {
  roomCode: string;
  messages: MeetingChatMessage[];
  currentUserName: string;
  currentUserRole: 'moderator' | 'secretary' | 'participant';
  currentUserLocation: string;
  onSendMessage: (text: string, category: MeetingChatCategory) => void;
  onPinMessageToMinutes: (message: MeetingChatMessage) => void;
  onLikeMessage: (messageId: string) => void;
  onTriggerSmartSummary: () => void;
  onClose?: () => void;
}

const CATEGORY_META: Record<
  MeetingChatCategory,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  geral: {
    label: 'Comentário',
    badgeClass: 'bg-slate-800 text-slate-200 border-slate-600',
    icon: <MessageSquare className="w-3 h-3 text-blue-300" />,
  },
  proposta: {
    label: 'Proposta MT',
    badgeClass: 'bg-orange-950/80 text-orange-300 border-orange-500/50',
    icon: <Briefcase className="w-3 h-3 text-orange-400" />,
  },
  duvida: {
    label: 'Dúvida',
    badgeClass: 'bg-sky-950/80 text-sky-300 border-sky-500/50',
    icon: <HelpCircle className="w-3 h-3 text-sky-400" />,
  },
  decisao: {
    label: 'Decisão',
    badgeClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50',
    icon: <CheckSquare className="w-3 h-3 text-emerald-400" />,
  },
};

export const MeetingChatPanel: React.FC<MeetingChatPanelProps> = ({
  roomCode,
  messages,
  currentUserName,
  onSendMessage,
  onPinMessageToMinutes,
  onLikeMessage,
  onTriggerSmartSummary,
  onClose,
}) => {
  const [inputText, setInputText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<MeetingChatCategory>('geral');
  const [activeFilter, setActiveFilter] = useState<'all' | 'proposta' | 'decisao' | 'pinned'>('all');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const filteredMessages = messages.filter((m) => {
    if (activeFilter === 'proposta') return m.category === 'proposta';
    if (activeFilter === 'decisao') return m.category === 'decisao';
    if (activeFilter === 'pinned') return m.pinnedToMinutes;
    return true;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onSendMessage(trimmed, selectedCategory);
    setInputText('');
  };

  return (
    <aside
      aria-label="Área de Chat e Comentários da Reunião"
      className="w-full h-full bg-[#04122C] rounded-2xl border-2 border-[#1E3A6E] shadow-2xl flex flex-col justify-between overflow-hidden text-white select-text"
    >
      {/* 1. Top Header */}
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#020A1B] via-[#071D46] to-[#020A1B] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-xs">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs sm:text-sm font-black text-white leading-tight truncate">
                Chat &amp; Comentários
              </h3>
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black font-mono">
                {messages.length}
              </span>
            </div>
            <span className="text-[10px] text-blue-200 font-medium block truncate">
              Sincronizado com a Acta da Reunião
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTriggerSmartSummary}
            title="Converter chat e voz em decisões da Acta"
            className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#C2410C] hover:from-orange-500 hover:to-orange-600 text-white text-[10px] font-black flex items-center gap-1 shadow-xs cursor-pointer transition-all active:scale-95"
          >
            <Sparkles className="w-3 h-3" />
            <span>Resumo ➔ Acta</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Chat"
              className="p-1 rounded-lg hover:bg-white/10 text-slate-300 transition-colors cursor-pointer lg:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Quick Filter Bar */}
      <div className="px-3 py-1.5 bg-[#020B1E] border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        <Filter className="w-3 h-3 text-slate-400 shrink-0 mr-0.5" />
        {(
          [
            { id: 'all', label: `Todos (${messages.length})` },
            {
              id: 'proposta',
              label: `Propostas (${messages.filter((m) => m.category === 'proposta').length})`,
            },
            {
              id: 'decisao',
              label: `Decisões (${messages.filter((m) => m.category === 'decisao').length})`,
            },
            {
              id: 'pinned',
              label: `Na Acta (${messages.filter((m) => m.pinnedToMinutes).length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveFilter(tab.id)}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap transition-all cursor-pointer ${
              activeFilter === tab.id
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'bg-white/5 text-slate-300 hover:bg-white/15'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3. Messages Stream */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
        {filteredMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-2">
            <MessageSquare className="w-8 h-8 text-slate-600" />
            <p className="text-xs font-bold text-slate-300">
              Nenhum comentário nesta categoria ainda.
            </p>
            <p className="text-[11px] text-slate-400 max-w-xs">
              Envie propostas de valor (MT), dúvidas ou acordos abaixo. Qualquer comentário pode ser fixado diretamente na Acta Oficial.
            </p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const meta = CATEGORY_META[msg.category] || CATEGORY_META.geral;
            const isOwn = msg.senderName === currentUserName;

            return (
              <div
                key={msg.id}
                className={`rounded-xl p-2.5 border transition-all space-y-1.5 ${
                  msg.pinnedToMinutes
                    ? 'bg-emerald-950/30 border-emerald-500/50 shadow-sm'
                    : isOwn
                      ? 'bg-[#092352] border-orange-500/40'
                      : 'bg-[#071A3E] border-white/10'
                }`}
              >
                {/* Top Metadata Row */}
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-black text-white truncate">
                      {msg.senderName}
                    </span>
                    <span className="text-[9px] text-slate-400 font-semibold">
                      • {msg.senderLocation}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-1.5 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wider flex items-center gap-1 ${meta.badgeClass}`}
                    >
                      {meta.icon}
                      <span>{meta.label}</span>
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">{msg.timestamp}</span>
                  </div>
                </div>

                {/* Comment Body */}
                <p className="text-xs text-slate-100 leading-relaxed break-words">{msg.text}</p>

                {/* Bottom Actions: Like + Pin to Acta */}
                <div className="pt-1 flex items-center justify-between gap-2 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => onLikeMessage(msg.id)}
                    className="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-[10px] font-bold text-slate-300 flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ThumbsUp className="w-3 h-3 text-orange-400" />
                    <span>Concordar ({msg.likes})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPinMessageToMinutes(msg)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold flex items-center gap-1 transition-all cursor-pointer ${
                      msg.pinnedToMinutes
                        ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-300'
                        : 'bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/40 text-orange-300'
                    }`}
                  >
                    {msg.pinnedToMinutes ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span>Registado na Acta</span>
                      </>
                    ) : (
                      <>
                        <Pin className="w-3 h-3 text-orange-400" />
                        <span>+ Fixar na Acta</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* 4. Composer Form */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 bg-[#020A1B] border-t border-white/15 space-y-2 shrink-0"
      >
        {/* Category Selector Chips */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-bold text-slate-400 mr-1 shrink-0">Tipo:</span>
          {(['geral', 'proposta', 'duvida', 'decisao'] as MeetingChatCategory[]).map((cat) => {
            const meta = CATEGORY_META[cat];
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-black flex items-center gap-1 border transition-all cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-[#EA580C] border-orange-300 text-white shadow-xs'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {meta.icon}
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* Input + Send Button */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              selectedCategory === 'proposta'
                ? 'Escreva a sua proposta ou valor em MT...'
                : selectedCategory === 'decisao'
                  ? 'Escreva a decisão para constar na Acta...'
                  : 'Escreva um comentário ou mensagem...'
            }
            className="flex-1 h-9 px-3 rounded-xl bg-[#071A3E] border border-white/20 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#EA580C]"
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            aria-label="Enviar comentário"
            className="h-9 px-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-40 text-white text-xs font-black flex items-center gap-1 transition-all cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Enviar</span>
          </button>
        </div>
      </form>
    </aside>
  );
};
