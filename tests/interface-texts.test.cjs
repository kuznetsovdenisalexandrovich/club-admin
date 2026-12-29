const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const ctx = vm.createContext({ agRequire: assert.ok, agObject: v => v && typeof v === 'object' && !Array.isArray(v) });
for (const [from, to] of [
  ['function txRegistry(', 'let txSession='],
  ['function txValidRow(', 'async function txRead('],
  ['function txSame(', 'function txBusy('],
  ['function txHasSpin(', 'function spinText(']
]) {
  const start = html.indexOf(from), end = html.indexOf(to, start);
  assert.ok(start > 0 && end > start);
  vm.runInContext(html.slice(start, end), ctx);
}

const row = { key: 'name', base_text: 'Привет', text: 'Добрый день', important: true, category: 'Тест',
  label: 'Пример', place: 'Главная', approved: false, changed_in_code: true, spintax: false };

test('Реестр читает комментарии, строки с кавычками и старые подписи без изменения формата синхронизации', () => {
  const labels = new Map();
  const data = ctx.txRegistry("const APP_TEXTS = { /* карточка */ 'a': { l:'Имя', t:'Он сказал \"да\"\\nIt\\'s', i:true,}, // ещё\n" +
    '"b": {"t":"{а|б}","w":"Меню"}, "c":"Название",};', labels);
  assert.equal(data.length, 3);
  assert.equal(data[0].base_text, 'Он сказал "да"\nIt\'s');
  assert.equal(data[0].important, true);
  assert.equal(data[1].spintax, true);
  assert.equal(data[2].base_text, '');
  assert.equal(labels.get('c'), 'Название');
});

test('Реестр отклоняет выражения, обрыв и пустой ответ', () => {
  for (const source of ["'name': { t: getText() }", "'name': { t: 'a' + 'b' }", "'name': { t: 17 }", '', "'name': { t:'a' "]) {
    assert.throws(() => ctx.txRegistry('const APP_TEXTS = {' + source + '};'));
  }
  assert.throws(() => ctx.txRegistry('нет реестра'));
});

test('Счётчики списка сверяются с записями, дубли ключа не принимаются', () => {
  const data = ctx.txCounts([row]);
  assert.equal(ctx.txCheck(data).changed, 1);
  assert.throws(() => ctx.txCheck({ ...data, pending: 0 }));
  assert.throws(() => ctx.txCheck(ctx.txCounts([row, row])));
  assert.throws(() => ctx.txCheck(ctx.txCounts([{ ...row, approved: true }])));
  assert.equal(ctx.txCheck(ctx.txCounts([])).total, 0);
});

test('Сравнение учитывает ревизию исходника, замену и просмотр', () => {
  assert.ok(ctx.txSame(row, { ...row }));
  for (const patch of [{ text: 'Новый' }, { base_text: 'Другой' }, { approved: true }, { changed_in_code: false }, { key: 'other' }]) {
    assert.equal(ctx.txSame(row, { ...row, ...patch }), false);
  }
});

test('Возврат исходника оставляет статус просмотра без изменений', () => {
  const restored = { ...row, text: '' };
  assert.ok(ctx.txApplied(restored, row, 'черновик', true));
  assert.equal(ctx.txApplied({ ...restored, approved: true, changed_in_code: false }, row, '', true), false);
  assert.equal(ctx.txApplied(restored, row, '', false), false);
});

test('Подтверждение исходного текста не закрепляет копию и проверяет нужный ключ', () => {
  const ack = { ...row, approved: true, changed_in_code: false, text: '' };
  assert.ok(ctx.txApplied(ack, row, '  Привет ', false));
  assert.equal(ctx.txApplied({ ...ack, key: 'other' }, row, 'Привет', false), false);
  assert.equal(ctx.txApplied({}, row, 'Привет', false), false);
  assert.equal(ctx.txApplied(ack, row, 'Вечер', false), false);
  assert.ok(ctx.txApplied({ ...ack, text: 'Вечер' }, row, ' Вечер ', false));
});

test('Предпросмотр сохраняет подстановки приложения и считает вложенные варианты', () => {
  const text = '{Привет|{Добрый день|Здравствуй}}, {name}! {Раз|Два}';
  assert.equal(ctx.spinCount(text), 6);
  assert.match(ctx.spinOnce(text), /^(Привет|Добрый день|Здравствуй), \{name\}! (Раз|Два)$/);
  assert.equal(ctx.spinOnce('Осталось {n}'), 'Осталось {n}');
  assert.equal(ctx.txHasSpin('{name} {a|b'), false);
  assert.equal(ctx.spinCount('{а|б}'.repeat(54)), null);
  assert.equal(ctx.spinCount('{а|б'), null);
});
