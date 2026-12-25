const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function source(name){
  const n=html.indexOf('function '+name+'(');
  assert.ok(n>0,name);
  return html.slice(html.slice(n-6,n)==='async '?n-6:n,html.indexOf('\n}',n)+2);
}
const input={members:200,months:12,use_rules:true};
const sample={members:200,months:12,rules:true,ok:true,packs:2300,personal:8,pity_threshold:0,rare_cooldown:0,
  points:{p05:0,median:4,p95:15,avg:6,max:50},rare:{none:12,three_plus:7,total:300},
  cards:[{key:'alpha',count:6000,share:100}]};
function setup(){
  const req=[],rendered=[],fields={members:{valueAsNumber:200},months:{valueAsNumber:12},'use-pity':{checked:true}};
  const c=vm.createContext({
    API:'',ADMIN_TOKEN:'test',cardsSection:'sim',cardsPopupOpen:()=>true,AbortController,
    document:{getElementById:id=>fields[id.slice(4)]},fields,
    simForm:{querySelectorAll:()=>[]},simSubmit:{},simResult:{replaceChildren(){this.textContent=''},scrollIntoView(){}},
    renderCardsSimulation:data=>rendered.push(data),rendered,req,
    setTimeout(cb){c.fire=cb;return 101},clearTimeout(){},
    admJson:(path,opts)=>new Promise((resolve,reject)=>req.push({opts,resolve,reject}))
  });
  vm.runInContext('let simRequest=null;\n'+['simProblem','simMatches','simQuantity','resetCardsSimulation','runCardsSimulation'].map(source).join('\n'),c);
  return c;
}
test('Only whole groups and periods within the simulator budget are submitted',()=>{
  const {simProblem}=setup();
  for(const [a,b] of [[NaN,1],[1,NaN],[0,2],[5,0],[1.5,2],[9,1.9],[5001,1],[1,61],[1001,60]])assert.ok(simProblem(a,b));
  for(const [a,b] of [[1,1],[5000,12],[1000,60],[200,12]])assert.equal(simProblem(a,b),undefined);
  assert.match(simProblem(5000,60)[1],/12 мес/);
});
test('Result must match all inputs, including the rules switch',()=>{
  const {simMatches}=setup();
  assert.ok(simMatches(sample,input));
  for(const change of [{members:21},{months:1},{rules:false},{ok:'false'},{packs:2401},{cards:null},{cards:[]},{points:{}},
    {rare:{...sample.rare,total:2301}},{rare:{...sample.rare,none:200}},{cards:[{count:3,share:105,key:'key'}]}])
    assert.equal(simMatches({...sample,...change},input),false);
});
test('Months and packs use singular, plural and teen forms',()=>{
  const {simQuantity:q}=setup();
  for(const [n,word] of [[1,'месяц'],[2,'месяца'],[11,'месяцев'],[14,'месяцев'],[21,'месяц'],[22,'месяца'],[60,'месяцев']])
    assert.equal(q(n,'месяц','месяца','месяцев'),n+' '+word);
});
test('An old reply cannot unlock the new request even when abort is ignored',async()=>{
  const c=setup(),first=c.runCardsSimulation();
  await c.runCardsSimulation();assert.equal(c.req.length,1);
  c.resetCardsSimulation();assert.ok(c.req[0].opts.signal.aborted);
  c.fields.members.valueAsNumber=21;
  const second=c.runCardsSimulation();
  c.req[0].resolve(sample);await first;
  assert.equal(c.rendered.length,0);assert.ok(c.simSubmit.disabled);
  c.req[1].resolve({...sample,members:21,packs:250,rare:{none:0,three_plus:1,total:29}});await second;
  assert.equal(c.rendered[0].members,21);assert.equal(c.simSubmit.disabled,false);
});
test('Timeout releases the form and ignores a late result without resubmitting',async()=>{
  const c=setup(),pending=c.runCardsSimulation();
  c.fire();assert.equal(c.simSubmit.disabled,false);assert.ok(c.req[0].opts.signal.aborted);
  c.req[0].resolve(sample);await pending;
  assert.match(c.simResult.textContent,/времени/);assert.equal(c.rendered.length,0);assert.equal(c.req.length,1);
});
test('Switching tabs makes stale success and failure harmless',async()=>{
  for(const state of ['resolve','reject']){
    const c=setup(),pending=c.runCardsSimulation();c.resetCardsSimulation();
    c.req[0][state](sample);await pending;
    assert.equal(c.simResult.textContent,'');assert.equal(c.rendered.length,0);
  }
});
