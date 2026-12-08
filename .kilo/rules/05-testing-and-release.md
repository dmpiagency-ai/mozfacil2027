# Testing and Release — MozFácil

- Lint: `npm run lint` (tsc --noEmit).
- Tests: `npm run test` (tsx tests/audit_and_logic.test.ts); firestore rules tests via firebase emulator (if configured).
- Build: `npm run build` (vite build). Dev: `npm run dev` (tsx server.ts).
- Deploy: Vercel (vercel.json). Functions: Firebase Cloud Functions (functions/).
- Before release: lint + tests + build must pass; verify affected flows manually.
- Do not deploy or run production operations without explicit authorization.
