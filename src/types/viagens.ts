export type ViagensUserTab = 'search' | 'my_trips' | 'carrier' | 'admin';

export type CarrierApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type PayoutVerificationStatus = 'pending' | 'verified' | 'rejected';

export type CarrierSubscriptionStatus = 'active' | 'expired' | 'suspended' | 'pending';

export type PayoutAccountType = 'bank_account' | 'mpesa' | 'emola' | 'other';

export interface CarrierBankAccount {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  nib: string;
}

export interface CarrierMobileWallet {
  number: string;
  holderName: string;
}

export interface CarrierPayoutAccounts {
  bankAccount: CarrierBankAccount;
  mpesa: CarrierMobileWallet;
  emola: CarrierMobileWallet;
  otherWallets: string;
}

export interface SubscriptionPaymentRecord {
  id: string;
  amountMzn: number;
  periodStartIso: string;
  periodEndIso: string;
  method: string;
  reference: string;
  paidAtIso: string;
  recordedByAdminId: string;
}

export interface CarrierSubscription {
  status: CarrierSubscriptionStatus;
  monthlyFeeMzn: number;
  startAtIso: string;
  endAtIso: string;
  lastPaymentId: string;
  paymentHistory: SubscriptionPaymentRecord[];
}

export interface ViagensCarrier {
  id: string;
  ownerId: string;
  companyName: string;
  nuit: string;
  licenseNumber: string;
  address: string;
  province: string;
  district: string;
  phone: string;
  whatsapp: string;
  email: string;
  logoUrl: string;
  responsibleName: string;
  responsibleRole: string;
  approvalStatus: CarrierApprovalStatus;
  rejectionReason: string;
  payoutAccounts: CarrierPayoutAccounts;
  payoutVerified: boolean;
  payoutVerificationStatus: PayoutVerificationStatus;
  payoutRejectionReason: string;
  subscription: CarrierSubscription;
  createdAtIso: string;
  updatedAtIso: string;
}

export type SeatLayoutType = 'coach_2_2' | 'coaster_2_1' | 'minibus_3_row';

export interface ViagensVehicle {
  id: string;
  carrierId: string;
  ownerId: string;
  name: string;
  brandModel: string;
  plateNumber: string;
  vehicleType: string;
  totalSeats: number;
  seatLayout: SeatLayoutType;
  amenities: string[];
  active: boolean;
}

export type TripStatus = 'active' | 'departed' | 'completed' | 'cancelled';

export interface SeatLockRecord {
  seatNumber: number;
  reservationId: string;
  userId: string;
  expiresAtMs: number;
}

export interface ViagensTrip {
  id: string;
  carrierId: string;
  carrierOwnerId: string;
  carrierName: string;
  carrierLogoUrl: string;
  vehicleId: string;
  vehicleLabel: string;
  originProvince: string;
  originTerminal: string;
  destinationProvince: string;
  destinationTerminal: string;
  departureDate: string; // YYYY-MM-DD
  departureTime: string; // HH:MM
  estimatedArrivalTime: string; // HH:MM
  pricePerSeatMzn: number;
  totalSeats: number;
  seatLayout: SeatLayoutType;
  amenities: string[];
  occupiedSeats: number[];
  seatLocks: SeatLockRecord[];
  status: TripStatus;
  notes: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type ReservationStage =
  | 'seat_locked'
  | 'stage1_mozfacil_pending'
  | 'stage1_mozfacil_confirmed'
  | 'stage2_carrier_pending'
  | 'confirmed_ticket_issued'
  | 'cancelled'
  | 'expired'
  | 'refunded_stage1';

export type StagePaymentStatus =
  | 'unpaid'
  | 'pending_verification'
  | 'confirmed'
  | 'rejected'
  | 'refunded';

export type ViagensPaymentMethod = 'credits_balance' | 'mpesa' | 'emola' | 'bank_transfer';

export interface ViagensReservation {
  id: string;
  tripId: string;
  carrierId: string;
  carrierOwnerId: string;
  carrierName: string;
  passengerUserId: string;
  passengerMzfId: string;
  passengerName: string;
  passengerPhone: string;
  originProvince: string;
  originTerminal: string;
  destinationProvince: string;
  destinationTerminal: string;
  departureDate: string;
  departureTime: string;
  estimatedArrivalTime: string;
  seatNumbers: number[];
  seatCount: number;
  pricePerSeatMzn: number;
  ticketTotalMzn: number;
  creditsPerSeat: number;
  mozfacilFeeCredits: number;
  stage: ReservationStage;
  stage1Status: StagePaymentStatus;
  stage1PaymentMethod: ViagensPaymentMethod | '';
  stage1OperationRef: string;
  stage1ConfirmedBy: string;
  stage1ConfirmedAtIso: string;
  stage2Status: StagePaymentStatus;
  stage2PaymentMethod: Exclude<ViagensPaymentMethod, 'credits_balance'> | '';
  stage2TargetAccountType: PayoutAccountType | '';
  stage2OperationRef: string;
  stage2ConfirmedBy: string;
  stage2ConfirmedAtIso: string;
  ticketId: string;
  mfCode: string;
  lockExpiresAtMs: number;
  cancellationReason: string;
  refundReference: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type ViagensTransactionKind =
  | 'mozfacil_credit_fee'
  | 'carrier_ticket_payment'
  | 'carrier_monthly_subscription'
  | 'mozfacil_fee_refund';

export type ViagensTransactionStatus = 'pending' | 'confirmed' | 'rejected' | 'refunded';

export interface ViagensFinancialTransaction {
  id: string;
  reservationId: string;
  tripId: string;
  carrierId: string;
  carrierOwnerId: string;
  payerUserId: string;
  recipientType: 'mozfacil' | 'carrier';
  kind: ViagensTransactionKind;
  amountMzn: number;
  creditsAmount: number;
  paymentMethod: string;
  operationReference: string;
  status: ViagensTransactionStatus;
  verifiedByActorId: string;
  notes: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type DigitalTicketStatus = 'valid' | 'used' | 'cancelled';

export interface ViagensDigitalTicket {
  id: string;
  reservationId: string;
  tripId: string;
  carrierId: string;
  carrierOwnerId: string;
  carrierName: string;
  passengerUserId: string;
  passengerMzfId: string;
  passengerName: string;
  mfCode: string;
  qrPayload: string;
  verificationHash: string;
  originProvince: string;
  originTerminal: string;
  destinationProvince: string;
  destinationTerminal: string;
  departureDate: string;
  departureTime: string;
  estimatedArrivalTime: string;
  seatNumbers: number[];
  seatCount: number;
  pricePerSeatMzn: number;
  ticketTotalMzn: number;
  mozfacilFeeCredits: number;
  stage1Status: 'confirmed';
  stage2Status: 'confirmed';
  status: DigitalTicketStatus;
  issuedAtIso: string;
  validatedAtIso: string;
  validatedByActorId: string;
  validatedByActorName: string;
  updatedAtIso: string;
}

export type BoardingValidationColor = 'green' | 'red' | 'orange';

export interface ViagensBoardingValidationLog {
  id: string;
  ticketId: string;
  mfCode: string;
  tripId: string;
  carrierId: string;
  carrierOwnerId: string;
  validatorActorId: string;
  validatorActorName: string;
  resultColor: BoardingValidationColor;
  statusLabel: string;
  reason: string;
  scannedInput: string;
  createdAtIso: string;
}

export interface ViagensAuditEntry {
  id: string;
  actorId: string;
  actorName: string;
  category: 'carrier' | 'financial' | 'reservation' | 'boarding' | 'config';
  action: string;
  targetId: string;
  details: string;
  createdAtIso: string;
}

export interface ViagensAdminConfig {
  id: string;
  officialWhatsappNumber: string;
  officialWhatsappLabel: string;
  creditsPerSeat: number;
  mozfacilOfficialMpesa: string;
  mozfacilOfficialEmola: string;
  mozfacilOfficialBankInfo: string;
  defaultMonthlyFeeMzn: number;
  reservationHoldMinutes: number;
  updatedAtIso: string;
  updatedByAdminId: string;
}

export const VIAGENS_DEFAULT_ADMIN_CONFIG: ViagensAdminConfig = {
  id: 'official_settings',
  officialWhatsappNumber: '258840000000',
  officialWhatsappLabel: 'Apoio Oficial Viagens Moçambique',
  creditsPerSeat: 50,
  mozfacilOfficialMpesa: '',
  mozfacilOfficialEmola: '',
  mozfacilOfficialBankInfo: '',
  defaultMonthlyFeeMzn: 1500,
  reservationHoldMinutes: 15,
  updatedAtIso: '',
  updatedByAdminId: '',
};

export interface ViagensSearchFilters {
  originProvince: string;
  destinationProvince: string;
  departureDate: string;
  passengerCount: number;
}
