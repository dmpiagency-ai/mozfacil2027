# 00 — Product Overview

MozFácil is a Mozambique-focused multi-module digital platform connecting users to local professionals, companies, services, accommodation, transport, fashion, relationships, real estate, and interprovincial travel. Single React SPA + Firebase backend + Express server + optional Cloud Functions.

**Confirmed from code**: module registry (`src/data/mozfacilModules.ts`), **10 active production modules** (was 9; added `cargo_transport`), auth via Google Firebase, Firestore data layer, consultation credits, referrals, reviews, admin dashboard, **MF Profile QR sharing** (`mfProfileShareService.ts`, `ProfileShareQrModal.tsx`, `ProfileShareViewer.tsx`), **interactive meeting rooms** via URL params.

**Implemented-not-verified**: `cargo_transport` module fully functional with 5-active/5-pending proposal queue, PIN validation, delivery confirmation, vehicle photo/video upload, delivery photos, Google Maps integration.

**Inferred** (not confirmed by owner): one-stop local marketplace hub; revenue via credits/referrals.

**Unknown**: official mission statement, target metrics, roadmap — see open-questions.md.

**Inconsistent**: admin email hardcoded (`inuxforty@gmail.com`) vs role-based admin.