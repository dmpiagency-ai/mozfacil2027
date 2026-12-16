import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  History,
  MapPin,
  MessageSquare,
  Plus,
  Save,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_ONDE_DORMIR_CATALOG_CONFIG,
  type OndeDormirAuditLog,
  type OndeDormirCatalogConfig,
  type OndeDormirCategoryConfig,
  type OndeDormirCustomLocationEntry,
  type OndeDormirDocValidationStatus,
  type OndeDormirEstablishment,
  type OndeDormirInquiry,
  type OndeDormirOwnerDocument,
  type OndeDormirPlanRequest,
  type OndeDormirPlanTier,
  type OndeDormirReport,
} from '../../types/ondeDormir';
import {
  adminModeratePhotoInEstablishment,
  adminResolveOndeDormirReport,
  adminReviewEstablishmentStatus,
  adminReviewOwnerAlvaraDoc,
  adminReviewPlanOrVerificationRequest,
  adminSaveOndeDormirCatalogConfig,
  adminTogglePresencialVerificationBadge,
  fetchOwnerAlvaraDoc,
  subscribeAdminOndeDormirAuditLogs,
  subscribeAdminOndeDormirEstablishments,
  subscribeAdminOndeDormirInquiries,
  subscribeAdminOndeDormirPlanRequests,
  subscribeAdminOndeDormirReports,
  subscribeOndeDormirCatalogConfig,
} from '../../services/ondeDormirService';
import {
  formatEstablishmentLocationLine,
  getDocValidationLabel,
  getInquiryStatusLabel,
  getPlanRequestStatusLabel,
  getPublicationStatusLabel,
  getReportStatusLabel,
} from '../../utils/ondeDormirLogic';
import { getDistrictsByProvince, getProvinces } from '../../data/mozambiqueLocations';

interface OndeDormirAdminPanelProps {
  adminUid: string;
  adminName: string;
}

type AdminSubTab =
  | 'estabelecimentos'
  | 'planos'
  | 'categorias_locais'
  | 'denuncias_pedidos'
  | 'logs';

export const OndeDormirAdminPanel: React.FC<OndeDormirAdminPanelProps> = ({
  adminUid,
  adminName,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('estabelecimentos');
  const [establishments, setEstablishments] = useState<OndeDormirEstablishment[]>([]);
  const [config, setConfig] = useState<OndeDormirCatalogConfig>(
    DEFAULT_ONDE_DORMIR_CATALOG_CONFIG
  );
  const [planRequests, setPlanRequests] = useState<OndeDormirPlanRequest[]>([]);
  const [reports, setReports] = useState<OndeDormirReport[]>([]);
  const [inquiries, setInquiries] = useState<OndeDormirInquiry[]>([]);
  const [auditLogs, setAuditLogs] = useState<OndeDormirAuditLog[]>([]);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Private Alvará modal state
  const [inspectingEst, setInspectingEst] = useState<OndeDormirEstablishment | null>(
    null
  );
  const [inspectingDoc, setInspectingDoc] = useState<OndeDormirOwnerDocument | null>(
    null
  );
  const [docLoading, setDocLoading] = useState(false);
  const [docRejectionInput, setDocRejectionInput] = useState('');

  // Editable config draft
  const [draftConfig, setDraftConfig] = useState<OndeDormirCatalogConfig>(
    DEFAULT_ONDE_DORMIR_CATALOG_CONFIG
  );
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newLocProvince, setNewLocProvince] = useState('Maputo Cidade');
  const [newLocDistrict, setNewLocDistrict] = useState('');
  const [newLocCity, setNewLocCity] = useState('');
  const [newLocMunicipality, setNewLocMunicipality] = useState('');
  const [newLocNeighborhood, setNewLocNeighborhood] = useState('');

  const reloadAdminData = useCallback(() => {
    const unsubs = [
      subscribeAdminOndeDormirEstablishments(setEstablishments),
      subscribeOndeDormirCatalogConfig((cfg) => {
        setConfig(cfg);
        setDraftConfig(cfg);
      }),
      subscribeAdminOndeDormirPlanRequests(setPlanRequests),
      subscribeAdminOndeDormirReports(setReports),
      subscribeAdminOndeDormirInquiries(setInquiries),
      subscribeAdminOndeDormirAuditLogs(setAuditLogs),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  useEffect(() => reloadAdminData(), [reloadAdminData]);

  const filteredEstablishments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return establishments.filter((est) => {
      if (statusFilter !== 'all' && est.publicationStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        est.name.toLowerCase().includes(q) ||
        est.province.toLowerCase().includes(q) ||
        est.district.toLowerCase().includes(q) ||
        est.neighborhood.toLowerCase().includes(q) ||
        est.city.toLowerCase().includes(q) ||
        est.ownerMfCode.toLowerCase().includes(q) ||
        est.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [establishments, statusFilter, searchTerm]);

  const counts = useMemo(() => {
    return {
      total: establishments.length,
      pending: establishments.filter((e) => e.publicationStatus === 'pending_review')
        .length,
      published: establishments.filter((e) => e.publicationStatus === 'published')
        .length,
      verified: establishments.filter((e) => e.verifiedBadge).length,
      openReports: reports.filter((r) => r.status === 'aberto').length,
      pendingPlans: planRequests.filter((p) => p.status === 'pending_payment_review')
        .length,
    };
  }, [establishments, reports, planRequests]);

  const openAlvaraInspector = async (est: OndeDormirEstablishment) => {
    setInspectingEst(est);
    setInspectingDoc(null);
    setDocRejectionInput(est.docRejectionReason || '');
    setDocLoading(true);
    setErrorMsg(null);
    const fetched = await fetchOwnerAlvaraDoc(est.id);
    setInspectingDoc(fetched);
    setDocLoading(false);
  };

  const handleReviewDoc = async (nextStatus: OndeDormirDocValidationStatus) => {
    if (!inspectingEst) return;
    if (nextStatus === 'rejected' && docRejectionInput.trim().length < 4) {
      setErrorMsg(
        'Informe o motivo da rejeição ou correção solicitada antes de rejeitar o documento.'
      );
      return;
    }
    setBusyId(inspectingEst.id);
    setErrorMsg(null);
    try {
      await adminReviewOwnerAlvaraDoc({
        estId: inspectingEst.id,
        status: nextStatus,
        adminUid,
        adminName,
        reason: docRejectionInput.trim(),
      });
      setFeedback(
        `Documento de "${inspectingEst.name}" atualizado para: ${getDocValidationLabel(nextStatus)}.`
      );
      setInspectingDoc((prev) => (prev ? { ...prev, status: nextStatus } : null));
      reloadAdminData();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao atualizar estado do documento.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handlePublicationAction = async (
    est: OndeDormirEstablishment,
    nextStatus: OndeDormirEstablishment['publicationStatus']
  ) => {
    setBusyId(est.id);
    setErrorMsg(null);
    try {
      await adminReviewEstablishmentStatus({
        estId: est.id,
        publicationStatus: nextStatus,
        adminUid,
        adminName,
      });
      setFeedback(`Estabelecimento "${est.name}" atualizado para ${nextStatus}.`);
      reloadAdminData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar publicação.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePresencialVerification = async (
    est: OndeDormirEstablishment,
    verified: boolean
  ) => {
    setBusyId(est.id);
    setErrorMsg(null);
    try {
      await adminTogglePresencialVerificationBadge({
        estId: est.id,
        verified,
        adminUid,
        adminName,
      });
      setFeedback(
        `Verificação presencial ${verified ? 'concedida' : 'revogada'} para "${est.name}".`
      );
      reloadAdminData();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao atualizar verificação presencial.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCatalogConfig = async () => {
    setBusyId('catalog_save');
    setErrorMsg(null);
    try {
      await adminSaveOndeDormirCatalogConfig({
        config: draftConfig,
        adminUid,
        adminName,
      });
      setFeedback(
        'Configuração de categorias, localizações e planos comerciais guardada.'
      );
      reloadAdminData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao guardar configuração.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddCategory = () => {
    const clean = newCatLabel.trim();
    if (clean.length < 2) return;
    const id = clean
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!id || draftConfig.categories.some((c) => c.id === id)) {
      setErrorMsg('Já existe uma categoria com este identificador.');
      return;
    }
    const nextCat: OndeDormirCategoryConfig = {
      id,
      label: clean,
      description: newCatDesc.trim() || `Estabelecimentos do tipo ${clean}.`,
      enabled: true,
      sortOrder: draftConfig.categories.length + 1,
    };
    setDraftConfig((prev) => ({
      ...prev,
      categories: [...prev.categories, nextCat],
    }));
    setNewCatLabel('');
    setNewCatDesc('');
    setErrorMsg(null);
  };

  const handleAddCustomLocation = () => {
    if (!newLocProvince.trim() || !newLocDistrict.trim()) {
      setErrorMsg('Indique pelo menos a Província e o Distrito.');
      return;
    }
    const nextLoc: OndeDormirCustomLocationEntry = {
      id: `loc_${Date.now()}`,
      province: newLocProvince.trim(),
      district: newLocDistrict.trim(),
      city: newLocCity.trim() || newLocDistrict.trim(),
      municipality: newLocMunicipality.trim() || newLocDistrict.trim(),
      neighborhood: newLocNeighborhood.trim(),
      enabled: true,
    };
    setDraftConfig((prev) => ({
      ...prev,
      customLocations: [...prev.customLocations, nextLoc],
    }));
    setNewLocDistrict('');
    setNewLocCity('');
    setNewLocMunicipality('');
    setNewLocNeighborhood('');
    setErrorMsg(null);
  };

  return (
    <div className="p-4 sm:p-5 space-y-4">
      {/* KPI Header */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
          <span className="text-slate-500 block font-semibold">Estabelecimentos</span>
          <strong className="text-lg font-black text-[#0A2F5A]">{counts.total}</strong>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
          <span className="text-amber-800 block font-semibold">Pendentes</span>
          <strong className="text-lg font-black text-amber-700">{counts.pending}</strong>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
          <span className="text-emerald-800 block font-semibold">Publicados</span>
          <strong className="text-lg font-black text-emerald-700">{counts.published}</strong>
        </div>
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3">
          <span className="text-sky-800 block font-semibold">Verificados</span>
          <strong className="text-lg font-black text-sky-700">{counts.verified}</strong>
        </div>
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-3">
          <span className="text-orange-800 block font-semibold">Planos/Verif. Pend.</span>
          <strong className="text-lg font-black text-[#FF6B00]">{counts.pendingPlans}</strong>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
          <span className="text-rose-800 block font-semibold">Denúncias Abertas</span>
          <strong className="text-lg font-black text-rose-700">{counts.openReports}</strong>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-xl">
        {[
          { id: 'estabelecimentos', label: 'Estabelecimentos e Alvarás', icon: Building2 },
          { id: 'planos', label: `Planos e Pagamentos (${counts.pendingPlans})`, icon: CreditCard },
          { id: 'categorias_locais', label: 'Categorias e Locais', icon: FolderKanban },
          {
            id: 'denuncias_pedidos',
            label: `Denúncias (${reports.length}) & Pedidos (${inquiries.length})`,
            icon: AlertTriangle,
          },
          { id: 'logs', label: `Logs (${auditLogs.length})`, icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as AdminSubTab)}
              className={`px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                active
                  ? 'bg-[#0A2F5A] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-800 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SUBTAB 1: ESTABELECIMENTOS E ALVARÁS */}
      {subTab === 'estabelecimentos' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar por nome, província, cidade ou MF..."
              className="flex-1 min-w-[220px] h-10 px-3 rounded-xl border border-slate-300 text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 bg-white"
            >
              <option value="all">Todos os estados</option>
              <option value="pending_review">Pendentes de revisão</option>
              <option value="published">Publicados</option>
              <option value="suspended">Suspensos</option>
              <option value="closed">Encerrados</option>
              <option value="rejected">Rejeitados</option>
            </select>
          </div>

          {filteredEstablishments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
              Nenhum estabelecimento encontrado no módulo Onde Dormir.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEstablishments.map((est) => (
                <div
                  key={est.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {est.mainPhotoUrl ? (
                        <img
                          src={est.mainPhotoUrl}
                          alt={est.name}
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                          <Building2 className="w-6 h-6" />
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="text-sm font-black text-[#0A2F5A]">{est.name}</h4>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {est.categoryLabel}
                          </span>
                          {est.ownerMfCode && (
                            <span className="text-[11px] font-black px-2 py-0.5 rounded bg-blue-50 text-[#0A2F5A]">
                              {est.ownerMfCode}
                            </span>
                          )}
                          {est.verifiedBadge && (
                            <span className="text-[11px] font-black px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" />
                              Verificado
                            </span>
                          )}
                          {est.planTier !== 'gratuito' && (
                            <span className="text-[11px] font-black px-2 py-0.5 rounded bg-orange-100 text-[#FF6B00]">
                              {est.planTier === 'premium' ? 'Premium' : 'Destaque'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {formatEstablishmentLocationLine(est)} · Tel:{' '}
                          {est.phone || '—'}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] mt-1 text-slate-600">
                          <span>
                            Publicação:{' '}
                            <strong className="text-slate-900">
                              {getPublicationStatusLabel(est.publicationStatus)}
                            </strong>
                          </span>
                          <span>
                            Alvará:{' '}
                            <strong
                              className={
                                est.docValidationStatus === 'approved'
                                  ? 'text-emerald-700'
                                  : est.docValidationStatus === 'rejected'
                                    ? 'text-rose-700'
                                    : 'text-amber-700'
                              }
                            >
                              {getDocValidationLabel(est.docValidationStatus)}
                            </strong>
                          </span>
                          <span>
                            OTP Telemóvel:{' '}
                            <strong>{est.phoneOtpVerified ? 'Verificado' : 'Pendente'}</strong>
                          </span>
                          <span>
                            Fotos: <strong>{est.photos.length}</strong> · Pedidos:{' '}
                            <strong>{est.inquiriesCount}</strong> · Visitas:{' '}
                            <strong>{est.viewsCount}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openAlvaraInspector(est)}
                        className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Inspecionar Alvará</span>
                      </button>

                      {est.publicationStatus !== 'published' && (
                        <button
                          type="button"
                          disabled={busyId === est.id}
                          onClick={() => handlePublicationAction(est, 'published')}
                          className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aprovar Publicação</span>
                        </button>
                      )}

                      {est.publicationStatus === 'published' && (
                        <button
                          type="button"
                          disabled={busyId === est.id}
                          onClick={() => handlePublicationAction(est, 'suspended')}
                          className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          Suspender
                        </button>
                      )}

                      {est.publicationStatus !== 'closed' && (
                        <button
                          type="button"
                          disabled={busyId === est.id}
                          onClick={() => handlePublicationAction(est, 'closed')}
                          className="h-9 px-3 rounded-xl bg-slate-600 hover:bg-slate-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          Encerrar
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId === est.id}
                        onClick={() =>
                          handleTogglePresencialVerification(est, !est.verifiedBadge)
                        }
                        className={`h-9 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                          est.verifiedBadge
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-[#0A2F5A] text-white'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {est.verifiedBadge
                            ? 'Revogar Selo Presencial'
                            : 'Validar Verificação Presencial'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Moderação rápida de fotos */}
                  {est.photos.length > 0 && (
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-[11px] font-bold text-slate-600 block mb-1.5">
                        Moderação de fotografias ({est.photos.length}):
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {est.photos.map((photo) => (
                          <div
                            key={photo.id}
                            className="relative w-20 h-16 rounded-lg overflow-hidden border border-slate-200 group"
                          >
                            <img
                              src={photo.url}
                              alt={photo.caption || est.name}
                              className={`w-full h-full object-cover ${
                                photo.moderatedHidden ? 'opacity-30 grayscale' : ''
                              }`}
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                setBusyId(est.id);
                                try {
                                  await adminModeratePhotoInEstablishment({
                                    est,
                                    photoId: photo.id,
                                    hide: !photo.moderatedHidden,
                                    adminUid,
                                    adminName,
                                  });
                                  reloadAdminData();
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              title={
                                photo.moderatedHidden
                                  ? 'Restaurar fotografia'
                                  : 'Ocultar fotografia imprópria'
                              }
                              className="absolute inset-x-0 bottom-0 bg-black/70 text-white text-[10px] font-bold py-0.5 flex items-center justify-center gap-1 cursor-pointer"
                            >
                              {photo.moderatedHidden ? (
                                <>
                                  <Eye className="w-3 h-3" /> Mostrar
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3 h-3" /> Ocultar
                                </>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: PLANOS COMERCIAIS & PEDIDOS DE VERIFICAÇÃO */}
      {subTab === 'planos' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#0A2F5A]">
                  Gestão de Planos Comerciais e Verificação Presencial
                </h3>
                <p className="text-xs text-slate-500">
                  Defina preços, limites de fotografias, benefícios e estado ativo. A
                  adesão a planos pagos nunca atribui verificação automática.
                </p>
              </div>
              <button
                type="button"
                disabled={busyId === 'catalog_save'}
                onClick={handleSaveCatalogConfig}
                className="h-10 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Guardar Planos</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['gratuito', 'destaque', 'premium'] as OndeDormirPlanTier[]).map((tier) => {
                const plan = draftConfig.plans[tier];
                return (
                  <div
                    key={tier}
                    className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50"
                  >
                    <div className="flex items-center justify-between">
                      <input
                        type="text"
                        value={plan.name}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            plans: {
                              ...prev.plans,
                              [tier]: { ...prev.plans[tier], name: e.target.value },
                            },
                          }))
                        }
                        className="font-black text-xs text-[#0A2F5A] bg-white border border-slate-300 rounded-lg px-2 py-1 w-44"
                      />
                      <label className="text-[11px] font-bold inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={plan.enabled}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              plans: {
                                ...prev.plans,
                                [tier]: {
                                  ...prev.plans[tier],
                                  enabled: e.target.checked,
                                },
                              },
                            }))
                          }
                        />
                        Ativo
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-600">
                          Preço (MT/mês)
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={plan.priceMtPerMonth}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              plans: {
                                ...prev.plans,
                                [tier]: {
                                  ...prev.plans[tier],
                                  priceMtPerMonth: Math.max(0, Number(e.target.value || 0)),
                                },
                              },
                            }))
                          }
                          className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white mt-0.5 font-bold"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-600">
                          Limite de Fotos
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={plan.maxPhotos}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              plans: {
                                ...prev.plans,
                                [tier]: {
                                  ...prev.plans[tier],
                                  maxPhotos: Math.max(1, Number(e.target.value || 1)),
                                },
                              },
                            }))
                          }
                          className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white mt-0.5 font-bold"
                        />
                      </label>
                    </div>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Benefícios (um por linha)
                      </span>
                      <textarea
                        rows={3}
                        value={plan.benefits.join('\n')}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            plans: {
                              ...prev.plans,
                              [tier]: {
                                ...prev.plans[tier],
                                benefits: e.target.value
                                  .split('\n')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              },
                            },
                          }))
                        }
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white mt-0.5 text-[11px]"
                      />
                    </label>
                  </div>
                );
              })}
            </div>

            {/* Verificação Presencial Config */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div>
                <span className="text-xs font-black text-emerald-900 block">
                  Verificação Presencial (Pagamento Único)
                </span>
                <span className="text-[11px] text-emerald-800">
                  Atribui selo Verificado após visita física real pela equipa MOZFÁCIL.
                </span>
              </div>
              <label className="text-xs">
                <span className="font-semibold text-emerald-900 block">
                  Valor Único (MT)
                </span>
                <input
                  type="number"
                  min={0}
                  value={draftConfig.presencialVerification.priceOneTimeMt}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      presencialVerification: {
                        ...prev.presencialVerification,
                        priceOneTimeMt: Math.max(0, Number(e.target.value || 0)),
                      },
                    }))
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-emerald-300 bg-white font-bold mt-0.5"
                />
              </label>
              <label className="text-xs font-bold text-emerald-900 inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftConfig.presencialVerification.enabled}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      presencialVerification: {
                        ...prev.presencialVerification,
                        enabled: e.target.checked,
                      },
                    }))
                  }
                />
                Disponível para solicitação
              </label>
            </div>
          </div>

          {/* Pedidos de ativação de plano / verificação presencial */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h4 className="text-sm font-black text-[#0A2F5A]">
              Pedidos de Ativação de Plano e Verificação Presencial
            </h4>
            {planRequests.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhum pedido registado até ao momento.</p>
            ) : (
              <div className="space-y-2.5">
                {planRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-[#0A2F5A]">{req.establishmentName}</strong>
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-bold">
                          {req.requestKind === 'presencial_verification'
                            ? 'Verificação Presencial'
                            : `Plano ${req.requestedPlanTier}`}
                        </span>
                        <span className="font-black text-[#FF6B00]">
                          {req.amountMt.toLocaleString('pt-PT')} MT
                        </span>
                      </div>
                      <p className="text-slate-600 mt-0.5">
                        Proprietário: {req.ownerName} · Método: {req.paymentMethod} · Ref:{' '}
                        <strong>{req.paymentReference}</strong> · Estado:{' '}
                        <strong>{getPlanRequestStatusLabel(req.status)}</strong>
                      </p>
                      {req.paymentProofNote && (
                        <p className="text-slate-500 mt-0.5">{req.paymentProofNote}</p>
                      )}
                    </div>
                    {req.status === 'pending_payment_review' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={async () => {
                            setBusyId(req.id);
                            await adminReviewPlanOrVerificationRequest({
                              request: req,
                              decision: 'approved',
                              adminUid,
                              adminName,
                              adminNotes: 'Pagamento validado pela administração.',
                            });
                            setBusyId(null);
                            setFeedback(
                              `Pedido de "${req.establishmentName}" aprovado.`
                            );
                            reloadAdminData();
                          }}
                          className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                        >
                          Validar Pagamento
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={async () => {
                            setBusyId(req.id);
                            await adminReviewPlanOrVerificationRequest({
                              request: req,
                              decision: 'rejected',
                              adminUid,
                              adminName,
                              adminNotes: 'Referência não confirmada.',
                            });
                            setBusyId(null);
                            setFeedback(
                              `Pedido de "${req.establishmentName}" rejeitado.`
                            );
                            reloadAdminData();
                          }}
                          className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer"
                        >
                          Rejeitar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: CATEGORIAS E LOCALIZAÇÕES EXPANSÍVEIS */}
      {subTab === 'categorias_locais' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-[#0A2F5A]">
                Categorias de Alojamento ({draftConfig.categories.length})
              </h4>
              <button
                type="button"
                onClick={handleSaveCatalogConfig}
                className="h-9 px-3 rounded-xl bg-[#0A2F5A] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newCatLabel}
                onChange={(e) => setNewCatLabel(e.target.value)}
                placeholder="Nova categoria (ex: Eco-Lodge)"
                className="flex-1 h-9 px-3 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Descrição breve"
                className="flex-1 h-9 px-3 rounded-xl border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={handleAddCategory}
                className="h-9 px-3 rounded-xl bg-[#FF6B00] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar</span>
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {draftConfig.categories.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-200 p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={cat.label}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          categories: prev.categories.map((c, i) =>
                            i === idx ? { ...c, label: e.target.value } : c
                          ),
                        }))
                      }
                      className="font-bold text-[#0A2F5A] bg-transparent border-b border-transparent focus:border-slate-300 outline-none w-full"
                    />
                    <span className="text-[11px] text-slate-500 block truncate">
                      {cat.description}
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1 font-bold text-[11px] shrink-0">
                    <input
                      type="checkbox"
                      checked={cat.enabled}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          categories: prev.categories.map((c, i) =>
                            i === idx ? { ...c, enabled: e.target.checked } : c
                          ),
                        }))
                      }
                    />
                    Ativa
                  </label>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-[#0A2F5A] inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#FF6B00]" />
                <span>Localizações Personalizadas (Expansão Geográfica)</span>
              </h4>
              <button
                type="button"
                onClick={handleSaveCatalogConfig}
                className="h-9 px-3 rounded-xl bg-[#0A2F5A] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Todas as 11 províncias e distritos nacionais já vêm incluídos. Adicione
              novos municípios, cidades ou bairros conforme necessário.
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select
                value={newLocProvince}
                onChange={(e) => {
                  setNewLocProvince(e.target.value);
                  setNewLocDistrict('');
                }}
                aria-label="Província"
                className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                {getProvinces().map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
              <div>
                <input
                  type="text"
                  list="odAdminDistrictList"
                  value={newLocDistrict}
                  onChange={(e) => setNewLocDistrict(e.target.value)}
                  placeholder="Distrito *"
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-300"
                />
                <datalist id="odAdminDistrictList">
                  {getDistrictsByProvince(newLocProvince).map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
              <input
                type="text"
                value={newLocCity}
                onChange={(e) => setNewLocCity(e.target.value)}
                placeholder="Cidade / Localidade"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="text"
                value={newLocMunicipality}
                onChange={(e) => setNewLocMunicipality(e.target.value)}
                placeholder="Município"
                className="h-9 px-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="text"
                value={newLocNeighborhood}
                onChange={(e) => setNewLocNeighborhood(e.target.value)}
                placeholder="Bairro"
                className="h-9 px-2.5 rounded-xl border border-slate-300 col-span-2"
              />
            </div>
            <button
              type="button"
              onClick={handleAddCustomLocation}
              className="h-9 px-3 rounded-xl bg-[#FF6B00] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Localização</span>
            </button>

            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {draftConfig.customLocations.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Nenhuma localização adicional registada ainda.
                </p>
              ) : (
                draftConfig.customLocations.map((loc, idx) => (
                  <div
                    key={loc.id}
                    className="rounded-lg border border-slate-200 px-2.5 py-2 flex items-center justify-between text-xs"
                  >
                    <span>
                      <strong>{loc.province}</strong> · {loc.district}
                      {loc.city ? ` · ${loc.city}` : ''}
                      {loc.neighborhood ? ` · ${loc.neighborhood}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          customLocations: prev.customLocations.filter(
                            (_, i) => i !== idx
                          ),
                        }))
                      }
                      className="text-rose-600 font-bold text-[11px] cursor-pointer"
                    >
                      Remover
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: DENÚNCIAS & PEDIDOS */}
      {subTab === 'denuncias_pedidos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h4 className="text-sm font-black text-[#0A2F5A]">
              Denúncias de Estabelecimentos ({reports.length})
            </h4>
            {reports.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhuma denúncia submetida.</p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-[#0A2F5A]">{rep.establishmentName}</strong>
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-bold">
                        {getReportStatusLabel(rep.status)}
                      </span>
                    </div>
                    <p className="text-slate-700">
                      Motivo: <strong>{rep.reason}</strong> — {rep.details}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Reportado por: {rep.reporterName}
                    </p>
                    {rep.status === 'aberto' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            setBusyId(rep.id);
                            try {
                              await adminResolveOndeDormirReport({
                                reportId: rep.id,
                                status: 'resolvido',
                                adminNotes: 'Verificado pela administração.',
                                adminUid,
                                adminName,
                              });
                              reloadAdminData();
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          Marcar Resolvido
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setBusyId(rep.id);
                            try {
                              await adminResolveOndeDormirReport({
                                reportId: rep.id,
                                status: 'descartado',
                                adminNotes: 'Sem evidência de irregularidade.',
                                adminUid,
                                adminName,
                              });
                              reloadAdminData();
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg bg-slate-200 text-slate-700 font-bold cursor-pointer"
                        >
                          Descartar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h4 className="text-sm font-black text-[#0A2F5A] inline-flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-[#FF6B00]" />
              <span>Pedidos de Informação Registados ({inquiries.length})</span>
            </h4>
            {inquiries.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum pedido de informação enviado ainda.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {inquiries.map((inq) => (
                  <div
                    key={inq.id}
                    className="rounded-xl border border-slate-200 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-[#0A2F5A]">{inq.establishmentName}</strong>
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-bold">
                        {getInquiryStatusLabel(inq.status)}
                      </span>
                    </div>
                    <p className="text-slate-700">
                      Cliente: {inq.requesterName} ({inq.requesterPhone})
                      {inq.requesterMfCode ? ` · ${inq.requesterMfCode}` : ''}
                    </p>
                    <p className="text-slate-600 italic">"{inq.message}"</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 5: LOGS */}
      {subTab === 'logs' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
          <h4 className="text-sm font-black text-[#0A2F5A]">
            Histórico de Operações ONDE DORMIR
          </h4>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">Sem operações registadas.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-[#0A2F5A]">{log.action}</span> ·{' '}
                    <span className="text-slate-700">{log.summary}</span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {log.actorName} ({log.actorRole}) ·{' '}
                    {new Date(log.createdAtMs).toLocaleString('pt-PT')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL INSPECIONAR ALVARÁ / LICENÇA (ISOLADO) */}
      {inspectingEst && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[180] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-sm font-black text-[#0A2F5A]">
                  Inspecção Privada — Alvará ou Licença de Exercício
                </h4>
                <p className="text-xs text-slate-500">{inspectingEst.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingEst(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {docLoading ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                A carregar documento confidencial...
              </p>
            ) : !inspectingDoc ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800 font-semibold">
                Este estabelecimento ainda não carregou o Alvará ou Licença de Exercício de
                Actividades na área reservada.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Tipo / Ficheiro</span>
                    <strong className="text-slate-900">
                      {inspectingDoc.documentType === 'alvara'
                        ? 'Alvará'
                        : 'Licença de Exercício'}{' '}
                      ({inspectingDoc.fileName})
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Número / Entidade</span>
                    <strong className="text-slate-900">
                      {inspectingDoc.documentNumber || '—'} ·{' '}
                      {inspectingDoc.issuingAuthority || '—'}
                    </strong>
                  </div>
                </div>

                {inspectingDoc.mimeType === 'application/pdf' ? (
                  <div className="rounded-xl border border-slate-200 p-3 bg-slate-50 flex items-center justify-between">
                    <span className="font-bold text-slate-700">
                      Documento PDF ({Math.round(inspectingDoc.fileSizeBytes / 1024)} KB)
                    </span>
                    <a
                      href={inspectingDoc.fileDataUrl}
                      download={inspectingDoc.fileName}
                      className="px-3 py-1.5 rounded-lg bg-[#0A2F5A] text-white font-bold"
                    >
                      Descarregar PDF
                    </a>
                  </div>
                ) : (
                  <img
                    src={inspectingDoc.fileDataUrl}
                    alt="Alvará ou Licença"
                    className="w-full max-h-72 object-contain rounded-xl border border-slate-200 bg-slate-50"
                  />
                )}

                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">
                    Motivo da rejeição / pedido de substituição (obrigatório ao rejeitar):
                  </span>
                  <textarea
                    rows={2}
                    value={docRejectionInput}
                    onChange={(e) => setDocRejectionInput(e.target.value)}
                    placeholder="Ex: Documento ilegível, prazo caducado ou nome divergente."
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyId === inspectingEst.id}
                    onClick={() => handleReviewDoc('under_review')}
                    className="h-9 px-3 rounded-xl bg-amber-500 text-white font-extrabold cursor-pointer"
                  >
                    Marcar Em Análise
                  </button>
                  <button
                    type="button"
                    disabled={busyId === inspectingEst.id}
                    onClick={() => handleReviewDoc('approved')}
                    className="h-9 px-3 rounded-xl bg-emerald-600 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Aprovar Documento</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === inspectingEst.id}
                    onClick={() => handleReviewDoc('rejected')}
                    className="h-9 px-3 rounded-xl bg-rose-600 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Rejeitar / Pedir Substituição</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
