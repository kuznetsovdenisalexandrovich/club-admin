import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../shooting/'+f,import.meta.url),'utf8');

test('Shooting appearance is local and independent of brightness, account and dashboard',()=>{
 const js=read('app.js'),css=read('app.css');
 const source=js.slice(js.indexOf('const VIEW_KEY='),js.indexOf('let requestedCard='));
 const dataset={},events={},values=new Map([['shooting-theme','"dark"'],['club-admin-design','flow'],['shooting-design','"obsolete"']]);
 const ctx=vm.createContext({
   localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},
   document:{documentElement:{dataset,style:{}},addEventListener:(k,fn)=>events[k]=fn,getElementById:()=>null,querySelector:()=>null},
   matchMedia:()=>({matches:false}),getComputedStyle:()=>({getPropertyValue:()=>''}),
   window:{addEventListener:(k,fn)=>events[k]=fn}
 });
 vm.runInContext(source,ctx);
 assert.deepEqual(dataset,{theme:'dark'});
 const names=['default','layers','flow','terra','mono','cassette','haze'];
 assert.deepEqual([...vm.runInContext('Object.keys(looks)',ctx)],names);
 for(const value of names.slice(1)){
   events.change({target:{id:'shooting-design',value}});
   assert.equal(dataset.look,value);
   assert.ok(css.includes('html[data-look='+value+'][data-theme=dark]'));
   assert.equal(JSON.parse(values.get('shooting-design')),value);
 }
 values.delete('shooting-design');events.storage({key:'shooting-design'});
 assert.deepEqual(dataset,{theme:'dark'});
 assert.equal(values.get('club-admin-design'),'flow');
 assert.equal(values.size,2);
});
test('Shooting offline cache tracks the settings version',()=>{
 const v=read('app.js').match(/Съёмки · версия (\d+)/)[1];
 assert.ok(read('sw.js').includes("'shooting-v"+v+"'"));
});
