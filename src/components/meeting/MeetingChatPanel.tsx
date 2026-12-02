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
  Copy,
  Trash2,
  Share2,
  Forward,
  Tag,
  MoreVertical,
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
  onDeleteMessage?: (messageId: string) => void;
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
  onDeleteMessage,
  onTriggerSmartSummary,
  onClose,
}) => {
  const [inputText, setInputText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<MeetingChatCategory>('geral');
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'proposta' | 'decisao' | 'pinned'>('all');
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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
    setShowCategoryPicker(false);
    setSelectedMessageId(null);
    setActionNotice(null);
  };

  const handleCopyMessage = async (msg: MeetingChatMessage) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(msg.text);
      }
      setActionNotice('Mensagem copiada.');
    } catch {
      setActionNotice('Texto pronto para copiar.');
    }
    setSelectedMessageId(null);
  };

  const handleShareMessage = async (msg: MeetingChatMessage) => {
    const shareText = `[Sala ${roomCode}] ${msg.senderName}: ${msg.text}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `MozFácil Meeting · ${roomCode}`,
          text: shareText,
        });
        setActionNotice('Mensagem partilhada.');
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        setActionNotice('Copiada para partilhar.');
      }
    } catch {
      // Utilizador cancelou partilha nativa
    }
    setSelectedMessageId(null);
  };

  const handleForwardMessage = (msg: MeetingChatMessage) => {
    setInputText(`Encaminhada (${msg.senderName}): ${msg.text}`);
    setSelectedMessageId(null);
    setShowCategoryPicker(false);
    setActionNotice(null);
    inputRef.current?.focus();
  };

  const handleDelete = (messageId: string) => {
    onDeleteMessage?.(messageId);
    setSelectedMessageId(null);
    setActionNotice('Mensagem apagada.');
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

      {actionNotice && (
        <div className="px-3 py-1 bg-[#020A1B] border-b border-white/10 text-[10.5px] font-bold text-amber-300 flex items-center justify-between gap-2 shrink-0">
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            aria-label="Fechar aviso"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 3. Messages Stream */}
      <div
        onClick={() => setSelectedMessageId(null)}
        className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5"
      >
        {filteredMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-2">
            <MessageSquare className="w-8 h-8 text-slate-600" />
            <p className="text-xs font-bold text-slate-300">
              Nenhum comentário nesta categoria ainda.
            </p>
            <p className="text-[11px] text-slate-400 max-w-xs">
              Envie propostas de valor (MT), dúvidas ou acordos abaixo.
            </p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const meta = CATEGORY_META[msg.category] || CATEGORY_META.geral;
            const isOwn = msg.senderName === currentUserName;
            const isMenuOpen = selectedMessageId === msg.id;

            return (
              <div
                key={msg.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setActionNotice(null);
                  setShowCategoryPicker(false);
                  setSelectedMessageId((prev) => (prev === msg.id ? null : msg.id));
                }}
                className={`relative rounded-xl p-2.5 border transition-all space-y-1.5 cursor-pointer ${
                  msg.pinnedToMinutes
                    ? 'bg-emerald-950/30 border-emerald-500/50 shadow-sm'
                    : isOwn
                      ? 'bg-[#092352] border-orange-500/40'
                      : 'bg-[#071A3E] border-white/10'
                } ${isMenuOpen ? 'ring-2 ring-orange-400/60' : ''}`}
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
                    {msg.category !== 'geral' && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wider flex items-center gap-1 ${meta.badgeClass}`}
                      >
                        {meta.icon}
                        <span>{meta.label}</span>
                      </span>
                    )}
                    {msg.pinnedToMinutes && (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    )}
                    {msg.likes > 0 && (
                      <span className="text-[9.5px] font-bold text-orange-300 inline-flex items-center gap-0.5">
                        <ThumbsUp className="w-2.5 h-2.5" />
                        {msg.likes}
                      </span>
                    )}
                    <span className="text-[9px] font-mono text-slate-400">{msg.timestamp}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActionNotice(null);
                        setShowCategoryPicker(false);
                        setSelectedMessageId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      aria-label="Opções da mensagem"
                      className="w-5 h-5 rounded-md hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Comment Body */}
                <p className="text-xs text-slate-100 leading-relaxed break-words">{msg.text}</p>

                {/* Menu Vertical (⋮) estilo WhatsApp exibido apenas ao clicar na mensagem ou nos 3 pontinhos */}
                {isMenuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-2 top-8 w-44 rounded-xl bg-[#020A1B] border border-white/20 shadow-2xl py-1 z-30 flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg)}
                      className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-slate-100 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>Copiar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleForwardMessage(msg)}
                      className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-slate-100 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                    >
                      <Forward className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span>Encaminhar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShareMessage(msg)}
                      className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-slate-100 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>Partilhar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onLikeMessage(msg.id);
                        setSelectedMessageId(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-slate-100 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                    >
                      <ThumbsUp className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                      <span>Concordar ({msg.likes})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onPinMessageToMinutes(msg);
                        setSelectedMessageId(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-orange-300 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                    >
                      {msg.pinnedToMinutes ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Registado na Acta</span>
                        </>
                      ) : (
                        <>
                          <Pin className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                          <span>+ Fixar na Acta</span>
                        </>
                      )}
                    </button>

                    {onDeleteMessage && (
                      <>
                        <div className="my-1 border-t border-white/10" />
                        <button
                          type="button"
                          onClick={() => handleDelete(msg.id)}
                          className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-red-400 hover:bg-red-500/20 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Apagar</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* 4. Clean Single-Row Composer Form */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 bg-[#020A1B] border-t border-white/15 space-y-2 shrink-0"
      >
        {showCategoryPicker && (
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(['geral', 'proposta', 'duvida', 'decisao'] as MeetingChatCategory[]).map((cat) => {
              const meta = CATEGORY_META[cat];
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setShowCategoryPicker(false);
                  }}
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
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedMessageId(null);
              setShowCategoryPicker((prev) => !prev);
            }}
            title={`Categoria: ${CATEGORY_META[selectedCategory].label}`}
            aria-label="Escolher categoria da mensagem"
            className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
              showCategoryPicker || selectedCategory !== 'geral'
                ? 'bg-[#EA580C]/25 border-orange-400/60 text-orange-300'
                : 'bg-[#071A3E] border-white/15 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onFocus={() => {
              setSelectedMessageId(null);
              setShowCategoryPicker(false);
            }}
            onChange={(e) => {
              setInputText(e.target.value);
              if (selectedMessageId) setSelectedMessageId(null);
            }}
            placeholder={
              selectedCategory === 'proposta'
                ? 'Escreva a sua proposta ou valor em MT...'
                : selectedCategory === 'decisao'
                  ? 'Escreva a decisão para constar na Acta...'
                  : 'Escreva um comentário ou mensagem...'
            }
            className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-[#071A3E] border border-white/20 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#EA580C]"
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
