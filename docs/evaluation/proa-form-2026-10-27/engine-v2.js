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
