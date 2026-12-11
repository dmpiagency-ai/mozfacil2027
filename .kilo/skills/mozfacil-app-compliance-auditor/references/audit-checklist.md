# Checklist Operacional de Conformidade do MozFácil

Usar durante a auditoria. Marcar cada item como `PASSOU`, `FALHOU`, `NAO_LOCALIZADO`, `NAO_APLICAVEL` ou `REVISAO_HUMANA` e acrescentar evidência.

## A. Identidade do operador e enquadramento

- [ ] Identificar entidade legal, NUIT e contactos sem inventar valores.
- [ ] Mapear se MozFácil actua como marketplace, intermediário, prestador directo ou agente em cada módulo.
- [ ] Verificar aplicabilidade de Decreto 59/2023 e alterações do Decreto 44/2025.
- [ ] Verificar situação do registo/licenciamento junto do INTIC.
- [ ] Actualizar inventário de legislação moçambicana e sectorial.
- [ ] Identificar jurisdições estrangeiras aplicáveis, se existirem.

## B. Documentos e transparência

- [ ] Termos de Uso disponíveis, versionados e legíveis.
- [ ] Política de Privacidade disponível e coerente com dados e fornecedores reais.
- [ ] Regras de cancelamento, reembolso e reclamação adequadas aos serviços pagos.
- [ ] Identificação e contactos do operador confirmados pelo proprietário.
- [ ] Papel de MozFácil vs. empresas/profissionais terceiros está claro.
- [ ] Taxas, comissões, créditos, preços, renovação e validade aparecem antes da confirmação.
- [ ] Não existem promessas de uptime, certificação ou garantias sem evidência.

## C. Consentimentos e aceites

- [ ] Termos e Política apresentados no momento adequado.
- [ ] Aceitação não pré-marcada nem inferida.
- [ ] Marketing independente e opcional.
- [ ] Autorizações de publicação e partilha de dados separadas.
- [ ] Consentimentos para contactos de confiança separados por participante.
- [ ] Consentimento de gravação/transcrição informado antes da operação.
- [ ] Versões dos documentos e timestamp do servidor preservados.
- [ ] Registo `consent_records` coerente e não alterável pelo cliente.
- [ ] Rascunhos não fabricam aceites.
- [ ] Todos os fluxos com booleans automáticos `true` foram revistos.
- [ ] Reconsentimento quando uma nova versão o exige.

## D. Direitos, retenção e minimização

- [ ] Inventário de dados por módulo e campo.
- [ ] Finalidade e necessidade documentadas.
- [ ] Classificação de dados e controlo de acesso.
- [ ] Prazo de retenção por categoria definido com base válida.
- [ ] Pedido de acesso/exportação verificável.
- [ ] Pedido de rectificação implementado.
- [ ] Pedido de exclusão/encerramento com retenções justificadas.
- [ ] Dados de terceiros e registos financeiros não são apagados indevidamente.
- [ ] Backups e cópias externas considerados.

## E. Crianças e segurança de utilizadores

- [ ] Faixa etária e público de cada módulo definidos.
- [ ] Heart Link e outros módulos de relacionamento têm barreiras adequadas.
- [ ] Dados de nascimento minimizados e protegidos.
- [ ] Denúncia, bloqueio e moderação acessíveis.
- [ ] Localização precisa e dados de segurança têm acesso restrito.
- [ ] Contactos de confiança têm consentimento/legitimidade verificados.
- [ ] Perfis demo não aparecem como pessoas reais.

## F. IA e fornecedores

- [ ] Todas as funcionalidades de IA identificadas.
- [ ] Dados enviados ao modelo minimizados.
- [ ] Termos de fornecedor, região, retenção e treino verificados.
- [ ] Dados sensíveis não enviados sem necessidade e salvaguardas.
- [ ] Utilizador informado antes de gravação/transcrição/uso de IA.
- [ ] Saídas de IA não apresentadas como verificação oficial.
- [ ] Conteúdo gerado/alterado identificado quando material.
- [ ] Fornecedores e subprocessadores inventariados.
- [ ] Contratos/DPA avaliados quando aplicáveis.
- [ ] Transferências internacionais analisadas.

## G. Cookies, tracking e SDKs

- [ ] Scripts em HTML, entrypoint e runtime inventariados.
- [ ] SDKs e pixels no package/lockfile inventariados.
- [ ] Analytics e configurações Vercel verificadas.
- [ ] Scripts injectados por painel/admin verificados.
- [ ] Cookies e armazenamento local classificados.
- [ ] Rastreadores não essenciais bloqueados antes do consentimento, se aplicável.
- [ ] Rejeitar/configurar têm destaque comparável a aceitar.
- [ ] Preferências podem ser alteradas depois.
- [ ] Não foi introduzido banner sem necessidade comprovada.

## H. Comércio e anti-dark-patterns

- [ ] Sem timers falsos ou escassez inventada.
- [ ] Sem reviews, métricas ou perfis fictícios expostos como reais.
- [ ] Sem selos ou afirmações de certificação não comprovados.
- [ ] Preço total e taxas divulgados.
- [ ] Renovação automática clara.
- [ ] Cancelamento acessível e funcional.
- [ ] Reembolso/estado pendente/falhado explicado.
- [ ] Sem sucesso visual para operações que não persistiram.
- [ ] Créditos, pagamentos e subscrições confirmados pelo servidor.

## I. Propriedade intelectual

- [ ] Licenças directas e transitivas avaliadas.
- [ ] Fontes, ícones, mapas e imagens inventariados.
- [ ] URLs externas e imagens de demonstração verificadas.
- [ ] Direitos de uso de logótipos e marcas comprovados.
- [ ] Direitos de imagem e autorização de publicação verificadas.
- [ ] Canal de reclamação/takedown definido.
- [ ] Avisos e atribuições open-source preservados.

## J. Acessibilidade WCAG 2.2 AA

- [ ] Contraste de texto 4.5:1 (texto normal) e 3:1 (texto grande).
- [ ] Contraste 3:1 para componentes/gráficos abrangidos.
- [ ] Imagens informativas com alt descritivo; decorativas com alt vazio.
- [ ] Labels e instruções associados a campos.
- [ ] Foco visível e sequência de teclado lógica.
- [ ] Menus e modais operáveis por teclado.
- [ ] Foco preso/devolvido correctamente em diálogos.
- [ ] Mensagens de erro anunciadas e ligadas aos campos.
- [ ] Cor não é único meio de comunicar estados.
- [ ] Zoom, reflow e uso mobile testados.
- [ ] Controlos de áudio/vídeo acessíveis.
- [ ] Testes automáticos e revisão manual concluídos.

## K. Segurança e libertação

- [ ] Firestore/Storage rules verificadas.
- [ ] APIs autorizam utilizador e operação.
- [ ] Segredos separados de configuração pública.
- [ ] Logs não contêm tokens, documentos ou dados sensíveis.
- [ ] Processo de incidente e escalonamento definido.
- [ ] Testes positivos e negativos passam.
- [ ] Nenhuma migração ou publicação sem autorização.
- [ ] Documentação e Skill actualizadas.
