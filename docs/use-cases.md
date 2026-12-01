# Casos de uso

Ator principal: **proprietário da garagem pessoal**. Google é o provedor externo
de identidade. O navegador pode receber Web Push quando configurado; o
agendador AWS é opcional e está restrito a dev. Não existem atores de gestor de
frota ou motorista no escopo atual.

As rotas e os schemas completos estão no [contrato REST](openapi.local.yaml).
As regras RN abaixo estão em [regras de negócio](business-rules.md).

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

## UC01 — Entrar e sair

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

## UC02 — Cadastrar veículo

**Pré-condição:** proprietário autenticado na sua garagem.

1. Abre o formulário de cadastro.
2. Informa nome, placa, ano, óleo, odômetro atual e a última troca.
3. A API valida os dados, cria o veículo, uma leitura inicial e o registro da última troca.
4. A aplicação mostra o veículo na garagem com seu estado de manutenção.

**Alternativas:** campos inválidos, data futura ou troca acima do odômetro atual
são rejeitados. Acesso a outra garagem é negado.

**Pós-condição:** veículo ativo e auditoria do cadastro, se todas as escritas concluírem.

## UC03 — Consultar garagem e previsão

**Pré-condição:** sessão válida e vínculo com a garagem.

1. A pessoa abre a página inicial ou o detalhe do veículo.
2. A API busca os veículos ativos e suas leituras recentes.
3. Calcula média diária, odômetro previsto, prazo e estado de manutenção.
4. A interface exibe valores reais e previstos, vencimentos e avisos disponíveis.

**Alternativas:** garagem vazia permite cadastrar o primeiro veículo. Sem leituras
suficientes, a média é zero; ainda se aplica o limite de tempo e a distância real.

**Pós-condição:** consulta sem substituir o odômetro confirmado por uma estimativa.

## UC04 — Atualizar quilometragem

**Pré-condição:** veículo ativo da garagem autenticada.

1. Informa o odômetro real e a data da medição.
2. A API valida sequência temporal e quilometragem não decrescente.
3. Persiste a leitura, atualiza o veículo e registra auditoria.
4. A interface consulta novamente os dados e apresenta a previsão recalculada.

**Alternativas:** leitura futura, anterior/igual à data atual ou com odômetro
inferior é rejeitada; não há captura por OBD2 ou GPS.

**Pós-condição:** odômetro real atualizado, se todas as escritas concluírem.

## UC05 — Registrar troca de óleo

**Pré-condição:** veículo ativo, com dados anteriores disponíveis.

1. Informa data, quilometragem e tipo do óleo utilizado.
2. A API verifica coerência com a última troca e com as leituras próximas.
3. Registra a troca e atualiza o ciclo de manutenção.
4. Quando a data supera a última leitura, também atualiza o odômetro real.
5. A interface exibe os novos limites e o histórico atualizado.

**Alternativas:** troca fora de ordem ou incoerente com as leituras é rejeitada.
Uma troca retroativa válida pode atualizar o ciclo sem alterar o odômetro atual.

**Pós-condição:** novo ciclo de manutenção e auditoria, se todas as escritas concluírem.

## UC06 — Consultar histórico e auditoria

**Pré-condição:** sessão válida; veículo ativo para consultar seu histórico.

1. Abre o histórico do veículo ou a auditoria da garagem.
2. A API valida o acesso e retorna os registros mais recentes, até 100 por consulta.
3. A interface ordena os eventos e apresenta leitura/troca sem duplicar visualmente
   a leitura gerada pela mesma troca.

**Alternativas:** histórico vazio é informado; outra garagem é negada. O banco
preserva registros de veículos arquivados, mas a interface não oferece sua consulta direta.

**Pós-condição:** registros consultados sem alteração do banco.

## UC07 — Arquivar veículo

**Pré-condição:** veículo ativo pertencente à garagem.

1. A pessoa solicita o arquivamento na interface e confirma a ação.
2. A API marca a data de arquivamento e registra auditoria.
3. O veículo deixa de aparecer na lista ativa.

**Alternativas:** veículo ausente, já arquivado ou sem autorização não é modificado.

**Pós-condição:** veículo inativo; dados históricos preservados.

## UC08 — Consultar avisos e habilitar push opcional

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

## Limites de validação

As operações UC02, UC04 e UC05 usam múltiplas escritas e podem concluir
parcialmente em caso de falha. Testes automatizados de API e domínio não
substituem testes de interface nem comprovam entrega push em aparelho real.
