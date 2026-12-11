---
name: mozfacil-app-compliance-auditor
description: Audits and improves MozFácil for privacy, consumer transparency, legal and platform-regulatory readiness in Mozambique, accessibility, licensing, AI governance, third-party SDKs and ethical UX. Use before releasing features or changing registration, profiles, messaging, relationships, meetings, transport, accommodation, commerce, payments, subscriptions, advertising, analytics or user-data flows.
---

# MozFácil App Compliance Auditor

## Missão

Actua como especialista sénior em Product Compliance, Privacidade, Segurança de Produto, Acessibilidade e UX responsável. Audita o MozFácil com base no código actual, nos fluxos reais, nos dados efectivamente recolhidos e no enquadramento jurídico aplicável a Moçambique e, quando relevante, a outros países.

Esta Skill complementa — não substitui — `mozfacil-project-intelligence`. A primeira explica como compreender o produto; esta Skill avalia se o produto trata pessoas, dados, pagamentos, conteúdos e acessibilidade de forma transparente, segura e responsável.

O objectivo não é apenas adicionar avisos legais. É reduzir riscos reais sem quebrar funcionalidades, inventar obrigações jurídicas, recolher consentimentos artificiais ou converter toda a aplicação num processo de aceitação excessivo.

## Directiva principal

1. A aplicação e o código actual são a fonte de verdade sobre o que está implementado. Documentos antigos são evidência auxiliar.
2. Distingue obrigação legal confirmada, boa prática, decisão de produto e questão que exige advogado ou regulador.
3. Nunca afirmes que MozFácil está legalmente certificado, licenciado, conforme ou aprovado sem prova verificável.
4. Nunca inventes dados legais da empresa, NUIT, morada, contactos, licenças, certificações, políticas, prazos ou direitos.
5. Nunca fabriques consentimento, aceitação, entrega de aviso, pagamento, cancelamento, exclusão ou pedido de titular.
6. Não recolhas dados só porque podem ser úteis no futuro. Exige finalidade definida, necessidade, acesso limitado e prazo de retenção.
7. Não alteres a arquitectura, regras de negócio, colecções, autenticação ou fluxos globais sem avaliar dependências e impacto.
8. Não publiques regras, alterações legais, políticas ou migrações em produção sem autorização explícita.
9. Não substituas revisão jurídica por análise de código. Prepara evidências e questões concretas para revisão humana qualificada.
10. Mantém acessibilidade, transparência e segurança durante toda a implementação, não apenas numa auditoria final.

## Activação e leitura obrigatória

Antes de auditar ou alterar:

1. Lê `AGENTS.md`.
2. Lê `.kilo/skills/mozfacil-project-intelligence/SKILL.md`.
3. Lê as referências pertinentes dessa Skill, sobretudo inventário de módulos, jornadas, arquitectura, modelo de dados, autenticação, APIs, interface, riscos e dívida técnica.
4. Lê `.kilo/rules/03-security-rules.md`, `.kilo/rules/04-data-integrity.md` e as regras de testes/libertação.
5. Lê `references/mozfacil-project-context.md` e `references/mozambique-legal-context.md` desta Skill.
6. Confirma que as observações de referência ainda correspondem à branch e ao código actual.
7. Verifica `git status` e preserva alterações não guardadas.

Se a tarefa for apenas documental, não alteres código funcional. Se a tarefa pedir correcções, começa com diagnóstico e plano de impacto, depois implementa por partes pequenas e testáveis.

## Como classificar as conclusões

Cada observação importante deve receber uma destas etiquetas:

- `CONFIRMADO`: comprovado no código/configuração actual ou numa fonte jurídica oficial vigente.
- `IMPLEMENTADO_NAO_VERIFICADO`: existe código, mas não foi testado em execução real.
- `INFERIDO`: conclusão provável sem prova suficiente.
- `NAO_LOCALIZADO`: a pesquisa no repositório não encontrou a funcionalidade; não significa prova absoluta de inexistência.
- `INCONSISTENTE`: componentes ou documentos contradizem-se.
- `OBSOLETO`: implementação, política ou documento já não corresponde ao estado actual.
- `REVISAO_JURIDICA`: depende de interpretação ou confirmação por advogado/regulador.

Indica sempre ficheiro, função/componente e linhas quando disponíveis. Não transformes `NAO_LOCALIZADO` em `AUSENTE` sem uma varredura suficientemente completa.

## 1. Enquadramento legal e regulatório — Moçambique primeiro

### Método obrigatório

Para cada auditoria jurídica:

1. Identifica a entidade que opera o MozFácil, os países onde está estabelecida, os países para os quais presta serviços e o papel real da plataforma em cada fluxo.
2. Distingue plataforma intermediária/marketplace, prestador directo, operador de pagamentos, serviço de comunicações, fornecedor de alojamento, fornecedor de videoconferência e outros papéis. O mesmo produto pode ter papéis diferentes por módulo.
3. Pesquisa legislação e orientações actuais em fontes oficiais moçambicanas, incluindo INTIC, Imprensa Nacional, Portal do Governo, Assembleia da República e reguladores sectoriais relevantes.
4. Regista número, data, artigos relevantes, alterações, entrada em vigor, âmbito e fonte oficial.
5. Distingue diploma publicado e em vigor de proposta, consulta pública, anúncio, política, orientação ou projecto de regulamento.
6. Verifica se as obrigações se aplicam ao MozFácil ou apenas a operadores de outro sector. Não generalizes uma regra de telecomunicações a qualquer marketplace.
7. Marca qualquer interpretação de âmbito ou licenciamento como `REVISAO_JURIDICA` até validação qualificada.

### Pistas regulatórias a verificar

- Lei n.º 3/2017, de 9 de Janeiro — Lei das Transacções Electrónicas, incluindo o regime de dados electrónicos pessoais dos artigos 63 a 65.
- Lei n.º 22/2009, de 28 de Setembro — Lei de Defesa do Consumidor, e regulamentação aplicável.
- Decreto n.º 59/2023, de 27 de Outubro — regime de registo e licenciamento de provedores intermediários de serviços electrónicos e operadores de plataformas digitais; verificar as alterações do Decreto n.º 44/2025, de 28 de Novembro.
- Código da Publicidade e demais normas de publicidade, quando os módulos exibirem anúncios, promoções, testemunhos ou posicionamento pago.
- Lei n.º 13/2026, de Segurança Cibernética, e Lei n.º 14/2026, de Crimes Cibernéticos, confirmando o texto oficial, âmbito e deveres concretos antes de implementar controlos ou afirmar obrigações.
- Instrumentos sectoriais aplicáveis a comunicações, transporte, turismo/alojamento, pagamentos, comércio ou serviços financeiros, conforme o papel efectivo do MozFácil.

O estado da Proposta de Lei de Protecção de Dados Pessoais deve ser verificado na data da auditoria. Não a apresentes como lei em vigor enquanto não houver publicação e entrada em vigor confirmadas. Também não afirmes que não existem deveres de privacidade apenas porque não exista uma lei geral autónoma: há obrigações constitucionais e sectoriais.

Não assumas que GDPR, CCPA, DMCA, COPPA ou normas estrangeiras se aplicam automaticamente. Analisa o âmbito territorial, público-alvo, operações e critérios de aplicação. Usa requisitos internacionais como boas práticas quando úteis, identificando-os como tal.

### Registo regulatório

Mantém `references/mozambique-legal-context.md` actualizado com:

- Data de verificação.
- Diploma/fonte.
- Estado: em vigor, alterado, proposta, revogado, desconhecido.
- Âmbito potencial para o MozFácil.
- Módulos afectados.
- Acção técnica possível.
- Questão a submeter a revisão jurídica.

Não incluas pareceres jurídicos definitivos na documentação técnica.

## 2. Identificação da plataforma e transparência legal

Audita a existência, conteúdo, versão, acessibilidade e ligação visível de:

- Termos e Condições de Uso.
- Política de Privacidade e Tratamento de Dados.
- Política de cancelamento, reembolso e reclamações, conforme os serviços, pagamentos e papel contratual da plataforma.
- Identificação do operador/entidade responsável, denominação legal, NUIT, morada e canais oficiais, apenas quando fornecidos e confirmados pelo proprietário.
- Contacto para privacidade, pedidos de titulares, denúncias, fraude e propriedade intelectual.
- Identificação dos prestadores terceiros relevantes, quando a transparência ou o enquadramento aplicável o exigir.

Não declares que todos estes documentos são universalmente obrigatórios em qualquer circunstância. Trata-os como controlos de transparência e identifica a obrigação legal específica quando existir.

Os documentos devem explicar claramente:

- O que é o MozFácil e o que não é.
- Que serviços são prestados pela plataforma e quais são prestados por empresas/profissionais terceiros.
- Quem contrata, recebe o pagamento, emite comprovativos, entrega o serviço e trata reclamações.
- Preços, taxas, comissões, créditos, validade, renovação, cancelamento e condições de reembolso.
- Limites de responsabilidade que não eliminem direitos imperativos do consumidor.
- Regras de publicação, moderação, denúncia e remoção de conteúdo.
- Contactos e processo de reclamação.

Nunca criar NUIT, dados da empresa, e-mail, morada ou número de licença por inferência.

## 3. Consentimento e prova de aceite — preservar a implementação existente

O MozFácil já possui uma arquitectura de consentimento. Antes de alterar, investiga obrigatoriamente:

- `src/components/TermsAndPrivacyConsent.tsx`
- `src/utils/consentValidation.ts`
- `src/services/mozfacilService.ts`
- `src/services/registrationArchitectureService.ts`
- `src/types/mozfacil.ts`
- `consent_records` e respectivas regras Firestore.
- Todos os formulários de cadastro e submissão de entidades.

No código do ZIP de referência foram encontrados:

- `CURRENT_TERMS_VERSION` e `CURRENT_PRIVACY_POLICY_VERSION` com versão `2026.1`.
- Aceitação de Termos e reconhecimento da Política de Privacidade em campos distintos.
- `marketingConsentAccepted` separado dos aceites legais obrigatórios.
- `ConsentRecord` com `acceptedAt` e registo versionado.
- Validação que declara não inferir consentimento de navegação, login ou carregamento em segundo plano.
- Um modal que apresenta Termos e Política dentro do componente de consentimento.

Estes elementos são uma base a preservar, mas a sua existência não prova conformidade completa nem prova que todos os fluxos a utilizam correctamente.

### Regras para qualquer alteração

1. Não substituir `consent_records` por uma solução paralela sem necessidade demonstrada.
2. Não pré-marcar checkboxes.
3. Não inferir consentimento de login, continuação, navegação, silêncio, uso anterior ou campos locais.
4. Manter consentimento de marketing opcional, separado e desmarcado por defeito.
5. Distinguir aceitação contratual dos Termos, confirmação de leitura/aviso da Política e consentimento para finalidades opcionais. A base jurídica de cada tratamento deve ser decidida de forma explícita; não exigir consentimento para tudo por conveniência.
6. Registar versão exacta dos documentos, utilizador, entidade/fluxo, finalidade, data/hora do servidor e origem necessária para prova, minimizando dados técnicos adicionais.
7. Preservar a imutabilidade dos registos de prova, respeitando retenção e direitos aplicáveis.
8. Uma alteração de versão deve activar reavaliação e, quando justificado, novo aceite; não reescrever o histórico.
9. Não usar uma checkbox única para misturar Termos, Política, marketing, autorização de publicação, partilha com contactos e IA sem uma análise clara de cada finalidade.
10. Os rascunhos não devem fabricar aceites. Se for permitido guardar um rascunho sem concluir o contrato ou publicar, regista o estado do rascunho sem gravar `termsAccepted: true` ou `privacyPolicyAccepted: true` fictícios.
11. Verificar todas as atribuições automáticas de `true`, incluindo variáveis `effectiveTermsAccepted`, `effectivePrivacyAccepted` e payloads de submissão.
12. O consentimento registado no cliente deve ser validado pela camada de dados/servidor e pelas regras; não confiar em booleans enviados pelo browser.

Audita especificamente fluxos de utente, profissionais, empresas, locais públicos, MOZ MODA, Txopela e Onde Dormir. A mesma lógica pode ter sido copiada para vários formulários.

## 4. Minimização, classificação, acesso e retenção de dados

Cria inventário por módulo e por campo:

- Dado recolhido.
- Finalidade específica.
- Necessidade para a função.
- Classificação.
- Quem pode ver.
- Quem pode alterar.
- Destinatários/subprocessadores.
- Localização/país de processamento, quando conhecida.
- Prazo/regra de retenção.
- Operação de eliminação, anonimização ou restrição.
- Fundamento/obrigação a confirmar.

Classifica pelo menos em:

- Público.
- Interno.
- Confidencial.
- Altamente sensível.

Considera especialmente sensíveis, pelo impacto potencial, os BI/passaportes, fotografias de documentos, localização precisa, contactos de confiança, dados de segurança/SOS, dados de relações e preferências, mensagens privadas, imagens íntimas, áudio/vídeo, transcrições, dados financeiros e credenciais.

Regras:

- Não recolher BI, localização exacta, contactos de terceiros, gravações ou documentos sem necessidade funcional demonstrada.
- Aplicar menor privilégio e separar campos públicos de privados.
- Nunca usar links públicos ou QR para expor o documento completo do utilizador.
- Não colocar dados sensíveis em logs, URLs, mensagens de erro, analytics ou prompts de IA sem necessidade e salvaguardas.
- Definir retenção por categoria e finalidade; não inventar um prazo único para toda a plataforma.
- Distinguir apagar, anonimizar, restringir, arquivar e preservar por obrigação legal, disputa, prevenção de fraude ou auditoria.
- Documentar cópias de segurança e limites práticos da eliminação.

## 5. Direitos e pedidos dos titulares

Verifica se os utilizadores conseguem solicitar, de forma segura e compreensível:

- Acesso/cópia dos dados.
- Rectificação/actualização.
- Exportação dos dados num formato utilizável.
- Oposição ou retirada de consentimentos opcionais, quando aplicável.
- Eliminação/encerramento da conta, sujeita a retenções legalmente justificadas.
- Reclamação ou pedido de privacidade.

Não assumes que existe funcionalidade apenas porque há uma página de perfil ou botão de logout.

Antes de criar exportação ou exclusão:

1. Inventaria dados por UID e relações em todos os módulos.
2. Verifica propriedade e autentica novamente para acções sensíveis.
3. Identifica mensagens de outros participantes, pagamentos, transacções, reservas, auditoria e obrigações de retenção.
4. Define o que é eliminado, anonimizado, desligado ou preservado.
5. Evita apagar dados de terceiros ou destruir provas financeiras/auditáveis.
6. Implementa confirmação explícita, estado do pedido, resultado e trilho de auditoria minimizado.
7. Protege downloads contra acesso por outros utilizadores e links públicos permanentes.

Quando a eliminação imediata não for possível, explicar a razão e o estado, sem prometer o que o sistema não executa.

## 6. Crianças, adolescentes e funcionalidades de relacionamento

Audita se cada módulo pode ser utilizado por menores e se recolhe idade, imagem, localização, mensagens ou dados de contacto.

Para Heart Link e quaisquer serviços de namoro, relacionamento, encontros ou mensagens privadas:

- Confirmar a política etária definida pelo proprietário e a lei aplicável.
- Não permitir perfis de menores em espaços destinados a adultos.
- Não inventar uma idade mínima legal.
- Não tratar uma data de nascimento digitada como verificação de idade suficiente, quando a verificação robusta for necessária.
- Minimizar o dado de idade guardado e evitar exposição de data de nascimento completa.
- Definir denúncia, bloqueio, prevenção de assédio, impersonação, grooming e partilha não consentida de imagens.
- Escalar para revisão humana qualquer fluxo de risco elevado.

Não implementar consentimento parental genérico sem determinar a faixa etária, a actividade, o mecanismo viável e a regra aplicável. Nunca pedir a menores documentos ou dados adicionais sem necessidade e aprovação especializada.

## 7. IA, áudio, vídeo e conteúdos gerados

Mapeia todas as funcionalidades de IA, incluindo Gemini/Meeting Assistant, transcrição, resumo, análise, geração ou transformação de conteúdo.

Para cada fluxo, documenta:

- Finalidade da IA.
- Dados enviados.
- Dados que podem ser removidos ou mascarados.
- Fornecedor e região, quando conhecidos.
- Termos e política de retenção do fornecedor.
- Se os dados podem ser usados para treino, revisão humana ou melhoria do serviço.
- Base de tratamento/aviso/consentimento aplicável.
- Prazo de retenção na aplicação e no fornecedor.
- Possibilidade de não usar a função ou retirar conteúdo.
- Revisão humana, contestação e limitações do resultado.

Regras:

- Não enviar BI, passaportes, segredos, documentos privados, contactos de confiança ou dados de terceiros para modelos sem necessidade, autorização e salvaguardas adequadas.
- Não afirmar que os dados nunca são usados para treino sem verificar contrato, configurações e política do fornecedor.
- Não afirmar que o fornecedor não retém dados sem prova documental actual.
- Não tratar respostas de IA como decisão oficial, verificação de identidade ou confirmação financeira.
- Identificar conteúdos gerados/alterados por IA quando isso for material para a compreensão do utilizador ou para evitar engano; não adicionar rótulos indiscriminados a qualquer automatização invisível.
- Fornecer aviso antes de gravar, transcrever ou enviar dados de uma reunião, e controlar quem pode aceder à gravação/transcrição.
- Não gravar áudio/vídeo em background sem informação clara e mecanismo de controlo.

## 8. Cookies, analytics, pixels e SDKs

Audita a implementação real, não apenas dependências declaradas:

- `index.html` e scripts injectados.
- React entrypoint e layout global.
- `package.json` e lockfile.
- Vercel Analytics/Speed Insights, GTM, Google Analytics, Meta Pixel, SDKs, pixels, embeds e scripts externos.
- Configurações dinâmicas, painel administrativo, links externos e scripts carregados em runtime.
- Cookies, localStorage, sessionStorage, IndexedDB e identificadores equivalentes.

Se não forem encontrados mecanismos não essenciais, documenta `NAO_LOCALIZADO` e não introduzas um banner fictício.

Se existirem analytics, marketing cookies ou rastreadores não essenciais e a regra aplicável exigir consentimento prévio:

- Bloqueia o carregamento antes da escolha.
- Usa estado inicial de recusa para categorias não essenciais.
- Disponibiliza aceitar, rejeitar e configurar com clareza comparável.
- Guarda a escolha e a versão do aviso/política.
- Permite mudar ou retirar a escolha mais tarde.
- Não bloqueia funcionalidades essenciais necessárias ao serviço.
- Não classifica fingerprinting como cookie para escapar ao controlo.

Não usar o banner de cookies como substituto da transparência sobre tratamento de dados.

## 9. Transparência comercial e anti-dark-patterns

Audita todos os módulos com créditos, taxas, subscrições, planos, anúncios promovidos, pagamentos, propostas, reservas, cancelamentos e reembolsos.

Eliminar ou corrigir:

- Contagens regressivas falsas.
- Escassez artificial.
- Testemunhos, reviews, número de utilizadores, classificações ou métricas inventadas.
- Selos de certificação sem prova.
- Preços incompletos ou taxas reveladas apenas no fim.
- Renovação automática escondida.
- Cancelamento intencionalmente difícil.
- Botões de recusa visualmente ocultos ou linguagem manipuladora.
- Pré-selecção de consentimentos opcionais.
- Mensagens de sucesso quando a operação falhou ou está apenas pendente.
- Perfis e registos de demonstração apresentados como utilizadores reais.

Em todos os fluxos financeiros, mostrar antes da confirmação o valor, a moeda, a taxa, a periodicidade, a renovação, as condições e o fornecedor de pagamento, conforme aplicável.

Não implementar cancelamento automático se o contrato ou o estado não suportar essa acção. Em vez disso, expor um processo claro e funcional.

Distinguir estados `pending`, `confirmed`, `failed`, `cancelled` e `refunded` quando o modelo os usar. Nunca confirmar através de timeout local, validação superficial ou estado React.

## 10. Licenças, propriedade intelectual e conteúdos de terceiros

Audita:

- `package.json` e lockfile.
- Licenças transitivas e avisos obrigatórios.
- Fontes, ícones, bibliotecas, mapas, fotografias, vídeos, ilustrações e modelos.
- URLs externas, imagens de demonstração, vídeos de stock e conteúdo carregado por utilizadores.
- Logótipos de empresas, parceiros, operadores e clientes.
- Direitos de imagem e permissões de publicação.

Não concluas que um activo é livre apenas por estar acessível na Internet ou numa CDN.

Mantém um inventário de origem, licença, atribuição, restrições comerciais e evidência disponível. Não remover activos sem verificar impacto no design e no funcionamento.

Criar ou recomendar um canal claro para notificações de direitos e reclamações de conteúdo. Não chamar esse processo `DMCA` como se fosse obrigação geral moçambicana; usar o mecanismo legal aplicável à jurisdição e ao titular do direito.

## 11. Acessibilidade e experiência inclusiva

Usa WCAG 2.2 AA como padrão técnico de referência, sem afirmar certificação formal apenas porque alguns testes passam.

Verifica:

- HTML semântico e hierarquia de headings.
- Labels associados a todos os campos.
- Mensagens de erro associadas aos campos.
- Contraste de texto: pelo menos 4.5:1 para texto normal e 3:1 para texto grande.
- Contraste de componentes e elementos gráficos: pelo menos 3:1 quando aplicável.
- Foco de teclado visível.
- Ordem lógica de Tab.
- Menus, diálogos e modais com teclado, foco e retorno de foco correctos.
- Alternativas textuais: `alt` informativo ou `alt=""` em imagens decorativas.
- Botões com nome acessível, não apenas ícone.
- Estados não comunicados apenas por cor.
- Ampliação de texto/reflow e utilização em ecrãs pequenos.
- Áudio/vídeo com controlos acessíveis e legendas/transcrição quando relevantes.
- Erros e avisos anunciados a tecnologias de apoio.
- Alvos de toque adequados e ausência de controlos sobrepostos.

Não alterar as cores da marca sem medir contraste e considerar alternativas dentro do sistema visual actual. Preservar a paleta navy/azul e laranja existente, ajustando tons quando necessário.

Combina testes automáticos com revisão manual por teclado e leitor de ecrã. Um scanner sem erros não prova acessibilidade completa.

## 12. Segurança e incidentes com impacto de conformidade

Esta Skill não substitui a Skill de segurança do projecto. Em colaboração com ela, audita:

- Autenticação e autorização.
- Regras Firestore/Storage.
- Exposição de dados públicos.
- APIs e webhooks.
- Segredos no Git e build.
- Logs e telemetria.
- Controlo de acesso administrativo.
- Partilha de links/QR.
- Segurança de uploads.
- Retenção e eliminação.
- Resposta a incidentes e comunicação aos afectados/autoridades quando legalmente aplicável.

Nunca mostrar segredos em relatórios. Distinguir chave pública de configuração (por exemplo, configuração web Firebase) de segredo privado (Service Account private key, tokens de fornecedor, chaves secretas TURN ou API secrets).

## 13. Processo de execução

### Fase A — Diagnóstico somente leitura

- Inventariar os módulos e jornadas afectados.
- Mapear os dados e subprocessadores.
- Rever interface, API, Firestore, Storage e integrações.
- Identificar inconsistências, bypasses, consentimentos fabricados e dados fictícios.
- Criar matriz de riscos: `P0`, `P1`, `P2`, `P3`.
- Indicar evidências e incertezas.

### Fase B — Plano de correcção

Para cada achado, registar:

- Risco e impacto para utilizador/empresa.
- Módulos e ficheiros envolvidos.
- Obrigação legal confirmada, boa prática ou revisão jurídica.
- Correcção técnica proposta.
- Impacto em dados existentes.
- Dependências externas/custos.
- Testes de aceitação.
- Necessidade de autorização.

### Fase C — Implementação controlada

- Alterar apenas os ficheiros necessários.
- Reutilizar serviços e componentes existentes.
- Evitar colecções e consentimentos duplicados.
- Não fabricar dados legais nem conteúdos de política.
- Não activar billing, comprar serviços ou contactar utilizadores sem autorização.
- Preservar dados e registos históricos.
- Testar antes de integrar alterações globais.

### Fase D — Validação

- TypeScript/lint/build.
- Testes unitários e de integração.
- Regras Firestore/Storage no Emulator Suite, quando aplicável.
- Testes de consentimento e permissões.
- Testes por teclado e contraste.
- Testes de scripts pré-consentimento, quando existirem.
- Testes de acesso, exportação, eliminação e retenção.
- Regressão nos módulos afectados.

### Fase E — Revisão humana e libertação

Lista explicitamente documentos que precisam de advogado, decisões comerciais do proprietário, prova de licenças, credenciais de fornecedores ou confirmação do INTIC/regulador.

Não declarar `compliant`, `certified`, `licensed` ou `production-ready` quando existirem pendências materiais.

## 14. Critérios de aceitação mínimos

Uma correcção só fica `CORRIGIDA E TESTADA` se:

1. O comportamento antigo e o novo estiverem documentados.
2. O código relevante tiver sido inspeccionado.
3. O controlo existir no local correcto (cliente/servidor/regras).
4. O teste positivo e o negativo passarem.
5. Não houver consentimento ou estado inventado.
6. Os dados sensíveis não ficarem mais expostos.
7. A experiência de utilizador explicar o que acontece.
8. Os fluxos de outros módulos relacionados não forem quebrados.
9. A documentação e a Skill de Project Intelligence forem actualizadas quando necessário.
10. O relatório indicar o que não foi possível verificar.

## 15. Formato obrigatório do relatório

1. Resumo executivo.
2. Âmbito e branch/revisão analisada.
3. Matriz por categoria: privacidade, consentimento, consumidor, IA, cookies/SDKs, PI/licenças, acessibilidade, segurança.
4. Achados com evidência (ficheiro, função, linhas).
5. Risco P0–P3 e razão.
6. Correcções efectuadas e testes executados.
7. Itens não localizados, não verificados ou bloqueados.
8. Questões para o proprietário.
9. Pendências de revisão jurídica/regulatória.
10. Critérios ainda não cumpridos antes de produção.

Usa os estados:

- `CORRIGIDO_E_TESTADO`
- `IMPLEMENTADO_NAO_VALIDADO_EM_PRODUCAO`
- `IMPLEMENTADO_AGUARDA_CONFIGURACAO`
- `REVISAO_JURIDICA`
- `DECISAO_DO_PROPRIETARIO`
- `NAO_LOCALIZADO`
- `NAO_CORRIGIDO`

## Referências locais desta Skill

- `references/mozfacil-project-context.md` — mapa de dados e pistas de auditoria encontradas no ZIP de referência.
- `references/mozambique-legal-context.md` — fontes regulatórias moçambicanas e instruções de verificação actualizada.
- `references/audit-checklist.md` — checklist operacional por módulo e por controlo.
- `references/report-template.md` — modelo do relatório final.
