const test=require('node:test');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(__dirname+'/../index.html','utf8');
function section(start,end){
  const i=html.indexOf(start),j=html.indexOf(end,i);
  assert.ok(i>=0&&j>i);
  return html.slice(i,j);
}
const policy=section('function admUtcDate(','\n}')+'}\n'+
  section('function stWeb(','function stValid(')+
  section('function stMoscow(','function stList(')+
  section('function stSame(','function stLock(');
const {stWeb,stMoscow,stExpiry,stMatch,stSame}=new Function('agId',policy+
  'return {stWeb,stMoscow,stExpiry,stMatch,stSame}')(n=>Number.isSafeInteger(n)&&n>0);
const sample={id:1,title:'Занятие "Цена"',sort_order:10,views:4,dones:2,active:true,
  expires_at:'2026-12-31T23:59:59.987654',video_url:'https://files.test/bucket/stories/a.mp4'};
test('unchanged Moscow expiry preserves the exact UTC instant across New Year',()=>{
  assert.equal(stMoscow(sample.expires_at).slice(0,19),'2027-01-01T02:59:59');
  assert.equal(stExpiry('2027-01-01',sample.expires_at),sample.expires_at);
  assert.equal(stExpiry('2027-01-02',sample.expires_at),'2027-01-01T23:59:59.987654');
});
test('date-only entry keeps midnight UTC semantics and may be cleared',()=>{
  assert.equal(stExpiry('2028-02-29',null),'2028-02-29T00:00:00');
  assert.equal(stExpiry('',sample.expires_at),null);
  assert.equal(stExpiry('2028-03-01','2028-02-29T00:00:00'),'2028-03-01T00:00:00');
});
test('platform addresses must be HTTPS without credentials',()=>{
  assert.ok(stWeb('https://example.test/путь?a=one&b=two'));
  for(const s of ['http://example.test','https:///oops','https://foo@example.test','https://a:b@example.test','https://a.test/ a','https://host.test/'+'x'.repeat(2048),null])assert.equal(stWeb(s),false);
});
test('counters do not invalidate edits but a parallel change does',()=>{
  assert.ok(stSame({...sample,views:12,dones:5},sample));
  for(const change of [{title:'Занятие'},{sort_order:20},{active:false},{expires_at:null},{cta_url_vk:'https://vk.test'}])
    assert.equal(stSame({...sample,...change},sample),false);
  assert.equal(stSame(undefined,sample),false);
});
test('renewable media link must refer to the same storage object',()=>{
  assert.ok(stSame({...sample,video_url:'https://api.test/media/stories/a.mp4'},sample));
  assert.equal(stSame({...sample,video_url:'https://api.test/media/stories/b.mp4'},sample),false);
});
test('create requires a new returned ID and persisted contents',()=>{
  const op={kind:'save',body:sample,prior:new Set([1])};
  const rows=[sample,{...sample,id:2}];
  assert.equal(stMatch(op,rows),false);
  op.result={id:1};assert.equal(stMatch(op,rows),false);
  op.result={id:2};assert.ok(stMatch(op,rows));
  assert.equal(stMatch(op,[{...sample,id:2,active:false}]),false);
});
test('delete and reorder are checked against the entire list',()=>{
  const del={kind:'delete',id:1},move={kind:'move',body:{ids:[2,1]}};
  assert.equal(stMatch(del,[sample]),false);
  assert.ok(stMatch(del,[]));
  assert.equal(stMatch(move,[{id:2}]),false);
  assert.equal(stMatch(move,[sample,{id:2}]),false);
  assert.ok(stMatch(move,[{id:2},sample]));
});
