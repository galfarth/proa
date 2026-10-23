# Revisão do estado atual — 23/10/2026

Esta é uma avaliação de desenvolvimento, não uma homologação de produção nem uma revisão exaustiva de segurança. A pasta não contém `.git`, portanto não foi possível conferir alterações por commit ou diff.

## Critério de acompanhamento

Para uma estimativa gerencial comparável, os 14 grupos abaixo recebem 1 ponto quando há evidência anterior de fluxo funcional completo, 0,5 quando há implementação com limitações ou validação incompleta e 0 quando não liberado. Os grupos têm o mesmo peso; isso não mede esforço restante. A pontuação usa evidências históricas explicitamente identificadas e não significa que todos os fluxos tenham sido repetidos nesta revisão.

| Grupo | Pontos | Estado e evidência |
| --- | ---: | --- |
| Autenticação e acesso | 0,5 | Login e convite real documentados anteriormente; recuperação real, contato novo e regressão integral atual pendentes. |
| Demandas, Bids e propostas | 1 | Fluxo real documentado em desenvolvimento em 19/10; não repetido integralmente nesta revisão. |
| Contratos | 1 | Fluxo real e histórico de testes documentados em 19/10; não repetido nesta revisão. |
| CT-es e faturas | 1 | Fluxo financeiro real em desenvolvimento documentado em 19/10; sem emissão fiscal ou pagamento reais. |
| Auditoria e pendências | 1 | Fluxo financeiro e resolução documentados em 19/10; não repetidos integralmente agora. |
| Cadastros | 0,5 | Telas e APIs presentes; curadoria e revisão das alterações recentes pendentes. |
| Cadastro de transportadoras | 0,5 | Listagem e detalhe presentes; documentos, seguros, licenças e filiais sem dados disponíveis na tela. Cobertura de teste não está sinalizada visualmente. |
| Prospecção | 0,5 | Filtros parciais, comparação básica, seleção e convites implementados; faltam mapa, critérios e filtros solicitados, rotulagem da cobertura e validação real completa. |
| Inteligência preditiva | 0,5 | Base e artefatos exploratórios disponíveis; previsão operacional bloqueada. Necessária validação atual da interface, gráficos e persistência. |
| ANTT | 0,5 | Versão armazenada e cálculo implementados; última confirmação registrada em 22/10/2026, sem monitoramento automático de alterações oficiais. |
| Chatbot | 0,5 | Implementação e evidência histórica existem; validação atual com sessão real não repetida. |
| Administração e isolamento | 0,5 | Funcionalidades e testes presentes; revisão independente e teste completo no ambiente atual pendentes. |
| Qualidade e testes | 0,5 | Backend completo aprovado nesta revisão; lint/build frontend aprovados; Ruff com falhas e navegador não executado integralmente. |
| Produção | 0 | Não há evidência de publicação, homologação, monitoramento e preparo operacional concluídos. |

Total: 8,5 de 14 pontos, aproximadamente **61%** pelo critério acima. O número é uma estimativa subjetiva por grupos, não uma medição de funcionalidades nem uma previsão de prazo. A contagem anterior de 24/33 (~73%) usava outro escopo, em 19/10, e não é diretamente comparável.

## Dados e evidências atuais

- CONAB: SHA-256 `d395e66bbe3b9adf3ce527ac65472b1a35641a19fb9ca659d3289367e0487d5f`, igual ao documento de revisão. A verificação `source_status()` retornou `READY` e 846 observações válidas de 868; 22 rejeitadas. O experimento persistido contém baseline, RLM, SVR e MLP; não foi retreinado nesta revisão.
- IBGE: catálogo e metadados locais presentes; metadados indicam 5.571 municípios e fonte oficial. A consistência individual dos registros não foi recontada nesta revisão.
- ANTT: banco com `SUROC-22-2026`, início 30/09/2026, fim não preenchido e confirmação até 22/10/2026. A consulta usa início/fim, não a data de confirmação, para selecionar a versão. Não se verificou publicação oficial posterior nesta revisão.
- Transportadoras: 42 ativas com 27 UFs simuladas na leitura anterior do banco; `coverage_is_test` é retornado pela API, mas as telas de cadastro e prospecção não exibem o aviso correspondente. Não são áreas comprovadas nem disponibilidade confirmada.
- Banco: revisão Alembic `20261023_0022` consultada no ambiente configurado. Pasta sem Git; alterações não podem ser comparadas a um commit nesta cópia.

## Pendências prioritárias

1. Sinalizar cobertura simulada em toda a interface, corrigir textos que a tratam como declarada e validar em navegador com sessão real.
2. Concluir prospecção conforme requisitos: filtros, mapa com dados reais, ranking explicável, informações de cadastro, indicadores, seleção e convites; validar isolamento e persistência de ponta a ponta.
3. Validar novamente a tela preditiva, filtros, gráficos, experimentos e erros com a base real. Manter previsão operacional bloqueada até existirem dados representativos e validação independente.
4. Conferir a vigência e alterações da ANTT em fontes oficiais e definir monitoramento/atualização operacional; testar datas e cálculos autenticados.
5. Completar testes E2E com backend e sessão reais, responsividade e acessibilidade; executar a suíte ampla em ambiente que não sobrescreva evidências existentes. Resolver os problemas de Ruff.
6. Para o TCC, documentar a avaliação pós-implementação com usuários reais. Para produção, preparar ambiente, segurança, backups, monitoramento, implantação e validação operacional.

## Testes executados nesta revisão

- Backend `pytest -q`: 219 aprovados, 1 ignorado; duas advertências de dependências.
- Frontend lint e build: concluídos sem erros; build alerta para bundle grande.
- Backend Ruff: 69 ocorrências (59 linhas longas, 9 ordenações de importação e 1 importação não utilizada).
- Navegador: execução ampla interrompida após 19 testes aprovados porque alguns testes sobrescrevem imagens de evidência; não representa aprovação da suíte inteira. Os testes executados usam simulações em diversos cenários, sem comprovar integração real.
- Navegador direcionado (`auth.spec.ts`, `antt-uf.spec.ts`, `prospecting-uf.spec.ts`): 10 aprovados e 1 falhou. O teste ANTT esperava um alerta sobre coeficientes confirmados para 23/10 e não o encontrou; a expectativa deve ser reconciliada com a política atual de vigência aberta. As respostas usadas nesses cenários são simuladas.
