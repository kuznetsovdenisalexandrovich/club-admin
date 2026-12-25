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

test('An erased amount cannot fall back to the tariff and a double click starts only one payment',async()=>{
 const {ctx,calls}=setup('recordManualPayment','manualEntryValue');
 ctx.manualEntryRequests=new Set();ctx.currentUser.cost='990';
 for(const value of [null,'',' ','-100','не сумма','0,00','12,999','1 2']){
  ctx.prompt=()=>value;
  await ctx.recordManualPayment();
 }
 assert.deepEqual(calls,[]);
 ctx.prompt=()=>'10 000,55';
 const first=ctx.recordManualPayment();
 await ctx.recordManualPayment();
 assert.equal(calls.length,1);assert.equal(ctx.manualEntryValue('10 000,55'),'10000.55');
 ctx.answer(201,{status:'ok'});await first;
 assert.equal(ctx.manualEntryRequests.size,0);
});
test('Transfer confirmation requires a fresh list and the same open member',async()=>{
 for(const changed of [false,true]){
  const {ctx,calls}=setup('recordCurrentTransfer');
  ctx.manualItems=[{user_id:5,telegram_id:51}];
  ctx.manualPaid=()=>calls.push('paid');
  ctx.loadManualList=async()=>{if(changed)ctx.popupSeq++;return changed};
  await ctx.recordCurrentTransfer();
  assert.deepEqual(calls,[]);
 }
});
test('A failed or late manual list never re-enables payments from its previous cycle',async()=>{
 const {ctx}=setup('loadManualList');
 Object.assign(ctx,{manualListSeq:0,manualItems:[{user_id:1}],renderManualList(){}});
 const first=ctx.loadManualList(),late=ctx.answer;
 const second=ctx.loadManualList();ctx.answer(503,{});
 assert.equal(await second,false);assert.equal(ctx.manualItems.length,0);
 late(200,{items:[{user_id:2}]});assert.equal(await first,false);assert.equal(ctx.manualItems.length,0);
});
test('Changing the open member invalidates an outstanding access prompt',async()=>{
 const {ctx,calls,prompts}=setup('closeMemberAccess');
 Object.assign(ctx,{manualPaymentsBusy:new Set(),renderManualList(){},memberAccessRequests:new Map(),prompt:()=>prompts.push('prompt')});
 const action=ctx.closeMemberAccess(5,1);
 ctx.popupSeq++;ctx.currentUser={id:6};
 ctx.answer(200,{user:{id:5,is_member:true,sub_status:'manual'},version:'v1'});
 await action;
 assert.deepEqual(prompts,[]);assert.equal(calls.length,1);assert.equal(ctx.manualPaymentsBusy.size,0);
});
test('A slow subscription request runs once and never shows its result in a new card',async()=>{
 const {ctx,calls}=setup('subAction');
 ctx.currentUser.telegram_id=51;
 Object.assign(ctx,{subscriptionRequests:new Set(),updateSubscriptionButtons(){},refreshMemberPanel(){},
  subResult:s=>calls.push(s),admJson:()=>new Promise(resolve=>ctx.reply=resolve)});
 const first=ctx.subAction('/subscription/freeze',{},()=> 'saved');
 await ctx.subAction('/subscription/cancel',{},()=> 'cancelled');
 ctx.popupSeq++;ctx.currentUser={id:6};ctx.reply({status:'ok'});
 await first;assert.equal(calls.length,1);assert.equal(ctx.subscriptionRequests.size,0);
});
test('Cancellation describes both trial and paid outcomes, pause requires entire months',()=>{
 const {ctx,calls,prompts}=setup('adminCancel','adminFreeze');
 ctx.subResult=()=>{};ctx.subAction=(url,data,format)=>calls.push({url,data,format});
 for(const value of ['2.5','2 дня','7','0','-1',' ']){ctx.prompt=()=>value;ctx.adminFreeze()}
 assert.equal(calls.length,0);
 ctx.prompt=()=>' 6 ';ctx.adminFreeze();assert.equal(calls[0].data.months,6);
 ctx.adminCancel();
 assert.match(prompts[0],/тест-драйве/);assert.match(calls[1].format({access:'closed_now'}),/сразу/);
 assert.match(calls[1].format({access:'kept_until'}),/конца оплаченного/);
});
test('Only feasible discounts and whole shifts have a preview or a request body',()=>{
 const {ctx,elements}=setup('giftPopupValue','giftCost','giftIsoDate','giftRuDate');
 const input=elements['gift-popup-value']={value:''};
 ctx.giftPopupKind='discount';ctx.currentUser.cost='990,20 ₽';
 for(const value of ['990','989.21','-1','0','0.001']){input.value=value;assert.equal(ctx.giftPopupValue().ok,false)}
 input.value='989.20';assert.equal(ctx.giftPopupValue().body.amount,989.2);
 ctx.giftPopupKind='shift';ctx.currentUser.next_payment_date='31.12.2026';
 for(const value of ['0','31','1.5','-1']){input.value=value;assert.equal(ctx.giftPopupValue().ok,false)}
 input.value='30';assert.equal(ctx.giftPopupValue().body.date,'2027-01-30');
 ctx.currentUser.next_payment_date='31.02.2027';assert.equal(ctx.giftPopupValue().ok,false);
});

test('Profile changes require consent before leaving, including a removed photo',()=>{
 const {ctx,prompts}=setup('profileDraft','mayLeaveProfile','dismissProfiles');
 const fields=[{type:'text',value:'Ирина'},{type:'checkbox',checked:false}];
 let closed=0,back=0;
 const detail={hidden:false,querySelectorAll:()=>fields,querySelector:()=>true};
 Object.assign(ctx,{el:key=>key==='detail'?detail:null,selection:{id:5},writing:false,returnList:()=>back++,panel:{close:()=>closed++}});
 ctx.originalProfile=ctx.profileDraft();
 ctx.confirm=question=>{prompts.push(question);return false};
 fields[0].value='Новое имя';ctx.dismissProfiles(true);
 fields[0].value='Ирина';fields[1].checked=true;ctx.dismissProfiles(false);
 assert.equal(closed+back,0);assert.equal(prompts.length,2);
 fields[1].checked=false;ctx.dismissProfiles(true);assert.equal(back,1);
 fields[0].value='Правка';ctx.confirm=()=>true;ctx.dismissProfiles(false);assert.equal(closed,1);
 ctx.writing=true;ctx.dismissProfiles(false);assert.equal(closed,1);
});
test('Leaving the profile deletion confirmation cancels only the upper step',()=>{
 const {ctx}=setup('dismissProfiles');
 let cancelled=0;
 Object.assign(ctx,{writing:false,el:key=>key==='confirm'?{hidden:false,querySelector:()=>({click(){cancelled++}})}:{hidden:false}});
 ctx.dismissProfiles(true);ctx.dismissProfiles(false);
 assert.equal(cancelled,2);
});

test('Linked Telegram ID is never rounded or parsed as an expression',()=>{
 const {ctx}=setup('linkedTelegramNumber');
 assert.equal(ctx.linkedTelegramNumber(' 90000000001 '),90000000001);
 for(const id of ['9007199254740993','9e10','900 002','000001','-50001','90000.1']){
  assert.equal(ctx.linkedTelegramNumber(id),null);
 }
});
test('Duplicate lookup distinguishes a real empty result from a failed or partial one',()=>{
 const {ctx}=setup('validDupes');
 const empty={count:0,strong:0,weak:0,double_active:0,orphans_count:0,groups:[],orphans:[]};
 assert.equal(ctx.validDupes(empty),true);
 for(const reply of [null,{}, {detail:'error'}, {...empty,count:1},{...empty,orphans:[{user_id:2}],orphans_count:1}]){
  assert.equal(ctx.validDupes(reply),false);
 }
});
test('Late duplicate data cannot replace a newer result',async()=>{
 const {ctx,calls}=setup('loadDupes');
 const complete=[];
 Object.assign(ctx,{dupeRun:0,dupeWriting:false,ORPHAN_KEEP:7,validDupes:()=>true,
  admJson:()=>new Promise(r=>complete.push(r)),renderDupes:d=>calls.push(d),dupeError:()=>calls.push('failed')});
 const old=ctx.loadDupes(),newer=ctx.loadDupes();
 assert.equal(ctx.ORPHAN_KEEP,0);
 complete[1]('updated');await newer;
 complete[0]('stale');await old;
 assert.deepEqual(calls,['updated']);
});
test('Merge confirmation is scoped to the current choice, cancellation sends nothing',async()=>{
 const {ctx,calls,prompts}=setup('mergeDupe');
 Object.assign(ctx,{dupeWriting:false,ORPHAN_KEEP:7,DUPES_INDEX:{7:{name:'Первый'},8:{name:'Второй'}},
  confirm:s=>{prompts.push(s);return false}});
 await ctx.mergeDupe('8','7','manual');await ctx.mergeDupe('7','7','manual');
 assert.deepEqual(prompts,[]);
 await ctx.mergeDupe('7','8','manual');assert.equal(prompts.length,1);
 assert.match(prompts[0],/Первый.*7/);assert.match(prompts[0],/Второй.*8/);assert.deepEqual(calls,[]);
});
test('Premium gift timestamps keep their precision on unrelated edits',()=>{
 const {ctx}=setup('premiumLocal','premiumInstant','premiumCampaign');
 const prev={enabled:true,starts_at:'2026-12-01T21:00:41.123456',ends_at:'2026-12-31T21:00:00',gift_points:10000};
 const form=new Map([['campaign_enabled','on'],['starts_at','2026-12-02T00:00'],['ends_at','2027-01-01T00:00'],['campaign_gift','10000']]);
 const value=ctx.premiumCampaign(form,prev);
 assert.deepEqual({...value},prev);
 form.set('ends_at','2027-01-03T02:25');
 assert.equal(ctx.premiumCampaign(form,prev).ends_at,'2027-01-02T23:25:00.000');
});
test('Incomplete or reversed premium schedules cannot silently remove a campaign',()=>{
 const {ctx}=setup('premiumLocal','premiumInstant','premiumCampaign');
 const form=new Map([['starts_at','2026-12-02T00:00']]);
 assert.throws(()=>ctx.premiumCampaign(form,null),/обе даты/);
 form.set('ends_at','2026-12-01T12:00');
 assert.throws(()=>ctx.premiumCampaign(form,null),/позже/);
 assert.equal(ctx.premiumCampaign(new Map(),null),null);
});
test('Campaign toggles and text changes are both protected on exit',()=>{
 const {ctx}=setup('premiumChanged');
 const fields=[{type:'checkbox',checked:true,defaultChecked:true},{type:'number',value:'990',defaultValue:'990'}];
 const form={querySelectorAll:()=>fields};
 assert.equal(ctx.premiumChanged(form),false);
 fields[0].checked=false;assert.equal(ctx.premiumChanged(form),true);
 fields[0].checked=true;fields[1].value='';assert.equal(ctx.premiumChanged(form),true);
});
test('Saving a member note does not close an unfinished project review',async()=>{
 const {ctx,calls,elements}=setup('saveUserPatch');
 ctx.document.querySelector=()=>({value:'draft',defaultValue:''});
 elements['popup-input-notes']={value:'Заметка'};elements['popup-input-revenue']={value:'0'};
 ctx.showActionResult=()=>calls.push('saved');
 const request=ctx.saveUserPatch();ctx.answer(200,{});await request;
 assert.equal(ctx.currentUser.notes,'Заметка');assert.equal(calls.at(-1),'saved');assert(!calls.includes('closed'));
});
