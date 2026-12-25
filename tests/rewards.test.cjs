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
