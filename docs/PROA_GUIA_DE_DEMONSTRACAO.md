# PROA — Guia de demonstração à banca

A demonstração roda online: frontend em https://proalogistic.netlify.app e API em https://proa-api-8i3c.onrender.com. Use registros claramente identificados. Não use dados pessoais reais em projeção pública. Reserve aproximadamente 20–30 minutos.

## Preparação

1. **Aqueça a API antes de apresentar.** O plano gratuito do Render hiberna após ~15 min sem uso e a primeira chamada pode levar até ~1 min. Uns 10 min antes, abra `https://proa-api-8i3c.onrender.com/api/v1/ready` (deve responder 200) ou rode o workflow **Keep API warm** no GitHub Actions. Depois navegue uma vez pelas telas do roteiro.
   - Alternativa local: configure os serviços segundo `README.md` e confira `/api/v1/health`.
2. Use as contas SHIPPER e CARRIER de demonstração autorizadas. Use ADMIN apenas para demonstrar administração; não exiba credenciais ou arquivo de senha local.
3. Abra as duas sessões em perfis/navegadores separados. Confirme nome/perfil/empresa no cabeçalho.
4. Use o cenário financeiro já cadastrado no ambiente de demonstração. Não recrie a fatura aprovada nem altere seu histórico.
5. Explique que os XMLs são fixtures acadêmicas sanitizadas e que o PROA não emite documentos fiscais.

## Roteiro sugerido

1. **Autenticação e perfis (2 min):** login, dashboard e navegação SHIPPER/CARRIER; ressalte que a API aplica escopo da empresa.
2. **Operação comercial (4 min):** abrir demanda e Bid, mostrar rota, produto e requisitos; na sessão CARRIER abrir oportunidade e enviar/consultar proposta.
3. **Comparação e contratação (3 min):** retornar ao SHIPPER, comparar propostas, explicar seleção humana, abrir contrato e condições aceitas.
4. **Documento e ciclo financeiro (7 min):** mostrar XML associado ao contrato; abrir fatura com divergência, resultado reproduzível da auditoria, pendência, devolução, substituição documentada, reenvio, reauditoria e aprovação para pagamento. Indicar os valores R$51.920 → R$51.840 e a diferença original de R$80; não simular pagamento.
5. **Transportadora (2 min):** confirmar que vê somente seu documento, contrato e pendência.
6. **ANTT (3 min):** calcular operação com rota/distância confirmada, explicitar tabela, carga, eixos, coeficientes, ato e memória. Mostrar o período de cobertura confirmado exibido na tela e dizer que não é homologação da Agência nem preço de mercado.
7. **Inteligência (4 min):**
   - **Análise preditiva** (Inteligência → Análise preditiva), aba *Estimativas por rota*: estimativa de mercado (R$/t) para nov/2026 nas 22 rotas com histórico CONAB (3.436 registros, até o boletim de nov/2026, com preços de out/2026), com a referência do mês anterior. Use o filtro para achar uma rota.
   - Aba *Validação*: os quatro métodos testados. O selecionado foi o de referência (persistência), com erro médio de R$ 9,10/t no teste, contra RLM 20,14, MLP 30,97 e SVR 34,31. Explicar que um modelo simples vencer é um resultado legítimo da validação.
   - Reforçar a diferença: a estimativa de mercado é uma referência estatística, o piso ANTT é regulatório, e um não substitui o outro.
   - **Chatbot PROA**: usar as sugestões ("Resumo da operação", "Quais contratos estão ativos?") e perguntar "Qual o frete estimado para Santos?", que responde com as rotas e a estimativa do modelo. Mostrar que o Groq só é usado com consentimento marcado e que os registros não saem do PROA.
   - Prospecção objetiva de transportadoras.
8. **Administração e cadastros (2 min):** mostrar que todos os cadastros seguem o mesmo padrão (busca, filtro de situação, paginação e estados de carregamento/vazio). Não exibir segredos, dados privados ou credenciais.

## Respostas transparentes a perguntas comuns

- **O PROA emite CT-e?** Não; importa XML gerado externamente. A fixture do cenário não é fiscal.
- **O valor aprovado foi pago?** Não; estado aprovado para pagamento não executa pagamento.
- **O piso ANTT está sempre disponível?** Não. Só se calcula dentro de uma versão normativa persistida e confirmada para a data; período validado no relatório.
- **O modelo preditivo estima fretes reais?** Ele estima o frete de mercado mensal (R$/t) para rotas cobertas pela série pública da CONAB, com um artefato versionado e verificado na inicialização. Fora dessas rotas o sistema informa que não há estimativa, em vez de inventar um valor. O preditor operacional com dados próprios do PROA só é liberado com histórico suficiente (aba *Operação*).
- **Está pronto para produção?** Há um ambiente online de demonstração (Netlify + Render + Supabase). Aceite acadêmico, homologação operacional e liberação de produção são decisões separadas.
- **Por que a primeira tela demorou?** É a hibernação do plano gratuito do Render, não o PROA. Por isso a API é aquecida antes da apresentação.

## Evidências para consulta

- `docs/validation/final-acceptance-2026-10-19/REPORT.md`
- `backend/app/domain/antt/README.md`
