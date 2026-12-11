# 12 — Deployment & Environment

- Dev: `npm run dev` (tsx server.ts, port default 3000) — **fixed port 3000 conflict** (killed process 6476). **[CONFIRMED]**
- Build: `npm run build` (vite build) → dist/.
- Preview: `npm run preview`.
- Deploy: Vercel (`vercel.json`). Functions: Firebase (`functions/`).
- Env: `VITE_FIREBASE_*` (see security rules). `.env.example` present.
- **Vercel Hobby plan** — requires public repo for collaboration; currently deploying from private `mozfacil2027`. **[CONFIRMED]**
- **esbuild** — `^0.28.0` (was `^0.25.0`, caused version conflict). **[CONFIRMED]**
- **npm install** — requires `--legacy-peer-deps` for Vercel deploy. **[CONFIRMED]**
- Do not run production ops without authorization.