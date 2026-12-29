const fs=require('fs'),vm=require('vm'),test=require('node:test'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function fn(name){const start=html.search(new RegExp('^(?:async )?function '+name+'\\(','m'));const next=html.slice(start+1).search(/\n(?:async )?function /);return html.slice(start,start+1+next);}
function setup(){let release;const saves=[],toasts=[];const c={URL,AbortController,crypto:require("node:crypto"),setTimeout,clearTimeout,dgImageUploadBusy:false,dgAnnUploadBusy:false,dgDecorIssue:1,dgEdId:1,dgDecorSlot:'cover',dgUpMode:'decor',dgAnnIssue:1,dgAnnImg:{},dgUpResult:'',API:'https://api',ADMIN_TOKEN:'fixture',document:{getElementById:()=>({textContent:''})},dgToast:(s,k)=>toasts.push([s,k]),dgKb:n=>String(n),dgShrinkImage:async f=>({blob:f,ext:'png'}),retPost:async()=>({upload_url:'https://store',content_type:'image/png',public_url:'https://image',key:'img'}),fetch:()=>new Promise(r=>release=r),dgDecorSet:async(...a)=>{saves.push(a);return true},dgEdPhoto:async(...a)=>{saves.push(a);return true},dgAnnImgSet:(...a)=>saves.push(a)};c.agWrite=(path,method,body)=>c.retPost(path,body);vm.createContext(c);vm.runInContext(fn('stWeb')+'\n'+fn('dgDecorFile')+'\n'+fn('dgAnnImgFile'),c);return {c,saves,toasts,release:()=>release({ok:true})};}
async function flush(){for(let i=0;i<10;i++)await Promise.resolve()}
test('switch issue during decor upload never writes another issue',async()=>{const x=setup(),p=x.c.dgDecorFile({files:[{size:20}]});await flush();x.c.dgDecorIssue=x.c.dgEdId=2;x.release();await p;assert.equal(x.saves.length,0)});
test('switch slot during upload never overwrites new slot',async()=>{const x=setup(),p=x.c.dgDecorFile({files:[{size:20}]});await flush();x.c.dgDecorSlot='final';x.release();await p;assert.equal(x.saves.length,0)});
test('success only after save confirmation',async()=>{const x=setup();let done;x.c.dgDecorSet=()=>new Promise(r=>done=r);const p=x.c.dgDecorFile({files:[{size:20}]});await flush();x.release();await flush();assert(!x.toasts.some(x=>x[1]==='ok'));done(true);await p;assert(x.toasts.some(x=>x[1]==='ok'))});
test('failed save never claims success',async()=>{const x=setup();x.c.dgDecorSet=async()=>false;const p=x.c.dgDecorFile({files:[{size:20}]});await flush();x.release();await p;assert(!x.toasts.some(x=>x[1]==='ok'))});
test('announcement switch preserves new draft',async()=>{const x=setup(),p=x.c.dgAnnImgFile({files:[{size:20}]});await flush();x.c.dgAnnIssue=2;x.c.dgAnnImg={value:'new draft'};x.release();await p;assert.equal(x.saves.length,0)});

function savingEditor(){
  const {c}=setup(), renders=[], paths=[];
  let finish;
  Object.assign(c,{
    dgSession:{id:1,notes:new Map()},dgeBusy:(s,on)=>{s.busy=on},
    dgePageAt:()=>null,dgeStatus:()=>{},dgeRead:async()=>({d:{pages:[]}}),
    dgeCurrent:()=>true,dgeConfirmed:()=>true,dgeTake:()=>{},dgeJump:()=>{},
    dgEditorRender:()=>renders.push(c.dgSession.id),
    agWrite:path=>{paths.push(path);return new Promise(r=>finish=r)}
  });
  for(const name of ['dgeMovable','dgeClearWait','dgeNoteBlock','dgeEditable','dgeWrite','dgDecorSet','dgEdPhoto']){
    vm.runInContext(fn(name),c);
  }
  return {c,renders,paths,complete:()=>finish({status:'ok'})};
}
for(const [kind,path,save] of [
  ['decor','decor',c=>c.dgDecorSet('cover','url')],
  ['photo','page',c=>c.dgEdPhoto('cover','add_photo','url')]
]){
  test(kind+' save stays bound to original issue and cannot reopen another',async()=>{
    const x=savingEditor(),p=save(x.c);
    await flush();
    assert.deepEqual(x.paths,['admin/digest/issues/1/'+path]);
    x.c.dgDecorIssue=x.c.dgEdId=2;
    x.c.dgSession={id:2, busy:true};
    x.complete();
    assert.equal(await p,false);
    assert.deepEqual(x.renders,[]);
    assert.equal(x.c.dgSession.busy,true);
  });
}
test('removing the image preserves an unsaved entry',async()=>{
  const x=savingEditor();
  let warned=false;
  x.c.dgSession.edit={changed:()=>true,warn:()=>{warned=true}};
  assert.equal(await x.c.dgDecorSet('cover',''),false);
  assert(warned);
  assert.deepEqual(x.paths,[]);
});
test('duplicate uploads are suppressed',async()=>{const x=setup(),p=x.c.dgDecorFile({files:[{size:20}]});await flush();await x.c.dgDecorFile({files:[{size:30}]});x.release();await p;assert.equal(x.saves.length,1);assert.equal(x.c.dgImageUploadBusy,false)});
test('a late change during note autosave cannot be replaced by an earlier form submission',async()=>{
  const x=savingEditor(),s=x.c.dgSession;
  let finish,value='Первая версия',warning='';
  s.notesBusy=new Promise(resolve=>finish=resolve);
  s.edit={key:'column',values:()=>[value],warn:msg=>warning=msg};
  const p=x.c.dgeWrite({kind:'issue',body:{column_text:value}});
  value='Вторая версия';
  s.notesBusy=null;
  finish();
  assert.equal(await p,false);
  assert.match(warning,/Текст изменился/);
  assert.deepEqual(x.paths,[]);
  assert.equal(s.edit.values()[0],value);
});
