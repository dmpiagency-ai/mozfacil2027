# MOZFÁCIL Project Intelligence — Investigation & Documentation Plan

## Goal

Perform a deep, evidence-based reverse-engineering of the MOZFÁCIL repository and produce a permanent knowledge base plus a Kilo Code skill, AGENTS.md, project rules, and kilo.jsonc configuration — without modifying any functional code, DB, or running operations.

## Context (confirmed so far)

- Stack: React 19 + Vite 8 + TypeScript 7, Express server, Firebase (Auth + Firestore), Tailwind 4, motion, lucide-react.
- Firebase config: `firebase-applet-config.json`, custom Firestore database id via `VITE_FIREBASE_FIRESTORE_DATABASE_ID`.
- Main app shell: `src/App.tsx` (~huge), SPA routing via `window.history`.
- Module registry: `src/data/mozfacilModules.ts` — 12 original modules + 2 extra (imoveis_residencias, viagens_mocambique). 9 active production modules.
- Active production modules: Profissionais e Serviços, Empresas e Instituições, MOZ MODA, Onde Dormir, Heart Link, Txopela & Moto Táxi, Rent-a-Car, Residências e Terrenos, Viagens Moçambique.
- Admin hardcoded email: `inuxforty@gmail.com` (verified).
- Mozambique phone validation: +258, operators 82-87.
- Tests: `tests/audit_and_logic.test.ts`, `firestore.rules.test.ts`. Lint = `tsc --noEmit`, test = `tsx tests/audit_and_logic.test.ts`.

## Scope & Constraints

- Read-only investigation. No functional code changes. No DB writes. No commits/push.
- Only create documentation files under `.kilo/`, `AGENTS.md`, `kilo.jsonc` (if missing), and the plan file.
- Redact all secrets; document env var names + purpose only.

## Phased Work Plan

### Phase 1 — Product truth discovery
- Read README/docs (none found yet), `metadata.json`, `security_spec.md`, `firebase-blueprint.json`, `firebase.json`, `firestore.rules`, `vercel.json`, `.env.example`, `AGENTS.md` if exists.
- Inspect git log (recent commits) for product intent.
- Catalogue modules from `mozfacilModules.ts` + cross-check against actual component/service files.
- Classify facts as CONFIRMED / IMPLEMENTED-NOT-VERIFIED / INFERRED / UNKNOWN / INCONSISTENT / OBSOLETE.

### Phase 2 — Module mapping
For each of the 9 active + relevant legacy modules, produce per-module analysis:
name/purpose, problem solved, audience, user types, pages/components, routes/entry points, features, end-to-end flow, business rules, fields/forms, validations, states/transitions, data stored, collections/docs, APIs/services, permissions, cross-module relations, tech deps, issues, unfinished features, unknown rules.
Files to inspect: `src/components/*Module*.tsx`, `src/services/*Service.ts`, `src/types/*.ts`, `src/utils/*Logic*.ts`.

### Phase 3 — Business logic
- Extract rules from services, utils, App.tsx, firestore.rules, tests.
- Document each rule: RULE/CONDITION/ACTOR/RESULT/RESTRICTIONS/EVIDENCE/STATE.
- Focus: who creates/edits/deletes records; auth-gated actions; approval flows; server-side validation; error/cancellation behavior; consultation credits/debits; referral links immutability; publication status workflow.

### Phase 4 — Users & journeys
- Visitor, account creator, profile updater, provider publishing, client searching, requester, publisher manager, admin.
- Derive from App.tsx navigation + services. Document entry point, actions, pages, data, validations, system responses, state changes, errors, expected result, next step.

### Phase 5 — Technical reverse engineering
- Frontend: React/Vite/TS, folder structure, routes, reusable components, state mgmt, services/hooks, forms, error handling, responsiveness, visual system.
- Backend: Express `server.ts`, `api/*`, Firebase Functions `functions/src/index.ts`.
- Firebase: auth, firestore db id, collections, indexes, security rules, functions.
- Infra: GitHub, Vercel, Cloudflare (if any), env vars, build/deploy, dev/prod.
- Output: architecture map + data model + APIs/integrations + auth/permissions docs.

### Phase 6 — Contradictions & risks
- Duplicate functionality, contradictory rules, incompatible data structures, impossible states, missing validation, wrong permissions, auth gaps, broken integrations, nonexistent endpoints, simulated data, UI actions without implementation, stale code.
- Severity: CRITICAL/HIGH/MEDIUM/LOW with impact.

### Phase 7 — Permanent knowledge base
Create directory structure (adapt, don't overwrite existing):
```
MOZFÁCIL/ (or repo root)
├── AGENTS.md
├── kilo.jsonc
├── .kilo/rules/{00-project-identity,01-business-logic,02-development-standards,03-security-rules,04-data-integrity,05-testing-and-release}.md
└── .kilo/skills/mozfacil-project-intelligence/
    ├── SKILL.md
    └── references/{00-product-overview,...,15-decisions-log}.md
```
Only create files with real content. No empty placeholders.

### Phase 8 — Kilo skill
- `SKILL.md` with valid YAML frontmatter (name + description).
- Operational manual: understand-before-acting, consult docs, identify module, respect rules, check cross-module deps, preserve architecture, identify risks, isolated changes, test affected flows, update docs on new findings, log decisions, avoid contradicting confirmed rules.
- SKILL.md is an index pointing to references; references organized by task type.

### Phase 9 — AGENTS.md + kilo.jsonc
- AGENTS.md = entry point: what MozFácil is, where docs live, main skill, rules to respect, how to consult knowledge, how to work, how to avoid incompatible changes. Include the 10 mandatory rules.
- kilo.jsonc: preserve existing if present; create minimal valid config if absent; reference rules.

### Phase 10 — Evolving memory
- Document maintenance mechanism: update docs/skill when new rules/endpoints/data/permissions/integrations/contradictions/deps discovered. Decisions log format: date, decision, reason, module, impact, files, status.

### Phase 11 — Kilo compatibility validation
- Verify AGENTS.md at root, skill path recognized, SKILL.md metadata valid, references exist, relative paths work, kilo.jsonc valid, rules referenced, no conflicting old configs.
- Provide instructions to reload Kilo context.

### Phase 12 — Limits
- Investigation + documentation only. No functional changes, no migration, no DB ops, no commits/push.

### Phase 13 — Final report
Sections A–J as specified: product understanding, functional map, business rules, architecture, problems, docs created, skill, rules configured, limitations, preparation for development.

## Key Files to Inspect (non-exhaustive)

- `src/App.tsx`, `src/firebase.ts`, `src/server.ts`, `src/main.tsx`, `src/index.css`
- `src/data/mozfacilModules.ts`, `src/data/mozambiqueLocations.ts`
- `src/services/*.ts` (mozfacilService, mfIdentityService, meetingService, txopelaService, rentACarService, imoveisService, ondeDormirService, viagensService, motoSeguroMfService, interactiveRoomService, customBairroService, registrationArchitectureService, phoneVerificationService)
- `src/types/*.ts`
- `src/utils/*`
- `src/components/*` (AdminDashboard, *Module, *Form, *Detail, HomeAndSidebar, ExploreModulesScreen, PublicPlaceFlow, meeting/*, imoveis/*, viagens/*, rent-a-car? )
- `functions/src/index.ts`, `functions/package.json`
- `api/*.js`
- `firestore.rules`, `firebase.json`, `firebase-blueprint.json`, `firebase-applet-config.json`
- `security_spec.md`, `metadata.json`, `vercel.json`, `vite.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `.env.example`
- `tests/audit_and_logic.test.ts`, `firestore.rules.test.ts`
- git log

## Validation

- Run `npm run lint` (tsc --noEmit) and `npm run test` after any doc-only changes? Docs don't affect lint. Run lint to confirm no accidental code changes.
- Verify JSON validity of kilo.jsonc.
- Verify YAML frontmatter parses.
- Verify all referenced paths exist.

## Risks

- Very large codebase; App.tsx alone is huge. Investigation must be incremental and evidence-tagged.
- Some modules may be partially implemented or simulated; must not be presented as real.
- Hardcoded admin email and external links may be obsolete; mark as INFERRED/UNKNOWN where appropriate.
- Must not expose secrets from firebase-applet-config or env.

## Deliverables

1. `.kilo/rules/*.md` (6 files)
2. `.kilo/skills/mozfacil-project-intelligence/SKILL.md` + `references/*.md` (16 files)
3. `AGENTS.md` (root)
4. `kilo.jsonc` (if missing; else append references)
5. Final report (sections A–J) in plan/response.

## Open Questions (for owner validation)

- Which of the 12 original modules are still intended for production vs. deprecated?
- Payment/billing activation authorization and provider.
- Admin email rotation policy.
- Data retention and privacy policy.
- Whether simulated/placeholder data should be removed or completed.
- Priority order of unfinished modules.
- Official domain and environment split.

## Execution Notes

- Because investigation is massive, split into sub-tasks: (a) infra/config, (b) modules/services/types, (c) business rules from code+rules+tests, (d) journeys, (e) risks, (f) docs+skill+config.
- Use explore agents in parallel for independent areas.
- Maintain evidence tags throughout.
- Do not begin functional development.
