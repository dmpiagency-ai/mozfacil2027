# 05 — Architecture Map

**Frontend**: React 19 SPA, Vite 8, TS 7, Tailwind 4, motion, lucide-react. Routing via `window.history` (no react-router). Main shell `src/App.tsx` (~1400+ lines, high coupling — see technical debt).

**Backend**: Express `server.ts`; serverless `api/*.js` (turn-ice-servers, turn-credentials, moto-seguro-sms, meeting-assistant); Firebase Cloud Functions `functions/src/index.ts`.

**Firebase**: Auth (Google + phone), Firestore (custom DB id via `VITE_FIREBASE_FIRESTORE_DATABASE_ID`), Storage (implied). Config `firebase-applet-config.json` + env overrides.

**Infra**: Vercel (`vercel.json`), GitHub, Firebase. Env vars documented in security rules.

**Data flow**: Firestore real-time `onSnapshot` in App.tsx; services wrap writes; utils contain pure logic.

**New service layer additions** **[CONFIRMED]**:
- `src/services/transporteMercadoriasService.ts` — cargo request/proposal/delivery CRUD, photo/video uploads (`uploadCargoRequestPhotos`, `uploadCargoVehiclePhotos`, `uploadCargoDeliveryPhotos`), Google Maps helpers (`buildGoogleMapsUrl`, `buildGoogleMapsDirectionsUrl`)
- `src/services/mfProfileShareService.ts` — QR share link create/resolve, TTL enforcement

**Module components**: `src/components/*Module.tsx` for each active module; subcomponents under `imoveis/`, `viagens/`, `meeting/`.

**Type definitions**: `src/types/transporteMercadorias.ts`, `src/types/mfProfileShare.ts`.