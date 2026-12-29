const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=html.slice(html.indexOf('const viewLogPanel='),html.indexOf('function renderPopupPayments('));
const one={id:51,name:'Елена',telegram_id:101,state:'смотрит сейчас',created_at:'2026-12-29T12:00:00Z',expires_at:'2026-12-29T12:15:00Z',last_used_at:null,confirmed:true,revoked:false,alive:true,requests:0,blocked_writes:0};
const two={...one,id:52,telegram_id:102};
const pending={...one,id:53,state:'ждёт подтверждения',confirmed:false,alive:false};
const revoked=s=>({...s,revoked:true,alive:false,state:'остановлен'});
function setup(){
  const nodes={},notices=[],writes=[],prompts=[];
  const root={classList:{contains:()=>true},querySelector:()=>({focus(){}})};
  const panel={root,ready:true,rows:[one,two,pending],seq:0,list:{replaceChildren(){}}};
  const ctx=vm.createContext({
    document:{getElementById:id=>nodes[id]??={focus(){}}},rewardPanel:()=>panel,
    agId:n=>Number.isSafeInteger(n)&&n>0,agRequire:ok=>{if(!ok)throw Error('invalid')},
    admUtcDate:value=>Number.isNaN(Date.parse(value))?null:new Date(value),supportDate:s=>s,
    rewardControls(){},rewardStatus:(p,s)=>notices.push(s),confirm:s=>{prompts.push(s);return true},
    agWrite:async(path,method,payload)=>{writes.push(JSON.parse(JSON.stringify(payload)));return null}
  });
  vm.runInContext(code,ctx);
  ctx.showViewLog=(rows,status)=>{panel.rows=rows;notices.push(status)};
  ctx.readViewLog=async()=>panel.rows;
  return {ctx,panel,notices,writes,prompts};
}
test('view log validates identities, distinct ids and active count before enabling controls',()=>{
  const {ctx}=setup();
  const ok={sessions:[one,two,pending],alive_count:2};
  assert.equal(ctx.checkedViewLog(ok),ok.sessions);
  for(const d of [{},{...ok,alive_count:3},{sessions:[one,one],alive_count:2}])assert.throws(()=>ctx.checkedViewLog(d));
  for(const delta of [{id:0},{id:null},{id:'52'},{telegram_id:0},{requests:-1},{revoked:true},{confirmed:false},{created_at:'bad'}]){
    assert.throws(()=>ctx.checkedViewLog({sessions:[{...one,...delta}],alive_count:1}));
  }
});
test('invalid and inactive single ids never become a bulk request',async()=>{
  const {ctx,writes,prompts}=setup();
  for(const id of [null,undefined,0,false,'51',-1,53,999])await ctx.revokeView(id);
  assert.deepEqual(writes,[]);assert.deepEqual(prompts,[]);
});
test('same name with a different target cancels a stale stop, but normal traffic is allowed',async()=>{
  const {ctx,writes,notices}=setup();
  const changed={...one,telegram_id:123};
  assert.ok(ctx.viewTargetsCurrent({targets:[one]},[{...one,requests:4}]));
  ctx.readViewLog=async()=>[changed,two];
  await ctx.revokeView(51);assert.deepEqual(writes,[]);assert.match(notices.at(-1),/не отправлен/);
});
test('a lost response and repeated stop cause one write and verify the exact session',async()=>{
  const {ctx,writes,notices}=setup();
  ctx.readViewLog=async()=>[writes.length?revoked(one):one,two];
  await Promise.all([ctx.revokeView(51),ctx.revokeView(52)]);
  assert.deepEqual(writes,[{id:51}]);assert.match(notices.at(-1),/№51 остановлен/);
  assert.match(ctx.viewResult({targets:[one]},[revoked(two)]),/не подтверждена/);
});
test('failed reconciliation allows a read-only retry',async()=>{
  const {ctx,writes,panel,notices}=setup();
  ctx.readViewLog=async()=>{if(writes.length)throw Error('offline');return [one]};
  await ctx.revokeView(51);assert.ok(panel.pending);assert.equal(panel.ready,false);
  ctx.readViewLog=async()=>[revoked(one)];
  await ctx.loadViewLog();assert.equal(panel.pending,null);assert.deepEqual(writes,[{id:51}]);assert.match(notices.at(-1),/остановлен/);
});
test('global revoke checks scope, new requests and partial or missing receipts',async()=>{
  const {ctx,writes,prompts}=setup();
  ctx.readViewLog=async()=>[one,two,pending,{...pending,id:54}];
  await ctx.revokeAllViews();assert.deepEqual(writes,[]);assert.match(prompts[0],/истёкших/);
  const a={all:true,targets:[one,two,pending]},rows=a.targets.map(revoked);
  for(const receipt of [null,0,1,'3'])assert.match(ctx.viewResult({...a,receipt},rows),/не подтверждён/);
  assert.match(ctx.viewResult({...a,receipt:4},rows),/Сервер подтвердил/);
  assert.match(ctx.viewResult({...a,receipt:3},[...rows,{...one,id:70}]),/не подтверждён/);
});
