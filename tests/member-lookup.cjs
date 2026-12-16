const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/../index.html','utf8');
function fn(name){
  const start = html.indexOf('function '+name+'(');
  assert.ok(start >= 0);
  return html.slice(start,html.indexOf('\n}',start)+2);
}
const ctx = {idCell:(id,href,label)=>({id,href,label})};
vm.runInNewContext(['memberLookupKey','memberLookupRows','memberLookupNote','memberTelegramCell',
  'admTgNick','escapeHtmlAdm','openMemberLookupLink'].map(fn).join('\n'),ctx);
const guest = {id:123,telegram_id:87654321,name:'Гость'};
const active = {id:456,telegram_id:123,phone:'+79121230000',username:'Example',email:'me@example.org'};
const alias = {id:789,telegram_id:789001,linked_accounts:{owner_user_id:456}};
const lookup = q=>ctx.memberLookupRows([guest,active,alias],[active],q);
const ids = q=>Array.from(lookup(q).rows,u=>u.id);

test('Explicit identifiers find the correct guest outside filters',()=>{
  for(const q of [' #123 ','№ 123','Карточка: #123','tg://user?id=87654321','Telegram ID: 87654321','87654321']){
    assert.deepEqual(ids(q),[123]);
    assert.match(ctx.memberLookupNote(lookup(q).hits.get(123)),/#123 · Telegram ID 87654321 · Вне фильтров/);
  }
  assert.deepEqual(ids('#12'),[]);
  assert.deepEqual(ids('Telegram ID: 123'),[456]);
  assert.deepEqual(ids('123'),[123,456]);
  assert.doesNotMatch(ctx.memberLookupNote(lookup('#456').hits.get(456)),/Вне фильтров/);
});
test('Text stays filtered, contacts and linked accounts still work',()=>{
  assert.deepEqual(ids('Гость'),[]);
  for(const q of ['@example','exAmple','912123','ME@EXAMPLE.ORG'])assert.deepEqual(ids(q),[456]);
  assert.equal(lookup('#789').hits.get(456).row,alias);
});
test('Telegram links respect nicknames and skip synthetic identifiers',()=>{
  assert.equal(ctx.memberTelegramCell(123,'').href,'tg://user?id=123');
  assert.equal(ctx.memberTelegramCell(123,'Example').href,'https://t.me/Example');
  for(const id of [null,undefined,0,-10,'12abc'])assert.equal(ctx.memberTelegramCell(id,'').href,'');
});
test('Dashboard link only searches after sign-in and only by card number',()=>{
  const calls=[];
  ctx.location={hash:'#member=123'};
  ctx.openMemberLookup=q=>calls.push(q);
  ctx.ADMIN_TOKEN='';
  ctx.openMemberLookupLink();
  ctx.ADMIN_TOKEN='fixture';
  for(const hash of ['#member=123abc','#member=0','#member=123&action=save','#member=123']){
    ctx.location.hash=hash;
    ctx.openMemberLookupLink();
  }
  assert.deepEqual(calls,['#123']);
});
