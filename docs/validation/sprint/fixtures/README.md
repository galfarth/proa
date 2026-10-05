# XMLs sintéticos para validação assistida

Arquivos sem validade fiscal, sem assinatura e sem consulta à SEFAZ. Não são
documentos emitidos por uma transportadora. O protocolo é sintético e existe
somente para exercitar o parser e o fluxo operacional do ambiente de teste.

- CT-es: `900000101` e `900000102`, 10 t e R$ 10,00 cada.
- Contrato: `CTR-2026-7CAF1511C165`, das empresas PROA Desenvolvimento.
- Emissão de teste: 05/10/2026, dentro da vigência do contrato existente.
- Rota: rótulos legados `ANDALI/SC → copas/SC`; não representa endereço fiscal
  validado. O cadastro de origem não tinha município preenchido. Não alterar
  o contrato para ocultar essa limitação em uma futura auditoria de rota.
- Total previsto da cobrança de teste: R$ 20,00. Os valores são dados de teste,
  não uma definição de preço proporcional para contratos com base TOTAL.

Preparação em 04/10/2026: os campos `tax_id` anteriormente vazios das empresas
`PROA Desenvolvimento — Transportadora` e `PROA Desenvolvimento — Embarcador`
receberam respectivamente `12345678000195` e `98765432000198`, identificadores
fictícios usados pelas fixtures locais. Nenhum cadastro de empresa real foi
alterado. As filiais permaneceram inalteradas. Os XMLs foram validados pelo
parser da aplicação antes do upload pela sessão CARRIER real.

A importação não consome saldo até a associação explícita. A associação dos
dois documentos consome 20 t do contrato; a cobrança deve usar somente esses
dois documentos para não faturar novamente documentos de testes anteriores.
