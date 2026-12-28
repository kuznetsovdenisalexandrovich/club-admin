const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function section(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a);
  assert.ok(a>0&&b>a);
  return html.slice(a,b);
}
function setup(overrides={}){
  const ctx=vm.createContext({...overrides});
  vm.runInContext(section('function annItems(', 'async function evAnnouncementPreview(')+
    section('function chatNumber(', 'async function loadChatAdmin('),ctx);
  return ctx;
}
test('preview must cover exactly the selected channels and both bot audiences',()=>{
  const ctx=setup({targetsCache:[{active:true,id:2,method:'tg_channel'},{active:true,id:3,method:'salebot_list'}]});
  const valid=ids=>ctx.annItems({target_ids:[2,3]},ids.map(id=>({id,name:'Клуб',text:'Встреча'})));
  assert.ok(valid(['bot-vk','2','bot-tg']));
  for(const bad of [[],['2'],['2','bot-tg','bot-tg'],['3','bot-tg','bot-vk']])assert.equal(valid(bad),false);
  ctx.targetsCache[0].active=false;
  assert.equal(valid(['2','bot-tg','bot-vk']),false);
});
test('chat pace and award fields reject truncated, invalid and out-of-range values',()=>{
  const ctx=setup();
  for(const v of ['','15мин','2.1','-1','301','1e2'])assert.equal(ctx.chatNumber(v,0,300),null);
  for(const v of [0,1,300])assert.equal(ctx.chatNumber(' '+v+' ',0,300),v);
  assert.equal(ctx.chatNumber('0',1,100000),null);
  assert.equal(ctx.chatNumber('100000',1,100000),100000);
  assert.equal(ctx.chatNumber('100001',1,100000),null);
});
test('a session change stops a queued moderation action before writing',async()=>{
  let posts=0,updates=0;
  const ctx=setup({chatCurrent:()=>true,eventControlBusy:false,chatWriting:false,liveVisible:()=>true,
    chatAdminState:{session_id:1,chat_open:true},document:{},chatLock(){},liveActionLock(){},
    chatAdminGeneration:1,chatAdminRequest:null,agEl:()=>({}),alert(){},
    agRead:async()=>({active:true,session_id:2}),agRequire(ok,msg){if(!ok)throw Error(msg)},
    agWrite:async()=>{posts++},loadChatAdmin:async()=>{updates++}});
  await ctx.chatToggleOpen();
  assert.equal(posts,0);assert.equal(updates,1);
});
