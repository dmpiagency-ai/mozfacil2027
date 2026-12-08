# Business Logic — MozFácil (summary)

Key confirmed behaviors (evidence in src/services/mozfacilService.ts, src/utils/*, firestore.rules, tests/audit_and_logic.test.ts):

- Auth: Google sign-in via Firebase; user doc ensured on login (`ensureUserDocument`).
- Publication workflow: profiles/companies have `publicationStatus` (published/draft/etc.); public queries filter `publicationStatus == 'published'`.
- Consultation credits: debits performed via `performDirectConsultationDebit` / `performEmergencyDirectCallDebit`; cost formatting via `getConsultationCreditCostFormatted`, `PRICING_CONFIG`.
- Referrals: links (`createOrGetReferralLink`), attribution (`recordReferralAttribution`), immutable incoming link resolution (`resolveImmutableIncomingReferralLink`); direct user IDs in URL rejected as untrusted.
- Reviews: incoming review links (`?avaliar=` / `?avaliar_empresa=`) open target without generating referral attribution.
- Admin: role 'admin' or hardcoded verified email; admin-only screens gated in App.tsx.
- Phone: Mozambique +258 validation (src/firebase.ts `validateMozambiquePhone`).
- Module external links stored in `module_external_links` collection.
- Public places/institutions registration flow.
- Interactive rooms via URL params (`?sala=` / `meetingRoom`).

Detailed per-module rules: see skill references/03-module-business-rules.md. Unknown rules requiring owner validation: references/14-open-questions.md.
