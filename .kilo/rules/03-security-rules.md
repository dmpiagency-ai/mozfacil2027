# Security Rules — MozFácil

- Never expose credentials, tokens, passwords, API keys, or firebase-applet-config secrets. Document env var NAMES only.
- Env vars: VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID, VITE_FIREBASE_FIRESTORE_DATABASE_ID.
- Firestore security rules in `firestore.rules`; tests in `firestore.rules.test.ts`.
- Zero-Trust ABAC: public queries filter by publicationStatus; admin gated by role/email.
- Auth errors sanitized via `toUserFriendlyError` / `formatFirebaseAuthError` — never leak raw Firestore JSON.
- Direct user IDs in referral URLs rejected (untrusted).
- Do not weaken firestore.rules without explicit decision + test.
- Admin email hardcoded — treat as INCONSISTENT/risk; changes need owner approval.
