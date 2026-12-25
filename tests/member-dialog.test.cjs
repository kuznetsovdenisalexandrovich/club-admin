const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function source(name){
 const start=html.indexOf('function '+name+'(');
 assert.ok(start>0);
 return html.slice(html.slice(start-6,start)==='async '?start-6:start,html.indexOf('\n}',start)+2);
}
function setup(...names){
 const elements={},calls=[],prompts=[];
 const ctx={currentUser:{id:5},popupSeq:1,activityRequest:0,API:'https://example.invalid',ADMIN_TOKEN:'test',
  confirm:s=>{prompts.push(s);return true},alert(){},loadAll(){},loadUsers(){},closePopup(){calls.push('closed')},
  document:{getElementById:key=>elements[key]??={value:'',style:{},querySelector:()=>({})}},
  fetch:(url,opts)=>{calls.push(url);return new Promise((resolve,reject)=>{ctx.fail=reject;ctx.answer=(status,json)=>resolve({status,ok:status===200,json:async()=>json})})}
 };
 vm.runInNewContext(names.map(source).join('\n'),ctx);
 return {ctx,calls,prompts,elements};
}
const paid={detail:'За карточкой числится успешных платежей: 1. Удаление только с подтверждением'};
test('Switching cards during deletion never asks to force-delete the new card',async()=>{
 for(const nextId of [5,7]){
  const {ctx,calls,prompts}=setup('deleteCurrentUser');
  const pending=ctx.deleteCurrentUser();
  ctx.popupSeq++;ctx.currentUser={id:nextId};ctx.answer(400,paid);
  await pending;assert.equal(prompts.length,1);assert.equal(calls.length,1);
 }
});
test('Only the known paid-history reply permits a second prompt for the same card',async()=>{
 for(const status of [403,404,409,500,400]){
  const {ctx,calls,prompts}=setup('deleteCurrentUser');
  const pending=ctx.deleteCurrentUser();
  ctx.answer(status,status===400?{detail:'Другая ошибка'}:paid);await pending;
  assert.equal(prompts.length,1);assert.equal(calls.length,1);
 }
 const {ctx,calls,prompts}=setup('deleteCurrentUser');
 const pending=ctx.deleteCurrentUser();ctx.answer(400,paid);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(prompts.length,2);assert.match(calls[1],/users\/5\?force=true&/);
 ctx.answer(200,{});await pending;assert.equal(calls.at(-1),'closed');
});
test('An earlier save cannot close a different card',async()=>{
 const {ctx,calls}=setup('saveUserPatch');
 const pending=ctx.saveUserPatch();
 ctx.currentUser={id:7};ctx.popupSeq++;ctx.answer(200,{});
 await pending;assert.equal(calls.length,1);assert.match(calls[0],/users\/by-id\/5\?/);
});
test('Late errors cannot clear the next activity, snapshot or referral link',async()=>{
 for(const [name,id] of [['loadJourney','journey-body'],['loadActivity','popup-payments'],['loadSnapshot','popup-diag']]){
  const {ctx,elements}=setup(name,'escapeHtmlAdm');
  const pending=ctx[name](123);ctx.popupSeq++;elements[id].innerHTML='new';
  if(name==='loadJourney')elements['ref-link-box'].textContent='new link';
  ctx.fail(Error('offline'));await pending;
  assert.equal(elements[id].innerHTML,'new');
  if(name==='loadJourney')assert.equal(elements['ref-link-box'].textContent,'new link');
 }
});
test('An unavailable activity feed is distinct from an empty history',async()=>{
 const {ctx,elements}=setup('loadActivity');
 const pending=ctx.loadActivity(123);ctx.answer(503,{});await pending;
 assert.match(elements['popup-payments'].innerHTML,/data-retry-activity/);
});
test('Phone lookup tolerates formatting, explicit IDs and status scope remain exact',()=>{
 const {ctx}=setup('memberLookupKey','memberLookupRows','admTgNick');
 const card={id:4,phone:'+7 (999) 111-22-33'},guest={id:5,phone:'79991112233'};
 for(const value of ['+79991112233','999 111-22-33','1112233']){
  const rows=ctx.memberLookupRows([card,guest],[card],value).rows;
  assert.equal(rows.length,1);assert.equal(rows[0],card);
 }
 assert.equal(ctx.memberLookupRows([card,guest],[card],'#1112233').rows.length,0);
});
test('Clearing a discount invalidates delayed previews and preserves manual text',async()=>{
 for(const edited of [true,false]){
  const {ctx,elements}=setup('giftPopupInput','giftMsgFetch','giftMsgWhere');
  ctx.giftMsgState={gft:{seq:0,params:{discount:321},edited,kind:'discount'}};
  ctx.giftPopupKind='discount';ctx.giftPopupValue=()=>({ok:false});ctx.clearTimeout=clearTimeout;
  ctx.admJson=()=>new Promise(done=>ctx.reply=done);
  elements['gft-gift-where']={classList:{toggle(){}}};
  elements['gft-gift-text']={value:edited?'draft':'321'};
  const pending=ctx.giftMsgFetch('gft');
  ctx.giftPopupInput();
  ctx.reply({can_send:true,text:'old preview'});
  await pending;
  assert.equal(elements['gft-gift-text'].value,edited?'draft':'');
  assert.match(elements['gft-gift-where'].textContent,/Укажи/);
 }
});
test('A previous preview failure cannot replace a reopened dialog status',async()=>{
 const {ctx,elements}=setup('giftMsgFetch','giftMsgWhere');
 ctx.giftMsgState={pts:{seq:0,params:{points:500},kind:'points'}};
 elements['pts-gift-where']={textContent:'new preview',classList:{toggle(){}}};
 ctx.admJson=()=>new Promise((resolve,reject)=>ctx.reject=reject);
 const pending=ctx.giftMsgFetch('pts');
 ctx.giftMsgState.pts={seq:1};
 ctx.reject(Error('offline'));await pending;
 assert.equal(elements['pts-gift-where'].textContent,'new preview');
});
