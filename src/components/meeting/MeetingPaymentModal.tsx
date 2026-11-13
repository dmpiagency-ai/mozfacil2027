import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  Handshake,
  Coins,
  Download,
  FileText,
  PlusCircle,
} from 'lucide-react';
import {
  CREDIT_PACKAGES,
  CreditPackageId,
  formatUserCreditBalance,
  PRICING_CONFIG,
} from '../../types/mozfacil';
import {
  MeetingPaymentRecord,
  MeetingContractRecord,
  MeetingMinuteData,
  MeetingCreditTaskType,
} from '../../types/meeting';
import {
  recordMeetingPaymentInFirestore,
  printOrExportContractAsDocument,
  printOrExportActaAsDocument,
} from '../../services/meetingService';
import { toUserFriendlyError } from '../../firebase';

interface MeetingPaymentModalProps {
  meetingId: string;
  meetingTitle: string;
  minute: MeetingMinuteData;
  currentCredits: number;
  existingContract?: MeetingContractRecord;
  onConsumeCreditForTask: (
    taskType: MeetingCreditTaskType
  ) => Promise<{ success: boolean; remainingCredits: number; error?: string }>;
  onTopUpPackage?: (pkgId: CreditPackageId, creditsToAdd: number) => void;
  onPaymentSuccess: (record: MeetingPaymentRecord, contract: MeetingContractRecord) => void;
  onClose: () => void;
}

export const MeetingPaymentModal: React.FC<MeetingPaymentModalProps> = ({
  meetingId,
  meetingTitle,
  minute,
  currentCredits,
  existingContract,
  onConsumeCreditForTask,
  onTopUpPackage,
  onPaymentSuccess,
  onClose,
}) => {
  const [clientName, setClientName] = useState(existingContract?.clientName || '');
  const [phoneNumber, setPhoneNumber] = useState(
    existingContract?.clientPhone?.replace(/^\+258/, '') || ''
  );
  const [professionalName, setProfessionalName] = useState(
    existingContract?.professionalName || minute.moderatorName || ''
  );
  const [serviceScope, setServiceScope] = useState(
    existingContract?.serviceScope || minute.agendaObjective || ''
  );
  const [agreedAmountMt, setAgreedAmountMt] = useState<string>(
    existingContract ? String(existingContract.agreedAmountMt) : ''
  );
  const [deadlineLabel, setDeadlineLabel] = useState(
    existingContract?.deadlineLabel || ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [closedContract, setClosedContract] = useState<MeetingContractRecord | null>(
    existingContract || null
  );
  const [showTopUpPackages, setShowTopUpPackages] = useState(false);
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);

  const cleanPhone = phoneNumber.replace(/\s+/g, '').replace(/^\+258/, '');

  const handleCloseContractWithCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setExportStatusMsg(null);

    if (!clientName.trim()) {
      setErrorMessage('Por favor, indique o nome do Contratante / Cliente.');
      return;
    }

    if (!/^\d{9}$/.test(cleanPhone)) {
      setErrorMessage('Indique um número de telemóvel válido de Moçambique (9 dígitos).');
      return;
    }

    setIsSubmitting(true);
    try {
      const debitRes = await onConsumeCreditForTask('close_contract');
      if (!debitRes.success) {
        setErrorMessage(
          debitRes.error ||
            'Saldo de créditos insuficiente (0 créditos). Carregue créditos para fechar o contrato.'
        );
        setShowTopUpPackages(true);
        setIsSubmitting(false);
        return;
      }

      const generatedContractNum = `CTR-MF-${Date.now().toString().slice(-6)}`;
      const parsedAmount = Math.max(0, Number(agreedAmountMt.replace(/[^0-9]/g, '')) || 0);

      const contract: MeetingContractRecord = {
        id: `ctr_${Date.now()}`,
        meetingId,
        contractNumber: generatedContractNum,
        clientName: clientName.trim(),
        clientPhone: `+258${cleanPhone}`,
        professionalName: professionalName.trim() || minute.moderatorName,
        professionalRole: minute.moderatorRole || 'Profissional Verificado MozFácil',
        serviceScope: serviceScope.trim(),
        agreedAmountMt: parsedAmount,
        deadlineLabel: deadlineLabel.trim() || 'A combinar entre as partes',
        warrantyTerms: 'Conformidade técnica garantida segundo os Termos MozFácil 2026.1',
        confirmedAt: new Date().toISOString(),
        creditsConsumed: PRICING_CONFIG.CREDITS_PER_CONSULTATION,
      };

      const record: MeetingPaymentRecord = {
        id: `pay_${Date.now()}`,
        meetingId,
        amountMt: PRICING_CONFIG.CREDITS_PER_CONSULTATION,
        paymentMethod: 'credits',
        phoneNumber: `+258${cleanPhone}`,
        clientName: clientName.trim(),
        confirmedAt: contract.confirmedAt,
        receiptNumber: generatedContractNum,
        contractSubject: `Fecho de Contrato: ${meetingTitle}`,
        contractRecord: contract,
      };

      await recordMeetingPaymentInFirestore(record);
      setClosedContract(contract);
      onPaymentSuccess(record, contract);
    } catch (err: unknown) {
      setErrorMessage(
        toUserFriendlyError(err, 'Falha ao registar o fecho do contrato.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportContractPdf = async () => {
    setErrorMessage(null);
    setExportStatusMsg(null);

    const debitRes = await onConsumeCreditForTask('export_contract_pdf');
    if (!debitRes.success) {
      setErrorMessage(
        debitRes.error ||
          'Saldo de créditos insuficiente para exportar o PDF do Contrato (requer 1 crédito).'
      );
      setShowTopUpPackages(true);
      return;
    }

    const activeContract: MeetingContractRecord = closedContract || {
      id: `ctr_draft_${Date.now()}`,
      meetingId,
      contractNumber: `CTR-MF-${Date.now().toString().slice(-6)}`,
      clientName: clientName.trim() || 'Cliente Contratante',
      clientPhone: cleanPhone ? `+258${cleanPhone}` : existingContract?.clientPhone || '',
      professionalName: professionalName.trim() || minute.moderatorName,
      professionalRole: minute.moderatorRole,
      serviceScope: serviceScope.trim(),
      agreedAmountMt: Math.max(0, Number(agreedAmountMt.replace(/[^0-9]/g, '')) || 0),
      deadlineLabel: deadlineLabel.trim(),
      warrantyTerms: 'Conformidade técnica garantida segundo os Termos MozFácil 2026.1',
      confirmedAt: new Date().toISOString(),
      creditsConsumed: 1,
    };

    printOrExportContractAsDocument(activeContract, minute);
    setExportStatusMsg(
      `PDF do Contrato exportado com sucesso! (-1 crédito • Saldo: ${debitRes.remainingCredits} créditos)`
    );
  };

  const handleExportActaPdf = async () => {
    setErrorMessage(null);
    setExportStatusMsg(null);

    const debitRes = await onConsumeCreditForTask('export_acta_pdf');
    if (!debitRes.success) {
      setErrorMessage(
        debitRes.error ||
          'Saldo de créditos insuficiente para exportar o PDF da Acta (requer 1 crédito).'
      );
      setShowTopUpPackages(true);
      return;
    }

    printOrExportActaAsDocument(minute);
    setExportStatusMsg(
      `PDF da Acta N.º ${minute.actaNumber} exportado com sucesso! (-1 crédito • Saldo: ${debitRes.remainingCredits} créditos)`
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fechar Contrato e Exportar PDF por Créditos"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-[#051739] border-2 border-[#EA580C] rounded-2xl max-w-lg w-full p-4 sm:p-5 text-white shadow-2xl space-y-3.5 my-auto">
        {/* Header with Handshake Icon (Duas Mãos Apertadas) */}
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#EA580C] to-[#C2410C] text-white flex items-center justify-center shadow-md border border-orange-300/40 shrink-0">
              <Handshake className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5">
                <span>Fechar Contrato &amp; Exportar PDF</span>
              </h3>
              <p className="text-[11px] text-orange-300 font-semibold">
                Sistema de Créditos MozFácil • 1 Tarefa = {PRICING_CONFIG.CREDITS_PER_CONSULTATION} Crédito (1 MT)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1 rounded-lg hover:bg-white/10 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Credit Wallet Bar */}
        <div className="bg-[#092252] border border-orange-500/40 rounded-xl p-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#FB923C] shrink-0" />
            <div>
              <span className="text-[10px] text-slate-300 block uppercase font-bold">
                Seu Saldo de Créditos
              </span>
              <span className="text-xs sm:text-sm font-black text-emerald-400">
                {formatUserCreditBalance(currentCredits)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowTopUpPackages((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-extrabold text-orange-300 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{showTopUpPackages ? 'Ocultar Pacotes' : 'Recarregar Créditos'}</span>
          </button>
        </div>

        {/* Expandable Quick Credit Packages */}
        {showTopUpPackages && (
          <div className="bg-[#03112B] border border-orange-500/40 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-bold text-orange-200">
              Escolha um pacote de créditos (1 Crédito = 1 MT):
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {CREDIT_PACKAGES.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => {
                    if (onTopUpPackage) {
                      onTopUpPackage(pkg.id, pkg.credits);
                      setShowTopUpPackages(false);
                      setErrorMessage(null);
                    }
                  }}
                  className="p-2 rounded-xl bg-[#092252] hover:bg-[#EA580C] border border-white/15 text-left transition-all cursor-pointer group"
                >
                  <span className="block text-xs font-black text-white">
                    +{pkg.creditsLabel}
                  </span>
                  <span className="block text-[10px] text-emerald-300 group-hover:text-white font-bold">
                    {pkg.priceMzn} MT • {pkg.durationLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {exportStatusMsg && (
          <div className="p-2.5 rounded-xl bg-emerald-950/90 border border-emerald-400/60 text-emerald-200 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{exportStatusMsg}</span>
          </div>
        )}

        {closedContract ? (
          <div className="space-y-3.5 py-1">
            <div className="bg-emerald-950/40 border border-emerald-500/50 rounded-xl p-3 text-center space-y-1.5">
              <div className="w-11 h-11 rounded-full bg-emerald-500/20 border-2 border-emerald-400 text-emerald-400 flex items-center justify-center mx-auto">
                <Handshake className="w-6 h-6" />
              </div>
              <h4 className="text-sm sm:text-base font-black text-white">
                Contrato N.º {closedContract.contractNumber} Fechado!
              </h4>
              <p className="text-[11px] text-emerald-300">
                1 crédito debitado • Acordo registado entre{' '}
                <strong>{closedContract.clientName}</strong> e{' '}
                <strong>{closedContract.professionalName}</strong>
              </p>
            </div>

            <div className="bg-[#092252] border border-white/15 rounded-xl p-3 text-xs space-y-1 text-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-400">Contratante:</span>
                <span className="font-bold text-white">{closedContract.clientName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Profissional:</span>
                <span className="font-bold text-white">{closedContract.professionalName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Valor do Contrato:</span>
                <span className="font-bold text-emerald-400">
                  {closedContract.agreedAmountMt.toLocaleString('pt-MZ')} MT
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Prazo Acordado:</span>
                <span className="font-semibold text-orange-300">{closedContract.deadlineLabel}</span>
              </div>
            </div>

            {/* Credit-consuming PDF Export Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportContractPdf}
                className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#C2410C] hover:from-orange-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Exportar PDF Contrato (-1 Créd.)</span>
              </button>

              <button
                type="button"
                onClick={handleExportActaPdf}
                className="py-2.5 px-3 rounded-xl bg-[#092252] hover:bg-[#0D2E69] border border-orange-400/50 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
              >
                <FileText className="w-4 h-4 text-orange-400 shrink-0" />
                <span>Exportar PDF Acta (-1 Créd.)</span>
              </button>
            </div>

            {errorMessage && (
              <div className="p-2.5 rounded-xl bg-red-950/80 border border-red-500/50 text-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer"
            >
              Voltar à Sala de Reunião
            </button>
          </div>
        ) : (
          <form onSubmit={handleCloseContractWithCredit} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-200 mb-1">
                  Cliente / Contratante *
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-hidden focus:border-[#FB923C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-200 mb-1">
                  Telefone (+258) *
                </label>
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="84 / 82 / 86 / 87 ..."
                  className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-hidden focus:border-[#FB923C]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-200 mb-1">
                  Profissional / Prestador
                </label>
                <input
                  type="text"
                  value={professionalName}
                  onChange={(e) => setProfessionalName(e.target.value)}
                  className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-hidden focus:border-[#FB923C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-200 mb-1">
                  Valor do Serviço (MT)
                </label>
                <input
                  type="text"
                  value={agreedAmountMt}
                  onChange={(e) => setAgreedAmountMt(e.target.value)}
                  className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-1.5 text-xs text-emerald-300 font-bold font-mono focus:outline-hidden focus:border-[#FB923C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-200 mb-1">
                  Prazo de Entrega
                </label>
                <input
                  type="text"
                  value={deadlineLabel}
                  onChange={(e) => setDeadlineLabel(e.target.value)}
                  className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-hidden focus:border-[#FB923C]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-200 mb-1">
                Objecto do Contrato / Resumo do Acordo
              </label>
              <textarea
                rows={2}
                value={serviceScope}
                onChange={(e) => setServiceScope(e.target.value)}
                className="w-full bg-[#03112B] border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-hidden focus:border-[#FB923C]"
              />
            </div>

            {errorMessage && (
              <div className="p-2.5 rounded-xl bg-red-950/80 border border-red-500/50 text-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Primary Handshake Button: Fechar Contrato (-1 Crédito) */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-[#EA580C] to-[#C2410C] hover:from-emerald-500 hover:to-[#EA580C] text-white font-black text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <Handshake className="w-5 h-5 stroke-[2.2]" />
              <span>
                {isSubmitting
                  ? 'A registar contrato...'
                  : 'Fechar Contrato • Consumir 1 Crédito (1 MT)'}
              </span>
            </button>

            {/* Direct PDF Export Buttons (Each consumes 1 credit) */}
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={handleExportContractPdf}
                className="py-2 px-2.5 rounded-xl bg-[#092252] hover:bg-[#0D2E69] border border-white/15 text-slate-200 hover:text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>PDF Contrato (-1 Créd.)</span>
              </button>

              <button
                type="button"
                onClick={handleExportActaPdf}
                className="py-2 px-2.5 rounded-xl bg-[#092252] hover:bg-[#0D2E69] border border-white/15 text-slate-200 hover:text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>PDF Acta (-1 Créd.)</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
