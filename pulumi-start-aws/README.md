# Infraestrutura AWS

O modo padrão cria a infraestrutura na conta autenticada. Account ID é
obtido via STS, e Pulumi cria a execution role da Lambda. Nenhuma configuração
de conta, credencial, segredo OAuth ou estado Pulumi é necessário no clone.
Arquivos `Pulumi.<stack>.yaml` e seus backups são locais e ignorados pelo Git.

## Avaliar dev numa conta própria

Requisitos: Node.js 22.12+, [Pulumi CLI](https://www.pulumi.com/docs/install/),
AWS CLI e credenciais válidas da conta do operador. O CI usa Pulumi CLI 3.277.0.
Para perfil próprio, use `aws configure --profile avaliacao` e
`export AWS_PROFILE=avaliacao`. Variáveis AWS de outra conta devem ser removidas
antes de usar esse perfil. Confira `aws sts get-caller-identity`.

Na raiz do clone:

```sh
npm ci
npm run build
npm run build:lambda
cd pulumi-start-aws
npm ci
pulumi login --local
pulumi stack init dev
pulumi config set aws:region us-east-1 --stack dev
pulumi preview --stack dev --diff
```

Se dev já existir nesse backend, selecione com `pulumi stack select dev`.
O backend local pode solicitar senha de criptografia e não exige token Pulumi
Cloud. Para usar seu próprio Cloud, use `pulumi login https://api.pulumi.com`
e inicialize `SUA_ORGANIZACAO/autokeep/dev` em vez da stack local.

Plano esperado: tabela DynamoDB, role e policy IAM, grupo de logs com retenção
de 7 dias, Lambda, Function URL e duas permissões. São 8 recursos AWS, além da
stack/provider. O zip inclui API e frontend. A tabela usa 5 RCU/5 WCU e TTL;
Lambda usa Node.js 24, 256 MB. Dev não cria CDN, bucket, API Gateway, DNS ou OAuth.

Não exige `accountId`, `roleArn`, nomes de recursos ou imports. Se houver outro
AutoKeep na sua conta, isole os nomes **antes da criação**:

```sh
pulumi config set autokeep:resourcePrefix avaliacao --stack dev
pulumi preview --stack dev --diff
```

O plano usa `avaliacao-dev`, `avaliacao-api-dev` e os demais nomes derivados.
Não altere prefixos de uma implantação existente sem revisar substituições.

## Up e destroy de dev independente

```sh
pulumi up --stack dev
pulumi stack output appUrl --stack dev
pulumi destroy --stack dev --preview-only --diff
pulumi destroy --stack dev
```

Os comandos pedem confirmação. Up pode gerar cobrança conforme conta, franquia
e uso; preview não aplica recursos. Dev independente não usa protect/retainOnDelete
por padrão. Destroy apaga os dados e recursos, mantendo o cadastro da stack.
Um novo up recria o banco vazio; não recupera dados. `npm run down`, na raiz,
para somente os containers Docker e preserva o volume local.

A Lambda dev deriva a origem HTTPS da Function URL do contexto emitido pela
AWS na primeira requisição, sem confiar em headers fornecidos pelo cliente.
O botão Entrar abre somente a conta compartilhada de teste.

## Permissões necessárias

A identidade do operador e a execution role são diferentes. O operador precisa
de leitura/provisionamento dos recursos DynamoDB, IAM, CloudWatch Logs, Lambda,
Function URL e permissões, incluindo `iam:PassRole`. Políticas organizacionais
podem restringir essas operações. A role criada para a aplicação tem acesso
somente aos itens da tabela e aos logs desse ambiente.

Um preview bem-sucedido não comprova permissão para criar/apagar recursos.
O código não exige uma política Administrator/PowerUser. Créditos não impõem
teto técnico de consumo.

## Dev espelhada em produção

Ative o mesmo hosting e login Google de produção na stack `dev`. Use um domínio
ou subdomínio próprio de dev, um cliente Google OAuth de dev e o ARN de um
segredo de dev no Secrets Manager da conta autenticada, em `us-east-1`.
Selecione a `dev` no backend que já a gerencia antes de configurar:

```sh
pulumi config set aws:region us-east-1 --stack dev
pulumi config set autokeep:appOrigin https://dev.example.com --stack dev
pulumi config set autokeep:googleClientId SEU_CLIENT_ID_DEV --stack dev
pulumi config set autokeep:googleClientSecretArn ARN_DO_SEGREDO_DEV --stack dev
pulumi config set autokeep:domainName dev.example.com --stack dev
pulumi config set autokeep:customDomainEnabled true --stack dev
pulumi config set autokeep:hostingEnabled true --stack dev
pulumi preview --stack dev --diff
```

O plano usa a tabela e a Lambda da `dev` e adiciona S3 privado, CloudFront,
API Gateway, acesso ao segredo OAuth e, com o domínio configurado, Route 53
e ACM. Registre `https://dev.example.com/api/auth/google/callback` no cliente
Google de dev. Se criar uma zona para o subdomínio, delegue-a no DNS pai para
que o ACM valide o certificado.

Na migração da dev com Function URL, revise a retirada da URL, das permissões
associadas e do agendamento de push, caso esteja ativo. A URL antiga deixa de ser
o endereço da aplicação. Se a URL ou as permissões antigas estiverem protegidas
ou tiverem `retainOnDelete` por adoção, coordene a retirada desses três recursos
com o responsável pela stack antes do `pulumi up` e confira a remoção na AWS.
Revise o preview para confirmar que a tabela e a Lambda serão preservadas.

Para a implantação legada de dev que registra a tabela como `data` e a Lambda
como `api-function`, configure `autokeep:migrateLegacyDev=true` e o `accountId`
da conta que já gerencia esses recursos. Os aliases preservam as identidades no
estado e o nome físico da Lambda continua no formato `autokeep-dev-api`.
Mantenha essa configuração após a migração para preservar os nomes físicos.

## Produção na conta do operador

Prod exige cliente Google OAuth próprio e segredo existente no Secrets Manager
da mesma conta/região. Não copie IDs, ARNs ou credenciais de outra implantação.
No seu backend, a partir desta pasta:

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

Substitua os placeholders por sua configuração. HostedZoneId é opcional: se
informado, importa a zona pública existente; caso contrário, propõe nova zona,
cuja delegação deve ser feita no DNS pai. ACM aguarda validação DNS.
Hosting cria S3 privado/OAC, CloudFront e API Gateway HTTP. Esses serviços,
Route 53 e Secrets Manager podem gerar cobranças; revise o custo antes do up.
A avaliação dev dispensa todos eles.

Sem domínio próprio, use `customDomainEnabled=false`; a origem/callback OAuth
precisa corresponder à URL CloudFront final. O primeiro provisionamento pode
usar uma origem HTTPS provisória e, antes de testar login, atualizar appOrigin
para a saída cloudFrontUrl e aplicar novamente. Durante essa configuração,
login não fica operacional até origem e callback coincidirem.

```sh
pulumi up --stack prod
pulumi stack output cloudFrontUrl --stack prod
pulumi stack output googleCallbackUrl --stack prod
```

Registre o callback no Google. O valor do segredo nunca vai ao frontend/YAML:
a Lambda o lê via Secrets Manager com permissão restrita ao ARN. Produção
bloqueia o login dev e usa somente Google. Recursos prod têm protect por padrão.

## Recuperar uma implantação já publicada

Sua configuração pertence ao seu backend Pulumi. Depois de login e com acesso
às suas stacks, na raiz do repositório:

```sh
export PULUMI_STACK_PREFIX="SUA_ORGANIZACAO/autokeep"
node scripts/deployment-config.mjs dev
node scripts/deployment-config.mjs prod
```

O script recupera a configuração salva no último deploy para os arquivos locais
ignorados. Sobrescreve ajustes locais: use esse fluxo apenas para operar a versão
já publicada. Para alterar infraestrutura, configure e revise manualmente.
A compatibilidade com a versão antiga de adoção ativa adoptExisting somente
quando a configuração recuperada contém accountId/roleArn e não define o modo;
deriva domainName da origem já configurada quando necessário. Instalações
independentes não são convertidas em adoção.

Depois, na pasta `pulumi-start-aws`:

```sh
pulumi preview --stack "$PULUMI_STACK_PREFIX/dev" --diff
pulumi up --stack "$PULUMI_STACK_PREFIX/dev"
pulumi preview --stack "$PULUMI_STACK_PREFIX/prod" --diff
pulumi up --stack "$PULUMI_STACK_PREFIX/prod"
```

A adoção importa tabela, Lambda, URL/permissões existentes e usa role externa
**da mesma conta**. AccountId restringe o provider à conta esperada. Não serve
para reconstruir uma conta vazia. Protect/retainOnDelete continuam preservando
os recursos adotados: não use destroy para pausar essa implantação nem retire
proteções para contornar erros. Para somente inspecionar uma desativação:

```sh
pulumi destroy --stack "$PULUMI_STACK_PREFIX/dev" --preview-only --diff
```

## Opções

| Configuração autokeep                                      | Uso                                                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| resourcePrefix                                             | autokeep por padrão; 2–30 caracteres minúsculos, números ou hífen                                       |
| adoptExisting                                              | false por padrão; imports apenas quando true                                                            |
| accountId / roleArn                                        | Opcionais/ausentes na instalação independente; exigidos na adoção                                       |
| tableName / functionName                                   | Nomes derivados do prefixo/stack; compatibilidade com configurações antigas                             |
| protectResources                                           | false em dev independente; true em prod/adoção. RetainOnDelete somente na adoção                        |
| hostingEnabled                                             | false em dev; true em prod                                                                              |
| customDomainEnabled / domainName / hostedZoneId            | DNS/ACM opcionais em prod; hostedZoneId adota zona existente                                            |
| appOrigin                                                  | Origem HTTPS da aplicação; obrigatória em prod                                                          |
| googleClientId / googleClientSecretArn                     | Configuração OAuth própria, obrigatória em prod                                                         |
| pushEnabled / pushPublicKey / pushPrivateKey / pushSubject | Push opcional em dev. Chave privada como secret Pulumi; configure appOrigin com appUrl antes de agendar |

Testes, previews e limites: [validação](../docs/validation.md).
Configuração de Actions: [CI/CD](../docs/continuous-deployment.md).
Referências oficiais: [config refresh](https://www.pulumi.com/docs/iac/cli/commands/pulumi_config_refresh/)
e [identidade AWS](https://www.pulumi.com/registry/packages/aws/api-docs/getcalleridentity/).
