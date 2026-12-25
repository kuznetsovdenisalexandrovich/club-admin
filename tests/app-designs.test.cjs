const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const source=html.slice(html.indexOf('const DESIGN_TITLES='),html.indexOf('async function designAdmin('));
function setup(fetch){
  const c=vm.createContext({fetch,ADMIN_TOKEN:'test',rewardSignal:()=>undefined});
  vm.runInContext(source,c);
  return c;
}
const rule={key:'terra',revision:4,price:2000,level:null};
const data={levels:[3,7],revision:5,items:{terra:{price:2000,level:null}}};
const user={id:1,telegram_id:-777};
const gift={key:'flow',grant:true};
const row={key:'flow',paid:false,earned:false,gift:true,available:false};
const receipt={owner:'-777',items:[row],vip:false};
test('Design prices and level choices respect the API ranges',()=>{
  const {designLevel,designPrice}=setup();
  for(const n of [1,100000000])assert.ok(designPrice(n));
  for(const n of [0,-5,1.5,NaN,'5',100000001])assert.ok(!designPrice(n));
  for(const n of [3,10000])assert.ok(designLevel(n));
  for(const n of [null,1,2,3.2,10001,'3'])assert.ok(!designLevel(n));
});
test('A matching design, price, level and newer revision are required',()=>{
  const {designMatches}=setup();
  assert.ok(designMatches(data,rule));
  for(const change of [{revision:5},{price:2001},{level:7},{key:'mono'}])
    assert.equal(designMatches(data,{...rule,...change}),false);
  for(const bad of [{},null,{...data,revision:'5'},{...data,items:{terra:{price:2000}}}])
    assert.equal(designMatches(bad,rule),false);
});
test('A partial catalog keeps valid styles independently of their order',()=>{
  const {designKeys}=setup();
  assert.deepEqual([...designKeys(data)],['terra']);
  assert.deepEqual([...designKeys(receipt,user)],['flow']);
  assert.deepEqual([...designKeys({...receipt,items:[row,row]},user)],[]);
});
test('A gift needs the correct account and matching style and gift flag, independently of access',()=>{
  const {designMatches}=setup();
  assert.ok(designMatches(receipt,gift,user));
  assert.ok(!designMatches(receipt,gift,{...user,telegram_id:777}));
  assert.ok(!designMatches({...receipt,owner:'None'},gift,user));
  assert.ok(!designMatches(receipt,{...gift,key:'terra'},user));
  const otherRights={...receipt,items:[{...row,paid:true,earned:true,available:true,gift:false}]};
  assert.ok(!designMatches(otherRights,gift,user));
  assert.ok(designMatches(otherRights,{...gift,grant:false},user));
  assert.ok(!designMatches({...receipt,items:[{...row,gift:undefined}]},{...gift,grant:false},user));
});
test('Design conflicts retain status, even when the response is unreadable',async()=>{
  for(const status of [409,422]){
    const c=setup(async()=>({ok:false,status,json:async()=>{if(status===409)return {detail:'Данные изменились'};throw Error()}}));
    await assert.rejects(c.designRequest('/rules',rule),{status});
  }
});
test('A failed design write cannot be replayed automatically as a second mutation',async()=>{
  const calls=[];
  const c=setup(async(path,options)=>{calls.push(options);throw Error('offline')});
  await assert.rejects(c.designRequest('/member/1',gift));
  assert.equal(calls.length,1);
  assert.equal(calls[0].retryMutation,false);
  assert.deepEqual(JSON.parse(calls[0].body),gift);
  assert.equal(calls[0].headers['X-Admin-Token'],'test');
});
