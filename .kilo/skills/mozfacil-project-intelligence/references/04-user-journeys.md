# 04 — User Journeys

**Journeys (derived from App.tsx + services):**

- Visitor → browse published profiles/companies/modules (filters by `publicationStatus == 'published'`)
- Sign up → Google auth → `ensureUserDocument` creates `MozUser` with `mfCode`, `credits: 0`
- Update profile → `my_profiles` / `register_edit` views (auth required)
- Provider publishes → registration form → `publicationStatus` workflow (draft → published)
- Client searches → directory + filters + consultation debit (credits deducted via `performDirectConsultationDebit`)
- **Cargo transport client** → creates request (origin/destination/category/capacity/photos) → receives proposals (5 active queue) → selects one → shares PIN → tracks delivery → confirms receipt with photos **[CONFIRMED]**
- **Cargo transport carrier** → browses requests (filters) → submits proposal (price/vehicle/ETA) → validates PIN → uploads vehicle docs → uploads delivery photos → completes round **[CONFIRMED]**
- Referral invite → `?convite=` link → `recordReferralAttribution` (immutable)
- Review link → `?avaliar=` / `?avaliar_empresa=` → open target (no referral attribution)
- Admin → `/admin` dashboard (role 'admin' OR verified email `inuxforty@gmail.com`)
- **MF Profile Share** → user opens MinhaIdentidadeMfPanel → clicks share → QR modal → recipient scans → views profile at `/mf-share/:shareId` (single-use, 24h TTL) **[CONFIRMED]**
- Meeting → `/meeting?roomId=` or `?sala=` → join interactive room (TURN via serverless)

**Detailed step-by-step to be expanded per module during deeper investigation.**