const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const parts=['function admUtcDate(s)','function isOk(s)','function paymentMsk(value)'];
const scope={};
vm.runInNewContext([
 html.slice(html.indexOf(parts[0]),html.indexOf('/* v113:',html.indexOf(parts[0]))),
 html.slice(html.indexOf(parts[1]),html.indexOf('/* ── Load ── */',html.indexOf(parts[1]))),
 html.slice(html.indexOf(parts[2]),html.indexOf('function drawChart()'))
].join('\n'),scope);
const at=new Date('2026-12-16T20:59:00+03:00');
const pay=(payment_date,actual_amount,status='success')=>({payment_date,actual_amount,status});
const report=(p,period='quarter',end=at)=>scope.revenueSeries(p,period,end);
test('rolling window distinguishes the included part from the whole first month',()=>{
 const rows=[pay('2026-09-01T04:00:00','10.20'),pay('2026-09-16T17:58:59.999','1'),
  pay('2026-09-16T17:59:00','30.40'),pay('2026-09-30T21:00:00','40.20','auto_payment'),
  pay('2026-12-16T17:59:00Z','1.10','1'),pay('2026-12-16T17:59:01Z',334),pay('2026-10-12T10:00:00',999,'failed')];
 const q=report(rows),year=report(rows,'year');
 assert.equal(q.count,3);assert.equal(q.total,71.70);
 assert.equal(q.bars[0].value,30.4);assert.match(q.bars[0].title,/16 сен, 20:59 МСК/);
 assert.match(q.bars[0].label,/16–30 сен/);assert.match(q.bars[0].comparison,/Весь сентябрь.*41,6/);
 assert.equal(q.bars.at(-1).label,'1–16 дек');
 assert.equal(year.bars[0].value,41.6);assert.equal(year.bars[1].value,q.bars[1].value);
 assert.equal(year.bars[0].comparison,'');
});
test('UTC, naive API timestamps and explicit offsets use the same Moscow day across months and years',()=>{
 const r=report([pay('2026-12-31T20:59:59.999999','0.01'),pay('2026-12-31T21:00:00','0.1'),
  pay('2027-01-01T00:00:00+03:00','0.2'),pay('2026-12-31T21:00:00Z','0.3')],'month',new Date('2027-01-02T00:00Z'));
 assert.equal(r.bars.length,2);assert.equal(r.bars[0].label,'31 дек');
 assert.equal(r.bars[1].label,'1 янв');assert.equal(r.bars[1].value,.6);assert.equal(r.total,.61);
 assert.match(scope.paymentDateLabel('2026-12-31T21:00:00'),/01 янв/);
});
test('month ends clamp to February instead of spilling into March',()=>{
 for(const [p,end,want] of [['quarter','2024-05-31','2024-02-29'],['quarter','2025-05-31','2025-02-28'],['year','2024-02-29','2023-02-28']]){
  assert.equal(scope.revenuePeriodStart(p,new Date(end+'T10:00Z')).toISOString().slice(0,10),want);
 }
});
test('all-time has no invented start, failed payments and missing dates never produce bars',()=>{
 assert.equal(report([pay('2019-10-01',23)],'all').total,23);
 for(const p of ['month','quarter','year','all']){
  const r=report([pay(null,90),pay('bad',100),pay('2026-12-04',900,'error')],p);
  assert.equal(r.count,0);assert.equal(r.total,0);assert.equal(r.bars.length,0);
 }
});
