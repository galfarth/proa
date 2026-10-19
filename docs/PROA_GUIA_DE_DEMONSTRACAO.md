# PROA — Guia de demonstração à banca

Use ambiente local de desenvolvimento e registros claramente identificados. Não use dados pessoais reais em projeção pública. Reserve aproximadamente 20–30 minutos.

## Preparação

1. Configure os serviços segundo `README.md`; confira `/api/v1/health` e conexão ao banco de desenvolvimento.
2. Use as contas SHIPPER e CARRIER de demonstração autorizadas. Use ADMIN apenas para demonstrar administração; não exiba credenciais ou arquivo de senha local.
3. Abra as duas sessões em perfis/navegadores separados. Confirme nome/perfil/empresa no cabeçalho.
4. Use o cenário financeiro registrado em `docs/validation/final-e2e/README.md`. Não recrie a fatura aprovada nem altere seu histórico.
5. Explique que os XMLs são fixtures acadêmicas sanitizadas e que o PROA não emite documentos fiscais.

## Roteiro sugerido

1. **Autenticação e perfis (2 min):** login, dashboard e navegação SHIPPER/CARRIER; ressalte que a API aplica escopo da empresa.
2. **Operação comercial (4 min):** abrir demanda e Bid, mostrar rota, produto e requisitos; na sessão CARRIER abrir oportunidade e enviar/consultar proposta.
3. **Comparação e contratação (3 min):** retornar ao SHIPPER, comparar propostas, explicar seleção humana, abrir contrato e condições aceitas.
4. **Documento e ciclo financeiro (7 min):** mostrar XML associado ao contrato; abrir fatura com divergência, resultado reproduzível da auditoria, pendência, devolução, substituição documentada, reenvio, reauditoria e aprovação para pagamento. Indicar os valores R$51.920 → R$51.840 e a diferença original de R$80; não simular pagamento.
5. **Transportadora (2 min):** confirmar que vê somente seu documento, contrato e pendência.
6. **ANTT (3 min):** calcular operação com rota/distância confirmada, explicitar tabela, carga, eixos, coeficientes, ato e memória. Dizer que cobertura confirmada é 30/09–19/10/2026 e não é homologação da Agência nem preço de mercado.
7. **Inteligência (3 min):** demonstrar prospecção objetiva e chatbot com pergunta autorizada. Mostrar análise preditiva e seu estado real `MODEL_NOT_TRAINED`; apresentar resultados RLM/SVR/MLP como experimento CONAB, não previsão operacional.
8. **Administração e cadastros (2 min):** mostrar gestão essencial sem exibir segredo, dados privados ou credenciais.

## Respostas transparentes a perguntas comuns

- **O PROA emite CT-e?** Não; importa XML gerado externamente. A fixture do cenário não é fiscal.
- **O valor aprovado foi pago?** Não; estado aprovado para pagamento não executa pagamento.
- **O piso ANTT está sempre disponível?** Não. Só se calcula dentro de uma versão normativa persistida e confirmada para a data; período validado no relatório.
- **O modelo preditivo já estima fretes reais em produção?** Não. Houve experimento exploratório com CONAB; o serviço corretamente informa ausência de modelo promovido.
- **Está pronto para produção?** Não foi autorizado nem executado deploy; aceite acadêmico, homologação operacional e liberação de produção são decisões separadas.

## Evidências para consulta

- `docs/validation/final-acceptance-2026-10-19/REPORT.md`
- `docs/validation/final-e2e/README.md`
- `docs/validation/invitations/REPORT.md`
- `docs/validation/antt-official/REPORT.md`
- `docs/validation/fleet-compatibility/REPORT.md`
- `docs/PROA_RELATORIO_DE_TESTES.md`
