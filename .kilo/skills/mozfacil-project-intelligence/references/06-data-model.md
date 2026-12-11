# 06 — Data Model

**Collections** (confirmed via App.tsx queries & services):

- professional_profiles, professional_categories, professional_services, professional schedules/media
- companies, company_categories, company_services, company schedules/media/documents
- public_places
- users (MozUser)
- module_external_links
- referral_links, referral_attributions
- user_consultations
- audit_logs
- interactive_rooms
- meeting-related (via meetingService)
- **profile_shares** (MF Profile QR sharing: shareId, profileId, profileType, ownerId, createdAt, usedAt, expiresAt) **[CONFIRMED]**
- **cargo_companies** (transport companies: id, mf, companyName, phone, whatsapp, province, district, neighborhood, verified, rating, totalTrips, ...) **[CONFIRMED]**
- **cargo_vehicles** (vehicles: companyId, companyMf, category, brand, model, plateNumber, capacityKg, operationalStatus, subscriptionStatus, ...) **[CONFIRMED]**
- **cargo_subscriptions** (subscriptions: vehicleId, companyId, companyMf, credits, startDate, endDate, paymentStatus, active) **[CONFIRMED]**
- **cargo_requests** (requests: clientMf, clientName, clientPhone, cargoType, description, quantity, weightKg, pickupLocation, destination, preferredDate, photos, status, ...) **[CONFIRMED]**
- **cargo_proposals** (proposals: requestId, companyId, companyMf, companyName, vehicleId, vehicleCategory, price, estimatedDays, state, sequentialNumber, ...) **[CONFIRMED]**
- **cargo_notifications** (notifications: recipientMf, senderMf, requestId, proposalId, serviceId, type, message, read, ...) **[CONFIRMED]**
- **cargo_services** (services: proposalId, requestId, clientMf, companyMf, vehicleId, agreedPrice, pin, pinValidated, status, deliveryPhotos, clientConfirmedAt, transporterConfirmedAt, ...) **[CONFIRMED]**
- **cargo_reviews** (reviews: serviceId, clientMf, companyMf, rating, recommendation, createdAt) **[CONFIRMED]**
- **cargo_history** (operation history: userMf, entity, entityId, operation, previousState, newState, createdAt) **[CONFIRMED]**
- **cargo_admin_config** (admin config: categories, updatedAt, updatedBy) **[CONFIRMED]**

**Key fields**: publicationStatus, reviewStatus, uid/ownerId, province/district/neighborhood, mfCode, credits.

**Custom DB id**: `VITE_FIREBASE_FIRESTORE_DATABASE_ID`.

**New type definitions** **[CONFIRMED]**:
- `src/types/transporteMercadorias.ts`: CargoCompany, CargoVehicle, CargoVehicleSubscription, CargoRequest, CargoProposal, CargoService, CargoReview, CargoNotification, CargoOperationHistory, CargoAdminConfig, CargoVehicleCategory, CargoProposalState, CargoRequestStatus, CargoServiceStatus
- `src/types/mfProfileShare.ts`: ProfileShareData, ProfileShareLink
- `src/utils/mfCodeNormalization.ts`: normalizeMfCode, formatMfCodeForInput, mfCodeMatchesSearch, isMfCodeSearch, isSequentialMfCode, isCompanyMfCode, getSequentialMfNumber

Full schema details: inspect `src/types/*.ts` and services. Update this doc when schema changes.