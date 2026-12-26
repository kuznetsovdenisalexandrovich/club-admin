const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function source(name){
  const n=html.indexOf('function '+name+'(');
  assert.ok(n>0,name);
  return html.slice(html.slice(n-6,n)==='async '?n-6:n,html.indexOf('\n}',n)+2);
}
function setup(values={}){
  const c=vm.createContext({uniqueVisit:0,grantCatalogSeq:1,API:'',ADMIN_TOKEN:'test',
    rewardSignal:()=>undefined,document:{querySelector:()=>null},...values});
  vm.runInContext(['uniqueOwnerMap','uniqueOwnersHtml','loadUniqueOwners','restoreUniquePosition',
    'admUtcDate','queueContact','godEsc'].map(source).join('\n')+'\nconst elEsc=godEsc;',c);
  return c;
}
const owner={name:'<Ирина>',telegram_id:1,at:'2026-12-22T21:15:00Z',opened:true,claimed:false,fulfilled:false};
test('An absent or malformed list cannot be mistaken for a card with no owners',()=>{
  const {uniqueOwnerMap:read,uniqueOwnersHtml:html}=setup();
  for(const d of [null,{},[],{owners:[]},{owners:{x:null}},{owners:{x:[null]}},
    {owners:{x:[{...owner,at:'invalid'}]}},{owners:{x:[{...owner,claimed:1}]}}])assert.throws(()=>read(d));
  for(const key of ['missing','constructor','__proto__'])assert.match(html(key,read({owners:{}})),/Ещё ни у кого/);
});
test('Dates use Moscow time and owner text is escaped with no dangling punctuation',()=>{
  const {uniqueOwnersHtml:render}=setup();
  const text=render('a',{a:[owner,{...owner,name:'',telegram_id:-9,at:null,claimed:true},{...owner,at:null,claimed:true,fulfilled:true}]});
  assert.match(text,/&lt;Ирина&gt;/);
  assert.match(text,/23 дек.*2026.*открыта/);
  assert.match(text,/ID -9 .*\(ждёт тебя\)/);
  assert.match(text,/\(выполнено\)/);
  assert.doesNotMatch(text,/\(,|Invalid Date|<Ирина>/);
});
test('A previous visit, catalog refresh or detached view cannot overwrite the latest result',async()=>{
  for(const reason of ['visit','catalog','detach']){
    const pending=[],c=setup({admJson:()=>new Promise(ok=>pending.push(ok))});
    const status={isConnected:true,replaceChildren(){}},el={innerHTML:''},entries=new Map([['a',el]]);
    const first=c.loadUniqueOwners(status,entries);
    if(reason==='visit'){
      const second=c.loadUniqueOwners(status,entries);
      pending[1]({owners:{a:[{...owner,name:'Новое'}]}});await second;
    }else if(reason==='catalog')c.grantCatalogSeq++;
    else status.isConnected=false;
    pending[0]({owners:{a:[owner]}});await first;
    if(reason==='visit')assert.match(el.innerHTML,/Новое/);
    else assert.equal(el.innerHTML,'');
  }
});
test('Owner failure can be retried independently without replacing the card',async()=>{
  let retry,tries=0;
  const c=setup({admJson:async()=>++tries===1?{}:{owners:{a:[owner]}},rewardRetry:(status,message,action)=>retry=action});
  const el={innerHTML:''};
  await c.loadUniqueOwners({isConnected:true,replaceChildren(){}},new Map([['a',el]]));
  assert.equal(el.innerHTML,'');await retry();assert.match(el.innerHTML,/Ирина/);
});
test('The selected action stays inside the scrollable body when rows above grow',()=>{
  const {restoreUniquePosition}=setup();
  const body={scrollTop:840,getBoundingClientRect:()=>({top:100,bottom:750})};
  const button={getClientRects:()=>[1],getBoundingClientRect:()=>({top:1067,height:46}),closest:()=>body};
  restoreUniquePosition(button,687);
  assert.equal(body.scrollTop,1220);
});
test('A fast new search wins over the previous card return animation',()=>{
  let frame,stolen=false;
  const c=setup({cardsEditorOrigin:{section:'deck',view:'deck',key:'test'},renderCardShelf(){},
    cardsPopupOpen:()=>true,cardsSyncNavigation(){},hideAllCardTabs(){},
    requestAnimationFrame:cb=>frame=cb,document:{activeElement:{},getElementById:()=>null,
      querySelector:()=>({querySelector:()=>({}),querySelectorAll:()=>[{dataset:{key:'test'},focus(){stolen=true}}]})}});
  vm.runInContext('var cardForm=null;'+source('leaveCardForm')+'\n'+source('closeCardEditor'),c);
  c.closeCardEditor();c.document.activeElement={id:'cards-search'};frame();assert.equal(stolen,false);
});
