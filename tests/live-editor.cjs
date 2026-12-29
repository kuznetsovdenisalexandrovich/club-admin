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

function attendance(overrides={}){
  const ctx=vm.createContext({liveVisible:()=>true,evStage:4,liveVisit:1,
    agId:n=>Number.isSafeInteger(n)&&n>0,agRequire:ok=>{if(!ok)throw Error()},
    ...overrides});
  vm.runInContext(section('function chatNumber(', 'async function chatWrite(')+
    section('let evAttBusy=', 'async function evVkLink(')+
    section('function renderLivePointsAdmin(', '/* ── Раздача баллов прямо'),ctx);
  return ctx;
}
test('attendance needs an explicit event with distinct nonzero recipients, including VK',()=>{
  const {evAttValid:valid}=attendance();
  const user={name:'Маша',telegram_id:-140,kinds:['meet'],points:50};
  const page={ok:true,ref:'meet:1:2026-12-29',title:'Встреча',total:1,rows:[user]};
  assert(valid(page));assert(valid({...page,ref:'live:10'}));
  assert(valid({ok:true,ref:'',rows:[]}));
  for(const bad of [{ref:''},{ref:'live:0'},{ref:'live:10a'},{total:2},{ok:false},
    {rows:[user,user],total:2},{rows:[{...user,telegram_id:0}]},{rows:[null]}]){
    assert(!valid({...page,...bad}));
  }
});
test('personal grant checks the exact amount, recipient, duplicate and skipped results',()=>{
  const {evAttReceipt:receipt}=attendance();
  const d={ok:true,amount:71,given_to:[-7],skipped:[]};
  assert(receipt(d,71,-7));assert(receipt({...d,skipped:[-7],given_to:[]},71,-7));
  for(const bad of [{amount:7},{given_to:[7]},{given_to:[-7,1]},{given_to:[]},{skipped:[-7]},{ok:false}])
    assert(!receipt({...d,...bad},71,-7));
  assert(receipt({...d,skipped:[1,2]},71));
  assert(!receipt({...d,skipped:[1,1]},71));
});
test('one gift on a lost response, no competing write or false confirmation',async()=>{
  const posts=[],notes=[],user={telegram_id:-3,name:'Участник',platform:'vk'};
  const ctx=attendance({agEl:()=>({scrollIntoView(){}}),agWrite:async(...a)=>{posts.push(a);return null}});
  ctx.evAttLock=()=>{};ctx.evLoadAttendees=async n=>notes.push(n);
  ctx.user=user;
  vm.runInContext("evAttData={ref:'live:1',rows:[user]}",ctx);
  await Promise.all([ctx.evAttGrant(13,user),ctx.evAttGrant(13,user),ctx.evAttGrant(13)]);
  assert.equal(posts.length,1);assert.equal(posts[0][0],'admin/live/attendees/points');
  assert.deepEqual(JSON.parse(JSON.stringify(posts[0][2])),{ref:'live:1',amount:13,telegram_ids:[-3],again:true});
  assert.match(notes[0],/не подтверждено/);
});
test('a different session, a changed award, invalid input and cancelled zero cannot overwrite a rate',async()=>{
  for(const [input,id,enter_points] of [['12',2,5],['12',1,10],['',1,5],['1.5',1,5],['0',1,5]]){
    const posts=[];
    const ctx=attendance({agEl:()=>({value:input,focus(){}}),agRead:async()=>({active:true,session:{id,enter_points}}),
      agWrite:async(...a)=>posts.push(a),confirm:()=>false});
    ctx.evAttLock=()=>{};ctx.evLoadAttendees=async()=>{};
    vm.runInContext("evAttRate={id:1,points:5};evAttData={title:'Эфир'}",ctx);
    await ctx.livePointsSave();assert.equal(posts.length,0);
  }
});

function liveTools(overrides={}){
  const elements={},agEl=id=>elements[id]??={dataset:{},value:'',open:true,addEventListener(){},scrollIntoView(){},
    querySelectorAll:()=>[],querySelector(){return this},setAttribute(){}};
  const ctx=vm.createContext({agEl,liveVisible:()=>true,evStage:6,API:'',confirm:()=>false,rewardSignal(){},
    agRequire(ok){assert.ok(ok)},...overrides});
  vm.runInContext(section('let serviceWriting=', '/* ⚠️ КНОПКА ЭФИРА')+
    section('const reactionKeys=', '/* ── 4 · пришедшие')+
    section('function hookText(', '/* ── Трансляции Kinescope'),ctx);
  return ctx;
}
test('reaction limits match the server and level one survives boolean serialization',()=>{
  const ctx=liveTools();
  assert.equal(ctx.reactionValues({}),null);
  const fields=ctx.reactionValues({live_reactions:'a',live_reactions_pro:'b',live_reactions_pro_level:true});
  assert.equal(fields[2],'1');assert.equal(ctx.reactionCheck(fields),'');
  for(const n of ['','0','1.1','10','3e0'])assert.ok(ctx.reactionCheck(['a','b',n]));
  assert.ok(ctx.reactionCheck(['1;2;3;4;5;6;7;8;9','b','9']));
  assert.ok(ctx.reactionCheck(['a','z'.repeat(17),'2']));
  assert.equal(ctx.reactionCheck(['a','𐐀'.repeat(16),'2']),'');
});
test('failed or concurrent reaction read cannot blank the settings or discard a draft',async()=>{
  let data={},posts=0;
  const ctx=liveTools({admJson:async()=>data,agWrite:async()=>posts++});
  await ctx.evLoadReactions();await ctx.evSaveReactions();
  assert.equal(ctx.agEl('ev-react-level').disabled,true);
  data={live_reactions:'a',live_reactions_pro:'b',live_reactions_pro_level:'2'};
  await ctx.evSaveReactions();
  ctx.agEl('ev-react-base').value='x';data.live_reactions='y';
  await ctx.evSaveReactions();await ctx.evLoadReactions();
  assert.equal(posts,0);assert.equal(ctx.agEl('ev-react-base').value,'x');
});
test('lost reaction response reconciles by reading, no duplicate write',async()=>{
  const data={live_reactions:'a',live_reactions_pro:'b',live_reactions_pro_level:'3'};
  let posts=0;
  const ctx=liveTools({admJson:async()=>data,agWrite:async(path,method,payload)=>{
    posts++;Object.assign(data,payload);return null;
  }});
  await ctx.evLoadReactions();ctx.agEl('ev-react-base').value='changed';
  await Promise.all([ctx.evSaveReactions(),ctx.evSaveReactions()]);
  assert.equal(posts,1);assert.equal(ctx.reactionDirty(),false);
  assert.match(ctx.agEl('ev-react-out').textContent,/сохранены/);
});
test('a successful VK start with unconfirmed stop is a warning, webhook replacement requires consent',async()=>{
  let posts=0;
  const ctx=liveTools({agWrite:async()=>{posts++;return {ok:true,verdict:'OK',created:[{ok:true,label:'Группа',stopped:false}]}}});
  await ctx.liveWebhookSetup();assert.equal(posts,0);
  ctx.confirm=()=>true;ctx.agEl('vk-try-token').value='fixture';
  await ctx.vkTryToken(true);
  assert.equal(posts,1);assert.equal(ctx.agEl('vk-try-token').value,'');
  assert.match(ctx.agEl('vk-try-out').textContent,/Остановка не подтверждена.*Группа/);
  assert.doesNotMatch(ctx.hookText('{"token":"hidden","url":"https://example.test/a?key=hidden"}'),/hidden/);
});

function linkTools(overrides={}){
  const nodes={},agEl=id=>nodes[id]??={value:'',addEventListener(){},replaceChildren(){},scrollIntoView(){},focus(){}};
  const ctx=vm.createContext({agEl,agId:id=>Number.isSafeInteger(id)&&id>0,
    agObject:v=>v&&typeof v==='object'&&!Array.isArray(v),agRequire:v=>assert.ok(v),URL,...overrides});
  vm.runInContext(section('const clBase=', '/* ══ admin-v186'),ctx);
  return ctx;
}
function lessonLink(){
  return {id:3,slug:'test',mode:'audio',label:'Пост',opens:0,paid:0,
    urls:{tg:'https://t.me/fixture/app?startapp=la_test_p3',vk:'https://vk.ru/app123#la_test_p3',max:''}};
}
test('content links belong to the same lesson, format and post on every platform',()=>{
  const {clValidLink}=linkTools(),row=lessonLink();
  assert.ok(clValidLink(row,'test'));assert.ok(!clValidLink(row,'different'));
  for(const patch of [{id:4},{mode:''},{slug:'alt'},{mode:'unknown'},{urls:{...row.urls,max:'https://max.ru/fixture?startapp=la_test_p5'}}]){
    assert.equal(clValidLink({...row,...patch}),false);
  }
  assert.ok(clValidLink({...row,urls:{...row.urls,max:'https://max.ru/fixture?startapp=la_test_p3'}}));
});
test('content link list rejects malformed, mixed and stale responses',async()=>{
  const ctx=linkTools();
  for(const response of [{},{links:[{}]},{links:[lessonLink()]},{links:null}]){
    ctx.clRead=async()=>response;
    await assert.rejects(ctx.clFetchLinks('other'));
  }
  ctx.clRead=async()=>({links:[]});assert.equal((await ctx.clFetchLinks('other')).length,0);
});
test('content link creation skips unavailable formats and never replays an unknown result',async()=>{
  let posts=0,available={audio:false};
  const ctx=linkTools({confirm:()=>false,agWrite:async()=>{posts++;return null}});
  ctx.clRead=async()=>({slug:'test',available});
  ctx.clLock=on=>vm.runInContext('clBusy='+on,ctx);
  ctx.clRenderPick=ctx.clSearchRedraw=ctx.clLoadList=()=>{};
  vm.runInContext("clSel={slug:'test',audio:true};clMode='audio'",ctx);
  await ctx.clCreate();assert.equal(posts,0);
  ctx.agEl('cl-label').value='Пост';
  await Promise.all([ctx.clCreate(),ctx.clCreate()]);await ctx.clCreate();
  assert.equal(posts,1);assert.equal(ctx.agEl('cl-label').value,'Пост');
});
test('a concurrent label change prevents editing or deleting the wrong content link',async()=>{
  let posts=0;
  const ctx=linkTools({agWrite:async()=>posts++});
  ctx.clLock=ctx.clLoadList=()=>{};
  ctx.clFetchLinks=async()=>[{...lessonLink(),label:'Другая подпись'}];
  ctx.document={activeElement:{},body:{}};
  await ctx.clChange(lessonLink(),'Обновлено');await ctx.clChange(lessonLink(),null);
  assert.equal(posts,0);
});
