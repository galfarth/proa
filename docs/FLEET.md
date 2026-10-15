# Capacidades comerciais e frota

## Separação de conceitos

`vehicle_types` mantém as categorias comerciais selecionadas por UUID em demandas,
propostas e contratos. Os IDs anteriores permanecem intactos. O catálogo inicial
foi ampliado para utilitário, VUC, 3/4, toco, truck, bitruck, cavalos 4x2/6x2/6x4,
carreta, bitrem, rodotrem e tritrem. Esses nomes não certificam composição legal,
peso máximo ou eixos: a operação precisa confirmar seus parâmetros.

`vehicle_implements` é um catálogo global ADMIN separado: baú, sider, grade baixa,
graneleiro, basculante, tanque, silo, prancha, porta-contêiner, refrigerado,
cegonha, Munck e outros. ADMIN mantém itens em `/admin/vehicle-implements`.

`fleet_capabilities` declara tipo por FK, implemento opcional por FK, vínculo
próprio/agregado/terceirizado, capacidade em toneladas, quantidade/configuração de
eixos, carroceria, restrições, intervalo de disponibilidade e situação.
Não exige placa. Dados são declarados; não representam homologação regulatória.

`fleet_vehicles` registra placa individual, descrição, disponibilidade e código
VEI-ano-sequência. A FK composta com empresa impede vincular um veículo a uma
capacidade de outra transportadora. Placa normalizada é única por empresa.
Código é gerado pelo contador atômico e protegido contra edição no PostgreSQL.
Não há exclusão física; inativação preserva os registros.

## Autorização e integração

CARRIER mantém apenas sua empresa; ADMIN pode manter empresas autorizadas pelo
contexto administrativo. SHIPPER não acessa a frota individual. Eventos de criação
ou alteração são registrados em activity_logs.

Demandas continuam selecionando `vehicle_type_id`. Prospecção pode filtrar esse
mesmo ID, capacidade mínima e disponibilidade declarada. Sem intervalo completo,
capacidade não satisfaz filtro de data. Quando filtros de rota/produto estão
presentes, apenas histórico autorizado é usado; não se presume compatibilidade
com produto, rota ou restrição desconhecida. Propostas não são bloqueadas por
critérios que não possam ser verificados.

Somente capacidade comercial agregada é exposta à prospecção, separada da
capacidade histórica. Placas e descrições individuais não são divulgadas.

## API

- GET/POST `/companies/{id}/fleet/capabilities`
- PUT `/companies/{id}/fleet/capabilities/{capability_id}`
- GET/POST `/companies/{id}/fleet/vehicles`
- PUT `/companies/{id}/fleet/vehicles/{vehicle_id}`
- GET `/companies/{id}/fleet/implements`
- GET/POST/PATCH `/vehicle-implements` (mutação somente ADMIN)

## Banco

Migration `20261015_0018`: três tabelas, FKs, checks, índice de empresa, unicidade
por placa/empresa, código único e trigger de imutabilidade. RLS habilitada e
acesso direto anon/authenticated revogado; acesso via API autenticada.
Ensaio upgrade/downgrade/upgrade realizado em transação revertida antes da
aplicação. O downgrade recusa apagar capacidades/veículos existentes. Categorias
adicionadas a vehicle_types são preservadas no downgrade para não quebrar FKs.

## Validação

Testes automatizados cobrem CRUD, persistência após refresh, capacidade sem placa,
proibição de acesso cruzado, vínculo de outra empresa, duplicidade de placa,
código não editável, período inválido, capacidade positiva, catálogo ADMIN e
prospecção sem exposição de placa. Validação manual CARRIER ainda pendente de sessão.
