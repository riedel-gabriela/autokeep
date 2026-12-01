# Especificação do projeto

## Resumo

O AutoKeep é uma aplicação web de garagem pessoal. O proprietário cadastra
veículos, informa quilometragem, registra trocas de óleo e acompanha histórico,
previsões e avisos de manutenção. React/TypeScript compõe o frontend;
Express/TypeScript é executado localmente ou em AWS Lambda; DynamoDB persiste
os dados. Produção autentica pelo Google OAuth; dev disponibiliza uma conta de teste.

## Índice para avaliação

| Elemento solicitado | Documento                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Resumo              | Este documento e [README](../README.md)                                                                          |
| Requisitos          | Tabelas abaixo e [requisitos/evidências](milestone-audit.md)                                                     |
| Regras de negócio   | [RN01–RN15](business-rules.md)                                                                                   |
| Casos de uso        | [UC01–UC08: atores, pré-condições, fluxo, alternativas e pós-condições](use-cases.md)                            |
| Diagrama de blocos  | [Arquitetura: produção e desenvolvimento](architecture.md)                                                       |
| Fluxogramas         | [Autenticação, cadastro, leitura, troca, manutenção e push](flows.md)                                            |
| Modelagem de dados  | [Entidades, chaves DynamoDB e sequência de leitura](data-model.md)                                               |
| API REST            | [OpenAPI](openapi.local.yaml)                                                                                    |
| Reprodução e IaC    | [Execução local](../README.md#rodar-em-desenvolvimento) e [Pulumi em outra conta](../pulumi-start-aws/README.md) |

## Requisitos funcionais do produto

| ID   | Requisito                                                                     | Caso de uso / regra                                                                   |
| ---- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| RF01 | Autenticar por provedor externo em produção e encerrar sessão.                | UC01; RN01–RN03                                                                       |
| RF02 | Restringir os dados à garagem pessoal de cada proprietário.                   | UC01–UC08; RN02                                                                       |
| RF03 | Cadastrar, listar, detalhar e arquivar veículos.                              | UC02, UC03, UC07; RN04–RN05, RN14                                                     |
| RF04 | Registrar leituras manuais de quilometragem.                                  | UC04; RN05–RN06                                                                       |
| RF05 | Registrar trocas de óleo e seu tipo, data e quilometragem.                    | UC05; RN07–RN08                                                                       |
| RF06 | Calcular média diária, previsão e estado da manutenção.                       | UC03; RN08–RN11                                                                       |
| RF07 | Consultar histórico e auditoria das operações críticas.                       | UC06; RN14–RN15                                                                       |
| RF08 | Persistir avisos e permitir marcá-los como lidos. Oferecer Web Push opcional. | UC08; RN10, RN12–RN13                                                                 |
| RF09 | Disponibilizar cliente web, backend cloud, API REST e persistência.           | [Arquitetura](architecture.md), [OpenAPI](openapi.local.yaml), [dados](data-model.md) |
| RF10 | Separar desenvolvimento e produção e gerenciar implantação por IaC e CI/CD.   | [Pulumi](../pulumi-start-aws/README.md), [CI/CD](continuous-deployment.md)            |

## Requisitos não funcionais e evidências

| ID    | Requisito                       | Situação / critério de avaliação                                                                                                                                                                                                                   |
| ----- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RNF01 | Responsividade                  | Layout adaptável implementado; registrar evidências em celular e desktop.                                                                                                                                                                          |
| RNF02 | Baixa latência                  | Serverless/CDN implementados; metas numéricas não foram fornecidas. Medir consultas e escritas em cenários definidos, incluindo cold start.                                                                                                        |
| RNF03 | Custo mínimo                    | Dev sem CDN, bucket, API Gateway ou DNS; DynamoDB provisionado em 5 RCU/5 WCU; logs novos com retenção de 7 dias. Franquia/créditos dependem da conta e consumo.                                                                                   |
| RNF04 | Isolamento e proteção de acesso | Sessão HttpOnly, origem de escrita validada, autorização por dono e segredo OAuth no servidor. Testes de API cobrem isolamento e bloqueio do login dev em prod.                                                                                    |
| RNF05 | Reprodutibilidade               | Lockfiles, Compose e Pulumi; instalação independente cria a role em vez de exigir ARN de outra conta. Testes de infraestrutura usam contas simuladas; previews reais e seus limites estão em [validação Pulumi](pulumi-portability-validation.md). |

## Escopo e pendências

Somente entrada manual de quilometragem e garagem pessoal. Não há gestão de
frota, GPS, OBD2 automático ou offline. O responsável substituiu e-mail por push
no escopo informado; a [matriz acadêmica](milestone-audit.md) registra a diferença
em relação ao documento geral da disciplina.

Web Push em aparelho real/produção, testes visuais, medições de latência/custo
e atomicidade das escritas de manutenção continuam pendentes. A existência
dos documentos ou de testes simulados não comprova essas validações.
