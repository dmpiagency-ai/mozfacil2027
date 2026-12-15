import React, { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  confirmProfileShareAccess,
  resolveProfileShareLink,
} from '../services/mfProfileShareService';
import type { MfProfileShareAuthorizedView } from '../types/mfIdentity';

export default function ProfileShareViewer({
  token,
  viewerUid,
  onClose,
}: {
  token: string;
  viewerUid: string;
  onClose: () => void;
}) {
  const [state, setState] = useState<'loading' | 'confirm' | 'view' | 'error'>('loading');
  const [shareView, setShareView] = useState<MfProfileShareAuthorizedView | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isConfirming, setIsConfirming] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setState('loading');
    (async () => {
      const r = await resolveProfileShareLink(token);
      if (!active) return;
      if (!r.valid || !r.view) {
        if (r.revoked) {
          setErrorMessage(r.message || 'Este link de partilha MF foi revogado pelo titular.');
        } else if (r.used) {
          setErrorMessage(r.message || 'Este link de partilha MF já foi utilizado.');
        } else if (r.expired) {
          setErrorMessage(r.message || 'Este link de partilha MF expirou ou não existe.');
        } else {
          setErrorMessage(r.message || 'Link de partilha MF inválido.');
        }
        setState('error');
        return;
      }
      setShareView(r.view);
      setState('confirm');
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const accept = async () => {
    if (isConfirming) return;
    setIsConfirming(true);
    try {
      const res = await confirmProfileShareAccess(token, viewerUid);
      if (!res.ok || !res.view) {
        setErrorMessage(
          res.message || 'Este link já foi utilizado, expirou ou foi revogado.'
        );
        setState('error');
        return;
      }
      setShareView(res.view);
      setState('view');
    } finally {
      setIsConfirming(false);
    }
  };

  if (state === 'loading') {
    return (
      <div className="p-6 text-center text-sm font-semibold text-slate-600">
        A validar link de partilha no servidor...
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
        <div className="bg-white rounded-2xl p-5 max-w-sm w-full text-center space-y-3 border border-slate-200 shadow-xl">
          <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="font-extrabold text-base text-[#0A2F5A]">
            Link indisponível
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {errorMessage || 'Link expirado, revogado ou já utilizado.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 py-2 bg-[#0A2F5A] text-white rounded-xl text-xs font-bold"
          >
            Fechar
          </button>
        </div>
      </div>
    );
  }

  if (state === 'confirm') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
        <div className="bg-white rounded-2xl p-5 max-w-sm w-full text-center space-y-3 border border-slate-200 shadow-xl">
          <div className="w-11 h-11 rounded-full bg-blue-50 text-[#0A2F5A] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6 text-[#E85B0D]" />
          </div>
          <h3 className="font-extrabold text-base text-[#0A2F5A]">
            Confirmar acesso ao perfil MF
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Deseja visualizar os dados autorizados de{' '}
            <strong>
              {shareView?.profile.displayName || shareView?.mfCode || 'Utente MF'}
            </strong>
            ? Este link é de uso único e o acesso será registado.
          </p>
          <div className="flex gap-2 justify-center pt-1">
            <button
              type="button"
              disabled={isConfirming}
              onClick={accept}
              className="flex-1 min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold disabled:opacity-50"
            >
              {isConfirming ? 'A confirmar...' : 'Confirmar'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const profile = shareView?.profile || {};
  const mfCode = profile.mfCode || shareView?.mfCode || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="bg-white rounded-2xl p-5 max-w-sm w-full space-y-3 border border-slate-200 shadow-xl">
        <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Partilha MF confirmada e registada</span>
        </div>

        <div className="space-y-1.5 text-sm">
          {profile.displayName && (
            <h3 className="font-extrabold text-base text-[#0A2F5A]">
              {profile.displayName}
            </h3>
          )}
          {mfCode && (
            <p className="text-xs text-slate-700">
              <span className="font-semibold">Código MF:</span>{' '}
              <span className="font-mono font-bold text-[#0A2F5A]">{mfCode}</span>
            </p>
          )}
          {profile.maskedPhone && (
            <p className="text-xs text-slate-700">
              <span className="font-semibold">Telefone autorizado:</span>{' '}
              {profile.maskedPhone}
            </p>
          )}
          {profile.province && (
            <p className="text-xs text-slate-700">
              <span className="font-semibold">Província:</span> {profile.province}
            </p>
          )}
          {profile.accountStatus && (
            <p className="text-xs text-slate-500">
              Estado da conta: {profile.accountStatus}
            </p>
          )}
        </div>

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
