export type CargoVehicleCategory =
  | 'ligeiro_carga'
  | 'comercial_ligeiro'
  | 'camiao_medio'
  | 'camiao_pesado'
  | 'basculante'
  | 'especializado';

export type CargoVehicleOperationalStatus = 'disponivel' | 'em_servico' | 'indisponivel' | 'suspensa';

export type CargoSubscriptionStatus = 'ativa' | 'expirada' | 'suspensa' | 'pendente';

export type CargoProposalState =
  | 'PENDENTE'
  | 'NOTIFICADA'
  | 'ATIVA'
  | 'CANCELADA'
  | 'ACEITE'
  | 'ENCERRADA';

export type CargoRequestStatus =
  | 'ABERTA'
  | 'EM_PROPOSTAS'
  | 'ACEITE'
  | 'EM_SERVICO'
  | 'CONCLUIDA'
  | 'CANCELADA';

export type CargoServiceStatus =
  | 'GERADO'
  | 'PIN_VALIDADO'
  | 'EM_TRANSITO'
  | 'ENTREGUE_PENDENTE_CONFIRMACAO'
  | 'CONCLUIDO'
  | 'CANCELADO';

export interface CargoCompany {
  id: string;
  mf: string;
  companyName: string;
  logoUrl: string;
  mainPhotoUrl: string;
  phone: string;
  whatsapp: string;
  province: string;
  district: string;
  municipality: string;
  neighborhood: string;
  verified: boolean;
  rating: number;
  reviewsCount: number;
  totalTrips: number;
  totalRecommendations: number;
  createdAt: string;
  updatedAt: string;
}

export interface CargoVehicleCategoryConfig {
  id: string;
  name: string;
  key: CargoVehicleCategory;
  monthlyCredits: number;
  active: boolean;
  sortOrder: number;
}

export const CARGO_VEHICLE_CATEGORY_DEFAULTS: CargoVehicleCategoryConfig[] = [
  { id: 'cat_ligeiro_carga', name: 'Ligeiros de carga', key: 'ligeiro_carga', monthlyCredits: 250, active: true, sortOrder: 1 },
  { id: 'cat_comercial_ligeiro', name: 'Comerciais ligeiros', key: 'comercial_ligeiro', monthlyCredits: 500, active: true, sortOrder: 2 },
  { id: 'cat_camiao_medio', name: 'Camiões médios', key: 'camiao_medio', monthlyCredits: 1000, active: true, sortOrder: 3 },
  { id: 'cat_basculante', name: 'Basculantes', key: 'basculante', monthlyCredits: 1500, active: true, sortOrder: 4 },
  { id: 'cat_camiao_pesado', name: 'Camiões pesados', key: 'camiao_pesado', monthlyCredits: 2000, active: true, sortOrder: 5 },
  { id: 'cat_especializado', name: 'Transporte especializado', key: 'especializado', monthlyCredits: 2500, active: true, sortOrder: 6 },
];

export interface CargoVehicle {
  id: string;
  companyId: string;
  companyMf: string;
  category: CargoVehicleCategory;
  brand: string;
  model: string;
  plateNumber: string;
  color: string;
  capacityKg: number;
  tonnage: number;
  description: string;
  photoFrontal: string;
  photoLateral: string;
  photoInterior: string;
  photoPneus: string;
  videoUrl: string;
  operationalStatus: CargoVehicleOperationalStatus;
  subscriptionStatus: CargoSubscriptionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CargoVehicleSubscription {
  id: string;
  vehicleId: string;
  companyId: string;
  companyMf: string;
  credits: number;
  startDate: string;
  endDate: string;
  paymentStatus: 'pago' | 'pendente' | 'expirado';
  active: boolean;
}

export interface CargoRequestPhoto {
  url: string;
  name: string;
}

export interface CargoRequest {
  id: string;
  clientMf: string;
  clientName: string;
  clientPhone: string;
  cargoType: string;
  description: string;
  quantity: string;
  weightKg: number;
  pickupLocation: string;
  destination: string;
  preferredDate: string;
  additionalInfo: string;
  photos: CargoRequestPhoto[];
  status: CargoRequestStatus;
  proposalsReceptionOpen: boolean;
  receptionClosedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CargoProposal {
  id: string;
  requestId: string;
  companyId: string;
  companyMf: string;
  companyName: string;
  vehicleId: string;
  vehicleLabel: string;
  vehicleCategory: CargoVehicleCategory;
  vehicleCapacityKg: number;
  sequentialNumber: number;
  price: number;
  estimatedDays: number;
  additionalConditions: string;
  submittedAt: string;
  state: CargoProposalState;
  activatedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  acceptedAt: string | null;
}

export interface CargoNotification {
  id: string;
  recipientMf: string;
  senderMf: string;
  requestId: string | null;
  proposalId: string | null;
  serviceId: string | null;
  type: string;
  message: string;
  createdAt: string;
  read: boolean;
  actionState: 'none' | 'pending' | 'done';
}

export interface CargoService {
  id: string;
  proposalId: string;
  requestId: string;
  clientMf: string;
  clientName: string;
  clientPhone: string;
  companyMf: string;
  companyName: string;
  vehicleId: string;
  vehicleLabel: string;
  cargoDescription: string;
  pickupLocation: string;
  destination: string;
  agreedPrice: number;
  preferredDate: string;
  preferredTime: string;
  pin: string;
  pinValidated: boolean;
  pinValidatedAt: string | null;
  status: CargoServiceStatus;
  deliveryRegisteredAt: string | null;
  deliveryPhotos: string[];
  clientConfirmedAt: string | null;
  transporterConfirmedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CargoReview {
  id: string;
  serviceId: string;
  clientMf: string;
  companyMf: string;
  rating: number;
  recommendation: boolean;
  createdAt: string;
}

export interface CargoOperationHistory {
  id: string;
  userMf: string;
  entity: string;
  entityId: string;
  operation: string;
  previousState: string | null;
  newState: string | null;
  createdAt: string;
}

export interface CargoAdminConfig {
  id: string;
  categories: CargoVehicleCategoryConfig[];
  updatedAt: string;
  updatedBy: string;
}

export const CARGO_PROPOSAL_STATES_LABELS: Record<CargoProposalState, string> = {
  PENDENTE: 'Pendente',
  NOTIFICADA: 'Notificada',
  ATIVA: 'Activa',
  CANCELADA: 'Cancelada',
  ACEITE: 'Aceite',
  ENCERRADA: 'Encerrada',
};

export const CARGO_REQUEST_STATUS_LABELS: Record<CargoRequestStatus, string> = {
  ABERTA: 'Aberta',
  EM_PROPOSTAS: 'Em propostas',
  ACEITE: 'Aceite',
  EM_SERVICO: 'Em serviço',
  CONCLUIDA: 'Concluída',
  CANCELADA: 'Cancelada',
};

export const MAX_PROPOSALS_PER_REQUEST = 10;
export const ACTIVE_PROPOSALS_LIMIT = 5;
