const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const parts=['function admUtcDate(s)','function isOk(s)','function paymentMsk(value)'];
const scope={};
vm.runInNewContext([
 html.slice(html.indexOf(parts[0]),html.indexOf('/* v113:',html.indexOf(parts[0]))),
 html.slice(html.indexOf(parts[1]),html.indexOf('/* ── Load ── */',html.indexOf(parts[1]))),
 html.slice(html.indexOf(parts[2]),html.indexOf("document.getElementById('revenue-product').addEventListener",html.indexOf(parts[2])))
].join('\n'),scope);
const at=new Date('2026-12-16T20:59:00+03:00');
const pay=(payment_date,actual_amount,status='success')=>({payment_date,actual_amount,status});
const report=(p,period='quarter',end=at)=>scope.revenueSeries(p,period,end);
test('3м starts at Moscow midnight, includes two full months and this month to now',()=>{
 const rows=[pay('2026-09-30T20:59:59.999',999),pay('2026-09-30T21:00:00','40.20','auto_payment'),
 pay('2026-10-01T04:00:00','10.20'),pay('2026-12-16T17:59:00Z','1.10','1'),
 pay('2026-12-16T17:59:01Z',334),pay('2026-11-12T10:00:00',999,'failed')];
 const q=report(rows);
 assert.equal(q.count,3);assert.equal(q.total,51.5);
 assert.deepEqual(Array.from(q.bars,b=>b.value),[50.4,0,1.1]);
 assert.deepEqual(Array.from(q.bars,b=>b.label),['окт','ноя','1–16 дек']);
 assert.match(q.label,/1 окт/);
 assert.equal(report(rows,'year').total,1050.5);
});
test('UTC, naive API timestamps and explicit offsets use the same Moscow day across months and years',()=>{
 const r=report([pay('2026-12-31T20:59:59.999999','0.01'),pay('2026-12-31T21:00:00','0.1'),
  pay('2027-01-01T00:00:00+03:00','0.2'),pay('2026-12-31T21:00:00Z','0.3')],'month',new Date('2027-01-02T00:00Z'));
 assert.equal(r.bars.length,2);assert.equal(r.bars[0].label,'31 дек');
 assert.equal(r.bars[1].label,'1 янв');assert.equal(r.bars[1].value,.6);assert.equal(r.total,.61);
 assert.match(scope.paymentDateLabel('2026-12-31T21:00:00'),/01 янв/);
});
test('calendar months and leap years',()=>{
 for(const [p,end,want] of [['quarter','2024-05-31','2024-03-01'],['quarter','2025-05-31','2025-03-01'],['year','2024-02-29','2023-02-28']]){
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
test('previous-month marker uses identical Moscow time, commission, leap days and year rollover',()=>{
 const prior=(time,rows)=>scope.priorRevenue(rows,new Date(time)).value;
 assert.equal(prior('2026-01-22T13:18:00+03:00',[
  pay('2025-11-30T20:59:59',900),pay('2025-11-30T21:00:00',1.25),pay('2025-12-22T10:18:00',2.30),
  pay('2025-12-22T10:18:01',900),pay('2025-12-21T00:00:00',900,'failed')]),3.55);
 assert.equal(prior('2024-03-31T12:00:00Z',[pay('2024-02-29T20:59:59',5),pay('2024-02-29T21:00:00',2)]),5);
 assert.equal(prior('2026-03-31T12:00:00Z',[pay('2026-02-28T20:59:59',5),pay('2026-02-28T21:00:00',2)]),5);
});
