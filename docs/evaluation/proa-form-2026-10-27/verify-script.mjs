// Local contract checks. These do not execute or certify the Google service.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./CompletarProaForm.gs', import.meta.url), 'utf8');
new vm.Script(source);
const types = Object.fromEntries(['SECTION_HEADER', 'MULTIPLE_CHOICE', 'PARAGRAPH_TEXT', 'PAGE_BREAK', 'IMAGE'].map(t => [t, t]));

function environment() {
  let nextId = 0;
  const properties = new Map();
  const triggers = [];
  const state = { items: [], responses: [], backups: 0, failImage: false };
  class Item {
    constructor(type, title = '') { this.type = type; this.title = title; this.id = ++nextId; }
    getTitle() { return this.title; }
    getId() { return this.id; }
    getType() { return this.type; }
    getIndex() { return state.items.indexOf(this); }
    setTitle(v) { this.title = v; return this; }
    setHelpText(v) { this.help = v; return this; }
    setRequired(v) { this.required = v; return this; }
    setChoiceValues(v) { this.values = [...v]; return this; }
    setChoices(v) { this.choices = v; return this; }
    createChoice(value, target) { return { value, target: target instanceof Item ? target.id : target }; }
    setImage(v) { this.blob = v; if (state.failUploadOnce) { state.failUploadOnce = false; throw new Error('interrupted upload'); } return this; }
    setWidth(v) { this.width = v; return this; }
    setAlignment(v) { this.alignment = v; return this; }
    asSectionHeaderItem() { assert.equal(this.type, types.SECTION_HEADER); return this; }
    asMultipleChoiceItem() { assert.equal(this.type, types.MULTIPLE_CHOICE); return this; }
    asParagraphTextItem() { assert.equal(this.type, types.PARAGRAPH_TEXT); return this; }
    asPageBreakItem() { assert.equal(this.type, types.PAGE_BREAK); return this; }
    asImageItem() { assert.equal(this.type, types.IMAGE); return this; }
  }
  const append = (type, title) => { const item = new Item(type, title); state.items.push(item); return item; };
  const form = {
    getItems: type => state.items.filter(x => !type || x.type === type),
    getResponses: () => state.responses,
    getItemById: id => { const item=state.items.find(i=>i.id===id); assert.ok(item, 'cached ID exists'); return item; },
    addImageItem: () => append(types.IMAGE),
    addMultipleChoiceItem: () => append(types.MULTIPLE_CHOICE),
    moveItem(from, to) {
      assert.ok(from >= 0 && from < state.items.length);
      assert.ok(to >= 0 && to < state.items.length);
      const [item] = state.items.splice(from, 1); state.items.splice(to, 0, item); return item;
    },
    getEditUrl: () => 'https://example.test/edit',
    getPublishedUrl: () => 'https://example.test/view',
  };
  for (const method of ['setDescription', 'setConfirmationMessage', 'setCollectEmail', 'setPublishingSummary', 'setShuffleQuestions', 'setProgressBar']) {
    form[method] = v => { state[method] = v; return form; };
  }
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => properties.get(key) ?? null,
      setProperty: (key,value) => { assert.ok(Buffer.byteLength(value) <= 9*1024, 'property size'); properties.set(key,value); },
    }) },
    ScriptApp: {
      getProjectTriggers: () => [...triggers],
      deleteTrigger: trigger => { triggers.splice(triggers.indexOf(trigger),1); },
      newTrigger: handler => {
        const builder = { timeBased: () => builder, everyMinutes: value => { assert.equal(value,1); return builder; },
          create: () => { const trigger={getHandlerFunction:()=>handler}; triggers.push(trigger); return trigger; } };
        return builder;
      },
    },
    FormApp: { ItemType: types, Alignment: { CENTER: 'CENTER' }, PageNavigationType: { SUBMIT: 'SUBMIT' }, openById: () => form },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Logger: { log() {} },
    DriveApp: { getFileById(id) {
      if (state.failImage && id !== '1yrN5JIchuh9tNJifuuedJYpgwRqwDuFrl4DAFkUszwk') throw new Error('missing image');
      return { getMimeType: () => 'image/png', getBlob: () => id,
        makeCopy: () => { state.backups++; return { getUrl: () => 'https://example.test/backup' }; } };
    } },
  });
  vm.runInContext(source, context);
  const tasks = vm.runInContext('PROA_TASKS', context);
  append(types.SECTION_HEADER, 'Termo de consentimento livre e esclarecido');
  const firstPage = append(types.PAGE_BREAK, 'Acesso ao sistema como usuário');
  append(types.SECTION_HEADER, 'Acesso ao sistema como usuário — roteiro ilustrado');
  tasks.forEach(([, ,], i) => append(types.SECTION_HEADER, String(i + 1).padStart(2, '0') + '. Tela original'));
  append(types.SECTION_HEADER, 'Importante');
  append(types.PAGE_BREAK, 'Perfil do participante');
  for (let i = 1; i <= 5; i++) append(types.MULTIPLE_CHOICE, String(i).padStart(2, '0') + '. Perfil original');
  append(types.PAGE_BREAK, 'Avaliação de usabilidade e comunicabilidade do PROA');
  append(types.SECTION_HEADER, 'Método RURUCAg');
  for (let i = 6; i <= 34; i++) append(types.MULTIPLE_CHOICE, String(i).padStart(2, '0') + '. Afirmação original');
  append(types.PAGE_BREAK, 'Avaliação final');
  append(types.PARAGRAPH_TEXT, '35. O que você mais gostou ao utilizar o PROA?');
  append(types.PARAGRAPH_TEXT, '36. O que você menos gostou ao utilizar o PROA?');
  append(types.MULTIPLE_CHOICE, '37. Você usaria o PROA novamente?');
  append(types.MULTIPLE_CHOICE, '38. Você recomendaria o PROA para outra pessoa?');
  const progress = () => vm.runInContext('lerEstadoProa_()', context);
  const step = () => vm.runInContext('continuarProaForm()', context);
  const start = () => vm.runInContext('completarProaForm()', context);
  const run = () => { start(); let count=0; while(progress().phase !== 'done') { assert.ok(++count<100); step(); } };
  return { context,state,form,firstPage,run,start,step,progress,triggers,snapshot:()=>JSON.stringify(state.items) };
}

const normal = environment();
normal.run();
assert.equal(normal.form.getItems(types.IMAGE).length,20);
assert.equal(normal.form.getItems(types.MULTIPLE_CHOICE).length,38);
assert.equal(normal.form.getItems(types.PARAGRAPH_TEXT).length,2);
assert.equal(normal.state.setCollectEmail,false);
assert.equal(normal.state.setPublishingSummary,false);
assert.equal(normal.state.backups,0,'Reutiliza backup existente.');
assert.equal(normal.triggers.length,0,'Remove continuação após concluir.');
const consent=normal.state.items.find(i=>i.title==='Consentimento para participar');
assert.equal(consent.getIndex(),normal.firstPage.getIndex()-1);
assert.equal(consent.choices[0].target,normal.firstPage.id);
assert.equal(consent.choices[1].target,'SUBMIT');
assert.deepEqual(normal.state.items.filter(i=>i.required).map(i=>i.title),['Consentimento para participar']);
for(let i=6;i<=34;i++){
 const item=normal.state.items.find(x=>x.type===types.MULTIPLE_CHOICE&&x.title.startsWith(String(i).padStart(2,'0')+'. '));
 assert.deepEqual(item.values,['😁 Concordo Totalmente','🙂 Concordo','🤨 Discordo','😒 Discordo Totalmente']);
}
const once=normal.snapshot();normal.run();assert.equal(normal.snapshot(),once);

for(const scenario of ['responses','missing-header','ambiguous-header']){
 const test=environment();
 if(scenario==='responses')test.state.responses.push({});
 if(scenario==='missing-header')test.state.items.splice(test.state.items.findIndex(i=>i.title==='20. Tela original'),1);
 if(scenario==='ambiguous-header')test.state.items.find(i=>i.title==='20. Tela original').title='01. Tela duplicada';
 const before=test.snapshot();assert.throws(test.run);assert.equal(test.snapshot(),before);
 assert.equal(test.triggers.length,0);assert.ok(test.progress().error);
}

const interrupted=environment();
interrupted.start();
while(interrupted.progress().phase!=='images')interrupted.step();
interrupted.state.failUploadOnce=true;
assert.throws(interrupted.step,/interrupted upload/);
assert.equal(interrupted.form.getItems(types.IMAGE).length,1);
assert.equal(interrupted.progress().index,0);
assert.equal(interrupted.triggers.length,0);
interrupted.run();
assert.equal(interrupted.form.getItems(types.IMAGE).length,20,'Retoma upload sem duplicação.');
assert.equal(interrupted.progress().phase,'done');

const missing=environment();missing.state.failImage=true;
assert.throws(missing.run,/missing image/);
assert.equal(missing.progress().phase,'images');
missing.state.failImage=false;missing.run();assert.equal(missing.form.getItems(types.IMAGE).length,20);

// A execução V1 pode ter deixado uma imagem identificada, ainda sem conteúdo.
const partial=environment();partial.form.addImageItem().setTitle('Captura PROA — 01');partial.run();
assert.equal(partial.form.getItems(types.IMAGE).length,20);
assert.equal(partial.progress().phase,'done');
console.log('V2 checks passed: resumable batches, consent routes, fixed scale, bounded properties, completed rerun, partial V1 migration, interrupted upload retry, inaccessible image recovery, response/structure guards and trigger cleanup.');
