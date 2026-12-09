# Plan: MF Profile Share Link via QR Code

## Goal
Logged-in user generates a QR code encoding a link to their own MF profile. Another user scanning/opening the link reaches the owner's profile after a security confirmation, and the link expires (single-use + TTL).

## Data Model (new collection `mf_profile_share_links`)
- id (token, random 24+ chars)
- ownerUid, ownerMfCode
- createdAt, expiresAt (TTL, default 24h)
- used (bool), usedByUid, usedAt
- revoked (bool)
- securityConfirmed (bool)

## Service (`src/services/mfProfileShareService.ts`)
- `createProfileShareLink(ownerUid, ownerMfCode, ttlHours?)` → token + URL
- `resolveProfileShareLink(token)` → { valid, ownerMfCode, displayName?, expired, used }
- `confirmProfileShareAccess(token, viewerUid)` → marks used + expired, logs audit
- `revokeProfileShareLink(token, ownerUid)`

## UI
- In Minha Identidade MF panel: "Gerar QR Code do meu perfil" button → modal showing QR image + copy link + expiry countdown + revoke.
- App.tsx URL param handler: detect `?mf_share=<token>` → fetch link → if valid show security confirmation modal ("Deseja visualizar o perfil de <nome>? Acesso registado.") → on accept reveal public profile card (name, masked phone, province) → mark used/expired. On expired/used → show "Link expirado ou já utilizado".
- Reuse `lookupPublicMfCode` for profile data (no PII leak).

## Dependencies
- Add `qrcode` + `@types/qrcode` for client-side QR rendering (justified: no existing QR lib).

## Security
- Single-use + TTL + revocation.
- Viewer must be authenticated? Recommended: require login to view (so usage is attributable). Mark usedByUid.
- No raw phone/address exposed (only public projection).

## Validation
- npm run lint, npm run test, npm run build
- Manual: generate QR → open link in incognito → confirm → profile shown → reopen link → "expired/used".
