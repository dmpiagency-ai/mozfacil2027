# 08 — Authentication & Permissions

- Auth provider: Firebase Auth, Google sign-in (popup/redirect) + phone verification.
- User doc: `ensureUserDocument(user)` creates MozUser.
- Admin: `mozUser.role === 'admin'` OR verified email `inuxforty@gmail.com`.
- Protected views (my_profiles, register_edit, admin) redirect unauthenticated to directory.
- ABAC: public queries filter published; admin queries broader.
- Token service disabled handling (isTokenServiceDisabledError) clears session.
- Phone validation: +258, prefixes 82-87 (src/firebase.ts).

Risks: hardcoded admin email; needs owner review.
