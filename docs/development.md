# Desenvolvimento e testes locais

O mesmo código executa no Docker local, no Codespace e na Lambda. Local e
Codespace usam DynamoDB Local com credenciais fictícias, sem consumir AWS.
A execução cloud usa as credenciais do operador e o [guia Pulumi](../pulumi-start-aws/README.md).

O devcontainer instala AWS CLI, GitHub CLI, Docker e Pulumi CLI 3.277.0 pelo
instalador oficial, sem adicionar credenciais. Em Codespaces já existentes,
reconstrua o container para receber essas ferramentas ou siga a
[instalação oficial do Pulumi](https://www.pulumi.com/docs/install/).

## Rodar a aplicação

Requisitos: Node.js 22.12+ e Docker/Compose disponíveis. Se necessário,
reconstrua o dev container pela opção **Codespaces: Rebuild Container**.

```sh
npm ci
npm run dev
```

Abra a porta **8080** na aba **Ports**, com visibilidade **Private**. Clique
em **Entrar** para abrir a garagem pessoal de teste. Não há senha nem acesso
Google neste fluxo. O banco é DynamoDB Local, em volume persistente.

O Compose usa o projeto `autokeep-local` e publica a porta 8080. Duas cópias
na mesma máquina compartilham esse nome: `npm run dev` pode recriar containers
da outra cópia, e `npm run down` os remove. Não execute os comandos em uma
segunda cópia enquanto a primeira estiver ativa. Para avaliar um clone sem
afetar a execução existente, use um ambiente Docker separado. Os testes de
integração usam projetos descartáveis próprios e não têm essa restrição.

O script deriva a origem HTTPS de `CODESPACE_NAME` e
`GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN`. Essa origem é usada nos cookies e
na validação das escritas. Não copie o domínio de produção para a configuração
local. O Vite aceita o hostname específico do Codespace.

Para parar e preservar os dados:

```sh
npm run down
```

## Testar

```sh
npm test
npm run test:integration
npm run build
npm run build:lambda
```

A integração usa um DynamoDB Local temporário e recusa endpoints cloud.
O Compose usa credenciais fictícias para `http://db:8000`; não recebe as
credenciais AWS reais do terminal.

## Infraestrutura e credenciais

`npm run dev` não executa Pulumi. Os containers recebem apenas credenciais
fictícias para o banco local, mesmo que o terminal tenha credenciais AWS reais.
Não passe secrets ao frontend nem crie arquivos de chave no repositório.

Para validar a AWS com sua própria conta, siga o [guia Pulumi](../pulumi-start-aws/README.md).
O backend local do Pulumi dispensa token/acesso à organização do grupo.
Secrets do Codespace e de Actions são configurações independentes.

## Lambda com SAM local

O SAM emula o API Gateway e executa a Lambda de `lambda/index.ts` no Docker.
O Compose do SAM usa a tabela `autokeep-sam` em uma instância separada do
DynamoDB Local. A interface web continua disponível com `npm run dev`.

### Iniciar SAM

Requisitos: Node.js 22.12+, AWS SAM CLI e Docker Desktop em modo Linux.
Os comandos usam as portas locais 3000 (API) e 8000 (DynamoDB). Rode na raiz:

```sh
npm ci
npm run sam:validate
npm run sam:build
npm run sam:db
npm run sam:local
```

O primeiro build e a primeira requisição podem baixar imagens. Os scripts
usam credenciais fictícias para o banco local. O template é para execução
local. A infraestrutura publicada é gerenciada pelo Pulumi.

### Verificar SAM

Em outro terminal:

```sh
curl --fail http://127.0.0.1:3000/api/health
npm run sam:test
npm run sam:test:integration
```

O primeiro comando deve retornar `status: ok`. Os testes verificam saúde,
sessão, autorização, isolamento entre organizações e gravações na tabela
local. A suíte de integração cria dados de teste exclusivos para cada execução.

Pare o servidor SAM com **Ctrl+C** e rode `npm run sam:down` para parar o
DynamoDB do SAM. O volume local preserva os dados.

## O que os testes verificam

- `npm test`: regras de manutenção, leituras manuais/datas, sessão dev, OAuth
  simulado, autorização, histórico e segurança dos planos de deploy.
- `npm run test:integration`: API real com DynamoDB Local descartável; ciclo de
  veículo, manutenção, isolamento, auditoria, avisos e push simulado. Executa
  com origem localhost e com encaminhamento do Codespaces.
- `npm run build && npm run build:lambda && npm run test:lambda`: pacote Lambda
  gerado, incluindo evento do API Gateway, origem HTTPS do CloudFront, login e cadastro.
- `npm ci --prefix pulumi-start-aws && npm test --prefix pulumi-start-aws`:
  construção da infraestrutura com contas simuladas, sem chamadas AWS.

A lista de [resultados e limites](validation.md) separa essas verificações de
OAuth interativo, entrega de push em aparelho e up/destroy reais.
