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
    section('var GOD_EXTRA_SLUGS =','function godSlug(')+
    section('const frSame=', 'const frConflict=')+
    section('async function frWrite(', 'async function frVerify(')+
    section('let decorBusy=', 'var cardsGroupLast =')+
    section('var SCREEN_FIELDS =','function screenPreviewHtml(')+
    section('function screenMatches(', 'function screenSaved('),ctx);
  return ctx;
}
const row={god:'Гера',key:'gera-dark',style:'dark',url:'',url_soft:'soft',active:false};
const screen={key:'screen/night',title:'Ночной зал',theme:'dark',kind:'screen',url:'',layout:{stage:'stage/night',back:'back/night'},active:true,series_key:'winter',sort_order:7};
test('sigils match a complete name in Russian, English or server transliteration',()=>{
  const ctx=setup();
  vm.runInContext("sgGods=['Гера','Геракл','Афина','Зевс']",ctx);
  for(const name of ['sigil-heracles-light-soft.png','Геракл_dark.png','gerakl-legendary.png'])assert.equal(ctx.sgGuessGod(name),'Геракл');
  for(const name of ['hera-heracles-dark.png','anotherathena.png','unknown.png'])assert.equal(ctx.sgGuessGod(name),'');
  assert.equal(ctx.sgGuessStyle('athena-light-dark.png'),'');
  assert.equal(ctx.sgGuessStyle('daylight.png'),'');
  assert.equal(ctx.sgGuessStyle('heracles-legendary.png'),'special');
  assert.equal(ctx.sgSlug('Цирцея'),'tsirtseya');
});
test('soft and normal files are distinct, but duplicate destinations are blocked',()=>{
  const ctx=setup({row});
  vm.runInContext('sgHave=[row]',ctx);
  const data={names:[row.god],rows:[row]},main={god:row.god,style:row.style},soft={...main,soft:true};
  assert.equal(ctx.sgPlan([main,soft],data).length,1);
  assert.throws(()=>ctx.sgPlan([main,main],data),/Два файла/);
  assert.throws(()=>ctx.sgPlan([soft],{...data,rows:[{...row,active:true}]}),/изменились/);
  assert.throws(()=>ctx.sgPlan([soft],{...data,names:['Гера','Гера!']}),/однозначно/);
  assert.equal(ctx.sgConfirmed(row,soft),true);
  assert.equal(ctx.sgConfirmed(row,main),false);
});
test('malformed catalogues are not treated as empty',()=>{
  const ctx=setup();
  assert.throws(()=>ctx.sgData({}));
  assert.throws(()=>ctx.sgData({sigils:[row],done:1,gods_total:1,missing:[row]}));
  assert.throws(()=>ctx.screenData({}));
  assert.throws(()=>ctx.screenData([screen,screen]));
  assert.throws(()=>ctx.screenData([{...screen,layout:null}]));
  assert.equal(ctx.screenData([screen])[screen.key],screen);
});
test('an occupied key and changes in the current layout block a save',()=>{
  const ctx=setup(),parts=ctx.screenData([screen]);
  assert.throws(()=>ctx.screenCurrent(parts,'screen/'+ctx.screenSlug('Night'),{key:''}),/уже есть/);
  assert.throws(()=>ctx.screenCurrent(parts,screen.key,{...screen,layout:{}}),/изменились/);
  assert.throws(()=>ctx.screenCurrent({},screen.key,screen),/изменились/);
  assert.doesNotThrow(()=>ctx.screenCurrent(parts,screen.key,{...screen,layout:{back:'back/night',stage:'stage/night'}}));
});
test('a successful status alone cannot confirm a write and a lost acknowledgement is read back once',async()=>{
  let posts=0,reads=0;
  const ctx=setup({admJson:async(url,opts)=>{
    posts++;
    assert.equal(opts.retryMutation,false);
    if(posts===2)throw new Error('lost');
    return {status:'ok'};
  },seasonRead:async()=>++reads===1?[]:[screen]});
  await assert.rejects(ctx.putScreen(screen),/не подтвердил/);
  assert.equal((await ctx.putScreen(screen))[screen.key],screen);
  assert.equal(posts,2);assert.equal(reads,2);
});
test('a failed description never publishes a screen and retry reuses the saved file',async()=>{
  const requests=[],meta={key:'stage/night-1',kind:'stage',layout:{},title:'Зал'};
  const uploaded={...meta,url:'saved',title:''};
  const item={key:meta.key,kind:meta.kind,file:{name:'stage.png'},got:{data:'test',ext:'png'}};
  const ctx=setup({seasonRead:async()=>[uploaded],admJson:async(path)=>{
    requests.push(path);
    if(requests.length===2)throw new Error('denied');
    return {status:'ok',key:meta.key,url:'saved'};
  }});
  ctx.decorSay=()=>{};
  await assert.rejects(ctx.screenStage({},{item,meta}),/описание/);
  await ctx.screenStage({[meta.key]:uploaded},{item,meta});
  assert.deepEqual(requests,['elements/upload','elements','elements']);
});
