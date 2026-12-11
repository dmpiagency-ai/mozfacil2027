# MozFácil — module UX patterns

## Shared shell

Before changing a module, inspect how it is mounted from `src/App.tsx` and how it coexists with global navigation, back behavior, sidebar, floating Meeting/support actions and module routes.

Do not:
- Create a new global bottom bar for an individual module.
- Add a second back button if the shell already provides one, unless the local journey requires it.
- Let sticky module tabs overlap the page title or global header.
- Let floating buttons cover the last form field, result card or primary CTA.
- break history/deep-link behavior.

## Directory and discovery modules

Typical tasks include search, category selection, location hierarchy, cards, filters, detail pages, favorites and contact actions. Verify each field and filter against the actual service and data model. Search failures must not be silently rendered as zero results. Preserve loading, empty, error and no-match states as different states.

## Registration and identity

Use persistent visible labels, explain accepted formats, show inline errors and preserve entered values on recoverable failures. A code, phone number or identity field may need normalization; do not silently alter the canonical stored identifier. The UI must distinguish a saved draft from a submitted/verified/approved record. Consent and verification state must reflect server-backed results.

## Booking, transport and delivery workflows

Represent each real status clearly and in the same vocabulary as the domain model. Avoid a generic green success treatment for pending, requested, accepted, in-progress, delivered, confirmed, cancelled and rejected. Show only actions authorized for the current user and current state. A button must not imply that a backend operation succeeded until it returns successfully.

## Business and provider profiles

Distinguish draft, pending approval, published, suspended and rejected states. Do not invent verification badges, rating totals, availability or completed service counts. Keep public profile data separate from private contacts/documents.

## Relationship, chat, room and meeting experiences

Be careful with presence, invitation links, user discovery, private messages, identity visibility, microphone/camera permissions, credit consumption and connection states. Distinguish a real connected state from a local preview or a pending permission. Do not hide permission errors or imply that a remote participant has joined before server/session evidence confirms it.

## Admin interfaces

Use clear information hierarchy, filters, readable tables/cards, explicit destructive confirmations and audit context. UI visibility is not authorization: server and Firestore rules must decide permissions. Never add an admin-only control relying exclusively on a client-side `isAdmin` boolean.

## Mozambique context

Use the project's location source and canonical province/district/neighborhood data. Do not invent location names or flatten hierarchical selection. Preserve local phone formatting and currency conventions already used in the relevant module. User-facing copy should remain clear Portuguese consistent with established project terminology.
