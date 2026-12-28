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
  const ctx=vm.createContext({seasonUrl:p=>p,rewardSignal:()=>undefined,...overrides});
  vm.runInContext(section('const RU_TRANSLIT =','function bulkGodByTail')+
    section('function sgSlug(', 'function sgWords(')+
    section('const decorChanged=', 'function decorSay(')+
    section('var PK_SLOTS =','function showPacksTab('),ctx);
  return ctx;
}
const pair={god:'Афина',series:'winter'};
const row={god:pair.god,slots:9,poster_url:'art',texts:{role:'А'},layout:{}};
test('poster files are sorted by trailing numbers and fill only the missing plates',()=>{
  const c=setup();
  for(let n=5;n<=9;n++){
    const files=Array.from({length:n},(_,i)=>({name:'GPT (21) арт'+(i?' ('+(i+8)+')':'')+'.png'}));
    const {byslot,filled}=c.pkLayout(files.slice().reverse());
    assert.equal(byslot.scene,files[0]);assert.equal(byslot.frame,files[1]);
    assert.equal(byslot.behind,files[n-3]);assert.equal(byslot.qr,files[n-2]);
    assert.equal(byslot.fx,files[n-1]);assert.equal(filled.length,9-n);
  }
  for(const n of [0,4,10])assert.ok(c.pkLayout(Array(n).fill({name:'x'})).error);
});
test('editing the season selector cannot relabel a draft or make an unchanged draft dirty',()=>{
  const c=setup({pair,document:{getElementById:id=>({value:id==='pk-series'?'other':''})}});
  vm.runInContext('pstEditor=pair;pair.ready=true',c);
  assert.equal(c.pstBody(true).series_key,'winter');
  assert.equal(c.pstBody(true).god,'Афина');
  assert.equal(vm.runInContext('pstCurrent(pair)',c),false);
});
test('a stale season, malformed response or duplicate god cannot look like an empty catalog',async()=>{
  for(const d of [{},{series_key:'',gods:[]},{series_key:'winter',gods:[row,row]}]){
    await assert.rejects(setup({seasonRead:async()=>d}).pstReadRows('winter'));
  }
  const c=setup({seasonRead:async()=>({series_key:'winter',gods:[]})});
  assert.equal((await c.pstReadRows('winter')).length,0);
  await assert.rejects(c.pstReadRows('bad key'));
});
test('pack requires its own series and nine distinct slots even when empty',async()=>{
  const d={god:pair.god,series_key:pair.series};
  const c=setup({seasonRead:async()=>d});
  const slots=Array.from(c.PK_SLOTS,slot=>({slot,loaded:false,geometry:{},url:''}));
  d.slots=slots;
  assert.equal(Object.keys(await c.pstLoadPack(pair)).length,9);
  await assert.rejects(c.pstLoadPack({...pair,series:''}));
  for(const wrong of [slots.slice(1),slots.map(()=>slots[0]),[{...slots[0],loaded:true},...slots.slice(1)]]){
    d.slots=wrong;await assert.rejects(c.pstLoadPack(pair));
  }
});
test('an interrupted upload cannot silently replay or acknowledge another slot',async()=>{
  for(const reason of ['lost','other','rejected']){
    let calls=0;
    const c=setup({fetch:async(url,opts)=>{
      calls++;assert.equal(opts.retryMutation,false);
      assert.equal(JSON.parse(opts.body).series_key,'winter');
      if(reason==='lost')throw Error('offline');
      return {ok:reason==='other',status:reason==='other'?200:400,json:async()=>({status:'ok',god:pair.god,series_key:'winter',slot:'scene',url:'a',geometry:{}})};
    }});
    c.pkReadFile=async()=>'data:';
    const e={...pair,batch:{}};
    await assert.rejects(c.pkSend(e,'frame',{name:'test.png'}));
    assert.equal(calls,1);assert.equal(!!e.batch.unknown,reason!=='rejected');
  }
});
test('layout changes and colliding server keys stop an overwrite before saving',async()=>{
  const data={series_key:pair.series,gods:[row]},e={...pair,row};
  const c=setup({seasonRead:async()=>data});
  await c.pstCheckRow(e);
  data.gods=[{...row,layout:{art_url:'changed'}}];await assert.rejects(c.pstCheckRow(e));
  data.gods=[row,{...row,god:row.god+'!'}];await assert.rejects(c.pstCheckRow(e));
});
test('template readback checks nested geometry, manual art and text, allowing a server motto',()=>{
  const c=setup();
  const body={layout:{frame:{scale:.8,dx:0}},art_url:'portrait',motto:'',role:'A',behind:'',archetype:''};
  const saved={poster_url:'image',layout:{art_url:'portrait',frame:{dx:0,scale:.8}},texts:{motto:'Из базы',role:'A',behind:'',archetype:''}};
  assert.ok(c.pstSaved(saved,body));
  for(const change of [{art_url:''},{motto:'явный'},{role:'B'},{layout:{frame:{scale:.7,dx:0}}}])assert.ok(!c.pstSaved(saved,{...body,...change}));
  assert.ok(!c.pstSaved({...saved,poster_url:''},body));
});
