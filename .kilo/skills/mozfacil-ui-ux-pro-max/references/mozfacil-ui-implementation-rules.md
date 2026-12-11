# MozFácil — UI implementation rules

## Change scope

1. Identify the exact module, screen and component.
2. Inspect parent/child composition and shared shell.
3. Read the component's service and TypeScript model where UI state depends on data.
4. Search for an existing reusable component/pattern before creating one.
5. Keep the patch focused; no unrelated redesign or global refactor.

## State and data integrity

- UI state must not become the source of truth for authentication, permissions, payments, credits, identity, OTP, booking or delivery state.
- Do not add optimistic UI unless rollback and server reconciliation are implemented.
- Preserve loading/error/empty states distinctly.
- Use the existing service layer; do not scatter Firestore operations in presentational components.
- Do not change schema or service behavior under the label of a visual fix.

## Component implementation

- React functional components and TypeScript.
- Prefer small, named components when a file already has a clear component structure.
- Keep props typed and purposeful.
- Use `lucide-react` icons consistently.
- Use the existing `motion` package only where it fits the existing project patterns.
- Tailwind CSS 4 classes are the default style mechanism; retain existing CSS conventions.
- Avoid one-off absolute positioning for layout-critical content.
- Use semantic HTML before ARIA workarounds.
- Do not add global styles that unintentionally affect other modules.

## Visual system changes

Before introducing a reusable token or component, search the repository for an equivalent. If a durable global decision is made, update the project interface/design-system reference and this Skill's baseline. Do not silently establish one module's local color or radius as the global standard.

## Performance

- Reserve dimensions for images/video/media.
- Lazy-load noncritical below-the-fold media.
- Avoid expensive filters/backdrop blur on large mobile surfaces.
- Avoid unnecessary re-renders and unstable list keys.
- Debounce expensive search where suitable without making the UI feel delayed.
- Keep interactions responsive on mid-range devices and slower connections.
