---
name: mozfacil-ui-ux-pro-max
description: MozFácil-specific UI/UX design intelligence for improving, building, reviewing and fixing React/Vite/Tailwind interfaces across the platform. Use for visual design, responsive behavior, forms, navigation, interactions, accessibility, UI consistency, mobile layouts and front-end implementation. Combines the bundled UI/UX Pro Max searchable database with MozFácil's existing visual identity and product rules.
license: MIT
metadata:
  source: "UI/UX Pro Max by Next Level Builder — MIT; adapted for MozFácil"
  project: "MozFácil"
  stack: "React 19, TypeScript, Vite, Tailwind CSS 4, lucide-react, motion"
---

# MozFácil UI/UX Pro Max — Design Intelligence and Implementation Skill

## 1. Purpose

Use this Skill whenever a task changes how MozFácil looks, feels, responds, moves, communicates, or is operated by a person. It applies to the home page, global shell, directories, forms, dashboards, cards, maps, profiles, modals, mobile navigation, module workflows, data visualisation, responsive behavior and accessibility.

This Skill combines the bundled UI/UX Pro Max searchable knowledge base with rules grounded in the MozFácil repository. The searchable catalogue is a design reference, not an authority that overrides the actual product, code, user request, business rules, `AGENTS.md`, or other MozFácil Skills.

Use it together with:
- `.kilo/skills/mozfacil-project-intelligence/SKILL.md` for the real product, modules, journeys, data, architecture and business rules.
- `.kilo/skills/mozfacil-app-compliance-auditor/SKILL.md` when privacy, consent, accessibility, legal transparency, tracking or data rights are affected.

Do not use this Skill alone to change backend, authentication, database, API, payments or infrastructure behavior unless the requested work also changes the interface. The project-intelligence and security rules remain authoritative for those areas.

## 2. MozFácil product and UX context

MozFácil is a Mozambique-focused multi-service digital platform. Its users may be discovering a service, registering as a person or business, publishing a profile, finding transport, booking accommodation, buying or selling, requesting a delivery, joining a meeting, or managing a relationship/social workflow.

Design for practical use in real conditions:
- Mobile-first, including narrow Android screens and variable network quality.
- Clear Portuguese appropriate to Mozambique. Preserve established product terms such as Código MF, Identidade Digital MF, Transportadora, Solicitar, Propostas, Viagem, Entrega and the module's confirmed wording.
- Short, direct labels and instructions; avoid technical language in user-facing copy.
- Visible feedback for loading, saving, failure, pending approval, unavailable service, success and empty results.
- Avoid interfaces that require precision tapping, hover-only interaction, long uninterrupted forms or excessive scrolling.
- Keep public discovery distinct from authenticated/private account operations.
- Treat users, companies, professionals, drivers, passengers, merchants, accommodation owners and administrators as different roles when the module rules require it.

Never invent a business rule to make a layout simpler. Read the relevant module rules and journeys first.

## 3. Confirmed implementation baseline

The supplied MozFácil repository snapshot contains:

| Area | Repository evidence | Rule for implementation |
|---|---|---|
| UI framework | React 19, functional components | Use existing React patterns; do not introduce another UI framework. |
| Language | TypeScript | Maintain types; avoid `any` and unsafe casts where practical. |
| Build/dev | Vite | Preserve Vite and current routing/build setup. |
| Styling | Tailwind CSS 4 via `@tailwindcss/vite`, plus `src/index.css` | Use the existing styling setup; do not migrate Tailwind or add a second styling system. |
| Fonts | Plus Jakarta Sans and JetBrains Mono imported in `src/index.css` | Preserve these unless the owner explicitly approves a typography change. |
| Icons | `lucide-react` | Use the installed icon library; do not use emoji as interface icons. |
| Motion | `motion` package | Prefer existing Motion patterns; do not paste GSAP snippets or add GSAP unless specifically approved. |
| Global surface | Body background `#F4F7FB`, foreground `#0F172A` | Preserve the current light application surface unless a screen has an intentional existing theme. |
| Brand colors | Navy family including `#041638` and `#0D316E`; orange family including `#EA580C` and `#FB923C` | Treat navy as the primary structural color and orange as an action/accent color, subject to existing component usage. |
| Module variation | The cargo module snapshot also uses `#0A2F5A` and `#FF6B00` | Do not bulk-replace module colors; first determine whether a difference is intentional or legacy inconsistency. |
| App shell | Navigation/state is coordinated through `src/App.tsx` and existing home/sidebar components | Preserve current routes, history behavior, global header, bottom navigation and modal conventions. |

This baseline is evidence from the supplied ZIP, not proof that every later working-tree file is identical. Re-open the current source before implementation and update this reference when the repository changes.

## 4. MozFácil visual direction

The default visual direction is **confident, clear, modern, practical and locally understandable**. It should feel like one coherent digital platform, not a collection of unrelated template screens.

### Core visual language

- Navy establishes structure, trust, primary navigation and important surfaces.
- Orange marks primary actions, emphasis and active calls to action; use it with restraint.
- Light neutral surfaces support scanning, cards, forms and long content.
- Use Plus Jakarta Sans for interface text and JetBrains Mono for technical identifiers, codes, references and tabular values where appropriate.
- Use consistent radii, spacing, elevation and borders from existing components. Inspect before inventing new values.
- Prefer clear layout, hierarchy and useful whitespace over decorative blur, excessive gradients, glass effects or multiple competing accents.
- Glassmorphism, gradients, 3D or heavy animation are not defaults. Use them only where the current design or explicit request supports them and where contrast/performance remain acceptable.

### Color discipline

1. Inspect `src/index.css`, current components and the project design-system reference before changing colors.
2. Reuse existing classes, variables and component patterns when available.
3. Do not scatter new raw hex values through JSX for a one-off visual change.
4. If new tokens are genuinely needed, propose semantic names and update the canonical token source consistently.
5. Do not recolor identity marks, maps, status indicators or module-specific symbols without checking their semantic role.
6. Orange must not become the default background for large content areas or every button.
7. Verify contrast for each text/background pairing, including disabled, hover, focus, selected and dark surfaces.

### Typography discipline

- Preserve the installed font pair by default.
- Use a clear hierarchy: page title, section title, field label, supporting text, metadata.
- Avoid tiny mobile labels and dense text blocks.
- Keep identifiers and amounts aligned using tabular/monospaced numerals when appropriate.
- Do not add a new Google Font import without checking performance, privacy implications and existing font loading.

## 5. Mandatory MozFácil workflow before changing UI

### Step A — Understand the task and module

1. Read `AGENTS.md`.
2. Read `.kilo/skills/mozfacil-project-intelligence/SKILL.md`.
3. Identify the module in `references/02-module-inventory.md`.
4. Read the relevant business rules in `references/03-module-business-rules.md` and journey in `references/04-user-journeys.md`.
5. Read `references/09-interface-and-design-system.md` and the actual components involved.
6. For privacy, consent, payment, account or sensitive data UI, read the corresponding security/compliance references too.
7. Identify shared components and global shell dependencies before editing.

### Step B — Diagnose before designing

Record:
- Current screen and user role.
- Intended user goal.
- Existing component and state flow.
- Current design tokens/classes.
- Data and API states that the UI must represent.
- Mobile and desktop behavior.
- Accessibility risks.
- Regression risk to other modules.

When fixing an existing screen, preserve its recognizable structure unless the user asks for a redesign. Fix the actual defect; do not use a small UI request as permission for a broad redesign.

### Step C — Search the bundled design intelligence

Use the local search tool when the task benefits from a pattern, UX rule, style or stack-specific implementation recommendation. Run commands from the repository root using the Skill's absolute or project-relative path:

```bash
python3 .kilo/skills/mozfacil-ui-ux-pro-max/scripts/search.py "mobile service marketplace search filters" --domain ux
python3 .kilo/skills/mozfacil-ui-ux-pro-max/scripts/search.py "React component rendering forms" --stack react
python3 .kilo/skills/mozfacil-ui-ux-pro-max/scripts/search.py "responsive layout form fields Tailwind" --stack html-tailwind
```

Use one focused query with 2–5 meaningful terms. Do not combine `--domain` and `--stack` in one invocation; run separate searches.

Search policy:
- For a new product-wide visual direction or a deliberately new page family, use `--design-system` only as a candidate-generation step.
- The database may return a palette or font pairing that conflicts with MozFácil (for example, purple/green or serif combinations). Reject such output unless the owner explicitly requests a rebrand. Do not persist generated tokens or replace the existing navy/orange baseline automatically.
- Before using `--persist`, `--tokens css`, `--tokens dtcg` or `--force`, inspect the existing project design documentation and token sources. Persist only after an intentional design decision; never overwrite existing decisions without authorization.
- For a targeted component or responsive bug, use one explicit domain such as `ux`, `color`, `typography`, `icons` or `react`.
- For implementation details, use the detected stack (`react` or `html-tailwind`).
- Do not assume that a search result is suitable just because it ranked first; check relevance to MozFácil and the actual screen.
- Retry once with a narrower query if there are no relevant results.
- If no match is found, say so and use clearly labelled general guidance. Never fabricate a database result.
- Do not include secrets, private user records, phone numbers or confidential source code in search queries.

### Step D — Plan the smallest safe change

Prefer the smallest change that fixes the user problem and respects current module behavior.

- Reuse existing components and design tokens.
- Reuse existing state and data services; do not duplicate business logic in JSX.
- Keep visual-only changes separate from data/auth changes where possible.
- Do not add dependencies, component registries, MCP servers, CSS frameworks or animation libraries without a concrete need and owner approval.
- Do not install shadcn/ui or 21st.dev automatically; neither is a confirmed dependency in the supplied MozFácil package.
- Do not introduce a new routing, form, state or data-fetching library to solve a local UI issue.

### Step E — Implement and preserve behavior

Every visible action must map to a real and authorized behavior.

- Buttons must perform their advertised action.
- A loading indicator must reflect a real pending operation.
- Success must only appear after the actual operation succeeds.
- Errors must remain visible and actionable; never convert a database/API failure into a success or empty result.
- Disabled, unavailable, pending, rejected, expired and completed states must be visually distinguishable.
- Do not invent counts, ratings, prices, availability, verification badges or testimonials.
- Do not use local state as a replacement for server-confirmed credits, payments, identity, OTP or service status.
- If backend functionality is unavailable, show an honest unavailable/pending state rather than simulating it.

## 6. Responsive and mobile interaction standards

Mobile-first is the default because many MozFácil journeys happen on phones. Validate at minimum 360, 390, 768, 1024 and 1440 CSS pixels when browser tooling is available.

Required:
- No accidental horizontal page overflow.
- Inputs and important touch targets generally at least 44×44 CSS px.
- Adequate spacing between adjacent controls.
- Labels remain visible; placeholders are not the only labels.
- Content reflows rather than merely shrinking.
- Tab strips may scroll horizontally when intentional, with the active tab reachable and visible.
- Modals and drawers fit small viewports and have a clear close/back action.
- Fixed and sticky elements do not cover form fields, result actions, keyboard focus or bottom content.
- Respect device safe areas with appropriate `env(safe-area-inset-*)` handling where required.
- Do not disable browser zoom.
- Keyboard-open state must not hide the focused input or submit action.
- Preserve the platform's bottom navigation and global support controls, but resolve collisions with module-specific floating buttons.

For forms, use sensible grouping and progressive disclosure. Do not place many unrelated long fields in one dense block. Preserve entered values after recoverable errors.

## 7. Accessibility and interaction quality

Use WCAG 2.2 AA as the implementation target where applicable; do not claim certification solely from a heuristic check.

Check:
- Text contrast: generally 4.5:1 for normal text and 3:1 for large text.
- UI component boundaries and focus indicators have sufficient contrast.
- Visible `:focus-visible` for keyboard users.
- Logical keyboard order and no keyboard traps.
- Accessible name for icon-only buttons.
- Correct semantic buttons, links, inputs, headings, landmarks and labels.
- `aria-live` or status announcements for important asynchronous outcomes where appropriate.
- Errors associated with their fields and explained in plain language.
- Images have descriptive `alt` when informative and empty `alt` when decorative.
- Motion respects `prefers-reduced-motion`.
- Status is not communicated by color alone.
- Focus is not obscured by sticky headers, bottom navigation or dialogs.

Do not add ARIA roles where native HTML semantics already provide the correct behavior. Do not hide focus outlines without a visible replacement.

Read `references/quick-reference.md` for detailed UX guidance and `references/pro-rules.md` for the pre-delivery polish checklist.

## 8. Forms, feedback and high-trust flows

MozFácil contains registration, identity, business, transport, booking, payment, credit, relationship and document workflows. For those flows:

- Make required and optional fields explicit.
- Explain format expectations for MF codes, phone numbers, dates, quantities and amounts.
- Normalize input without corrupting stored identifiers.
- Use inline validation and retain user input on recoverable failures.
- Show the current step when a flow has multiple steps.
- Explain what happens after submission.
- Distinguish local draft, submitted, pending review, approved, rejected, paid, failed and completed states according to the actual data model.
- For payment/subscription screens, show total amount, fees, renewal conditions and cancellation rules only when confirmed by the real commercial configuration.
- Never invent a refund policy, subscription benefit, service SLA or payment confirmation.
- Consent checkboxes must not be preselected or inferred from button clicks; consult the compliance Skill.

## 9. Icons, imagery and brand assets

- Use `lucide-react` icons already installed.
- Prefer a consistent icon size/stroke and pair icon-only actions with accessible names.
- Do not use emoji as substitutes for interface icons.
- Prefer existing MozFácil logos, illustrations and assets over generated replacements.
- Do not modify, recolor or replace logos without checking the source asset and brand rules.
- Use real, licensed imagery; do not use a random stock image as if it represents a real MozFácil provider, company, property or destination.
- Reserve image dimensions/aspect ratios to prevent layout shift.
- Compress appropriately and lazy-load non-critical imagery.

## 10. Animation and perceived performance

Use the existing `motion` package only where interaction benefits from motion. Prefer subtle and meaningful transitions.

- Motion should communicate state, hierarchy or spatial continuity.
- Avoid animation that delays a task, distracts from forms or imitates real backend progress.
- Do not use a timer to fake loading completion, payment, verification or data retrieval.
- Respect reduced-motion preferences.
- Avoid animating layout dimensions when transform/opacity can achieve the effect without layout thrashing.
- Avoid multiple competing pulsing, bouncing or shimmering elements.
- Keep lists and dashboards responsive; avoid rendering large data sets without pagination or virtualization where needed.

## 11. Visual validation — mandatory when tools are available

UI is not complete merely because TypeScript compiles.

When a local browser/Playwright/preview tool is available and permitted:
1. Run the application using the existing project command.
2. Open the exact route or screen changed.
3. Inspect console errors and failed network requests.
4. Capture mobile (360/390) and desktop (1440) screenshots; add tablet if the layout changes materially.
5. Exercise default, focus, hover, selected, disabled, loading, success and error states that apply.
6. Scroll the complete page and verify sticky/fixed elements.
7. Check keyboard-only navigation.
8. Fix findings and re-capture screenshots after fixes.

If no browser tooling is available, do not claim visual validation. Perform source-level checks and clearly report that screenshot/browser verification remains pending. Do not install browsers, MCP servers or new packages without authorization.

A standalone heuristic script is not a full accessibility audit. Contrast sampling, focus checks and screenshot review must be supplemented by manual semantic/keyboard testing where possible.

## 12. Quality gates before reporting completion

Before marking UI work complete:

- [ ] Relevant MozFácil Skill and module rules were read.
- [ ] Existing screen and component patterns were inspected.
- [ ] Search results were relevant or fallback was disclosed.
- [ ] No unrelated module or global visual system was changed.
- [ ] Mobile layout works at narrow widths.
- [ ] No unintended horizontal overflow.
- [ ] Labels, focus, keyboard and accessible names are handled.
- [ ] Loading, empty, error and success states are truthful.
- [ ] No fake data, fake metrics or fake success was introduced.
- [ ] Existing navigation and data flows remain intact.
- [ ] `npm run lint`, `npm run test` and `npm run build` were run when the change warrants them.
- [ ] Browser screenshots/interaction checks were completed, or explicitly marked pending.
- [ ] Documentation and the MozFácil interface reference were updated if a durable design decision changed.

## 13. Reporting format

Return:
1. Screen/module changed.
2. User problem addressed.
3. Existing design patterns reused.
4. Files changed.
5. UX and accessibility improvements.
6. Responsive viewports checked.
7. Browser/console/network validation result.
8. Lint/test/build result.
9. Remaining visual or external dependencies.
10. Any design-system decision that needs owner approval.

Classify findings as BLOCKER / HIGH / MEDIUM / LOW. Never claim WCAG compliance, production readiness or real functionality without evidence.

## 14. Bundled design intelligence and attribution

The `data/` directory and `scripts/` are the UI/UX Pro Max search engine and curated design knowledge base from Next Level Builder, distributed under the included MIT License. Keep the license and attribution when redistributing this Skill.

Use the bundled references and search engine as decision support. Do not copy design examples blindly or apply a generic SaaS template to MozFácil. MozFácil's current code, business context, existing visual identity and user goals take precedence.
