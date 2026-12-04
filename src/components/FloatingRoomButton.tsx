import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Loader2,
  RefreshCw,
  Share2,
  Video,
  X,
} from 'lucide-react';
import {
  type InteractiveRoomConfig,
  buildInteractiveRoomInviteUrl,
  generateInteractiveRoomId,
} from '../types/interactiveRoom';
import {
  createOrPersistInteractiveRoomInDb,
  listSavedRoomsByModuleInDb,
  type PersistedInteractiveRoomSnapshot,
} from '../services/interactiveRoomService';
import { toUserFriendlyError } from '../firebase';

export interface FloatingRoomButtonProps {
  roomPreset: Omit<InteractiveRoomConfig, 'roomId'>;
  position?: 'left' | 'right' | 'top-right';
  currentUserName?: string;
  currentUserProvince?: string;
  ownReferralCode?: string;
  onEnterRoom: (config: InteractiveRoomConfig) => void;
}

export const FloatingRoomButton: React.FC<FloatingRoomButtonProps> = ({
  roomPreset,
  position = 'right',
  currentUserName,
  currentUserProvince,
  ownReferralCode,
  onEnterRoom,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [roomId, setRoomId] = useState(() =>
    generateInteractiveRoomId(roomPreset.moduleKey)
  );
  const [roomTitle, setRoomTitle] = useState(roomPreset.roomTitle);
  const [copied, setCopied] = useState(false);
  const [savingRoom, setSavingRoom] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [savedRooms, setSavedRooms] = useState<PersistedInteractiveRoomSnapshot[]>([]);
  const [loadingSavedRooms, setLoadingSavedRooms] = useState(false);

  const isHeartLink = roomPreset.accentTheme === 'heartlink';

  useEffect(() => {
    setRoomTitle(roomPreset.roomTitle);
    setRoomId(generateInteractiveRoomId(roomPreset.moduleKey));
    setCopied(false);
    setDbError(null);
  }, [roomPreset.moduleKey, roomPreset.roomTitle]);

  const effectiveTitle = roomTitle.trim() || roomPreset.roomTitle;

  const inviteUrl = useMemo(
    () =>
      buildInteractiveRoomInviteUrl({
        roomId,
        moduleKey: roomPreset.moduleKey,
        roomTitle: effectiveTitle,
        hostName: currentUserName,
        hostProvince: currentUserProvince,
        referralCode: ownReferralCode,
      }),
    [roomId, roomPreset.moduleKey, effectiveTitle, currentUserName, currentUserProvince, ownReferralCode]
  );

  const whatsappShareUrl = useMemo(
    () =>
      `https://wa.me/?text=${encodeURIComponent(
        `${effectiveTitle} (Organizado por ${currentUserName || 'MozFácil'})\n${inviteUrl}`
      )}`,
    [effectiveTitle, currentUserName, inviteUrl]
  );

  const ensurePersistedInDb = async (
    targetRoomId: string,
    targetTitle: string
  ): Promise<boolean> => {
    setSavingRoom(true);
    setDbError(null);
    try {
      const saved = await createOrPersistInteractiveRoomInDb(
        {
          ...roomPreset,
          roomId: targetRoomId,
          roomTitle: targetTitle,
          hostName: currentUserName || roomPreset.hostName,
          hostProvince: currentUserProvince || roomPreset.hostProvince,
          sharedByName: currentUserName,
          sharedByCode: ownReferralCode,
        },
        currentUserName
      );
      setSavedRooms((prev) => {
        const filtered = prev.filter((item) => item.roomId !== saved.roomId);
        return [saved, ...filtered].slice(0, 6);
      });
      return true;
    } catch (err) {
      setDbError(toUserFriendlyError(err, 'Não foi possível guardar a sala na base de dados.'));
      return false;
    } finally {
      setSavingRoom(false);
    }
  };

  const handleOpenModal = async () => {
    setCopied(false);
    setDbError(null);
    setRoomTitle(roomPreset.roomTitle);
    setModalOpen(true);
    setLoadingSavedRooms(true);
    const activeList = await listSavedRoomsByModuleInDb(roomPreset.moduleKey);
    setSavedRooms(activeList.slice(0, 6));
    setLoadingSavedRooms(false);
  };

  const handleRegenerateLink = async () => {
    const nextRoomId = generateInteractiveRoomId(roomPreset.moduleKey);
    setRoomId(nextRoomId);
    setCopied(false);
    await ensurePersistedInDb(nextRoomId, effectiveTitle);
  };

  const handleCopyLink = async () => {
    await ensurePersistedInDb(roomId, effectiveTitle);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
      }
      setCopied(true);
    } catch {
      setCopied(true);
    }
  };

  const handleNativeShare = async () => {
    await ensurePersistedInDb(roomId, effectiveTitle);
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: effectiveTitle,
          url: inviteUrl,
        });
        return;
      } catch {
        // Ignore user cancel and keep modal open
      }
    }
    await handleCopyLink();
  };

  const handleEnterRoom = async () => {
    const ok = await ensurePersistedInDb(roomId, effectiveTitle);
    if (!ok) return;
    setModalOpen(false);
    onEnterRoom({
      ...roomPreset,
      roomId,
      roomTitle: effectiveTitle,
      isHostSession: true,
    });
  };

  const positionClassName =
    position === 'top-right'
      ? 'top-[66px] sm:top-[80px] right-3 sm:right-6'
      : position === 'left'
        ? 'bottom-[84px] sm:bottom-[90px] left-3 sm:left-6'
        : 'bottom-[84px] sm:bottom-[90px] right-3 sm:right-5';

  return (
    <>
      <div className={`fixed z-40 ${positionClassName}`}>
        <button
          type="button"
          onClick={() => {
            void handleOpenModal();
          }}
          aria-label="Abrir Sala"
          className={`${
            position === 'top-right' ? 'h-8.5 sm:h-9 px-3' : 'h-10 px-3.5'
          } rounded-full shadow-lg border transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer backdrop-blur-md ${
            isHeartLink
              ? 'bg-[#2b0912]/95 hover:bg-[#3c0f1b] border-amber-400/75 text-white shadow-[0_6px_20px_rgba(244,63,94,0.35)]'
              : 'bg-[#0A2F5A]/95 hover:bg-[#0E3F77] border-[#FF6B00]/80 text-white shadow-[0_6px_20px_rgba(10,47,90,0.38)]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isHeartLink ? 'bg-amber-400' : 'bg-[#FF6B00]'
            }`}
          />
          <Video
            className={`w-3.5 h-3.5 shrink-0 ${
              isHeartLink ? 'text-amber-300' : 'text-[#FF8C1A]'
            }`}
          />
          <span className="text-xs font-extrabold tracking-wide">Sala</span>
        </button>
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Criar Sala e Link"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs"
        >
          <div
            className={`w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border ${
              isHeartLink
                ? 'bg-[#19060d] border-amber-400/50 text-white'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {/* Header */}
            <div
              className={`px-4 py-3.5 flex items-center justify-between gap-2 ${
                isHeartLink
                  ? 'bg-gradient-to-r from-[#2c0916] to-[#1a050c] border-b border-white/10 text-white'
                  : 'bg-[#0A2F5A] text-white'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isHeartLink
                      ? 'bg-rose-500/20 border border-amber-400/50 text-amber-300'
                      : 'bg-[#FF6B00]/20 border border-[#FF6B00]/50 text-[#FF8C1A]'
                  }`}
                >
                  <Video className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-75 truncate">
                    {roomPreset.moduleLabel}
                  </div>
                  <div className="text-sm font-black truncate">Sala</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 space-y-3.5 max-h-[82dvh] overflow-y-auto">
              <div className="space-y-1.5">
                <label
                  htmlFor="floating-room-title"
                  className={`block text-[11px] font-extrabold uppercase tracking-wide ${
                    isHeartLink ? 'text-white/70' : 'text-slate-500'
                  }`}
                >
                  Nome da sala
                </label>
                <input
                  id="floating-room-title"
                  type="text"
                  spellCheck={false}
                  value={roomTitle}
                  onChange={(e) => {
                    setRoomTitle(e.target.value);
                    setCopied(false);
                  }}
                  maxLength={70}
                  className={`w-full h-10 px-3 rounded-xl text-xs sm:text-sm font-bold outline-none border ${
                    isHeartLink
                      ? 'bg-white/10 border-white/20 text-white focus:border-amber-400'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-[#0A2F5A]'
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-wide flex items-center gap-1 ${
                      isHeartLink ? 'text-white/70' : 'text-slate-500'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Link para convidados
                  </span>
                  <button
                    type="button"
                    disabled={savingRoom}
                    onClick={() => {
                      void handleRegenerateLink();
                    }}
                    className={`text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                      isHeartLink
                        ? 'text-amber-300 hover:text-amber-200'
                        : 'text-[#0A2F5A] hover:text-[#FF6B00]'
                    }`}
                  >
                    <RefreshCw className={`w-3 h-3 ${savingRoom ? 'animate-spin' : ''}`} />
                    Novo link
                  </button>
                </div>

                <div
                  className={`px-3 py-2 rounded-xl border text-[11px] font-mono break-all select-all ${
                    isHeartLink
                      ? 'bg-black/40 border-white/15 text-amber-200'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  {inviteUrl}
                </div>
              </div>

              {dbError && (
                <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs font-bold text-rose-200">
                  {dbError}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={savingRoom}
                  onClick={() => {
                    void handleCopyLink();
                  }}
                  className={`h-9 px-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-60 ${
                    copied
                      ? 'bg-emerald-600 text-white'
                      : isHeartLink
                        ? 'bg-white/10 hover:bg-white/20 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-[#0A2F5A]'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={savingRoom}
                  onClick={() => {
                    void handleNativeShare();
                  }}
                  className={`h-9 px-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-60 ${
                    isHeartLink
                      ? 'bg-white/10 hover:bg-white/20 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-[#0A2F5A]'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Partilhar
                </button>

                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void ensurePersistedInDb(roomId, effectiveTitle);
                  }}
                  className="h-9 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 transition"
                >
                  WhatsApp
                </a>
              </div>

              {(loadingSavedRooms || savedRooms.length > 0) && (
                <div className="space-y-1.5 pt-1">
                  <div
                    className={`text-[10.5px] font-extrabold uppercase tracking-wide flex items-center justify-between ${
                      isHeartLink ? 'text-white/60' : 'text-slate-500'
                    }`}
                  >
                    <span>Salas ativas</span>
                    {loadingSavedRooms && <Loader2 className="w-3 h-3 animate-spin" />}
                  </div>
                  <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                    {savedRooms.map((item) => {
                      const isSelected = item.roomId === roomId;
                      return (
                        <button
                          key={item.roomId}
                          type="button"
                          onClick={() => {
                            setRoomId(item.roomId);
                            setRoomTitle(item.roomTitle);
                            setCopied(false);
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                            isSelected
                              ? isHeartLink
                                ? 'bg-amber-400/20 border-amber-400 text-white'
                                : 'bg-[#0A2F5A]/10 border-[#0A2F5A] text-[#0A2F5A]'
                              : isHeartLink
                                ? 'bg-white/5 hover:bg-white/10 border-white/10 text-white/85'
                                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                          }`}
                        >
                          <span className="text-xs font-bold truncate">
                            {item.roomTitle}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold shrink-0 ${
                              isSelected
                                ? isHeartLink
                                  ? 'text-amber-300'
                                  : 'text-[#FF6B00]'
                                : isHeartLink
                                  ? 'text-white/50'
                                  : 'text-slate-400'
                            }`}
                          >
                            Selecionar
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={savingRoom}
                onClick={() => {
                  void handleEnterRoom();
                }}
                className={`w-full h-11 rounded-xl text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-md transition active:scale-[0.99] disabled:opacity-60 ${
                  isHeartLink
                    ? 'bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 text-white'
                    : 'bg-[#FF6B00] hover:bg-[#EA580C] text-white'
                }`}
              >
                {savingRoom ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Video className="w-4 h-4" />
                )}
                Entrar na Sala
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
