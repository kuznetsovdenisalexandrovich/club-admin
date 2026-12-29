const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const ctx = vm.createContext({ agRequire: assert.ok });
for (const [from, to] of [
  ['const hdFind=', 'async function hdRead('],
  ['function hdInitial(', 'function hdField('],
  ['function hdKey(', 'async function hdWrite('],
  ['function helpFormat(type)', 'function textsCategories(']
]) {
  const start = html.indexOf(from), end = html.indexOf(to, start);
  assert.ok(start > 0 && end > start);
  vm.runInContext(html.slice(start, end), ctx);
}

const data = () => ({
  sections: [{ key: 'main', label: 'Начало', order: 0 }, { key: 'empty', label: 'Пусто', order: 1 }],
  articles: ['one', 'two'].map(key => ({
    key, section_key: 'main', section_label: 'Начало', title: 'Как открыть "План"', body: 'Текст\r\nСправки', article_order: 0
  }))
});

test('Справка — неполный ответ и повтор ключа не означают пустой справочник', () => {
  const d = data();
  assert.equal(ctx.hdCheck(d), d);
  assert.throws(() => ctx.hdCheck({}));
  assert.throws(() => ctx.hdCheck({ sections: [] }));
  assert.throws(() => ctx.hdCheck({ ...d, sections: d.sections.concat(d.sections[0]) }));
  assert.throws(() => ctx.hdCheck({ ...d, articles: d.articles.concat(d.articles[0]) }));
  assert.equal(ctx.hdCheck({ sections: [], articles: [] }).articles.length, 0);
});

test('Справка — статья с отсутствующим разделом остаётся доступной', () => {
  const d = data();
  d.sections = [];
  assert.equal(ctx.hdCheck(d).articles.length, 2);
});

test('Справка — название раздела не попадает в черновик переноса', () => {
  const a = data().articles[0];
  const draft = ctx.hdInitial(a);
  assert.equal(draft.section_key, 'main');
  assert.equal(draft.section_label, '');
  assert.equal(draft.title, a.title);
  assert.equal(draft.body, 'Текст\nСправки');
  assert.equal(ctx.hdInitial(null).key, '');
});

test('Справка — порядок статьи нельзя округлять или подменять нулём', () => {
  for (const bad of ['', ' ', '2.7', '1e3', '2147483648', '-2147483649']) assert.equal(ctx.hdOrder(bad), null);
  for (const ok of ['0', '-1', '2147483647', '-2147483648']) assert.equal(ctx.hdOrder(ok), Number(ok));
});

test('Справка — ключи для создания ограничены длиной поля и форматом редактора', () => {
  assert.ok(ctx.hdKey('faq-555'));
  assert.ok(ctx.hdKey('a'.repeat(60)));
  for (const bad of ['', 'faq page', 'a'.repeat(61), 'часть']) assert.equal(ctx.hdKey(bad), false);
});

test('Справка — удаление раздела требует того же состава и тех же версий статей', () => {
  const base = data();
  for (const edit of [
    d => d.articles.pop(),
    d => d.articles.push({ ...d.articles[0], key: 'three' }),
    d => { d.articles[0].key = 'new'; },
    d => { d.articles[0].body = 'Изменено'; },
    d => { d.articles[0].section_key = 'empty'; },
    d => { d.sections[0].label = 'Другое'; }
  ]) {
    const next = data();
    edit(next);
    assert.equal(ctx.hdSameGroup(next, base, 'main'), false);
  }
  const next = data();
  next.articles.reverse();
  assert.ok(ctx.hdSameGroup(next, base, 'main'));
  assert.ok(ctx.hdSameGroup(next, base, 'empty'));
});

test('Справка — выделение до начала следующей строки не захватывает соседний пункт', () => {
  const field = { value: 'Первый\nВторой', selectionStart: 0, selectionEnd: 7, focus() {}, setSelectionRange() {} };
  ctx.document = { getElementById: () => field };
  ctx.helpFormat('list');
  assert.equal(field.value, '- Первый\nВторой');
});
