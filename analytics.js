// Read-only reports and an explicit, confirmed consultation receipt. One request on first opening / Apply; presentation changes are local.
(()=>{'use strict';
let root=null,data=null,busy=false,loaded=false;
const money=v=>v==null?'—':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
const displayMoney=v=>money(v).replace(/\u00a0/g,' ').replace(' ₽','\u00a0₽');
const number=v=>v==null?'—':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:1});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el=id=>root.querySelector('[data-an="'+id+'"]');
function mount(){
 const panel=document.getElementById('dashboard-analytics');if(!panel||root)return;
 root=document.createElement('div');root.className='analytics-view';root.id='analytics-view';
 root.innerHTML=`<form class="an-panel" data-an="form">
 <div class="an-filters">
 <label>Период<select data-an="preset"><option value="month">Этот месяц</option><option value="week">Эта неделя</option><option value="last30">Последние 30 дней</option><option value="previous_month">Прошлый месяц</option><option value="custom">Свои даты</option></select></label>
 <label>Сравнить с<select data-an="compare"><option value="previous_month">Месяц назад, те же даты</option><option value="previous_period">Предыдущим периодом</option><option value="custom">Другими датами</option></select></label>
 <label>Источник<select data-an="source"><option value="all">Все источники</option></select></label>
 <div class="an-dates" data-an="dates" hidden><label>С даты<input type="date" data-an="start"></label><label>По дату включительно<input type="date" data-an="end"></label></div>
 <div class="an-dates" data-an="baseline" hidden><label>Сравнение: с даты<input type="date" data-an="baseline_start"></label><label>По дату включительно<input type="date" data-an="baseline_end"></label></div>
 <label>Источник оплаты<select data-an="attribution"><option value="first">Первое касание</option><option value="last">Последнее перед оплатой</option></select></label>
 <label>Продукт<select data-an="product"><option value="all">Все продукты</option><option value="subscription">Подписки</option><option value="points">Покупки баллов</option><option value="premium">Премиум</option><option value="consultation">Личная консультация</option><option value="other">Прочее</option></select></label>
 <label>Шаг графика<select data-an="step"><option value="day">По дням</option><option value="week">По 7 дней</option></select></label>
 </div><div class="an-actions"><button class="an-primary" type="submit" data-an="apply">Показать</button><span class="an-status" data-an="status" role="status" aria-live="polite">Данные загружаются при открытии раздела.</span></div></form>
 <div data-an="report" hidden>
 <div class="an-range"><div><h2>Деньги и привлечение</h2><p data-an="ranges"></p></div><div class="an-actions"><button type="button" data-an="csv">Скачать CSV</button><button type="button" data-an="assistant">Спросить ИИ</button></div></div>
 <div class="an-kpis" data-an="kpis" style="margin-top:20px"></div>
 <section class="an-panel an-products"><div data-an="products"></div>
 <details class="an-consult" data-an="consult"><summary>Записать оплату за консультацию</summary>
 <form data-an="consult-form">
 <p class="an-note">Только отдельный перевод. Консультация в составе премиума уже учтена.</p>
 <div class="an-filters">
 <label>Поиск клиента<input type="search" data-an="consult-search" placeholder="Имя, ник или номер карточки" autocomplete="off" required></label>
 <label>Карточка клиента<select data-an="consult-user" required><option value="">Сначала введи данные</option></select></label>
 <label>Сумма, ₽<input data-an="consult-amount" type="text" inputmode="decimal" maxlength="12" placeholder="0,00" required></label>
 <label>Дата и время, МСК<input data-an="consult-date" type="datetime-local" required></label>
 </div>
 <div class="an-actions"><button type="submit" class="an-primary" data-an="consult-save">Записать оплату</button><span class="an-status" role="status" data-an="consult-status"></span></div>
 </form></details></section>
 <section class="an-panel" style="margin-top:20px"><div class="an-chart-top"><div><h3>Динамика двух периодов</h3><p class="an-note">Периоды совмещены по номеру дня от начала.</p></div><div class="an-chart-controls"><label>Показатель<select data-an="metric"><option value="gross">Поступления</option><option value="refunds">Возвраты</option><option value="net">После возвратов</option><option value="payments">Число оплат</option><option value="primary">Первичные</option><option value="repeat">Повторные</option><option value="discounted">Со скидкой</option><option value="discount_percent">Доля со скидкой, %</option><option value="discount_total">Сумма скидок</option><option value="shifts">Сдвиги платежей</option><option value="average_check">Средний чек</option></select></label><label>Вид<select data-an="style"><option value="line">Линии</option><option value="bars">Столбцы</option></select></label></div></div><div class="an-chart" data-an="chart"></div><div class="an-legend"><span>Выбранный период</span><span>Период сравнения</span></div><details><summary>Числа по дням</summary><div class="an-table-wrap" data-an="daily"></div></details></section>
 <div class="an-grid" style="margin-top:20px"><section class="an-panel"><h3>Откуда пришли деньги</h3><p class="an-note">По метке, сохранённой у оплаты. Неизвестный источник показан отдельно.</p><div data-an="sources"></div><div class="an-table-wrap" data-an="source-table"></div></section><section class="an-panel"><h3>Новые лиды и конверсия</h3><p class="an-note">Конверсия в первую оплату любого продукта.</p><div data-an="cohort"></div><div data-an="lead-sources"></div></section></div>
 <details class="an-panel an-film" data-an="film"><summary>Фильм и рекомендации участников</summary>
 <p class="an-note" data-an="f-range"></p>
 <div class="an-filters">
 <label>Источник зрителей<select data-an="f-source"></select></label>
 <label>Сравнить с<select data-an="f-other"></select></label>
 <label>Площадка аккаунта<select data-an="f-platform"><option value="">Все площадки</option><option value="tg">Telegram</option><option value="vk">ВКонтакте</option></select></label>
 <label>Данные<select data-an="f-mode"><option value="exact">Просмотренные секунды</option><option value="history">История · шаг 15 секунд</option></select></label>
 <label hidden>Длина фильма<select data-an="f-length"></select></label>
 </div>
 <div role="status" data-an="f-status"></div><button type="button" data-an="f-retry" hidden>Повторить</button>
 <div data-an="f-results" hidden>
 <h3 data-an="f-title"></h3><div data-an="f-plot"></div>
 <div data-an="f-metrics"></div>
 <p class="an-note" data-an="f-note"></p>
 <div class="an-ref" data-an="f-button"></div>
 <div class="an-ref"><h3>Рекомендации участников</h3>
 <p class="an-note">Первые входы за выбранный период по всем площадкам. Покупки этих людей по сегодняшний день. Фильтры фильма сюда не относятся.</p>
 <div data-an="f-ref"></div>
 <p class="an-note">Приглашение подтверждено в пределах 10 минут от первого входа, другой метки нет. Включены прямые входы в приложение. Суммы до возвратов и комиссий.</p>
 </div></div></details>
 <section class="an-panel an-forecast" style="margin-top:20px" data-an="forecast"></section>
 <details class="an-panel" style="margin-top:20px"><summary>Как считаем и что не вошло в отчёт</summary><div data-an="quality"></div></details>
 </div>`;
 panel.insertBefore(root,panel.children[2]||null);
 setupFilm();consultationForm();
 el('form').addEventListener('submit',e=>{e.preventDefault();load()});
 for(const field of ['preset','compare'])el(field).addEventListener('change',()=>{if(field==='preset')el('compare').value=el('preset').value==='week'?'previous_period':'previous_month';fields();el('status').textContent='Нажми «Показать», чтобы применить фильтры.'});
 for(const field of ['metric','style'])el(field).addEventListener('change',chart);
 el('csv').addEventListener('click',csv);
 el('assistant').addEventListener('click',()=>openAsstPopup('chat'));
 fields();
}
function fields(){for(const [box,selector,inputs]of[['dates','preset',['start','end']],['baseline','compare',['baseline_start','baseline_end']]]){const on=el(selector).value==='custom';el(box).hidden=!on;inputs.forEach(id=>el(id).required=on)}}
async function load(){
 if(busy||!ADMIN_TOKEN)return;
 if(!el('form').reportValidity())return;
 busy=true;el('apply').disabled=true;el('status').textContent='Считаю по текущей базе…';
 const params=new URLSearchParams();for(const id of ['preset','compare','source','start','end','baseline_start','baseline_end','attribution','step','product'])params.set(id,el(id).value);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
 try{
 const response=await fetch(API+'/admin/analytics/report?'+params,{headers:{'X-Admin-Token':ADMIN_TOKEN},signal:controller.signal});
 const result=await response.json();if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'Не удалось получить отчёт (HTTP '+response.status+')');
 if(!result.current||!result.products||!Array.isArray(result.series))throw Error('Сервер вернул неполный отчёт');
 detailRequest?.abort();applied=Object.fromEntries(params);data=result;loaded=true;render();
 el('status').textContent='Обновлено '+new Date(data.as_of).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' МСК. Автоопроса нет.';
 }catch(error){el('status').textContent=(error.name==='AbortError'?'Расчёт не ответил вовремя. Попробуй ещё раз.':error.message)+(data?' Ниже остаётся предыдущий отчёт с его датами.':'');}
 finally{clearTimeout(timer);busy=false;el('apply').disabled=false;}
}
function delta(key){const v=data.delta[key];if(v.amount===null)return '<span class="an-delta">Нет базы для сравнения</span>';const unit=key==='payments'?'': ' ₽';const value=Number(v.amount),good=key==='refunds'?value<0:value>0;return `<span class="an-delta ${value===0?'':good?'positive':'negative'}">${value>0?'+':''}${number(value)}${unit}${v.percent===null?' · % не определён':' · '+(v.percent>0?'+':'')+number(v.percent)+'%'}</span>`}
function table(headers,rows){return '<table><thead><tr>'+headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
let filmData,filmRequest;
const stamp=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const percent=(v,n)=>n?number(v*100/n)+'%':'—';
function setupFilm(){
 el('film').addEventListener('toggle',()=>{if(el('film').open&&!filmData)loadFilm(true)});
 for(const key of ['source','other','platform','length'])el('f-'+key).onchange=()=>loadFilm(false);
 el('f-mode').onchange=()=>{if(filmData)drawFilm()};
 el('f-retry').onclick=()=>loadFilm(!filmData);
}
async function loadFilm(reset){
 if(!data)return;
 const range=data.current_range;
 const source=reset?applied.source:(el('f-source').value||'all');
 let other=reset?'':el('f-other').value;
 if(other===source)other='';
 if(reset){el('f-platform').value='';el('f-length').replaceChildren()}
 const params=new URLSearchParams({start:range.start,end:range.end,source,other,platform:el('f-platform').value,length:el('f-length').value||0});
 filmRequest?.abort();
 const request=filmRequest=new AbortController(),timeout=setTimeout(()=>request.abort(),25000);
 el('f-range').textContent=range.label+' · Возвраты к просмотру учтены по сегодня';
 el('f-status').textContent='Загружаю статистику…';
 el('f-results').hidden=el('f-retry').hidden=true;
 try{
  const res=await fetch(API+'/admin/analytics/film?'+params,{headers:{'X-Admin-Token':ADMIN_TOKEN},cache:'no-store',signal:request.signal});
  if(!res.ok)throw Error();
  const result=await res.json();
  if(request!==filmRequest)return;
  const opts={all:'Все источники',...result.options};
  if(!opts[source])opts[source]=data.source_options.find(o=>o.value===source)?.label||source;
  if(other&&!opts[other])opts[other]=other;
  for(const [id,value] of [['source',source],['other',other]]){
   const select=el('f-'+id);select.replaceChildren();
   if(id==='other')select.add(new Option('Без сравнения',''));
   for(const [key,title] of Object.entries(opts))if(id==='source'||key!==source)select.add(new Option(title,key));
   select.value=value;
  }
  const lens=el('f-length');lens.parentElement.hidden=result.lengths.length<2;
  lens.replaceChildren(...result.lengths.map(n=>new Option(stamp(n),n)));lens.value=result.length;
  if(reset||!result.groups.some(g=>g[el('f-mode').value].n))el('f-mode').value=result.groups.some(g=>g.exact.n)||!result.groups.some(g=>g.history.n)?'exact':'history';
  filmData=result;
  drawFilm();
  el('f-status').textContent='';el('f-results').hidden=false;
 }catch(e){
  if(request!==filmRequest)return;
  el('f-status').textContent='Не удалось загрузить статистику фильма и приглашений.';
  el('f-retry').hidden=false;
 }finally{clearTimeout(timeout)}
}
function filmButtonReport(test){
 const title='<h3>Кнопка под фильмом · A/B</h3>';
 const note=body=>'<p class="an-note">'+body+'</p>';
 const rows=test?.variants;
 if(!Array.isArray(rows)||rows.length!==2)return title+note('Данные теста временно недоступны.');
 if(!rows.some(r=>r.shown))return title+note(rows.map(r=>esc(r.variant)+' «'+esc(r.label)+'»').join(' и ')+'. Пока нет подтверждённых показов.');
 const context='С '+esc(test.first)+' по всем источникам. Фильтры выше не применяются. Для конверсии считаем первые оплаты, включая пробные, у тех, кто видел кнопку 7 суток назад или раньше.';
 const pending=rows.some(r=>r.shown>r.mature)&&rows.some(r=>r.mature);
 return title+note(context)+rows.map((r,i)=>{
  const outcome=!r.shown?'Показов пока нет':r.mature?'Конверсия за 7 суток — '+number(r.converted)+' из '+number(r.mature)+' ('+pct(r.rate)+')':'Пока ни у кого не прошло 7 суток с показа';
  const actions=[['Видели',r.shown],['нажали',r.click],['за 10 секунд',r.quick],['увидели тарифы',r.plans],['выбрали тариф',r.choose],['получили ссылку',r.link],['первых оплат на сегодня',r.paid],['из них пробных',r.trial]];
  const issues=[['Ждали профиль',r.profile_wait],['ошибки',r.failure],['вернулись к фильму',r.back]];
  const line=items=>items.map(([label,count])=>label+' '+number(count)).join(' · ');
  return '<div class="series-'+i+'">'+esc(r.variant)+' «'+esc(r.label)+'»</div>'+
   note('<strong>'+outcome+'.</strong>')+
   note(line(actions)+'. '+line(issues)+'.');
 }).join('')+(pending?note('Итог предварительный. Часть зрителей ещё может оплатить в течение своих 7 суток.'):'')+
 (test.excluded?note('Исключено из сравнения — '+number(test.excluded)+'.'):'');
}
function drawFilm(){
 const {groups,referrals:r}=filmData,mode=el('f-mode').value,old=mode==='history';
 const len=old?1890:filmData.length;
 const list=groups.map(g=>g[mode]);
 const plot=el('f-plot');
 el('f-title').textContent=old?'Время просмотра по старому таймеру':'Удержание зрителей';
 plot.replaceChildren();
 if(!list.some(s=>s.n)){
  plot.textContent=old?'Для выбранного источника нет старых замеров.':'Пока нет записанных отрезков просмотра. Попробуй выбрать историю.';
 }else{
  plot.innerHTML='<div class="an-film-axis"><span>100%</span><span>50%</span><span>0%</span></div><div class="an-film-line"><svg viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true"></svg><div class="an-film-time"></div><input type="range" min="0" aria-label="Секунда фильма"></div><div class="an-film-read"></div>';
  const svg=plot.querySelector('svg'),slider=plot.querySelector('input'),read=plot.querySelector('.an-film-read');
  slider.max=old?len:len-1;slider.step=old?15:1;slider.value=0;
  plot.querySelector('.an-film-time').innerHTML=[0,.25,.5,.75,1].map(x=>'<span>'+stamp(Math.round(len*x))+'</span>').join('');
  list.forEach((s,i)=>{
   if(!s.n)return;
   const path=document.createElementNS(svg.namespaceURI,'path');
   path.setAttribute('d','M0 '+(220-s.points[0][1]*220/s.n)+' '+s.points.map(([sec,n])=>'H'+(sec/len*1000)+'V'+(220-n*220/s.n)).join(' ')+' H1000');
   path.setAttribute('class','series-'+i);svg.append(path);
  });
  const cursor=document.createElementNS(svg.namespaceURI,'path');svg.append(cursor);
  function show(sec){
   slider.value=sec;slider.setAttribute('aria-valuetext',stamp(sec));
   cursor.setAttribute('d','M'+(1000*sec/len)+' 0v220');
   read.innerHTML='<strong>'+stamp(sec)+'</strong>'+list.map((s,i)=>{
    let n=0;for(const [at,total] of s.points){if(at>(old?Math.max(0,sec-1):sec))break;n=total}
    const stops=s.exits.find(p=>p[0]===sec)?.[1]||0;
    return '<div class="series-'+i+'">'+esc(groups[i].title)+' · '+(s.n?number(n)+' из '+number(s.n)+' ('+percent(n,s.n)+')'+(old?'':' · остановились здесь '+number(stops)):'нет замеров')+'</div>';
   }).join('');
  }
  svg.onpointermove=svg.onpointerdown=e=>{
   const rect=svg.getBoundingClientRect(),step=+slider.step;
   show(Math.max(0,Math.min(+slider.max,Math.round((e.clientX-rect.left)/rect.width*len/step)*step)));
  };
  slider.oninput=()=>show(+slider.value);show(old?15:0);
 }
 const kpis=rows=>'<div class="an-cohort">'+rows.map(([v,label])=>'<div><strong>'+esc(v)+'</strong><span>'+esc(label)+'</span></div>').join('')+'</div>';
 el('f-button').innerHTML=filmButtonReport(filmData.button_test);
 el('f-metrics').innerHTML=list.map((s,i)=>{
  const g=groups[i];
  return '<div class="series-'+i+'">'+esc(g.title)+'</div>'+kpis([[number(g.starts),'начали смотреть'],[number(s.n),'с замером'],[s.n?stamp(s.average):'—','в среднем'],[percent(s.half,s.n),old?'не менее 15:45':'смотрели середину'],[percent(s.done,s.n),'досмотрели'],[percent(s.paid,s.n),'первая оплата за 7 дней']])+
   '<p class="an-note">Без замера в обоих режимах — '+number(g.unmeasured)+'. '+(g.timer_only?'Замеров без записи о запуске — '+number(g.timer_only)+'. ':'')+'Первых оплат — '+number(s.paid)+', из них тест-драйвов — '+number(s.trials)+'.</p>';
 }).join('');
 el('f-note').textContent=(old?'Оценка по максимальному времени таймера с шагом в 15 секунд. Таймер не показывает место выхода из фильма. Досмотр определяется по событию завершения.':'Учитываем фактически просмотренные секунды один раз на человека. Остановка — последняя полученная позиция после суток без продолжения. Досмотр — последние три секунды фильма.')+' Проценты среди зрителей с замером в этом режиме. Первые оплаты отслеживаются до 7 дней с начала просмотра, у свежих просмотров срок ещё идёт.';
 el('f-ref').innerHTML=kpis([[number(r.leads),'лидов'],[number(r.paid),'оплатили'],[percent(r.paid,r.leads),'конверсия'],[number(r.trials),'тест-драйвов'],[number(r.payments),'платежей'],[money(r.gross),'поступления']])+
 (r.rows.length?'<div class="an-table-wrap" tabindex="0">'+table(['Кто пригласил','Лиды','Оплатили','Конверсия','Тест-драйвы','Платежи','Поступления'],r.rows.map(x=>[x.name+' · №'+x.id,x.leads,x.paid,percent(x.paid,x.leads),x.trials,x.payments,money(x.gross)]))+'</div>':'За этот период подтверждённых рекомендаций нет.');
 const ref=el('f-ref');
 const headings=Array.from(ref.querySelectorAll('th'),cell=>cell.textContent);
 ref.querySelectorAll('td').forEach(cell=>cell.dataset.label=headings[cell.cellIndex]);
}

const pct=v=>v==null?'—':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:2})+'%';
const fmtMetric=(key,v)=>key==='discount_percent'?pct(v):['primary','repeat','payments','discounted','shifts'].includes(key)?number(v):money(v);
const shortDate=v=>v?v.slice(0,10).split('-').reverse().join('.'):'дата неизвестна';
function operations(result,mode,weekly){
 if(mode==='shifts')return result.shifts.map(x=>`<div class="an-op"><div><b>${esc(x.name)} · №${Number(x.user_id)}</b><div>${esc(shortDate(x.at))} · ${x.previous?'с '+esc(shortDate(x.previous))+' ':''}на ${esc(shortDate(x.target))}${x.restored?' · по истории':''}</div></div><strong>${x.days?'на '+number(x.days)+' дн.':'срок неизвестен'}</strong></div>`).join('');
 const rows=result.items.filter(x=>mode==='discounted'?Number(x.discount)>0:mode==='primary'?x.primary===true:mode==='repeat'?x.primary===false:true);
 return rows.map(x=>`<div class="an-op"><div><b>${esc(x.name)} · №${Number(x.user_id)}</b><div>${weekly?esc(shortDate(x.at))+' · ':''}${esc(x.at.slice(11,16))} · ${esc(x.purpose)}${x.refund||x.primary==null?'':x.primary?' · первичный':' · повторный'}${x.trial?' · пробный':''}</div>${Number(x.discount)>0?`<div>Скидка ${displayMoney(x.discount)} (${pct(x.discount_percent)}) от ${displayMoney(Number(x.amount)+Number(x.discount))}</div>`:''}</div><strong>${x.refund?'−':''}${displayMoney(x.amount)}</strong></div>`).join('');
}
let productRequest;
function consultationForm(){
 const form=el('consult-form'),panel=el('consult'),search=el('consult-search'),client=el('consult-user');
 const amount=el('consult-amount'),date=el('consult-date'),status=el('consult-status'),submit=el('consult-save');
 const now=()=>new Date(Date.now()+10800000).toISOString().slice(0,16);
 let saving=false;
 function find(){
  const q=search.value.toLowerCase().trim().replace(/^[#@№]/,'');
  const matches=q?allUsers.filter(x=>x.id&&(String(x.id)===q||[x.name,x.full_name,x.username].some(s=>s&&s.toLowerCase().includes(q)))):[];
  matches.sort((a,b)=>Number(String(b.id)===q)-Number(String(a.id)===q));
  client.replaceChildren(new Option(!q?'Сначала введи данные':matches.length?'Выбери карточку':'Нет совпадений',''));
  for(const u of matches.slice(0,50)){
   const title=(u.full_name||u.name||'Участник')+(u.username?' @'+u.username:'');
   client.add(new Option('№'+u.id+' · '+title,String(u.id)));
  }
  status.textContent=matches.length>50?'Показаны первые 50. Уточни имя или номер карточки.':'';
 }
 panel.addEventListener('toggle',async()=>{
  if(!panel.open||saving)return;
  date.max=now();if(!date.value)date.value=date.max;
  if(!allUsers.length){status.textContent='Загружаю карточки…';await loadUsers();find()}
  if(!allUsers.length)status.textContent='Карточки недоступны. Обнови дашборд.';
 });
 search.addEventListener('input',find);
 form.addEventListener('input',e=>{if(!saving&&e.target!==search)status.textContent=''});
 date.addEventListener('focus',()=>date.max=now());
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(saving||!form.reportValidity())return;
  const value=amount.value.trim().replace(',','.');
  if(!/^\d{1,9}(\.\d{1,2})?$/.test(value)||Number(value)<=0){status.textContent='Укажи сумму в рублях, например 5000 или 5000,50.';amount.focus();return}
  if(date.value>now()){status.textContent='Время платежа ещё не наступило.';return}
  const payload={user_id:Number(client.value),amount:value,paid_at:date.value,confirmed:true};
  const description=client.selectedOptions[0].text+' · '+money(value)+' · '+shortDate(date.value)+' '+date.value.slice(11,16)+' МСК';
  if(!confirm('Записать отдельную оплату за личную консультацию?\n'+description+'\n\nПодписка и премиум не изменятся.'))return;
  saving=true;form.querySelectorAll('input,select,button').forEach(x=>x.disabled=true);
  status.textContent='Сохраняю…';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
  try{
   const res=await fetch(API+'/admin/analytics/consultation',{method:'POST',headers:{'X-Admin-Token':ADMIN_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
   const result=await res.json();
   if(!res.ok||!result.ok){status.textContent=typeof result.detail==='string'?result.detail:'Проверь данные и права доступа.';return}
   form.reset();find();date.value=date.max=now();
   status.textContent=(result.duplicate?'Уже учтено. Повторной записи нет. ':'Оплата учтена. ')+description;
   await Promise.allSettled([loadPayments(),loadStats(),loadUsers(),load()]);
  }catch{status.textContent='Нет подтверждения. Повтори с той же карточкой, суммой и временем. Повторный запрос защищён от дубля.'}
  finally{clearTimeout(timer);saving=false;form.querySelectorAll('input,select,button').forEach(x=>x.disabled=false)}
 });
}
function breakdown(){
 productRequest?.abort();
 const box=el('products'),r=data.current;
 const rows=data.products.filter(x=>applied.product==='all'?x.payments||x.shifts||x.refund_operations:x.product===applied.product);
 if(applied.product==='all')rows.push({...r,title:'Всего',product:'all'});
 const labels=['Продукт','Поступило','Оплат','Первичные','Повторные','Со скидкой','Сдвиги'];
 const link=(x,k,label=number(x[k]))=>['primary','repeat','shifts'].includes(k)&&!['subscription','all'].includes(x.product)?'—':x[k]?`<button type="button" class="an-drill" data-kind="${k}" aria-label="${esc(x.title)} · ${labels[['','','payments','primary','repeat','discounted','shifts'].indexOf(k)]} · ${label}" aria-expanded="false">${label}</button>`:label;
 box.innerHTML=`<h3>Оплаты по продуктам</h3><div class="an-ledger"><table><thead><tr>${labels.map(x=>'<th scope="col">'+x+'</th>').join('')}</tr></thead><tbody>${rows.map((x,i)=>`<tr data-idx="${i}" class="${['all','subscription'].includes(x.product)?'':'an-single'}"><th scope="row">${esc(x.title)}</th>${[displayMoney(x.gross),link(x,'payments'),link(x,'primary'),link(x,'repeat'),link(x,'discounted',x.payments?number(x.discounted)+' · '+pct(x.discount_percent):'—'),link(x,'shifts')].map((v,j)=>`<td data-label="${labels[j+1]}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 <p class="an-note">Первичные и повторные — только по подписке, с начала учёта. Доля скидок — от всех оплат в строке. ${r.discounted?'Сумма скидок '+money(r.discount_total)+'. ':''}${r.discount_unknown?'Нет данных о скидке для '+number(r.discount_unknown)+' из '+number(r.payments)+'. ':''}Сдвиги — по дате переноса, без заморозок. Источник — по последней оплате подписки.</p><div data-an="drill" class="an-operations" role="status" hidden></div>`;
 const panel=el('drill');
 function closeDetail(){
  const target=box.querySelector('.an-drill[aria-expanded=true]');
  if(!target)return;
  productRequest?.abort();productRequest=null;
  target.setAttribute('aria-expanded','false');
  panel.hidden=true;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
 }
 box.onkeydown=ev=>{
  if(ev.key!=='Escape'||panel.hidden||(!panel.contains(ev.target)&&!ev.target.matches('.an-drill[aria-expanded=true]')))return;
  ev.preventDefault();ev.stopPropagation();closeDetail();
 };
 function showDetail(){
  const close=document.createElement('button');
  close.type='button';close.className='an-detail-back';close.textContent='Вернуться к показателю';
  close.onclick=closeDetail;
  panel.append(close);
  const target=box.querySelector('.an-drill[aria-expanded=true]');
  if(document.activeElement===target&&target.matches(':focus-visible')){
   panel.tabIndex=-1;
   panel.focus({preventScroll:true});
  }
  if(panel.getBoundingClientRect().top>innerHeight-150&&(document.activeElement===target||document.activeElement===panel||document.activeElement===document.body))panel.scrollIntoView({block:'start'});
 }
 box.onclick=async ev=>{
  const btn=ev.target.closest('.an-drill');if(!btn)return;
  const open=btn.getAttribute('aria-expanded')==='true';
  productRequest?.abort();productRequest=null;
  box.querySelector('[aria-expanded=true]')?.setAttribute('aria-expanded','false');
  if(open){panel.hidden=true;return}
  btn.setAttribute('aria-expanded','true');
  panel.hidden=false;panel.textContent='Загружаю детализацию…';
  const x=rows[Number(btn.closest('tr').dataset.idx)],kind=btn.dataset.kind;
  const query=new URLSearchParams({scope:'period',start:data.current_range.start,end:data.current_range.end,source:applied.source,attribution:applied.attribution,product:x.product});
  const controller=productRequest=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
  try{
   const res=await fetch(API+'/admin/analytics/payments?'+query,{headers:{'X-Admin-Token':ADMIN_TOKEN},cache:'no-store',signal:controller.signal});
   if(!res.ok)throw Error();
   const result=await res.json();
   if(productRequest!==controller||!panel.isConnected)return;
   if(!sameTotals(result.totals,x)){panel.textContent='Данные изменились. Обнови отчёт кнопкой «Показать».';showDetail();return}
   panel.innerHTML=`<div class="an-ops-head">${esc(btn.getAttribute('aria-label'))}${kind==='discounted'?' · Сумма скидок '+money(x.discount_total):''}</div>`+operations(result,kind,true);
   showDetail();
  }catch{
   if(productRequest!==controller||!panel.isConnected)return;
   panel.innerHTML='Не удалось загрузить детализацию. <button class="an-date-retry" type="button">Повторить</button>';
   panel.querySelector('button').onclick=()=>{btn.setAttribute('aria-expanded','false');btn.click()};
   showDetail();
  }finally{clearTimeout(timer)}
 };
}
function sameTotals(a,b){
 return ['gross','refunds','payments','refund_operations','discounted','discount_total','shifts','primary','repeat'].every(k=>Number(a[k])===Number(b[k]));
}
function render(){
 breakdown();
 filmRequest?.abort();filmRequest=null;filmData=null;if(el('film').open)loadFilm(true);
 el('report').hidden=false;el('ranges').innerHTML=esc(data.current_range.label)+'<br>Сравнение: '+esc(data.previous_range.label)+(data.equal_duration?'':'<br>Длительность периодов различается.');
 const metrics=[['gross','Поступления'],['refunds','Возвраты'],['net','После возвратов'],['average_check','Средний чек']];
 // Keep all four amounts the same size, with a fallback break only between thousands.
 const digits=Math.max(7,...metrics.map(([key])=>money(data.current[key]).length));
 el('kpis').style.setProperty('--amount-size',(115/digits)+'cqi');
 el('kpis').innerHTML=metrics.map(([key,title])=>`<div class="an-kpi"><small>${title}</small><strong>${displayMoney(data.current[key])}</strong>${delta(key)}<small>Ранее ${money(data.previous[key])}</small></div>`).join('');
 const selected=el('source').value;el('source').innerHTML='<option value="all">Все источники</option>'+data.source_options.map(s=>`<option value="${esc(s.value)}">${esc(s.label)}</option>`).join('');el('source').value=selected;
 const sources=[...data.sources].sort((a,b)=>Number(b.gross)-Number(a.gross));const total=Number(data.current.gross);
 el('sources').innerHTML=sources.length?sources.map(s=>`<div class="an-source"><div class="an-source-head"><span class="an-source-name">${esc(s.origin)}</span><strong>${money(s.gross)}</strong></div><div class="an-bar"><i style="width:${total>0?Math.max(0,Math.min(100,Number(s.gross)/total*100)):0}%"></i></div></div>`).join(''):'<p class="an-empty">За эти даты оплат нет.</p>';
 el('source-table').innerHTML=table(['Источник','Поступило','Ранее','Вернули','Итог','Первичные','Повторные','Со скидкой','Доля','Сдвиги'],sources.map(s=>[s.origin,money(s.gross),money(s.previous_gross),money(s.refunds),money(s.net),s.primary,s.repeat,s.discounted,pct(s.discount_percent),s.shifts]));
 const ac=data.acquisition;
 if(ac){const x=ac.current,y=ac.previous;el('cohort').innerHTML=`<div class="an-cohort"><div><strong>${number(x.leads)}</strong><span>лидов · ранее ${number(y.leads)}</span></div><div><strong>${x.conversion==null?'—':number(x.conversion)+'%'}</strong><span>конверсия · ранее ${y.conversion==null?'—':number(y.conversion)+'%'}</span></div></div><p class="an-note">${x.paid} оплативших из ${x.mature} карточек с завершённым окном 7 дней. ${esc(ac.definition)}</p><details style="margin-top:14px"><summary>Покрытие данных</summary><p>Окно ещё не завершено: ${x.pending}. Не связаны с карточкой: ${x.unmatched}. Неопределённая история оплат: ${x.uncertain_history}. Архив без идентификаторов: ${x.archived_unmatched}, отдельно от лидов выше. Неоднозначные связи в двух периодах: ${ac.ambiguous}. Эти категории могут пересекаться и не входят в знаменатель конверсии.</p></details>`;
 const groups=new Map();for(const s of x.sources)groups.set(s.origin,(groups.get(s.origin)||0)+s.leads);
 el('lead-sources').innerHTML='<div class="an-table-wrap">'+table(['Первый источник','Лиды'],[...groups.entries()].sort((a,b)=>b[1]-a[1]))+'</div>';
 }
 el('forecast').innerHTML=data.forecast?`<h3>Если текущий темп сохранится</h3><strong>${money(data.forecast.net)}</strong><p class="an-note">Оценка месяца после возвратов. Поступления ${money(data.forecast.gross)}, возвраты ${money(data.forecast.refunds)}.</p><p class="an-note" style="margin-top:12px">${esc(data.forecast.method)} Наблюдений: ${data.forecast.days_observed} завершённых дней.</p>`:'<h3>Оценка до конца месяца</h3><p class="an-note" style="margin-top:12px">Появится для текущего месяца после 7 завершённых дней. Для других дат прогноз не строится.</p>';
 const q=data.quality;
 el('quality').innerHTML=`<p>Поступления и средний чек — до комиссий. «После возвратов» не означает прибыль. Даты оплат взяты из учёта клуба, возвратов — из даты записи возврата. Это не банковская выписка.</p><p>Оплат: ${data.current.payments}; возвратных операций: ${data.current.refund_operations}. Повторные уведомления одного заказа исключены до выбора периода. Частичные возвраты считаются по приращениям. Переводы с подтверждением не прибавляются повторно.</p><p>Во всей истории без надёжной даты: оплаты ${money(q.undated.payments)}, возвраты ${money(q.undated.refunds)}. Они не включены в выбранные периоды.</p><p>Неопознанных платежей: ${q.unresolved}; непривязанных финансовых документов: ${q.unresolved_docs}; конфликтных строк: ${q.conflicting}; конфликтов переводов: ${q.manual_conflicts.length}; возвратов: ${q.refund_conflicts.length}. При наличии таких записей полнота итога не подтверждена.</p><p>Источник денег — сохранённая метка на оплате, источник лида — первое известное касание. Telegram как способ входа не считается источником рекламы. Связанные учётные карточки с общим плательщиком объединены. Историческая база не доказывает абсолютную первую покупку до начала учёта.</p>`;
 chart();
}
function chart(){if(!data)return;const key=el('metric').value,cur=data.series,prev=data.previous_series,n=Math.max(cur.length,prev.length,1);const values=[...cur,...prev].map(s=>s[key]).filter(x=>x!=null).map(Number),max=Math.max(1,...values),min=Math.min(0,...values),W=Math.max(250,el('chart').clientWidth),H=290,R=12,T=18,B=40;
 const compact=Intl.NumberFormat('ru',{notation:'compact',maximumFractionDigits:1});
 const ticks=Array.from({length:5},(_,i)=>min+(max-min)*i/4);
 const labels=ticks.map(value=>compact.format(value));
 const context=document.createElement('canvas').getContext('2d');
 if(context)context.font='12px system-ui';
 const widths=labels.map(text=>context?context.measureText(text).width:text.length*8);
 const L=Math.max(50,Math.ceil(Math.max(...widths))+12);
 const X=i=>L+(i+.5)*(W-L-R)/n,Y=v=>T+(max-v)/(max-min)*(H-T-B),zero=Y(0),bar=(W-L-R)/n*.3;
 let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(el('metric').selectedOptions[0].textContent)}: выбранный период и сравнение. Точные значения в таблице ниже.">`;
 for(let k=0;k<ticks.length;k++){const y=Y(ticks[k]);svg+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="currentColor" opacity=".14"/><text x="${L-10}" y="${y+4}" text-anchor="end">${esc(labels[k])}</text>`;}
 for(const [rows,cls,index]of[[cur,'an-current',0],[prev,'an-previous',1]]){
 if(el('style').value==='bars'){rows.forEach((s,i)=>{if(s[key]==null)return;const v=Number(s[key]),x=X(i)+(index?1:-1)*bar*.55;svg+=`<rect x="${x-bar/2}" y="${Math.min(zero,Y(v))}" width="${bar}" height="${Math.max(1,Math.abs(zero-Y(v)))}" fill="${index?'var(--an-green)':'var(--an-purple)'}" opacity=".8" rx="2"><title>${esc(s.date)} · ${esc(fmtMetric(key,v))}</title></rect>`})}
 else{let segment=[];const flush=()=>{if(segment.length)svg+=`<polyline class="${cls}" points="${segment.join(' ')}" fill="none" stroke-width="3" stroke-linejoin="round" ${index?'stroke-dasharray="6 5"':''}/>`;segment=[]};rows.forEach((s,i)=>{if(s[key]==null){flush();return}const v=Number(s[key]);segment.push(X(i)+','+Y(v));svg+=`<circle class="${cls}" cx="${X(i)}" cy="${Y(v)}" r="3" fill="var(--bg)"><title>${esc(s.date)} · ${esc(fmtMetric(key,v))}</title></circle>`});flush();}}
 for(let i=0;i<n;i+=Math.max(1,Math.ceil(n/(W<400?4:6))))svg+=`<text x="${X(i)}" y="${H-12}" text-anchor="middle">${cur[i]||prev[i]?1+Math.round((Date.parse((cur[i]||prev[i]).date)-Date.parse((cur[i]?cur[0]:prev[0]).date))/86400000):i+1}</text>`;
 el('chart').innerHTML=svg+'</svg>';
 if(el('daily').dataset.metric!==key||el('daily').report!==data){
   el('daily').report=data;el('daily').dataset.metric=key;
   dailyRows(key);
 }
}
let applied, detailRequest;
function dailyRows(key){
 const box=el('daily'),fmt=v=>fmtMetric(key,v);
 const dateLabel=date=>new Date(date+'T00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'}).replace(' г.','');
 function cell(row,side){
  if(!row)return '<div></div>';
  const label=dateLabel(row.date);
  const title=row.payments||row.refund_operations||row.shifts?
    `<button type="button" class="an-date" aria-expanded="false" data-side="${side}">${esc(label)}</button>`:`<span>${esc(label)}</span>`;
  return `<div class="an-pair">${title}<b>${fmt(row[key])}</b><small>Первичные ${number(row.primary)} · Повторные ${number(row.repeat)}<br>Со скидкой ${number(row.discounted)} · ${pct(row.discount_percent)}<br>Сдвиги ${number(row.shifts)}</small></div>`;
 }
 const rows=['<div class="an-line an-caption"><span>Выбранный период</span><span>Сравнение</span></div>'];
 for(let i=0;i<Math.max(data.series.length,data.previous_series.length);i++){
  rows.push(`<div class="an-line" data-row="${i}">${cell(data.series[i],0)}${cell(data.previous_series[i],1)}</div>`);
 }
 box.innerHTML=rows.join('');
 box.closest('details').querySelector('summary').textContent=applied.step==='week'?'Числа по неделям':'Числа по дням';
 box.onclick=e=>{
  const btn=e.target.closest('button.an-date');
  if(!btn)return;
  const open=btn.getAttribute('aria-expanded')==='true';
  detailRequest?.abort();
  box.querySelector('.an-operations')?.remove();
  box.querySelector('[aria-expanded=true]')?.setAttribute('aria-expanded','false');
  if(open)return;
  const line=btn.closest('[data-row]'),i=Number(line.dataset.row),prev=btn.dataset.side==='1';
  const series=prev?data.previous_series:data.series,range=prev?data.previous_range:data.current_range;
  const row=series[i],start=i?row.date+'T00:00:00+03:00':range.start;
  const end=series[i+1]?series[i+1].date+'T00:00:00+03:00':range.end;
  const panel=document.createElement('div');panel.className='an-operations';panel.setAttribute('aria-live','polite');
  line.after(panel);btn.setAttribute('aria-expanded','true');
  const weekly=applied.step==='week';
  const query=new URLSearchParams({start,end,source:applied.source,attribution:applied.attribution,product:applied.product});
  async function show(){
    const controller=detailRequest=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    panel.textContent='Загружаю операции…';
    try{
     const response=await fetch(API+'/admin/analytics/payments?'+query,{headers:{'X-Admin-Token':ADMIN_TOKEN},cache:'no-store',signal:controller.signal});
     if(!response.ok)throw Error();
     const result=await response.json();
     if(!panel.isConnected||detailRequest!==controller)return;
     if(!sameTotals(result.totals,row)){
       panel.textContent='Данные изменились. Обнови отчёт кнопкой «Показать».';
       return;
     }
     panel.innerHTML=`<div class="an-ops-head">${esc(dateLabel(row.date))} · Оплат ${number(row.payments)} на ${money(row.gross)}${row.refund_operations?' · Возвраты '+money(row.refunds):''}</div>`+
       operations(result,'payments',weekly)+(result.shifts.length?'<h4>Сдвиги</h4>'+operations(result,'shifts',weekly):'');
    }catch{
     if(!panel.isConnected||detailRequest!==controller)return;
     panel.innerHTML='Не удалось загрузить операции. <button type="button" class="an-date-retry">Повторить</button>';
     panel.querySelector('button').onclick=show;
    }finally{clearTimeout(timer)}
  }
  show();
 };
}
function csv(){if(!data)return;const rows=[['Период','Дата','Поступления','Возвраты','После возвратов','Оплат','Средний чек','Первичные','Повторные','Со скидкой','Доля, %','Сумма скидок','Сдвиги','Нет данных о скидке']];for(const [name,series]of[[data.current_range.label,data.series],[data.previous_range.label,data.previous_series]])for(const x of series)rows.push([name,x.date,x.gross,x.refunds,x.net,x.payments,x.average_check??'',x.primary,x.repeat,x.discounted,x.discount_percent??'',x.discount_total,x.shifts,x.discount_unknown]);const text='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\r\n'),url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='club-analytics.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function ensure(){
 mount();
 if(!root||root.closest('.dashboard-panel').hidden)return;
 if(!loaded&&!busy&&ADMIN_TOKEN)load();
 else if(data&&el('chart').querySelector('svg')?.viewBox.baseVal.width!==Math.max(250,el('chart').clientWidth))chart();
}
window.ClubAnalytics={ensure};
let frame;window.addEventListener('resize',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(root&&!root.closest('.dashboard-panel').hidden)chart()})});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensure);else ensure();
})();
