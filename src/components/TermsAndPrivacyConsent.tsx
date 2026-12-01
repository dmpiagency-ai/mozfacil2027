import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  PUBLIC_INSTITUTION_HONOR_DECLARATION_TEXT,
  getConsultationCreditCostFormatted,
  getDirectContactCostFormatted,
  getInitialWelcomeCreditsFormatted,
} from '../types/mozfacil';

export interface TermsAndPrivacyConsentProps {
  idPrefix: string;
  termsAccepted: boolean;
  onTermsAcceptedChange: (accepted: boolean) => void;
  privacyPolicyAccepted: boolean;
  onPrivacyPolicyAcceptedChange: (accepted: boolean) => void;
  authorizedPublication?: boolean;
  onAuthorizedPublicationChange?: (authorized: boolean) => void;
  showPublicationAuthorization?: boolean;
  publicationAuthorizationLabel?: string;
  publicInstitutionDeclarationAccepted?: boolean;
  onPublicInstitutionDeclarationAcceptedChange?: (accepted: boolean) => void;
  showPublicInstitutionDeclaration?: boolean;
  marketingConsentAccepted?: boolean;
  onMarketingConsentAcceptedChange?: (accepted: boolean) => void;
  showOptionalMarketingConsent?: boolean;
  showMarketingConsent?: boolean;
  versionChangeWarning?: string | null;
  requireReconsentNotice?: string | null;
  validationError?: string | null;
  termsLabelOverride?: string;
  unifiedDeclarationText?: string;
}

export const TermsAndPrivacyConsent: React.FC<TermsAndPrivacyConsentProps> = ({
  idPrefix,
  termsAccepted,
  onTermsAcceptedChange,
  privacyPolicyAccepted,
  onPrivacyPolicyAcceptedChange,
  authorizedPublication = false,
  onAuthorizedPublicationChange,
  showPublicationAuthorization = false,
  publicationAuthorizationLabel = 'Declaro que as informações prestadas são verdadeiras, que tenho legitimidade sobre este registo e autorizo a sua publicação no diretório MozFácil após validação.',
  publicInstitutionDeclarationAccepted = false,
  onPublicInstitutionDeclarationAcceptedChange,
  showPublicInstitutionDeclaration = false,
  marketingConsentAccepted = false,
  onMarketingConsentAcceptedChange,
  showOptionalMarketingConsent = false,
  showMarketingConsent = false,
  versionChangeWarning,
  requireReconsentNotice,
  validationError,
  termsLabelOverride,
  unifiedDeclarationText,
}) => {
  const [activeLegalModal, setActiveLegalModal] = useState<
    'terms' | 'privacy' | null
  >(null);
  const effectiveWarning = versionChangeWarning || requireReconsentNotice || null;
  const shouldShowMarketing = Boolean(showOptionalMarketingConsent || showMarketingConsent);

  const isUnifiedChecked =
    termsAccepted &&
    privacyPolicyAccepted &&
    (!showPublicationAuthorization || authorizedPublication) &&
    (!showPublicInstitutionDeclaration || publicInstitutionDeclarationAccepted);

  const handleUnifiedToggle = (checked: boolean) => {
    onTermsAcceptedChange(checked);
    onPrivacyPolicyAcceptedChange(checked);
    onAuthorizedPublicationChange?.(checked);
    onPublicInstitutionDeclarationAcceptedChange?.(checked);
  };

  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
      <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2">
        <ShieldCheck className="w-4 h-4 text-[#0D316E] shrink-0" />
        <span className="text-xs sm:text-sm font-extrabold text-[#0D316E]">
          Termos e Privacidade
        </span>
      </div>

      {effectiveWarning && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{effectiveWarning}</span>
        </div>
      )}

      {validationError && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{validationError}</span>
        </div>
      )}

      {unifiedDeclarationText ? (
        <div className="space-y-2">
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-white border border-slate-200/90">
            <input
              id={`${idPrefix}-unified-declaration`}
              type="checkbox"
              checked={isUnifiedChecked}
              onChange={(e) => handleUnifiedToggle(e.target.checked)}
              className="w-4 h-4 rounded text-[#E85B0D] focus:ring-[#E85B0D] mt-0.5 shrink-0 cursor-pointer"
            />
            <div className="text-xs text-slate-700 leading-relaxed flex-1 space-y-1.5">
              <label
                htmlFor={`${idPrefix}-unified-declaration`}
                className="font-semibold text-slate-800 cursor-pointer block"
              >
                {unifiedDeclarationText}{' '}
                <span className="text-red-600 font-extrabold">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveLegalModal('terms')}
                  className="inline-flex items-center gap-1 font-extrabold text-[#1E4B9B] hover:text-[#EA580C] underline"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Ler Termos e Condições</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLegalModal('privacy')}
                  className="inline-flex items-center gap-1 font-extrabold text-[#1E4B9B] hover:text-[#EA580C] underline"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Ler Política de Privacidade</span>
                </button>
              </div>
            </div>
          </div>

          {shouldShowMarketing && onMarketingConsentAcceptedChange && (
            <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-100/80 border border-slate-200/70">
              <input
                id={`${idPrefix}-marketing-consent`}
                type="checkbox"
                checked={marketingConsentAccepted}
                onChange={(e) => onMarketingConsentAcceptedChange(e.target.checked)}
                className="w-4 h-4 rounded text-slate-600 focus:ring-slate-500 mt-0.5 shrink-0 cursor-pointer"
              />
              <label
                htmlFor={`${idPrefix}-marketing-consent`}
                className="text-xs text-slate-600 leading-relaxed cursor-pointer flex-1"
              >
                Receber novidades e atualizações do MozFácil.
              </label>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {/* 1. Mandatory Terms & Conditions Acceptance */}
          <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-slate-200/90">
            <input
              id={`${idPrefix}-terms-accepted`}
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => onTermsAcceptedChange(e.target.checked)}
              className="w-4 h-4 rounded text-[#E85B0D] focus:ring-[#E85B0D] mt-0.5 shrink-0 cursor-pointer"
            />
            <div className="text-xs text-slate-700 leading-relaxed flex-1">
              <label
                htmlFor={`${idPrefix}-terms-accepted`}
                className="font-semibold text-slate-800 cursor-pointer"
              >
                {termsLabelOverride ||
                  'Aceito os Termos e Condições de Uso da plataforma MozFácil.'}{' '}
                <span className="text-red-600 font-extrabold">*</span>
              </label>{' '}
              <button
                type="button"
                onClick={() => setActiveLegalModal('terms')}
                className="inline-flex items-center gap-1 font-extrabold text-[#1E4B9B] hover:text-[#EA580C] underline ml-1"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Ler Termos e Condições</span>
              </button>
            </div>
          </div>

          {/* 2. Mandatory Privacy Policy Acknowledgement (Strictly Separate) */}
          <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-slate-200/90">
            <input
              id={`${idPrefix}-privacy-accepted`}
              type="checkbox"
              checked={privacyPolicyAccepted}
              onChange={(e) => onPrivacyPolicyAcceptedChange(e.target.checked)}
              className="w-4 h-4 rounded text-[#E85B0D] focus:ring-[#E85B0D] mt-0.5 shrink-0 cursor-pointer"
            />
            <div className="text-xs text-slate-700 leading-relaxed flex-1">
              <label
                htmlFor={`${idPrefix}-privacy-accepted`}
                className="font-semibold text-slate-800 cursor-pointer"
              >
                Aceito a Política de Privacidade e Tratamento de Dados do MozFácil.{' '}
                <span className="text-red-600 font-extrabold">*</span>
              </label>{' '}
              <button
                type="button"
                onClick={() => setActiveLegalModal('privacy')}
                className="inline-flex items-center gap-1 font-extrabold text-[#1E4B9B] hover:text-[#EA580C] underline ml-1"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Ler Política de Privacidade</span>
              </button>
            </div>
          </div>

          {/* 3. Mandatory Publication & Responsibility Declaration (when applicable) */}
          {showPublicationAuthorization && onAuthorizedPublicationChange && (
            <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-slate-200/90">
              <input
                id={`${idPrefix}-authorized-publication`}
                type="checkbox"
                checked={authorizedPublication}
                onChange={(e) => onAuthorizedPublicationChange(e.target.checked)}
                className="w-4 h-4 rounded text-[#E85B0D] focus:ring-[#E85B0D] mt-0.5 shrink-0 cursor-pointer"
              />
              <label
                htmlFor={`${idPrefix}-authorized-publication`}
                className="text-xs font-semibold text-slate-800 leading-relaxed cursor-pointer flex-1"
              >
                {publicationAuthorizationLabel}{' '}
                <span className="text-red-600 font-extrabold">*</span>
              </label>
            </div>
          )}

          {/* 3b. Mandatory Public Institution Declaration under Pledge of Honor (when applicable) */}
          {showPublicInstitutionDeclaration &&
            onPublicInstitutionDeclarationAcceptedChange && (
              <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-slate-200/90">
                <input
                  id={`${idPrefix}-public-institution-declaration`}
                  type="checkbox"
                  checked={publicInstitutionDeclarationAccepted}
                  onChange={(e) =>
                    onPublicInstitutionDeclarationAcceptedChange(e.target.checked)
                  }
                  className="w-4 h-4 rounded text-[#E85B0D] focus:ring-[#E85B0D] mt-0.5 shrink-0 cursor-pointer"
                />
                <label
                  htmlFor={`${idPrefix}-public-institution-declaration`}
                  className="text-xs font-semibold text-slate-800 leading-relaxed cursor-pointer flex-1"
                >
                  {PUBLIC_INSTITUTION_HONOR_DECLARATION_TEXT}{' '}
                  <span className="text-red-600 font-extrabold">*</span>
                </label>
              </div>
            )}

          {/* 4. Optional Marketing Consent (Kept Strictly Separate from Mandatory Legal Consents) */}
          {shouldShowMarketing && onMarketingConsentAcceptedChange && (
            <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-100/80 border border-slate-200/70">
              <input
                id={`${idPrefix}-marketing-consent`}
                type="checkbox"
                checked={marketingConsentAccepted}
                onChange={(e) => onMarketingConsentAcceptedChange(e.target.checked)}
                className="w-4 h-4 rounded text-slate-600 focus:ring-slate-500 mt-0.5 shrink-0 cursor-pointer"
              />
              <label
                htmlFor={`${idPrefix}-marketing-consent`}
                className="text-xs text-slate-600 leading-relaxed cursor-pointer flex-1"
              >
                Receber novidades e atualizações do MozFácil.
              </label>
            </div>
          )}
        </div>
      )}

      {/* Accessible Modal for Terms & Conditions and Privacy Policy */}
      {activeLegalModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveLegalModal(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-[#07214E] to-[#123A7A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                {activeLegalModal === 'terms' ? (
                  <FileText className="w-5 h-5 text-orange-400" />
                ) : (
                  <Lock className="w-5 h-5 text-orange-400" />
                )}
                <h3 className="font-extrabold text-sm sm:text-base">
                  {activeLegalModal === 'terms'
                    ? `Termos e Condições de Uso — MozFácil (v${CURRENT_TERMS_VERSION})`
                    : `Política de Privacidade e Tratamento de Dados — MozFácil (v${CURRENT_PRIVACY_POLICY_VERSION})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveLegalModal(null)}
                aria-label="Fechar documento"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
              {activeLegalModal === 'terms' ? (
                <>
                  <p className="font-bold text-[#0D316E]">
                    1. Regras Operacionais de Registo e Utilização (Versão {CURRENT_TERMS_VERSION})
                  </p>
                  <p>
                    Ao submeter um registo de Utente, Profissional, Funcionário/Colaborador, Empresa ou Instituição no MozFácil, o utilizador declara que os dados fornecidos são exatos, atualizados e da sua responsabilidade.
                  </p>
                  <p className="font-bold text-[#0D316E]">
                    2. Consultas, Créditos e Acesso a Contactos
                  </p>
                  <p>
                    Novas contas de Utente iniciam com saldo de{' '}
                    <strong>{getInitialWelcomeCreditsFormatted()}</strong>. Cada desbloqueio de contacto de perfil profissional consome{' '}
                    <strong>{getConsultationCreditCostFormatted()}</strong> de forma atómica e idempotente (consultas repetidas ao mesmo perfil pela mesma conta não geram cobrança duplicada).
                  </p>
                  <p className="font-bold text-[#0D316E]">
                    3. Sistema de Indicação e Qualificação
                  </p>
                  <p>
                    As indicações requerem atribuição válida de linha ascendente (upline). O simples registo de conta, cópia de link ou uso de créditos promocionais não gera recompensas financeiras; a qualificação depende do primeiro pagamento elegível em dinheiro real confirmado pelo servidor.
                  </p>
                  <p className="font-bold text-[#0D316E]">
                    4. Contacto Directo e Moderação
                  </p>
                  <p>
                    O serviço de Contacto Directo tem o custo de{' '}
                    <strong>{getDirectContactCostFormatted()}</strong> quando aplicável. Perfis e categorias submetidos ficam sujeitos a revisão e moderação administrativa.
                  </p>
                  <p className="font-bold text-[#0D316E]">
                    5. Declaração Obrigatória de Instituição Pública
                  </p>
                  <p>
                    No cadastro de instituições públicas é obrigatória a confirmação da declaração:{' '}
                    <em>&quot;{PUBLIC_INSTITUTION_HONOR_DECLARATION_TEXT}&quot;</em>
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold text-[#0D316E]">
                    1. Dados Recolhidos e Finalidade (Versão {CURRENT_PRIVACY_POLICY_VERSION})
                  </p>
                  <p>
                    O MozFácil recolhe os dados estritamente necessários ao funcionamento do diretório e das consultas: identificação do utilizador, contactos telefónicos/WhatsApp (+258), localização geográfica (província, distrito, localidade, bairro e coordenadas GPS quando autorizadas) e dados do perfil profissional, empresarial ou de instituição pública.
                  </p>
                  <p className="font-bold text-[#0D316E]">
                    2. Visibilidade Pública vs. Dados Protegidos
                  </p>
                  <p>
                    Os dados públicos de perfis aprovados e instituições públicas (denominação oficial, categoria, localização geral, pontos de referência e serviços) são exibidos no diretório. Os contactos diretos de perfis profissionais permanecem restritos às condições de consulta aplicáveis, e os documentos de verificação empresarial são acessíveis apenas ao titular e à administração.
                  </p>
                  <p className="font-bold text-[#0D316E]">
                    3. Declaração de Instituição Pública sob Compromisso de Honra
                  </p>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-800">
                    ☐ {PUBLIC_INSTITUTION_HONOR_DECLARATION_TEXT}
                  </div>
                  <p className="font-bold text-[#0D316E]">
                    4. Registo de Consentimento e Auditoria
                  </p>
                  <p>
                    Cada submissão de formulário gera um registo de consentimento com versão do documento, identificador da submissão e carimbo temporal gerado pelo servidor para fins de controlo operacional e segurança.
                  </p>
                </>
              )}
              <p className="text-[11px] text-slate-500 leading-relaxed pt-2 border-t border-slate-200/70">
                <strong>Nota sobre registo técnico de consentimento:</strong> A confirmação destas opções regista a aceitação operacional dos documentos atuais com carimbo temporal do servidor, não constituindo certificação jurídica ou validação oficial automática.
              </p>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveLegalModal(
                    activeLegalModal === 'terms' ? 'privacy' : 'terms'
                  )
                }
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#0D316E] hover:bg-slate-100"
              >
                {activeLegalModal === 'terms'
                  ? 'Ver Política de Privacidade'
                  : 'Ver Termos e Condições'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (unifiedDeclarationText) {
                    handleUnifiedToggle(true);
                  } else if (activeLegalModal === 'terms') {
                    onTermsAcceptedChange(true);
                  } else {
                    onPrivacyPolicyAcceptedChange(true);
                  }
                  setActiveLegalModal(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#0D316E] hover:bg-[#09224C] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {activeLegalModal === 'terms'
                    ? 'Confirmar leitura dos Termos'
                    : 'Confirmar leitura da Privacidade'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
