# Infraestrutura AWS do AutoKeep

Há dois modos explícitos. **Instalação independente** é o padrão: cria os
recursos na conta AWS autenticada, sem exigir recursos do grupo. **Adoção** é
reservada aos ambientes já publicados, com presets em `deployments/dev.yaml`
e `deployments/prod.yaml`. Seus account IDs, ARNs e zona são identificadores
daquela implantação, não valores que o avaliador deve substituir no código.

## Avaliar em outra conta, sem criar recursos

Requisitos: Node.js 22.12+, [Pulumi CLI](https://www.pulumi.com/docs/install/),
AWS CLI e credenciais válidas da conta de avaliação. Use a cadeia padrão AWS
(perfil configurado, SSO ou variáveis AWS); não coloque credenciais em YAML.
O CLI usado pelo CI é 3.277.0; os SDKs são fixados pelo lockfile.

Na raiz do repositório:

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

Se dev já existir nesse backend local, selecione com `pulumi stack select dev`.
O backend local pode solicitar senha de criptografia; não exige conta ou token
do Pulumi Cloud. Para usar seu próprio Pulumi Cloud, use `pulumi login` e
`pulumi stack init SUA_ORGANIZACAO/autokeep/dev` em vez do backend local.

O preview usa STS para descobrir a conta efetiva. Não exige `accountId`,
`roleArn`, `tableName`, `functionName`, OAuth ou DNS em dev. Não há imports
implícitos. A região suportada é `us-east-1`, configurada no YAML padrão.
O pacote `dist/autokeep-lambda.zip` e o frontend devem existir antes do preview.

Plano esperado para uma instalação dev vazia, além de stack/provider:

| Recurso                              | Finalidade                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| DynamoDB `autokeep-dev`              | Persistência, 5 RCU/5 WCU provisionadas e TTL                                   |
| IAM role e policy `autokeep-api-dev` | Lambda assume a role; acesso somente aos itens da tabela e aos logs do ambiente |
| CloudWatch Log Group                 | Logs da Lambda, com retenção de 7 dias                                          |
| Lambda `autokeep-api-dev`            | API e frontend, Node.js 24, 256 MB                                              |
| Function URL + duas permissões       | Endpoint HTTPS de dev; autenticação da aplicação pelo botão Entrar              |

`preview` não aplica alterações AWS. O programa ainda consulta APIs AWS e
precisa de credenciais válidas. Ele não usa credenciais fictícias de DynamoDB
Local. Testes com mocks não comprovam permissões reais de provisionamento.

## Subir e destruir o dev independente

Após revisar o plano e os custos da sua conta:

```sh
pulumi up --stack dev
pulumi stack output appUrl --stack dev
```

Abra a URL e clique em Entrar. Essa é uma conta compartilhada de teste. Dev
não cria bucket, CDN, API Gateway ou zona DNS. Na primeira requisição, a Lambda
deriva a origem HTTPS do contexto da Function URL emitido pela AWS; não confia
nos headers Origin/Host para definir a origem autorizada.

Para excluir **os recursos e dados desse dev independente**, com confirmação:

```sh
pulumi destroy --stack dev --preview-only --diff
pulumi destroy --stack dev
```

O dev independente não tem `protect` nem `retainOnDelete` por padrão. O cadastro
da stack permanece; `pulumi up --stack dev` recria a infraestrutura vazia.
Isso não restaura dados excluídos. Para parar só Docker, use `npm run down` na raiz.

Não execute esses comandos contra o backend/stacks do grupo. Recursos com os
mesmos nomes, na mesma conta e fora do estado selecionado, podem causar conflito:
use uma conta/ambiente limpo ou faça adoção explícita, após inventariar os recursos.
Alterar account IDs não importa recursos nem concede permissões.

## Permissões da identidade que executa Pulumi

A identidade de implantação é diferente da execution role da Lambda. Para
provisionar dev, ela precisa criar/consultar/atualizar/remover os recursos da
tabela DynamoDB, role/policy IAM, grupo de logs, função, URL e permissões Lambda,
além de `iam:PassRole` para a role criada e leitura de sua identidade STS.
SCPs e permission boundaries também podem restringir essas operações.

Um preview não demonstra que a identidade consegue executar up ou destroy.
Não se exige PowerUser/Administrator no código: as permissões de provisionamento
devem ser concedidas pelo responsável da conta conforme o plano.

## Ambientes já publicados do grupo

Use o Codespace com credenciais AWS da implantação existente e acesso às stacks
`riedel-gabriela-org/autokeep/dev` e `riedel-gabriela-org/autokeep/prod`.
Gere os mesmos builds e instale as dependências conforme os comandos anteriores.
Na pasta `pulumi-start-aws`:

```sh
pulumi login https://api.pulumi.com
pulumi preview --stack riedel-gabriela-org/autokeep/dev --config-file deployments/dev.yaml --diff
pulumi up --stack riedel-gabriela-org/autokeep/dev --config-file deployments/dev.yaml
pulumi stack output appUrl --stack riedel-gabriela-org/autokeep/dev
```

Depois de testar dev, publique os mesmos artefatos em prod:

```sh
pulumi preview --stack riedel-gabriela-org/autokeep/prod --config-file deployments/prod.yaml --diff
pulumi up --stack riedel-gabriela-org/autokeep/prod --config-file deployments/prod.yaml
pulumi stack output appUrl --stack riedel-gabriela-org/autokeep/prod
```

Esses presets ativam `adoptExisting`, limitam o provider à conta esperada e
informam a execution role externa. A tabela, Lambda e URL são importadas; nomes
lógicos e configurações da implantação são preservados. A adoção não garante
reconstrução em conta vazia, pois depende de recursos externos existentes.
Não crie outra zona para o domínio delegado já publicado.

Recursos adotados continuam com `protect` e `retainOnDelete`. Para apenas
inspecionar uma eventual desativação de dev:

```sh
pulumi destroy --stack riedel-gabriela-org/autokeep/dev --config-file deployments/dev.yaml --preview-only --diff
```

O preview pode informar o bloqueio por proteção. Não remova essas proteções para
contornar um erro. A exclusão definitiva exige revisar dados, dependências e
recursos retidos; destroy não pausa serviços nem garante custo zero.

## Configuração de produção em outra conta

Produção exige OAuth real; não reutilize Client ID, segredo, domínio ou zona do
grupo. Crie a stack prod no seu backend e configure seus próprios valores:

```sh
pulumi stack init prod
pulumi config set aws:region us-east-1 --stack prod
pulumi config set autokeep:hostingEnabled true --stack prod
pulumi config set autokeep:appOrigin https://SEU_DOMINIO --stack prod
pulumi config set autokeep:googleClientId SEU_CLIENT_ID --stack prod
pulumi config set autokeep:googleClientSecretArn ARN_DO_SEU_SEGREDO --stack prod
pulumi config set autokeep:customDomainEnabled true --stack prod
pulumi config set autokeep:domainName SEU_DOMINIO --stack prod
pulumi preview --stack prod --diff
```

Os valores em maiúsculas são placeholders. O segredo deve existir no Secrets
Manager da mesma conta e região. Se já possui uma zona pública para esse domínio,
configure `hostedZoneId`; caso contrário, Pulumi propõe uma zona nova, cuja
delegação deve ser feita no DNS pai. ACM valida o certificado após a delegação.
`customDomainEnabled=false` dispensa zona/ACM/registros; nesse caso `appOrigin`
e o callback devem corresponder à URL CloudFront final.

Hosting cria S3 privado, OAC, CloudFront, API Gateway HTTP e permissões Lambda.
Domínio próprio acrescenta Route 53, ACM e registros. Revise custos antes de
qualquer up: zona DNS e Secrets Manager podem cobrar independentemente de uso;
créditos não são limite técnico de gastos. Nada disso é necessário para dev.

O servidor recebe `NODE_ENV=production`, `AUTH_MODE=google` e
`DEV_LOGIN_ENABLED=false`. A Lambda lê o segredo com permissão restrita ao ARN.
Texto puro ou JSON com `client_secret`, `GOOGLE_CLIENT_SECRET` ou
`autokeep/google-oauth-client-secret` são aceitos. Nunca coloque seu valor no
frontend, terminal, documentação ou YAML. Configure o callback no Google:

```sh
pulumi stack output googleCallbackUrl --stack prod
```

## Configurações e opções

| Chave autokeep                                             | Padrão / uso                                                                                                                                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| adoptExisting                                              | false; true somente para importação explícita                                                                                                                                |
| accountId                                                  | Opcional no modo independente: conta permitida pelo provider. Obrigatório na adoção. A conta efetiva é descoberta por STS.                                                   |
| roleArn                                                    | Somente adoção; no modo independente, Pulumi cria a role                                                                                                                     |
| tableName / functionName                                   | `autokeep-STACK` / `autokeep-api-STACK`; devem corresponder à stack dev ou prod                                                                                              |
| protectResources                                           | false em dev independente; true em prod ou adoção. Retenção por retainOnDelete é ativada somente na adoção.                                                                  |
| hostingEnabled                                             | false em dev; true em prod                                                                                                                                                   |
| customDomainEnabled / domainName / hostedZoneId            | Domínio opcional; hostedZoneId importa uma zona existente                                                                                                                    |
| appOrigin                                                  | Origem HTTPS de produção. Dev novo resolve sua URL no contexto AWS; dev adotado consulta a URL existente.                                                                    |
| googleClientId / googleClientSecretArn                     | Obrigatórios em prod; identificadores próprios da implantação                                                                                                                |
| pushEnabled / pushPublicKey / pushPrivateKey / pushSubject | Push opcional em dev; privateKey deve ser secret Pulumi. No dev independente, configure appOrigin com a saída appUrl antes do agendamento. Revisar custo antes de habilitar. |

## CI e validação

Os [resultados desta revisão](../docs/pulumi-portability-validation.md) registram
previews reais das stacks existentes e da configuração padrão com estado vazio.

`npm test` nesta pasta compila o programa e testa os recursos com mocks Pulumi,
incluindo conta independente, permissões, OAuth/DNS configuráveis e preservação
da adoção. Não chama AWS, não executa CLI preview e não prova acesso à conta.

O workflow usa os presets do grupo explicitamente em preview e up. O guard
permite somente código da Lambda e objetos do bucket consultado no estado da
stack. Alterações IAM, DNS ou outros recursos exigem revisão manual. Secrets
de Codespaces e Actions são separados; veja [CI/CD](../docs/continuous-deployment.md).

Referências: [preview e --config-file](https://www.pulumi.com/docs/iac/cli/commands/pulumi_preview/),
[identidade da conta AWS](https://www.pulumi.com/registry/packages/aws/api-docs/getcalleridentity/),
[permissões DynamoDB transacionais](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html).
