const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function source(name){
  const n=html.indexOf('function '+name+'(');
  assert.ok(n>0,name);
  return html.slice(html.slice(n-6,n)==='async '?n-6:n,html.indexOf('\n}',n)+2);
}
function setup(names,values={}){
  const ctx={API:'https://test.invalid',ADMIN_TOKEN:'test',...values};
  vm.runInNewContext(names.map(source).join('\n'),ctx);
  return ctx;
}
test('Reward prices and level thresholds are not rounded or truncated',()=>{
  const {rewardInteger}=setup(['rewardInteger']);
  for(const s of ['','-1','1.5','2e3','1,5','2147483648'])assert.equal(rewardInteger(s,0),null);
  assert.equal(rewardInteger('0',1),null);
  assert.equal(rewardInteger('0',0),0);
  assert.equal(rewardInteger('2150',1),2150);
});
test('A malformed catalogue cannot replace a known collection with empty choices',async()=>{
  const old=[{key:'lesson'}];
  const ctx=setup(['loadRewardCatalog','rewardSignal'],{rewardCatalogSeq:0,rewardCatalogRows:old,admJson:async()=>({})});
  await assert.rejects(ctx.loadRewardCatalog());
  assert.equal(ctx.rewardCatalogRows,old);
});
test('A late catalogue read cannot overwrite the more recent result',async()=>{
  let complete;
  const ctx=setup(['loadRewardCatalog','rewardSignal'],{rewardCatalogSeq:0,admJson:()=>new Promise(r=>complete=r)});
  const first=ctx.loadRewardCatalog(),older=complete;
  const second=ctx.loadRewardCatalog();
  complete([{key:'month',title:'Месяц',cost:900}]);await second;
  older([]);await first;
  assert.equal(ctx.rewardCatalogRows[0].key,'month');
});
test('Missing badges and card rewards retain their selected keys',()=>{
  const ctx=setup(['badgeOptions','rewardSelect'],{levelsPanel:{badges:[]},rewardCatalogRows:[],
    rewardOption:(key,title,value)=>key===value?'selected='+key:''});
  assert.match(ctx.badgeOptions('star'),/selected=star/);
  assert.match(ctx.rewardSelect('lesson',0),/selected=lesson/);
});
test('A level with a missing reward cannot silently drop the original reference',async()=>{
  const calls=[];
  const ctx=setup(['saveLevelAccordion'],{
    levelsPanel:{ready:true,rows:[]},levelExpanded:3,levelConfigRows:[{level:3}],
    levelValues:()=>({points_required:1500,reward_keys:['lesson']}),
    rewardStatus:(p,s)=>calls.push(s),rewardCommit:()=>assert.fail('unexpected save')
  });
  await ctx.saveLevelAccordion(3);
  assert.match(calls[0],/нет в каталоге/);
  ctx.levelsPanel.ready=false;await ctx.saveLevelAccordion(3);
  assert.equal(calls.length,1);
});
test('Marking an award is explicit and single-flight even when the response is late',async()=>{
  const btn={},row={querySelector:s=>s==='button'?btn:{innerText:'Заявка 301'}};
  let release,writes=0,loads=0;
  const ctx=setup(['resolveReward'],{
    document:{getElementById:()=>row,querySelector:()=>btn,body:{}},
    rewardClosing:new Set(),rewardWrite:()=>new Promise(r=>{writes++;release=r}),
    loadRewardRequests:()=>{loads++},confirm:()=>false
  });
  await ctx.resolveReward(301);assert.equal(writes,0);
  ctx.confirm=()=>true;
  const pending=ctx.resolveReward(301);await ctx.resolveReward(301);
  assert.equal(writes,1);assert.equal(btn.disabled,true);
  release();await pending;assert.equal(btn.disabled,false);assert.equal(loads,1);
});
test('A write needs the explicit server receipt before showing success',async()=>{
  const ctx=setup(['rewardWrite','rewardSignal'],{admJson:async()=>({})});
  await assert.rejects(ctx.rewardWrite('/levels/3'));
  ctx.admJson=async()=>({status:'ok'});
  await ctx.rewardWrite('/levels/3');
});

const groupSearch=['bulkTarget','bulkMatches','memberDisplayName','memberContact',
  'memberLookupRows','memberLookupKey','admTgNick'];
const first={id:1,name:'Ирина',username:'irina_one',telegram_id:5234,phone:'+7 (999) 000-00-01'};
const second={id:2,name:'Ирина',vk_id:7001,telegram_id:-1008};
const alias={id:3,name:'Ирина',username:'also_irina',telegram_id:1234,linked_accounts:{owner_user_id:1}};

test('Bulk grants distinguish namesakes, VK cards and formatted contacts',()=>{
  const {bulkMatches}=setup(groupSearch);
  const people=[first,second,alias];
  const rows=bulkMatches(people,'ирина',[]);
  assert.equal(rows.length,2);
  assert.match(rows[0].detail,/@irina_one · №1/);
  assert.match(rows[1].detail,/№2/);
  assert.equal(rows[1].telegram_id,-1008);
  for(const key of ['@irina_one','№1','9990000001','tg://user?id=5234']){
    assert.equal(bulkMatches(people,key,[])[0].user_id,1);
  }
});
test('A linked account resolves to the same visible recipient or is excluded',()=>{
  const {bulkMatches}=setup(groupSearch);
  const r=bulkMatches([first,alias],'@also_irina',[]);
  assert.equal(r[0].telegram_id,first.telegram_id);
  assert.match(r[0].detail,/№1 .*№3/);
  assert.equal(bulkMatches([first,alias],'@also_irina',r).length,0);
  assert.equal(bulkMatches([alias],'@also_irina',[]).length,0);
});
test('A duplicate or unusable delivery identifier cannot add a recipient',()=>{
  const {bulkMatches}=setup(groupSearch);
  const people=[first,...[0,null,'',1.2,Number.MAX_SAFE_INTEGER+1,5234].map((t,i)=>({...first,id:20+i,telegram_id:t}))];
  assert.equal(bulkMatches(people,'Ирина',[]).length,1);
});
test('Bulk grant rejects missing, relinked and reassigned cards',()=>{
  const {bulkStillCurrent,bulkTarget}=setup(['bulkStillCurrent',...groupSearch]);
  const selected=[bulkTarget(first)];
  assert.equal(bulkStillCurrent([first],selected),true);
  for(const rows of [[],[second],[{...first,telegram_id:4234}],[{...first,linked_accounts:{owner_user_id:5}}]]){
    assert.equal(bulkStillCurrent(rows,selected),false);
  }
});
const body={telegram_ids:[5234,-1008,1234],amount:500,notify:true};
const receipt={status:'ok',granted_to:[5234],repeat:[-1008],not_found:[1234],messages:{5234:{sent:false}}};
test('Grant, delivery, repeat and missing card are independent outcomes',()=>{
  const {bulkResult}=setup(['bulkResult']);
  const result=bulkResult(receipt,body);
  assert.match(result.get(5234),/Начислено 500.*не отправлено/);
  assert.match(result.get(-1008),/ранее/);
  assert.match(result.get(1234),/Не начислено/);
  assert.doesNotMatch(bulkResult(receipt,{...body,notify:false}).get(5234),/сообщение/);
  assert.match(bulkResult({...receipt,messages:{}},body).get(5234),/не подтверждена/);
});
test('A partial, duplicate or unrelated receipt cannot prove a successful grant',()=>{
  const {bulkResult}=setup(['bulkResult']);
  for(const patch of [{status:'error'},{not_found:[]},{granted_to:[5234,5234]},{repeat:[5234]},{repeat:[999]},{repeat:null}]){
    assert.equal(bulkResult({...receipt,...patch},body),null);
  }
});
