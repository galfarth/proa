/**
 * PROA — atualização do formulário existente, versão 2026-10-27.
 * Cole TODO este arquivo no Apps Script e execute completarProaForm().
 * As imagens já estão no Drive. Não é necessário tornar a pasta pública.
 * V2: lotes retomáveis, com continuação temporária automática a cada minuto.
 * Não publica formulário, não cria respostas e não envia convites.
 */
const PROA_CONFIG = {
  formId: '1yrN5JIchuh9tNJifuuedJYpgwRqwDuFrl4DAFkUszwk',
  // Preencha quando houver hospedagem pública. Sem URL, o texto informa a espera.
  publicUrl: '',
  contact: '(47) 99969-2842 — Gabriel Schroeder Alfarth',
  imageWidth: 740,
  backupUrl: 'https://docs.google.com/forms/d/12yIWIiEo9oWrP452HO1DKZKhsiWd08ntteckaC5NCn0/edit',
};

const PROA_IMAGES = {
  "first-access": "1_FayEev2J4GftUVfpRnOaWx_uhTaizG7",
  "login": "1rX41qCWJpfyOPMwoxo6i2TiE9fLBU8tp",
  "forgot-password": "1WOar2vjH02v6j56PEQaae9jsJeOxCmFn",
  "reset-password": "1Xm0i2YuVSCQiHR6jEtgqQt0x1AzsP6Jt",
  "dashboard": "1iTQBR03sX7Nox9u6WUsYXsDDwKz9YCd0",
  "locations": "1eoIB1JK_Ck-nOi8wkk1ptZQMA_tKZmIx",
  "products": "18x7JNvsfFPx8xzlswHLg7-WixmhCuRiB",
  "packagings": "11CxyHfrgPc61hXycoZPwZSd_9Zw6diKn",
  "demands": "15G2N8gih2j6-IlUJjFOJdlI-jSMl_O0m",
  "operation": "1ppyB5NkGRft_Mr4sT2bfpM526m8gKJxk",
  "commercial": "1fqDKxxdgQC_evLY4ZhveNWenGagl32nZ",
  "carriers": "136Q6Ncgt9jVf77CL9Lxi6C54juNlj-hY",
  "antt": "149guyjE-w5uCVd1GJxjqGo4JREZvhO8b",
  "demand-detail": "13nNdZ2iUXKPYYBhcMmmjSy44WilXnI5y",
  "proposals": "1PPofIB8CxPYtBMapuRIgYKo9CPSELgke",
  "historical": "1jnX_TioKoOmRTWjuW3Dlq1aXxSjA1Nkn",
  "chat": "1vS1N10KOoxIC5MAPTlrm8oH2w4zw1EKK"
};

const PROA_TASKS = [
  ['01. Primeiro acesso por convite', 'O acesso ao PROA é fornecido pelo pesquisador. Use somente a conta demonstrativa destinada a você. Caso receba um convite de ativação, siga suas instruções; não há cadastro público obrigatório. Se a conta já estiver ativa, prossiga para o login.', 'first-access'],
  ['02. Tela de Login', 'Entre com o acesso demonstrativo enviado separadamente pelo pesquisador. Observe as mensagens e a transição para a página inicial. Não informe sua senha neste questionário.', 'login'],
  ['03. Recuperar acesso', 'Localize “Esqueci minha senha” e observe as instruções. Para conta compartilhada, apenas consulte a tela; para testar o envio, use somente uma conta individual demonstrativa e uma caixa de e-mail autorizada.', 'forgot-password'],
  ['04. Redefinir senha', 'Observe os campos e as orientações de redefinição. Execute a alteração somente se o pesquisador disponibilizar uma conta individual e um link válido para essa tarefa. Caso contrário, apenas consulte a imagem e não avalie a execução desse fluxo.', 'reset-password'],
  ['05. Tela Inicial', 'Identifique o ambiente Embarcador, a empresa/filial, os indicadores e os acessos a Demandas e Bids, Cadastros e Inteligência. Observe onde iniciaria uma nova demanda.', 'dashboard'],
  ['06. Cadastros operacionais', 'Abra Cadastros e consulte Locais. Experimente os filtros e identifique as ações permitidas ao perfil de teste. Faça inclusões ou edições somente em registros fictícios reservados para a avaliação.', 'locations'],
  ['07. Consulta e edição de cadastro', 'Consulte um produto demonstrativo e, se houver permissão, abra seu formulário de edição. Identifique os campos e como voltar sem salvar. A imagem mostra a listagem e o formulário de produto.', 'products'],
  ['08. Produtos e Embalagens', 'Consulte produtos, embalagens e unidades. Identifique como essas informações são usadas na operação. Observe que capacidade em litros não deve ser tratada automaticamente como massa em quilogramas.', 'packagings'],
  ['09. Demandas e Bids', 'Consulte as demandas de teste, seus estados e filtros. Abra um registro demonstrativo e identifique as ações disponíveis para o perfil Embarcador.', 'demands'],
  ['10. Nova demanda — Operação', 'Inicie uma demanda no ambiente demonstrativo. Escolha produto, embalagem, quantidade, unidade, origem, destino e datas usando o cenário fornecido pelo pesquisador. Confira as mensagens dos campos obrigatórios.', 'operation'],
  ['11. Nova demanda — Condições comerciais', 'Continue para as condições comerciais. Observe modelo de cotação, base de preço, prazo para propostas e condição de pagamento. Volte à etapa anterior e confira se suas informações foram preservadas.', 'commercial'],
  ['12. Nova demanda — Transportadoras', 'Selecione apenas transportadoras demonstrativas. Use a busca e observe a quantidade selecionada. Empresas reais e operações operacionais não fazem parte desta avaliação.', 'carriers'],
  ['13. Revisão antes da publicação', 'Confira o resumo da cotação ao lado da seleção de transportadoras e abra “Revisar e publicar” para inspecionar a confirmação. Volte para corrigir dados ou salve como rascunho. Publique somente se o pesquisador tiver reservado esse cenário no ambiente demonstrativo. A imagem ilustra o resumo anterior à confirmação.', 'carriers'],
  ['14. Contexto do usuário e da empresa', 'Identifique no cabeçalho e na barra lateral o usuário, o perfil Embarcador, a empresa e a filial. Confira que esses dados correspondem à conta de teste. A captura mostra o contexto do usuário na tela inicial.', 'dashboard'],
  ['15. Piso Mínimo ANTT', 'Consulte o simulador com uma data coberta pela versão normativa disponível e com os parâmetros do cenário demonstrativo. Observe carga, eixos, distância rodoviária confirmada, memória de cálculo e fonte. O piso regulatório é diferente do preço de mercado; não utilize esta atividade para contratar frete real.', 'antt'],
  ['16. Acompanhamento da demanda', 'Abra uma demanda demonstrativa e localize produto, quantidade, rota, datas, status e histórico disponível. Observe como a demanda se relaciona ao Bid e às propostas.', 'demand-detail'],
  ['17. Propostas recebidas', 'Abra as propostas recebidas de um Bid demonstrativo e identifique preço, capacidade, validade e transportadora. Consulte apenas o cenário autorizado. Não selecione um vencedor nem gere contrato para operação real.', 'proposals'],
  ['18. Análise histórica e resultados retrospectivos', 'Consulte a análise histórica de fretes e, quando disponível, execute um recorte de backtest. Observe os gráficos, as métricas e as limitações. A previsão de uma nova operação permanece desativada. O piso ANTT é consultado separadamente; não há comparação automática validada de previsão operacional com piso. Os números deste print são exemplos de interface, não resultados científicos a reportar no TCC.', 'historical'],
  ['19. Chatbot PROA', 'Faça duas consultas compatíveis com os dados demonstrativos, por exemplo “Quais demandas estão abertas?” e “Quais faturas precisam de atenção?”. Reformule uma pergunta e observe a resposta ou o aviso de consulta não suportada. Considere apenas informações às quais o perfil tem acesso.', 'chat'],
  ['20. Orientações durante o uso', 'Observe os textos de apoio junto aos campos, os nomes dos passos e as orientações para voltar, continuar e revisar. A imagem repete a etapa Operação para ilustrar essas instruções; não representa uma página dedicada de Ajuda.', 'operation'],
];

const PROA_AGREEMENT = [
  '😁 Concordo Totalmente', '🙂 Concordo', '🤨 Discordo', '😒 Discordo Totalmente',
];

const PROA_PROFILE = [
  ['01. Qual sua faixa etária?', ['18 a 24 anos', '25 a 34 anos', '35 a 44 anos', '45 a 54 anos', '55 anos ou mais']],
  ['02. Com qual frequência você utiliza sistemas on-line para atividades de logística, transporte ou gestão de fretes?', ['Diariamente', 'Semanalmente', 'Mensalmente', 'Nunca utilizei']],
  ['03. Quando você utiliza ou utilizaria um sistema de gestão de fretes, qual seria o principal motivo?', ['Organização e centralização das informações', 'Praticidade e agilidade nas atividades', 'Consulta e acompanhamento de fretes', 'Apoio à análise de custos e planejamento', 'Outro']],
  ['04. Você já utilizou alguma plataforma para gestão de fretes, demandas de transporte ou carregamentos?', ['👍 Sim', '👎 Não']],
  ['05. Você já utilizou algum chatbot (assistente virtual ou robô de conversa)?', ['👍 Sim', '👎 Não']],
];

const PROA_QUESTIONS = [
  '06. O chatbot do PROA utiliza uma linguagem simples e fácil de entender durante as interações.',
  '07. As informações fornecidas pelo chatbot fazem sentido em relação às consultas sobre logística e fretes.',
  '08. O chatbot permite reformular ou complementar facilmente as perguntas quando necessário.',
  '09. Sinto que o chatbot me ajuda a compreender melhor informações operacionais e analíticas relacionadas aos fretes.',
  '10. As respostas e orientações do chatbot NÃO seguem um padrão de linguagem coerente ao longo das conversas.',
  '11. O sistema fornece feedback visual claro após realizar ações, como cadastrar informações ou salvar uma demanda.',
  '12. O sistema informa de forma clara a situação de cada demanda ou cotação de frete.',
  '13. Os nomes dos botões, menus e mensagens são claros e próximos da linguagem utilizada no contexto logístico.',
  '14. Alguns termos utilizados nas telas NÃO são claros ou NÃO são de fácil compreensão.',
  '15. O sistema permite revisar as informações de fretes, rotas, custos e transportadoras antes de publicar uma demanda.',
  '16. O sistema NÃO permite que eu desfaça facilmente ações ou retorne a etapas anteriores.',
  '17. As telas do sistema seguem um padrão visual coerente, com cores, botões e fontes semelhantes.',
  '18. Alguns ícones e botões NÃO mantêm a mesma aparência ou comportamento em todas as telas.',
  '19. O sistema apresenta avisos antes de excluir informações importantes.',
  '20. NÃO há mensagens de confirmação suficientes para evitar a realização de ações por engano.',
  '21. Consegui encontrar no menu do PROA onde consultar transportadoras, criar demandas e consultar informações de frete.',
  '22. NÃO é fácil realizar determinadas ações sem lembrar o caminho exato dentro do sistema.',
  '23. Consegui localizar a análise histórica de fretes e a consulta ao piso mínimo ANTT, entendendo que apresentam referências diferentes.',
  '24. Navegar entre a análise histórica de fretes e a consulta ao piso mínimo ANTT exigiu cliques ou passos em excesso.',
  '25. Ao abrir uma demanda, encontrei no mesmo lugar os dados do produto, da quantidade, da origem, do destino e das transportadoras.',
  '26. Em alguns momentos, senti que o PROA é MAIS COMPLICADO do que deveria ser.',
  '27. As telas do sistema são visualmente agradáveis e apresentam bom equilíbrio entre textos, informações e espaços.',
  '28. Há excesso de informações em algumas telas, DIFICULTANDO minha concentração.',
  '29. As mensagens de erro são compreensíveis e indicam claramente o que precisa ser feito para resolver o problema.',
  '30. Algumas mensagens de erro são genéricas e NÃO ajudam a entender o motivo do problema.',
  '31. O sistema oferece instruções claras sobre como cadastrar informações, criar demandas, consultar análises de fretes e utilizar o chatbot.',
  '32. SENTI FALTA de dicas ou tutoriais rápidos ao utilizar o sistema pela primeira vez.',
  '33. Consegui criar uma demanda passando pelas etapas de operação, condições comerciais e escolha de transportadoras.',
  '34. Na tela de Análise Preditiva, os gráficos e os resultados dos testes com fretes históricos foram fáceis de entender.',
];

// Motor retomável. Os limites abaixo são de trabalho por chamada, não quotas Google.
const PROA_VERSION = '2';
function chaveProa_() { return 'PROA2_' + PROA_CONFIG.formId + '_'; }
function propsProa_() { return PropertiesService.getScriptProperties(); }
function lerEstadoProa_() {
  return JSON.parse(propsProa_().getProperty(chaveProa_() + 'state') ||
    '{"phase":"scan","index":0,"scanIndex":0}');
}
function salvarEstadoProa_(state) {
  propsProa_().setProperty(chaveProa_() + 'state', JSON.stringify(state));
}
function salvarPlanoProa_(plan) {
  propsProa_().setProperty(chaveProa_() + 'plan', JSON.stringify(plan));
}
function lerPlanoProa_() {
  return JSON.parse(propsProa_().getProperty(chaveProa_() + 'plan'));
}

/** Execute uma vez. Cria uma continuação temporária, removida ao concluir. */
function completarProaForm() {
  const state = lerEstadoProa_();
  if (state.phase === 'done') { statusProaForm(); return; }
  if (PROA_CONFIG.publicUrl && !/^https:\/\//.test(PROA_CONFIG.publicUrl)) {
    throw new Error('Use uma URL pública HTTPS para o PROA.');
  }
  if (state.error) { delete state.error; salvarEstadoProa_(state); }
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'continuarProaForm')) {
    ScriptApp.newTrigger('continuarProaForm').timeBased().everyMinutes(1).create();
  }
  continuarProaForm();
}

/** Também pode ser executada manualmente para adiantar o próximo lote. */
function continuarProaForm() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { Logger.log('Lote anterior ainda ativo; aguardando a próxima chamada.'); return; }
  const state = lerEstadoProa_();
  const start = Date.now();
  try {
    if (state.phase === 'done') { pararProa_(); return; }
    if (state.error) { pararProa_(); Logger.log(state.error); return; }
    Logger.log('Retomada: ' + state.phase + ', posição ' + state.index);
    const form = FormApp.openById(PROA_CONFIG.formId);
    if (form.getResponses().length) throw new Error('O formulário possui respostas. A atualização foi interrompida para preservar a versão já aplicada.');
    if (state.phase === 'scan') {
      const items = form.getItems(); // Uma leitura da lista por lote.
      state.total = items.length;
      let processed = 0;
      while (state.scanIndex < items.length && processed < 12 && Date.now() - start < 75000) {
        const item = items[state.scanIndex];
        const descriptor = { id: item.getId(), type: String(item.getType()), title: item.getTitle() };
        // Uma propriedade por item evita o limite de tamanho de um valor do PropertiesService.
        propsProa_().setProperty(chaveProa_() + 'item_' + state.scanIndex, JSON.stringify(descriptor));
        state.scanIndex++;
        salvarEstadoProa_(state);
        processed++;
      }
      if (state.scanIndex === items.length) {
        const snapshot = [];
        for (let i = 0; i < state.total; i++) snapshot.push(JSON.parse(propsProa_().getProperty(chaveProa_() + 'item_' + i)));
        salvarPlanoProa_(planejarProa_(snapshot));
        state.phase = 'settings'; state.index = 0;
        salvarEstadoProa_(state);
        Logger.log('Estrutura conferida. Será reutilizado o backup já criado: ' + PROA_CONFIG.backupUrl);
      }
    } else {
      const plan = lerPlanoProa_();
      if (!plan) throw new Error('Plano de atualização ausente.');
      if (state.phase === 'settings') {
        const live = {};
        ['consentHeader', 'access', 'method', 'important'].forEach(key => {
          live[key] = form.getItemById(plan[key]).asSectionHeaderItem();
        });
        atualizarTextosProa_(form, live);
        state.phase = 'questions'; state.index = 0; salvarEstadoProa_(state);
      } else if (state.phase === 'questions') {
        let processed = 0;
        while (state.index < 38 && processed < 4 && Date.now() - start < 75000) {
          atualizarPerguntaProa_(form, plan, state.index + 1);
          state.index++; salvarEstadoProa_(state); processed++;
        }
        if (state.index === 38) { state.phase = 'consent'; state.index = 0; salvarEstadoProa_(state); }
      } else if (state.phase === 'consent') {
        configurarConsentimentoProa_(form, plan);
        state.phase = 'images'; state.index = 0; salvarEstadoProa_(state);
      } else if (state.phase === 'images') {
        let processed = 0;
        while (state.index < PROA_TASKS.length && processed < 2 && Date.now() - start < 75000) {
          inserirCapturaProa_(form, plan, state.index);
          state.index++; salvarEstadoProa_(state); processed++;
          Logger.log('Captura concluída: ' + state.index + '/' + PROA_TASKS.length);
        }
        if (state.index === PROA_TASKS.length) { state.phase = 'verify'; state.index = 0; salvarEstadoProa_(state); }
      } else if (state.phase === 'verify') {
        let processed = 0;
        while (state.index < PROA_TASKS.length && processed < 4 && Date.now() - start < 75000) {
          const number = String(state.index + 1).padStart(2, '0');
          const header = form.getItemById(plan.headers[state.index]);
          const image = form.getItemById(plan.images[number].id);
          if (image.getTitle() !== 'Captura PROA — ' + number || image.getIndex() !== header.getIndex() + 1) {
            throw new Error('Captura fora de posição: ' + number);
          }
          state.index++; salvarEstadoProa_(state); processed++;
        }
        if (state.index === PROA_TASKS.length) {
          state.phase = 'done'; salvarEstadoProa_(state); pararProa_();
          Logger.log('CONCLUÍDO: 20 posições de imagem e 38 perguntas numeradas processadas.');
          Logger.log('Edição: ' + form.getEditUrl());
        }
      } else throw new Error('Fase desconhecida: ' + state.phase);
    }
    statusProaForm();
  } catch (error) {
    state.error = String(error.message || error);
    salvarEstadoProa_(state);
    pararProa_();
    Logger.log('PAUSADO: ' + state.error + '. O progresso foi preservado.');
    throw error;
  } finally { lock.releaseLock(); }
}

function statusProaForm() {
  const state = lerEstadoProa_();
  Logger.log(JSON.stringify({ fase: state.phase, posicao: state.index, itensLidos: state.scanIndex,
    totalItens: state.total, erro: state.error || null }));
}
function pararProa_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'continuarProaForm')
    .forEach(t => ScriptApp.deleteTrigger(t));
}

function planejarProa_(snapshot) {
  const byType = type => snapshot.filter(item => item.type === type);
  const unique = (items, predicate, label) => {
    const found = items.filter(predicate);
    if (found.length !== 1) throw new Error('Esperado um único item para ' + label + '; encontrados: ' + found.length);
    return found[0].id;
  };
  const sections = byType('SECTION_HEADER'), choices = byType('MULTIPLE_CHOICE');
  const paragraphs = byType('PARAGRAPH_TEXT'), pages = byType('PAGE_BREAK');
  const plan = { questions: {}, headers: [], images: {} };
  PROA_TASKS.forEach(([title, , key]) => {
    const number = title.slice(0, 2);
    if (!PROA_IMAGES[key]) throw new Error('ID de imagem ausente: ' + key);
    plan.headers.push(unique(sections, item => item.title.startsWith(number + '. '), 'tela ' + number));
    const matches = byType('IMAGE').filter(item => item.title === 'Captura PROA — ' + number);
    if (matches.length > 1) throw new Error('Imagem duplicada: ' + number);
    if (matches.length) plan.images[number] = { id: matches[0].id };
  });
  for (let i = 1; i <= 38; i++) {
    const number = String(i).padStart(2, '0');
    plan.questions[number] = unique(i === 35 || i === 36 ? paragraphs : choices,
      item => item.title.startsWith(number + '. '), 'pergunta ' + number);
  }
  plan.access = unique(sections, i => i.title.startsWith('Acesso ao sistema como usuário'), 'roteiro');
  plan.consentHeader = unique(sections, i => i.title === 'Termo de consentimento livre e esclarecido', 'termo');
  plan.method = unique(sections, i => i.title.includes('RURUCAg'), 'método');
  plan.important = unique(sections, i => i.title === 'Importante', 'limites');
  plan.firstPage = unique(pages, i => i.title === 'Acesso ao sistema como usuário', 'primeira seção');
  plan.profilePage = unique(pages, i => i.title === 'Perfil do participante', 'perfil');
  [['consent', 'Consentimento para participar'], ['mode', 'Como você avaliou o PROA?']].forEach(([key, title]) => {
    const matches = choices.filter(i => i.title === title);
    if (matches.length > 1) throw new Error('Item duplicado: ' + title);
    if (matches.length) plan[key] = matches[0].id;
  });
  return plan;
}

function atualizarPerguntaProa_(form, plan, index) {
  const number = String(index).padStart(2, '0');
  const item = form.getItemById(plan.questions[number]);
  if (index <= 5) {
    const [title, values] = PROA_PROFILE[index - 1];
    item.asMultipleChoiceItem().setTitle(title).setChoiceValues(values).setRequired(false);
  } else if (index <= 34) {
    item.asMultipleChoiceItem().setTitle(PROA_QUESTIONS[index - 6]).setChoiceValues(PROA_AGREEMENT)
      .setRequired(false).setHelpText('Responda somente se puder avaliar esta afirmação a partir da atividade realizada.');
  } else if (index <= 36) item.asParagraphTextItem().setRequired(false);
  else item.asMultipleChoiceItem().setChoiceValues(['👍 Sim', '👎 Não']).setRequired(false);
}

function inserirCapturaProa_(form, plan, index) {
  const [title, help, key] = PROA_TASKS[index];
  const number = title.slice(0, 2);
  const header = form.getItemById(plan.headers[index]).asSectionHeaderItem();
  header.setTitle(title).setHelpText(help);
  let record = plan.images[number];
  if (!record) {
    const item = form.addImageItem();
    record = { id: item.getId() }; plan.images[number] = record; salvarPlanoProa_(plan);
  }
  const image = form.getItemById(record.id).asImageItem();
  image.setTitle('Captura PROA — ' + number);
  // Lê apenas o PNG deste item; não baixa 17 arquivos em toda chamada.
  if (record.appliedSource !== PROA_IMAGES[key]) {
    const file = DriveApp.getFileById(PROA_IMAGES[key]);
    if (file.getMimeType() !== 'image/png') throw new Error('Arquivo não é PNG: ' + key);
    image.setImage(file.getBlob());
    record.appliedSource = PROA_IMAGES[key]; salvarPlanoProa_(plan);
  }
  image.setHelpText(title + '. Captura documental com dados de demonstração. Os registros e valores da imagem não representam uma operação a executar nem evidência de nova validação do sistema.')
    .setWidth(PROA_CONFIG.imageWidth).setAlignment(FormApp.Alignment.CENTER);
  moverDepoisProa_(form, image, header);
}

function configurarConsentimentoProa_(form, plan) {
  const upsert = (key, title) => {
    if (!plan[key]) {
      const item = form.addMultipleChoiceItem();
      plan[key] = item.getId(); salvarPlanoProa_(plan);
    }
    return form.getItemById(plan[key]).asMultipleChoiceItem().setTitle(title);
  };
  const firstPage = form.getItemById(plan.firstPage).asPageBreakItem();
  const consent = upsert('consent', 'Consentimento para participar');
  consent.setHelpText('Escolha uma opção para continuar ou encerrar.').setRequired(true).setChoices([
    consent.createChoice('Li o termo, tenho 18 anos ou mais e concordo em participar.', firstPage),
    consent.createChoice('Não desejo participar.', FormApp.PageNavigationType.SUBMIT),
  ]);
  const from = consent.getIndex(), target = firstPage.getIndex();
  form.moveItem(from, target - (from < target ? 1 : 0));
  const mode = upsert('mode', 'Como você avaliou o PROA?');
  mode.setChoiceValues(['Utilizei o sistema demonstrativo.', 'Observei somente as imagens.', 'Utilizei o sistema demonstrativo e consultei as imagens.'])
    .setHelpText('Essa informação permite distinguir uso do sistema e inspeção visual.').setRequired(false);
  moverDepoisProa_(form, mode, form.getItemById(plan.profilePage));
}
function moverDepoisProa_(form, item, anchor) {
  const from = item.getIndex(), target = anchor.getIndex();
  form.moveItem(from, target + (from < target ? 0 : 1));
}

function atualizarTextosProa_(form, plan) {
  form.setDescription(
    'Pesquisa acadêmica — Gabriel Schroeder Alfarth | FURB — Sistemas de Informação\n' +
    'Orientadora: Prof.ª Me. Simone Erbs da Costa\n\n' +
    'O PROA é uma plataforma web para apoiar a gestão logística no agronegócio, centralizando informações de transporte, fretes, rotas, custos e fornecedores e oferecendo análise histórica, consulta ao piso mínimo ANTT e suporte conversacional.\n\n' +
    'Primeiro leia o termo e o roteiro ilustrado. Depois utilize o ambiente demonstrativo e responda à avaliação conforme sua experiência. Tempo estimado: 10 a 20 minutos, sujeito a teste piloto.\n\n' +
    'Contato: ' + PROA_CONFIG.contact
  );
  plan.consentHeader.setHelpText(
    'Você está sendo convidado(a) a participar da pesquisa de bacharelado intitulada “PROA: Sistema Web para Gestão de Logística no Agronegócio com Prospecção de Fretes Futuros e Chatbot Inteligente”.\n\n' +
    'O objetivo é desenvolver um sistema web de gestão logística no agronegócio. Os objetivos específicos são centralizar informações de fretes, rotas, custos e fornecedores; apoiar o planejamento com dados históricos e piso mínimo aplicável; oferecer suporte conversacional; e avaliar funcionalidades e usabilidade com usuários do contexto logístico.\n\n' +
    'A participação é voluntária e sem remuneração. Você pode deixar perguntas sem resposta ou interromper a atividade sem justificativa. As respostas serão utilizadas exclusivamente para fins acadêmicos, tratadas confidencialmente e apresentadas de forma agregada. Não informe nome, e-mail, documentos, senhas nem dados comerciais sigilosos nos campos de resposta.\n\n' +
    'As atividades envolvem navegação em ambiente demonstrativo e preenchimento de questionário; podem ocorrer dúvidas, cansaço ou desconforto, e você pode fazer uma pausa ou encerrar. Dúvidas: ' + PROA_CONFIG.contact + '.\n\n' +
    'Este roteiro é destinado a pessoas com 18 anos ou mais. Se não concordar em participar, selecione “Não desejo participar”. O questionário será encerrado sem as etapas de avaliação; essa escolha pode ficar registrada no formulário.'
  );
  const access = PROA_CONFIG.publicUrl ? 'Link público do PROA: ' + PROA_CONFIG.publicUrl + '\n' :
    'O PROA ainda não tem endereço público disponibilizado para esta avaliação. Aguarde o pesquisador enviar o link antes de iniciar as tarefas.\n';
  plan.access.setHelpText(access +
    'As credenciais demonstrativas serão fornecidas separadamente pelo pesquisador. Se precisar do acesso, contate ' + PROA_CONFIG.contact + '.\n\n' +
    'Use o perfil Embarcador, empresa/filial e registros de teste indicados. Não altere operações reais. As imagens ilustram a aplicação com dados demonstrativos e podem diferir da versão disponibilizada. Avalie as tarefas que realizou; uma inspeção apenas de imagens não comprova a execução de uma tarefa.\n\n' +
    'Ações de primeiro acesso e redefinição só devem ser executadas em conta individual autorizada. Na demanda, salve o cenário como rascunho; a publicação só integra a tarefa quando o pesquisador reservar um cenário demonstrativo para isso.');
  plan.method.setHelpText('Para cada afirmação, escolha uma única alternativa. A sequência das quatro opções é fixa. Deixe sem resposta as afirmações sobre tarefas não realizadas ou que você não consegue avaliar. Considere sua experiência, inclusive quando discordar das afirmações.');
  plan.important.setHelpText('A análise disponível é histórica/retrospectiva. Não há previsão operacional habilitada nem comparação automática validada com o piso ANTT para uma nova operação. As questões 23 e 24 avaliam localizar e navegar entre essas referências separadas. Se utilizou apenas imagens, informe isso no perfil e não avalie tarefas como se as tivesse executado.');
  form.setConfirmationMessage('Obrigado. Caso tenha participado, suas respostas serão utilizadas exclusivamente para fins acadêmicos, de forma agregada. Se optou por não participar, nenhuma etapa de avaliação era necessária.');
  form.setCollectEmail(false).setPublishingSummary(false).setShuffleQuestions(false).setProgressBar(true);
}
