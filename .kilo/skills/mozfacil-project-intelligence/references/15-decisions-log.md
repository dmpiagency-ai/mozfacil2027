# 15 — Decisions Log

Format: Date | Decision | Reason | Module | Impact | Files | Status

2026-12-08 | Add `cargo_transport` (Transporte de Mercadorias) as 10th active production module | New business requirement for cargo transport marketplace | cargo_transport | New module with full proposal queue, PIN validation, delivery confirmation, vehicle docs, Google Maps | `src/data/mozfacilModules.ts`, `src/components/TransporteMercadoriasModule.tsx`, `src/services/transporteMercadoriasService.ts`, `src/types/transporteMercadorias.ts`, `src/App.tsx`, `src/components/ExploreModulesScreen.tsx` | **IMPLEMENTED**

2026-12-08 | MF Profile QR Share feature | User identity sharing via QR code | cross-cutting | New `profile_shares` collection, single-use + 24h TTL, public viewer | `src/services/mfProfileShareService.ts`, `src/components/ProfileShareQrModal.tsx`, `src/components/ProfileShareViewer.tsx`, `src/components/MinhaIdentidadeMfPanel.tsx`, `src/App.tsx`, `src/types/mfProfileShare.ts` | **IMPLEMENTED**

2026-12-08 | Remove client "Solicitar"/"Viagem Protegida" buttons from Txopela | Client only needs WhatsApp + Ligar; protected trip is carrier-initiated | Txopela & Moto Táxi | Simplified client UI | `src/components/TxopelaMotoTaxiModule.tsx` | **IMPLEMENTED**

2026-12-08 | TxopelaProtectedTripConsole: remove mock data, disable intro banner, remove explanatory text blocks | "Seja sutil" directive — convert text to internal logic | Txopela & Moto Táxi | Reduced visual noise, real MF identity props | `src/components/TxopelaProtectedTripConsole.tsx` | **PARTIAL** (audit in progress)

2026-12-08 | TransporteMercadoriasModule mobile viewport refactor | Mobile UX parity with OndeDormir | cargo_transport | Inline segment control, safe-area padding, 44px touch targets, unified elevation, repositioned FAB | `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-08 | TransporteMercadoriasModule header: MF logo → module name + truck icon | Consistent module branding | cargo_transport | Clearer module identification | `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-08 | RentACarModule: useMemo side-effects → useEffect | Fix reload error (filter sync) | Rent-a-Car | Stable filter state on reload | `src/components/RentACarModule.tsx` | **IMPLEMENTED**

2026-12-08 | esbuild `^0.25.0` → `^0.28.0` | Version conflict causing build issues | build | Successful build + lint | `package.json`, `package-lock.json` | **IMPLEMENTED**

2026-12-08 | cargo_transport Explore carousel image: local asset → Cloudinary URL | Missing `/assets/modules/mod_cargo.png` | cargo_transport | Carousel displays correctly | `src/data/mozfacilModules.ts` (CARGO_TRANSPORT_DEFINITION.imagePath) | **IMPLEMENTED**

2026-12-08 | Image uploads moved to service layer (cargo_transport) | Separation of concerns, reusability | cargo_transport | `uploadCargoRequestPhotos`, `uploadCargoVehiclePhotos`, `uploadCargoDeliveryPhotos` in service | `src/services/transporteMercadoriasService.ts`, `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-08 | Google Maps URL helpers (no API key) | Zero-cost location/routing integration | cargo_transport | `buildGoogleMapsUrl`, `buildGoogleMapsDirectionsUrl` | `src/services/transporteMercadoriasService.ts` | **IMPLEMENTED**

2026-12-10 | MF code normalization utility (`src/utils/mfCodeNormalization.ts`) | Reusable formatting for MF code search/input: sequential (MF-10) and company (MF-TR-8010) formats preserved | cargo_transport | Search finds MF codes correctly; input auto-formats digits as MF-N prefix | `src/utils/mfCodeNormalization.ts`, `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-10 | SearchView includes `CargoCompany.mf` in text search | Previously searched only companyName/province/district/neighborhood; MF code was labeled but never searched | cargo_transport | Users can search transportadoras by MF code (exact match after normalization) | `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-10 | Location filters use `mozambiqueLocations.ts` instead of hardcoded `MOZAMBIQUE_PROVINCES` | Canonical location data with real districts/neighborhoods; eliminates data drift | cargo_transport | Province/district dropdowns use authoritative Mozambican location data | `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-10 | Vehicle eligibility uses `isCargoVehicleEligible` + `subscribeCargoSubscriptions` | Previously checked only `operationalStatus === 'disponivel'`; subscription status/end date were ignored | cargo_transport | Vehicles with expired/inactive subscriptions correctly hidden from search results | `src/services/transporteMercadoriasService.ts`, `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-10 | PIN generation uses `crypto.getRandomValues` instead of `Math.random` | Cryptographically secure PIN for cargo service validation | cargo_transport | More secure PIN generation | `src/services/transporteMercadoriasService.ts` | **IMPLEMENTED**

2026-12-10 | UI text updated: PIN not claimed as SMS-delivered | SMS delivery requires Blaze plan + Twilio; not implemented | cargo_transport | Honest UI: PIN "gerado e partilhado" instead of "recebeu por SMS" | `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-10 | SearchView loading/error/empty states | Added loading spinner, error banner, and differentiated empty/no-results messages | cargo_transport | Better UX: users know when data is loading vs no results | `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-10 | Mobile UI fixes: safe-area top padding, sticky header offset, tab scroll hint | Fixed header/nav overlap on mobile notch devices; added scroll indicator for tabs | cargo_transport | No content hidden behind header/nav; tabs indicate scrollability | `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-10 | `subscribeAllCargoProposals` added to service + called in component | Previously `subscribeCargoProposals` (per-request) was defined but never called; proposals state was always empty | cargo_transport | Proposal system now functional: carriers can see and submit proposals | `src/services/transporteMercadoriasService.ts`, `src/components/TransporteMercadoriasModule.tsx` | **IMPLEMENTED**

2026-12-14 | Txopela & Moto Táxi: Eliminate production simulations and unify with MotoSeguroTrip + server endpoints | Production panel had mock passengers, invented GPS/accuracy/battery %, client-only family links, fake OTP bypasses, and local trips | Txopela & Moto Táxi | Unified panel on MotoSeguroTrip/motoSeguroMfService, real watchPosition + Battery API + reference-route deviation (<=50m accuracy), server PIN (`/api/moto-seguro-pin`) with Firestore REST preconditions, server family tracking (`/api/moto-seguro-family-tracking` + `moto_seguro_family_links` SHA-256 hashes + `?viagem_protegida` portal), honest SMS delivery status & deduplication, strict `isAdmin` gating | `src/components/TxopelaProtectedTripConsole.tsx`, `src/components/TxopelaMotoTaxiModule.tsx`, `src/App.tsx`, `src/utils/txopelaSafetySystem.ts`, `src/utils/motoSeguroMfLogic.ts`, `src/services/motoSeguroMfService.ts`, `src/types/motoSeguroMf.ts`, `api/moto-seguro-pin.js`, `api/moto-seguro-family-tracking.js`, `api/moto-seguro-sms.js`, `server.ts`, `firestore.rules`, `firebase-blueprint.json`, `tests/audit_and_logic.test.ts` | **IMPLEMENTED**

2026-12-15 | MF Digital Identity, Profile Share & Moto Seguro Backend Alignment | Eliminate public `mf_phone_index` / `mf_codes` PII exposure, enforce server HMAC phone deduplication, sequential MF issuance, server-validated trusted contact OTP confirmation, single-use CSPRNG hashed share links (`?share_mf=`), and participant-only Moto Seguro server endpoints without deleting legacy records | Cross-cutting Identity & Moto Seguro | Server-authoritative `/api/mf-identity`, `/api/mf-profile-share`, `/api/moto-seguro-trip`, locked `firestore.rules`, zero client `userId` / `maskedPhone` / `safetySharingAutoEnabled` leakage | `api/mf-identity.js`, `api/mf-profile-share.js`, `api/moto-seguro-trip.js`, `functions/src/index.ts`, `src/services/mfIdentityService.ts`, `src/services/mfProfileShareService.ts`, `src/services/motoSeguroMfService.ts`, `src/components/ProfileShareQrModal.tsx`, `src/components/ProfileShareViewer.tsx`, `firestore.rules`, `firebase-blueprint.json` | **IMPLEMENTED**

2026-12-15 | MODO PILOTO Temporário (Email/Google Auth, Carteira de Testes & Monitorização) | Enable real user pilot testing without SMS OTP or real M-Pesa/e-Mola payments while keeping `phoneVerificationStatus: pending`, isolated test credits ledger, environment separation, and PII-minimized admin monitoring | Auth, Credits Wallet & Admin | Email/Password + Google login on existing Firebase UID/MF account, `pilot_wallets` + `pilot_credit_ledger` (`Créditos de teste — sem valor monetário`), `pilot_invites`, admin KPIs & event tracking, hard block on real payments in Pilot and test credits in Production | `src/config/environment.ts`, `api/pilot.js`, `src/services/pilotService.ts`, `src/components/UtenteRegistrationScreen.tsx`, `src/components/HomeAndSidebar.tsx`, `src/components/AdminDashboard.tsx`, `src/App.tsx`, `server.ts`, `firestore.rules`, `firebase-blueprint.json` | **IMPLEMENTED**

(Do not record unconfirmed owner decisions as official.)