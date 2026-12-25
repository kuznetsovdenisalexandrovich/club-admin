const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const start=html.indexOf('const seasonView='),end=html.indexOf('/* ── конструктор перелива:',start);
assert.ok(start>0&&end>start);
const section=html.slice(start,end);
const season={key:'s1',title:'Весна',active:true,visible:false,exportable:true,subtitle:'Сезон',sort_order:0,cover_url:'cover',cards_count:3};
const data=series=>({series,gods:['Афина'],unassigned:4});
function setup(extra={}){
 const c=vm.createContext({seriesList:[season],cardsSection:'deck',deckView:'series',cardsPopupOpen:()=>true,seriesExpanded:'',API:'',ADMIN_TOKEN:'test',rewardSignal:()=>undefined,...extra});
 vm.runInContext(section+'\nthis.view=seasonView;this.form=setForm;',c);
 return c;
}
test('Active season, explicit loose shelf and removed seasons resolve independently',()=>{
 const {seasonChoice:pick}=setup(),d=data([{...season,key:'old',active:false},season]);
 assert.equal(pick(d,'',false),'s1');assert.equal(pick(d,'old',false),'old');
 assert.equal(pick(d,'',true),'');assert.equal(pick(d,'gone',true),'s1');
 assert.equal(pick({...d,unassigned:0},'',true),'s1');
});
test('Reject errors, stale shelves, malformed rows and duplicate seasons',()=>{
 const c=setup(),d={series_key:'s1',outside:[],slots:[{god:'Афина',cards:[]}]};
 assert.equal(c.seasonShelfData(d,'s1'),d);
 for(const a of [{},{...d,series_key:'s2'},{...d,slots:[{}]},{...d,outside:[null]}])assert.throws(()=>c.seasonShelfData(a,'s1'));
 for(const a of [{},data([season,season]),data([{...season,active:1}]),{...data([]),unassigned:-1}])assert.throws(()=>c.seasonListData(a));
});
test('Season creation cannot update an existing key or a key created in another tab',async()=>{
 const c=setup({document:{getElementById:()=>({value:'s1'})}});
 let sent=0,notice='';
 c.fetch=()=>sent++;c.lockSeason=()=>{};c.seasonStatus=t=>notice=t;
 await c.saveSeries();assert.match(notice,/занят/);
 c.seriesList=[];c.seasonRead=async()=>data([season]);notice='';
 await c.saveSeries();assert.match(notice,/занят/);assert.equal(sent,0);
});
test('Season payload retains metadata and all three independent flags',async()=>{
 const c=setup({seriesExpanded:'s1',document:{getElementById:id=>({value:'Зима',checked:['sf-visible','sf-export'].includes(id)})}});
 let out;c.writeSeason=(k,p)=>out=p;await c.saveSeries();
 assert.equal(out.active,false);assert.equal(out.visible,true);assert.equal(out.exportable,true);
 assert.equal(out.key,'s1');assert.equal(out.sort_order,0);assert.equal(out.cover_url,'cover');assert.equal(out.subtitle,'Сезон');
});
test('A lost reply blocks another submit until a read confirms the result',async()=>{
 const c=setup({seriesList:[]});let sends=0,reads=0,opts;
 c.seasonRead=async()=>{if(++reads===1)return data([]);throw Error('offline')};
 c.lockSeason=b=>c.view.busy=b;c.seasonStatus=()=>{};
 c.fetch=async(url,o)=>{opts=o;sends++;throw Error('lost')};
 await c.writeSeason('new',{...season,key:'new'});
 assert.ok(c.view.pending);assert.equal(opts.retryMutation,false);
 await c.writeSeason('new',{...season,key:'new'});await c.verifySeason();
 assert.equal(sends,1);assert.equal(reads,3);
});
test('An obsolete catalog request cannot open a draft after closing the popup',()=>{
 const c=setup({seriesExpanded:null,shelfSeq:4});
 c.view.open={key:'s1',god:'Афина'};const v=c.view.list;
 assert.equal(c.leaveSeason(),true);assert.equal(c.view.open,null);
 assert.equal(c.shelfSeq,5);assert.ok(c.view.list>v);
});
const set={key:'winter',title:'Зима',season_key:'s1',rarity:'',sort_order:7,cards_count:2};
const seasons=sets=>({sets,unassigned:0});
test('Reject duplicate or invalid set data and metadata changed in another window',async()=>{
 const c=setup();
 for(const rows of [[set,set],[{...set,cards_count:-1}],[{...set,title:null}]])assert.throws(()=>c.checkedSets(seasons(rows)));
 c.form.row=set;c.setNotice=()=>{};
 c.seasonRead=async()=>seasons([set]);
 assert.equal(await c.freshSet(set.key),true);
 assert.equal(await c.freshSet(set.key,true),false);
 for(const changed of [{title:'Новое'},{cards_count:0},{sort_order:12},{season_key:''}]){
   c.seasonRead=async()=>seasons([{...set,...changed}]);
   assert.equal(await c.freshSet(set.key),false);
 }
});
test('Prefix selection is literal including underscore, rejects wildcards and incomplete catalogs',()=>{
 const {setAssignment:pick}=setup();
 const rows=['art_1','artx2','art_3'].map(key=>({key,set_key:''}));
 assert.deepEqual(pick(rows,' ART_ '),[rows[0],rows[2]]);
 for(const key of ['','%','a%','a\\','*'])assert.throws(()=>pick(rows,key));
 for(const list of [[...rows,rows[0]],[{key:'a'}],{}])assert.throws(()=>pick(list,'a'));
});
test('Confirm the exact set of keys even for more than 60 results and report transfers',async()=>{
 const c=setup({document:{getElementById:()=>({value:'art-'})}});
 c.form.row=set;c.setOperation=(k,fn)=>fn();c.setNotice=()=>{};c.freshSet=async()=>true;
 const rows=Array.from({length:72},(_,i)=>({key:'art-'+i,set_key:i?'':'other',series_key:i?'s1':'s2'}));
 c.seasonRead=async()=>rows;
 let request;c.writeCardSet=a=>request=a;c.confirm=()=>false;
 await c.assignCardSet(set.key,false);assert.equal(request,undefined);
 c.confirm=msg=>{assert.match(msg,/Из других серий: 1/);assert.match(msg,/Сменят сезон: 1/);rows.push({key:'art-99'});return true};
 await c.assignCardSet(set.key,true);assert.equal(request,undefined);
 await c.assignCardSet(set.key,false);
 assert.equal(request.body.card_keys.length,72);assert.equal(request.body.card_keys.at(-1),'art-71');
 assert.equal(request.body.prefix,undefined);
});
test('An assignment with a lost reply stays locked and retry only reads the result',async()=>{
 const c=setup();let n=0,reads=0;
 c.fetch=async(url,o)=>{n++;assert.equal(o.retryMutation,false);throw Error('offline')};
 c.seasonRead=async path=>{reads++;return path==='sets'?seasons([set]):[{key:'a',set_key:'elsewhere'}]};
 c.setNotice=()=>{};c.lockCardSet=b=>c.form.busy=b;
 await c.writeCardSet({key:set.key,path:'sets/assign',body:{card_keys:['a']}});
 assert.ok(c.form.pending);await c.verifyCardSet();assert.equal(n,1);assert.equal(reads,4);
 assert.ok(c.form.pending);
});
test('The season tab cannot close while a set is saving or its draft is protected',()=>{
 const c=setup({seriesExpanded:null,holoEd:{fx:null},document:{querySelectorAll:()=>[{value:'new'}]},confirm:()=>false});
 c.cardSetExpanded=set.key;c.form.busy=true;
 assert.equal(c.leaveSeason(),false);
 c.form.busy=false;assert.equal(c.leaveSeason(),false);
 assert.equal(c.cardSetExpanded,set.key);
});
