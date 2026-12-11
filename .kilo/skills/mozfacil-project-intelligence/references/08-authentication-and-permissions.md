# 08 — Authentication & Permissions

- Auth provider: Firebase Auth, Google sign-in (popup/redirect) + phone verification.
- User doc: `ensureUserDocument(user)` creates `MozUser` with `mfCode`, `credits: 0`, `role` (default 'user').
- Admin: `mozUser.role === 'admin'` **OR** verified email `inuxforty@gmail.com` (hardcoded in App.tsx + firestore.rules).
- Protected views (`my_profiles`, `register_edit`, `admin`) redirect unauthenticated to directory.
- ABAC: public queries filter `publicationStatus == 'published'`; admin queries broader.
- Token service disabled handling (`isTokenServiceDisabledError`) clears session.
- Phone validation: +258, prefixes 82-87 (`src/firebase.ts` `validateMozambiquePhone`).
- **MF Profile Share viewer (`/mf-share/:shareId`)** — public access, no auth required; single-use enforced via `usedAt` timestamp; 24h TTL via `expiresAt` **[CONFIRMED]**

**Risks** (INCONSISTENT):
- Hardcoded admin email (`inuxforty@gmail.com`) — conflicts with role-based admin; needs owner review.
- Admin email must be verified (`email_verified == true`) in Firestore rules — formatting issue in test (see `tests/audit_and_logic.test.ts` pre-existing failure).