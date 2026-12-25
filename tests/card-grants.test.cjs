const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function source(name){
  const n=html.indexOf('function '+name+'(');
  assert.ok(n>0,name);
  return html.slice(html.slice(n-6,n)==='async '?n-6:n,html.indexOf('\n}',n)+2);
}
function setup(values={}){
  const c=vm.createContext(values);
  const names=['grantReceipt','bulkStillCurrent','grantRecipient','grantCard','grantPayload','cardSendLast','grantUncertain','submitGrant'];
  vm.runInContext('const unconfirmedGrants=new Set();\n'+names.map(source).join('\n'),c);
  return c;
}
const users=[{id:7,telegram_id:-105,name:'Ирина'},{id:8,telegram_id:106,linked_accounts:{owner_user_id:7}}];
const target={user_id:7,telegram_id:-105};
test('Grant receipts distinguish one exact card and a non-empty pack of variable size',()=>{
  const {grantReceipt:ok}=setup();
  const single={status:'ok',cards:['a'],single:true};
  assert.ok(ok(single,'a'));
  for(const bad of [{},null,{...single,single:false},{...single,cards:['b']},{...single,status:'error'},{...single,cards:['a','a']}])assert.equal(ok(bad,'a'),false);
  assert.equal(ok(single,''),false);
  for(const cards of [['a'],['b','c'],['a','b','a','c']])assert.ok(ok({...single,single:false,cards},''));
  for(const cards of [[],[{}],[' '],['c',null]])assert.equal(ok({...single,single:false,cards},''),false);
});
test('Addresses must still point to the same primary card',()=>{
  const c=setup({bulkTarget:u=>u});
  assert.equal(c.grantRecipient(users,target),users[0]);
  assert.equal(c.grantRecipient(users,{user_id:8,telegram_id:106}),null);
  assert.equal(c.grantRecipient(users,{user_id:7,telegram_id:106}),null);
  assert.equal(c.grantRecipient([...users,{id:9,telegram_id:-105}],target),null);
});
test('Obsolete last-recipient suggestions cannot silently follow reassigned addresses',()=>{
  let saved;
  const c=setup({allUsers:users,bulkUsersReady:()=>true,bulkTarget:u=>({user_id:u.id,telegram_id:u.telegram_id}),localStorage:{getItem:()=>JSON.stringify(saved)}});
  saved={telegram_id:-105,name:'Другое имя'};
  assert.equal(c.cardSendLast(),null);
  saved={telegram_id:-105,name:'Ирина'};
  assert.equal(c.cardSendLast().user_id,7);
  saved={...target,user_id:10};
  assert.equal(c.cardSendLast(),null);
});
test('A missing or unsaved card never becomes a random pack',()=>{
  const manualGift={target,key:'a'},direct={target,key:'a'};
  const select={selectedIndex:1,value:'a'};
  const c=setup({manualGift,allUsers:users,cardTypes:[{key:'a'},{key:'new',_unsaved:true}],grantCatalogState:'ready',
    bulkUsersReady:()=>true,giftOpen:()=>true,bulkTarget:u=>u,giftField:()=>select});
  assert.equal(c.grantPayload(manualGift).card_key,'a');
  select.value='';select.selectedIndex=-1;
  assert.equal(c.grantPayload(manualGift),null);
  for(const key of ['new','missing',''])assert.equal(c.grantPayload({...direct,key}),null);
  select.selectedIndex=0;manualGift.key='';
  assert.equal('card_key' in c.grantPayload(manualGift),false);
  c.grantCatalogState='loading';
  assert.equal(c.grantPayload(manualGift),null);
});
test('Uncertain grants survive a reload of this tab, including when storage is disabled in memory',()=>{
  const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
  const a=setup({sessionStorage:storage});
  a.grantUncertain('x',true);
  const b=setup({sessionStorage:storage});
  assert.ok(b.grantUncertain('x'));
  assert.ok(!b.grantUncertain('y'));
  b.grantUncertain('x',false);
  assert.ok(!setup({sessionStorage:storage}).grantUncertain('x'));
  const d=setup();
  d.grantUncertain('x',true);assert.ok(d.grantUncertain('x'));
});
test('In-flight requests have a shared guard and never use automatic mutation retries',async()=>{
  let finish,n=0;
  const directGift={target,key:'a'},manualGift={target,key:'a'};
  const c=setup({activeGrant:null,directGift,manualGift,giftOpen:()=>true,grantCatalogState:'ready',bulkUsersReady:()=>true,bulkTarget:u=>u,allUsers:users,
    cardTypes:[{key:'a',title:'Карта'}],refreshGrantViews(){},giftField:()=>({focus(){},scrollIntoView(){}}),API:'',ADMIN_TOKEN:'test',rewardSignal:()=>undefined,
    fetch:async(path,opts)=>{n++;assert.equal(opts.retryMutation,false);await new Promise(r=>finish=r);return {ok:true,json:async()=>({})}}});
  const pending=c.submitGrant(directGift);
  await c.submitGrant(directGift);await c.submitGrant(manualGift);
  assert.equal(n,1);finish();await pending;
  assert.match(directGift.result,/не подтверждена/);
  assert.equal(c.activeGrant,null);
});
test('A saved login starts list loading after the script initializes its later state',async()=>{
  const start=html.indexOf('// Check if already unlocked');
  const end=html.indexOf('// Перетаскивание',start);
  assert.ok(start>0&&end>start);
  let count=0;
  vm.runInNewContext(html.slice(start,end),{
    ADMIN_TOKEN:'test',location:{hash:''},queueMicrotask,
    document:{getElementById:()=>({classList:{add(){}}})},loadAll:()=>count++
  });
  assert.equal(count,0);
  await Promise.resolve();
  assert.equal(count,1);
});
