import { useEffect, useMemo, useState } from 'react';
import { CargoCompany, CargoRequest, CargoProposal, CargoVehicle, CargoService, CargoNotification, CargoVehicleCategory } from '../types/transporteMercadorias';
import * as S from '../services/transporteMercadoriasService';

type Tab = 'search' | 'request' | 'carrier' | 'admin';

export default function TransporteMercadoriasModule({
  currentUserId,
  currentUserName,
  currentUserPhone,
  currentUserMfCode,
  isRegisteredUser,
  isAdmin,
  onRequireAuth,
  onBackToExplore,
}: {
  currentUserId: string;
  currentUserName: string;
  currentUserPhone: string;
  currentUserMfCode: string;
  isRegisteredUser: boolean;
  isAdmin: boolean;
  onRequireAuth: () => void;
  onBackToExplore: () => void;
}) {
  const [tab, setTab] = useState<Tab>('search');
  const [companies, setCompanies] = useState<CargoCompany[]>([]);
  const [vehicles, setVehicles] = useState<CargoVehicle[]>([]);
  const [requests, setRequests] = useState<CargoRequest[]>([]);
  const [notifications, setNotifications] = useState<CargoNotification[]>([]);

  useEffect(() => {
    const u1 = S.subscribeCargoCompanies(setCompanies);
    const u2 = S.subscribeCargoVehicles(null, setVehicles);
    const u3 = S.subscribeAllCargoRequests(setRequests);
    return () => { u1(); u2(); u3(); };
  }, []);

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-white text-[#0A2F5A]">
      <header className="sticky top-0 z-20 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button className="text-sm text-gray-500" onClick={() => window.history.back()}>← Voltar</button>
          <span className="font-bold text-lg">MozFácil — Transporte de Mercadorias</span>
        </div>
        <div className="flex items-center gap-4">
          <button className="relative" aria-label="notificacoes">
            🔔
            {unread > 0 && <span className="absolute -top-1 -right-1 bg-[#FF6B00] text-white text-xs rounded-full px-1.5">{unread}</span>}
          </button>
        </div>
      </header>

      <nav className="flex gap-2 px-4 py-2 border-b border-gray-100">
        {(['search', 'request', 'carrier', 'admin'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded text-sm ${tab === t ? 'bg-[#0A2F5A] text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            {t === 'search' ? 'Pesquisar' : t === 'request' ? 'Solicitar' : t === 'carrier' ? 'Transportador' : 'Admin'}
          </button>
        ))}
      </nav>

      <main className="p-4 max-w-6xl mx-auto">
        {tab === 'search' && (
          <section>
            <h2 className="text-xl font-bold mb-3">Empresas transportadoras</h2>
            <div className="grid gap-3">
              {companies.map((c) => (
                <div key={c.id} className="border rounded p-3">
                  <div className="font-semibold">{c.companyName}</div>
                  <div className="text-sm text-gray-500">{c.province} · {c.district}</div>
                  <div className="text-sm">⭐ {c.rating.toFixed(1)} ({c.reviewsCount}) · {c.totalTrips} corridas</div>
                  <div className="mt-2 flex gap-2">
                    <a href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noreferrer" className="px-3 py-1 bg-green-600 text-white rounded text-sm">WhatsApp</a>
                    <a href={`tel:${c.phone}`} className="px-3 py-1 bg-[#0A2F5A] text-white rounded text-sm">Ligar</a>
                  </div>
                </div>
              ))}
              {companies.length === 0 && <p className="text-gray-500">Nenhuma empresa registada.</p>}
            </div>
          </section>
        )}

        {tab === 'request' && (
          <RequestForm onCreated={() => setTab('search')} />
        )}

        {tab === 'carrier' && (
          <CarrierWorkspace vehicles={vehicles} />
        )}

        {tab === 'admin' && (
          <AdminWorkspace requests={requests} />
        )}
      </main>
    </div>
  );
}

function RequestForm({ onCreated }: { onCreated: () => void }) {
  const [cargoType, setCargoType] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('');
  const [weight, setWeight] = useState('');
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [date, setDate] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const handlePhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setPhotos(Array.from(e.target.files));
  };

  const submit = async () => {
    setSaving(true);
    try {
      await S.createCargoRequest({
        clientMf: 'MF000000',
        clientName: 'Cliente',
        clientPhone: '',
        cargoType,
        description,
        quantity,
        weightKg: Number(weight) || 0,
        pickupLocation: pickup,
        destination,
        preferredDate: date,
        additionalInfo: '',
        photos: [],
      });
      onCreated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-2xl">
      <h2 className="text-xl font-bold mb-3">Solicitar transporte</h2>
      <div className="grid gap-3">
        <input className="border p-2 rounded" placeholder="Tipo de mercadoria" value={cargoType} onChange={(e) => setCargoType(e.target.value)} />
        <textarea className="border p-2 rounded" placeholder="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} />
        <input className="border p-2 rounded" placeholder="Quantidade" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        <input className="border p-2 rounded" placeholder="Peso/tonelagem (kg)" value={weight} onChange={(e) => setWeight(e.target.value)} />
        <input className="border p-2 rounded" placeholder="Local de recolha" value={pickup} onChange={(e) => setPickup(e.target.value)} />
        <input className="border p-2 rounded" placeholder="Destino" value={destination} onChange={(e) => setDestination(e.target.value)} />
        <input className="border p-2 rounded" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <label className="text-sm">Fotografias da mercadoria (opcional)
          <input type="file" multiple accept="image/*" onChange={handlePhotos} className="block mt-1" />
        </label>
        {photos.length > 0 && <div className="text-xs text-gray-500">{photos.length} imagem(ns) seleccionada(s)</div>}
        <button onClick={submit} disabled={saving} className="bg-[#FF6B00] text-white px-4 py-2 rounded disabled:opacity-50">
          {saving ? 'A publicar...' : 'Publicar solicitação'}
        </button>
      </div>
    </section>
  );
}

function CarrierWorkspace({ vehicles }: { vehicles: CargoVehicle[] }) {
  return (
    <section>
      <h2 className="text-xl font-bold mb-3">Painel do transportador</h2>
      <p className="text-gray-500 text-sm mb-3">Gestão de frota e propostas. {vehicles.length} viatura(s) registada(s).</p>
      <div className="grid gap-2">
        {vehicles.map((v) => (
          <div key={v.id} className="border rounded p-2 text-sm">
            {v.brand} {v.model} · {v.plateNumber} · {v.category} · {v.operationalStatus}
          </div>
        ))}
      </div>
    </section>
  );
}

function AdminWorkspace({ requests }: { requests: CargoRequest[] }) {
  return (
    <section>
      <h2 className="text-xl font-bold mb-3">Painel administrativo</h2>
      <p className="text-sm text-gray-500">{requests.length} solicitação(ões) registada(s).</p>
    </section>
  );
}
