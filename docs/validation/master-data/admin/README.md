# Catálogos globais — Administração

Continuação da Fase 2C em 28/09/2026: a interface de manutenção global utiliza
os endpoints existentes de unidades e tipos de veículo. Não requer migration,
mudança de perfil ou ampliação das permissões dos usuários atuais.

## Comportamento

- `/admin`: consulta, criação, edição do nome, ativação e inativação de unidades.
- `/admin/vehicle-types`: consulta, criação, edição, ativação e inativação de
  tipos de veículo.
- Código, símbolo, dimensão e casas decimais da unidade ficam desabilitados na
  edição, acompanhados da explicação de preservação do histórico. Na criação,
  casas decimais aceita apenas inteiros de 0 a 6.
- Cadastros globais não enviam `company_id` e não exigem empresa/filial ativa.
- Embarcador continua com consulta dos catálogos globais; Transportadora e
  Embarcador não acessam as rotas ADMIN. A API continua sendo a autoridade.
- Erros de consulta permitem repetir; erros ao salvar preservam o formulário.
  Ativação e inativação requerem confirmação e não excluem dados históricos.
- A busca da barra superior filtra o catálogo administrativo atual. Os links
  de Unidades e Tipos de veículo ficam no conteúdo de Configuração operacional.

As novas unidades não habilitam conversões ou mudam a regra da cotação: o fluxo
atual continua aceitando TON, KG e UNIT. A interface informa essa limitação.
Nenhuma conta administrativa real foi criada ou atribuída nesta entrega.

## Referência visual

Foi consultado via MCP o design context com screenshot do frame
`145:8129 — ADM-05 — Configuração operacional — LIVE`, no arquivo oficial
`3sTAHtR8M4jTfuAKDDvKXa`. Referência local: `figma-admin-reference.png`.

Esse frame define a estrutura administrativa: sidebar de 264 px em `#091a2e`,
ações/seleção em `#38429e`, topbar de 72 px, tipografia Inter, fundo `#f6f8fa`,
cards brancos e bordas `#dbe3eb`. Os seis ícones administrativos novos são SVGs
originais do Figma, locais e com dimensões de 24 × 24 px; os demais reutilizam
os assets existentes. Não há URLs temporárias de assets no código.

O mapa atual não fornece frames específicos de CRUD de unidades e veículos.
Esses formulários e tabelas reutilizam os componentes de cadastros existentes,
com a identidade administrativa do frame LIVE. Os campos de SLA, auditoria e
regras de Bid mostrados no protótipo não foram implementados como regras novas.
Links administrativos ainda indisponíveis mantêm o aviso já utilizado no app.

O perfil exibido é o usuário autenticado ADMIN, sem empresa fictícia ou ação
de criação de demanda. A barra lateral e os formulários adaptam-se às larguras
menores com o comportamento acessível já usado pelo layout compartilhado.

## Verificação

Os testes de API cobrem escrita exclusiva por ADMIN, leitura autenticada,
unicidade global, ativação/inativação, ausência de DELETE e imutabilidade
atômica dos campos de unidade. Os testes de navegador simulam a API para
exercitar formulários, falhas, navegação, sessão, restrição por perfil e
responsividade. Capturas de listas/formulários usam 1440, 1024, 768 e 390 px.

Os resultados finais da rodada estão no [relatório geral](../README.md).
O teste assistido com credenciais reais continua separado dessas verificações.
