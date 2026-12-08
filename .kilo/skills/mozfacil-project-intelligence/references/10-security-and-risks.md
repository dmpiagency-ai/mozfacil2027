# 10 — Security & Risks

Known risks (from code inspection):
- Hardcoded admin email (inuxforty@gmail.com) — INCONSISTENT with role-based admin; review.
- Firestore rules must be validated via emulator tests.
- Token service disabled path signs out user.
- Direct user IDs in referral URLs rejected (good).
- Consultation credits debits must be server-validated (verify functions).
- Simulated/placeholder data in some modules — must not be presented as real.
- Some modules inactive (isAvailable false) but referenced — avoid enabling without verification.

Severity tracking: maintain in 11-technical-debt.md.
