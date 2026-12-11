# 09 — Interface & Design System

- Tailwind 4, custom palette: navy `#041638`/`#0D316E`, orange `#EA580C`/`#FB923C`.
- Components in `src/components`; module subcomponents under `imoveis/`, `viagens/`, `meeting/`.
- Motion (motion) for animations; lucide-react icons.
- Responsive breakpoints sm/xs; mobile-first.
- Preserve existing visual identity; do not redesign without authorization.

**Recent UI refactors** **[CONFIRMED]**:
- **TransporteMercadoriasModule**: mobile viewport optimizations — removed duplicate header, replaced tab bar with OndeDormir-style inline segment control, added safe-area padding (`pb-[env(safe-area-inset-bottom)]`), 44px minimum touch targets, unified card elevation/typography scale, repositioned WhatsApp FAB (`bottom-[calc(5rem+env(safe-area-inset-bottom))]`), Firebase backend preserved
- **TransporteMercadoriasModule header**: replaced MF logo with module name "Transporte de Mercadorias" + truck icon (lucide-react)
- **TxopelaProtectedTripConsole**: removed mock data ("Amina Mussá", "Carlos Mussá"), replaced with real MF identity props; disabled intro banner; removed explanatory text blocks (intro banner, admin subtitle, security notice, trusted contact explanation) — "seja sutil" directive
- **MinhaIdentidadeMfPanel**: QR modal integrated (`ProfileShareQrModal`), explanatory text removed
- **TxopelaMotoTaxiModule**: client-side "Solicitar"/"Viagem Protegida" buttons removed (client only has WhatsApp + Ligar)
- **ExploreModulesScreen**: `cargo_transport` slide added to carousel with Cloudinary image

**Design principle**: "seja sutil" — convert text-heavy interfaces to internal logic + icons/tooltips; reduce visual noise.