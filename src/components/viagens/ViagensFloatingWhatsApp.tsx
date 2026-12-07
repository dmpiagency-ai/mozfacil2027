import React, { useState } from 'react';
import { MessageCircle, ShieldCheck, X } from 'lucide-react';
import { ViagensAdminConfig } from '../../types/viagens';
import { buildOfficialSupportWhatsAppUrl } from '../../utils/viagensLogic';

interface ViagensFloatingWhatsAppProps {
  config: ViagensAdminConfig;
  isAuthenticated: boolean;
  activeMfCode?: string | null;
}

export const ViagensFloatingWhatsApp: React.FC<ViagensFloatingWhatsAppProps> = ({
  config,
  isAuthenticated,
  activeMfCode,
}) => {
  const [open, setOpen] = useState(false);
  const [includeMfCode, setIncludeMfCode] = useState(false);

  const supportUrl = buildOfficialSupportWhatsAppUrl({
    officialWhatsappNumber: config.officialWhatsappNumber,
    includeActiveMfCode: isAuthenticated && includeMfCode,
    activeMfCode,
  });

  return (
    <div className="fixed bottom-[86px] right-3 sm:bottom-6 sm:right-6 z-40">
      {open && (
        <div
          role="dialog"
          aria-label="Apoio Oficial Viagens Moçambique"
          className="mb-3 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border-2 border-[#0A2F5A] shadow-2xl p-4 space-y-3 text-slate-800"
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-[#0A2F5A] text-[#FF6B00] font-black text-[11px]">
                  MF
                </span>
                <h4 className="text-sm font-black text-[#0A2F5A]">
                  {config.officialWhatsappLabel || 'Apoio Oficial Viagens'}
                </h4>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Suporte oficial MOZFÁCIL Viagens Moçambique
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar janela de apoio"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
            &ldquo;Olá, estou a utilizar o módulo Viagens Moçambique do MOZFÁCIL e necessito de assistência.&rdquo;
          </p>

          {isAuthenticated && activeMfCode && (
            <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer bg-orange-50/70 border border-orange-200 rounded-xl p-2.5">
              <input
                type="checkbox"
                checked={includeMfCode}
                onChange={(e) => setIncludeMfCode(e.target.checked)}
                className="mt-0.5 accent-[#FF6B00]"
              />
              <span>
                Incluir o meu Código MF ativo (<strong>{activeMfCode}</strong>) na mensagem com o meu consentimento.
              </span>
            </label>
          )}

          {supportUrl ? (
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Abrir WhatsApp Oficial MF</span>
            </a>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#FF6B00] shrink-0" />
                <span>Contacto oficial em configuração</span>
              </p>
              <p className="text-[11px] text-amber-800">
                O número oficial de WhatsApp deve ser definido pela administração no Painel Administrativo do módulo.
              </p>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Apoio Oficial WhatsApp MF"
        title="Apoio ao Cliente — Viagens Moçambique (WhatsApp MF)"
        className="min-h-[48px] px-3.5 py-2 rounded-2xl bg-[#0A2F5A] hover:bg-[#082446] text-white border-2 border-[#FF6B00] shadow-lg flex items-center gap-2 transition-transform active:scale-95 cursor-pointer"
      >
        <span className="w-7 h-7 rounded-lg bg-[#FF6B00] text-white font-black text-xs flex items-center justify-center tracking-tight">
          MF
        </span>
        <MessageCircle className="w-5 h-5 text-emerald-400 shrink-0" />
        <span className="hidden sm:inline text-xs font-extrabold">Apoio MF</span>
      </button>
    </div>
  );
};
