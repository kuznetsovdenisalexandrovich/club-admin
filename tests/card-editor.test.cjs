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
  const ctx=vm.createContext({URL,location:{href:'https://example.test/'},rewardSignal:()=>undefined,
    seasonUrl:x=>x,confirm:()=>true,reviewCatalog:rows=>rows,...overrides});
  vm.runInContext(section('var cardForm=null;', '/* ── Очередь личного участия')+
    section('function cfBecomeSaved(', 'async function uploadCardArt('),ctx);
  return ctx;
}
const row={key:'one',title:'Афина',active:true,rarity:'rare',created_at:'v1',weight:100,theme:'light',needs_review:true};
test('catalogue changes and an occupied creation key block submission',async()=>{
  const ctx=setup({seasonRead:async()=>[row]});
  await ctx.cfCheckCurrent({base:{...row},key:row.key});
  await assert.rejects(ctx.cfCheckCurrent({base:{...row,weight:0},key:row.key}),/изменилась/);
  await assert.rejects(ctx.cfCheckCurrent({base:{...row,created_at:'v2'},key:row.key}),/изменилась/);
  await assert.rejects(ctx.cfCheckCurrent({base:{_unsaved:true},key:'local'},'one'),/занят/);
});
test('deletion requires an absent row even after HTTP success',async()=>{
  const ctx=setup({seasonRead:async()=>[row],fetch:async(url,opts)=>{
    assert.equal(url,'catalog/one');assert.equal(opts.method,'DELETE');assert.equal(opts.retryMutation,false);
    return {ok:true};
  }});
  await assert.rejects(ctx.cfWrite({key:'one'},{remove:true}),/Удаление не подтверждено/);
});
test('a stale response cannot confirm changed fields',async()=>{
  const ctx=setup({seasonRead:async()=>[row]});
  for(const changes of [{active:false},{weight:1},{theme:'dark'},{needs_review:false}]){
    await assert.rejects(ctx.cfVerify({pending:{body:{...row,...changes}}}),/Сохранение не подтверждено/);
  }
});
test('lost reply uses one write and a catalogue read',async()=>{
  let posts=0,reads=0,finished=0;
  const ctx=setup({seasonRead:async()=>{reads++;return [row]},fetch:async(url,opts)=>{
    posts++;assert.equal(opts.retryMutation,false);throw Error('offline');
  }});
  ctx.cfFinish=()=>finished++;
  await ctx.cfWrite({key:'one'},{body:row});
  assert.deepEqual([posts,reads,finished],[1,1,1]);
});
test('manual verification never uploads the pending artwork',async()=>{
  const ctx=setup({seasonRead:async()=>[row]});let restored=false;
  ctx.cfBecomeSaved=()=>restored=true;
  ctx.cfCompleteArt=()=>assert.fail('unexpected upload');
  await ctx.cfVerify({pending:{body:row},art:{}},true);
  assert.equal(restored,true);
});
test('new artwork must be confirmed before a card becomes active',async()=>{
  const ctx=setup();let failed=false;
  ctx.cfSendArt=async()=>{throw Error('offline')};
  ctx.cfBecomeSaved=()=>failed=true;
  ctx.cfWrite=()=>assert.fail('unexpected activation');
  await ctx.cfCompleteArt({art:{}},row,true);
  assert.equal(failed,true);
});
test('only preview and full images belonging to the selected card count',()=>{
  const ctx=setup();
  assert.ok(ctx.cfArtMatches('https://example.test/media/cards/one.jpg','one',false,'jpg'));
  assert.ok(ctx.cfArtMatches('/media/cards/one-full.png','one',true,'png'));
  assert.ok(!ctx.cfArtMatches('/media/cards/one.png','one',true,'png'));
  assert.ok(!ctx.cfArtMatches('/media/cards/two-full.png','one',true,'png'));
});
