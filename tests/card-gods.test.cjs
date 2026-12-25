const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const section=html.slice(html.indexOf('const godPanel='),html.indexOf('/* Аргумент для inline-обработчика.',html.indexOf('const godPanel=')));
const mottos=html.slice(html.indexOf('function mottosToText('),html.indexOf('\n}',html.indexOf('function textToMottos('))+2);
function setup(extra={}){
  const c=vm.createContext({godExpanded:null,godsList:[],godsOrphans:[],cardsSection:'gods',cardsPopupOpen:()=>true,API:'',ADMIN_TOKEN:'test',
    rewardSignal:()=>undefined,...extra});
  vm.runInContext(section+'\n'+mottos+'\nthis.panel=godPanel;',c);
  return c;
}
const row={name:'Арес',description:'Исходный текст',subtitle:'',image_url:'',published:false,sort_order:0,cards_count:2,mottos:[]};
const data=(gods=[])=>({gods,orphan_gods:[]});
test('Reject incomplete lists and conflicting names, allow empty descriptions and zero order',()=>{
  const read=setup().godResponse;
  for(const d of [{},null,{gods:[]},data([null]),data([row,row]),data([{...row,published:0}]),{gods:[row],orphan_gods:['Арес']}])assert.throws(()=>read(d));
  assert.equal(read(data([row])).gods[0].sort_order,0);
  assert.equal(read(data()).gods.length,0);
});
test('A later visit wins even if background suggestions arrive last',async()=>{
  const pending=[],c=setup({document:{getElementById:()=>({replaceChildren(){}})},rewardNode(){}});
  c.readGods=()=>new Promise(ok=>pending.push(ok));let renders=0;c.renderGods=()=>renders++;
  const first=c.loadGods(),next=c.loadGods();
  pending[1](data([row]));await next;
  pending[0](data());await first;
  assert.equal(renders,1);assert.equal(c.godsList[0].name,row.name);
});
test('A draft is local and an occupied name cannot trigger an upsert',async()=>{
  const c=setup({godsList:[row]});
  c.panel.ready=true;c.openGodEditor=n=>c.godExpanded=n;
  c.addGod();assert.equal(c.godsList.length,1);assert.ok(c.panel.local._new);
  let warning='';c.godPayload=()=>row;c.godNotice=v=>warning=v;c.changeGod=()=>assert.fail();
  await c.saveGod('');assert.match(warning,/уже есть/);
});
test('Order zero survives. Invalid order, malformed or oversized mottos stop before submission',()=>{
  const fields={name:'Арес',subtitle:'',description:'тест',image:'',sort:'0',mottos:'Тень | Девиз'};
  const c=setup({document:{getElementById:id=>({value:fields[id.slice(3)]})}});
  assert.equal(c.godPayload().sort_order,0);assert.equal(c.godPayload().mottos[0].shadow,'Тень');
  for(const v of ['','1.2','2abc','2147483648']){fields.sort=v;assert.throws(c.godPayload)}
  fields.sort='1';
  for(const v of ['Тень | ','а'.repeat(201),'а\n'.repeat(41)]){fields.mottos=v;assert.throws(c.godPayload)}
});
test('A concurrently changed record blocks deletion and updates before a write',async()=>{
  const c=setup({godsList:[row]});let notices=[];
  c.godBusy=()=>{};c.godNotice=v=>notices.push(v);
  c.readGods=async()=>data([{...row,published:true}]);
  let writes=0;c.fetch=async()=>writes++;
  for(const action of [null,row])await c.changeGod(row.name,action);
  assert.equal(writes,0);assert.equal(notices.filter(v=>v.includes('отменено')).length,2);
});
test('A lost write reply can only be checked by reading, preserving the draft on failure',async()=>{
  const c=setup({godsList:[row],godExpanded:row.name});let writes=0,reads=0,opts;
  c.godBusy=b=>c.panel.busy=b;c.godNotice=()=>{};
  c.readGods=async()=>{if(++reads===1)return data([row]);throw Error('offline')};
  c.fetch=async(url,o)=>{writes++;opts=o;throw Error('lost')};
  await c.changeGod(row.name,{...row,description:'Новая версия'});
  assert.equal(opts.retryMutation,false);assert.equal(opts.method,'POST');
  await c.saveGod(row.name);await c.checkGodResult();
  assert.equal(writes,1);assert.equal(reads,3);assert.ok(c.panel.pending);assert.equal(c.godExpanded,row.name);
});
