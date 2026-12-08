# Data Integrity — MozFácil

- Firestore collections (confirmed): professional_profiles, professional_categories, professional_services, professional schedules/media; companies, company_categories, company_services, company schedules/media/documents; public_places; users; module_external_links; referral_links/attributions; consultations; audit_logs; interactive_rooms.
- Custom Firestore database id via VITE_FIREBASE_FIRESTORE_DATABASE_ID.
- Never delete collections/documents without impact analysis.
- Publication status workflow must be preserved.
- Referral attribution immutability must be preserved.
- Credit debits must remain server-validated.
- Schema changes require updating references/06-data-model.md + decisions log.
