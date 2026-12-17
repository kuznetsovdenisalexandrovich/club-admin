const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=html.slice(html.indexOf('async function evSendMeetup()'),html.indexOf('async function evMeetupCheck()'));
function setup(targets){
  const calls=[],out={scrollIntoView(){}},alerts=[];
  const ctx={targets,calls,evIsMeetOnly:()=>true,evMeetupReady:true,evDraftReady:true,
    evMeetupSending:false,evMeetupLive:null,eventControlState:null,liveAdminState:null,
    evMeetupPending:null,evMeetupSeq:0,evMeetingTargets:()=>targets,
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
  for(const list of [[],[{id:1,key:'public',method:'tg_channel',name:'Открытый'}]]){
    const {ctx,calls,alerts}=setup(list);
    await ctx.evSendMeetup();
    assert.equal(calls.length,0);assert.equal(alerts.length,1);
  }
});
