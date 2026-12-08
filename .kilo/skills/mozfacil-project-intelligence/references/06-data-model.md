# 06 — Data Model

Collections (confirmed via App.tsx queries & services):
- professional_profiles, professional_categories, professional_services, professional schedules/media
- companies, company_categories, company_services, company schedules/media/documents
- public_places
- users (MozUser)
- module_external_links
- referral_links, referral_attributions
- user_consultations
- audit_logs
- interactive_rooms
- meeting-related (via meetingService)

Key fields: publicationStatus, reviewStatus, uid/ownerId, province/district/neighborhood, mfCode, credits.

Custom DB id: VITE_FIREBASE_FIRESTORE_DATABASE_ID.

Full schema details: inspect src/types/*.ts and services. Update this doc when schema changes.
