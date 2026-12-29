const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function onbxNumber(');
const end = html.indexOf('async function onbxSave(', start);
assert.ok(start > 0 && end > start);
const field = { value: '', focus() { this.focused = true; } };
const ctx = vm.createContext({
  repEl: () => field,
  agObject: v => v && typeof v === 'object' && !Array.isArray(v)
});
vm.runInContext(html.slice(start, end), ctx);
const settings = () => ({
  config: { texts: { label: 'Лето', 'nudge.btn': 'Начать', hidden: 'Сохранить' }, mode: 'new', steps: [{ k: 'a', p: 2 }, { k: 'b', p: 3 }] },
  defaults: { texts: { label: 'Год', 'nudge.btn': 'Начать' } }
});
const plain = obj => JSON.parse(JSON.stringify(obj));

test('Знакомство — при замене текстов остаются скрытые ключи и чужая правка кнопки', () => {
  const view = settings(), fresh = settings();
  fresh.config.texts['nudge.btn'] = 'Открыть "ВК"';
  const plan = ctx.onbxPrepare(view, { texts: { label: 'Зима' } }, fresh);
  assert.deepEqual(plain(plan.part), { texts: { label: 'Зима', 'nudge.btn': 'Открыть "ВК"', hidden: 'Сохранить' } });
  assert.equal(fresh.config.texts.label, 'Лето');
});

test('Знакомство — сброс удаляет переопределение, стандартные строки не фиксируются', () => {
  const plan = ctx.onbxPrepare(settings(), { texts: { label: 'Год' } }, settings());
  assert.deepEqual(plain(plan.part), { texts: { hidden: 'Сохранить' } });
  assert.equal(plan.expected.texts.label, 'Год');
});

test('Знакомство — конфликт правок одного поля или его исходного текста отменяет весь пакет', () => {
  for (const section of ['defaults', 'config']) {
    const fresh = settings();
    fresh[section].texts.label = 'Весна';
    assert.equal(ctx.onbxPrepare(settings(), { mode: 'off', texts: { label: 'Зима' } }, fresh), null);
  }
});

test('Знакомство — повтор совпадающей записи не требует отправки', () => {
  const fresh = settings();
  fresh.config.mode = 'off';
  assert.deepEqual(plain(ctx.onbxPrepare(settings(), { mode: 'off', texts: { label: 'Лето' } }, fresh)), { part: {}, expected: {} });
});

test('Знакомство — перестановка шагов значима, порядок ключей объекта не меняет результат', () => {
  const fresh = settings();
  const expected = { steps: [{ p: 2, k: 'a' }, { p: 3, k: 'b' }] };
  assert.ok(ctx.onbxMatches(fresh.config, expected));
  fresh.config.steps.reverse();
  assert.equal(ctx.onbxMatches(fresh.config, expected), false);
  assert.equal(ctx.onbxPrepare(settings(), expected, fresh), null);
  assert.ok(!ctx.onbxMatches(null, expected));
  assert.ok(!ctx.onbxMatches({}, expected));
});

test('Знакомство — числа не обрезаются и фокус возвращается к ошибке', () => {
  for (const value of ['', ' ', '1.8', '1e3', '-1', 'NaN', '9007199254740992']) {
    Object.assign(field, { value, focused: false });
    assert.throws(() => ctx.onbxNumber('amount'));
    assert.equal(field.focused, true);
  }
  field.value = '2';
  assert.throws(() => ctx.onbxNumber('switch', 0, 1));
  field.value = '0';
  assert.equal(ctx.onbxNumber('switch', 0, 1), 0);
  assert.throws(() => ctx.onbxNumber('days', 1));
});
