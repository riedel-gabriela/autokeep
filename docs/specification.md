# Especificação do AutoKeep

## Resumo

O AutoKeep é uma aplicação web de garagem pessoal. O proprietário cadastra
veículos, informa quilometragem, registra trocas de óleo e acompanha histórico,
previsões e avisos de manutenção. React/TypeScript compõe o frontend;
Express/TypeScript é executado localmente ou em AWS Lambda; DynamoDB persiste
os dados. Produção autentica pelo Google OAuth; dev disponibiliza uma conta de teste.

## Requisitos funcionais do produto

| ID   | Requisito                                                                     | Caso de uso / regra                                                                       |
| ---- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| RF01 | Autenticar por provedor externo em produção e encerrar sessão.                | UC01; RN01–RN03                                                                           |
| RF02 | Restringir os dados à garagem pessoal de cada proprietário.                   | UC01–UC08; RN02                                                                           |
| RF03 | Cadastrar, listar, detalhar e arquivar veículos.                              | UC02, UC03, UC07; RN04–RN05, RN14                                                         |
| RF04 | Registrar leituras manuais de quilometragem.                                  | UC04; RN05–RN06                                                                           |
| RF05 | Registrar trocas de óleo e seu tipo, data e quilometragem.                    | UC05; RN07–RN08                                                                           |
| RF06 | Calcular média diária, previsão e estado da manutenção.                       | UC03; RN08–RN11                                                                           |
| RF07 | Consultar histórico e auditoria das operações críticas.                       | UC06; RN14–RN15                                                                           |
| RF08 | Persistir avisos e permitir marcá-los como lidos. Oferecer Web Push opcional. | UC08; RN10, RN12–RN13                                                                     |
| RF09 | Disponibilizar cliente web, backend cloud, API REST e persistência.           | [Arquitetura](#diagrama-de-blocos), [OpenAPI](openapi.local.yaml), [dados](data-model.md) |
| RF10 | Separar desenvolvimento e produção e gerenciar implantação por IaC e CI/CD.   | [Pulumi](../pulumi-start-aws/README.md), [CI/CD](continuous-deployment.md)                |

## Requisitos não funcionais e evidências

| ID    | Requisito                       | Situação / critério de avaliação                                                                                                                                                                                                |
| ----- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RNF01 | Responsividade                  | Layout adaptável implementado; registrar evidências em celular e desktop.                                                                                                                                                       |
| RNF02 | Baixa latência                  | Serverless/CDN implementados; metas numéricas não foram fornecidas. Medir consultas e escritas em cenários definidos, incluindo cold start.                                                                                     |
| RNF03 | Ambientes e custo               | Dev e prod usam S3, CloudFront e API Gateway com recursos isolados. Dev usa o domínio padrão do CloudFront. DynamoDB em 5 RCU/5 WCU e novos logs com retenção de 7 dias.                                                        |
| RNF04 | Isolamento e proteção de acesso | Sessão HttpOnly, origem de escrita validada, autorização por dono e segredo OAuth no servidor. Testes de API cobrem isolamento e bloqueio do login dev em prod.                                                                 |
| RNF05 | Reprodutibilidade               | Lockfiles, Compose e Pulumi; instalação independente cria a role em vez de exigir ARN de outra conta. Testes de infraestrutura usam contas simuladas; previews reais e seus limites estão em [validação Pulumi](validation.md). |

## Regras de negócio

| ID   | Regra implementada                                                                                                                                                                                                                                                                                                                 | Referência                                                                    |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| RN01 | Em produção, a entrada ocorre pelo Google OAuth. State, nonce e PKCE protegem o fluxo; uma tentativa expira em 10 minutos e é consumida uma vez. Dev disponibiliza o botão Entrar somente com as flags de desenvolvimento habilitadas no servidor.                                                                                 | [Autenticação](../src/server/app.ts), [Google](../src/server/google.ts)       |
| RN02 | Uma pessoa acessa somente sua garagem pessoal. A API verifica sessão, vínculo de proprietário e veículo pertencente à garagem; conhecer um identificador não concede acesso. ADMIN e organizationId são estruturas internas preservadas, sem gestão de frota.                                                                      | [Autorização](../src/server/app.ts)                                           |
| RN03 | A sessão dura até 12 horas. Somente o hash do token é persistido; o logout invalida a sessão. Escritas exigem JSON e origem autorizada. Cookies são HttpOnly e Secure em HTTPS.                                                                                                                                                    | [Sessões](../src/server/app.ts)                                               |
| RN04 | O cadastro exige nome de 2 a 100 caracteres, placa brasileira no formato aceito pelo validador, ano entre 1950 e o próximo ano, tipo de óleo, odômetro atual e dados da última troca. A placa é normalizada para maiúsculas. Não há garantia de unicidade de placa na API.                                                         | [Validação](../src/server/validation.ts)                                      |
| RN05 | Quilometragens vão de 0 a 9.999.999,9 km, com precisão de uma casa decimal. Datas não podem estar no futuro e são normalizadas para UTC. A última troca não pode ter odômetro maior que o atual. Novos registros aceitam somente MANUAL. OBD2 permanece apenas como compatibilidade com dados antigos.                             | [Validação](../src/server/validation.ts)                                      |
| RN06 | Uma leitura deve ter data estritamente posterior à última leitura e quilometragem igual ou maior que a real atual. A leitura atualiza o odômetro confirmado e gera auditoria.                                                                                                                                                      | [Operações](../src/server/app.ts)                                             |
| RN07 | Uma troca deve ser posterior à última troca, sem reduzir sua quilometragem. Deve ser coerente com as leituras anteriores e posteriores à data informada. Se a troca for mais recente que a última leitura, também atualiza o odômetro confirmado e registra uma leitura correspondente.                                            | [Operações](../src/server/app.ts)                                             |
| RN08 | Os intervalos por tipo de óleo são: mineral 5.000 km; semissintético 8.000 km; sintético 12.000 km. O prazo temporal é de 365 dias desde a última troca. A previsão usa o primeiro limite a vencer.                                                                                                                                | [Domínio](../src/shared/domain.ts)                                            |
| RN09 | A média diária usa a diferença de quilometragem entre a primeira e a última das três leituras reais mais recentes, dividida pelo intervalo em dias. Com menos de duas leituras ou intervalo menor que um dia, a média é zero. A previsão soma à última leitura o uso estimado desde sua data, sem alterar o odômetro real.         | [Domínio](../src/shared/domain.ts)                                            |
| RN10 | O estado é DUE quando a distância restante prevista ou os dias restantes são menores ou iguais a zero; WARNING quando faltam até 500 km ou 30 dias; OK nos demais casos. O gatilho identifica distância ou tempo conforme os limites e suas datas projetadas. Dias restantes são arredondados para cima.                           | [Domínio](../src/shared/domain.ts)                                            |
| RN11 | O modo manual solicita atualização para calibração quando há menos de três leituras disponíveis ao cálculo e se passaram pelo menos 30 dias desde a última atualização. Isso não altera automaticamente a quilometragem.                                                                                                           | [Domínio](../src/shared/domain.ts)                                            |
| RN12 | Avisos de manutenção são deduplicados por veículo, ciclo da última troca e nível WARNING/DUE. A mesma condição pode passar de aviso preventivo para vencida e gerar um novo aviso. Cada usuário pode marcar seus avisos como lidos.                                                                                                | [Avisos](../src/server/push.ts), [API](../src/server/app.ts)                  |
| RN13 | Web Push exige chaves VAPID, inscrição válida e permissão do navegador. A infraestrutura só habilita o agendamento quando explicitamente configurado em dev. Notificações persistidas no aplicativo funcionam sem entrega push; entrega real em produção ainda é pendência. E-mail não integra o escopo acordado pelo responsável. | [Push](../src/server/push.ts), [Infraestrutura](../pulumi-start-aws/index.ts) |
| RN14 | Arquivar retira o veículo das consultas ativas e preserva os registros de histórico no banco. A interface não oferece restauração nem exclusão física. Leituras que representam a mesma troca de óleo são omitidas na apresentação do histórico para evitar duplicação visual.                                                     | [API](../src/server/app.ts), [Histórico](../src/web/history.ts)               |
| RN15 | Login/logout, cadastro/arquivamento de veículos, quilometragem e trocas geram auditoria com ator e data. A consulta é restrita à garagem autorizada.                                                                                                                                                                               | [API](../src/server/app.ts)                                                   |

### Limites de consistência

O cadastro da identidade Google utiliza transação no DynamoDB. As operações de
manutenção ainda fazem múltiplas escritas individuais. Uma falha entre essas
escritas ou duas atualizações concorrentes podem causar inconsistência: não há
garantia de atomicidade desses fluxos. Os testes atuais validam os cenários
sequenciais; essa limitação é uma pendência de implementação.

## Casos de uso

Ator principal: **proprietário da garagem pessoal**. Google é o provedor externo
de identidade. O navegador pode receber Web Push quando configurado; o
agendador AWS é opcional e está restrito a dev. Não existem atores de gestor de
frota ou motorista no escopo atual.

As rotas e os schemas completos estão no [contrato REST](openapi.local.yaml).
As regras RN abaixo estão em [regras de negócio](#regras-de-negócio).

| Caso | Objetivo                                   | Regras                      |
| ---- | ------------------------------------------ | --------------------------- |
| UC01 | Entrar e sair da conta                     | RN01–RN03, RN15             |
| UC02 | Cadastrar veículo                          | RN02, RN04–RN05, RN15       |
| UC03 | Consultar garagem e previsão               | RN02, RN08–RN11             |
| UC04 | Atualizar quilometragem                    | RN02, RN05–RN06, RN09, RN15 |
| UC05 | Registrar troca de óleo                    | RN02, RN05, RN07–RN10, RN15 |
| UC06 | Consultar histórico e auditoria            | RN02, RN14–RN15             |
| UC07 | Arquivar veículo                           | RN02, RN14–RN15             |
| UC08 | Consultar avisos e habilitar push opcional | RN02, RN10, RN12–RN13       |

### UC01 — Entrar e sair

**Pré-condição:** aplicação disponível; em produção, cliente Google e segredo
configurados para a origem e callback publicados.

1. O visitante seleciona Entrar com Google.
2. A API registra a tentativa e redireciona ao Google.
3. O visitante autentica e autoriza o acesso.
4. A API valida o retorno, vincula/cria a identidade e disponibiliza a garagem pessoal.
5. O navegador recebe o cookie de sessão e abre a página inicial.
6. Ao selecionar Sair, a API invalida a sessão e limpa o cookie.

**Alternativas:** cancelamento, state inválido, tentativa expirada ou falha do
provedor mantêm o usuário fora da conta. Em dev, o botão Entrar abre somente a
conta compartilhada de teste, sem Google. O endpoint de dev é bloqueado em prod.

**Pós-condição:** sessão válida até a expiração ou logout; auditoria de acesso.

### UC02 — Cadastrar veículo

**Pré-condição:** proprietário autenticado na sua garagem.

1. Abre o formulário de cadastro.
2. Informa nome, placa, ano, óleo, odômetro atual e a última troca.
3. A API valida os dados, cria o veículo, uma leitura inicial e o registro da última troca.
4. A aplicação mostra o veículo na garagem com seu estado de manutenção.

**Alternativas:** campos inválidos, data futura ou troca acima do odômetro atual
são rejeitados. Acesso a outra garagem é negado.

**Pós-condição:** veículo ativo e auditoria do cadastro, se todas as escritas concluírem.

### UC03 — Consultar garagem e previsão

**Pré-condição:** sessão válida e vínculo com a garagem.

1. A pessoa abre a página inicial ou o detalhe do veículo.
2. A API busca os veículos ativos e suas leituras recentes.
3. Calcula média diária, odômetro previsto, prazo e estado de manutenção.
4. A interface exibe valores reais e previstos, vencimentos e avisos disponíveis.

**Alternativas:** garagem vazia permite cadastrar o primeiro veículo. Sem leituras
suficientes, a média é zero; ainda se aplica o limite de tempo e a distância real.

**Pós-condição:** consulta sem substituir o odômetro confirmado por uma estimativa.

### UC04 — Atualizar quilometragem

**Pré-condição:** veículo ativo da garagem autenticada.

1. Informa o odômetro real e a data da medição.
2. A API valida sequência temporal e quilometragem não decrescente.
3. Persiste a leitura, atualiza o veículo e registra auditoria.
4. A interface consulta novamente os dados e apresenta a previsão recalculada.

**Alternativas:** leitura futura, anterior/igual à data atual ou com odômetro
inferior é rejeitada; não há captura por OBD2 ou GPS.

**Pós-condição:** odômetro real atualizado, se todas as escritas concluírem.

### UC05 — Registrar troca de óleo

**Pré-condição:** veículo ativo, com dados anteriores disponíveis.

1. Informa data, quilometragem e tipo do óleo utilizado.
2. A API verifica coerência com a última troca e com as leituras próximas.
3. Registra a troca e atualiza o ciclo de manutenção.
4. Quando a data supera a última leitura, também atualiza o odômetro real.
5. A interface exibe os novos limites e o histórico atualizado.

**Alternativas:** troca fora de ordem ou incoerente com as leituras é rejeitada.
Uma troca retroativa válida pode atualizar o ciclo sem alterar o odômetro atual.

**Pós-condição:** novo ciclo de manutenção e auditoria, se todas as escritas concluírem.

### UC06 — Consultar histórico e auditoria

**Pré-condição:** sessão válida; veículo ativo para consultar seu histórico.

1. Abre o histórico do veículo ou a auditoria da garagem.
2. A API valida o acesso e retorna os registros mais recentes, até 100 por consulta.
3. A interface ordena os eventos e apresenta leitura/troca sem duplicar visualmente
   a leitura gerada pela mesma troca.

**Alternativas:** histórico vazio é informado; outra garagem é negada. O banco
preserva registros de veículos arquivados, mas a interface não oferece sua consulta direta.

**Pós-condição:** registros consultados sem alteração do banco.

### UC07 — Arquivar veículo

**Pré-condição:** veículo ativo pertencente à garagem.

1. A pessoa solicita o arquivamento na interface e confirma a ação.
2. A API marca a data de arquivamento e registra auditoria.
3. O veículo deixa de aparecer na lista ativa.

**Alternativas:** veículo ausente, já arquivado ou sem autorização não é modificado.

**Pós-condição:** veículo inativo; dados históricos preservados.

### UC08 — Consultar avisos e habilitar push opcional

**Pré-condição:** sessão válida; veículo em WARNING ou DUE para gerar aviso.

1. A pessoa consulta as notificações; a API avalia a manutenção e persiste os avisos.
2. A pessoa pode marcar um aviso como lido.
3. Opcionalmente, solicita ativar push em um navegador compatível.
4. Com VAPID configurado e permissão concedida, a inscrição é salva para sua conta.
5. Se o agendador estiver ativo, a rotina avalia veículos e envia avisos elegíveis,
   controlando duplicações por inscrição e ciclo/nível.

**Alternativas:** permissão negada ou push indisponível mantém apenas os avisos
no aplicativo. Inscrições expiradas (HTTP 404/410) são removidas na entrega.

**Pós-condição:** avisos persistidos; entrega push depende da configuração e do dispositivo.

### Limites de validação

As operações UC02, UC04 e UC05 usam múltiplas escritas e podem concluir
parcialmente em caso de falha. Testes automatizados de API e domínio não
substituem testes de interface nem comprovam entrega push em aparelho real.

## Diagrama de blocos

### Diagrama de blocos — produção

```mermaid
flowchart LR
    U[Proprietário] --> B[Navegador: React e TypeScript]
    B -. Resolução DNS .-> DNS[Route 53: domínio delegado]
    B -->|HTTPS| CDN[CloudFront]
    CDN -->|Frontend estático via OAC| S3[S3 privado]
    CDN -->|Rotas /api/* sem cache| GW[API Gateway HTTP]
    GW --> L[Lambda: adaptador HTTP e API Express]
    L --> D[(DynamoDB: tabela prod)]
    L --> SEC[Secrets Manager: segredo OAuth]
    B <-->|Autenticação OAuth| G[Google]
    L -->|Troca de código e validação| G
    L --> LOG[CloudWatch Logs]
    IAM[IAM: execution role] -. Autoriza acesso .-> L
    P[Pulumi: IaC] -. Provisiona ou adota .-> L
    P -. Gerencia .-> CDN
    P -. Gerencia .-> D
```

CloudFront entrega o frontend sob demanda e encaminha a API à Lambda.
O navegador não acessa DynamoDB nem o segredo OAuth diretamente. DNS resolve
nomes; não encaminha o tráfego HTTP. ACM fornece o certificado HTTPS do domínio
no CloudFront. Os demais recursos de hospedagem e DNS também são geridos pelo Pulumi.

### Diagrama de blocos — desenvolvimento

```mermaid
flowchart LR
    subgraph Local[Docker ou Codespaces]
        B[Navegador] --> APP[Vite e API Express: porta 8080]
        APP --> DB[(DynamoDB Local)]
    end
    subgraph Cloud[AWS dev]
        C[Navegador] -->|HTTPS| CDN[CloudFront]
        CDN -->|Frontend| S3[(S3 privado)]
        CDN -->|Rotas /api/*| GW[API Gateway HTTP]
        GW --> L[Lambda: API Express]
        L --> D[(DynamoDB: tabela dev)]
        ROLE[IAM: execution role] -. Autoriza .-> L
    end
```

No modo independente, Pulumi cria hospedagem, API, tabela, execution role e
grupo de logs na conta autenticada. O dev usa o domínio padrão do CloudFront
e permite login de teste. A role acessa somente a tabela e
o grupo de logs do ambiente. O modo de adoção preserva os recursos e a role
externa dos ambientes publicados. A configuração de adoção pertence ao backend
do operador e não é versionada; veja [instalação em outra conta](../pulumi-start-aws/README.md).

## Fluxogramas

### UC01 — Autenticação

```mermaid
flowchart TD
    A[Visitante abre a aplicação] --> B{Ambiente}
    B -->|Dev| C[Seleciona Entrar]
    C --> D{Flags de dev habilitadas?}
    D -->|Não| X[Negar acesso]
    D -->|Sim| E[Usar conta pessoal de teste]
    B -->|Produção| F[Seleciona Entrar com Google]
    F --> G[Persistir state, nonce e PKCE]
    G --> H[Redirecionar ao Google]
    H --> I{Usuário autoriza?}
    I -->|Não| X
    I -->|Sim| J[Receber callback e consumir tentativa]
    J --> K{Tentativa e identidade válidas?}
    K -->|Não| X
    K -->|Sim| L[Vincular ou criar identidade Google]
    E --> M[Disponibilizar garagem pessoal]
    L --> M
    M --> N[Emitir sessão e cookie HttpOnly]
    N --> O[Abrir página inicial]
    O --> P{Logout ou expiração?}
    P -->|Sim| A
```

### UC02 — Cadastro do veículo

```mermaid
flowchart TD
    A[Enviar formulário] --> B{Sessão e garagem autorizadas?}
    B -->|Não| X[Rejeitar solicitação]
    B -->|Sim| C{Campos, datas e odômetros válidos?}
    C -->|Não| X
    C -->|Sim| D[Salvar veículo ativo]
    D --> E[Salvar leitura inicial]
    E --> F[Salvar última troca informada]
    F --> G[Registrar auditoria]
    G --> H[Consultar e exibir veículo]
```

### UC04 — Leitura manual

```mermaid
flowchart TD
    A[Informar odômetro e data] --> B{Sessão e veículo autorizados?}
    B -->|Não| X[Rejeitar solicitação]
    B -->|Sim| C{Entrada MANUAL e data não futura?}
    C -->|Não| X
    C -->|Sim| D{Data posterior e km não decrescente?}
    D -->|Não| X
    D -->|Sim| E[Persistir leitura real]
    E --> F[Atualizar odômetro e data do veículo]
    F --> G[Registrar auditoria]
    G --> H[Recalcular previsão na consulta]
```

### UC05 — Troca de óleo

```mermaid
flowchart TD
    A[Informar data, km e óleo] --> B{Sessão, veículo e campos válidos?}
    B -->|Não| X[Rejeitar solicitação]
    B -->|Sim| C{Posterior à última troca e km coerente com leituras?}
    C -->|Não| X
    C -->|Sim| D[Persistir troca]
    D --> E{Mais recente que a última leitura?}
    E -->|Sim| F[Registrar leitura e atualizar odômetro real]
    E -->|Não| G[Preservar odômetro real atual]
    F --> H[Atualizar ciclo de óleo do veículo]
    G --> H
    H --> I[Registrar auditoria e consultar nova previsão]
```

Nos três fluxos de escrita acima, as etapas persistentes são individuais;
falhas entre etapas podem deixar gravações parciais. Não há rollback transacional
nessas operações de manutenção.

### UC03/UC08 — Decisão de manutenção e avisos

```mermaid
flowchart TD
    A[Consultar veículos e leituras recentes] --> B[Calcular média diária e odômetro previsto]
    B --> C[Calcular km restantes por óleo e dias até 365 dias]
    C --> D{Km restantes ou dias restantes menores ou iguais a zero?}
    D -->|Sim| E[Estado DUE]
    D -->|Não| F{Até 500 km ou 30 dias restantes?}
    F -->|Sim| G[Estado WARNING]
    F -->|Não| H[Estado OK]
    H --> I[Não gerar aviso]
    E --> J[Identificar veículo, ciclo de troca e nível]
    G --> J
    J --> K{Aviso já existe para o destinatário?}
    K -->|Não| L[Persistir notificação no aplicativo]
    K -->|Sim| M[Preservar aviso existente]
    L --> N[Exibir avisos na consulta]
    M --> N
```

### UC08 — Entrega push opcional

```mermaid
flowchart TD
    A[Agendador opcional invoca rotina] --> B{Chaves VAPID configuradas?}
    B -->|Não| Z[Encerrar]
    B -->|Sim| C[Consultar inscrições e veículos de cada usuário]
    C --> D{Há aviso e inscrição válida?}
    D -->|Não| Z
    D -->|Sim| E{Entrega já realizada ou reservada?}
    E -->|Sim| Z
    E -->|Não| F[Reservar envio e confirmar dono da inscrição]
    F --> G[Enviar pelo provedor push do navegador]
    G --> H{Resultado}
    H -->|Sucesso| I[Registrar entrega]
    H -->|404 ou 410| J[Remover inscrição expirada]
    H -->|Outra falha| K[Registrar falha para nova tentativa após reserva]
```

O agendamento não está habilitado por padrão. Fluxograma representa o código
opcional; não comprova entrega em dispositivo real nem ativação em produção.

## Escopo e pendências

A aplicação atende somente a garagem pessoal, com quilometragem manual.
Gestão de frota, GPS/OBD2 automático e offline não fazem parte da implementação.
O [estudo de GPS](gps-study.md) é uma proposta separada, sem efeito no produto atual.

O escopo informado pelo responsável substituiu e-mail por notificações push.
Avisos persistidos no aplicativo estão implementados; entrega Web Push real em
produção/aparelho, responsividade, latência/custo e SAM ainda precisam de evidências.
As regras de negócio são políticas do produto, não uma recomendação de manutenção
universal. Consulte o manual do veículo para os intervalos efetivamente aplicáveis.

O [registro de validação](validation.md) distingue testes executados e pendências.
A [modelagem de dados](data-model.md), o [contrato REST](openapi.local.yaml) e os
[comandos de infraestrutura](../pulumi-start-aws/README.md) completam a especificação.
