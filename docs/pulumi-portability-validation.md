# Validação de portabilidade do Pulumi

Revisão de 01/12/2026, na branch `fix/portable-pulumi-and-project-spec`.
Esta revisão responde ao bloqueio reportado pelo professor: exigir a conta,
execution role e recursos existentes do grupo impedia reproduzir o projeto.

## Correção

A configuração padrão de dev descobre a conta autenticada via STS e declara
criação de tabela, role/policy, logs, Lambda, Function URL e suas permissões.
Não exige account ID, ARN de role, imports, DNS ou Google. Os identificadores
dos ambientes publicados ficaram em presets explícitos de adoção; o workflow
usa esses presets em preview e up. O guard consulta o bucket no estado em vez
de fixar seu nome/account ID no código.

O [guia de reprodução](../pulumi-start-aws/README.md) apresenta os comandos
para instalação independente e para os ambientes do grupo separadamente.

## Validações executadas

| Verificação                              | Resultado                                                                                                                                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                               | 23 testes aprovados; executados localmente e no Codespace                                                                                                                                                   |
| `npm run test:integration`               | Integração aprovada com DynamoDB Local descartável nas origens localhost e Codespaces, localmente                                                                                                           |
| `npm run build` e `npm run build:lambda` | Aprovados localmente e no Codespace Linux                                                                                                                                                                   |
| `npm run test:lambda`                    | Pacote Lambda gerado aprovado localmente e no Codespace: primeira inicialização sem APP_ORIGIN, frontend, origem HTTPS, rejeição de origem externa, login e cadastro/consulta de veículo com DynamoDB Local |
| `npm test --prefix pulumi-start-aws`     | 4 testes aprovados localmente e no Codespace: dev/prod independentes e adotados, com duas contas AWS simuladas distintas                                                                                    |
| Links locais e `git diff --check`        | Sem links locais quebrados nem erros de whitespace                                                                                                                                                          |

## Previews reais no Codespace

Pulumi CLI 3.277.0, SDKs fixados no lockfile e credenciais AWS válidas da conta
do grupo. Nenhum comando up ou destroy foi aplicado nesta revisão.

| Cenário                                               | Resultado do preview                                                                                                                   |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Dev publicado, `--config-file deployments/dev.yaml`   | 6 recursos iguais e 1 atualização: somente código/hash e metadado calculado da Lambda                                                  |
| Prod publicado, `--config-file deployments/prod.yaml` | 38 iguais, 2 atualizações, 2 criações e 2 exclusões; mudanças restritas ao código Lambda e à rotação dos objetos estáticos do frontend |
| Dev independente, configuração padrão e estado vazio  | Plano de criação de stack/provider e dos 8 recursos AWS esperados; sem imports, role externa, OAuth ou DNS                             |
| Guard do CD sobre os previews reais dev/prod          | Ambos aprovados por `validateDeploymentPreview`, com bucket consultado da saída da stack                                               |

Comandos dos ambientes publicados, a partir da raiz:

```sh
pulumi -C pulumi-start-aws preview --stack riedel-gabriela-org/autokeep/dev --config-file deployments/dev.yaml --non-interactive --json
pulumi -C pulumi-start-aws preview --stack riedel-gabriela-org/autokeep/prod --config-file deployments/prod.yaml --non-interactive --json
```

O cenário independente usou cópia temporária do programa e do YAML padrão,
backend local novo, stack dev vazia e os artefatos gerados. Isso isolou a
avaliação do estado cloud existente. Os planos completos ficaram em arquivos
temporários do Codespace; esta documentação contém somente o resumo, sem
exportar variáveis de ambiente ou secrets.

## Limites da evidência

O preview independente real usou as credenciais disponíveis da conta do grupo;
a variação de conta foi testada com mocks, não com credenciais reais do professor.
Não se provisionou um segundo ambiente AWS. O preview não prova permissões de
criação/exclusão, ausência de conflitos de nomes ou disponibilidade de franquia.

O ciclo real up/destroy em uma conta nova não foi executado. Dev independente
declara recursos sem proteção/retenção por padrão; os ambientes adotados mantêm
suas proteções. Não retire proteções da implantação existente para testar exclusão.
Nenhum serviço AWS adicional foi criado nesta validação.
