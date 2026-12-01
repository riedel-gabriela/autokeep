# Fluxogramas

Os diagramas descrevem a implementação atual. São fontes Mermaid renderizadas
pelo GitHub; os identificadores remetem aos [casos de uso](use-cases.md) e às
[regras de negócio](business-rules.md). A arquitetura por blocos está em
[arquitetura](architecture.md).

## UC01 — Autenticação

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

## UC02 — Cadastro do veículo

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

## UC04 — Leitura manual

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

## UC05 — Troca de óleo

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

## UC03/UC08 — Decisão de manutenção e avisos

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

## UC08 — Entrega push opcional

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
