/* Работа с очередью одобрения. */
var cardReview={active:false,keys:[],index:0,fx:null,generation:0,frames:[],frame:0,busy:false,ready:false,
 dirty:false,cache:new Map(),grants:Object.create(null),state:null,holo:null,own:false,selected:null,randomizing:false};
function reviewCatalog(rows){
  if(!Array.isArray(rows)||!rows.every(c=>typeof c?.key==='string'&&c.key.trim()===c.key&&c.key)||
    new Set(rows.map(c=>c.key)).size!==rows.length)throw Error('Не удалось проверить колоду.');
  return rows;
}
function reviewState(d,key){
  if(d?.key!==key||typeof d.revision!=='string'||!d.revision||typeof d.needs_review!=='boolean'||
    !Array.isArray(d.frames)||!d.frames.every(f=>typeof f?.key==='string'&&f.key&&typeof f.url==='string'&&f.url)||
    new Set(d.frames.map(f=>f.key)).size!==d.frames.length||
    !(d.frame_keys===null||Array.isArray(d.frame_keys)&&d.frame_keys.every(k=>typeof k==='string'&&k))||
    ![d.holo,d.inherited_holo].every(v=>v===null||typeof v?.on==='boolean'))throw Error('Не удалось сверить данные карточки.');
  return d;
}
function reviewStopFx(){
  if(cardReview.fx){cardReview.fx.destroy();cardReview.fx=null}
  cardReview.generation++;cardReview.ready=false;
}
function reviewReturn(){
  const target=cardReview.from;
  if(target?.isConnected&&target.getClientRects().length)target.focus();
  else document.querySelector('.cr-entry button')?.focus();
}
function reviewEnd(text){
  cardReview.active=false;cardReview.cache.clear();
  const host=document.getElementById('card-review-workspace');
  host.replaceChildren(rewardNode('p',text,'cr-note'),rewardButton('Закрыть',reviewExit));
  host.querySelector('button').focus();
  renderCardsWidget();
}
async function reviewStart(all){
  if(cardReview.busy||cardReview.randomizing)return;
  if(cardReview.active&&cardReview.dirty&&!confirm('Начать другую очередь без сохранения текущих правок?'))return;
  if(cardsPopupOpen()){closeCardsPopup();if(cardsPopupOpen())return}
  cardReview.from=document.activeElement;
  dashboardTab('rewards');
  const host=document.getElementById('card-review-workspace');
  host.hidden=false;
  host.replaceChildren(rewardNode('p','Загружаю очередь…','cr-note'),rewardButton('Закончить',reviewExit));
  host.scrollIntoView({block:'start'});
  reviewStopFx();
  const gen=cardReview.generation;
  cardReview.dirty=false;cardReview.active=true;cardReview.cache.clear();
  try{
    const rows=reviewCatalog(await cardReviewRequest('/cards/admin/catalog'));
    if(gen!==cardReview.generation)return;
    cardReview.rows=rows;
    if(!cardsPopupOpen()){cardTypes=rows;renderCardsWidget()}
    const pending=rows.filter(c=>all||c.needs_review);
    cardReview.keys=pending.filter(c=>c.image_url).sort(cardAddedCmp).map(c=>c.key);
    cardReview.index=0;
    if(!cardReview.keys.length){
      reviewEnd(pending.length?'У карточек пока нет изображений. Добавь арт, чтобы начать проверку.':all?'В колоде пока нет карточек.':'Все карточки проверены.');
      return;
    }
    reviewOpenCurrent();
  }catch(e){
    if(gen!==cardReview.generation)return;
    cardReview.active=false;
    rewardRetry(host,'Не удалось загрузить очередь.',()=>reviewStart(all));
    host.append(rewardButton('Закрыть',reviewExit));
  }
}
function reviewData(key){
  const cache=cardReview.cache;
  if(!cache.has(key)){
    const p=cardReviewRequest('/cards/admin/review-state?key='+encodeURIComponent(key)).then(d=>reviewState(d,key));
    cache.set(key,p);
    p.catch(()=>{if(cache.get(key)===p)cache.delete(key)});
  }
  return cache.get(key);
}
function reviewPrefetch(){
  const key=cardReview.keys[cardReview.index+1];
  for(const k of cardReview.cache.keys())if(k!==key&&k!==cardReview.keys[cardReview.index])cardReview.cache.delete(k);
  if(!key)return;
  reviewData(key).catch(()=>{});
  const c=cardReview.rows.find(c=>c.key===key);
  if(c){cardReview.nextImage=new Image();cardReview.nextImage.src=c.image_full_url||c.image_url}
}
function reviewOpenCurrent(){
  reviewStopFx();cardReview.busy=false;cardReview.dirty=false;
  const host=document.getElementById('card-review-workspace');
  if(cardReview.index>=cardReview.keys.length){
    reviewEnd('Очередь пройдена. Отложенные карточки сохранили прежний статус.');return;
  }
  const c=cardReview.rows.find(c=>c.key===cardReview.keys[cardReview.index]);
  host.innerHTML=reviewHtml(c);
  host.scrollIntoView({block:'start'});
  host.querySelector('button').focus({preventScroll:true});
  reviewMount(c);reviewPrefetch();
}
function reviewExit(){
  if(cardReview.busy||cardReview.dirty&&!confirm('Закончить без сохранения текущих правок?'))return;
  cardReview.active=false;cardReview.dirty=false;reviewStopFx();cardReview.cache.clear();
  const host=document.getElementById('card-review-workspace');host.hidden=true;host.replaceChildren();
  renderCardsWidget();reviewReturn();
}
function reviewNext(){
  if(!cardReview.active||cardReview.busy||cardReview.dirty&&!confirm('Отложить карточку без сохранения текущих правок?'))return;
  cardReview.index++;reviewOpenCurrent();
}
function reviewLock(value){
  cardReview.busy=value;
  document.querySelectorAll('#card-review-workspace button,#card-review-workspace input,#card-review-workspace select').forEach(b=>b.disabled=value);
  if(!value)reviewActions();
}
function reviewStatus(text){
  const el=document.getElementById('cr-status');
  if(el)el.textContent=text;
}
function reviewActions(){
  const ok=cardReview.ready&&!cardReview.busy;
  const key=cardReview.keys[cardReview.index];
  const send=document.getElementById('cr-send');
  if(send){
    send.disabled=!ok||!!cardReview.grants[key]?.done;
    send.textContent=cardReview.grants[key]?.done?'Уже выдана':'Выдать себе';
  }
  const approve=document.getElementById('cr-approve'),draft=document.getElementById('cr-save');
  if(approve)approve.disabled=!ok;
  if(draft)draft.disabled=!ok;
}
function reviewFramesValid(){
  const selection=cardReview.selected;
  if(selection===null)return true;
  return selection.size>0&&[...selection].every(k=>cardReview.frames.some(f=>f.key===k));
}
function reviewMatch(d,request){
  const frames=request.frame_keys;
  return d.needs_review===!request.approve&&
    (frames===null?d.frame_keys===null:Array.isArray(d.frame_keys)&&d.frame_keys.length===frames.length&&frames.every(k=>d.frame_keys.includes(k)))&&
    (request.holo===null?d.holo===null:!!d.holo&&Object.entries(request.holo).every(([key,v])=>
      typeof v==='number'?typeof d.holo[key]==='number'&&Math.abs(v-d.holo[key])<.0001:d.holo[key]===v));
}
async function reviewSave(approve){
  const key=cardReview.keys[cardReview.index];
  if(!reviewFramesValid())throw Error('Выбери рамку или включи «Все подходящие рамки».');
  const body={key,revision:cardReview.state.revision,holo:cardReview.own?{...cardReview.holo}:null,
    frame_keys:cardReview.selected===null?null:[...cardReview.selected],approve};
  let state;
  try{
    state=reviewState(await cardReviewRequest('/cards/admin/review-save',body),key);
    if(!reviewMatch(state,body))throw Error();
  }catch(e){
    if(e.status>=400&&e.status<500)throw e;
    try{
      state=reviewState(await cardReviewRequest('/cards/admin/review-state?key='+encodeURIComponent(key)),key);
      if(!reviewMatch(state,body))throw Error();
    }catch(_){throw Error('Сохранение не подтверждено. Обнови карточку для сверки.')}
  }
  cardReview.state=state;cardReview.cache.set(key,Promise.resolve(state));cardReview.dirty=false;
  for(const rows of [cardTypes,cardReview.rows||[]]){
    const c=rows.find(c=>c.key===key);
    if(c){c.needs_review=state.needs_review;c.holo=state.holo}
  }
}
async function reviewApprove(){
  if(!cardReview.active||cardReview.busy||!cardReview.ready)return;
  reviewLock(true);reviewStatus('Сохраняю и одобряю…');
  try{await reviewSave(true);cardReview.index++;reviewOpenCurrent()}
  catch(e){reviewLock(false);reviewStatus(e.message+' Правки остались на экране.')}
}
async function reviewSaveDraft(){
  if(!cardReview.active||cardReview.busy||!cardReview.ready)return;
  reviewLock(true);
  try{await reviewSave(false);reviewStatus('Настройки сохранены. Карточка ждёт одобрения.')}
  catch(e){reviewStatus(e.message)}
  finally{reviewLock(false)}
}
async function reviewSendSelf(){
  if(!cardReview.active||cardReview.busy||!cardReview.ready)return;
  const key=cardReview.keys[cardReview.index],storageKey='card-review-grant:'+key;
  let receipt=cardReview.grants[key];
  if(receipt?.done){reviewStatus('В этом просмотре карточка уже выдана.');return}
  reviewLock(true);reviewStatus('Проверяю выдачу…');
  try{
    if(cardReview.dirty)await reviewSave(false);
    if(!receipt){
      try{receipt=JSON.parse(localStorage.getItem(storageKey)||'null')}catch(e){}
      if(!/^[a-zA-Z0-9-]{12,80}$/.test(receipt?.request_id||''))receipt={request_id:crypto.randomUUID()};
      cardReview.grants[key]=receipt;
      try{localStorage.setItem(storageKey,JSON.stringify(receipt))}catch(e){}
    }
    const result=await cardReviewRequest('/cards/admin/review-grant-self',{key,request_id:receipt.request_id});
    if(result?.status!=='ok'||typeof result.already_sent!=='boolean')throw Error('Нет подтверждения от сервера.');
    receipt.done=true;
    try{localStorage.removeItem(storageKey)}catch(e){}
    reviewStatus(result.already_sent?'Карта уже выдана по этому запросу.':'Карта выдана тебе. Открой её в приложении.');
  }catch(e){reviewStatus('Выдача не подтверждена. '+(e.status>=400&&e.status<500?e.message:'Повтори «Выдать себе». Номер запроса сохранён.'))}
  finally{reviewLock(false)}
}
function reviewReload(){
  if(!cardReview.active||cardReview.busy||cardReview.dirty&&!confirm('Загрузить сохранённую карточку и убрать текущие правки?'))return;
  cardReview.cache.delete(cardReview.keys[cardReview.index]);reviewOpenCurrent();
}
function reviewHtml(c){
  return '<div class="cr-toolbar"><div><strong>Проверка карточек</strong><span class="cr-note"> '+(cardReview.index+1)+' / '+cardReview.keys.length+'</span></div><button class="action-btn" onclick="reviewExit()">Закончить</button></div>'
  +'<div class="cr-layout"><div class="cr-preview"><div class="hfe-nav"><button class="action-btn" aria-label="Предыдущая рамка" onclick="reviewFrame(-1)"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" stroke="currentColor" fill="none" stroke-width="2"/></svg></button><span id="cr-frame-label">Загружаю рамки…</span><button class="action-btn" aria-label="Следующая рамка" onclick="reviewFrame(1)"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" stroke="currentColor" fill="none" stroke-width="2"/></svg></button></div><div class="hfe-scene cr-scene"><div class="hfe-card is-bare" id="cr-card"><div class="hfe-win" id="cr-win"><img id="cr-art" alt=""><div class="cr-shade"></div></div><div class="cr-copy"><b>'+escapeHtmlAdm(c.god||c.title||'')+'</b></div><img class="hfe-frame" id="cr-frame" alt="" hidden></div></div>'
  +'<div class="cr-footer"><div class="cr-actions"><button class="popup-save" id="cr-approve" onclick="reviewApprove()" disabled>Одобрить и следующая</button><button class="action-btn" id="cr-save" onclick="reviewSaveDraft()" disabled>Сохранить настройки</button><button class="action-btn" id="cr-send" onclick="reviewSendSelf()" disabled>Выдать себе</button><button class="action-btn" onclick="reviewNext()">Позже</button><button class="action-btn" onclick="reviewReload()">Обновить карту</button></div><p class="cr-note">Одобрение сохраняет правки. Участие в выдаче не меняется.</p><div id="cr-status" role="status" aria-live="polite"></div></div>'
  +'<button class="action-btn" id="cr-zoom" disabled>Увеличить изображение</button><p id="cr-ratio" class="cr-note"></p>'
  +'</div>'
  +'<div class="cr-settings"><h3>'+escapeHtmlAdm(c.title||c.key)+'</h3><p class="cr-note">'+escapeHtmlAdm([RARITY_LABELS[c.rarity]||c.rarity,c.set_key||'Без коллекции',c.series_key||'Без сезона'].join(' · '))+'</p>'
  +'<div id="cr-controls">Загружаю настройки…</div></div></div>';
}
async function reviewMount(c){
  var gen=cardReview.generation;cardReview.frames=[];cardReview.frame=0;
  var img=document.getElementById('cr-art');if(!img)return;
  const image=new Promise((resolve,reject)=>{
    const original=c.image_full_url&&c.image_full_url!==c.image_url;
    let full=!!original,timer;
    function retry(){
      clearTimeout(timer);
      if(gen!==cardReview.generation)return;
      if(full){full=false;load();return}
      img.onload=img.onerror=null;
      reject(Error('Не удалось открыть изображение.'));
    }
    function load(){
      timer=setTimeout(retry,full?10000:18000);
      img.src=full?c.image_full_url:c.image_url;
    }
    img.onload=()=>{
      clearTimeout(timer);
      if(gen!==cardReview.generation)return;
      const zoom=document.getElementById('cr-zoom');
      zoom.onclick=()=>openAdminZoom(img.currentSrc||img.src);
      document.getElementById('cr-ratio').textContent=(full?'Оригинал ':original?'Превью ':'Изображение ')+img.naturalWidth+' × '+img.naturalHeight;
      resolve();
    };
    img.onerror=retry;
    load();
  });
  try{
    const [state]=await Promise.all([reviewData(c.key),image]);
    if(gen!==cardReview.generation||!cardReview.active)return;
    cardReview.state=state;cardReview.frames=state.frames||[];
    cardReview.selected=state.frame_keys===null?null:new Set(state.frame_keys);
    cardReview.own=!!state.holo;
    var base=state.holo||state.inherited_holo;
    cardReview.holo=HoloFX.normalize(base||Object.assign(HoloFX.defaults('lines'),{on:false}));
    cardReview.holo.on=!!(base&&base.on);
    cardReview.frame=Math.max(0,cardReview.frames.findIndex(function(f){return cardReview.selected===null||cardReview.selected.has(f.key);}));
    reviewControls();reviewFrame(0);reviewApply(false);cardReview.ready=true;reviewLock(false);
  }catch(e){
    if(gen!==cardReview.generation)return;
    document.getElementById('cr-controls').replaceChildren();
    document.getElementById('cr-frame-label').textContent='Нет данных';
    document.querySelectorAll('#card-review-workspace .hfe-nav button').forEach(b=>b.hidden=true);
    reviewStatus('Не удалось открыть карточку. Нажми «Обновить карту».');
  }
}
function reviewControls(){
  var S=cardReview.holo;
  var frames='<div class="hfe-h">Допустимые рамки</div><label class="hfe-on"><input type="checkbox" id="cr-auto-frames" '+(cardReview.selected===null?'checked':'')+' onchange="reviewAutoFrames(this.checked)">Все подходящие рамки</label><p class="cr-note" id="cr-frame-count"></p><div class="cr-frame-grid" id="cr-frame-grid"></div>';
  var h='<div class="hfe-h">Перелив</div><label class="hfe-on"><input type="checkbox" id="cr-holo-on" '+(S.on?'checked':'')+' onchange="reviewHoloOn(this.checked)">Включён</label><p class="cr-note" id="cr-holo-source"></p>';
  h+='<label class="hfe-row"><span>Наложение</span><select id="cr-blend" onchange="reviewBlend(this.value)">'+HOLO_BLEND_NAMES.map(function(o){return '<option value="'+o[0]+'"'+(S.blend===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select></label>';
  h+='<div class="hfe-pats" id="cr-patterns"></div>';
  HOLO_GROUPS.forEach(function(g){h+='<details class="cr-holo-group"'+(g[0]==='Сила эффекта'?' open':'')+'><summary>'+g[0]+'</summary>';
    g[1].forEach(function(f){var k=f[0],range=HoloFX.RANGES[k];h+='<div class="hfe-row"><label for="cr-'+k+'">'+f[1]+'</label><output id="cr-'+k+'-out">'+holoFmt(f[2],S[k])+'</output><input type="range" id="cr-'+k+'" min="'+range[1]+'" max="'+range[2]+'" step="'+HOLO_STEP[k]+'" value="'+S[k]+'" oninput="reviewSlide('+jsArg(k)+','+jsArg(f[2])+',this.value)"></div>';});h+='</details>';});
  h+='<button class="action-btn" onclick="reviewInherited()">Как у серии или сезона</button>';
  h+=frames;
  document.getElementById('cr-controls').innerHTML=h;
  var box=document.getElementById('cr-patterns');
  HoloFX.PATTERNS.forEach(function(p){var b=document.createElement('button');b.type='button';b.className='hfe-pat';b.dataset.p=p.id;b.setAttribute('aria-pressed',String(S.pattern===p.id));var canvas=document.createElement('canvas');canvas.width=68;canvas.height=68;b.appendChild(canvas);var label=document.createElement('span');label.textContent=p.name;b.appendChild(label);b.onclick=function(){reviewPattern(p.id);};box.appendChild(b);HoloFX.thumb(canvas,p.id);});
  reviewFrameControls();reviewSource();
}
function reviewSource(){document.getElementById('cr-holo-source').textContent=cardReview.own?'Своя настройка этой карты':'Настройка серии или сезона';}
function reviewChanged(){cardReview.dirty=true;reviewStatus('Есть несохранённые правки. «Одобрить» сохранит их и откроет следующую карту.');}
function reviewApply(changed){
  if(changed){cardReview.own=true;reviewChanged();reviewSource();}
  if(!cardReview.holo.on){if(cardReview.fx){cardReview.fx.destroy();cardReview.fx=null;}return;}
  var settings=typeof withClubCardMotion==='function'?withClubCardMotion(cardReview.holo):cardReview.holo;
  if(cardReview.fx)cardReview.fx.set(settings);
  else cardReview.fx=HoloFX.mount(document.getElementById('cr-win'),settings,{input:document.getElementById('cr-card'),tiltEl:document.getElementById('cr-card')});
}
function reviewSlide(k,kind,v){cardReview.holo[k]=+v;document.getElementById('cr-'+k+'-out').textContent=holoFmt(kind,v);reviewApply(true);}
function reviewHoloOn(on){cardReview.holo.on=on;reviewApply(true);}
function reviewBlend(blend){cardReview.holo.blend=blend;reviewApply(true);}
function reviewPattern(id){var p=HoloFX.PATTERNS.find(function(p){return p.id===id;});if(!p)return;Object.assign(cardReview.holo,{pattern:p.id,scale:p.def.scale,density:p.def.density,angle:p.def.angle,on:true});cardReview.own=true;
  document.getElementById('cr-holo-on').checked=true;
  document.querySelectorAll('#cr-patterns button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.p===id)));
  for(const fields of HOLO_GROUPS)for(const [k,label,kind] of fields[1]){
    document.getElementById('cr-'+k).value=cardReview.holo[k];
    document.getElementById('cr-'+k+'-out').textContent=holoFmt(kind,cardReview.holo[k]);
  }
  reviewApply(true);}
function reviewInherited(){var base=cardReview.state.inherited_holo;cardReview.holo=HoloFX.normalize(base||Object.assign(HoloFX.defaults('lines'),{on:false}));cardReview.holo.on=!!(base&&base.on);cardReview.own=false;
  const opened=[...document.querySelectorAll('.cr-holo-group')].map(e=>e.open);
  reviewControls();reviewApply(false);reviewChanged();
  document.querySelectorAll('.cr-holo-group').forEach((e,i)=>e.open=opened[i]);
  document.querySelector('#cr-controls button[onclick]').focus({preventScroll:true});}
function reviewAutoFrames(auto){
  cardReview.selected=auto?null:new Set(cardReview.frames.map(f=>f.key));
  reviewFrameControls();reviewFrame(0);reviewChanged();
}
function reviewToggleFrame(key,on){
  if(cardReview.selected===null)cardReview.selected=new Set(cardReview.frames.map(f=>f.key));
  if(on)cardReview.selected.add(key);else cardReview.selected.delete(key);
  document.getElementById('cr-auto-frames').checked=false;
  if(on)cardReview.frame=cardReview.frames.findIndex(f=>f.key===key);
  reviewFrameControls();reviewFrame(0);reviewChanged();
}
function reviewFrameControls(){
  const box=document.getElementById('cr-frame-grid');
  const focus=box.contains(document.activeElement)?document.activeElement.dataset.key:null;
  const y=box.scrollTop;
  box.replaceChildren();
  let restore;
  for(const f of cardReview.frames){
    const label=rewardNode('label','','cr-frame-option'),input=document.createElement('input'),img=document.createElement('img');
    input.type='checkbox';input.dataset.key=f.key;input.checked=cardReview.selected===null||cardReview.selected.has(f.key);
    input.onchange=()=>reviewToggleFrame(f.key,input.checked);
    img.alt=f.key;img.loading='lazy';img.src=f.url;
    img.onerror=()=>img.replaceWith(rewardNode('span','Нет превью'));
    input.setAttribute('aria-label','Рамка '+f.key);
    label.append(input,img);box.append(label);
    if(f.key===focus)restore=input;
  }
  box.scrollTop=y;restore?.focus({preventScroll:true});
  const total=cardReview.frames.length;
  const count=cardReview.frames.filter(f=>!cardReview.selected||cardReview.selected.has(f.key)).length;
  document.getElementById('cr-auto-frames').closest('label').hidden=!total&&cardReview.selected===null;
  document.getElementById('cr-frame-count').textContent=!reviewFramesValid()?
    'Выбери рамку или включи «Все подходящие рамки».':total?'Выбрано '+count+' из '+total+'.':'Подходящих рамок пока нет.';
  box.hidden=!total;
}
function reviewFrame(delta){
  const frames=cardReview.frames,el=document.getElementById('cr-frame'),card=document.getElementById('cr-card');
  if(!el||!card)return;
  const choices=frames.filter(f=>!cardReview.selected||cardReview.selected.has(f.key));
  const n=choices.length;
  const current=Math.max(0,choices.indexOf(frames[cardReview.frame]));
  const i=n?(current+delta+n)%n:0,f=choices[i];
  cardReview.frame=f?frames.indexOf(f):0;
  const label=document.getElementById('cr-frame-label');
  label.parentElement.querySelectorAll('button').forEach(b=>b.hidden=n<2);
  el.hidden=!f;card.classList.toggle('is-bare',!f);
  label.textContent=f?'Рамка '+(i+1)+' из '+n:'Без рамки';
  el.onerror=()=>{el.hidden=true;card.classList.add('is-bare');label.textContent='Не удалось показать рамку'};
  if(f)el.src=f.url;else el.removeAttribute('src');
}
async function cardReviewRequest(path,body){
  const options={cache:'no-store',signal:typeof rewardSignal==='function'?rewardSignal():undefined};
  if(body)Object.assign(options,{method:'POST',retryMutation:false,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const r=await fetch(API+path+(path.includes('?')?'&':'?')+'x_admin_token='+encodeURIComponent(ADMIN_TOKEN),options);
  const d=await r.json().catch(()=>null);
  if(!r.ok)throw Object.assign(Error(typeof d?.detail==='string'?d.detail:'Сервер отклонил запрос.'),{status:r.status});
  if(!d)throw Error('Нет подтверждения от сервера.');
  return d;
}

function cardCompressionOptions(){var e=document.getElementById('pu-compression');return e&&e.value==='original'?{maxFull:2400,quality:.9}:e&&e.value==='small'?{maxFull:1200,quality:.78}:{maxFull:1600,quality:.85};}
function packResetSize(){
  packDialog.estimate++;
  document.getElementById('pu-size').textContent='';
}
async function packEstimateCompression(){
  if(packUpBusy||packDialog.reading||preparedCards.busy)return;
  const out=document.getElementById('pu-size'),token=++packDialog.estimate;
  const todo=packUp.filter(r=>!r.done),options=cardCompressionOptions();
  if(!todo.length){out.textContent=packUp.length?'Все файлы уже загружены.':'Сначала выбери файлы.';return}
  out.textContent='Считаю размер…';
  let source=0,encoded=0;
  const size=n=>n<1048576?Math.ceil(n/1024)+' КБ':(n/1048576).toFixed(1).replace('.',',')+' МБ';
  try{
    for(const row of todo){
      const enc=await cardArtEncode(row.file,options);
      if(token!==packDialog.estimate)return;
      source+=row.file.size;
      for(const img of [enc.thumb,enc.full])if(img)encoded+=img.split(',')[1].length*.75;
    }
    out.textContent='Исходные файлы '+size(source)+'. С превью около '+size(encoded)+'.';
  }catch(e){if(token===packDialog.estimate)out.textContent='Не удалось посчитать размер. Проверь файлы.'}
}
var preparedCards={rows:[],sets:[],busy:false,generation:0};
function preparedReset(clear=true){
  ++preparedCards.generation;
  preparedCards.rows=[];preparedCards.sets=[];
  document.getElementById('prepared-go').disabled=true;
  document.getElementById('prepared-status').textContent='';
  if(clear)document.querySelector('#pack-up-overlay details input').value='';
}
async function preparedRead(files){
  if(preparedCards.busy||packUpBusy||packDialog.reading)return;
  preparedReset(false);
  const generation=preparedCards.generation,status=document.getElementById('prepared-status');
  status.textContent='Проверяю папку и контрольные суммы…';
  try{
    const map=new Map(),rows=[],keys=new Set(),sets=new Set();
    for(const f of files){
      if(map.has(f.name))throw Error('Повторяется имя файла «'+f.name+'».');
      map.set(f.name,f);
    }
    const manifest=map.get('manifest.json');
    if(!manifest)throw Error('В папке нет manifest.json.');
    const data=JSON.parse(await manifest.text());
    if(data?.version!==1||!Array.isArray(data.cards)||!Array.isArray(data.sets))throw Error('Неизвестный формат манифеста.');
    if(!data.cards.length)throw Error('В манифесте нет карт.');
    for(const s of data.sets){
      if(typeof s?.key!=='string'||!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(s.key)||sets.has(s.key))throw Error('Проверь ключи серий и убери повторы.');
      sets.add(s.key);
    }
    for(const r of data.cards){
      if(typeof r?.key!=='string'||!/^[a-z0-9-]{1,60}$/.test(r.key)||keys.has(r.key))throw Error('Некорректный или повторный ключ карты.');
      keys.add(r.key);
      if(!sets.has(r.set_key)||!['common','uncommon','rare','legendary'].includes(r.rarity)||
        !['dark','light','special'].includes(r.style)||typeof r.god!=='string'||!r.god.trim())throw Error('Неполные значения карты '+r.key);
      const f=map.get(r.file);
      if(!f||f===manifest)throw Error('Проверь изображение карты '+r.key);
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))).map(b=>b.toString(16).padStart(2,'0')).join('');
      if(generation!==preparedCards.generation)return;
      if(hash!==r.sha256)throw Error('Файл изменился: '+r.file);
      rows.push({meta:r,file:f});
    }
    preparedCards.rows=rows;preparedCards.sets=data.sets;
    status.textContent='К загрузке '+rows.length+' '+cardWord(rows.length)+'. Новые карты выключены до проверки.';
    document.getElementById('prepared-go').disabled=false;
  }catch(e){
    if(generation===preparedCards.generation)status.textContent=e instanceof SyntaxError?'Проверь формат manifest.json.':e.message;
  }
}
function packIdentity(c,r){
  return c&&['key','god','rarity','style','set_key','series_key','card_class'].every(k=>(c[k]||'')===(r[k]||''));
}
async function preparedUpload(){
  if(preparedCards.busy||packUpBusy||packDialog.reading||!preparedCards.rows.length)return;
  preparedCards.busy=true;packUpRender();
  const status=document.getElementById('prepared-status');
  status.textContent='Проверяю серии и карты…';
  let done=0,skipped=0;
  const failed=[];
  try{
    const catalog=reviewCatalog(await cardReviewRequest('/cards/admin/catalog'));
    const sets=checkedSets(await cardReviewRequest('/cards/admin/sets')).sets;
    for(const {meta:r} of preparedCards.rows){
      const existing=catalog.find(c=>c.key===r.key);
      if(existing&&!packIdentity(existing,{...r,card_class:'regular'}))throw Error('Ключ '+r.key+' занят другой картой.');
      if(existing&&(!existing.image_url||(!existing.holo&&r.holo))&&(existing.active!==false||existing.needs_review!==true))
        throw Error('Карта '+r.key+' уже используется. Проверь её в колоде.');
    }
    for(const s of preparedCards.sets){
      if(sets.some(e=>e.key===s.key))continue;
      const d=await cardReviewRequest('/cards/admin/sets',{key:s.key,title:s.title,season_key:s.season_key||'',rarity:s.rarity});
      if(d.status!=='ok'||d.key!==s.key)throw Error('Создание серии '+s.key+' не подтверждено.');
    }
    for(const row of preparedCards.rows){
      const r=row.meta;
      status.textContent=(done+skipped+failed.length+1)+' / '+preparedCards.rows.length+' · '+r.key;
      try{
        const existing=catalog.find(c=>c.key===r.key);
        if(existing?.image_url&&(existing.holo||!r.holo)){skipped++;continue}
        if(!existing){
          const d=await cardReviewRequest('/cards/admin/catalog',{key:r.key,title:r.god,god:r.god,rarity:r.rarity,style:r.style,set_key:r.set_key,series_key:r.series_key||'',weight:r.weight,effect_type:'points',effect_points:r.effect_points,card_class:'regular',active:false,needs_review:true,create_only:true});
          if(d.status!=='ok')throw Error('Создание не подтверждено.');
        }
        if(!existing?.image_url){
          const options=cardCompressionOptions(),encoded=await cardArtEncode(row.file,options);
          if(Math.max(r.width||Infinity,r.height||Infinity)<=options.maxFull){
            encoded.full=await new Promise((resolve,reject)=>{
              const reader=new FileReader();reader.onload=()=>resolve(reader.result);
              reader.onerror=()=>reject(Error('Не удалось прочитать файл.'));reader.readAsDataURL(row.file);
            });
          }
          await cardArtPost(r.key,encoded,true);
        }
        if(!existing?.holo&&r.holo){
          const d=await cardReviewRequest('/cards/admin/card-holo',{key:r.key,holo:r.holo});
          if(d.status!=='ok'||d.key!==r.key||!d.holo)throw Error('Перелив не подтверждён.');
        }
        done++;
      }catch(e){failed.push(r.key+': '+e.message)}
    }
    status.textContent='Загружено '+done+', уже готовы '+skipped+', ошибок '+failed.length+(failed.length?'\n'+failed.join('\n')+'\nПовтори загрузку, чтобы продолжить.':'.');
    try{await loadCardTypes();renderCardsWidget()}catch(e){status.textContent+=' Обнови колоду.'}
  }catch(e){status.textContent='Загрузка остановлена. '+e.message}
  finally{preparedCards.busy=false;packUpRender()}
}

function cardSuggestedHolo(c){
  var h=2166136261;for(var ch of c.key){h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;}
  var intensity=({common:.12,uncommon:.18,rare:.24,legendary:.30})[c.rarity]||.12;
  return {on:true,pattern:['lines','foil','glitter'][h%3],intensity:Math.round(intensity*(.85+((h>>>8)%31)/100)*1000)/1000,glare:.1,tilt:8,range:18,smooth:.16,angle:[25,35,45,55][(h>>>16)%4],band:35,soft:.45,travel:1.2,blend:c.style==='light'?'soft-light':'color-dodge'};
}
async function reviewRandomizeMissing(button){
  if(cardReview.busy||cardReview.randomizing)return;
  cardReview.randomizing=true;
  if(button)button.disabled=true;
  let changed=0,skipped=0,started=false;
  try{
    const rows=reviewCatalog(await cardReviewRequest('/cards/admin/catalog'));
    const candidates=rows.filter(c=>!c.holo&&(c.card_class||'regular')==='regular'&&c.image_url);
    if(!button?.isConnected||!cardsPopupOpen())return;
    if(!candidates.length){alert('Нет карточек без собственной настройки.');return}
    if(!confirm('Назначить перелив карточкам без собственной настройки? Всего: '+candidates.length+'. Они вернутся на проверку.'))return;
    started=true;
    for(const c of candidates){
      const state=reviewState(await cardReviewRequest('/cards/admin/review-state?key='+encodeURIComponent(c.key)),c.key);
      if(state.holo){skipped++;continue}
      const request={key:c.key,revision:state.revision,holo:cardSuggestedHolo(c),frame_keys:state.frame_keys,approve:false};
      const d=reviewState(await cardReviewRequest('/cards/admin/review-save',request),c.key);
      if(!reviewMatch(d,request))throw Error('Не удалось подтвердить сохранение.');
      changed++;cardReview.cache.delete(c.key);
      button.textContent='Настроено: '+changed;
    }
    alert('Подтверждено: '+changed+'. Пропущено после обновления: '+skipped+'. Изменённые карточки ждут проверки.');
  }catch(e){alert('Подтверждено: '+changed+'. '+e.message)}
  finally{
    if(started){await loadCardTypes();if(grantCatalogState==='ready')renderCardsWidget()}
    cardReview.randomizing=false;
    if(button){button.disabled=false;button.textContent='Назначить переливы без настройки'}
  }
}
