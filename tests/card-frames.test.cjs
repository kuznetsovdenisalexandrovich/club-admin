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
  const ctx=vm.createContext({seasonUrl:path=>path,rewardSignal:()=>undefined,...overrides});
  vm.runInContext(section('const FR_STYLE_ALIAS','async function frImage(')+
    section('const frEl=id=>','function frRenderPools(')+
    section('function frNextNumber(', 'async function frSizes('),ctx);
  return ctx;
}
const row={key:'winter',rarity:'rare',title:'Зима',active:true,season_key:'dec',frames_count:1};
const frame={key:'frame-light-winter-02',style:'light',set_key:'winter',active:true,url:'big',url_small:'small'};
const data={sets:[row],total_frames:1,pools:{'rare|light':1}};
test('manual numbering reserves inactive keys, skips gaps and ignores unrelated styles and prefixes',()=>{
  const ctx=setup();
  const next=rows=>ctx.frNextNumber(rows,'winter','light');
  assert.equal(next([]),1);
  assert.equal(next([frame]),3);
  assert.equal(next([frame,{key:'frame-light-winter-101',active:false},{key:'frame-light-winter-end-222'},{key:'frame-dark-winter-333'}]),102);
  assert.throws(()=>next([{key:'frame-light-winter-9007199254740991'}]));
});
test('bulk aliases and leading zeros map to the same key, invalid numbers and styles are skipped',()=>{
  const ctx=setup();
  for(const style of ['special','legendary','holo','terra']){
    const m=ctx.frParseName('FRAME-'+style+'-new_set-1-001-up.png');
    assert.equal(ctx.frKey(m.set,m.style,m.num),'frame-special-new_set-1-01');
  }
  for(const name of ['bad.png','frame-constructor-z-01.png','frame-light-z-9007199254740992.png','frame-light-'+'x'.repeat(61)+'-01.png'])assert.equal(ctx.frParseName(name),null);
});
test('catalogue counts all frames but coverage counts active sets and frames only',()=>{
  const ctx=setup();
  assert.equal(ctx.frCheckData(data,[frame]).frames.length,1);
  assert.doesNotThrow(()=>ctx.frCheckData({...data,pools:{}},[{...frame,active:false}]));
  assert.doesNotThrow(()=>ctx.frCheckData({...data,pools:{},sets:[{...row,active:false}]},[frame]));
  for(const bad of [{},{...data,total_frames:0},{...data,pools:{}},{...data,sets:[row,row]},{...data,sets:[{...row,frames_count:2}]}])assert.throws(()=>ctx.frCheckData(bad,[frame]));
});
test('unverified POST or DELETE does not report success and never replays automatically',async()=>{
  let count=0;
  const ctx=setup({seasonRead:async path=>path==='frames'?[frame]:data,admJson:async(path,options)=>{
    count++;assert.equal(options.retryMutation,false);throw new Error('lost');
  }});
  ctx.frApply=()=>{};
  await assert.rejects(ctx.frVerify('frames/'+frame.key,null,d=>!d.frames.length),/не подтверждён/);
  await assert.rejects(ctx.frVerify('framesets',{key:'winter',active:false},d=>!d.sets[0].active),/не подтверждён/);
  assert.equal(await ctx.frVerify('framesets',{key:'winter',active:true},d=>d.sets[0].active),null);
  assert.equal(count,3);
});
test('upload reconciliation checks the set, style and both image sizes',()=>{
  const ctx=setup(),item={key:frame.key,set:'winter',style:'light'};
  assert.equal(ctx.frMatches(frame,item),true);
  for(const patch of [{url:''},{url_small:''},{style:'dark'},{set_key:'dec'},{key:'other'}])assert.ok(!ctx.frMatches({...frame,...patch},item));
});
