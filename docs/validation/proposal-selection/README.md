# Fase 2D — validação

Data: 02/10/2026. Implementação e checks concluídos; fechamento do fluxo real
aguarda login das contas no navegador. Nenhum Contrato implementado.

## Integridade e migration

A falha original ocorreu porque a FK composta de `bid_selections` referenciava
`proposals(id, bid_id)` sem UNIQUE correspondente. Corrigida no model e na nova
migration `20261002_0005`, sem alterar migrations anteriores. Existe apenas uma
FK composta para a proposta. Metadata criado nos testes com FKs habilitadas;
`configure_mappers()` validado, sem relationships/back_populates ambíguos.

Upgrade/downgrade SQL revisados antes de aplicar. Escopo: nova tabela, constraints,
índices e CHECKs de estados; Bid.status ampliado de 8 para 12 caracteres.
CLOSED legado migra para UNDER_REVIEW. Nenhuma tabela de outro módulo alterada.
Downgrade bloqueia a remoção de decisões ou estados que o schema antigo não suporta.

`alembic upgrade head` aplicado ao Supabase. Local/remoto: `20261002_0005`.
Verificados: tabela, FKs, `uq_proposal_id_bid`, índice parcial
`uq_bid_selection_active`, índices dos quatro campos de referência, JSONB,
RLS habilitado e ausência de grants para anon/authenticated.

## Backend e API

- Comparação/seleção/histórico/reversão somente para SHIPPER autorizado.
- CARRIER recebe 403; outra empresa e proposta de outro Bid são bloqueadas.
- Seleção exige justificativa, mantém snapshot e serializa atualizações com lock.
- Segunda seleção ativa é bloqueada; índice também garante integridade no banco.
- Seleção: AWARDED, SELECTED/NOT_SELECTED; EXPIRED/WITHDRAWN preservados.
- Reversão exige motivo, retorna UNDER_REVIEW, restaura válidas para SUBMITTED,
  preserva histórico e bloqueia vínculo com Contrato.
- Expiração usa a data UTC da API, inclusiva até validity_date. SELECTED permanece
  como decisão histórica aceita; reversão recalcula a validade.
- Sem mecanismo de activity logs existente: ator, empresa, Bid/proposta,
  decisão e reversão ficam rastreáveis em bid_selections.

## Checks e regressões

- Backend: **85 passaram**, 1 remoto ignorado na suíte padrão.
- Remoto opt-in: **1 passou**, PostgreSQL/Supabase real, transação revertida;
  cobre Demanda → Bid → Proposta → seleção → reversão → nova seleção/histórico.
  Esse teste de serviço não substitui o login real pelo navegador.
- Ruff check e format aprovados.
- Frontend: **59 regressões + 5 testes novos passaram**.
- Build e lint aprovados. Build avisa sobre chunk JS acima de 500 kB;
  otimização de bundle não foi incluída neste escopo.
- Regressões: Auth/perfis, dashboards, Master Data/ADMIN, quick-create,
  CEP/CNPJ com providers simulados, defaults/rota/contexto, filtros,
  Demanda → Bid e Oportunidade → Proposta.
- Novos testes: filtros/expirada, limite de quatro, empate, comparação,
  confirmação/justificativa, atualização de resultado, reversão/motivo,
  histórico e restrições/resultados CARRIER.

## Visual

Frames LIVE consultados pelo Figma MCP: 145:5860, 145:5806, 145:7025.
Mantidos shell, cards, tipografia, cores e componentes existentes. Recomendações,
score, estimativas e incoerências de perfil do protótipo não viraram regras.

Uma rodada final em 1600/1366/1024/768, sem overflow da página; tabela comparativa
com rolagem própria e foco por teclado em telas menores. Evidências nesta pasta:
comparison-{largura}.png, confirmation-1600.png, decision-1600.png e
carrier-selected.png. São cenários automatizados controlados, sem contas reais.

## Fluxo real — pendente de autenticação manual

Existe uma conta CARRIER real. Para comparação com duas propostas, preparada
uma segunda proposta controlada no mesmo Bid, conforme autorização do usuário:

- Demanda: `8f369662-0104-4edd-857d-13d72e5b92b5`.
- Bid: `e04010bc-414c-4d13-9803-993da634ac0b`.
- Proposta real: `8a857b1d-f12e-43da-9d21-ed158f782a4b`.
- Proposta controlada: `29de2a5e-0093-4323-8a77-2ad5a02f9056`.

Fixture identificada como “Validação 2D — Transportadora controlada”, sem conta
Auth; ator inativo e endereço example.invalid. Não representa oferta comercial.
Faltam: SHIPPER comparar/selecionar, CARRIER conferir resultado próprio, SHIPPER
reverter com motivo e confirmar UNDER_REVIEW; registrar evidências antes do commit.

## Próxima fase

Contratação a partir do snapshot da seleção ativa, com unicidade, autorização
por empresa e bloqueio de reversão. Não iniciada.
