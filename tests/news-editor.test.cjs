const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=html.slice(html.indexOf('let newsTargeted=[]'),html.indexOf("newsToolbar(newsEl('common-tools')"));
const initial={news_id:7,common_text:'Текст',urgent:true,targeted:[{list_id:4,text:'Клуб'}]};
const changed={common_text:'Новое',urgent:false,targeted:[]};
function editor(){
  const nodes={},notices=[],writes=[],ctx=vm.createContext({
    document:{activeElement:{},body:{},getElementById:id=>nodes[id]??={classList:{contains:()=>true}}},
    agId:n=>Number.isSafeInteger(n)&&n>0,
    agRequire:ok=>{if(!ok)throw Error('invalid')},URL,confirm:()=>true
  });
  vm.runInContext(code,ctx);
  ctx.newsMessage=text=>notices.push(text);ctx.newsLock=()=>{};
  ctx.newsFill=d=>{ctx.applied=d;vm.runInContext('newsPending=null',ctx)};
  ctx.newsRead=async path=>path==='notification-lists'?[]:{text:null};
  ctx.newsLatest=async()=>initial;ctx.agWrite=async(...args)=>{writes.push(args);return null};
  ctx.start=initial;vm.runInContext("newsReady=true;newsSaved=start;newsInitial=JSON.stringify(newsBody(start))",ctx);
  return {ctx,writes,notices,nodes};
}
test('incomplete news and invalid audiences cannot masquerade as an empty editor',()=>{
  const {ctx}=editor();
  for(const d of [{},{...changed},{...initial,urgent:'false'},{...initial,targeted:[{list_id:0,text:'x'}]}])
    assert.throws(()=>ctx.newsSnapshot(d));
  assert.equal(ctx.newsSnapshot({...changed,common_text:''}).news_id,null);
  assert.throws(()=>ctx.newsRows([{list_id:7,name:'А'},{list_id:7,name:'Б'}]));
});
test('a concurrent publication blocks overwriting, deleting and clearing urgency',async()=>{
  for(const path of ['news','news/all','news/urgent']){
    const {ctx,writes,notices}=editor();
    ctx.newsLatest=async()=>({...initial,news_id:8});
    await ctx.newsWrite(path,path==='news'?changed:null,'confirm');
    assert.equal(writes.length,0);assert.match(notices.at(-1),/изменились/);
  }
});
test('a lost publication response reconciles against the next snapshot, once',async()=>{
  const {ctx,writes}=editor();
  ctx.newsLatest=async()=>writes.length?{news_id:8,...changed}:initial;
  await Promise.all([ctx.newsWrite('news',changed,'yes'),ctx.newsWrite('news',changed,'yes')]);
  assert.equal(writes.length,1);assert.equal(ctx.applied.news_id,8);
});
test('a missing readback only allows a check and preserves the draft',async()=>{
  const {ctx,writes,notices}=editor();
  ctx.newsLatest=async()=>{if(writes.length)throw Error('offline');return initial};
  await ctx.newsWrite('news',changed,'yes');
  assert.match(notices.at(-1),/только проверит/);assert.equal(ctx.applied,undefined);
  ctx.newsLatest=async()=>({news_id:9,...changed});
  await ctx.newsWrite('news',changed,'yes');
  assert.equal(writes.length,1);assert.equal(ctx.applied.news_id,9);
});
test('deletion requires an empty latest news response and no active urgent text',async()=>{
  const {ctx,writes}=editor();
  ctx.newsLatest=async()=>writes.length?{news_id:null,common_text:'',urgent:false,targeted:[]}:initial;
  ctx.newsRead=async()=>({text:'Ранее опубликовано'});
  await ctx.newsWrite('news/all',null,'yes');
  assert.equal(ctx.applied,undefined);
  assert.equal(writes.length,1);
});
test('clearing urgency updates the checkbox without replacing the editor contents',async()=>{
  const {ctx,writes,nodes}=editor();
  ctx.newsLatest=async()=>writes.length?{...initial,urgent:false}:initial;
  await ctx.newsWrite('news/urgent',null,'yes');
  assert.equal(ctx.applied,undefined);assert.equal(nodes['news-urgent'].checked,false);
  assert.equal(vm.runInContext('newsSaved.urgent',ctx),false);
});
