import React, { useEffect, useState, useRef, useCallback } from 'react';
import QRCode from 'qrcode';
import { Shield, Copy, Ban, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  createProfileShareLink,
  DEFAULT_MF_SHARE_ALLOWED_FIELDS,
  revokeProfileShareLink,
} from '../services/mfProfileShareService';
import type { MfProfileShareAllowedFields } from '../types/mfIdentity';

interface Props {
  ownerUid: string;
  ownerMfCode: string;
  onClose: () => void;
}

export default function ProfileShareQrModal({ ownerUid, ownerMfCode, onClose }: Props) {
  const [allowedFields, setAllowedFields] = useState<MfProfileShareAllowedFields>({
    ...DEFAULT_MF_SHARE_ALLOWED_FIELDS,
  });
  const [dataUrl, setDataUrl] = useState<string>('');
  const [url, setUrl] = useState<string>('');
  const [shareId, setShareId] = useState<string>('');
  const [expiresAtMs, setExpiresAtMs] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRevoking, setIsRevoking] = useState<boolean>(false);
  const [revoked, setRevoked] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  const generateLink = useCallback(
    async (fields: MfProfileShareAllowedFields) => {
      setIsLoading(true);
      setErrorMsg(null);
      setRevoked(false);
      setCopied(false);
      try {
        const res = await createProfileShareLink({
          ownerUid,
          ownerMfCode,
          ttlMinutes: 10,
          allowedFields: fields,
        });
        setShareId(res.shareId);
        setUrl(res.url);
        setExpiresAtMs(res.expiresAtMs);
        const du = await QRCode.toDataURL(res.url, { width: 220, margin: 2 });
        setDataUrl(du);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Não foi possível criar o link seguro de partilha.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [ownerUid, ownerMfCode]
  );

  useEffect(() => {
    void generateLink(DEFAULT_MF_SHARE_ALLOWED_FIELDS);
  }, [generateLink]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    modalRef.current?.focus();
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleToggleField = (field: 'maskedPhone' | 'province') => {
    const next: MfProfileShareAllowedFields = {
      ...allowedFields,
      [field]: !allowedFields[field],
    };
    setAllowedFields(next);
    void generateLink(next);
  };

  const handleCopy = async () => {
    if (!url || revoked) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const handleRevoke = async () => {
    if (!shareId || isRevoking) return;
    setIsRevoking(true);
    setErrorMsg(null);
    try {
      await revokeProfileShareLink(shareId);
      setRevoked(true);
      setDataUrl('');
      setUrl('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Falha ao revogar o link de partilha.'
      );
    } finally {
      setIsRevoking(false);
    }
  };

  const expiryMinutes = expiresAtMs
    ? Math.max(1, Math.round((expiresAtMs - Date.now()) / 60000))
    : 10;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bg-white rounded-2xl p-5 max-w-sm w-full text-center space-y-3 shadow-xl border border-slate-200 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-center gap-2 text-[#0A2F5A]">
          <Shield className="w-5 h-5 text-[#E85B0D]" />
          <h3 id="qr-modal-title" className="font-extrabold text-base">
            Partilhar Perfil MF ({ownerMfCode})
          </h3>
        </div>

        <div className="text-left rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2 text-xs">
          <div className="font-bold text-[#0A2F5A]">
            Dados autorizados neste link temporário:
          </div>
          <div className="text-[11px] text-slate-600">
            Nome, Código MF e estado de verificação são incluídos. Morada completa e pessoa de confiança nunca são partilhadas.
          </div>
          <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={allowedFields.maskedPhone}
              disabled={isLoading}
              onChange={() => handleToggleField('maskedPhone')}
              className="w-4 h-4 accent-[#E85B0D]"
            />
            <span>Incluir telefone mascarado (opcional)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={allowedFields.province}
              disabled={isLoading}
              onChange={() => handleToggleField('province')}
              className="w-4 h-4 accent-[#E85B0D]"
            />
            <span>Incluir província (opcional)</span>
          </label>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-1.5 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {revoked ? (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 space-y-2">
            <p>Link revogado com sucesso no servidor. Já não pode ser utilizado.</p>
            <button
              type="button"
              onClick={() => void generateLink(allowedFields)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A2F5A] text-white text-xs font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Gerar novo link</span>
            </button>
          </div>
        ) : isLoading ? (
          <div className="py-8 text-xs font-semibold text-slate-500">
            A gerar token seguro no servidor...
          </div>
        ) : (
          <>
            {dataUrl && (
              <img
                src={dataUrl}
                alt="QR Code para partilhar perfil"
                className="mx-auto rounded-xl border border-slate-200"
              />
            )}
            {url && (
              <p className="text-[11px] text-slate-600 break-all bg-slate-50 p-2 rounded-lg border border-slate-200">
                {url}
              </p>
            )}
            <p className="text-[11px] text-slate-500">
              Uso único · Expira em ~{expiryMinutes} min ou após confirmação do destinatário.
            </p>

            <div className="flex flex-wrap gap-2 justify-center">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!url}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#E85B0D] hover:bg-[#cf4e09] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {copied ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiado' : 'Copiar link'}</span>
              </button>
              <button
                type="button"
                onClick={handleRevoke}
                disabled={!shareId || isRevoking}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>{isRevoking ? 'A revogar...' : 'Revogar link'}</span>
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] px-4 py-2 bg-[#0A2F5A] hover:bg-[#0D316E] text-white rounded-xl text-xs font-bold"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}
