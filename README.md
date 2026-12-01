# AutoKeep

Garagem pessoal para acompanhar quilometragem, trocas de óleo, vencimentos e
histórico de manutenção. Frontend React/TypeScript, API Express e DynamoDB.
A produção usa Google OAuth e está em <https://autokeep.negoci.online>.

## Documentação para avaliação

| Item                | Documento                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------- |
| Resumo e requisitos | [Especificação do projeto](docs/project.md) e [matriz de evidências](docs/milestone-audit.md) |
| Regras de negócio   | [RN01–RN15](docs/business-rules.md)                                                           |
| Casos de uso        | [UC01–UC08](docs/use-cases.md)                                                                |
| Diagrama de blocos  | [Arquitetura de produção e desenvolvimento](docs/architecture.md)                             |
| Fluxogramas         | [Autenticação, cadastro, quilometragem, troca e avisos](docs/flows.md)                        |
| Dados e API         | [Modelagem](docs/data-model.md) e [OpenAPI](docs/openapi.local.yaml)                          |

## Rodar em desenvolvimento

Requisitos: Node.js 22.12+ e Docker com Compose em execução.

```sh
npm ci
npm run dev
```

Abra <http://localhost:8080> e clique em **Entrar**. O ambiente usa uma conta
pessoal de teste e DynamoDB Local, sem credenciais AWS. No Codespace, abra a
porta **8080** na aba **Ports** e mantenha-a privada. Não há formulário de senha.

Para parar os containers, preservando o banco local:

```sh
npm run down
```

## Testar e gerar os artefatos

```sh
npm test
npm run test:integration
npm run build
npm run build:lambda
npm run test:lambda
npm ci --prefix pulumi-start-aws
npm test --prefix pulumi-start-aws
```

A integração requer Docker e usa um banco descartável. Os builds geram
`dist/web` e `dist/autokeep-lambda.zip`; não publicam a aplicação.
O [workflow CI e deploy](.github/workflows/ci.yml) executa testes e builds em
pushes e PRs. Na branch `main`, promove o mesmo pacote para dev e produção
após os testes, desde que os secrets de Actions estejam configurados. Veja
[ativação e operação do deploy automático](docs/continuous-deployment.md).

## Validar Pulumi em outra conta AWS

Requisitos adicionais: CLI do Pulumi ([instalação oficial](https://www.pulumi.com/docs/install/)),
AWS CLI e credenciais da **sua** conta AWS. Não é necessário acessar a organização
Pulumi do grupo, fornecer `roleArn` ou editar account IDs no código.

A partir da raiz, gere os artefatos e use um backend local de avaliação:

```sh
npm ci
npm run build
npm run build:lambda
cd pulumi-start-aws
npm ci
npm run check
npm test
aws sts get-caller-identity
pulumi login --local
pulumi stack init dev
pulumi preview --stack dev --diff
```

O backend local pode solicitar uma senha para criptografar a configuração.
Se a stack dev já existir **nesse backend de avaliação**, use `pulumi stack select dev`.
`preview` consulta a conta e calcula o plano; não cria recursos AWS. O plano deve
propor uma tabela, role/policy, grupo de logs, Lambda, Function URL e duas permissões.
A configuração padrão descobre a conta autenticada e cria sua própria execution
role. Dev não precisa de Google OAuth, DNS, S3, CloudFront ou recursos do grupo.

Para realmente criar e, depois, remover **esse ambiente independente**:

```sh
pulumi up --stack dev
pulumi stack output appUrl --stack dev
pulumi destroy --stack dev --preview-only --diff
pulumi destroy --stack dev
```

`up` e `destroy` pedem confirmação. A criação pode gerar cobrança conforme conta,
franquias e uso; confira o plano e o custo antes de confirmar. `destroy` remove os
recursos e os dados desse dev independente, mantendo o cadastro da stack. Um novo
`up` recria a infraestrutura, sem recuperar os dados excluídos. `npm run down`
para apenas o Docker local e preserva seu volume.

## Publicar nos ambientes AWS existentes do grupo

Os presets de adoção em `pulumi-start-aws/deployments/` pertencem à implantação
do grupo. Use-os **somente com as credenciais AWS e Pulumi dessa implantação**.
Eles preservam as roles externas, os recursos existentes e as proteções contra
exclusão. Não use esses presets para avaliar o projeto em outra conta.

Após gerar os builds acima, na pasta `pulumi-start-aws`, autentique no Pulumi Cloud
com acesso às stacks do grupo e publique primeiro dev:

```sh
pulumi login https://api.pulumi.com
pulumi preview --stack riedel-gabriela-org/autokeep/dev --config-file deployments/dev.yaml --diff
pulumi up --stack riedel-gabriela-org/autokeep/dev --config-file deployments/dev.yaml
pulumi stack output appUrl --stack riedel-gabriela-org/autokeep/dev
```

Depois de validar dev, publique os mesmos artefatos em produção:

```sh
pulumi preview --stack riedel-gabriela-org/autokeep/prod --config-file deployments/prod.yaml --diff
pulumi up --stack riedel-gabriela-org/autokeep/prod --config-file deployments/prod.yaml
pulumi stack output appUrl --stack riedel-gabriela-org/autokeep/prod
```

A remoção dos ambientes adotados é bloqueada por `protect`; `retainOnDelete`
também preserva recursos na AWS. **Não use `destroy` para pausar esses ambientes.**
Para inspecionar uma eventual desativação de dev, sem aplicá-la:

```sh
pulumi destroy --stack riedel-gabriela-org/autokeep/dev --config-file deployments/dev.yaml --preview-only --diff
```

O procedimento completo, permissões e configurações de produção estão no
[guia Pulumi](pulumi-start-aws/README.md). Secrets de Codespaces e de Actions
são separados. O CD usa explicitamente os presets dos ambientes existentes. Os [testes e previews
executados](docs/pulumi-portability-validation.md) registram resultados e limites.

## Autenticação e dados

- **Docker/Codespaces e AWS dev:** botão **Entrar**, habilitado no servidor
  somente com `NODE_ENV=development` e `DEV_LOGIN_ENABLED=true`.
- **Produção:** somente **Entrar com Google**. O primeiro acesso cria a garagem
  pessoal; acessos seguintes preservam veículos e histórico. O acesso de
  desenvolvimento é bloqueado pela API de produção.
- Cada conta acessa somente sua garagem pessoal. As estruturas legadas de
  organização são mantidas internamente para preservar dados existentes;
  gestão de frota, convites e perfis de gestor/motorista foram removidos.

## Requisitos do projeto

O README e os documentos ligados abaixo registram implementação e evidências
para os [requisitos da disciplina](https://github.com/ederson-torresini/isn20262/blob/main/requisitos.md).

| Requisito                                                                        | Estado atual                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aplicação web cliente-servidor; frontend no navegador sob demanda; backend cloud | Implementado: React/Vite, API Express em Lambda, CloudFront/S3 e API Gateway.                                                                                                                                                                                                                |
| API REST documentada                                                             | Contrato OpenAPI em [openapi.local.yaml](docs/openapi.local.yaml).                                                                                                                                                                                                                           |
| Autenticação externa e autorização                                               | Google OAuth em produção; a API restringe cada pessoa à própria garagem. Dev usa conta local de teste.                                                                                                                                                                                       |
| Persistência de dados de usuários                                                | DynamoDB Local no desenvolvimento e tabelas AWS separadas por ambiente.                                                                                                                                                                                                                      |
| Documentação de arquitetura e modelagem                                          | [Arquitetura](docs/architecture.md) e [modelo de dados](docs/data-model.md).                                                                                                                                                                                                                 |
| E-mail e notificações                                                            | **Diferença em relação ao requisito oficial:** o escopo deste projeto substituiu e-mail por notificações push. Notificações no app existem; Web Push depende de configuração e a entrega em aparelho real ainda precisa ser validada. Confirmar com o professor que a substituição é aceita. |
| Auditoria de operações críticas                                                  | Eventos de login, veículos, quilometragem e manutenção são persistidos.                                                                                                                                                                                                                      |
| Desenvolvimento, produção e IaC                                                  | Compose/DynamoDB Local e stacks Pulumi dev/prod. Consulte o [guia Pulumi](pulumi-start-aws/README.md).                                                                                                                                                                                       |
| Deploy automático em produção com CI/CD                                          | Workflow configura validação, deploy dev, smoke test e promoção para produção na `main`. Ativo e validado na execução [#24](https://github.com/riedel-gabriela/autokeep/actions/runs/46082027407), com publicação em dev e produção.                                                         |
| Responsividade                                                                   | Layout adaptável implementado; falta registrar validação em aparelhos reais.                                                                                                                                                                                                                 |
| Baixa latência                                                                   | Falta medir e registrar com cenários representativos.                                                                                                                                                                                                                                        |
| Custo mínimo de operação                                                         | Arquitetura serverless; adoção explícita dos ambientes publicados e criação independente em outra conta. Revisar Billing e registrar custo observado. Créditos não são teto de gasto.                                                                                                        |

O [quadro de milestones](https://github.com/users/ederson-torresini/projects/6)
pode trazer critérios adicionais. A matriz de [requisitos e evidências](docs/milestone-audit.md)
lista pendências acadêmicas e limites de validação.

## Funcionalidades e limites

Cadastro, consulta e arquivamento de veículos; leituras de quilometragem;
trocas de óleo; previsão pela média das leituras; vencimento por tempo ou
quilometragem; notificações persistidas; histórico, auditoria e tema claro/escuro.

Web Push depende de configuração e permissão do navegador. Conforme o escopo
acordado, push substitui e-mail; envio de e-mail não faz parte desta entrega.
Quilometragem é informada manualmente. GPS, OBD2 automático e operação offline
não estão implementados. As pendências acadêmicas estão em
[milestones](docs/milestone-audit.md).

## Guias

- [Codespaces](docs/codespaces.md)
- [Arquitetura](docs/architecture.md)
- [Modelagem e regras](docs/data-model.md)
- [Validações executadas](docs/codespaces-validation.md)
- [Inventário AWS e limpeza](docs/aws-review.md)
- [Revisão do repositório](docs/repository-review.md)
- [Implementação](docs/implementation.md)
- [Contrato REST](docs/openapi.local.yaml)
- [Lambda e API com SAM local](docs/sam-local.md)
- [Estudo de quilometragem por GPS](docs/gps-study.md)
