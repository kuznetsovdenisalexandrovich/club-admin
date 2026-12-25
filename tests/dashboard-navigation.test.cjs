const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
test('Search can be dismissed while retaining the query, then reopened and navigated',()=>{
 const html=read('index.html');
 const start=html.indexOf(" const input=search.querySelector('input'),results=");
 const handlers={},outside={};
 const input={value:'эфир',addEventListener:(k,f)=>handlers[k]=f,focus(){active=input}};
 let active=input;
 const items=[0,1].map(()=>({focus(){active=this}}));
 const results={hidden:true,querySelectorAll:()=>items};
 const search={querySelector:q=>q==='input'?input:results,contains:t=>items.includes(t)||t===input,addEventListener:(k,f)=>handlers[k]=f};
 const document={addEventListener:(k,f)=>outside[k]=f};
 const dashboardSearch=()=>{results.hidden=false};
 vm.runInNewContext(html.slice(start,html.indexOf(' nav.append(search);',start)),{search,document,dashboardSearch});
 const key=k=>handlers.keydown({key:k,target:active,preventDefault(){},stopPropagation(){}});
 key('ArrowDown');assert.equal(active,items[0]);
 key('ArrowDown');assert.equal(active,items[1]);
 outside.focusin({target:active});assert.equal(results.hidden,false);
 key('Escape');assert.equal(results.hidden,true);assert.equal(active,input);assert.equal(input.value,'эфир');
 handlers.click();assert.equal(results.hidden,false);
 outside.click({target:{}});assert.equal(results.hidden,true);
 key('ArrowUp');assert.equal(active,items[1]);
 key('ArrowUp');key('ArrowUp');assert.equal(active,input);
 outside.focusin({target:{}});assert.equal(results.hidden,true);
});
test('Returning to a resized report redraws the plot locally, preserving loaded data',()=>{
 const js=read('analytics.js');
 const panel={hidden:true};
 let draws=0,loads=0;
 const svg={viewBox:{baseVal:{width:1086}}};
 const ctx={root:{closest:()=>panel},mount(){},loaded:true,busy:false,data:{},el:()=>({clientWidth:258,querySelector:()=>svg}),
  load(){loads++},chart(){draws++;svg.viewBox.baseVal.width=258}};
 vm.runInNewContext(js.slice(js.indexOf('function ensure(){'),js.indexOf('window.ClubAnalytics=')),ctx);
 ctx.ensure();assert.equal(draws,0);
 panel.hidden=false;ctx.ensure();ctx.ensure();
 assert.equal(draws,1);assert.equal(loads,0);
});
