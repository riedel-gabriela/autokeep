# Arquitetura do AutoKeep

## Diagrama de blocos — produção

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

## Diagrama de blocos — desenvolvimento

```mermaid
flowchart LR
    subgraph Local[Docker ou Codespaces]
        B[Navegador] --> APP[Vite e API Express: porta 8080]
        APP --> DB[(DynamoDB Local)]
    end
    subgraph Cloud[AWS dev]
        C[Navegador] --> URL[Lambda Function URL HTTPS]
        URL --> L[Lambda: frontend e API Express]
        L --> D[(DynamoDB: tabela dev)]
        ROLE[IAM: execution role] -. Autoriza .-> L
    end
```

No modo independente, Pulumi cria tabela, Lambda, URL, permissões, execution
role e grupo de logs na conta autenticada. A role acessa somente a tabela e
o grupo de logs do ambiente. O modo de adoção preserva os recursos e a role
externa dos ambientes publicados. Os presets de adoção são separados da
configuração padrão; veja [instalação em outra conta](../pulumi-start-aws/README.md).

## Ambientes e componentes

`src/server/app.ts` implementa a API; `lambda/index.ts` adapta os eventos AWS.
O servidor local adiciona Vite. A hospedagem AWS é gerenciada pelo Pulumi,
com HTTPS; apenas produção usa domínio próprio e certificado ACM associado.

## Identidade e autorização

Produção autentica com Google OAuth. Desenvolvimento abre a conta pessoal de
teste somente mediante flags explícitas do servidor. Sessões opacas duram até
12 horas; somente o hash do token é persistido. Cookies são HttpOnly e usam
Secure quando a origem é HTTPS. Escritas exigem JSON e a origem configurada.

Cada acesso à garagem exige vínculo de proprietário e tipo pessoal. Não há
papéis de gestor/motorista na interface nem endpoints de gestão de frota.
As estruturas de associação antigas continuam no armazenamento por
compatibilidade, sem exposição de dados de outras contas.

## Persistência

`USER#id` guarda perfil e associações; `ORG#id`, o perfil da garagem, veículos
e auditoria; `CAR#id`, leituras e trocas. Índices de e-mail, sessões e
notificações usam itens próprios. TTL auxilia a remoção de sessões expiradas;
a API também valida a expiração. Arquivar um veículo preserva seu histórico.

O cadastro da identidade Google usa escrita transacional. Fluxos de manutenção
que fazem várias escritas individuais ainda precisam de análise específica
para disputas concorrentes; os testes sequenciais não garantem atomicidade.

A modelagem editável e as chaves estão em [data-model.md](data-model.md).

## Manutenção e notificações

O cálculo compartilhado considera distância e tempo. A média das últimas
leituras projeta o uso sem alterar o odômetro real. Notificações no app são
avaliadas sob demanda e deduplicadas por ciclo/nível. Web Push é opcional e
exige chaves e permissão do navegador; não há entrega real comprovada apenas
pelos testes simulados.

E-mail cloud, GPS, Bluetooth automático e offline não estão implementados.
Não há dependência de RDS, Cognito, SES ou SNS na execução atual.

O [fluxograma de decisões](flows.md) detalha autenticação, leituras, trocas e
notificações. A integração contínua está em [CI/CD](continuous-deployment.md).
