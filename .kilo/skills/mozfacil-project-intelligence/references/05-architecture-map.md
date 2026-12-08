# 05 — Architecture Map

Frontend: React 19 SPA, Vite 8, TS 7, Tailwind 4, motion, lucide-react. Routing via window.history (no react-router). Main shell `src/App.tsx`.

Backend: Express `server.ts`; serverless `api/*.js` (turn-ice-servers, turn-credentials, moto-seguro-sms, meeting-assistant); Firebase Cloud Functions `functions/src/index.ts`.

Firebase: Auth (Google + phone), Firestore (custom DB id), storage (implied). Config `firebase-applet-config.json` + env overrides.

Infra: Vercel (vercel.json), GitHub, Firebase. Env vars documented in security rules.

Data flow: Firestore real-time onSnapshot in App.tsx; services wrap writes; utils contain pure logic.
