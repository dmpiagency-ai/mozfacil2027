# Contexto de Conformidade do MozFácil

## Estado e limites desta referência

Esta referência foi preparada a partir do arquivo `mozfacil2027 projecto.zip` fornecido na conversa, e não de uma ligação em tempo real à Vercel, Firebase ou ao repositório remoto. O agente deve revalidar os caminhos, linhas e comportamentos na branch actual antes de tomar decisões. As observações abaixo não são prova de funcionamento em produção.

Classificação padrão das observações deste documento: `CONFIRMADO_NO_ZIP_DE_REFERENCIA`, equivalente a evidência de código/configuração na cópia analisada; continua a exigir confirmação no checkout actual.

## Arquitectura e identidade do produto

- Aplicação React 19 + TypeScript + Vite.
- Firebase SDK no cliente; Firestore e Firebase Authentication são utilizados.
- Existem `api/` com funções para Meeting Assistant, Moto Seguro SMS e TURN.
- Existe `functions/src/index.ts` com Firebase Cloud Functions.
- Existe uma aplicação com diversos módulos e um sistema global de identidade/cadastro.
- O package contém `@google/genai`, Firebase, Express, React, Vite, Tailwind e `lucide-react`.
- O sistema visual identificado pela Skill existente utiliza tons navy/azul e laranja; preservar a identidade ao corrigir contraste.

## Identidade, cadastro e consentimentos — base existente a preservar

Ficheiros identificados:

- `src/components/TermsAndPrivacyConsent.tsx`
- `src/utils/consentValidation.ts`
- `src/services/mozfacilService.ts`
- `src/services/registrationArchitectureService.ts`
- `src/types/mozfacil.ts`
- `firestore.rules`
- `src/components/UtenteRegistrationScreen.tsx`
- `src/components/ProfessionalRegistrationForm.tsx`
- `src/components/CompanyRegistrationForm.tsx`
- `src/components/PublicPlaceFlow.tsx`
- `src/components/TxopelaMotoTaxiModule.tsx`
- `src/components/MozModaModule.tsx`

O ZIP apresenta:

1. `CURRENT_TERMS_VERSION = '2026.1'` e `CURRENT_PRIVACY_POLICY_VERSION = '2026.1'` em `src/types/mozfacil.ts`.
2. `TermsAndPrivacyConsent` implementa controlos para Termos, Política de Privacidade e consentimento opcional de marketing. Os estados são recebidos por props; o agente deve verificar os valores iniciais dos formulários onde o componente é utilizado.
3. O componente disponibiliza leitura dos documentos em modais internos, e não apenas texto num rodapé.
4. `consentValidation.ts` declara que Termos e Política são validados separadamente e que marketing é opcional e independente.
5. O tipo `ConsentRecord` inclui dados como `userId`, `submissionType`, `entityType`, `entityId`, versões dos documentos, estados de aceite, `marketingConsentAccepted` e `acceptedAt`.
6. O comentário do tipo descreve registos imutáveis em `/consent_records/{consentId}`.
7. `mozfacilService.ts` escreve registos em `consent_records` usando `serverTimestamp()` em fluxos existentes.

### Pontos concretos a revalidar com prioridade

- `src/components/CompanyRegistrationForm.tsx`: no ZIP, variáveis `effectiveTermsAccepted` e `effectivePrivacyAccepted` eram definidas como `true` em fluxos de rascunho (`isDraftSave`). Confirmar se a validação e o registo resultante podem fabricar aceites sem acção do titular.
- `src/components/ProfessionalRegistrationForm.tsx`: no ZIP, existia o mesmo padrão para rascunhos.
- `src/components/PublicPlaceFlow.tsx`: investigar caminhos que atribuem `true` a Termos/Política ou a declarações durante submissão de locais.
- `src/components/MozModaModule.tsx`: investigar payloads que definem `termsAccepted` ou `privacyPolicyAccepted` directamente como `true`.
- `src/components/TxopelaMotoTaxiModule.tsx`: verificar se estados de consentimento começam sempre desmarcados e são derivados de uma acção explícita.
- Verificar se `authorizedPublication`, declarações institucionais, partilha com contactos de confiança e marketing estão separados de aceitação legal.
- Verificar se o conteúdo integral e as versões indicadas no modal correspondem a documentos aprovados pelo proprietário e advogado.

Não remover a arquitectura `consent_records` nem substituir a lógica sem mapear todos os fluxos de cadastro.

## Dados e módulos que exigem tratamento reforçado

O inventário funcional da Skill `mozfacil-project-intelligence` deve ser consultado para confirmar módulos e disponibilidade. Na análise de conformidade, prestar atenção especial a:

- Cadastro Geral e Identidade Digital MF: dados pessoais, contactos, identificador MF, QR, links de partilha e dados de perfil.
- Profissionais e Empresas: dados de contacto, localização comercial, documentos e autorização de publicação.
- MOZ MODA: dados de lojas, vendedores, produtos, compradores, mensagens, pagamentos e métricas comerciais.
- Onde Dormir: dados de estabelecimentos, titulares, licenças/alvarás, quartos, reservas e documentos.
- Heart Link: idade, preferências de relacionamento, fotos, biografias, estado de presença, mensagens, interacções e potencialmente dados muito pessoais.
- Txopela/Moto Táxi e Moto Seguro: dados de condutores/passageiros, viagens, localização, PIN, SOS, documentos, contactos de confiança e consentimentos de partilha.
- Rent-a-Car: dados de proprietários, reservas e documentos de BI/passaporte/livrete mencionados no painel administrativo.
- Imóveis: localização de residências/terrenos, proprietários, fotografias, contactos, favoritos e pedidos.
- Viagens Moçambique: reservas, passageiros, bilhetes, QR, dados de transportadoras, pagamentos e cancelamentos.
- Transporte de Mercadorias: origem/destino, contactos, dados de carga, empresas, viaturas, propostas, PIN e prova de entrega.
- MozFácil Meeting: salas, áudio, vídeo, chat, apresentação, actas, transcrição e integração de IA; confirmar quais capacidades estão realmente ligadas.
- Administração, créditos e referências: dados financeiros, atribuição, auditoria, moderação, acesso administrativo e dados de utilizadores.

Esta lista identifica superfícies de risco para auditoria; não prova que todos os dados acima são recolhidos em todos os fluxos.

## IA e serviços externos

- `@google/genai` está listado nas dependências.
- Existe `api/meeting-assistant.js` identificado como integração Gemini/Meeting Assistant.
- Existem APIs `api/turn-credentials.js`, `api/turn-ice-servers.js` e `api/moto-seguro-sms.js`.
- Existem também Firebase Functions e ligações externas configuráveis por administração.

O agente deve mapear os dados realmente enviados a cada fornecedor, as configurações de retenção, região, logging e treino. Não assumir que a presença da biblioteca prova que todos os módulos enviam dados a IA.

## Cookies, analytics e tracking

Na cópia analisada:

- `index.html` não apresentava tags explícitas de Google Analytics, Meta Pixel ou Google Tag Manager.
- `package.json` não apresentava dependências evidentes de analytics tradicionais.

Isto significa apenas `NAO_LOCALIZADO` nessa inspecção estática. Verificar também scripts injectados, configurações Vercel, painel administrativo, runtime, widgets externos, iframes, links de terceiros, ferramentas de crash reporting e armazenamento local. Não adicionar banner de cookies se não existirem tecnologias não essenciais que o justifiquem.

## Páginas legais, pedidos de titulares e contactos

A pesquisa estática ao ZIP localizou o componente de consentimento e modais de Termos/Privacidade, mas não confirmou um conjunto completo de rotas/páginas públicas independentes para Política, Termos, cancelamento/reembolso, identificação legal do operador e contacto de privacidade.

A pesquisa também não confirmou um fluxo completo de exportação de dados e eliminação de conta. Tratar como `NAO_LOCALIZADO`, não como prova definitiva de inexistência. Rever rotas, dashboard, serviços, regras e console administrativo no código actual.

## Exemplos e dados de demonstração

O `HeartLinkModule.tsx` no ZIP contém `INITIAL_PROFILES` com perfis de exemplo e valores de idade, profissão, estado online/verificado e fotografias remotas. O agente deve determinar se esses dados são usados apenas em demonstração ou podem aparecer em produção. Não apresentar perfis de exemplo como pessoas reais nem inferir consentimento/validação a partir dos valores de seed.

O mesmo princípio aplica-se a vídeos, fotografias, empresas, lojas, viaturas, reviews, rankings, métricas e outros dados de demonstração encontrados em módulos.

## Acessibilidade

A cópia apresenta componentes React, Tailwind e ícones Lucide. Existem alguns `aria-label`, `role="dialog"` e `alt` em componentes, mas não foi realizada uma verificação WCAG completa. Fazer avaliação sistemática de todas as jornadas críticas em mobile e desktop.

## Como usar esta referência

- Usar os caminhos acima como pontos de partida, não como lista fechada.
- Verificar a branch actual e citar linhas exactas nos relatórios.
- Não corrigir uma observação antiga se já tiver sido corrigida no código actual.
- Actualizar este documento depois de alterações relevantes e registar a data/branch da evidência.
