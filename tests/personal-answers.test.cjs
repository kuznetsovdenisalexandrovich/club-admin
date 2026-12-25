const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function section(from,to){
  const i=html.indexOf(from),j=html.indexOf(to,i);
  assert.ok(i>=0&&j>i);
  return html.slice(i,j);
}
const functions=section('  function delivery(row){','  async function library(){');
const {matchesQuestion,delivery}=vm.runInNewContext(functions+';({matchesQuestion,delivery})');
const question={id:481,name:'Денис',question:'Как ответить клиенту № 475?'};

test('The copied question number works with both prefixes and different spaces',()=>{
  for(const s of ['№ 481','№481','#481','№\u00a0481',' # 481 ','481'])assert.ok(matchesQuestion(question,s));
  for(const s of ['№ 48','#4810','№ 475'])assert.equal(matchesQuestion(question,s),false);
  assert.ok(matchesQuestion(question,'ДЕНИС'));
  assert.ok(matchesQuestion(question,'Клиенту'));
});
test('Pending notifications are not mistaken for sent messages without a due date',()=>{
  const published='2026-03-20T09:00:00Z';
  for(const due of [null,'','invalid']){
    assert.match(delivery({published,notice:{platform:'vk',state:'pending',due}}),/ВК.*очереди/);
  }
  assert.match(delivery({published,notice:{platform:'tg',state:'sent'}}),/Telegram.*отправлено/);
  assert.equal(delivery({version:'v',published:''}),'Черновик');
});
function setup(){
  const list={},buttons=[{},{}],calls=[],alerts=[];
  const row={querySelectorAll:()=>buttons,querySelector:()=>({textContent:'Автор'})};
  const ctx={
    document:{getElementById:()=>list,querySelector:()=>row,body:{},activeElement:{}},
    API:'https://test.invalid',ADMIN_TOKEN:'test',confirm:()=>true,alert:m=>alerts.push(m),
    admJson:(path,opts)=>new Promise(resolve=>calls.push({path,opts,resolve})),
    jsArg:String,escapeHtmlAdm:String,supportDate:()=>'13:00 МСК'
  };
  vm.runInNewContext(section('let questionFetch=0;','/* ── Обращения в поддержку')+
    section('async function resolveQuestion(id){','async function loadStats()'),ctx);
  return {ctx,calls,alerts,list,buttons};
}
test('An unreadable response is different from an empty inbox',async()=>{
  for(const response of [{},null,[{}],[{id:14,text:null}],[]]){
    const {ctx,calls,list}=setup();
    const read=ctx.loadQuestions();calls[0].resolve(response);await read;
    if(Array.isArray(response)&&!response.length)assert.match(list.innerHTML,/Пока нет/);
    else assert.match(list.innerHTML,/Повторить/);
  }
});
test('Late reloads cannot replace fresh questions and draft actions',async()=>{
  const {ctx,calls,list}=setup();
  const old=ctx.loadQuestions(),fresh=ctx.loadQuestions();
  calls[1].resolve([{...question,text:question.question,private_status:'draft'}]);await fresh;
  calls[0].resolve([]);await old;
  assert.match(list.innerHTML,/Продолжить черновик/);
  assert.match(list.innerHTML,/№ 481 · 13:00 МСК/);
});
test('Cancelling archive performs no write',async()=>{
  const {ctx,calls}=setup();
  ctx.confirm=()=>false;
  await ctx.resolveQuestion(481);assert.equal(calls.length,0);
});
test('Archive locks both actions and releases them if confirmation is missing',async()=>{
  const {ctx,calls,alerts,buttons}=setup();
  const first=ctx.resolveQuestion(481);await ctx.resolveQuestion(481);
  assert.equal(calls.length,1);assert.ok(buttons.every(b=>b.disabled));
  assert.equal(calls[0].opts.method,'DELETE');
  assert.match(calls[0].path,/questions\/481\?/);assert.doesNotMatch(calls[0].path,/hard=/);
  calls[0].resolve({});await first;
  assert.ok(buttons.every(b=>!b.disabled));assert.match(alerts[0],/не подтверждён/);
});
