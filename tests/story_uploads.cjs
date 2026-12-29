const test = require('node:test');
const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(__dirname + '/../index.html','utf8');
const code = html.slice(html.indexOf('function stWeb('),html.indexOf('function stValid(')) +
  html.slice(html.indexOf('function storyCancelUploads('),html.indexOf('async function storyDelete('));
function fixture(optimizeStory) {
  const elements = {}, requests = [], writes = [], save = {};
  const get = id => elements[id] ||= {dataset:{},value:''};
  const doc = {
    getElementById:get,
    querySelectorAll:()=>Object.values(elements).filter(x=>x.dataset.upload),
    querySelector:s=>s.includes('.popup-save') ? save : doc.querySelectorAll()[0]
  };
  const ctx = {document:doc, mockOptimize:optimizeStory, crypto:require('node:crypto'), agWrite:async(path,method,payload)=>{
    assert.equal(path,'admin/audio-upload-url');
    assert.equal(method,'POST');
    requests.push(payload);return {upload_url:'https://files.test/put',content_type:'video/mp4',public_url:'https://files.test/'+payload.ext};
  }, fetch:async(_,opts)=>{writes.push(opts.body);return {ok:true}}};
  const f = new Function(...Object.keys(ctx),code.replace("await import('./story-video-v305.js')", "({optimizeStory:mockOptimize})")+';return {storyUpload,storySave,storyCancelUploads}');
  return {...f(...Object.values(ctx)),get,save,requests,writes};
}
const source={name:'camera.mov',size:9000000};
const result={file:{name:'story.mp4',size:1500000},duration:10};
test('uploads optimized MP4 only after conversion and blocks early save',async()=>{
  let finish;
  const f=fixture(()=>new Promise(r=>finish=r));
  const pending=f.storyUpload(source,'video');
  await f.storySave();
  assert.equal(f.save.disabled,true);
  assert.equal(f.requests.length,0);
  finish(result);
  await pending;
  assert.equal(f.requests[0].ext,'mp4');
  assert.deepEqual(f.writes,[result.file]);
  assert.equal(f.get('st-duration').value,10);
  assert.equal(f.save.disabled,false);
});
test('failed conversion leaves old video intact and never sends original',async()=>{
  const f=fixture(async()=>{throw Error('codec')});
  f.get('st-video-url').value='old';
  await f.storyUpload(source,'video');
  await f.storySave();
  assert.equal(f.get('st-video-url').value,'old');
  assert.equal(f.requests.length,0);
  assert.equal(f.save.disabled,true);
});
test('stale conversion cannot replace another selection or a closed editor',async()=>{
  let finish;
  const f=fixture(file=>file===source?new Promise(r=>finish=r):result);
  const old=f.storyUpload(source,'video');
  await f.storyUpload({...source},'video');
  finish(result);await old;
  const closing=f.storyUpload(source,'video');
  f.storyCancelUploads();finish(result);await closing;
  assert.deepEqual(f.writes,[result.file]);
});
