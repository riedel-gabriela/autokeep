# Modelo de dados

Entidades lógicas e chaves DynamoDB da garagem pessoal. Os requisitos, regras
e diagramas funcionais estão na [especificação](specification.md); os schemas
e rotas estão no [OpenAPI](openapi.local.yaml).

## Relações lógicas

```mermaid
erDiagram
    USUARIO ||--o{ SESSAO : autentica
    USUARIO ||--o{ VINCULO_PESSOAL : possui
    GARAGEM ||--|| VINCULO_PESSOAL : autoriza
    GARAGEM ||--o{ VEICULO : guarda
    VEICULO ||--o{ LEITURA : registra
    VEICULO ||--o{ TROCA_OLEO : registra
    GARAGEM ||--o{ AUDITORIA : registra
    USUARIO ||--o{ NOTIFICACAO : recebe
```

Essas entidades são itens de uma única tabela DynamoDB por ambiente, não
tabelas relacionais. A interface usa uma garagem pessoal. O contrato mantém
`organizationId` e vínculo ADMIN para preservar os dados; não existe gestão
de equipe. A autorização exige vínculo de proprietário e garagem PERSONAL.

## Chaves no DynamoDB

| Partição pk            | Ordenação sk   | Conteúdo                                         |
| ---------------------- | -------------- | ------------------------------------------------ |
| USER#id                | PROFILE        | Nome e e-mail do usuário                         |
| USER#id                | ORG#garagem    | Associação à garagem pessoal                     |
| ORG#garagem            | PROFILE        | Nome e tipo PERSONAL                             |
| ORG#garagem            | MEMBER#usuario | Proprietário interno ADMIN                       |
| ORG#garagem            | CAR#veiculo    | Cadastro, hodômetro, última troca e arquivamento |
| ORG#garagem            | AUDIT#…        | Operação, ator, veículo e data                   |
| CAR#veiculo            | READING#…      | Quilometragem, data, origem MANUAL/OBD2 e ator   |
| CAR#veiculo            | OIL#…          | Quilometragem, data, óleo e ator                 |
| EMAIL#endereco         | USER           | Índice de e-mail para usuário                    |
| OIDC#hash              | USER           | Identidade Google para usuário                   |
| SESSION#hash           | SESSION        | Usuário, expiração e TTL                         |
| OAUTH#hash             | GOOGLE         | State, nonce, PKCE e expiração da tentativa      |
| NOTIFY#garagem#usuario | NOTICE#hash    | Notificação persistida e leitura                 |
| WEB_PUSH               | SUB#hash       | Inscrição opcional do dispositivo                |
| PUSH#inscricao#usuario | NOTICE#hash    | Controle de entrega opcional de push             |

Somente o hash do token de sessão é persistido. Expiração é validada pela API;
TTL é uma limpeza auxiliar, sem garantia de remoção imediata. A tentativa OAuth
é consumida uma única vez. Nenhuma senha é necessária no fluxo atual.

## Sequência de uma leitura

```mermaid
sequenceDiagram
    actor U as Usuário
    participant F as React
    participant A as API Express/Lambda
    participant D as DynamoDB
    U->>F: Informa leitura real e data
    F->>A: POST /api/organizations/:org/vehicles/:id/odometer
    A->>A: Valida origem, sessão, proprietário e valores
    A->>D: Grava leitura e atualiza veículo
    A->>D: Registra auditoria
    A-->>F: 201
    F->>A: Consulta veículo e notificações
    A->>D: Consulta histórico e avalia avisos
    A-->>F: Previsão e notificações atualizadas
```

O cadastro da identidade Google usa uma transação. Operações de manutenção
fazem múltiplas escritas; os testes sequenciais não comprovam atomicidade sob
concorrência. Essa limitação deve ser tratada antes de adicionar ingestão
contínua/automática de leituras.

As regras de cálculo e consistência estão na [especificação](specification.md#regras-de-negócio).
