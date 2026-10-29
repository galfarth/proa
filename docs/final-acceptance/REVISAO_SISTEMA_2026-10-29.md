# Revisão do sistema e faturas — 29/10/2026

**Resultado:** suítes automatizadas aprovadas após as correções de interface. A leitura dos registros atuais não apresentou erro de serialização. Existem divergências documentais/comerciais que continuam bloqueando faturas; esta revisão não representa aprovação dessas cobranças ou homologação de produção.

## Correções realizadas

1. A listagem de faturas apresentava como “Rascunho” uma cobrança já enviada e devolvida. Agora mostra **“Em correção”**, como o detalhe e a regra de domínio. Um rascunho nunca enviado continua com sua identificação própria. Nenhuma transição de estado foi alterada.
2. Ao salvar uma cobrança, o frontend descartava a explicação de negócio retornada pela API. Agora mostra os motivos HTTP 409/422, como CT-e já faturado ou documentos de contextos incompatíveis. Mantém CT-es, vencimento, observações e identificador da tentativa para corrigir/repetir. Erros internos HTTP 500 continuam com mensagem genérica.
3. Acrescentada regressão que percorre as **147 operações protegidas** do OpenAPI e confirma HTTP 401 sem sessão e **zero consultas ao banco**. O teste usa SQLite isolado, sem tocar o banco hospedado.

Referência visual consultada: Figma V2 LIVE, `145:6202 — Faturas`, com contexto e screenshot. Foram reutilizados componentes, estilos, filtros e assets existentes; a alteração de apresentação se limita ao estado correto e à mensagem da recusa.

## Verificações executadas

| Verificação | Resultado |
|---|---|
| Backend completo, após as regressões de autenticação e evidência demonstrativa | **521 passaram; dois opt-in pulados** |
| PostgreSQL: acesso e fluxo transacional, executados separadamente com opt-in | **Dois passaram**; fluxo dentro de transação com rollback |
| Frontend completo, após as correções | **116 passaram** |
| Faturas, execução direcionada | **Sete passaram**, incluindo recusa 409/422, persistência dos campos e correção em SHIPPER/CARRIER |
| Ruff | Aprovado |
| ESLint, TypeScript e build | Aprovados |
| Alembic | Head local `20261028_0030`; integração PostgreSQL confirmou o mesmo head |
| Operações protegidas sem identidade | 147 respostas HTTP 401, nenhuma consulta SQL |
| Respostas com registros persistidos | 13 faturas e 24 auditorias validadas pelos schemas atuais, sem erros |

Total das três suítes principais: **639 testes aprovados** (521 + 2 + 116). A execução direcionada repete casos já incluídos no frontend e não deve ser somada novamente. A checagem das 147 operações é um teste dentro da suíte backend, não 147 testes adicionais. Após esclarecer a evidência demonstrativa, os 14 testes direcionados de auditoria/correção e a suíte backend completa foram repetidos; o frontend não sofreu outra alteração.

Cobertura exercitada pelas suítes: autenticação e perfis, empresas/filiais, cadastros e conversões, demandas/bids/propostas, seleção e contratos, frota/compatibilidade, importação e associação de CT-es, composição/envio/cancelamento de rascunho, devolução/substituição documental/reenvio, auditoria e aprovação explícita, pendências, dashboards/indicadores/gráficos, administração/convites, chatbot/prospecção, piso ANTT e análise/estimativa CONAB.

Os testes de frontend usam identidades e respostas controladas na maior parte dos casos. A integração mensal usa inferência Python e artefato CONAB reais, com identidade de teste isolada. O teste PostgreSQL percorre serviços reais com rollback. A conferência dos registros atuais foi somente leitura, com validação de serialização; **não equivale a repetir todas as ações com usuários reais no navegador**. Nenhum pagamento, envio de e-mail ou chamada paga de IA foi realizado.

Permanecem avisos de depreciação das dependências de teste e o aviso de build para chunk JS maior que 500 kB. Não impediram os checks e não foram tratados como erros de negócio.

## O que foi constatado nas faturas existentes

O ambiente configurado contém **13 faturas: três aprovadas para pagamento, oito divergentes e duas em rascunho**. “Aprovada para pagamento” não significa paga. Foram conferidos também 31 CT-es, sem documentos sem contrato ou metadados importados incompletos nos campos verificados.

- As oito divergentes têm impedimentos registrados de rota, valor, soma documental, unidade ou base de cálculo. Não se pode eliminá-los apenas para deixar a tela sem alertas.
- Há dois rascunhos com total declarado diferente da soma documental. A composição deve ser revisada pelo fluxo de edição, cujo total é recalculado pelo servidor. Os registros existentes não foram reescritos por esta revisão.
- Nas cobranças relacionadas à AUD-2026-000003 e aos casos semelhantes, igualdade do nome comercial não comprova município fiscal. Continuam faltando documentos originais correspondentes para reconciliar as referências de rota.
- Há cobrança cujo preço unitário contratado diverge do frete documental; a análise está fazendo a conta com os termos registrados. É necessário conferir a documentação comercial, sem presumir qual valor o usuário pretendia lançar.
- Os históricos de auditoria e correção permanecem preservados. Não houve aprovação, reauditoria persistida ou alteração de faturas existentes nesta rodada.

O diagnóstico por número de fatura, valores e regras impeditivas foi salvo **somente localmente**, no arquivo ignorado `.tmp/revisao-faturas-20261029.json`, com permissão 0600. Esse detalhamento operacional não integra o commit público.

## Evidências de interface

### Esclarecimento posterior: documento de demonstração

Após o usuário identificar o CT-e `DEMO-BID-2026-000007-10`, a conferência somente leitura localizou o vínculo com a FAT-2026-000006 e o CTR-2026-000003. O registro e a evidência preservada da auditoria contêm `document_classification=DEMONSTRATION_ONLY` e `fiscal_authorization=false`. Não há chave de acesso nem importação de XML original vinculada a esse CT-e.

Foi corrigida a apresentação da origem: novas verificações identificam “Registro de demonstração” em vez de “XML”; a orientação das análises preservadas também explica a classificação demonstrativa. Essa explicação usa o snapshot da auditoria, sem consultar o cadastro atual para reescrever evidências. O número começar com DEMO, isoladamente, não determina a classificação.

A comparação permanece ANDALI → Unaí/MG versus ANDALI → COAGRIL. A correção da explicação não aprova nem altera a fatura. Para uma operação real, faltam o XML fiscal original correspondente e a confirmação documental da associação/município. O bloqueio de aprovação continua coberto por regressão.

Capturas limitadas ao viewport e feitas com fixtures identificadas, sem dados fiscais reais:

- [Listagem SHIPPER em 1440 px](../validation/system-review-20261029/invoices-SHIPPER-1440.png).
- [Listagem CARRIER em 390 px](../validation/system-review-20261029/invoices-CARRIER-390.png).
- [Recusa de composição em 1440 px](../validation/system-review-20261029/invoice-error-422-1440.png).
- [Recusa de composição em 390 px](../validation/system-review-20261029/invoice-error-422-390.png).

As tabelas e as abas mantêm rolagem interna no celular; o documento não deve ter overflow horizontal. Capturas anteriores e arquivos locais fora do escopo foram preservados.

## Pendências concretas

| Prioridade | Pendência | Próximo passo verificável |
|---|---|---|
| P0 | Documentação das faturas divergentes | Conferir termos comerciais e XMLs originais da operação correspondente; usar devolução/correção/reenvio e nova auditoria. Não corrigir por atualização direta do histórico. |
| P0 | Dois rascunhos inconsistentes | Revisar composição autorizada e salvar pelo fluxo normal antes de enviar. |
| P0 | Hospedagem | Netlify ainda depende de reconexão do app e a API Python precisa de hospedagem pública/configuração própria. Não há URL pública homologada. |
| P1 | Aceite operacional externo | Depois do deploy, testar login, perfis e fluxo pela URL pública; reproduzir instalação em banco vazio de teste. |
| P1 | RF34–35 por operação | A estimativa mensal CONAB funciona no domínio documentado; não substitui histórico e validação operacional por viagem. |
| P1 | Cobertura ANTT | A aprovação é limitada às datas/fontes efetivamente revisadas; datas fora da cobertura continuam bloqueadas. |
| P2 | Avaliação com usuários | Coleta e análise em etapa separada. Word e Forms não foram alterados. |

## Repetir os checks

No backend:

```sh
cd "/Users/gabriel/Documents/pro - tcc/backend"
.venv/bin/ruff check app tests
.venv/bin/pytest -q
```

A integração PostgreSQL é opt-in e usa exclusivamente o ambiente de desenvolvimento permitido e o checkpoint de demonstração existente:

```sh
PROA_TEST_REMOTE=1 .venv/bin/pytest tests/test_database_access.py tests/test_remote_quotation.py -q --tb=no
```

No frontend, com API local iniciada na porta 8000 para os testes de integração local:

```sh
cd "/Users/gabriel/Documents/pro - tcc/frontend"
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

Logs locais de execução em `.tmp/review-demo-backend-full.txt`, `.tmp/review-demo-audit-final.txt`, `.tmp/review-system-postgres.txt`, `.tmp/review-system-frontend-final.txt` e `.tmp/review-build-after.txt`. Consulte também a [entrega preditiva e suas limitações](PREDITIVA_ENTREGA_2026-10-29.md).
