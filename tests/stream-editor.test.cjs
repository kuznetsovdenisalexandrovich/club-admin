const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=html.slice(html.indexOf('const streamEl='),html.indexOf("streamEl('retry').onclick=loadStreamsList"));
const original={stream_key:'sales_p03',title:'Название',description:'Строка 1\nСтрока 2',image_url:'https://example.test/1.jpg'};
const action={method:'PUT',key:original.stream_key,original,patch:{title:'Новое'}};
function editor(){
  const nodes={},notices=[],writes=[];
  const ctx=vm.createContext({
    document:{activeElement:{},body:{},getElementById:id=>nodes[id]??={classList:{contains:()=>true}}},
    agRequire:ok=>{if(!ok)throw Error('invalid')},URL,
    agWrite:async(...args)=>{writes.push(args);return null}
  });
  vm.runInContext(code,ctx);
  ctx.streamNotice=text=>notices.push(text);ctx.streamLock=()=>{};
  ctx.streamRender=rows=>{ctx.updated=rows};
  ctx.streamForm=v=>{ctx.selected=v};
  ctx.initial=original;vm.runInContext('streamRows=[initial];streamEditing=initial',ctx);
  return {ctx,writes,notices};
}
test('only changed stream fields are sent, with the original key',()=>{
  const {ctx}=editor();
  const patch=ctx.streamPatch({...original,title:' Новое ',stream_key:'unrelated'},original,true);
  assert.deepEqual({...patch},{title:'Новое'});
  assert.equal(ctx.streamConflict(action,{...original,image_url:'other'}),'');
  assert.ok(ctx.streamConflict(action,{...original,title:'Changed elsewhere'}));
});
test('malformed, incomplete and duplicate streams never count as an empty catalogue',()=>{
  const {ctx}=editor();
  for(const payload of [{},null,[{}],[{stream_key:'x',title:'X'}],[original,original]]){
    assert.throws(()=>ctx.streamCatalogue(payload));
  }
  assert.equal(ctx.streamCatalogue([]).length,0);
  assert.equal(ctx.streamCatalogue([{...original,image_url:null}])[0].image_url,'');
});
test('stream key, title and cover constraints keep valid boundary cases',()=>{
  const {ctx}=editor();
  assert.equal(ctx.streamProblem({stream_key:'a'.repeat(50),title:'Я'.repeat(300),image_url:'data:image/png;base64,AAAA'}),'');
  for(const patch of [{stream_key:'../x'},{stream_key:'a'.repeat(51)},{title:'я'.repeat(301)},{image_url:'bad input'}]){
    assert.ok(ctx.streamProblem(patch));
  }
});
test('lost update reconciles by key without replay or resetting a changed cover',async()=>{
  const {ctx,writes}=editor();
  const newer={...original,image_url:'https://example.test/2.jpg'};
  ctx.streamRead=async()=>[writes.length?{...newer,...action.patch}:newer];
  await Promise.all([ctx.streamWrite(action),ctx.streamWrite(action)]);
  assert.equal(writes.length,1);assert.equal(ctx.selected,null);
  assert.equal(ctx.updated[0].image_url,newer.image_url);
});
test('refresh failure after a write makes retry read-only',async()=>{
  const {ctx,writes}=editor();
  ctx.streamRead=async()=>{if(writes.length)throw Error('offline');return [original]};
  await ctx.streamWrite(action);await ctx.streamWrite(action);
  assert.equal(writes.length,1);assert.equal(ctx.selected,undefined);
  ctx.streamRead=async()=>[{...original,...action.patch}];
  await ctx.loadStreamsList();
  assert.equal(ctx.selected,null);assert.equal(writes.length,1);
});
test('a concurrent change prevents deletion and an unrelated deletion preserves the form',async()=>{
  const {ctx,writes}=editor();
  const other={...original,stream_key:'another'};
  ctx.streamRead=async()=>[{...original,description:'changed'},other];
  await ctx.streamWrite({method:'DELETE',key:original.stream_key,original});
  assert.equal(writes.length,0);
  ctx.streamRead=async()=>writes.length?[original]:[original,other];
  await ctx.streamWrite({method:'DELETE',key:other.stream_key,original:other});
  assert.equal(writes.length,1);assert.equal(ctx.selected,undefined);
});
