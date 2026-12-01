# Changelog

## Em desenvolvimento

- Infraestrutura independente da conta do grupo: criação de execution role,
  conta descoberta por STS e prefixo configurável para recursos de avaliação.
- Configurações de implantação recuperadas do backend Pulumi, sem IDs/ARNs
  reais versionados; CI independente de credenciais e CD configurável por operador.
- Documentação consolidada em especificação, modelo de dados, operação e validação,
  incluindo regras de negócio, casos de uso, blocos e fluxogramas.

## Garagem pessoal — novembro de 2026

- Produção com Google OAuth; dev com botão Entrar e DynamoDB Local.
- Cadastro/arquivamento, quilometragem manual, óleo, previsões, avisos e auditoria.
- Removidos gestão de frota, convites, senha de demonstração e componentes sem uso.
- Corrigidos histórico visual duplicado, datas com fusos e vencimento sem média.
- Deploy automático dev/prod com guard de infraestrutura e pacote único validado.

## 0.1.0 — 2026-10-15

Protótipo inicial, preservado no histórico Git. As [validações](docs/validation.md)
distinguem o que foi executado das pendências da entrega.
