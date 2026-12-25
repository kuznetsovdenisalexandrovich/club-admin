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
  const c=vm.createContext({
    cardsPage:0,showSecretInShelf:false,cardsFilter:'all',grantCatalogState:'ready',
    cardExpanded:null,markingShelf:false,cardTypes:[],document:{getElementById:()=>({value:''})},...values
  });
  const start=html.indexOf('const CARD_FILTERS = [');
  const end=html.indexOf('let cardsFilter',start);
  assert.ok(start>0&&end>start);
  vm.runInContext('const CARDS_PER_PAGE=24;\n'+html.slice(start,end)+
    ['cardInPacksAdm','cardFilterTest','shelfSearchText','matchesShelf','shelfWeight','visibleCards','shelfPageRows','changeShelfPage','markShownReviewed'].map(source).join('\n'),c);
  return c;
}
test('Search by title, god or key normalizes whitespace and Russian spelling',()=>{
  const {matchesShelf:match,shelfSearchText:q}=setup();
  const c={key:'alpha',title:'Твёрдая цена',god:'Афина'};
  for(const s of ['твЕрдая   ЦЕНА',' АФИНА  ','Alpha'])assert.ok(match(c,'all',q(s)));
  assert.equal(match(c,'all',q('другое')),false);
});
test('Secret filter overrides the local switch without changing it',()=>{
  const c=setup(),item={secret:true,rarity:'rare'};
  assert.equal(c.matchesShelf(item,'rare',''),false);
  assert.ok(c.matchesShelf(item,'secret',''));
  assert.equal(c.showSecretInShelf,false);
  c.showSecretInShelf=true;assert.ok(c.matchesShelf(item,'rare',''));
});
test('Chance ordering and denominator exclude ineligible cards, even in search results',()=>{
  let query='';
  const c=setup({cardTypes:[{key:'inactive',weight:500,in_packs:false},{key:'new',weight:15,in_packs:true},{key:'old',weight:80,in_packs:true}],
    document:{getElementById:id=>({value:id==='cards-sort'?'chance':query})}});
  assert.equal(c.visibleCards().list.map(x=>x.key).join(),'old,new,inactive');
  query='new';const v=c.visibleCards();assert.equal(v.list.length,1);assert.equal(v.totalWeight,95);
});
test('Only keys from the displayed page are confirmed and submitted',()=>{
  let shown=[],sent=[],confirmed=true;
  const c=setup({cardsFilter:'review',confirm:()=>confirmed,markCardsReviewed:keys=>sent.push(keys),
    document:{querySelectorAll:()=>shown}});
  const all=Array.from({length:57},(_,i)=>({dataset:{key:String(i)}}));
  for(let page=0;page<3;page++){
    c.cardsPage=page;shown=c.shelfPageRows(all);c.markShownReviewed();
    assert.deepEqual(Array.from(sent[page]),all.slice(page*24,page*24+24).map(t=>t.dataset.key));
  }
  confirmed=false;c.markShownReviewed();confirmed=true;
  c.markingShelf=true;c.markShownReviewed();c.markingShelf=false;
  c.grantCatalogState='error';c.markShownReviewed();
  assert.equal(sent.length,3);
});
test('A lost review reply is reconciled once and the deck unlocks after partial success',async()=>{
  let release,posts=0,reads=0,alerts=0,request;
  const deck={setAttribute(){},removeAttribute(){}};
  const c=setup({document:{getElementById:()=>deck},cardsPopupOpen:()=>true,cardsSection:'deck',deckView:'series',
    API:'',ADMIN_TOKEN:'test',rewardSignal:()=>undefined,
    admJson:(path,opts)=>{request=opts;posts++;return new Promise((ok,fail)=>release=fail)},
    loadCardTypes:async()=>{reads++},cardTypes:[{key:'a',needs_review:false}],renderCardsWidget(){},alert(){alerts++}});
  vm.runInContext(source('markCardsReviewed'),c);
  const task=c.markCardsReviewed(['a','b']);
  assert.ok(deck.inert);await c.markCardsReviewed(['b']);
  release(Error('lost'));await task;
  assert.equal(request.retryMutation,false);assert.equal(posts,1);assert.equal(reads,1);
  assert.equal(alerts,1);assert.equal(deck.inert,false);
});
