# 07 — APIs & Integrations

- Express server (`server.ts`) — main backend entry
- Serverless `api/*.js`:
  - `turn-ice-servers`, `turn-credentials` — WebRTC TURN for meetings
  - `moto-seguro-sms` — Txopela protected trip SMS (Twilio, requires Blaze)
  - `meeting-assistant` — meeting AI helper
- Firebase Cloud Functions (`functions/src/index.ts`) — server-validated credit debits, admin ops
- Firebase Auth, Firestore, Storage
- External module URLs (configurable via admin + `module_external_links` collection)
- Google GenAI (`@google/genai`) dependency present — usage TBD
- **Google Maps** — URL-based integration (no API key required): `buildGoogleMapsUrl(lat, lng, label)`, `buildGoogleMapsDirectionsUrl(origin, destination)` — used in cargo_transport for location/map buttons **[CONFIRMED]**
- **QR Code generation** — via `api.qrserver.com` (external, no key) for MF Profile Share **[CONFIRMED]**

Verify each integration's status before relying on it.