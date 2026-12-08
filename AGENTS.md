# MozFácil — Agent Entry Point

MozFácil is a Mozambique-focused multi-module digital platform (React 19 + Vite + Firebase). See `.kilo/skills/mozfacil-project-intelligence/SKILL.md` for the operational manual.

## Official documentation

- Project rules: `.kilo/rules/*.md`
- Skill: `.kilo/skills/mozfacil-project-intelligence/SKILL.md`
- References: `.kilo/skills/mozfacil-project-intelligence/references/*.md`

## Mandatory rules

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

## How to work

Before any change: identify affected module (references/02), read its rules (references/03), check journeys (references/04), data (references/06), auth (references/08), risks (references/10). Run `npm run lint` and `npm run test`. Update docs when discovering new info. Log decisions in references/15-decisions-log.md. Do not commit/push unless explicitly requested.

## Compatibility

AGENTS.md is at repo root. Skill at `.kilo/skills/mozfacil-project-intelligence/`. Rules referenced via kilo.jsonc.
