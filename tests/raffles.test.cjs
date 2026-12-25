const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function source(name){
  const n=html.indexOf('function '+name+'(');
  assert.ok(n>0,name);
  return html.slice(html.slice(n-6,n)==='async '?n-6:n,html.indexOf('\n}',n)+2);
}
const names=['raffleSettings','raffleMatches','raffleDateValue','raffleUTC','raffleValid','raffleConfirmed','raffleRead','drawRaffle','deleteRaffle'];
function setup(mocks={}){
  const c=vm.createContext({RAFFLE_STATE_LABELS:{draft:1,open:1,done:1},...mocks});
  vm.runInContext(names.map(source).join('\n'),c);
  return c;
}
const row={key:'2026-11',prize:{key:'one'},title:'Ноябрь',description:'',state:'open',participants:37,register_to:'2026-12-31T21:15:12.123456',draw_at:''};
test('Raffle form uses MSK across the year boundary and preserves unchanged precision',()=>{
  const {raffleDateValue,raffleUTC}=setup();
  for(const stamp of [row.register_to,row.register_to+'Z','2027-01-01T00:15:12+03:00']){
    assert.equal(raffleDateValue(stamp),'2027-01-01T00:15');
  }
  assert.equal(raffleUTC('2027-01-01T00:15',row.register_to),row.register_to);
  assert.equal(raffleUTC('2027-01-01T00:10',''),'2026-12-31T21:10:00');
  assert.equal(raffleUTC('',row.register_to),'');
  assert.throws(()=>raffleUTC('2027-02-29T12:15',''));
});
test('Empty list is distinct from a missing response, duplicate month or incomplete row',async()=>{
  for(const response of [{},null,[{}],[row,row],[{...row,participants:null}],[{...row,state:'invalid'}]]){
    const c=setup({raffleUrl:String,rewardSignal:()=>{},admJson:async()=>response});
    await assert.rejects(c.raffleRead());
  }
  const c=setup({raffleUrl:String,rewardSignal:()=>{},admJson:async()=>[]});
  assert.equal((await c.raffleRead()).length,0);
});
test('Only a matching receipt confirms each raffle operation',()=>{
  const c=setup(),payload=c.raffleSettings(row),ok=(r,action)=>c.raffleConfirmed(r,action,payload);
  const win={...row,state:'done',winner_name:'Ирина'};
  assert.ok(ok(win,'draw'));
  for(const r of [{},row,{...row,state:'done'},{...win,key:'other'},{...win,prize:{key:'other'}}])assert.equal(ok(r,'draw'),false);
  assert.ok(ok(row,'save'));
  assert.equal(ok({...row,title:'Другой'},'save'),false);
  assert.equal(ok({},'delete'),false);
  assert.ok(ok({ok:true},'delete'));
});
test('Draw is blocked for unsaved, busy, local and missing prizes even via direct invocation',async()=>{
  for(const state of ['dirty','busy','local','missing','ok']){
    let sent=0;
    const c=setup({raffleCanEdit:()=>state!=='busy',raffleDirty:()=>state==='dirty',raffleCurrent:()=>({...row,local:state==='local'}),
      rafflePanel:{prizes:state==='missing'?[]:[row.prize]},confirm:()=>true,raffleChange:()=>sent++});
    await c.drawRaffle(row.key);
    assert.equal(sent,state==='ok'?1:0);
  }
});
test('Unsaved draft deletion stays local',async()=>{
  const draft={...row,local:true};
  const c=setup({raffleCanEdit:()=>true,raffleCurrent:()=>draft,raffleRows:[draft,row],confirm:()=>true,renderRaffles:()=>{}});
  await c.deleteRaffle(row.key);
  assert.deepEqual(c.raffleRows,[row]);
});
