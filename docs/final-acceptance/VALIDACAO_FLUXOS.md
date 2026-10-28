# Fluxos e auditoria financeira

## AUD-2026-000003 / FAT-2026-000005

Consulta somente leitura, identificadores em `evidence/aud-2026-000003.json`.

| Campo | Contrato / esperado | Documento / encontrado |
|---|---|---|
| Nome comercial origem | ANDALI | ANDALI |
| Nome comercial destino | COAGRIL | COAGRIL |
| Referência de destino usada pela regra | Unaí/MG | COAGRIL |
| Evidência IBGE no dado importado | sem comprovação completa | ausente |

As três regras de rota continuam impeditivas. Empresa embarcadora e transportadora coincidem com o contrato; isso não comprova o município da rota. A explicação antiga exibia apenas os aliases e escondia o município efetivamente comparado. Foi corrigida a apresentação da evidência, preservando a regra e os registros originais.

O catálogo atual pode ter endereço atualizado; isso não reescreve snapshot de contrato nem prova qual município constava no documento original. Para encerrar o caso é necessário confrontar contrato/documento fiscal e a unidade/filial correta, com evidência de município/IBGE. Não foi declarada divergência física de rota nem falso positivo sem essa prova. CNPJ bruto, chave fiscal e contatos não foram exportados.

Regressão: aliases iguais não liberam pagamento; destino municipal demonstravelmente correspondente permite nova auditoria; histórico anterior continua divergente.

## Operação demonstrativa real

`prepare_final_demo.py` criou quatro contas Auth e três organizações fictícias. O navegador fez login normal; chamadas autenticadas atingiram FastAPI e PostgreSQL reais. Cenários:

1. Cadastros com códigos automáticos, fornecedor/armazém, produto/embalagem, rota, unidade e frota.
2. Demanda em rascunho, revisão, Bid, publicação, oportunidade, proposta, seleção, contrato ativo.
3. XMLs sintéticos processados pelo parser e vinculados ao contrato; sem validade fiscal ou consulta SEFAZ.
4. Contrato R$ 51.840,00 / 96 t = R$ 540,00/t. CT-e de 48 t correto: R$ 25.920,00. Segundo com R$ 26.000,00 gera R$ 80,00 de divergência.
5. Fatura correta aprovada; fatura divergente retorna HTTP 409 na tentativa de aprovação. Pendência assumida/resolvida não elimina a necessidade de correção documental/reauditoria.
6. Outra organização recebe 404 em detalhes privados; Transportadora não cria demanda (403); Embarcador não acessa administração (403).

Identificadores em `demo-resources.json`; resultados em `live-validation.json`. Os cadastros e transições foram feitos por API autenticada, com login, navegação e prints no navegador. Não se afirma que cada campo foi digitado pela interface.

Devolução, substituição de XML, recomposição com múltiplos CT-es, reenvio, nova auditoria e preservação do histórico têm regressões de backend/frontend. Não confundir esses testes determinísticos com entrega fiscal real.

Capacidade semanal, cotas e janelas: fora do escopo por decisão expressa do usuário. Nenhuma regra foi inventada.
