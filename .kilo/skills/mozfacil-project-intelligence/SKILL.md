---
name: mozfacil-project-intelligence
description: Understand and maintain the real MozFácil product context, modules, business rules, user journeys, architecture, data model, security constraints and development conventions. Use this skill before planning, modifying, debugging, creating, refactoring or testing any MozFácil feature or module.
---

# MozFácil Project Intelligence — Operational Manual

## Prime directive

Never modify a MozFácil feature without first understanding current behavior. Never ignore a confirmed business rule. Never present simulated data as real. Never compromise other modules. Never expose credentials.

## How to use this skill

1. Read `AGENTS.md` (repo root) first.
2. Identify the affected module using `.kilo/skills/mozfacil-project-intelligence/references/02-module-inventory.md`.
3. Read the module's business rules: `references/03-module-business-rules.md`.
4. Read user journeys if flow changes: `references/04-user-journeys.md`.
5. For data changes: `references/06-data-model.md` + `references/08-authentication-and-permissions.md`.
6. For architecture: `references/05-architecture-map.md` + `references/07-apis-and-integrations.md`.
7. For UI: `references/09-interface-and-design-system.md`.
8. Check risks: `references/10-security-and-risks.md` + `references/11-technical-debt.md`.
9. Consult file index: `references/13-file-and-component-index.md`.
10. Unknowns: `references/14-open-questions.md`. Decisions: `references/15-decisions-log.md`.

## Task → reference map

- Module change → 02, 03, 04, 13
- Firestore/data change → 05, 06, 08, 10
- Auth change → 08, 04, 10
- UI change → 09, 02, 13
- Bug fix → 05, 03, 11, 10
- New feature → 01, 02, 03, 04, 06, 08, 15
- Deploy/env → 12
- Testing → 05, 11

## Working rules (mandatory)

1. No feature modified without understanding current logic.
2. No module changed without evaluating dependencies.
3. No confirmed business rule ignored without explicit decision.
4. No simulated functionality presented as real.
5. No data/structure removed without impact analysis.
6. No change may break other modules.
7. No integration assumed functional without verification.
8. No credentials exposed.
9. No paid/billing operations activated without authorization.
10. Tests must cover affected functionality.

## After changes

Update relevant reference docs and the decisions log in the same task when you discover new rules, endpoints, data structures, permissions, integrations, contradictions, or dependencies.

## Evidence tags

CONFIRMED / IMPLEMENTED-NOT-VERIFIED / INFERRED / UNKNOWN / INCONSISTENT / OBSOLETE. Never upgrade an inference to a confirmed rule.
