import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../card-review.js',import.meta.url),'utf8');
function state(body){
 return {key:body.key,revision:'v2',needs_review:!body.approve,frame_keys:body.frame_keys,
  holo:body.holo,inherited_holo:null,frames:[{key:'b',url:'test.png'}]};
}
function setup(){
 const elements=new Map();const storage=new Map();const calls=[];
 const ctx={Map,Set,Promise,Array,Object,JSON,Math,Number,String,encodeURIComponent,crypto:{randomUUID:()=> 'request-123456789'},
  document:{getElementById:id=>{if(!elements.has(id))elements.set(id,{textContent:'',innerHTML:''});return elements.get(id);},querySelectorAll:()=>[]},
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  API:'',ADMIN_TOKEN:'test',cardTypes:[{key:'one',needs_review:true}],Image:class{},
  fetch:async(url,opts)=>{calls.push({url,body:opts&&JSON.parse(opts.body)});return {ok:true,json:async()=>url.includes('review-save')?state(JSON.parse(opts.body)):{status:'ok',already_sent:false}};}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 Object.assign(ctx.cardReview,{active:true,ready:true,keys:['one','two'],index:0,dirty:true,state:{revision:'v1'},frames:[{key:'b',url:'test.png'}],selected:new Set(['b']),own:true,holo:{on:false}});
 return {ctx,calls,elements,storage};
}
test('approval waits for atomic save and advances once on repeated clicks',async()=>{
 const {ctx,calls}=setup();let release;let next=0;
 ctx.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));await new Promise(r=>release=r);return {ok:true,json:async()=>state(calls[0])};};
 ctx.reviewOpenCurrent=()=>next++;
 const first=ctx.reviewApprove();await ctx.reviewApprove();assert.equal(next,0);assert.equal(calls.length,1);
 assert.equal(calls[0].approve,true);assert.deepEqual(calls[0].frame_keys,['b']);release();await first;
 assert.equal(next,1);assert.equal(ctx.cardReview.index,1);
});
test('failed save keeps current card and draft, never advances',async()=>{
 const {ctx}=setup();ctx.fetch=async()=>({ok:false,status:409,json:async()=>({detail:'Conflict'})});
 let next=0;ctx.reviewOpenCurrent=()=>next++;await ctx.reviewApprove();
 assert.equal(next,0);assert.equal(ctx.cardReview.index,0);assert.equal(ctx.cardReview.dirty,true);assert.equal(ctx.cardReview.busy,false);
});
test('send to self saves first, has no recipient picker, deduplicates clicks',async()=>{
 const {ctx,calls}=setup();await ctx.reviewSendSelf();await ctx.reviewSendSelf();
 assert.equal(calls.length,2);assert.match(calls[0].url,/review-save/);assert.match(calls[1].url,/review-grant-self/);
 assert.equal(calls[1].body.key,'one');assert.equal(calls[1].body.request_id,'request-123456789');
 assert.equal('telegram_id' in calls[1].body,false);assert.equal(ctx.cardReview.index,0);
});
test('ambiguous grant failure retries the exact receipt',async()=>{
 const {ctx,calls}=setup();ctx.cardReview.dirty=false;let attempts=0;
 ctx.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));if(++attempts===1)throw Error('network');return {ok:true,json:async()=>({status:'ok',already_sent:true})};};
 await ctx.reviewSendSelf();await ctx.reviewSendSelf();assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);
});

test('empty or unknown frame selection blocks the write',async()=>{
 const {ctx,calls}=setup();
 for(const frames of [[],['unknown']]){
  ctx.cardReview.selected=new Set(frames);await ctx.reviewApprove();
  assert.equal(ctx.cardReview.dirty,true);assert.equal(calls.length,0);
 }
});
test('incomplete approval checks the state once and keeps the draft on mismatch',async()=>{
 const {ctx,calls}=setup();
 ctx.fetch=async(url,opts)=>{calls.push(opts.method||'GET');return {ok:true,json:async()=>({})}};
 await ctx.reviewApprove();assert.deepEqual(calls,['POST','GET']);
 assert.equal(ctx.cardReview.index,0);assert.equal(ctx.cardReview.dirty,true);
});
test('a lost acknowledgement only advances after matching readback',async()=>{
 const {ctx,calls}=setup();let body;
 ctx.reviewOpenCurrent=()=>{};
 ctx.fetch=async(url,opts)=>{
  calls.push(opts.method||'GET');
  if(opts.body){body=JSON.parse(opts.body);assert.equal(opts.retryMutation,false);throw Error('offline')}
  return {ok:true,json:async()=>state(body)};
 };
 await ctx.reviewApprove();assert.deepEqual(calls,['POST','GET']);assert.equal(ctx.cardReview.index,1);
});
test('grant needs a complete receipt before discarding the retry key',async()=>{
 const {ctx,calls,storage}=setup();ctx.cardReview.dirty=false;
 ctx.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));return {ok:true,json:async()=>({status:'ok'})}};
 await ctx.reviewSendSelf();await ctx.reviewSendSelf();
 assert.equal(storage.size,1);assert.deepEqual(calls[1],calls[0]);assert.ok(!ctx.cardReview.grants.one.done);
});
test('folder validation clears the previous selection before rejecting a duplicate',async()=>{
 const {ctx,elements}=setup();ctx.packDialog={reading:false};ctx.packUpBusy=false;
 ctx.preparedCards.rows=[{}];const f={name:'art.png'};
 await ctx.preparedRead([f,f]);assert.equal(ctx.preparedCards.rows.length,0);
 assert.equal(elements.get('prepared-go').disabled,true);
 assert.match(elements.get('prepared-status').textContent,/Повторяется/);
});
test('same key in another set is not a resumable upload',()=>{
 const {ctx}=setup();const c={key:'one',set_key:'alpha',card_class:'regular',style:'dark',rarity:'rare',god:'Афина'};
 assert.ok(ctx.packIdentity(c,{...c}));assert.ok(!ctx.packIdentity(c,{...c,set_key:'beta'}));
});
