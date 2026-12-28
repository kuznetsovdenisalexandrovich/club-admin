const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=html.slice(html.indexOf('function agUrl('),html.indexOf('function adminCalShiftMonth('))+
  html.slice(html.indexOf('function practiceAllowed('),html.indexOf('async function evFinishMeetup('))+
  html.slice(html.indexOf('async function evSendMeetup()'),html.indexOf('async function evMeetupCheck()'));
function setup(targets){
  targets=targets.map(t=>({...t,active:true}));
  const calls=[],out={scrollIntoView(){}},alerts=[];
  const ctx={targets,calls,evIsMeetOnly:()=>true,evMeetupReady:true,evDraftReady:true,
    evMeetupSending:false,evMeetupLive:null,eventControlState:{active:false},liveAdminState:null,
    evMeetupPending:null,evMeetupSeq:0,evMeetingTargets:()=>targets,targetsCache:targets,
    annSending:false,targetsReady:true,evDraftSave:async()=>true,evDraftTimer:null,
    liveActionLock(){},agEl:()=>out,rewardSignal:()=>undefined,clearTimeout,URL,
    agId:id=>Number.isSafeInteger(id)&&id>0,agRequire:(ok,m)=>{if(!ok)throw Error(m)},
    evDraftFields:()=>({title:'Практика',meet_link:'https://example.test/1',points:0}),
    evMeetingControls(){},evMeetingReport:()=>'',evMeetupCheck:async()=>{},
    confirm:()=>true,alert:m=>alerts.push(m),crypto:{randomUUID:()=>String(Math.random())},
    document:{getElementById:()=>out},API:'',ADMIN_TOKEN:'fixture',
    fetch:async(path,opts)=>{calls.push({path,body:JSON.parse(opts.body)});throw Error('timeout')}};
  vm.runInNewContext(code,ctx);
  return {ctx,calls,alerts};
}
test('meeting link uses one server operation with the exact selection and stable retry ID',async()=>{
  const {ctx,calls}=setup([{id:3,key:'b_tg_club',method:'tg_channel',name:'Канал'}]);
  await Promise.all([ctx.evSendMeetup(),ctx.evSendMeetup()]);
  assert.equal(calls.length,1);
  assert.match(calls[0].path,/^\/admin\/meetup\/start\?/);
  assert.deepEqual(calls[0].body.target_ids,[3]);
  await ctx.evSendMeetup();
  assert.equal(calls[1].body.request_id,calls[0].body.request_id);
});
test('empty or public audience blocks the whole launch',async()=>{
  for(const list of [[],[{id:3,key:'b_tg_club',method:'tg_channel'},{id:1,key:'public',method:'tg_channel'}],[{id:1,key:'public',method:'tg_channel',name:'Открытый'}]]){
    const {ctx,calls,alerts}=setup(list);
    await ctx.evSendMeetup();
    assert.equal(calls.length,0);assert.equal(alerts.length,1);
  }
});
test('practice during a stream names all exclusions and never selects a new destination',()=>{
  const {ctx}=setup([
    {id:1,key:'b_tg_club',method:'tg_channel',name:'Канал'},
    {id:2,key:'public',method:'tg_channel',name:'Открытая площадка'},
    {id:3,key:'b_tg_club',method:'vk_wall',name:'Неверный тип'}
  ]);
  const choice=ctx.practiceSelection();
  assert.deepEqual([...choice.ids],[1]);
  assert.deepEqual([...choice.excluded],['Открытая площадка','Неверный тип']);
  assert.match(ctx.practicePrompt(choice,'https://example.test',false),/Канал[\s\S]*Открытая площадка/);
});
test('button-only practice requires loaded destinations and a deliberately empty selection',()=>{
  const {ctx}=setup([]);
  assert.deepEqual([...ctx.practiceSelection().ids],[]);
  ctx.targetsReady=false;
  assert.throws(()=>ctx.practiceSelection(),/список/);
  const {ctx:open}=setup([{id:1,key:'public',method:'tg_channel'}]);
  assert.throws(()=>open.practiceSelection(),/клуба/);
});
test('normalize meeting links just as for stand-alone meetings',()=>{
  const {ctx}=setup([]);
  assert.equal(ctx.practiceURL(' example.test/meeting '),'https://example.test/meeting');
  assert.equal(ctx.practiceURL('http://example.test:8080/a'),'http://example.test:8080/a');
  for(const raw of ['','пробел здесь','https://','one','ftp://example.test','https://user@example.test','a.b/'+'x'.repeat(500)])
    assert.equal(ctx.practiceURL(raw),'');
});
test('no stand-alone launch when the video state or the draft cannot be confirmed',async()=>{
  const {ctx,calls}=setup([{id:3,key:'b_tg_club',method:'tg_channel'}]);
  ctx.eventControlState=null;await ctx.evSendMeetup();
  ctx.eventControlState={active:false};ctx.evDraftSave=async()=>false;await ctx.evSendMeetup();
  assert.equal(calls.length,0);
});
