import React, { useEffect, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Eye,
  FileCheck2,
  Flag,
  FolderKanban,
  PauseOctagon,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  BOOKING_STATUS_LABELS,
  DEFAULT_ADMIN_CATEGORIES,
  RentACarBooking,
  RentACarCategoryConfig,
  RentACarPrivateDoc,
  RentACarReport,
  RentACarVehicle,
  VehicleApprovalStatus,
} from '../../types/rentACar';
import {
  adminDeleteRentACarCategoryInDb,
  adminModerateRentACarReportInDb,
  adminModerateVehicleInDb,
  adminSaveRentACarCategoryInDb,
  fetchVehiclePrivateDocAdmin,
  subscribeAllRentACarBookingsAdmin,
  subscribeRentACarCategories,
  subscribeRentACarReportsAdmin,
  subscribeRentACarVehicles,
} from '../../services/rentACarService';
import { formatPriceMzn, getPrimaryDisplayPrice } from '../../utils/rentACarValidation';

export const RentACarAdminPanel: React.FC = () => {
  const [subTab, setSubTab] = useState<
    'viaturas' | 'reservas' | 'categorias' | 'denuncias'
  >('viaturas');
  const [vehicles, setVehicles] = useState<RentACarVehicle[]>([]);
  const [bookings, setBookings] = useState<RentACarBooking[]>([]);
  const [categories, setCategories] = useState<RentACarCategoryConfig[]>(
    DEFAULT_ADMIN_CATEGORIES
  );
  const [reports, setReports] = useState<RentACarReport[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [inspectDoc, setInspectDoc] = useState<{
    vehicle: RentACarVehicle;
    doc: RentACarPrivateDoc | null;
    loading: boolean;
  } | null>(null);

  const [newCategoryName, setNewCategoryName] = useState('');

  useEffect(() => {
    const u1 = subscribeRentACarVehicles(setVehicles);
    const u2 = subscribeAllRentACarBookingsAdmin(setBookings);
    const u3 = subscribeRentACarCategories(setCategories);
    const u4 = subscribeRentACarReportsAdmin(setReports);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  const handleModerateVehicle = async (
    car: RentACarVehicle,
    approvalStatus: VehicleApprovalStatus
  ) => {
    setBusyId(car.id);
    setFeedback(null);
    try {
      await adminModerateVehicleInDb({
        vehicleId: car.id,
        approvalStatus,
        availabilityStatus:
          approvalStatus === 'suspensa' || approvalStatus === 'rejeitada'
            ? 'suspensa'
            : car.availabilityStatus === 'suspensa'
            ? 'disponivel'
            : car.availabilityStatus,
        verified: approvalStatus === 'aprovada',
      });
      setFeedback(`Viatura "${car.model}" atualizada para "${approvalStatus}".`);
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenPrivateDoc = async (vehicle: RentACarVehicle) => {
    setInspectDoc({ vehicle, doc: null, loading: true });
    const priv = await fetchVehiclePrivateDocAdmin(vehicle.id);
    setInspectDoc({ vehicle, doc: priv, loading: false });
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const slug = newCategoryName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    const nextCat: RentACarCategoryConfig = {
      id: `cat_${slug}_${Date.now()}`,
      name: newCategoryName.trim(),
      active: true,
      sortOrder: categories.length + 1,
      isDefault: false,
    };
    await adminSaveRentACarCategoryInDb(nextCat);
    setCategories((prev) => [...prev, nextCat]);
    setNewCategoryName('');
    setFeedback('Categoria de viatura adicionada com sucesso.');
  };

  const handleToggleCategoryActive = async (cat: RentACarCategoryConfig) => {
    const updated = { ...cat, active: !cat.active };
    await adminSaveRentACarCategoryInDb(updated);
    setCategories((prev) => prev.map((c) => (c.id === cat.id ? updated : c)));
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-[#0A2F5A] flex items-center gap-2">
            <Car className="w-5 h-5 text-[#FF6B00]" />
            <span>Gestão Administrativa — MOZFÁCIL RENT A CAR</span>
          </h3>
          <p className="text-slate-600">
            Moderação de viaturas, documentos privados (BI/Livrete), categorias, reservas e denúncias.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'viaturas', label: `Viaturas (${vehicles.length})` },
            { id: 'reservas', label: `Reservas (${bookings.length})` },
            { id: 'categorias', label: `Categorias (${categories.length})` },
            { id: 'denuncias', label: `Denúncias (${reports.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                subTab === tab.id
                  ? 'bg-[#0A2F5A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
          {feedback}
        </div>
      )}

      {/* SUBTAB 1: VIATURAS */}
      {subTab === 'viaturas' && (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden bg-white">
          {vehicles.length === 0 ? (
            <div className="p-6 text-center text-slate-500">
              Sem viaturas registadas no Firestore ainda.
            </div>
          ) : (
            vehicles.map((car) => {
              const p = getPrimaryDisplayPrice(car);
              return (
                <div
                  key={car.id}
                  className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={car.photo}
                      alt={car.model}
                      className="w-16 h-12 rounded-lg object-cover bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-sm text-[#0A2F5A] truncate">
                          {car.model}
                        </strong>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono font-bold">
                          {car.plateNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-orange-50 text-[#FF6B00] text-[10px] font-bold">
                          {car.approvalStatus}
                        </span>
                      </div>
                      <p className="text-slate-600 truncate">
                        Proprietário: {car.ownerName} · {car.province} ·{' '}
                        {formatPriceMzn(p.amount)} · {car.photos.length} fotos ·{' '}
                        <Eye className="w-3 h-3 inline" /> {car.viewsCount}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenPrivateDoc(car)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-[#0A2F5A] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>Docs Privados</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === car.id}
                      onClick={() => handleModerateVehicle(car, 'aprovada')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Aprovar</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === car.id}
                      onClick={() => handleModerateVehicle(car, 'suspensa')}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <PauseOctagon className="w-3.5 h-3.5" />
                      <span>Suspender</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === car.id}
                      onClick={() => handleModerateVehicle(car, 'rejeitada')}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Rejeitar</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUBTAB 2: RESERVAS */}
      {subTab === 'reservas' && (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden bg-white">
          {bookings.length === 0 ? (
            <div className="p-6 text-center text-slate-500">
              Nenhuma reserva registada na plataforma.
            </div>
          ) : (
            bookings.map((b) => (
              <div key={b.id} className="p-3.5 flex flex-wrap justify-between gap-2">
                <div>
                  <strong className="text-[#0A2F5A]">{b.vehicleModel}</strong>
                  <p className="text-slate-600">
                    Cliente: {b.clientName} ({b.clientPhone}) · Frota: {b.ownerName}
                  </p>
                  <p className="text-slate-500">
                    {b.startDateTime} → {b.endDateTime}
                  </p>
                </div>
                <span className="h-fit px-2.5 py-1 rounded-lg bg-blue-50 text-[#0A2F5A] font-bold">
                  {BOOKING_STATUS_LABELS[b.status]}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* SUBTAB 3: CATEGORIAS */}
      {subTab === 'categorias' && (
        <div className="space-y-3">
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Nova categoria de viatura (ex: Autocaravanas, Buggy)..."
              className="flex-1 h-10 px-3 rounded-xl border border-slate-300 bg-white font-semibold"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-[#FF6B00] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar</span>
            </button>
          </form>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden bg-white">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="p-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-[#0A2F5A]" />
                  <strong className="text-[#0A2F5A]">{cat.name}</strong>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      cat.active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {cat.active ? 'Ativa' : 'Oculta'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleCategoryActive(cat)}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer"
                  >
                    {cat.active ? 'Desativar' : 'Ativar'}
                  </button>
                  {!cat.isDefault && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeleteRentACarCategoryInDb(cat.id);
                        setCategories((prev) => prev.filter((c) => c.id !== cat.id));
                      }}
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 4: DENÚNCIAS */}
      {subTab === 'denuncias' && (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden bg-white">
          {reports.length === 0 ? (
            <div className="p-6 text-center text-slate-500">
              Nenhuma denúncia pendente no módulo Rent a Car.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <strong className="text-rose-700 inline-flex items-center gap-1">
                    <Flag className="w-3.5 h-3.5" /> {rep.vehicleModel} — {rep.reason}
                  </strong>
                  <p className="text-slate-600">{rep.details}</p>
                  <span className="text-[11px] text-slate-400">
                    Por {rep.reporterName} · Estado: {rep.status}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminModerateRentACarReportInDb({
                        reportId: rep.id,
                        status: 'reviewed',
                      });
                      setReports((prev) =>
                        prev.map((r) => (r.id === rep.id ? { ...r, status: 'reviewed' } : r))
                      );
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    Marcar Revista
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminModerateRentACarReportInDb({
                        reportId: rep.id,
                        status: 'dismissed',
                      });
                      setReports((prev) =>
                        prev.map((r) => (r.id === rep.id ? { ...r, status: 'dismissed' } : r))
                      );
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Arquivar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* INSPEÇÃO DE DOCUMENTOS PRIVADOS (BI + LIVRETE) */}
      {inspectDoc && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[150] bg-black/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <strong className="text-sm text-[#0A2F5A]">
                Documentos Privados — {inspectDoc.vehicle.model}
              </strong>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                className="font-bold text-slate-500 cursor-pointer"
              >
                ✕
              </button>
            </div>
            {inspectDoc.loading ? (
              <p className="text-slate-500">A carregar documentos...</p>
            ) : inspectDoc.doc ? (
              <div className="space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <p>
                  <strong>Proprietário ID:</strong> {inspectDoc.doc.ownerId}
                </p>
                <p>
                  <strong>BI Anexado:</strong> {inspectDoc.doc.ownerBiFileName}
                </p>
                <p>
                  <strong>Livrete Anexado:</strong> {inspectDoc.doc.livreteFileName}
                </p>
              </div>
            ) : (
              <p className="text-slate-500">
                Registo demonstrativo inicial ou sem documento privado adicional na subcoleção.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
