# Plan: Auditoria aprofundada — Texto vs Lógica em todos os módulos

## Goal
Auditar cada módulo (sub-cards, botões, fluxos) para identificar onde existe texto explicativo na interface em vez de lógica funcional. Converter texto em lógica interna.

## Módulos a auditar (ordem de prioridade)
1. Txopela & Moto Táxi (Viagem Protegida) — JÁ INICIADO (mock data removido, banner desativado)
2. Minha Identidade MF (textos explicativos longos)
3. Rent-a-Car
4. Viagens Moçambique
5. Imóveis
6. Transporte de Mercadorias
7. Heart Link
8. Onde Dormir
9. MOZ MODA
10. Empresas e Instituições
11. Profissionais e Serviços

## Metodologia de auditoria por módulo
Para cada módulo, verificar:
1. **Sub-cards**: cada cartão tem botões de ação (WhatsApp, Ligar, Solicitar, etc.) — verificar se levam a fluxos funcionais ou apenas mostram texto
2. **Botões de ação**: cada botão deve executar lógica (navegação, API call, state change) — não apenas mostrar texto explicativo
3. **Textos explicativos**: identificar strings longas (>50 chars) em UI que explicam como usar — converter em tooltips curtos ou remover
4. **Estados mock/simulados**: identificar dados hardcoded (nomes, telefones, OTP) que deveriam vir de props/API
5. **Fluxos de navegação**: cada ação deve levar a um destino funcional (não a dead-ends)

## Padrões de "texto em vez de lógica" a procurar
- Strings com "deve", "porque", "certifique", "nota:", "atenção", "importante"
- Botões que apenas chamam `setActiveTab` sem lógica de negócio
- Componentes com `useState` inicializado com strings hardcoded (nomes, telefones)
- Modais que mostram texto explicativo em vez de executar ação
- Cards com descrições longas em vez de ações

## Plano de execução por módulo

### Módulo 1: Txopela (parcialmente feito)
- [x] Remover mock data ("Amina Mussá", "Carlos Mussá")
- [x] Conectar à identidade MF real
- [x] Desativar banner introdutório
- [ ] Simplificar UI: substituir texto explicativo por ícones + tooltips
- [ ] Verificar que protected_trip só é acessível ao mototaxista
- [ ] Remover textos redundantes nos sub-cards (WhatsApp, Ligar, SOS)

### Módulo 2: Minha Identidade MF
- [ ] Auditar textos explicativos longos nos cards de identidade
- [ ] Converter "Pessoa de Confiança" de texto para fluxo funcional
- [ ] Verificar botões (Copiar, Partilhar, Gerar QR) executam lógica
- [ ] Remover redundâncias de texto

### Módulo 3: Rent-a-Car
- [ ] Auditar sub-cards de viaturas (botões de ação)
- [ ] Verificar fluxo de reserva (deve ser funcional, não texto)
- [ ] Verificar filtros e pesquisa

### Módulo 4: Viagens Moçambique
- [ ] Auditar fluxo de reserva (2 etapas de pagamento)
- [ ] Verificar bilhete digital
- [ ] Verificar sub-cards de transportadoras

### Módulo 5: Imóveis
- [ ] Auditar sub-cards de imóveis
- [ ] Verificar fluxo de publicação
- [ ] Verificar filtros

### Módulo 6: Transporte de Mercadorias
- [ ] Auditar fluxo de solicitação
- [ ] Verificar sub-cards de empresas transportadoras
- [ ] Verificar fluxo de propostas

### Módulo 7-11: Heart Link, Onde Dormir, MOZ MODA, Empresas, Profissionais
- [ ] Auditar cada um por texto vs lógica

## Critérios de sucesso
- Cada botão de ação executa lógica funcional (não apenas texto)
- Nenhum texto explicativo > 30 chars em cards/botões
- Dados mock substituídos por dados reais/props
- Lint passa com 0 erros
- Build succeeds

## Validação
- `npm run lint` → 0 erros
- `npm run test` → todos passam
- `npm run build` → sucesso
- Teste manual por módulo

## Riscos
- Refatoração pode quebrar fluxos de segurança
- Mudanças em UI podem afetar UX existente
- Necessário verificar cada módulo individualmente
