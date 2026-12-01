# CI e deploy automático

A CI executa em pushes e PRs: varredura de credenciais com Gitleaks, testes,
integração com DynamoDB Local, build web/Lambda, teste do pacote Lambda e testes
Pulumi com contas simuladas. Não precisa de secrets AWS ou Pulumi para verificar
um clone/fork. O Gitleaks verifica o histórico disponível com valores redigidos.

## Habilitar o deploy do seu repositório

Somente a main publica, após verify aprovado, e somente quando estas **variáveis
Actions** estiverem definidas em Settings → Secrets and variables → Actions:

| Variável            | Valor do operador                                                |
| ------------------- | ---------------------------------------------------------------- |
| PULUMI_STACK_PREFIX | SUA_ORGANIZACAO/autokeep, com stacks dev e prod já provisionadas |
| AWS_ACCOUNT_ID      | Account ID esperado para a identidade de deploy                  |

Cadastre também os **secrets Actions**:

| Secret                | Finalidade                                    |
| --------------------- | --------------------------------------------- |
| AWS_ACCESS_KEY_ID     | Identidade autorizada para o deploy           |
| AWS_SECRET_ACCESS_KEY | Credencial correspondente                     |
| AWS_SESSION_TOKEN     | Somente para credencial temporária            |
| PULUMI_ACCESS_TOKEN   | Acesso às suas stacks no backend Pulumi Cloud |

Secrets de Codespaces não passam automaticamente para Actions. O script
`node scripts/configure-actions-secrets.mjs` copia os valores AWS/Pulumi do
terminal para o repositório atual usando stdin, após autenticar o GitHub CLI
com acesso a secrets. Não imprime os valores. Não fornece credenciais em um clone.
O Client Secret Google continua no Secrets Manager e não é copiado para Actions.

Sem as variáveis, a publicação fica desabilitada e a CI continua executando.
O job usa o environment `production`; restrições e revisores desse environment
são administrados no GitHub. As credenciais precisam corresponder à conta
esperada e às permissões da implantação; a aplicação não concede essas permissões.

## Configuração da implantação

A configuração específica da conta fica no backend Pulumi e nos arquivos locais
ignorados pelo Git, não no repositório. `scripts/deployment-config.mjs` recupera
os valores do último deploy, incluindo secrets criptografados. Compatibilidade
com stacks antigas é tratada sem converter stacks independentes em adoção.
O script sobrescreve a configuração local; serve para publicar a configuração
já implantada, não para aplicar ajustes locais novos de infraestrutura.

Para publicar manualmente a aplicação já provisionada, na raiz:

```sh
export PULUMI_STACK_PREFIX="SUA_ORGANIZACAO/autokeep"
node scripts/deploy.mjs dev
node scripts/cloud-smoke.mjs dev "$(pulumi -C pulumi-start-aws stack output appUrl --stack "$PULUMI_STACK_PREFIX/dev")"
node scripts/deploy.mjs prod
node scripts/cloud-smoke.mjs prod "$(pulumi -C pulumi-start-aws stack output appUrl --stack "$PULUMI_STACK_PREFIX/prod")"
```

Gere/teste os artefatos antes, conforme o README. Para primeiro provisionamento
ou mudanças de infraestrutura, siga o [guia Pulumi](../pulumi-start-aws/README.md).

## Promoção e limites

O workflow guarda um único pacote validado, publica dev, executa smoke test e
promove os mesmos artefatos para prod. A URL é consultada na saída da stack,
sem domínio fixado no script. Os smoke tests conferem build, saúde da API,
provedores e bloqueio do login dev em produção; não fazem login Google interativo.

O guard aceita somente código/hash/metadado calculado da Lambda e objetos
estáticos no bucket retornado pela stack. Bloqueia novas infraestruturas,
substituições, permissões, DNS, tabelas e mudanças de configuração da Lambda.
O plano validado é o mesmo aplicado com up --plan. Não há rollback destrutivo
automático; falhas exigem revisão. Deploys são serializados e não cancelados
no meio por outro push. Créditos não são limite técnico de consumo.

Resultados executados e limites: [validação](validation.md).

## Preview para avaliação

O workflow **Avaliação Pulumi** é manual e roda apenas em `main`. Os testes
com AWS simulada funcionam assim que o arquivo chega à branch padrão. Para
habilitar o preview real, o responsável pelo projeto configura uma única vez:

1. Em IAM, configure o provedor OIDC `https://token.actions.githubusercontent.com`
   com público `sts.amazonaws.com`, ou reutilize o provedor existente.
2. Crie uma role dedicada para o preview. Na política de confiança, autorize
   `sts:AssumeRoleWithWebIdentity` para esse provedor e restrinja a audiência
   a `sts.amazonaws.com` e o `sub` exato à `main` deste repositório. Use o
   formato de `sub` configurado no seu repositório, conforme o
   [guia de OIDC do GitHub](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws).
   Comece sem anexar políticas de permissões. O preview de estado vazio consulta
   a identidade via STS, que [dispensa permissões IAM](https://docs.aws.amazon.com/STS/latest/APIReference/API_GetCallerIdentity.html).
3. Em **Settings → Secrets and variables → Actions → Variables**, cadastre
   `AWS_PREVIEW_ROLE_ARN` com o ARN da role dedicada. Rode o workflow uma vez
   para confirmar a autenticação e a geração do plano.

O workflow usa estado local descartável, prefixo `avaliacao` e uma sessão AWS
de 15 minutos. O plano fica no **Summary**. O professor só precisa de acesso
de escrita ao repositório para clicar em **Run workflow**. A autenticação é
separada do deploy e não usa as chaves de produção.
