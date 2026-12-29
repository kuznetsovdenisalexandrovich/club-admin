const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(__dirname+'/../index.html','utf8');
function section(start,end){
 const a=src.indexOf(start), b=src.indexOf(end,a+1);
 assert.ok(a>=0&&b>a); return src.slice(a,b);
}
function setup(mode='ok'){
 const calls=[],notes=[],answers=[],fields={},sub={endpoint:'mock',toJSON(){return {endpoint:'mock',keys:{}}},async unsubscribe(){calls.push('local unsubscribe');return true}};
 const ctx={ADMIN_TOKEN:'test',API:'',calls,notes,answers,fields,
 document:{getElementById(id){return fields[id]??={value:id.startsWith('points-')?'5':'test',style:{display:'none'}}}},
 window:{PushManager:{}},navigator:{serviceWorker:{ready:true,async register(){return {pushManager:{getSubscription:async()=>sub}}}},userAgent:'test'},
 alert(s){notes.push(s)},confirm(){return answers.shift()??true},async loadCampaigns(){},getRichText:()=> 'text',
 getSelectedFlow:()=> 'meetup',notificationLists:[{list_id:42,name:'test'}],
 async fetch(url,options){
  const route=url.split('?')[0];calls.push(route);
  const fields=JSON.parse(options.body||'{}');
  if(mode==='drop')throw Error('no reply');
  const data=route==='/campaigns/5'?{...fields,id:mode==='stale'?6:5}:route==='/campaigns'?{...fields,id:5,flow:'meetup'}:
   route.endsWith('/test')?{sent:mode==='zero'?0:1}:{ok:true};
  return {ok:mode!=='reject',json:async()=>mode==='malformed'?{}:data}
 }};
 vm.createContext(ctx);
 vm.runInContext(section('const pendingAdminWrites=', 'let bcastButtons=')+section('async function adminPushToggle(', 'const simForm='),ctx);
 return ctx;
}
for(const [fn,path] of Object.entries({startLiveCampaign:'start-live',sendMeetupCampaign:'send-meetup',sendCampaignLink:'send-link',sendMaterialCampaign:'send-material'})){
 test(fn+' — отказ, чужая квитанция, сбой сети и отмена не запускают отправку',async()=>{
  for(const mode of ['reject','malformed','stale','drop','cancel']){
   const c=setup(mode);c.answers.push(mode!=='cancel');await c[fn](5);
   assert.deepEqual(c.calls,mode==='cancel'?[]:['/campaigns/5']);
   if(mode!=='cancel')assert.ok(c.notes.length);
  }
 });
 test(fn+' — повторный клик не дублирует запись и рассылку',async()=>{
  const c=setup();await Promise.all([c[fn](5),c[fn](5)]);
  assert.deepEqual(c.calls,['/campaigns/5','/campaigns/5/'+path]);
 });
}
test('Двойное создание отправляет одну кампанию только подтверждённому списку',async()=>{
 for(const mode of ['ok','malformed']){
  const c=setup(mode); c.fields['camp-list']={value:'42'};
  await Promise.all([c.createCampaign(),c.createCampaign()]);
  assert.deepEqual(c.calls,mode==='ok'?['/campaigns','/campaigns/5/send-meetup']:['/campaigns']);
 }
});
test('Отмена проверки уведомлений не выключает их. Отказ сервера сохраняет подписку браузера',async()=>{
 for(const mode of ['cancel','reject','ok']){
  const c=setup(mode);c.answers.push(false,mode!=='cancel');
  await c.adminPushToggle();
  assert.deepEqual(c.calls,mode==='cancel'?[]:mode==='reject'?['/admin/push/unsubscribe']:['/admin/push/unsubscribe','local unsubscribe']);
 }
});
test('Ноль отправок не означает успешную доставку',async()=>{
 const c=setup('zero');await c.adminPushToggle();assert.match(c.notes[0],/не подтверждена/);
});
test('Неполный ответ хранилища не считается успешной проверкой и не запускает очистку',async()=>{
 const c=setup('malformed');await Promise.all([c.storageCleanRun(),c.storageCleanRun()]);
 assert.deepEqual(c.calls,['/admin/storage/orphans']);assert.match(c.notes[0],/Нет подтверждённого/);
});
test('Пропавший список не становится рассылкой всем. Повторный выбор доступен явно',()=>{
 const sel={value:'aud:test',options:[{value:''}],add(o){this.options.unshift(o)}};
 Object.defineProperty(sel,'innerHTML',{set(){this.value='';this.options=[{value:''}]}});
 Object.defineProperty(sel,'selectedOptions',{get(){return [this.options.find(o=>o.selected)||this.options[0]]}});
 const ctx={Option:function(text,value){this.value=value},document:{getElementById:()=>sel},notificationLists:[],notifAudiences:[],listNotifTargetInfo(){},listNotifAudience:()=>null,alert(){}};
 vm.createContext(ctx);
 vm.runInContext(section('function renderListNotifTargets()', 'let notifAudienceGeneration='),ctx);
 ctx.renderListNotifTargets();
 assert.equal(sel.selectedOptions[0].value,'aud:test');
 assert.equal(ctx.listNotifTargetAvailable(),false);
 sel.options.shift();sel.value='';
 assert.equal(ctx.listNotifTargetAvailable(),true);
});
