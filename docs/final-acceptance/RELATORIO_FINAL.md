# PROA — Relatório de validação técnica

Data: 28/10/2026. **Decisão: NÃO APROVADO PARA ENTREGA INTEGRAL.**
A versão pode ser demonstrada com as limitações declaradas abaixo. Este relatório não libera produção.

## Ambiente e versão

- Repositório local, branch `main`; base inicial `9ae1da7`.
- Node 24.22.0, npm 11.19.1, Python 3.12.13, PostgreSQL/Supabase de desenvolvimento.
- React 19.3.0, TypeScript 6.0.3, Vite 8.3.0, Playwright 1.58.2; versões backend em `backend/requirements*.txt` e `pyproject.toml`.
- Frontend local 5173, API 8000/8001. Não existe URL pública validada nesta entrega.
- Havia alterações locais anteriores, inclusive embalagens volumétricas, densidade e preço de proposta. Foram preservadas, integradas e testadas; materiais do Google Forms e arquivos de restauração não pertencem ao commit técnico.
- Identificação final: tag `tcc-validation-2026-10-28`. `git rev-parse tcc-validation-2026-10-28^{commit}` identifica o commit; a tag é um marco de validação, sem aprovação integral implícita.

## Correções realizadas

1. Explicação de rota da auditoria passou a usar a mesma referência municipal do comparador. A AUD-2026-000003 espera destino `Unaí/MG`; os documentos trazem `COAGRIL`. Os aliases comerciais escondiam essa diferença. Nenhuma aprovação ou evidência histórica foi alterada.
2. Backend e frontend bloqueiam ANTT depois da última data efetivamente revisada. O comportamento que aceitava 2027 sem revisão foi eliminado. Revisão das fontes ampliada até 28/10/2026, mantendo os coeficientes imutáveis.
3. Recuperados seleção de capacidade na proposta e painel de frota, preservando declaração de veículo, preço por tonelada/viagem e confirmação de compatibilidade.
4. Padrão de embalagem volta a ser sugerido somente quando ativo e compatível; seleção manual é preservada. Litros e sacos são aceitos como unidades próprias, sem assumir equivalência com massa. A base PER_TON é bloqueada para unidade diferente de t na criação, edição, publicação e proposta, inclusive em registros legados.
5. Fixtures de compatibilidade e selects foram ajustadas ao contrato atual; testes aguardam o término do login. Integração local utiliza o proxy configurado. ESLint ignora artefatos transitórios do Playwright.
6. Migration `20261028_0030` habilita RLS e revoga acesso direto de `anon`/`authenticated` em sete tabelas expostas. As 45 tabelas públicas foram verificadas após a aplicação.
7. Seeds e testes novos usam contato fictício, sem nome/telefone pessoal no código adicionado.
8. Teste transacional remoto passou a utilizar perfis fictícios isolados e vínculo produto/embalagem válido.

## Estado dos módulos

| Módulo | Estado comprovado | Limite |
|---|---|---|
| Autenticação/perfis | Login real dos quatro perfis; autorização negativa e isolamento | Entrega de convite/recuperação por e-mail não repetida em caixa externa nesta rodada |
| Cadastros/Eleva | Suítes de CRUD, códigos, relacionamentos e conversões; consulta real | Identidades/endereço pendentes exigem fonte humana, sem dados inventados |
| Frota/demandas/bids/propostas/contratos | Fluxo real autenticado até contrato ativo | Dados demonstrativos, sem contratação comercial |
| CT-e/fatura/auditoria/pendência | Parser real e persistência; fatura correta aprovada, divergente bloqueada; resolver pendência não libera pagamento | XML sintético, sem assinatura/SEFAZ; AUD original continua bloqueada |
| Correção e reauditoria | Regressões positivas/negativas e histórico preservado | Consulte matriz para distinguir testes determinísticos e fluxo real |
| ANTT | 272 pares revisados; cinco comparações no navegador oficial; datas e exceções testadas | Revisão datada até 28/10/2026, sem garantia futura |
| Inteligência | Backtest reproduzido com RLM, SVR, MLP e baseline | Previsão operacional indisponível; não promover experimento |
| Chat/prospecção/indicadores | Suítes de API/interface e tratamento de indisponibilidade | Resposta de provedor IA e dados externos dependem da configuração/fonte |
| Demonstração | Empresas fictícias, roteiro e prints reais anexos | Ambiente local; acesso público e avaliação humana pendentes |

## Testes e evidências

**615 testes aprovados**: 506 backend, 2 PostgreSQL e 107 Playwright. Os dois opt-in são pulados na rodada padrão e executados separadamente. Lint, TypeScript e build passaram.

O roteiro autenticado concluiu 28 verificações, incluindo cálculo ANTT gravado e demanda de 2.000 litros com dois IBCs de 1.000 L; PER_TON recusado para litros.

Veja [MATRIZ_TESTES.md](MATRIZ_TESTES.md) e arquivos em `evidence/`.
Relatórios anteriores são registros históricos, não aprovação do código atual.
As 6 falhas de 22/10 foram reavaliadas: volume e códigos somente leitura já estavam corrigidos no estado recebido. A nova execução inicial apresentou 13 falhas; foram corrigidas regressões de frota/compatibilidade, fixtures e sincronização de login e repetida a suíte completa.

## Bloqueadores do aceite integral

- RF34–35/previsão por operação não atendido operacionalmente: os dados revisados não têm produto, volume, veículo/eixos nem instante de publicação. Criar esses campos ou métricas artificialmente invalidaria a avaliação.
- Avaliação pós-implementação com usuários reais do contexto logístico ainda não comprovada. Formulário preparado não equivale a coleta/análise.
- Dados originais da AUD-2026-000003 precisam de reconciliação documental, sem autorizar pagamento por igualdade de nome comercial.

Capacidade semanal de armazéns, distribuição de cotas e janelas foram excluídas expressamente pelo usuário (“não precisa”). Word do TCC não alterado. Sem deploy de produção ou pagamento.

## Ocorrência de disponibilidade observada

Uma reexecução recebeu HTTP 503 ao consultar perfil; a autenticação retornava 200. Após reiniciar a API local auxiliar, o roteiro completo passou novamente. A causa original não foi demonstrada; não se atribui a falha ao usuário nem se declara correção definitiva da infraestrutura. Foi acrescentado diagnóstico apenas com classe do erro/SQLSTATE, sem SQL, parâmetros ou credenciais, e teste de regressão da ausência de dados sensíveis no log.
