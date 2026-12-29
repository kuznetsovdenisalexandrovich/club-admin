const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
function section(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  assert.ok(a >= 0 && b > a, start);
  return html.slice(a, b);
}
const metrics = section('function metricDay(', 'async function loadMetrics(')
  + section('function metricBucket(', 'function barChart(');
test('Дни отчёта являются календарными датами, включая 29 февраля', () => {
  const valid = vm.runInNewContext(metrics + 'metricDay');
  assert.equal(valid('2024-02-29'), true);
  for (const bad of [null, '2026-02-29', '2026-11-31', '2026-13-01', '2026-01-01T00:00:00Z'])
    assert.equal(valid(bad), false);
});
test('Одна и та же неделя в Москве и Нью-Йорке, включая смену года и переход часов', () => {
  const previous = process.env.TZ;
  try {
    for (const zone of ['Europe/Moscow', 'America/New_York']) {
      process.env.TZ = zone;
      const {metricBucket, groupBy} = vm.runInNewContext(metrics + '({metricBucket, groupBy})', {metricGrain:'week'});
      assert.equal(metricBucket('2026-12-21'), '2026-12-21');
      assert.equal(metricBucket('2026-11-01'), '2026-10-26');
      const counts = groupBy(['2026-12-27','2026-12-28','2027-01-03','2027-01-04'].map(день => ({день, n:1})), 'n');
      assert.deepEqual({...counts}, {'2026-12-21':1,'2026-12-28':2,'2027-01-04':1});
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
test('Поздний ответ и поздняя ошибка не меняют выбранный отчёт', async () => {
  const box = {dataset:{}, replaceChildren(){}}, requests = [];
  const read = vm.runInNewContext(section('function repStart(', 'let regReportReturn=') + 'repRead', {
    repEl:()=>box, repText:()=>'', rewardButton:()=>{throw Error('unexpected retry')},
    agRead:()=>new Promise((resolve,reject)=>requests.push({resolve,reject}))
  });
  const results = [];
  const pending = ['old','failed','new'].map(k => read('report', k, (_, value)=>results.push(value)));
  requests[2].resolve('new');
  requests[1].reject(Error('timeout'));
  requests[0].resolve('old');
  await Promise.all(pending);
  assert.deepEqual(results, ['new']);
});
