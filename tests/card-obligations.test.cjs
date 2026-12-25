const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function source(name){
  const n=html.indexOf('function '+name+'(');
  assert.ok(n>0,name);
  return html.slice(html.slice(n-6,n)==='async '?n-6:n,html.indexOf('\n}',n)+2);
}
const item={id:37,telegram_id:789,card_key:'alpha',name:'Ирина',card_title:'Сила слова',fulfilled:false};
function setup(read,write){
  const events=[];
  const c=vm.createContext({
    API:'',ADMIN_TOKEN:'test',rewardSignal:()=>undefined,
    cardQueue:{rows:[item],visit:1},cardsPopupOpen:()=>true,cardsSection:'todo',
    queueNotice(){},setTodoCount(){},document:{getElementById:()=>({querySelectorAll:()=>[],replaceChildren(){}})},
    confirm:()=>true,events,
    renderCardQueue:(rows,message)=>events.push({rows,message}),
    queueReadError:error=>events.push({error}),
    admJson:(path,opts)=>opts.method==='POST'?write(path,opts):read(path,opts)
  });
  vm.runInContext(['admUtcDate','queueContact','queueIdentity','queueOpened','queueMatch','readCardQueue','loadCardsQueue','markCardFulfilled'].map(source).join('\n'),c);
  return c;
}
test('Opening date uses the Moscow day for UTC and offset timestamps',()=>{
  const c=setup();
  for(const time of ['2026-12-31T21:15:00','2026-12-31T21:15:00Z','2027-01-01T00:15:00+03:00'])
    assert.equal(c.queueOpened(time),'Открыта 01.01.2027');
  assert.equal(c.queueOpened(null),'');
  assert.equal(c.queueOpened('invalid'),'');
});
test('Reject malformed or duplicate rows before showing any action',async()=>{
  for(const rows of [{},[item,item],[null],[{...item,id:1.2}],[{...item,fulfilled:'false'}],[{...item,telegram_id:null}],[{...item,card_key:''}]]){
    await assert.rejects(setup(()=>rows).readCardQueue());
  }
});
test('Do not write a changed, missing or already completed obligation',async()=>{
  for(const rows of [[],[{...item,card_key:'new'}],[{...item,telegram_id:999}],[{...item,fulfilled:true}],[{...item,card_title:'Новое'}]]){
    let writes=0;
    const c=setup(()=>rows,()=>writes++);
    await c.markCardFulfilled(37);
    assert.equal(writes,0);assert.equal(c.events[0].rows,rows);
  }
});
test('Duplicate clicks and loss of a successful reply trigger only one mutation',async()=>{
  let done,writes=0,request;
  const c=setup(()=>[{...item,fulfilled:writes>0}],(path,opts)=>{
    writes++;request={path,opts};return new Promise((ok,fail)=>{done=fail});
  });
  const first=c.markCardFulfilled(37);
  await c.markCardFulfilled(37);
  await c.loadCardsQueue();
  assert.equal(writes,1);
  assert.match(request.path,/fulfill\/37\?/);
  assert.equal(request.opts.retryMutation,false);
  done(Error('offline'));await first;
  assert.equal(c.events.length,1);assert.equal(c.events[0].rows[0].fulfilled,true);
  assert.equal(c.cardQueue.busy,false);
});
test('OK without evidence of this obligation being fulfilled never counts as success',async()=>{
  for(const after of [[],[item],[{...item,telegram_id:888,fulfilled:true}],null]){
    let count=0;
    const c=setup(()=>count++?after:[item],()=>({status:'ok'}));
    await c.markCardFulfilled(37);
    assert.equal(count,2);assert.ok(c.events[0].error||c.events[0].message);
  }
});
test('Closing the tab during the preflight cancels the write',async()=>{
  let writes=0;
  const c=setup(()=>[item],()=>writes++);
  const req=c.markCardFulfilled(37);
  c.cardQueue.visit++;await req;
  assert.equal(writes,0);
});
test('Concurrent reads share failure handling',async()=>{
  let reads=0;
  const c=setup(()=>{reads++;throw Error('offline')});
  await Promise.all([c.loadCardsQueue(),c.loadCardsQueue()]);
  assert.equal(reads,1);assert.equal(c.events.length,1);assert.ok(c.events[0].error);
});
