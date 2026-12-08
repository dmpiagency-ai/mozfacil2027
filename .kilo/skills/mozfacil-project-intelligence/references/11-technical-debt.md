# 11 — Technical Debt

- Large monolithic App.tsx (~1400+ lines) — high coupling.
- Hardcoded admin email.
- Inactive modules still in registry with external URLs empty.
- Module numbering inconsistencies (original 12 vs active 9).
- Some UI actions may lack backend persistence (verify per module).
- No CI config visible; tests manual.
- Update this doc as debt items are found/resolved.
