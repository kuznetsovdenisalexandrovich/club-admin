const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function section(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a);
  assert.ok(a>0&&b>a);
  return html.slice(a,b);
}
function setup(overrides={}){
  const ctx=vm.createContext({API:'',ADMIN_TOKEN:'test',rewardSignal:()=>undefined,
    rewardPanel:()=>({ready:true}),...overrides});
  vm.runInContext(section('const agEl=', 'function adminCalShiftMonth(')+
    section("const agPanel=", '/* ── ПУЛЬТ ЭФИРА')+
    section('const agFields=', 'function openManualUserPopup(')+
    section('function recordDuration(', 'async function findRecordVideos(')+
    section('async function eventControlApi(', 'function refreshLiveConsole('),ctx);
  return ctx;
}
test('calendar uses the Moscow day on both sides of New Year',()=>{
  let t=Date.parse('2026-12-31T20:59:59Z');
  const c=setup({Date:class extends Date{static now(){return t}}});
  assert.equal(c.admTodayStr(),'2026-12-31');t+=1000;
  assert.equal(c.admTodayStr(),'2027-01-01');
});
test('readback checks the actual event, including membership in the series and playback settings',()=>{
  const c=setup(),event={id:1,title:'Встреча',event_time:'19:30',event_date:'2026-12-25',category:'Клуб',live_event_id:'stream',live_play_code:'Code',duration_min:100};
  assert.ok(c.verifyScheduleTime([event],1,{...event}));
  for(const key of Object.keys(event))assert.ok(!c.verifyScheduleTime([{...event,[key]:'new'}],1,event));
  assert.ok(!c.verifyScheduleTime([{id:1,active:true}],1,{active:false}));
  assert.ok(!c.verifyScheduleTime([{id:1,event_date:'2027-01-03'}],1,{event_date:null}));
});
test('bad data is not an empty calendar or an invitation to everyone',async()=>{
  for(const data of [{},null,[{id:2,title:'A'}],{items:[{key:'event:1',on:'no'}]}]){
    const c=setup({admJson:async()=>data});
    await assert.rejects(c.agGetRows('events'));await assert.rejects(c.agInvites());
  }
  const c=setup({admJson:async()=>({items:[{key:'rule:4',on:false}]})});
  const map=await c.agInvites();assert.equal(map['rule:4'],false);assert.equal(map['event:4'],undefined);
});
test('a late or missing Kinescope list cannot clear the stored stream or player code',()=>{
  const values={date:'2026-12-28',time:'8.05',duration:'120',live:'existing',title:'Тема'};
  const c=setup({document:{getElementById:id=>({value:values[id.split('-').pop()]||'',validity:{valid:true}})},pickedPlayCode:()=>''});
  vm.runInContext("agDraft.event={row:{live_event_id:'existing',live_play_code:'Old'}}",c);
  assert.equal(c.agBody('event').live_play_code,'Old');
  assert.equal(c.agBody('event').event_time,'08:05');
  values.live='other';assert.throws(()=>c.agBody('event'),/плеера/);
  values.live='';assert.equal(c.agBody('event').live_play_code,'');
  for(const duration of ['0','9','601','12.5']){values.duration=duration;assert.throws(()=>c.agBody('event'),/Длительность/)}
  values.duration='';assert.equal(c.agBody('event').duration_min,120);
  values.time='24:00';assert.throws(()=>c.agBody('event'),/23:59/);
});
test('no automatic replay of ambiguous creation, deletion or start',async()=>{
  const calls=[],c=setup({fetch:async(url,options)=>{calls.push(options);throw Error('offline')}});
  assert.equal(await c.agWrite('schedule/events','POST',{title:'Расписание'}),null);
  assert.equal(await c.agWrite('schedule/events/2','DELETE'),null);
  await assert.rejects(c.eventControlApi('POST',{action:'start'}),/не подтверждён/);
  assert.equal(calls.length,3);assert.ok(calls.every(o=>o.retryMutation===false));
});
test('blank or malformed player links cannot detach an existing recording',()=>{
  const c=setup({URL});
  for(const code of ['','  ','https://example.test/abc','https://kinescope.io/embed/','ABC 123'])assert.throws(()=>c.recordCode(code));
  assert.equal(c.recordCode('https://kinescope.io/embed/AbC123?t=20'),'AbC123');
  assert.equal(c.recordCode('01FF-1234'),'01FF-1234');
});
test('guest timing distinguishes an empty choice, zero and malformed time',()=>{
  const c=setup();
  for(const [text,sec] of [['',null],['0',0],['12',720],['12:30',750],['1:02:03',3723]])assert.equal(c.recordDuration(text),sec);
  for(const bad of ['12:65','1:60:00','0:00:00:01','-1','abc','12:','1.2','9999999999'])assert.throws(()=>c.recordDuration(bad));
});
