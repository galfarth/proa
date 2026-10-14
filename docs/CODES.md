# Códigos comerciais

Inventário e política — 14/10/2026.

| Entidade | Antes | Novos registros |
|---|---|---|
| Empresa Embarcador | somente UUID | EMP-NNNNNN |
| Empresa Transportadora | somente UUID | TRA-NNNNNN |
| Demanda | DEM-ano-6 caracteres UUID | DEM-ano-NNNNNN |
| Bid | BID-ano-6 caracteres UUID | BID-ano-NNNNNN |
| Proposta | PROP-ano-6 caracteres UUID | PROP-ano-NNNNNN |
| Contrato | CTR-ano-12 caracteres UUID, persistido | CTR-ano-NNNNNN |
| Fatura | FAT-ano-NNNNNN, contador atômico | preservado |
| Auditoria | AUD-ano-8 caracteres UUID | AUD-ano-NNNNNN |
| Pendência | PEN-ano-8 caracteres UUID | PEN-ano-NNNNNN |
| Master Data | código natural único já utilizado em selects | preservado |
| CT-e | chave/número fiscal do XML externo | preservado |

UUIDs e FKs não mudam. Migration 0016 materializa a apresentação anterior sem
renomear os registros; atribui EMP/TRA apenas a empresas antes sem código.
Sequências globais por prefixo e ano; EMP/TRA não reiniciam anualmente. Ano novo
usa America/Sao_Paulo. Seis dígitos são largura mínima, não limite de capacidade.

Alocação usa UPSERT com RETURNING no PostgreSQL na mesma transação do registro;
não depende de MAX()+1. A migration reserva uma única vez eventuais sufixos
legados compostos só por dígitos. 0017 amplia contador para bigint e reserva
também sufixos legados numéricos de 8/12 caracteres sem alterar códigos existentes.
Faturas mantêm invoice_sequences, já transacional e compatível.

Código não faz parte dos inputs de criação/edição comuns. UNIQUE protege o banco;
triggers impedem alteração de códigos de empresas, demandas, bids, propostas,
contratos, faturas, auditorias e pendências. Sequências não são reduzidas quando
registros deixam de ser usados. Rollback de uma transação não publica um código.

Não existem cadastros individuais de veículos/motoristas nesta etapa; VEI/MOT
não são apresentados como entregues. O catálogo vehicle_types mantém seus códigos
atuais. A ampliação da frota será uma evolução própria, sem alterar FKs existentes.

Downgrade de 0016 é bloqueado quando há numeração atribuída para impedir perda
de rastreabilidade. 0017 pode reduzir o tipo somente se todos os contadores
couberem em integer; não diminui os números reservados.

## Validação em 14/10/2026

- Backend: 126 testes aprovados, 1 ignorado; Ruff aprovado.
- Concorrência PostgreSQL: 16 transações em schema isolado, 16 códigos únicos; schema de teste removido ao concluir.
- Frontend: build/lint aprovados; 4 testes de administração e cotação aprovados.
- Alembic local/remoto: 20261014_0017; check sem diferenças de metadata.
- Upgrade/downgrade/upgrade de 0017 ensaiado em transação revertida antes da aplicação.
