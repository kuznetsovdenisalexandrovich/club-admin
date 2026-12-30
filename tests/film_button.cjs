const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','analytics.js'),'utf8');
const ctx={document:{readyState:'loading',addEventListener(){}},window:{addEventListener(){}},Intl};
vm.runInNewContext(source.replace('window.ClubAnalytics={ensure};','window.testButton=filmButtonReport;'),ctx);
const draw=ctx.window.testButton;
const variants=['A','B'].map((variant,i)=>({
 variant,label:i?'Получить доступ к клубу':'Получить доступ',shown:100,click:51,quick:13,plans:39,choose:12,link:9,paid:7,trial:1,profile_wait:2,failure:1,back:4,mature:80,converted:5,rate:6.25
}));
test('compares mature viewers separately from ongoing seven-day windows',()=>{
 const html=draw({first:'31.12.2026',variants,excluded:2});
 assert.match(html,/5 из 80 \(6,25%\)/);
 assert.match(html,/первых оплат на сегодня 7/);
 assert.match(html,/получили ссылку 9/);
 assert.match(html,/Итог предварительный/);
 assert.match(html,/Исключено из сравнения — 2/);
 assert.match(html,/Фильтры выше не применяются/);
 assert.doesNotMatch(html,/выиграл|побед|NaN|undefined|<script/);
});
test('distinguishes no impressions, unclosed periods and failed queries; escapes input',()=>{
 assert.match(draw(null),/недоступны/);
 assert.match(draw({variants:variants.map(x=>({...x,shown:0}))}),/нет подтверждённых показов/);
 const early=draw({first:'31.12.2026',variants:variants.map(x=>({...x,label:'<test>',mature:0,converted:0,rate:null}))});
 assert.match(early,/не прошло 7 суток/);
 assert.doesNotMatch(early,/0%|<test>|NaN|undefined/);
});
