# 10 — Security & Risks

**Known risks** (from code inspection):

- **Hardcoded admin email** (`inuxforty@gmail.com`) — INCONSISTENT with role-based admin; review needed. **[CONFIRMED]**
- Firestore rules must be validated via emulator tests; pre-existing test failure in `tests/audit_and_logic.test.ts` (admin email_verified formatting). **[CONFIRMED]**
- Token service disabled path signs out user. **[CONFIRMED]**
- Direct user IDs in referral URLs rejected (good — untrusted). **[CONFIRMED]**
- Consultation credits debits must be server-validated (verify Cloud Functions). **[CONFIRMED]**
- Simulated/placeholder data in some modules — must not be presented as real. **[CONFIRMED]**
- Some modules inactive (`isAvailable false`) but referenced — avoid enabling without verification. **[CONFIRMED]**
- **Private repo blocks Vercel Hobby collaboration** — deployed from original `mozfacil2027` (private); new `mozfacil27` repo created but permission issues. **[CONFIRMED]**
- **Twilio OTP (WhatsApp/SMS premium) requires Blaze plan** — Firebase Auth phone verification works free on Spark. **[CONFIRMED]**
- **esbuild version conflict** — fixed `^0.25.0` → `^0.28.0`, regenerated package-lock.json. **[CONFIRMED]**

**Severity tracking**: maintain in 11-technical-debt.md.