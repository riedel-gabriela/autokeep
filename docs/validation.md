# Validações e pendências

Registro consolidado de evidências. A especificação funcional está em
[specification.md](specification.md); comandos atuais estão no [README](../README.md)
e no [guia Pulumi](../pulumi-start-aws/README.md). Registros antigos completos
continuam disponíveis no histórico Git, sem manter guias concorrentes de operação.

## Revisão pela perspectiva do avaliador — 01/12/2026

A revisão anterior eliminou a exigência de importar os recursos do grupo.
Esta revisão também retira configurações reais de conta dos arquivos versionados,
organização/domínio fixados nos scripts e dependências da implantação do grupo
no CI. O operador autentica com sua conta AWS e pode usar backend Pulumi local.

Gitleaks 8.30.1 verificou todos os refs locais do histórico Git: **zero achados**.
Isso é resultado do detector, não garantia absoluta. Identificadores públicos
(account IDs, ARNs e Client IDs) não são credenciais; ainda assim, as configurações
de implantação deixaram de ser versionadas. Credenciais fictícias de DynamoDB
Local e contas simuladas nos testes são deliberadas e não concedem acesso cloud.
A CI passa a executar a mesma varredura com valores redigidos.

### Paridade de hospedagem entre dev e prod

Em 7 de dezembro de 2026, o preview com os artefatos da revisão rodou no
Codespace, com a configuração das stacks publicadas.

- Dev planejou 31 criações, incluindo S3 privado, arquivos do frontend,
  CloudFront e API Gateway HTTP. Também planejou atualizar a Lambda existente.
  O plano preserva a tabela e a Function URL legada, sem exclusões ou substituições.
- Prod planejou atualizar o pacote da Lambda e o índice web, subir dois arquivos
  estáticos e remover duas versões antigas. A arquitetura permanece a mesma.

Em uma cópia limpa, com backend local, prefixo `avaliacao` e STS simulado,
as instalações e os builds do README passaram. O comando interativo
`pulumi up --stack dev` mostrou 38 criações planejadas e chegou à confirmação.
A resposta **no** encerrou a simulação, deixando a stack sem recursos AWS.
A CLI com STS simulado também confirmou a topologia compartilhada entre as
duas stacks. Passaram os cinco testes de infraestrutura, os 25 testes da
aplicação e as integrações com DynamoDB Local.

O up autorizado foi aplicado à stack dev existente pelo Codespace. Terminou
em 3m43s, com 31 criações, 1 atualização e 6 recursos preservados. O preview
seguinte passou com `--expect-no-changes` e mostrou 38 recursos sem alterações.
A AWS confirmou as duas distribuições com status Deployed, origem S3 privada e
`/api/*` no API Gateway HTTP com integração Lambda proxy 2.0. Pela URL de dev,
passaram o frontend, a saúde da API, login, cadastro, consulta, atualização de
quilometragem, histórico, arquivamento do veículo de teste e logout.
O provider emitiu dois avisos de depreciação dos tipos S3 V2 existentes.

Os previews com 10 criações registrados abaixo são da arquitetura anterior,
quando dev usava Lambda Function URL. O plano atual inclui S3, CloudFront e API
Gateway também em dev. Veja o [guia Pulumi](../pulumi-start-aws/README.md).

### Resultados executados antes da paridade de hospedagem

| Verificação                                                                                         | Resultado                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cópia limpa dos arquivos versionáveis, sem dependências/build/configuração AWS ou arquivos de stack | `npm ci` na raiz e na infraestrutura, builds web/Lambda, 26 testes da aplicação e 5 testes Pulumi aprovados                                                         |
| API com DynamoDB Local descartável                                                                  | Integração aprovada nas origens localhost e Codespaces; pacote Lambda aprovado, incluindo primeiro acesso e cadastro                                                |
| Cópia limpa Linux no Codespace                                                                      | Instalações, builds, 5 testes Pulumi e teste real do pacote Lambda aprovados                                                                                        |
| Preview independente real                                                                           | Backend local novo, sem token Pulumi, sem accountId/roleArn e com resourcePrefix avaliacao: 10 criações planejadas (8 recursos AWS + stack/provider)                |
| Variação de conta e nomes                                                                           | Mocks com contas distintas e prefixo próprio; sem imports, protect ou retainOnDelete no dev independente                                                            |
| Varredura Gitleaks 8.30.1                                                                           | 44 commits disponíveis e arquivos da cópia limpa: zero achados                                                                                                      |
| Dependências de infraestrutura                                                                      | Correções compatíveis no lockfile eliminaram os achados altos/críticos; permanecem 13 moderados na cadeia de ferramentas. SDKs diretos Pulumi não foram atualizados |

O preview usou as credenciais AWS disponíveis do operador, não as credenciais
reais do professor. Não houve `up` ou `destroy`, criação de recursos ou validação
das permissões de provisionamento na conta dele. Após restabelecer o navegador,
as configurações foram recuperadas do backend das stacks publicadas. Os previews
e o guard passaram: dev com 6 iguais/1 atualização; prod com 38 iguais/2
atualizações/2 criações e 2 exclusões de objetos estáticos. Nenhum plano foi aplicado.

O devcontainer passou a instalar GitHub CLI e Pulumi CLI pelo fornecedor oficial;
a reconstrução completa do container ainda não foi executada. As variáveis de
Actions que selecionam conta e organização foram configuradas fora do código.

### Reexecução visível no Codespace

Após restabelecer o navegador, os comandos foram reexecutados no terminal do
Codespace: 26 testes da aplicação, integração nas duas origens, builds
web/Lambda, teste do pacote Lambda, checagem TypeScript e 5 testes Pulumi
aprovados. Uma nova cópia sem configurações de stack recebeu `npm ci` e builds
próprios. Com backend local novo e sem token Pulumi, o preview dev padrão
aprovou 10 criações planejadas (8 recursos AWS + stack/provider), sem fornecer
accountId ou roleArn. As credenciais foram autenticadas por STS. Não houve
up/destroy nem criação de recursos AWS. Isso não comprova permissões de
provisionamento em outra conta ou políticas organizacionais do avaliador.

### Avaliação independente do README

Um agente sem o histórico da conversa recebeu apenas uma cópia limpa e a
instrução de seguir o README. Reproduziu instalações, builds web/Lambda,
26 testes da raiz, integração nas origens localhost e Codespaces, teste do
pacote Lambda e 5 testes Pulumi. Não usou as evidências anteriores como
resultados próprios.

Também construiu uma instância Docker da cópia e verificou por HTTP: saúde,
HTML da aplicação, login dev, cadastro/consulta de veículo, histórico,
auditoria, notificações, arquivamento e logout. Como já havia uma instância
na máquina, precisou de projeto Compose exclusivo e override externo de
porta/origem para 18080. Um bloqueio do helper de credenciais Docker exigiu
configuração temporária separada. Os containers preexistentes foram
preservados; somente a instância de avaliação foi encerrada.

O achado de impacto médio foi o compartilhamento de `autokeep-local` e 8080
entre cópias. README e guia de desenvolvimento agora explicam a restrição;
o isolamento automático entre cópias ainda não foi implementado. Melhorias
menores: diagnóstico de daemon parado e migração dos tipos S3 depreciados.

Esse avaliador não dispunha de AWS CLI, Pulumi CLI ou credenciais AWS;
portanto não executou preview real. A construção independente foi verificada
somente por inspeção e mocks nessa avaliação. SAM CLI e host do navegador
também estavam indisponíveis: SAM, cliques reais, aparência/responsividade,
OAuth Google real e entrega Web Push não foram validados. A origem Codespaces
foi simulada na integração local; não houve execução num Codespace real.

## Evidências anteriores preservadas

| Data / revisão                            | Evidência executada                                                                                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 26/11/2026, garagem pessoal               | Login Google e ciclo de veículo/manutenção/arquivamento validados em produção; botão Entrar e fluxos de garagem validados em AWS dev e Codespaces                                                                                                      |
| 26/11/2026, inventário AWS                | Recursos em uso: duas tabelas e Lambdas, Function URL dev, S3/CloudFront/API Gateway prod, Route 53/ACM e segredo OAuth. RDS, EC2/EBS/EIP e serviços adicionais consultados estavam ausentes na região verificada. Não é auditoria de todas as regiões |
| 27/11/2026, main                          | [CI/CD #24](https://github.com/riedel-gabriela/autokeep/actions/runs/46082027407) publicou dev e prod                                                                                                                                                  |
| 01/12/2026, e318c33                       | [CI aprovada](https://github.com/riedel-gabriela/autokeep/actions/runs/46667884819); 23 testes raiz, 4 testes Pulumi, integração local/Codespaces, build web/Lambda e teste do pacote Lambda                                                           |
| 01/12/2026, previews anteriores           | Dev: 6 iguais/1 atualização de código. Prod: 38 iguais/2 atualizações/2 criações e 2 exclusões de objetos estáticos. Guard aprovado em ambos; nenhum up/destroy aplicado                                                                               |
| 01/12/2026, preview independente anterior | Backend local/estado vazio, configuração padrão, plano dos 8 recursos AWS e stack/provider. Credenciais reais da conta disponível; variação de conta coberta por mocks, não por credenciais do professor                                               |

A limpeza histórica removeu a Function URL legada e grants públicos de produção,
artefatos antigos do frontend, gestão de frota e código/estilos sem consumidores.
Dados legados foram preservados. As tabelas dev/prod não são recursos redundantes.
A consulta das policies do usuário de deploy foi negada; não declarar IAM
integralmente auditado. Tipos S3 do provider ainda emitem avisos de depreciação.

## O que permanece pendente

- Executar up/destroy reais em conta independente, com custo autorizado. Preview
  não comprova permissão de provisionamento, ausência de conflito de nomes ou franquia.
- Entrega Web Push em aparelho real/produção; o agendamento atual é opcional em dev.
- Evidências de SAM, responsividade em aparelhos e medições de latência/custo.
- Atomicidade/concorrência: manutenção grava vários itens separadamente e pode
  concluir parcialmente sob falha. O cadastro Google usa transação.
- Conferir critérios detalhados das milestones da disciplina com o professor.

E-mail não faz parte do escopo informado pelo responsável: foi substituído por
push. GPS, OBD2 automático e offline são propostas, não funcionalidades entregues.

## Referências da disciplina

- [Requisitos gerais](https://github.com/ederson-torresini/isn20262/blob/main/requisitos.md)
- [Quadro de milestones](https://github.com/users/ederson-torresini/projects/6)
