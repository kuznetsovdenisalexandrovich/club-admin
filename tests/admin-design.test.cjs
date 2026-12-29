const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const code=read('admin-theme.js'),html=read('index.html');
const choices=['default','layers','flow','terra','mono','cassette','haze'];
const designKey='club-admin-design';
function dashboard(stored,blocked=false){
 const values=new Map([[designKey,stored]]),events={},ready=[],buttons=choices.map(skin=>({dataset:{skin},setAttribute(k,v){this[k]=v},textContent:skin}));
 const picker={querySelectorAll:()=>buttons,querySelector:()=>({dataset:{},querySelector:()=>({}),setAttribute(){},focus(){}}),addEventListener:(k,fn)=>picker[k]=fn};
 const doc={documentElement:{dataset:{},style:{}},currentScript:{dataset:{designs:html.match(/data-designs="([^"]+)"/)[1]}},
  querySelectorAll:()=>[],querySelector:()=>null,getElementById:()=>picker,addEventListener:(k,f)=>{if(k==='DOMContentLoaded')ready.push(f)}};
 const media={matches:false,addEventListener:(k,f)=>media[k]=f};
 const window={matchMedia:()=>media,dispatchEvent(){},addEventListener:(k,f)=>events[k]=f};
 const storage={getItem:k=>values.get(k),setItem:(k,v)=>{if(blocked)throw Error();values.set(k,v)}};
 vm.runInNewContext(code,{document:doc,window,localStorage:storage,getComputedStyle:()=>({getPropertyValue:()=>''}),CustomEvent:class{}});
 ready.forEach(fn=>fn());
 return {values,buttons,media,root:doc.documentElement.dataset,mode:window.ClubTheme.set,
  choose:i=>picker.click({target:{closest:()=>buttons[i]}}),sync:()=>events.storage({key:designKey})};
}
test('Only dashboard skins are selectable and previous defaults survive',()=>{
 const state=dashboard('invalid');
 assert.equal(state.root.adminDesign,undefined);
 assert.deepEqual([...html.matchAll(/<button type="button" data-skin="([^"]+)"/g)].map(m=>m[1]),choices);
 for(const [i,name] of choices.entries()){
  state.choose(i);assert.equal(state.root.adminDesign,i?name:undefined);
  assert.equal(state.buttons[i]['aria-pressed'],'true');
  assert.equal(state.values.get(designKey),name);
  assert.equal(state.values.size,1);
 }
});
test('Dashboard remembers a skin independently of brightness and follows other tabs',()=>{
 const state=dashboard('terra');
 state.media.matches=true;state.media.change();
 assert.deepEqual(state.root,{theme:'dark',adminDesign:'terra'});
 state.mode('light');state.values.set(designKey,'flow');state.sync();
 assert.deepEqual(state.root,{theme:'light',adminDesign:'flow'});
 state.values.delete(designKey);state.sync();assert.equal(state.root.adminDesign,undefined);
 assert.equal(state.values.get('theme'),'light');
});
test('Blocked storage does not prevent choosing a design',()=>{
 const state=dashboard(null,true);state.choose(5);state.mode('dark');
 assert.equal(state.root.adminDesign,'cassette');
});
