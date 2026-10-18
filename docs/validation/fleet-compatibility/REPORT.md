# Compatibilidade demanda/frota — 17/10/2026

## Implementação

Demanda admite exigências explícitas opcionais: implemento por ID, capacidade
mínima por veículo em toneladas e máximo de eixos para acesso/operação. Não são
limites legais presumidos. O volume total da demanda não é comparado à capacidade
de um único veículo, pois a operação pode envolver várias viagens.

Ao preparar proposta, a Transportadora pode vincular uma capacidade comercial
própria. `POST /opportunities/{bid_id}/compatibility` verifica veículo, implemento,
capacidade mínima, limite de eixos, cadastro ativo e disponibilidade. O mesmo
serviço executa novamente ao enviar a proposta, sem confiar no resultado da UI.

- COMPATIBLE: requisitos declarados avaliados e atendidos.
- PARTIAL: faltam informações ou existem restrições em texto livre. A interface
  mostra cada ponto desconhecido e exige conferência quando há capacidade
  vinculada, exigências novas ou restrições da demanda.
- INCOMPATIBLE: ao menos uma violação conhecida; backend bloqueia o envio, mesmo
  com checkbox de conferência marcado.

Integrações anteriores sem vínculo de frota nem novas exigências continuam
aceitando proposta, mas recebem avaliação PARTIAL, jamais compatibilidade falsa.
Texto livre não é interpretado por score/IA. Produto, embalagem e carroceria não
criam regras implícitas não cadastradas. Dados declarados não são certificação.

Snapshot preserva critérios/resultados/método/data/ator da conferência na proposta
e acompanha o snapshot da seleção. Apenas a empresa convidada vê sua avaliação;
o Embarcador autorizado vê a evidência da proposta recebida, sem acesso à frota
inteira ou à placa de veículos da transportadora.

## Banco e testes

Migration 0021 adiciona campos opcionais, FK implemento, checks positivos/limite
e FK composta capacidade/empresa na proposta. Downgrade bloqueia descarte de
histórico já preenchido. Upgrade/downgrade executados em transação PostgreSQL
com rollback antes da aplicação em desenvolvimento; Alembic check sem drift.

- 7 testes novos backend: compatível/parcial/incompatível, capacidade/eixos/
  disponibilidade, texto livre, autorização e snapshot imutável por alteração
  posterior do catálogo. Suíte completa final: 174 passaram, 1 opt-in separado.
- Fluxo PostgreSQL transacional: 1 passou, sem deixar novos registros.
- 3 testes frontend específicos passaram; suíte frontend completa: 100 passaram.
- Build, lint e Ruff passaram.
- Evidências de interface com fixtures de teste em 1600/1366/1024/768.
- Figma LIVE 145:5677 e 145:6995 consultados; preservados componentes, layout e
  perfil correto, sem reproduzir conteúdo SHIPPER incorreto no frame CARRIER.

E2E autenticado real das novas exigências ainda depende de login nas janelas
abertas. Não confundir evidência interceptada com teste autenticado no Supabase.

## Conferência autenticada adicional

Em 17/10, a conta CARRIER real consultou sua capacidade comercial e a
oportunidade BID-2026-D9C032. A API de compatibilidade retornou PARTIAL e
requires_acknowledgment=true, corretamente identificando restrições textuais
como dependentes de conferência humana. Nenhuma proposta foi enviada nessa
consulta. Os indicadores do dashboard responderam com dados reais autorizados.

Alembic local/remoto: 20261017_0021. A repetição final do teste PostgreSQL
apresentou uma falha SQLAlchemy sem diagnóstico detalhado na primeira execução;
a repetição com traceback habilitado passou (1 teste, 6,65s). Não houve alteração
de código entre as duas execuções. O E2E completo das novas exigências continua
pendente; esta consulta isolada não o substitui.
