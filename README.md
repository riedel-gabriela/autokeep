# AutoKeep

Garagem pessoal para registrar veículos, quilometragem manual, trocas de óleo e
avisos de manutenção. A aplicação usa React, Express, AWS Lambda e DynamoDB.

## Avaliar Pulumi pelo GitHub

1. Entre no GitHub com uma conta que tenha acesso de escrita ao AutoKeep.
2. Abra [Actions → Avaliação Pulumi](https://github.com/riedel-gabriela/autokeep/actions/workflows/pulumi-evaluation.yml),
   clique em **Run workflow**, selecione `main` e confirme.
3. Abra a execução e confira o **Summary**. Em uma stack dev vazia, o plano
   inclui CloudFront, bucket S3 privado, API Gateway HTTP, Lambda e DynamoDB.

O workflow usa uma role AWS já configurada via OIDC. Basta a conta GitHub do
avaliador. O preview gera o plano sem provisionar recursos. Dev e produção usam
a mesma arquitetura de hospedagem. Dev usa o domínio padrão do CloudFront e
login de teste. Produção usa Google OAuth e admite domínio próprio.

## Rodar em desenvolvimento

Com Node.js 22.12+ e Docker com Compose em execução, rode na raiz:

```sh
npm ci
npm run dev
```

Abra <http://localhost:8080> e clique em **Entrar**. No Codespace, abra a porta
privada **8080** em **Ports**. Use uma cópia por ambiente Docker, pois o nome do
projeto e a porta são compartilhados. Para parar e preservar o banco local, rode
`npm run down`. Veja o [guia de desenvolvimento](docs/development.md).

## Pulumi com as credenciais do avaliador

Instale AWS CLI e [Pulumi CLI](https://www.pulumi.com/docs/install/) e autentique-se
na sua conta AWS. O [guia Pulumi](pulumi-start-aws/README.md#avaliar-dev-numa-conta-própria)
explica como configurar um perfil e quais permissões são necessárias.

Na raiz do clone, rode:

```sh
aws sts get-caller-identity
npm ci
npm run build
npm run build:lambda
cd pulumi-start-aws
npm ci
pulumi login --local
pulumi stack init dev
pulumi config set aws:region us-east-1 --stack dev
pulumi config set autokeep:resourcePrefix avaliacao --stack dev
pulumi preview --stack dev --diff
```

Confira a conta na saída do STS antes do preview. Se `dev` já existir no backend
local, confirme que é a stack da avaliação e use `pulumi stack select dev` em vez
de `init`. Preserve o prefixo se a stack já tiver recursos provisionados. O
projeto detecta o account ID e planeja a criação da role da Lambda.

Para provisionar e depois remover **somente o dev independente da avaliação**:

```sh
pulumi up --stack dev
pulumi stack output appUrl --stack dev
pulumi destroy --stack dev --preview-only --diff
pulumi destroy --stack dev
```

`up` pode gerar cobrança. `appUrl` retorna a URL do CloudFront. `destroy` apaga
os recursos e dados dessa stack.

## Documentação

- [Especificação](docs/specification.md) com resumo, requisitos, regras de negócio,
  casos de uso, diagramas de blocos e fluxogramas.
- [Modelo de dados](docs/data-model.md) e [contrato da API](docs/openapi.local.yaml).
- [Testes locais](docs/development.md#o-que-os-testes-verificam) e
  [resultados de validação](docs/validation.md).
- [Infraestrutura AWS](pulumi-start-aws/README.md) e
  [CI, deploy e configuração da avaliação](docs/continuous-deployment.md).
