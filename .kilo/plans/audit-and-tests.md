# Plan: Refatorar UI de texto para lógica interna — Txopela e outros módulos

## Goal
Converter fluxos "Viagem Protegida" e outros cartões/funcionalidades que hoje são texto na interface em lógica interna da app, sem poluir a UI com contexto explicativo.

## Escopo
- Módulo Txopela & Moto Táxi: `TxopelaProtectedTripConsole.tsx` (2101 linhas, mock data hardcoded "Amina Mussá", "Carlos Mussá"), `TxopelaMotoTaxiModule.tsx`.
- Outros módulos com texto em vez de lógica: a identificar via auditoria.

## Diagnóstico (Viagem Protegida)
- Componente tem ~2100 linhas com dados mock hardcoded (passageiro, contacto familiar, OTP esperado).
- UI exibe texto explicativo extenso ("PIN + GPS + Rede de Confiança", "Viagem Protegida (PIN + GPS + Rede de Confiança)").
- Lógica de segurança (PIN, GPS, SOS, rede de confiança) já existe em `src/utils/txopelaSafetySystem.ts` e `src/utils/moduleSecurityVerification.ts` — mas a UI não a consome; usa estado local mock.
- Cliente não deve ver fluxo de geração de viagem (já removido botão "Solicitar"/"Viagem Protegida" no commit 284dbd1).

## Decisões necessárias (perguntar ao utilizador)
1. A "Viagem Protegida" deve ser acessível apenas ao mototaxista (admin/driver view) ou também ao cliente via link/QR?
2. Os dados mock ("Amina Mussá") devem ser substituídos por dados reais do utilizador logado (MF identity)?
3. O console deve ser simplificado para um fluxo de 3 passos (gerar viagem → validar PIN → concluir) em vez de formulário longo?

## Tarefas (ordenadas)
1. Refatorar `TxopelaProtectedTripConsole.tsx`: remover mock data, ligar a `mfIdentityService` para passageiro real.
2. Simplificar UI: substituir texto explicativo por ícones + tooltips curtos; lógica em `txopelaSafetySystem.ts`.
3. Garantir que o console só é acessível ao mototaxista (gating por role/MF).
4. Auditar outros módulos por texto-em-vez-de-lógica:
   - `MinhaIdentidadeMfPanel.tsx` (textos explicativos longos)
   - `RentACarModule`, `ViagensMocambiqueModule`, `ImoveisModule` (labels redundantes)
   - `TransporteMercadoriasModule` (placeholder text)
5. Criar checklist de "texto vs lógica" por módulo.

## Validação
- `npm run lint`, `npm run test`, `npm run build`.
- Teste manual: mototaxista gera viagem → PIN validado → concluída, sem texto explicativo na UI.
- Verificar que cliente não acede ao console de viagem protegida.

## Open Questions
- Quais outros "cards" específicos o utilizador quer que sejam auditados? (ex: Heart Link, Onde Dormir, MOZ MODA)
- Preferência de UX: tooltips vs modais vs nada?

## Riscos
- Refatoração grande do console (2101 linhas) pode quebrar fluxo de segurança.
- Mock data pode estar a ser usado em testes; verificar antes de remover.
