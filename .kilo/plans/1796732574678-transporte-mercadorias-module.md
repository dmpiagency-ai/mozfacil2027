# Plan: Módulo Transporte de Mercadorias (Cargo Transport)

## Goal
Build from scratch the "Transporte de Mercadorias" module — client cargo transport requests, carrier company proposals with dynamic 5-active/5-pending queue, PIN validation, delivery confirmation, ratings, rounds tied to company MF, subscriptions per vehicle, admin panel.

## Context / Patterns
- Follow existing module conventions: types in `src/types/*.ts`, services in `src/services/*Service.ts`, components in `src/components/` or subfolders, Firestore via Firebase, MF identity via `mfIdentityService`.
- Reuse: `StandardModuleSearchBar` + `useStandardModuleSearch`, `EntityRatingAndReviews`, `FloatingRoomButton` (WhatsApp support), admin panel patterns from `rentacar/RentACarAdminPanel.tsx` and `viagens/ViagensAdminPanel.tsx`.
- Collections follow Firestore; security rules in `firestore.rules`.

## Phases

### Phase 1 — Types & Data Model
Create `src/types/transporteMercadorias.ts` with interfaces from prompt §20:
- `CargoCompany` (EMPRESAS_TRANSPORTADORAS)
- `CargoVehicle` + `CargoVehicleCategory` (VIATURAS, CATEGORIAS_VIATURAS)
- `CargoVehicleSubscription` (SUBSCRICOES_VIATURAS)
- `CargoRequest` (SOLICITACOES_TRANSPORTE) with photos
- `CargoProposal` (PROPOSTAS_TRANSPORTE) with states PENDENTE/NOTIFICADA/ATIVA/CANCELADA/ACEITE/ENCERRADA, sequential number
- `CargoNotification` (NOTIFICACOES)
- `CargoService` (SERVICOS_TRANSPORTE) with PIN, delivery confirmation
- `CargoReview` (AVALIACOES)
- `CargoOperationHistory` (HISTORICO_OPERACOES)
- Admin config (pricing table 250–2500 credits)

### Phase 2 — Service Layer
Create `src/services/transporteMercadoriasService.ts`:
- CRUD for companies, vehicles, subscriptions
- Request creation with photo upload
- Proposal submission (max 10, sequential numbering)
- Dynamic queue logic: 5 active + 5 pending, auto-advance on cancel/discard
- Notification system (read/unread, types)
- Proposal accept + close reception
- MF lookup (client provides MF → system shows name + phone only)
- PIN generation (4 digits, single-use, SMS), validation
- Delivery registration + dual confirmation
- Rating + rounds counter on company MF
- Admin config (categories, pricing)
- History logging

### Phase 3 — UI Components
- `TransporteMercadoriasModule.tsx` — main entry (tabs: search / my requests / carrier / admin)
- Company profile header (§3)
- Search bar + filters (§5)
- Request form with photo upload (§6)
- Carrier company registration + vehicle fleet management + vehicle detail form with 4 photo slots + video (§7)
- Subscription status per vehicle (§8)
- Proposal list with queue states, Activate/Discard/Cancel actions (§10-11)
- Notification bell + notification page (§4)
- PIN validation flow (§15)
- Delivery confirmation flow (§16)
- Rating UI (§17)
- Floating WhatsApp support button (§18)
- Admin panel (§19)

### Phase 4 — Integration
- Register module in `ExploreModulesScreen` / navigation (App.tsx)
- MF identity integration (ensure user doc)
- Firestore rules + indexes
- Update docs (references/02, 06, 03)

### Phase 5 — Validation
- Lint + tests + build
- Manual flow verification

## Key Decisions
- Queue: store `queuePosition` and `state` on each proposal; maintain at most 5 ACTIVE/NOTIFICADA. Auto-advance by finding next PENDENTE in sequential order.
- Notifications must distinguish read vs cancelled actions (§10.2 note).
- Rounds counter stored on company MF doc (not vehicle).
- Subscription expiry hides vehicle from search but doesn't block other vehicles.
- Photos stored in Firebase Storage, URLs in Firestore.

## Risks
- Large scope; implement incrementally, validate each phase.
- Firestore rules need careful scoping for public vs owner vs admin.
- SMS delivery for PIN requires backend (Firebase Cloud Functions or existing phoneVerificationService).

## Open Questions
- Should PIN SMS use existing `phoneVerificationService`? (Recommended: yes)
- Card image generation for module card — need to generate an image. (User mentioned "gerar uma imagem para card" — likely a placeholder asset; recommend generating a simple SVG/PNG asset in public/.)

## Out of Scope
- Payment gateway integration beyond existing credits system.
- Real-time GPS tracking (only distance when authorized).

## Validation
- `npm run lint`, `npm run test`, `npm run build`
- Manual: create request → submit proposals → queue advance → accept → PIN → delivery → rating.
