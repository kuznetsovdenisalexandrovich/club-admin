const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=html.slice(html.indexOf('function supportReceipt('),html.indexOf('async function loadRewardRequests('));
function session(){
  const fields={input:{value:' Ответ '},lite:{checked:false},close:{checked:true}};
  const row={id:37,telegram_id:4,lite:true};
  const notes=[],requests=[],timers=[];
  const ctx={
    supportSession:{row},supportRows:[row],supportFailures:new Map(),supportPending:new Set(),
    API:'https://test.invalid',ADMIN_TOKEN:'test',supportSignal(){},srLabel(){},srLock(){},supportBusy(){},
    loadSupport(){},closeSupportReply(){ctx.supportSession=null},
    srResult(text,ok){notes.push({text,ok})},
    srEl(id){return fields[id]??={focus(){},querySelector(){return this}}},
    fetch(url,options){
      requests.push({url,body:JSON.parse(options.body)});
      return new Promise(resolve=>{ctx.answer=(json,ok=true)=>resolve({ok,json:async()=>json})});
    },
    setTimeout(cb){timers.push(cb)}
  };
  vm.runInNewContext(code,ctx);
  return {ctx,fields,requests,notes,timers};
}
const queued={status:'ok',queued:true,sent:false,how:'native_queue',lite:null};
test('A queued response is distinct from a sent message and a preference change',()=>{
  const {ctx}=session(),body={text:'Ответ'};
  assert.match(ctx.supportReceipt(queued,body),/очереди/);
  assert.doesNotMatch(ctx.supportReceipt(queued,body),/применена|отправлен/i);
  for(const [how,name] of [['telegram','Telegram'],['max','MAX'],['salebot','Salebot']]){
    assert.ok(ctx.supportReceipt({status:'ok',sent:true,how},body).includes(name));
  }
  assert.equal(ctx.supportReceipt({status:'ok',lite:false},{text:'',lite:false}),'Настройка применена');
  assert.equal(ctx.supportReceipt({status:'ok',lite:false},body),'');
});
test('Double click sends one reply and omits the untouched setting',async()=>{
  const {ctx,requests}=session();
  const first=ctx.sendSupportReply();
  await ctx.sendSupportReply();
  assert.equal(requests.length,1);
  assert.deepEqual(requests[0].body,{text:'Ответ',close:true});
  assert.match(requests[0].url,/support\/37\/reply/);
  ctx.answer(queued);await first;
  await ctx.sendSupportReply();assert.equal(requests.length,1);
});
test('An earlier request cannot report its result in a new draft',async()=>{
  const {ctx,notes,timers}=session();
  const earlier=ctx.sendSupportReply();
  const later=ctx.supportSession={row:{id:99}};
  ctx.answer(queued);await earlier;
  assert.equal(ctx.supportSession,later);
  assert.equal(notes.length,1);assert.equal(timers.length,0);
});
test('Auto-close belongs to one opening, even on the same ticket',async()=>{
  const {ctx,timers}=session();
  const first=ctx.sendSupportReply();ctx.answer(queued);await first;
  const next=ctx.supportSession={row:ctx.supportRows[0]};
  timers[0]();
  assert.equal(ctx.supportSession,next);
});
test('A failed delivery may already have changed preferences, retry omits the setting',async()=>{
  const {ctx,fields,notes,requests}=session();
  fields.lite.checked=true;fields.close.checked=false;
  const first=ctx.sendSupportReply();ctx.answer({detail:'Ошибка'},false);await first;
  assert.deepEqual(requests[0].body,{text:'Ответ',lite:false,close:false});
  assert.equal(fields.lite.checked,false);
  assert.match(notes.at(-1).text,/могла измениться/);
  assert.equal(fields.input.value,' Ответ ');
  const second=ctx.sendSupportReply();ctx.answer(queued);await second;
  assert.deepEqual(requests[1].body,{text:'Ответ',close:false});
});
test('Malformed success never closes the reply or claims delivery',async()=>{
  const {ctx,notes,timers}=session();
  const first=ctx.sendSupportReply();ctx.answer({});await first;
  assert.equal(notes.at(-1).ok,false);
  assert.equal(timers.length,0);
  assert.equal(ctx.supportSession.busy,false);
});
test('A missing or reassigned ticket cannot receive a stale draft',async()=>{
  const {ctx,requests}=session();
  ctx.supportRows=[];await ctx.sendSupportReply();
  ctx.supportRows=[{id:37,telegram_id:9}];await ctx.sendSupportReply();
  assert.equal(requests.length,0);
});
