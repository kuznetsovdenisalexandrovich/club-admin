const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=html.slice(html.indexOf('const lectureOverlay='),html.indexOf('/* ── ПРОСМОТР ГЛАЗАМИ УЧАСТНИКА'));
const row={slug:'sales_01',title:'Переговоры',people:1,saved:0,last_at:'2026-12-21T22:28:00Z'};
const stats={lectures:[row,{...row,slug:'sales_02'}],orphans:[{slug:'archive',people:1}],total_opens:3,total_people:1,total_lectures:2,zero_count:0};
function fixture(){
  const nodes={},pending=[],shown=[];
  const ctx=vm.createContext({
    document:{getElementById:id=>nodes[id]??={parentElement:{},classList:{contains:()=>true,remove(){}},removeEventListener(){},querySelector:()=>({})}},
    API:'',ADMIN_TOKEN:'test',rewardSignal:()=>undefined,
    admJson:()=>new Promise((resolve,reject)=>pending.push({resolve,reject})),
    admUtcDate:value=>Number.isNaN(Date.parse(value))?null:new Date(value),
    agRequire:ok=>{if(!ok)throw Error('invalid')},
    lectureStatsData:null,lectureStatsMode:'all'
  });
  vm.runInContext(code,ctx);
  ctx.renderLectureStats=()=>shown.push(ctx.lectureStatsData);
  return {ctx,shown,pending,body:nodes['lecture-stats-body']};
}
test('one reader can open multiple lectures including an archived slug',()=>{
  const {ctx}=fixture();
  assert.equal(ctx.checkLectureStats(stats),stats);
  const old={...stats,lectures:[],total_lectures:0,total_opens:1};
  assert.equal(ctx.checkLectureStats(old),old);
});
test('a saved lecture can have no opens and an empty library is valid',()=>{
  const {ctx}=fixture();
  const data={...stats,lectures:[{...row,people:0,last_at:null,saved:1}],orphans:[],total_opens:0,total_people:0,total_lectures:1,zero_count:1};
  assert.equal(ctx.checkLectureStats(data),data);
  assert.doesNotThrow(()=>ctx.checkLectureStats({...data,lectures:[],total_lectures:0,zero_count:0}));
});
test('partial, inconsistent and duplicate rows do not become zeroes',()=>{
  const {ctx}=fixture();
  for(const delta of [{total_lectures:0},{zero_count:1},{total_opens:2},{total_people:0},{total_people:4},{orphans:undefined},{lectures:[row,row]},{orphans:[{slug:row.slug,people:1}]}]){
    assert.throws(()=>ctx.checkLectureStats({...stats,...delta}));
  }
  for(const delta of [{slug:''},{people:-1},{people:'1'},{saved:null},{last_at:'bad-date'},{title:undefined}]){
    assert.throws(()=>ctx.checkLectureStats({...stats,lectures:[{...row,...delta},stats.lectures[1]]}));
  }
});
test('a delayed response after close cannot overwrite a new summary or filter',async()=>{
  const {ctx,pending,shown}=fixture();
  const old=ctx.loadLectureStats();
  ctx.closeLectureStats();
  const fresh=ctx.loadLectureStats();
  pending[1].resolve(stats);await fresh;
  ctx.setLectureStatsMode('zero');ctx.setLectureStatsMode('bad');
  pending[0].resolve({...stats});await old;
  assert.equal(ctx.lectureStatsMode,'zero');
  assert.equal(ctx.lectureStatsData,stats);
  assert.equal(shown.length,2);
});
test('stale failures are ignored and active failures offer retry without server text',async()=>{
  const {ctx,pending,body}=fixture();
  const old=ctx.loadLectureStats(),fresh=ctx.loadLectureStats();
  pending[1].resolve(stats);await fresh;
  body.innerHTML='ready';pending[0].reject(Error('obsolete'));await old;
  assert.equal(body.innerHTML,'ready');
  const failed=ctx.loadLectureStats();pending[2].reject(Error('<b>internal</b>'));await failed;
  assert.match(body.innerHTML,/Повторить загрузку/);
  assert.doesNotMatch(body.innerHTML,/internal/);
  assert.equal(ctx.lectureStatsData,null);
});
