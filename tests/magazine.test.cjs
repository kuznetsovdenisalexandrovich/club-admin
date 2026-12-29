const test=require('node:test');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(__dirname+'/../index.html','utf8');
function section(start,end){
  const i=html.indexOf(start),j=html.indexOf(end,i);
  assert.ok(i>=0&&j>i);
  return html.slice(i,j);
}
const policy=section('const magFields=','function magRead(')+
  section('function magPayload(','function magPreview(')+
  section('function magCoverOK(','async function magSendCover(');
const {magData,magDateOK,magProblem,magSame,magPayload,magCoverOK}=new Function('agRequire',policy+
  'return {magData,magDateOK,magProblem,magSame,magPayload,magCoverOK}')(v=>assert.ok(v));
const form={issue_key:'vol01',number:'1',title:'Текст "название"',description:'Две\nстроки',folder:'',
  folder_pc:'',free:false,published:false,published_at:'29.02.2024',open_until:'2026-12-31',teaser_slug:'teaser'};
const row={...form,number:1,folder:'vol01',cover_url:'',open_now:true,deeplink:'https://t.me/club_bot/app?startapp=mag_vol01'};
const problem=change=>{
  const input={...form,...change};
  return magProblem(magPayload(input,{},null),input,null)?.[0];
};
test('empty list is distinct from incomplete, duplicated or malformed issues',()=>{
  const read=issues=>magData({issues,tile_cover:''});
  assert.equal(read([]).issues.length,0);
  assert.equal(read([row]).issues[0].issue_key,'vol01');
  for(const payload of [null,[{}],[row,row],[{...row,free:0}],[{...row,open_until:'2026-04-31'}]])
    assert.throws(()=>read(payload));
});
test('a tile key can never be used for an issue',()=>{
  for(const issue_key of ['','tile','a'.repeat(61),'a/b','a.b'])assert.equal(problem({issue_key}),'key');
  assert.equal(problem({issue_key:'v_2'}),undefined);
});
test('do not round queue position or publish a draft implicitly',()=>{
  for(const number of ['1.5','-1','abc','2147483648'])assert.equal(problem({number}),'number');
  const body=magPayload({...form,number:'0'},{},null);
  assert.equal(body.number,0);assert.equal(body.published,false);assert.equal(body.free,false);
});
test('check both calendar fields without local time conversion',()=>{
  assert.equal(magDateOK('2024-02-29'),true);
  assert.equal(problem({published_at:'29.02.2025'}),'date');
  assert.equal(problem({open_until:'2025-02-29'}),'open-until');
  assert.equal(problem({published_at:'',open_until:''}),undefined);
});
test('reject an entire URL in a Tilda path and preserve supported subpaths',()=>{
  assert.equal(problem({teaser_slug:'https://example.test/abc'}),'teaser');
  assert.equal(problem({folder_pc:'a/../b'}),'folder-pc');
  assert.equal(problem({folder:'x'.repeat(121)}),'folder');
  assert.equal(magPayload({...form,folder:'/first/second/'},{},null).folder,'first/second');
});
test('editing title preserves existing values and normalized textarea line endings',()=>{
  const original={...row,description:'Две\r\nстроки',published_at:'Весна 2026'};
  const initial={...form,published_at:'Весна 2026'};
  const body=magPayload({...initial,title:'Новое'},initial,original);
  assert.equal(body.description,original.description);
  assert.equal(body.published_at,original.published_at);
  assert.equal(magProblem(body,initial,original),undefined);
  assert.equal('cover_url' in body,false);
});
test('ignore derived flags and implicit folder but catch deleted and changed issues',()=>{
  assert.ok(magSame({...row,folder:'',open_now:false},row));
  assert.ok(!magSame(null,row));
  for(const diff of [{title:'Правка'},{published:true},{cover_url:'new'},{teaser_slug:''},{free:true},{number:2}])
    assert.equal(magSame(row,{...row,...diff}),false);
});
test('a cover URL can stay unchanged and requires an explicit matching receipt',()=>{
  const url='https://images.test/images/magazine/vol01.jpg';
  const op={key:'vol01',reply:{status:'ok',url}};
  assert.ok(magCoverOK(op,url));
  assert.ok(!magCoverOK({...op,reply:null},url));
  assert.ok(!magCoverOK({...op,key:'tile'},url));
  assert.ok(!magCoverOK(op,'https://images.test/images/magazine/vol02.jpg'));
});
