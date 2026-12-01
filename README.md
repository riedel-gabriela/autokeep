# AutoKeep

Aplicação web de garagem pessoal para registrar veículos, quilometragem manual,
trocas de óleo, histórico e avisos de manutenção. React/TypeScript no navegador,
Express em AWS Lambda e DynamoDB. Produção autentica com Google OAuth; dev
oferece uma conta de teste pelo botão **Entrar**.

## Documentação para avaliação

A [especificação do projeto](docs/specification.md) reúne os elementos exigidos:

| Item               | Seção                                                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resumo             | [Resumo](docs/specification.md#resumo)                                                                                                                |
| Requisitos         | [Funcionais](docs/specification.md#requisitos-funcionais-do-produto) e [não funcionais](docs/specification.md#requisitos-não-funcionais-e-evidências) |
| Regras de negócio  | [RN01–RN15](docs/specification.md#regras-de-negócio)                                                                                                  |
| Casos de uso       | [UC01–UC08](docs/specification.md#casos-de-uso)                                                                                                       |
| Diagrama de blocos | [Produção e desenvolvimento](docs/specification.md#diagrama-de-blocos)                                                                                |
| Fluxogramas        | [Autenticação, cadastro, leituras, óleo e avisos](docs/specification.md#fluxogramas)                                                                  |

Complementos: [modelo de dados](docs/data-model.md), [contrato REST](docs/openapi.local.yaml)
e [validações e pendências](docs/validation.md).

## Rodar em desenvolvimento

Requisitos: Node.js 22.12+ e Docker com Compose em execução. Na raiz:

```sh
npm ci
npm run dev
```

Abra <http://localhost:8080> e clique em **Entrar**. No Codespace, abra a porta
**8080** em **Ports**, mantendo-a privada. Usa DynamoDB Local e credenciais
fictícias, sem acesso à AWS.

Os comandos usam o projeto Docker `autokeep-local` e a porta 8080. Mantenha
somente uma cópia em execução por ambiente Docker: outra cópia reutiliza os
mesmos containers e banco, e seu comando de parada também afeta essa instância.
Para uma avaliação isolada, use outro ambiente Docker ou pare a execução
anterior pela sua pasta de origem antes de iniciar a nova.

Para parar preservando o volume local:

```sh
npm run down
```

Veja detalhes de [Docker, Codespaces, testes e SAM](docs/development.md).

## Avaliar Pulumi pelo GitHub

1. Entre no GitHub com a conta que recebeu acesso de colaborador ao AutoKeep.
2. Abra **Actions → Avaliação Pulumi → Run workflow**, selecione `main` e clique
   em **Run workflow**. Não há campos para preencher.
3. Abra a execução mais recente e confira **Summary**. A etapa **Testar Pulumi
   com AWS simulada** deve passar. O preview de uma stack dev vazia deve mostrar
   10 criações planejadas (8 recursos AWS, mais a stack e o provider).

Os testes com AWS simulada rodam sem configuração. Quando o responsável
[habilita a role de avaliação](docs/continuous-deployment.md#preview-para-avaliação),
o mesmo workflow também mostra o preview real de uma stack dev vazia. O
avaliador entra apenas no GitHub e não fornece chaves AWS ou token Pulumi.

## Pulumi com as credenciais do avaliador

Requisitos adicionais: [Pulumi CLI](https://www.pulumi.com/docs/install/), AWS CLI
e credenciais da sua própria conta. Não é necessário acesso à organização
Pulumi do grupo, informar account ID ou fornecer uma role existente.
A região suportada é `us-east-1`. O devcontainer prepara as CLIs; em um
terminal próprio, instale-as antes de seguir os comandos.

Use seu perfil AWS ou as variáveis fornecidas pelo responsável pela conta.
Para configurar um perfil próprio, sem gravar credenciais no repositório:

```sh
aws configure --profile avaliacao
export AWS_PROFILE=avaliacao
aws sts get-caller-identity
```

Se o terminal já tiver variáveis AWS de outra conta, remova-as dessa sessão
com `unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN` antes de
usar o perfil. Confira a identidade retornada pelo STS.

A partir da raiz, prepare o build e um backend Pulumi local independente:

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

O Pulumi pode pedir uma senha de criptografia para o backend local. Se a stack
já existir nesse backend, use `pulumi stack select dev`. Não copie configurações
de outras implantações para executar esta avaliação. Para evitar conflitos com
um AutoKeep já existente na mesma conta, antes do primeiro preview/up:

```sh
pulumi config set autokeep:resourcePrefix avaliacao --stack dev
pulumi preview --stack dev --diff
```

`preview` consulta a conta e calcula o plano, sem criar recursos AWS. O programa
cria sua própria execution role; não pede `autokeep:roleArn` no modo independente.
Dev não precisa de OAuth, domínio, S3, CloudFront ou recursos do grupo.

Para criar e depois excluir **esse dev independente**, revise o plano e confirme:

```sh
pulumi up --stack dev
pulumi stack output appUrl --stack dev
pulumi destroy --stack dev --preview-only --diff
pulumi destroy --stack dev
```

`up` pode gerar cobrança conforme sua conta/franquia/uso. `destroy` remove os
recursos e dados desse dev, mas mantém a stack; um novo up cria um banco vazio.
Para stacks adotadas já publicadas, há proteções de exclusão. O [guia Pulumi](pulumi-start-aws/README.md)
explica essa diferença, a configuração de produção e a recuperação da configuração
no backend de cada operador. Configurações por conta não são versionadas.

## Testar

Na raiz:

```sh
npm test
npm run test:integration
npm run build
npm run build:lambda
npm run test:lambda
npm ci --prefix pulumi-start-aws
npm test --prefix pulumi-start-aws
```

Integração e teste Lambda usam Docker com banco descartável. Os builds não
publicam a aplicação. A [CI](.github/workflows/ci.yml) valida pushes e PRs sem
credenciais cloud; o [deploy automático](docs/continuous-deployment.md) só é
habilitado na main quando as variáveis e secrets do operador forem configurados.

## Escopo

Garagem pessoal, entrada manual, previsões por distância/tempo, auditoria,
histórico e notificações no aplicativo. Web Push depende de configuração e de
permissão do navegador; entrega real em produção ainda precisa de evidência.
E-mail foi substituído por push no escopo informado pelo responsável.
GPS/OBD2 automático, gestão de frota e offline não estão implementados.
O [estudo GPS](docs/gps-study.md) é uma proposta separada.
