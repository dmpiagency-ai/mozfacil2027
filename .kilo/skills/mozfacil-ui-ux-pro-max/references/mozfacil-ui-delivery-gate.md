# MozFácil — UI delivery gate

A UI change is ready to report only when the applicable checks below have evidence.

## Source and behavior
- [ ] Current code and module rules inspected.
- [ ] Only intended module/screen changed, unless dependencies justify more.
- [ ] Existing business logic and navigation preserved.
- [ ] No fake success, fake data, fake metrics or unsupported claims added.
- [ ] Error, loading, empty and disabled states are coherent.

## Responsive and accessibility
- [ ] 360/390 mobile widths checked where browser tools are available.
- [ ] Tablet and desktop checked when layout is affected.
- [ ] No unintended horizontal overflow.
- [ ] Keyboard focus visible and order logical.
- [ ] Controls have accessible names and labels.
- [ ] Contrast checked for text and controls.
- [ ] Reduced motion considered.
- [ ] Sticky/fixed elements do not obscure focus or content.

## Engineering checks
- [ ] `npm run lint` run where practical.
- [ ] `npm run test` run where practical.
- [ ] `npm run build` run where practical.
- [ ] Console errors/network failures checked in browser when available.
- [ ] Screenshots reviewed after implementation when browser tooling is available.
- [ ] No new dependency without justification and approval.
- [ ] Documentation updated for durable design decisions.

## Evidence reporting

Use one of these labels:
- VERIFIED IN BROWSER
- SOURCE-REVIEWED, BROWSER CHECK PENDING
- AUTOMATED CHECK PASSED
- NOT VERIFIED

Never describe a heuristic contrast scan as full WCAG conformance. Never say a layout is mobile-tested if no mobile viewport was opened.
