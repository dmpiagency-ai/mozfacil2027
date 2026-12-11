# MozFácil — responsive and interaction checklist

## Viewports to inspect

| Tier | Width | Main risk |
|---|---:|---|
| Small phone | 360 px | Labels, narrow inputs, sticky header + bottom nav. |
| Common phone | 390 px | Main production mobile layout. |
| Large phone / small tablet | 430–480 px | Excessive stretch and awkward card widths. |
| Tablet | 768 px | Navigation transition, two-column forms and cards. |
| Laptop | 1024 px | Sidebar, content width and dense lists. |
| Desktop | 1440 px | Max-width, whitespace and content hierarchy. |

## Check every screen

- [ ] No unintended page-level horizontal scroll.
- [ ] Intentional horizontal tabs remain discoverable and can be scrolled.
- [ ] Global header, module header, tabs and bottom navigation do not collide.
- [ ] Fixed support/meeting controls do not cover content.
- [ ] Last field and final action remain visible above the bottom navigation.
- [ ] Keyboard-open viewport keeps the focused field and primary action reachable.
- [ ] Tap areas are comfortably usable (target around 44×44 CSS px where practical).
- [ ] Text does not clip, truncate critical information or overlap icons.
- [ ] Cards reflow; they do not merely compress to unreadable widths.
- [ ] Dialogs/drawers fit the viewport and can be closed with keyboard/back affordances.
- [ ] Safe-area insets are considered for fixed bottom/top elements.
- [ ] Reduced motion is respected.

## Sticky/fixed element review

Measure the actual rendered header and navigation height instead of hardcoding guessed offsets. Test scrolling at top, middle and bottom. Confirm focus is not hidden behind sticky regions. Prefer one coherent scroll container per screen and avoid nested scroll areas unless there is a strong product reason.

## Interaction states

For every primary control check: default, hover (pointer devices), keyboard focus, active, disabled, loading, success and failure as applicable. On touch screens, do not rely on hover to reveal actions.
