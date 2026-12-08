# 12 — Deployment & Environment

- Dev: `npm run dev` (tsx server.ts, port default).
- Build: `npm run build` (vite build) → dist/.
- Preview: `npm run preview`.
- Deploy: Vercel (vercel.json). Functions: Firebase (`functions/`).
- Env: VITE_FIREBASE_* (see security rules). `.env.example` present.
- Do not run production ops without authorization.
