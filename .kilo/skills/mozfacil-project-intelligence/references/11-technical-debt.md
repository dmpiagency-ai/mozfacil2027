# 11 — Technical Debt

- Large monolithic App.tsx (~1400+ lines) — high coupling.
- Hardcoded admin email (`inuxforty@gmail.com`).
- Inactive modules still in registry with external URLs empty.
- Module numbering inconsistencies (original 12 vs active 10 — `cargo_transport` is 13 in registry but 10 in carousel).
- Some UI actions may lack backend persistence (verify per module).
- No CI config visible; tests manual (`npm run test` → `tsx tests/audit_and_logic.test.ts`).
- **TxopelaProtectedTripConsole** — 2101 lines, still has extensive text-heavy UI that should be internal logic/icons; audit in progress. **[CONFIRMED]**
- **TransporteMercadoriasModule** — comprehensive refactor completed (search filters, image uploads via service layer, Google Maps, validation, vehicle photo/video, delivery photos); verify all flows end-to-end. **[IMPLEMENTED-NOT-VERIFIED]**
- **RentACarModule** — useMemo side-effects converted to useEffect (filter sync fix). **[CONFIRMED]**
- Pre-existing test failure unrelated to recent changes (firestore.rules admin email_verified formatting).

Update this doc as debt items are found/resolved.