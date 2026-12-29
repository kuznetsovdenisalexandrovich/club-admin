const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function editor(){
  const pages=[{slot:'cover',layout:'cover'},{slot:'toc',layout:'toc'},
    {slot:'a',layout:'list',items:[{id:7,title:'Текст "А"',text:'А'}]},
    {slot:'b',layout:'idea',event_id:8,title:'Б',text:'Фраза'}];
  const d={pages,hidden_pages:[]},s={id:1,row:{status:'draft',slug:'one'},notes:new Map()};
  const c=vm.createContext({dgEdPages:pages,dgSession:s,agObject:x=>x&&typeof x==='object'&&!Array.isArray(x)});
  for(const name of ['agRequire','dgeData','dgeCurrent','dgeConfirmed','dgeMovable','dgEdFindItem','dgeEqualItem','dgeSaveNote','dgeClearWait','dgEdPage']){
    const start=html.search(new RegExp('^(?:async )?function '+name+'\\(','m'));
    assert(start>=0,name);
    const next=html.slice(start+1).search(/\n(?:async )?function /);
    vm.runInContext(html.slice(start,start+1+next),c);
  }
  return {c,d,s};
}
test('rejects empty previews and duplicate visible or hidden slots',()=>{
  const {c,d}=editor();
  assert.equal(c.dgeData(d),d);
  assert.throws(()=>c.dgeData({...d,pages:[]}));
  assert.throws(()=>c.dgeData({...d,hidden_pages:[{slot:'a'}]}));
});
test('keeps quotes and edits the original event, excluding schedule items',()=>{
  const {c,d}=editor();
  d.pages[2].items.push({type:'schedule',id:10});
  assert.equal(c.dgEdFindItem(7).title,'Текст "А"');
  assert.equal(c.dgEdFindItem(10),null);
  assert.equal(c.dgEdFindItem(8).text,'Фраза');
});
test('rejects a stale item or a change of publication state',()=>{
  const {c,d,s}=editor(),op={kind:'event',id:7};
  assert(!c.dgeCurrent(s,op,{r:{...s.row,status:'published'},d}));
  const newer=structuredClone(d);
  newer.pages[2].items[0].text='Новая версия';
  assert(!c.dgeCurrent(s,op,{r:s.row,d:newer}));
});
test('cleared note and omitted note match during structural edits',()=>{
  const {c,d,s}=editor(),fresh=structuredClone(d);
  d.pages[2].note='';
  assert(c.dgeCurrent(s,{slot:'a',kind:'page',body:{action:'down'}},{r:s.row,d:fresh}));
});
test('move needs actual adjacent swap excluding cover and contents',()=>{
  const {c,d}=editor(),op={body:{action:'down',slot:'a'},before:c.dgeMovable(d.pages)};
  assert(!c.dgeConfirmed(op,{d}));
  d.pages.push(d.pages.splice(2,1)[0]);
  assert(c.dgeConfirmed(op,{d}));
});
test('reset needs explicit receipt without order',()=>{
  const {c,d}=editor(),op={body:{action:'reset_order'}};
  assert(!c.dgeConfirmed(op,{d}));
  op.reply={status:'ok',edits:{order:['b','a']}};
  assert(!c.dgeConfirmed(op,{d}));
  op.reply.edits={};
  assert(c.dgeConfirmed(op,{d}));
});
test('notes queue across fields sends the latest edit once',async()=>{
  const {c,s}=editor(),sent=[];
  const field=value=>({value,saved:'',notice:{}});
  const first=field('Один'),second=field('Два');
  s.notes.set('a',first);s.notes.set('b',second);
  c.agWrite=async(path,method,{slot,text})=>{
    sent.push([slot,text]);return {status:'ok',edits:{notes:{[slot]:text}}};
  };
  const save=k=>c.dgEdPage(k,'note','',s.notes.get(k));
  const jobs=[save('a'),save('b')];second.value='Три';jobs.push(save('b'));
  await Promise.all(jobs);
  assert.deepEqual(sent,[['a','Один'],['b','Три']]);
  assert.equal(s.notesBusy,null);
});
test('3001 characters stay in the field and never reach server truncation',async()=>{
  const {c,s}=editor(),n={value:'ю'.repeat(3001),saved:'',notice:{}};
  s.notes.set('a',n);let writes=0,error='';
  c.dgeNoteError=(_s,_k,_n,msg)=>error=msg;
  c.agWrite=async()=>{writes++};
  await c.dgeSaveNote(s,'a',n);
  assert.equal(writes,0);assert.match(error,/3000/);assert.equal(n.value.length,3001);
});
test('unconfirmed note uses readback and never blindly resends',async()=>{
  const {c,s,d}=editor(),n={value:'Правка',saved:'',notice:{}};
  s.notes.set('a',n);let writes=0;
  c.agWrite=async()=>{writes++;return null};
  c.dgeRead=async()=>{d.pages[2].note=n.value;return {d}};
  await c.dgeSaveNote(s,'a',n);
  assert.equal(writes,1);assert.equal(n.saved,'Правка');
});
