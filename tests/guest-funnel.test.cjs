const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = file => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');
const html = read('index.html');
const range = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
const context = {
  document: {addEventListener(){}},
  agRequire(value){if (!value) throw Error('invalid')},
  agObject: o => !!o && typeof o === 'object' && !Array.isArray(o),
  agId: n => Number.isSafeInteger(n) && n > 0
};
const {geMatches, geIds, geStatus, funnelCheck, funnelCatalog, funnelTime, funnelPath} = vm.runInNewContext(
  range('const repCount=', 'const repText=') + range('function geValid(', 'function geButtons(') +
  range('function geIds(', 'async function guestExperimentAdminSave(') + range('function admUtcDate(', '\n}') + '\n}\n' +
  read('funnel-report.js') + '\n({geMatches,geIds,geStatus,funnelCheck,funnelCatalog,funnelTime,funnelPath})', context);
const config = {enabled:false, pilot_ids:[1], excluded_ids:[2], revision:87};
test('Тестовый доступ виден при выключенном общем доступе', () => {
  assert.match(geStatus(config), /тестовых/);
  assert.match(geStatus({...config, pilot_ids:[]}), /для всех/);
});
test('ID нельзя превращать в другой аккаунт при разборе чисел', () => {
  for (const raw of ['1e3','1.0','0','0x10','9007199254740993','11,22,33'])
    assert.equal(geIds(raw,2), null);
  assert.deepEqual([...geIds('11, 42',2)], [11,42]);
  assert.deepEqual([...geIds('',2)], []);
});
test('Подтверждение записи требует следующей версии и совпадения обоих списков', () => {
  const saved = {...config, revision:88};
  assert.ok(geMatches(saved,config));
  for (const delta of [{revision:87},{revision:89},{enabled:true},{pilot_ids:[]},{excluded_ids:[]},{revision:null}])
    assert.equal(geMatches({...saved,...delta},config), false);
});
test('Отчёт другой ветки или периода не подменяет выбранный', () => {
  const period={start:'2026-12-01',end:'2026-12-01',content:'a'};
  const data={period,catalog:[],items:[],versions:[],notes:[]};
  funnelCheck(data,period,false);
  for (const delta of [{start:''},{end:''},{content:'b'}])
    assert.throws(()=>funnelCheck(data,{...period,...delta},false),/invalid/);
  assert.throws(()=>funnelCheck({...data,items:[{}]},period,false),/invalid/);
});
test('Время события по Москве одинаково для трёх форм UTC', () => {
  const ms = funnelTime('2026-12-15T21:16:00');
  assert.match(ms,/16.12.2026.*00:16/);
  assert.equal(ms,funnelTime('2026-12-15T21:16:00Z'));
  assert.equal(ms,funnelTime('2026-12-16T00:16:00+03:00'));
  assert.equal(funnelPath('A → B'),'Боги продаж / Моя задача');
});
test('Значение сообщения с кавычками передаётся как текст', () => {
  const id='курс "1"';
  context.Option = class {constructor(text,value){this.text=text;this.value=value}};
  const select={options:[],replaceChildren(o){this.options=[o]},add(o){this.options.push(o)}};
  funnelCatalog(select,{catalog:[{id,title:'<тест>'}],items:[]},id);
  assert.equal(select.options[1].value,id);
  assert.equal(select.value,id);
});
