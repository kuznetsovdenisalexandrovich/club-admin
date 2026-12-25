const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function source(name){
  const n=html.indexOf('function '+name+'(');
  assert.ok(n>0,name);
  return html.slice(html.slice(n-6,n)==='async '?n-6:n,html.indexOf('\n}',n)+2);
}
function setup(steps){
  const calls=[],events=[],box={disabled:false,checked:true},cardsSwitch={version:0,value:true,saving:false};
  const c=vm.createContext({
    API:'',ADMIN_TOKEN:'test',cardsSection:'settings',cardsPopupOpen:()=>true,cardsSwitch,
    document:{getElementById:()=>box},confirm:()=>true,rewardSignal:()=>undefined,
    restoreCardsSwitchFocus(){},
    renderCardsSwitch(value,message,retry){
      cardsSwitch.value=value;
      events.push({value,message,retry});
    },
    admJson:async(path,opts)=>{
      calls.push({path,opts});
      const result=steps.shift();
      if(result instanceof Error)throw result;
      return result;
    },
    events,calls,box
  });
  vm.runInContext(['cardsSwitchValue','readCardsSwitch','cardsSwitchVisible','loadCardsMasterSwitch','toggleCardsEnabled'].map(source).join('\n'),c);
  return c;
}
const on={cards_enabled:true},off={cards_enabled:false};
test('Explicit cards settings only, including legacy 0/1',()=>{
  const {cardsSwitchValue:value}=setup([]);
  for(const v of [true,'1',1])assert.equal(value({cards_enabled:v}),true);
  for(const v of [false,'0',0])assert.equal(value({cards_enabled:v}),false);
  for(const v of [null,{},[],{detail:'offline'},{cards_enabled:'false'},{cards_enabled:null}])assert.throws(()=>value(v));
});
test('A previous read cannot overwrite a newer setting',async()=>{
  let end;
  const c=setup([new Promise(ok=>end=ok),off]);
  const first=c.loadCardsMasterSwitch();await c.loadCardsMasterSwitch();
  end(on);await first;
  assert.equal(c.cardsSwitch.value,false);
  assert.ok(c.calls.every(({opts})=>opts.cache==='no-store'));
});
test('Cancel, stale state and failed preflight send no settings updates',async()=>{
  for(const step of [off,{},Error('offline')]){
    const c=setup([step]);
    await c.toggleCardsEnabled(false);
    assert.equal(c.calls.length,1);assert.equal(c.calls[0].path,'/settings');
    assert.equal(c.cardsSwitch.value,step===off?false:null);
  }
  const c=setup([]);c.confirm=()=>false;
  await c.toggleCardsEnabled(false);
  assert.equal(c.calls.length,0);assert.equal(c.box.checked,true);
});
test('Leaving before the write cancels the change',async()=>{
  let end;
  const c=setup([new Promise(ok=>end=ok)]);
  const task=c.toggleCardsEnabled(false);c.cardsSwitch.version++;c.cardsSection='sim';end(on);await task;
  assert.equal(c.calls.length,1);assert.equal(c.cardsSwitch.saving,false);
});
test('Only the flag is sent once and the final read wins over any response',async()=>{
  for(const [reply,actual] of [[Error('lost'),off],[Error('reject'),on],[off,on],[{},off]]){
    const c=setup([on,reply,actual]);
    const task=c.toggleCardsEnabled(false);
    await c.toggleCardsEnabled(false);await c.loadCardsMasterSwitch();await task;
    assert.equal(c.calls.length,3);
    const {opts}=c.calls[1];assert.equal(opts.method,'POST');assert.equal(opts.retryMutation,false);
    assert.deepEqual(JSON.parse(opts.body),off);assert.equal(c.cardsSwitch.value,actual.cards_enabled);
    assert.equal(c.box.disabled,false);
  }
});
test('When verification fails, recovery reads without replaying the POST',async()=>{
  const c=setup([on,off,Error('offline'),off]);
  await c.toggleCardsEnabled(false);
  assert.equal(c.cardsSwitch.value,null);assert.equal(c.events.at(-1).retry,true);assert.ok(c.box.disabled);
  await c.toggleCardsEnabled(false);await c.loadCardsMasterSwitch();
  assert.equal(c.cardsSwitch.value,false);
  assert.equal(c.calls.filter(x=>x.opts.method==='POST').length,1);
});
