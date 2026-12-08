# 13 — File & Component Index (key paths)

- src/App.tsx — main shell, routing, state, Firestore listeners
- src/firebase.ts — Firebase init, phone validation, error helpers
- src/data/mozfacilModules.ts — module registry
- src/data/mozambiqueLocations.ts — geo data
- src/services/*Service.ts — data access per module
- src/types/*.ts — domain types
- src/utils/* — pure logic (validation, recommendations, safety)
- src/components/* — UI modules/forms/details
- src/components/meeting/*, imoveis/*, viagens/* — module subcomponents
- functions/src/index.ts — Cloud Functions
- api/*.js — serverless endpoints
- firestore.rules — security rules
- tests/audit_and_logic.test.ts, firestore.rules.test.ts
- server.ts — Express server
