# MozFácil — visual baseline (repository-grounded)

## Evidence inspected

This baseline was built from the supplied MozFácil ZIP, especially:
- `package.json`
- `src/index.css`
- `src/App.tsx`
- `.kilo/rules/02-development-standards.md`
- `.kilo/skills/mozfacil-project-intelligence/references/09-interface-and-design-system.md`
- `src/components/TransporteMercadoriasModule.tsx`

Re-open these files in the current working tree before implementing. The ZIP is a snapshot, not a guarantee that the live branch is identical.

## Confirmed stack

- React 19
- TypeScript
- Vite
- Tailwind CSS 4 with `@tailwindcss/vite`
- `lucide-react`
- `motion`
- Plus Jakarta Sans and JetBrains Mono imported in `src/index.css`

Do not assume shadcn/ui, Next.js, GSAP, a design-token framework or Playwright is installed. Check `package.json` and project config before using any of them.

## Observed visual values

| Role | Existing value / observation | Guidance |
|---|---|---|
| Main navy | `#041638`, also documented `#0D316E` | Structural surfaces, global identity and primary navigation. |
| Orange accent | `#EA580C`, also documented `#FB923C` | Primary action / emphasis; use with restraint. |
| Global body background | `#F4F7FB` | Existing light app background. |
| Global body foreground | `#0F172A` | Existing body text. |
| Cargo module navy | `#0A2F5A` | Existing module-specific constant; don't automatically replace. |
| Cargo module orange | `#FF6B00` | Existing module-specific constant; review consistency before change. |
| Main font | Plus Jakarta Sans | General interface text. |
| Monospace font | JetBrains Mono | Codes, technical values and tabular identifiers. |

The values are a snapshot of existing code/documentation, not a fully formalized token system. There may be additional colors and local exceptions across components.

## Layout patterns

- `src/App.tsx` owns high-level views/navigation and history handling.
- `src/components/HomeAndSidebar.tsx` contributes home and sidebar experience.
- Modules are composed from components and many are substantial, stateful screens.
- Global top/bottom navigation and floating actions are present. On mobile, check their combined vertical space and overlap with module content.
- Module-specific headers and tab navigation may coexist with the global shell. Avoid duplicate navigation and sticky offsets that obscure content.

## Design debt warning

The supplied CSS entry point defines font, body colors, form min-height and a small number of motion/scroll utilities. It does not prove that a complete centralized token system already exists. Inspect for actual CSS variables, Tailwind theme definitions, repeated class patterns and component conventions before adding tokens. Do not invent a parallel global design system.
