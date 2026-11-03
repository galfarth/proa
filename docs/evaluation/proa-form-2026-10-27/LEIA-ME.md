# Avaliação PROA — formulário com capturas

**Versão 2 — retomável em lotes**, corrigida após o erro de tempo máximo informado pelo pesquisador. Preparado em **27/10/2026**, a partir do script fornecido pelo pesquisador. Este pacote é uma versão preparada do instrumento; não representa pesquisa aplicada nem validação metodológica do RURUCAg.

## Aplicar no formulário existente

1. Abra [Google Apps Script](https://script.google.com/) com a conta que edita o formulário e acessa as imagens enviadas ao Drive.
2. Em um projeto de script, cole **todo** o conteúdo de `CompletarProaForm.txt` (igual ao `.gs`), substituindo o código anterior naquele arquivo de script. Não altere nem apague perguntas manualmente para executar esta atualização.
3. Use o mesmo projeto em que executou a primeira versão, substitua TODO o código anterior pelo novo `.txt`, salve, selecione **`completarProaForm`** e execute uma vez. A execução cria uma continuação temporária que processa outros lotes automaticamente a cada minuto; o Google pode pedir autorização para criar o acionador. O Google pode solicitar autorização para acessar Forms e Drive. O script usa esses serviços para ler imagens, copiar a estrutura atual e editar o formulário indicado.
4. Aguarde a conclusão dos lotes. Execute **`statusProaForm`** para consultar a fase e o progresso; `fase: done` indica conclusão. Você também pode executar `continuarProaForm` manualmente para adiantar um lote. Ao terminar, o acionador temporário é removido. Confira os registros da execução e abra o formulário pelo link de edição. Visualize o roteiro, as imagens e o caminho de consentimento antes de aplicar a pesquisa.

O alvo já está configurado: [Avaliação PROA - TCC](https://docs.google.com/forms/d/1yrN5JIchuh9tNJifuuedJYpgwRqwDuFrl4DAFkUszwk/edit).

As [17 capturas estão nesta pasta do Drive](https://drive.google.com/drive/folders/1dxPYymwnI2cUUz87s0oQc8lK5RAT4utn). Os IDs estão incorporados ao script. O Apps Script incorpora as imagens ao formulário pelo conteúdo dos arquivos; não precisa tornar a pasta pública.

**A primeira versão foi executada pelo usuário e excedeu o tempo máximo depois de criar o backup. A versão 2 foi verificada localmente, mas ainda não foi executada por completo no Apps Script.** A estrutura do formulário foi conferida no editor. Em 29/10/2026, as imagens das etapas 07 (Produtos) e 18 (Análise histórica) foram substituídas manualmente no formulário publicado; o Google confirmou o salvamento automático. As demais imagens e a aplicação integral do roteiro continuam pendentes.

## O que está preparado

- Atualização do formulário existente, reutilizando o [backup estrutural já criado pela primeira execução](https://docs.google.com/forms/d/12yIWIiEo9oWrP452HO1DKZKhsiWd08ntteckaC5NCn0/edit). Não cria cópias adicionais a cada lote.
- 20 posições de imagem no roteiro, usando 17 arquivos distintos. As etapas 13, 14 e 20 reaproveitam uma captura adequada ao respectivo contexto; isso é explicado no texto.
- Roteiro para Embarcador, sem misturar permissões de Transportadora ou ADMIN.
- Primeiro acesso por convite, sem inventar cadastro público.
- Pergunta explícita de consentimento: concordância segue ao roteiro; recusa encerra sem avaliação. A recusa pode ser registrada pelo Google Forms.
- Perguntas de pesquisa opcionais, coerentes com a possibilidade de recusar respostas; apenas o consentimento exige escolha para continuar pelo formulário.
- Uma pergunta de modalidade para distinguir utilização do sistema e inspeção somente por imagens.
- As 38 perguntas numeradas permanecem. A ordem das quatro alternativas de concordância é preservada.
- Questão 21 ajustada para **consultar** transportadoras, respeitando o perfil Embarcador.
- Questões 23 e 24 ajustadas para localização/navegação entre análise histórica e ANTT separadas. A interface disponível não oferece previsão operacional nem comparação automática validada para uma nova operação.
- Sem coleta automática de e-mail e sem publicação do resumo de respostas.
- Checkpoint por item: lotes de leitura estrutural, configurações, perguntas, consentimento, imagens e conferência final. Os PNGs são lidos somente quando necessário. Reexecução continua do checkpoint e não duplica imagens identificadas pela primeira tentativa. Uma imagem cujo envio não chegou a ser confirmado pode ser reenviada ao mesmo item.
- A verificação inicial lê a estrutura em lotes e salva os IDs. Não percorre repetidamente todos os títulos a cada imagem. Imagem ausente interrompe o processamento naquele ponto; após corrigir o acesso e executar `completarProaForm`, o mesmo item é retomado.
- Mesmo que uma chamada do Google exceda seu tempo, os itens concluídos ficam salvos. A continuação periódica permanece para retomar. Erros explícitos interrompem o acionador e preservam o progresso, para evitar repetição indefinida.
- Havendo respostas já coletadas, a atualização é bloqueada antes de qualquer alteração. Nesse caso, crie uma cópia sem respostas, configure `formId` no script e preserve a coleta anterior como outra versão do instrumento.

O script não altera a publicação nem os leitores/editores do formulário. Também não cria respostas, não publica o PROA, não gera senhas e não envia mensagens.

## Acesso público ainda não disponível

O pesquisador informou que ainda não há URL pública do PROA. Por isso `publicUrl` está vazio e o texto do formulário pede que o participante aguarde o link e o acesso demonstrativo, fornecidos separadamente pelo pesquisador.

Quando a URL existir, preencha `PROA_CONFIG.publicUrl` com o endereço HTTPS e execute a atualização **antes da coleta**. Não há senhas no código, no formulário preparado nem neste pacote. As contas de avaliação devem ter perfil Embarcador e dados demonstrativos; não use uma conta operacional real para tarefas que gravam dados.

## Capturas em tamanho de tela

Em 29/10/2026, as imagens de **Análise histórica** e **Produtos** foram refeitas em capturas de viewport (`fullPage: false`), nas resoluções 1600 × 1000 e 1440 × 900. A navegação fixa fica no topo e cada captura mostra somente o conteúdo de uma janela. Os dois arquivos do Drive foram atualizados nos mesmos IDs e as imagens das etapas 07 e 18 foram substituídas também no formulário publicado. As outras imagens incorporadas ainda dependem da execução de `completarProaForm()` no Apps Script.

As capturas de tela são demonstrativas e usam as respostas de API controladas pelos testes Playwright; não são evidência de uma sessão real no ambiente hospedado. Depois do deploy, confira as telas no formulário e substitua novas imagens caso a versão publicada difira materialmente.

## Origem das imagens

As capturas vêm da aplicação renderizada e não de frames do Figma. A maior parte das imagens foi copiada sem alterar seus pixels; Análise histórica e Produtos foram recapturadas em 29/10 para caber no viewport. Isso não refez autenticação real nem comprovou os fluxos no ambiente hospedado.

Algumas capturas foram produzidas em testes com APIs interceptadas. São ilustrações de interface com dados demonstrativos, não nova evidência de operação real. Em particular, o backtest do print usa valores de teste; ele não deve ser citado no TCC como métrica científica. Para resultados científicos, use os relatórios e experimentos auditados.

- `images-manifest.json`: arquivo de origem e SHA-256 de cada PNG.
- `drive-images.json`: IDs e URLs confirmados após upload.
- `form-spec.json`: textos, imagens e alternativas usados pelo script.
- `preview.html`: visualização local dos textos e das imagens, sem conexão com o formulário remoto.

As imagens de recuperação/redefinição são capturas documentais da fase visual de autenticação. Não demonstram recuperação com e-mail real. As instruções condicionam a tarefa a uma conta individual e a um fluxo disponibilizado pelo pesquisador.

## Conferência antes de aplicar

1. Disponibilizar o link público, testar login e contas demonstrativas e reservar o cenário das tarefas.
2. Conferir o termo e a referência do método RURUCAg com a orientadora. As adaptações 21/23/24 e a modalidade de avaliação devem constar no método do TCC; o instrumento preparado não deve ser chamado de “validado” sem sustentação metodológica.
3. Realizar um teste piloto para medir o tempo e verificar se todas as tarefas propostas estão disponíveis. Se a atividade for somente por imagens, analisar esse grupo como inspeção visual, sem afirmar execução das tarefas ou usabilidade observada.
4. Visualizar o Google Forms no computador e no celular; confirmar legibilidade, imagens e encerramento por recusa. Os prints longos podem exigir ampliação; o ZIP inclui os PNGs originais.
5. Confirmar a disponibilidade normativa ANTT para a data do cenário, e a presença dos dados históricos necessários no ambiente publicado. Pular itens não testados.
6. Registrar versão do instrumento, versão do sistema, data, método de recrutamento, tarefas e resultados reais anonimizados. Não fabricar participantes, respostas ou pontuação.

Os campos 19/20, por exemplo, podem ser pulados se a pessoa não realizou uma ação com confirmação; o roteiro não pede exclusão de registros para provocar esse comportamento. A avaliação de criação de demanda pode se encerrar em rascunho.

## Verificações executadas neste pacote

`node verify-script.mjs` passou: lotes retomáveis; 20 imagens e 38 perguntas numeradas; escala fixa; consentimento; propriedades dentro do limite de tamanho; execução concluída sem duplicação; recuperação de uma imagem da V1; retomada após envio interrompido; recuperação de imagem inacessível; bloqueio por respostas/estrutura incompatível; remoção do acionador ao concluir.

Essas verificações usam uma simulação local das interfaces do Google e não substituem a execução integral no Apps Script. Os 17 uploads foram confirmados pela listagem da pasta no Drive; as imagens das etapas 07 e 18 foram verificadas e atualizadas no editor do Forms. Não foram executados testes da aplicação ou alterações em módulos operacionais do PROA.

Referência de API consultada: [ImageItem](https://developers.google.com/apps-script/reference/forms/image-item), [Form.moveItem](https://developers.google.com/apps-script/reference/forms/form#moveitemfrom,-to), [MultipleChoiceItem.createChoice](https://developers.google.com/apps-script/reference/forms/multiple-choice-item).


Referências da correção: [quotas do Apps Script](https://developers.google.com/apps-script/guides/services/quotas), [continuação por tempo](https://developers.google.com/apps-script/reference/script/clock-trigger-builder), [PropertiesService](https://developers.google.com/apps-script/reference/properties/properties-service).
