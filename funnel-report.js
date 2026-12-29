/* Read-only funnel workspace: explicit periods, denominators, and observed paths. */
const funnelNames={A:'Боги продаж',B:'Моя задача',C:'Вытащи из игнора',D:'Продажи — это секс'};
const funnelActions={shown:'Показ',started:'Запуск медиа / ответ в игре',game_completed:'Завершение игры',completed:'Досмотр',access_shown:'Предложение доступа',payment_open:'Открытие оплаты',next:'Следующая ветка',channel_open:'Открытие канала',demo_open:'Демо'};
function funnelTable(headers,rows){const e=escapeHtmlText;return '<div class="funnel-table-scroll" tabindex="0" role="region" aria-label="Таблица, можно прокрутить по горизонтали"><table><thead><tr>'+headers.map(x=>'<th>'+e(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+e(String(x??'—'))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';}
function funnelRate(n,d,p){return d?String(p??Math.round(n*1000/d)/10)+'% · '+n+' из '+d:'— · нет базы';}
function funnelControls(){
  return `<form id="funnel-filters" class="funnel-filters">
    <label><span>Период</span><select name="preset">
      <option value="all">Вся история</option><option value="7">Последние 7 дней</option>
      <option value="30">Последние 30 дней</option><option value="custom">Свои даты</option>
    </select></label>
    <label><span>С · МСК</span><input name="start" type="date"></label>
    <label><span>По · МСК</span><input name="end" type="date"></label>
    <label><span>Первая ветка</span><select name="branch"><option value="">Все ветки</option>`+
      Object.entries(funnelNames).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+`</select></label>
    <label><span>Сообщение</span><select name="content"><option value="">Все сообщения</option></select></label>
    <button class="action-btn" type="submit">Показать</button>
    </form><p class="pay-meta">Даты включительно по Москве. Ветка отбирает назначения после фильма, сообщение — отправки. Фильтры не меняют настройки.</p>`;
}
function funnelPeriod(form){
  const fields=form.elements;
  return {start:fields.start.value,end:fields.end.value,branch:fields.branch.value,content:fields.content.value};
}
function funnelEdit(form){
  form.dataset.edited='';
  for(const id of ['ge-film','ge-messages']){
    const box=repEl(id);
    delete box.repRequest;box.removeAttribute('aria-busy');box.replaceChildren();
  }
  const {start,end}=funnelPeriod(form);
  const invalid=start&&end&&start>end;
  repEl('ge-film').append(repText(invalid?'Дата начала позже даты окончания. Исправь период.':'Нажми «Показать», чтобы применить фильтры.','rep-msg'));
  form.querySelector('button').disabled=false;
  return !invalid;
}
function funnelChange(e){
  const form=e.target.closest('#funnel-filters');
  if(!form)return;
  const {name,value}=e.target,fields=form.elements;
  if(name==='preset'){
    const n=Number(value);
    if(n){
      const today=admTodayStr();
      fields.end.value=today;
      fields.start.value=new Date(Date.parse(today)-(n-1)*86400000).toISOString().slice(0,10);
    }else if(value==='all')fields.start.value=fields.end.value='';
  }else if(name==='start'||name==='end')fields.preset.value='custom';
  funnelEdit(form);
}
function funnelCheck(d,requested,film){
  agRequire(d?.period&&Object.keys(requested).every(k=>d.period[k]===requested[k]));
  if(film){
    const branches=rows=>Array.isArray(rows)&&rows.length===4&&
      Object.keys(funnelNames).every(k=>rows.some(r=>r.variant===k));
    agRequire(d.experiment==='post_film_v1'&&d.window_days===7&&branches(d.variants)&&branches(d.exposure));
    agRequire(d.variants.every(r=>repFields(r,['assigned','shown','buyers_7d','matured_7d','matured_buyers_7d'])&&
      r.shown<=r.assigned&&r.buyers_7d<=r.assigned&&r.matured_7d<=r.assigned&&r.matured_buyers_7d<=Math.min(r.buyers_7d,r.matured_7d)&&
      (!requested.content||r.variant===requested.content||r.assigned===0)));
    agRequire(d.exposure.every(r=>repFields(r,['shown','started','game_completed','completed','payment_open','buyers_after_shown'])&&r.buyers_after_shown<=r.shown));
    const total=d.variants.reduce((a,r)=>a+r.assigned,0);
    agRequire(Array.isArray(d.journeys)&&d.journeys.every(r=>repCount(r.count))&&d.journeys.reduce((a,r)=>a+r.count,0)===total);
    agRequire(agObject(d.quality)&&Array.isArray(d.people)&&d.people.length===total&&d.people.every(p=>agId(p.user_id)&&
      admUtcDate(p.assigned_at)&&(!p.payment_at||admUtcDate(p.payment_at))&&Array.isArray(p.events)&&p.events.every(v=>admUtcDate(v.at))));
  }else{
    agRequire(Array.isArray(d.catalog)&&d.catalog.every(r=>typeof r.id==='string'&&r.id)&&Array.isArray(d.notes));
    for(const rows of [d.items,d.versions]){
      agRequire(Array.isArray(rows)&&rows.every(r=>
        typeof r.step_id==='string'&&(!requested.content||r.step_id===requested.content)&&
        repFields(r,['recipients','buyers',...(rows===d.items?['sent','unknown','tracked_recipients','opened']:['material_open','viewing','completed','pay_clicked'])])));
    }
  }
}
function funnelCatalog(select,data,selected){
  const names=new Map(data.catalog.map(row=>[row.id,row.title||row.id]));
  for(const row of data.items)if(!names.has(row.step_id))names.set(row.step_id,row.title||row.step_id);
  if(selected&&!names.has(selected))names.set(selected,select.selectedOptions[0]?.textContent||selected);
  select.replaceChildren(new Option('Все сообщения',''));
  for(const [id,title] of names)select.add(new Option(title===id?title:title+' · '+id,id));
  select.value=selected;
}
async function loadFunnelEvidence(only){
  const form=repEl('funnel-filters');
  if(!form)return;
  const {start,end,branch,content}=funnelPeriod(form);
  if(start&&end&&start>end){funnelEdit(form);return}
  delete form.dataset.edited;
  const button=form.querySelector('button');
  const boxes=[repEl('ge-film'),repEl('ge-messages')];
  button.disabled=true;
  await Promise.all(boxes.map(async(box,i)=>{
    if(only&&only!==box.id)return;
    const film=i===0,requested={start,end,content:film?branch:content};
    const current=repStart(box);
    box.setAttribute('aria-busy','true');
    try{
      const data=await guestExperimentAdminApi((film?'report?':'admin/nurture/report?')+new URLSearchParams(requested));
      if(!current())return;
      funnelCheck(data,requested,film);
      if(!film)funnelCatalog(form.elements.content,data,content);
      box.innerHTML=film?renderFunnelEvidence(data,null):renderFunnelEvidence(null,data);
    }catch{
      if(current())repError(box,()=>loadFunnelEvidence(box.id),film?'Не удалось загрузить ветки после фильма.':'Не удалось загрузить отчёт по сообщениям.');
    }finally{
      if(current()){
        box.removeAttribute('aria-busy');
        button.disabled=boxes.some(b=>b.hasAttribute('aria-busy'));
      }
    }
  }));
}
function funnelTime(v){
  return admUtcDate(v).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'});
}
function funnelPath(path){
  return String(path).split(' → ').map(k=>Object.hasOwn(funnelNames,k)?funnelNames[k]:k).join(' / ');
}

function renderFunnelEvidence(f,n){
 const e=escapeHtmlText;
 let h='';
 if(f){
 h+='<section><h3>Покупка за 7 суток после назначения</h3><p class="pay-meta">Отбор по первой ветке. Учитывается первая успешная покупка в течение семи суток после назначения. Время в истории показано по Москве.</p>';
 if(!f.people.length)h+='<p>За выбранный период назначений нет.</p>';
 else h+=funnelTable(['Первая ветка','Назначены · люди','Был показ любой ветки','Покупатели за 7 суток','Покупатели / все назначенные','Полное окно · люди','Покупатели / полное окно'],f.variants.filter(r=>!f.period.content||r.variant===f.period.content).map(r=>[funnelNames[r.variant],r.assigned,r.shown,r.buyers_7d,funnelRate(r.buyers_7d,r.assigned,r.purchase_percent),r.matured_7d,funnelRate(r.matured_buyers_7d,r.matured_7d,r.matured_purchase_percent)]));
 if(!f.people.length)h+='</section>';
 else h+='<p class="pay-meta">Полное окно — прошло 7 суток с назначения. Сравнение незрелых групп может меняться. Это не сумма оплат за календарный период и не доказательство влияния контента.</p></section><details open><summary>Что действительно показали и что сделали</summary><p class="pay-meta">Каждая строка — события именно этой единицы контента, а не всех веток группы. Человек может попасть в несколько строк; покупателей нельзя складывать. Столбцы не являются последовательными ступенями. «Запустили» — видео/аудио, а в игре «Вытащи из игнора» ещё и ответ. В «Богах продаж» квиз проходит до видео, поэтому завершений игры может быть больше запусков.</p>';
 if(f.people.length)h+=funnelTable(['Контент','Видели','Запустили медиа / ответили в игре','Завершили игру','Досмотрели','Открыли оплату','Купили после показа','Покупатели / видевшие'],(f.exposure||[]).map(r=>[funnelNames[r.variant],r.shown,r.started,r.game_completed,r.completed,r.payment_open,r.buyers_after_shown,funnelRate(r.buyers_after_shown,r.shown,r.purchase_percent)]));
 if(f.people.length)h+='</details>';
 if(f.people.length)h+='<details><summary>Наблюдаемые пути и исходы</summary>'+funnelTable(['Первая ветка','Ветки с записанными действиями по порядку','Исход','Людей'],(f.journeys||[]).map(r=>[funnelNames[r.initial],funnelPath(r.path),{bought_7d:'Купили за 7 суток',no_purchase_7d:'Полное окно без покупки',pending_7d:'Окно ещё открыто'}[r.outcome],r.count]))+'</details>';
 if(f.people.length)h+='<details><summary>История по людям · '+(f.people||[]).length+'</summary><p class="pay-meta">Только сохранённые события; пропуски не заполняем предположениями. Время по Москве.</p>'+(f.people||[]).map(p=>'<details class="funnel-person"><summary>'+e(p.name||'Без имени')+' · №'+Number(p.user_id)+'</summary><p>'+e('Назначение: '+funnelTime(p.assigned_at))+(p.payment_at?' · первая оплата: '+e(funnelTime(p.payment_at)):' · покупка в окне не подтверждена')+'</p>'+funnelTable(['Время МСК','Ветка','Событие'],p.events.map(v=>[funnelTime(v.at),funnelNames[v.branch],funnelActions[v.event]||v.event]))+'</details>').join('')+'</details>';
 const qualityNames={excluded_accounts:'Исключённые аккаунты',invalid_assignments:'Повреждённые назначения',unresolved_accounts:'Не удалось определить аккаунт',duplicate_assignments:'Повторные назначения',payments_without_order:'Оплаты без номера заказа',conflicting_orders:'Противоречивые заказы',duplicate_payment_rows:'Повторные строки оплат',prior_buyers_in_assignments:'Были оплаты до назначения',invalid_events:'Повреждённые события',completion_without_start:'Завершение без записанного старта'};
 h+='<details><summary>Качество данных и ограничения</summary>'+Object.entries(f.quality||{}).filter(([,v])=>v).map(([k,v])=>'<p>'+e(qualityNames[k]||k)+': '+Number(v)+'</p>').join('')+'<p class="pay-meta">При малой выборке результат нестабилен. Для стратегического выбора сравнивайте полные окна и похожие аудитории, учитывайте цену и предложение. История показывает зарегистрированные действия, а не мысли человека или причинный эффект.</p></details>';
 }
 if(n){
 h+='<section><h3>Сообщения за выбранный период</h3><p class="pay-meta">Дата отбора — день отправки. Отслеживаются переходы из сообщений и покупки после перехода.</p>';
 if(!n.items.length)h+='<p>За выбранный период отправок нет.</p>';
 else h+=funnelTable(['Сообщение','Доставки','Получатели · люди','С отслеживанием · люди','Перешли','Переходы / отслеживаемые','Купили','Покупки / отслеживаемые','Покупки / перешедшие','Доставка неизвестна'],(n.items||[]).map(r=>[r.title+' · '+r.step_id,r.sent,r.recipients,r.tracked_recipients,r.opened,funnelRate(r.opened,r.tracked_recipients,r.open_percent),r.buyers,funnelRate(r.buyers,r.tracked_recipients,r.purchase_percent),funnelRate(r.buyers,r.opened,r.buyer_per_open_percent),r.unknown]));
 if(n.versions.length)h+='<details><summary>Версии сообщений и действия с контентом</summary>'+funnelTable(['Сообщение / версия','Получатели','Открыли материал','Начали просмотр','Завершили','Открыли оплату','Купили'],(n.versions||[]).map(r=>[r.title+' / '+r.version,r.recipients,r.material_open,r.viewing,r.completed,r.pay_clicked,r.buyers]))+'</details>';
 h+=(n.notes||[]).map(t=>'<p class="pay-meta">'+e(t)+'</p>').join('')+'</section>';
 }
 return h;
}
function renderPaymentFrequency(d){
 let h='<section class="funnel-payment-frequency"><h3>Число успешных оплат за известную историю</h3><p class="pay-meta">'+escapeHtmlText(d.note||'Выбраны платившие за период.')+'</p>';
 h+=funnelTable(['Ровно столько оплат','Людей','Доля от всех плативших'],(d.lifetime||[]).map(r=>[r.payments,r.people,funnelRate(r.people,d.payers,r.pct)]));
 h+='<h3>Дошли до следующей оплаты</h3>'+funnelTable(['Не меньше оплат','Людей','От всех плативших','От дошедших до предыдущей оплаты'],(d.repeat||[]).map(r=>[r.n,r.people,funnelRate(r.people,r.base,r.pct),r.n===1?'Начало отсчёта':funnelRate(r.people,r.previous,r.step_pct)]));
 const q=d.quality||{};h+='<details><summary>Полнота учёта</summary><p class="pay-meta">В общей базе: повторных строк исключено '+Number(q.duplicate_rows_excluded||0)+', неопознанных оплат '+Number(q.unresolved||0)+', конфликтных '+Number(q.conflicting||0)+'. Без надёжной даты: '+escapeHtmlText(q.undated?.payments||'0')+' ₽. Эти данные не превращаются в выдуманное число продлений.</p></details>';
 h+='<p class="pay-meta">Распределение «ровно» складывается примерно в 100% с учётом округления. Доли «не меньше» складывать нельзя. Это ещё не удержание: срок очередного продления у части людей не наступил.</p></section>';return h;
}
document.addEventListener('submit',e=>{if(e.target.id==='funnel-filters'){e.preventDefault();loadFunnelEvidence();}});
document.addEventListener('input',funnelChange);
document.addEventListener('change',funnelChange);
