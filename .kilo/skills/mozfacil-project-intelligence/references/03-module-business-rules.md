# 03 — Module Business Rules

**Per-module detailed rules:**

- **Profissionais e Serviços**: professional profiles with categories/services/schedules/media; publicationStatus workflow; consultation credits debit (`performDirectConsultationDebit`, `performEmergencyDirectCallDebit`); referral attribution (`createOrGetReferralLink`, `recordReferralAttribution`, `resolveImmutableIncomingReferralLink`); reviews (`?avaliar=`). **[CONFIRMED]**
- **Empresas e Instituições**: company profiles with categories/services/schedules/media/documents; public places registration; publicationStatus. **[CONFIRMED]**
- **MOZ MODA / Onde Dormir / Heart Link / Txopela / Rent-a-Car / Residências e Terrenos / Viagens Moçambique**: dedicated *Module components + services; interactive rooms supported via `?sala=`. **[CONFIRMED]**
- **Transporte de Mercadorias (cargo_transport)** **[CONFIRMED]**:
  - Cargo request creation: client specifies origin/destination (province/district/neighborhood), category, capacity (kg), description, photos (via `uploadCargoRequestPhotos` service)
  - Proposal system: carriers submit proposals with price, vehicle details, ETA; **dynamic queue: 5 active + 5 pending** per request; older pending promoted when active slot frees; max 10 proposals per request
  - Client selects proposal → PIN generated (cryptographically secure via `crypto.getRandomValues`) → carrier must validate PIN to start trip
  - Delivery confirmation: carrier uploads delivery photos (via `uploadCargoDeliveryPhotos`), client confirms receipt, transporter confirms completion
  - Carrier vehicle documentation: frontal, lateral, interior, pneus photos + video (via `uploadCargoVehiclePhotos`)
  - Google Maps integration: `buildGoogleMapsUrl` (location), `buildGoogleMapsDirectionsUrl` (routing) — map buttons on cards
  - Search filters: **Código MF** (normalized via `normalizeMfCode`/`formatMfCodeForInput`), province/district/neighborhood, category, capacity range
  - MF code format: sequential (MF-10) or company (MF-TR-8010); normalization preserves full company codes, formats digits as MF-N
  - Rounds tracking on company MF profile
  - Vehicle eligibility: `isCargoVehicleEligible(v, sub)` — requires `operationalStatus === 'disponivel'`, active subscription, subscription endDate not passed
  - Subscription required: vehicles with `subscriptionStatus !== 'ativa'` or expired subscriptions are not shown as available
  - Real-time subscriptions: `subscribeCargoCompanies`, `subscribeCargoVehicles`, `subscribeCargoSubscriptions`, `subscribeAllCargoProposals`, `subscribeCargoRequests`, `subscribeCargoServices`, `subscribeCargoNotifications`
- **MozFácil Meeting**: videoconferencing via `/meeting`, interactive rooms, TURN credentials via serverless. **[CONFIRMED]**
- **MF Profile QR Share** **[CONFIRMED]**:
  - `createProfileShareLink(profileId, profileType, ownerId)` → shareId (URL-safe)
  - `getProfileShareData(shareId)` → resolves profile data + owner MF code
  - Single-use + 24h TTL enforced in Firestore (`profile_shares` collection)
  - `ProfileShareQrModal` generates QR via `api.qrserver.com`
  - `ProfileShareViewer` at `/mf-share/:shareId` (public, no auth required)
- **Public Places/Institutions**: registration flow creates `public_places` docs with reviewStatus. **[CONFIRMED]**
- **Referrals**: direct user IDs in URL rejected (untrusted); immutable incoming link resolution. **[CONFIRMED]**
- **Reviews**: incoming links (`?avaliar=` / `?avaliar_empresa=`) open target without generating referral attribution. **[CONFIRMED]**

See `src/services/*Service.ts` and `src/utils/*` for authoritative logic. Update this doc when rules are confirmed/changed.