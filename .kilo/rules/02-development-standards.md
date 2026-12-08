# Development Standards — MozFácil

- Language: TypeScript (strict-ish; lint = `tsc --noEmit`). React 19 functional components.
- Styling: Tailwind 4. Keep existing visual identity (navy #0D316E / orange #EA580C).
- State: local React state in App.tsx; Firestore real-time via onSnapshot.
- Services in `src/services/*Service.ts`; types in `src/types/*`; utils in `src/utils/*`.
- No new dependencies without justification. No commits/push unless explicitly requested.
- Preserve existing routing/navigation patterns (history API).
- Test changes with `npm run lint` and `npm run test`.
- Do not remove data/structures without impact analysis.
- No comments unless asked.
