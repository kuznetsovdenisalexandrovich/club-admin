/* Shared quiz editor: imported and generated material stays a draft until Publish. */
window.QuizEditor=(()=>{
 let cfg,dialog,current,list=[],generation=0,dirty=false,lessons=[],preview=null;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function api(path,method='GET',body){const c=new AbortController(),t=setTimeout(()=>c.abort(),145000);try{const r=await fetch(cfg.base()+'/knowledge-quizzes'+path,{method,headers:{'Content-Type':'application/json','X-Admin-Token':cfg.token()},signal:c.signal,...(path.startsWith('/admin-live/')?{cache:'no-store',retryMutation:false}:{}),...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw new Error(typeof d.detail==='string'?d.detail:JSON.stringify(d.detail));return d}finally{clearTimeout(t)}}
 function init(config){cfg=config;const style=document.createElement('style');style.textContent=`.qe{width:min(900px,calc(100% - 24px));max-height:90dvh;border:1px solid #948c8055;border-radius:22px;padding:24px;background:var(--bg,#f2eee8);color:var(--text,#292621);box-sizing:border-box}.qe{outline:none;position:fixed;inset:0;margin:auto}.qe-option textarea{flex:1;min-width:0;margin:6px 0;min-height:110px}.qe header{display:grid!important;grid-template-columns:minmax(0,1fr) auto auto!important}.qe header h2{min-width:0!important;font-size:18px!important}.qe-settings{border:1px solid #948c8055;border-radius:12px;padding:12px}.qe-settings summary{min-height:46px;cursor:pointer;line-height:1.5}.qe-preview button:disabled{opacity:1;cursor:default}.qe-preview h2{font-size:23px;line-height:1.3}.qe-preview p{line-height:1.5}.qe::backdrop{background:#12121288}.qe *{box-sizing:border-box}.qe [hidden]{display:none!important}.qe header{position:sticky;top:-24px;z-index:2;background:var(--bg,#f2eee8);padding:12px 0;border-bottom:1px solid #948c8033}.qe header h2{flex:1;min-width:120px;font-size:20px;margin:0}.qe select{width:100%;min-height:46px;background:var(--bg,#f2eee8);color:inherit;border:1px solid #948c8077;border-radius:12px;padding:12px;margin-top:10px;font:inherit}.qe-review-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.qe-review-tools label{margin:0 auto 0 0}.qe-preview{max-width:620px;margin:auto}.qe-preview .qe-list button[aria-pressed=true]{border-color:#9477b5;background:#9477b522}.qe-preview .qe-list button.is-correct{border:2px solid #9477b5}.qe-progress{height:4px;background:#948c8033;border-radius:4px;overflow:hidden}.qe-progress span{display:block;height:100%;background:#9477b5}.qe header,.qe-actions{display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:20px}.qe button{min-height:46px;border:1px solid #948c8077;border-radius:12px;background:transparent;color:inherit;font:inherit;padding:10px 16px;cursor:pointer}.qe button.primary{background:#8b6eaa;color:white;border:0}.qe button:disabled{opacity:.5;cursor:wait}.qe label{display:block;margin:18px 0 10px;line-height:1.5}.qe input:not([type=checkbox]),.qe textarea{display:block;width:100%;margin-top:10px;min-height:46px;border:1px solid #948c8077;border-radius:12px;background:transparent;color:inherit;padding:12px;font:inherit}.qe textarea{min-height:90px;resize:vertical}.qe input[type=checkbox]{width:20px;height:20px;flex-shrink:0}.qe-question{padding:20px;border:1px solid #948c8055;border-radius:16px;margin:20px 0}.qe-option{display:flex;gap:12px;align-items:center}.qe-option input:not([type=checkbox]){margin:6px 0}.qe-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.qe-status{white-space:pre-wrap;line-height:1.5;margin:16px 0}.qe-list{display:grid;gap:12px;margin:20px 0}.qe-list button{text-align:left}.qe small{display:block;opacity:.7;margin:6px 0}@media(max-width:600px){.qe{padding:18px}.qe-grid{grid-template-columns:1fr}}
dialog.qe.qe-live[open]{display:flex;flex-direction:column;width:min(650px,calc(100% - 24px));padding:20px;overflow-wrap:anywhere;scroll-padding:16px}
.qe.qe-live header{position:static;flex:none;grid-template-columns:minmax(0,1fr) 46px!important;column-gap:18px;margin:0;padding:0 0 12px}
.qe-live header button{width:46px;padding:0}
.qe-live p,.qe-live .qe-status{margin:0 0 16px;line-height:1.55}
.qe-live .qe-status:empty{display:none}
.qe-live .qe-status button{display:block;margin-top:16px}
.qe-live label{margin:0 0 16px}
.qe-live select{display:block;min-width:0;max-width:100%;margin-top:16px}
#qe-live-list{display:grid;gap:12px;margin:0 0 16px}
#qe-live-list:empty{display:none}
#qe-live-list label{display:flex;align-items:center;gap:18px;margin:0;min-height:44px;min-width:0;cursor:pointer}
#qe-live-list input[type=checkbox]{width:22px;height:22px;margin:0}
.qe-live [data-qe=live-save]{min-width:min(100%,170px)}
.qe-live button:disabled{cursor:default}
.qe-live :is(input,button,select):focus-visible{outline:2px solid var(--text)!important;outline-offset:3px!important}
.qe.qe-live header>button{width:46px;min-height:46px;font-size:20px}
.qe-live [data-qe=live-save]:enabled{background:linear-gradient(125deg,#ff9b59,#ff7c33);color:#281c13;border-color:#f18741;font-weight:700}
.qe-live .qe-live-body{min-height:0;overflow:auto;scroll-padding:16px;padding:6px 8px 8px;margin:12px -8px -8px}
.qe-live .qe-live-body>:last-child{margin-bottom:0}
`;document.head.append(style);dialog=document.createElement('dialog');dialog.className='qe';document.body.append(dialog);dialog.addEventListener('click',click);
 dialog.addEventListener('input',e=>{if(!dialog.querySelector('#qe-title'))return;dirty=true;const section=e.target.closest('.qe-question');if(section&&!e.target.classList.contains('qe-approval'))section.querySelector('.qe-approval').checked=false;status('Есть несохранённые правки. Нажми «Сохранить» вверху.');});
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(canLeave()){dirty=false;dialog.close();}});
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
dialog.addEventListener('change',async e=>{if(e.target.dataset.coverUpload){await uploadCover(e.target);return}if(e.target.id==='qe-file'&&e.target.files[0]){try{const file=e.target.files[0];if(file.size>1000000)throw new Error('Файл больше 1 МБ');let text=await file.text();text=text.replace(/^```(?:json)?\s*|\s*```$/g,'');const data=JSON.parse(text);current=await api('/admin','POST',data);dirty=false;render()}catch(err){status(err.message)}}});}
 function status(text){const el=dialog.querySelector('.qe-status');if(el)el.textContent=text}
 function header(title){return '<header><h2>'+esc(title)+'</h2><button data-qe="close" aria-label="Закрыть редактор">×</button></header><div class="qe-status" role="status"></div>'}
 async function open(id){if(!dialog)throw new Error('Редактор не настроен');if(!canLeave())return;dirty=false;generation++;current=null;if(!dialog.open)dialog.showModal();dialog.innerHTML=header('Квизы и черновики')+'Загружаю…';try{list=await api('/admin');lessons=await api('/admin-lessons');if(id){const row=list.find(q=>q.id===id);if(!row)throw Error('Черновик не найден');current=structuredClone(row);render();return}const settings=await api('/admin-settings');dialog.innerHTML=header('Квизы и черновики')+'<p>Черновики видны только здесь. Открой нужный, внеси правки и сохрани. Для появления в приложении нажми в редакторе «Опубликовать для участников».</p>'+draftListHtml(false)+draftListHtml(true)+'<details class="qe-settings"><summary>Создание квизов и настройки категории</summary><div class="qe-actions"><button data-qe="gallery">Обложки категорий</button><button data-qe="new">Создать квиз</button><button data-qe="prompt">Скопировать промпт</button><button data-qe="import">Импортировать файл</button><input type="file" id="qe-file" accept=".txt,.json" hidden></div><label>Доступ ко всей категории до конца подписки, баллов<input id="qe-price" type="number" min="0" value="'+settings.access_price+'"></label><button data-qe="price">Сохранить цену</button><small>Уровень открытия меняется в настройках наград за уровень. Ноль отключает покупку.</small></details>'}catch(e){dialog.innerHTML=header('Квизы и черновики');status(e.message)}}
 function draftListHtml(published){const rows=list.map((q,i)=>({q,i})).filter(x=>!!x.q.published===published).sort((a,b)=>(a.q.definition.lecture_slug||'').localeCompare(b.q.definition.lecture_slug||'','ru',{numeric:true})||a.q.definition.title.localeCompare(b.q.definition.title,'ru'));return '<h3>'+(published?'Опубликованные':'Черновики')+' · '+rows.length+'</h3><div class="qe-list">'+(rows.length?rows.map(({q,i})=>{const lesson=lessons.find(l=>l.slug===q.definition.lecture_slug);return '<button data-qe="edit" data-index="'+i+'">'+esc(q.definition.title)+'<small>'+(lesson?esc(lesson.title):'Без связанного занятия')+'</small><small>'+q.definition.questions.length+' вопросов · одобрено '+(q.approved||[]).length+(published?(q.has_changes?' · есть неопубликованные правки':' · в приложении'):' · ещё не в приложении')+'</small></button>'}).join(''):'<p>Пока нет.</p>')+'</div>'}
 function canLeave(){return !dirty||confirm('Есть несохранённые правки. Закрыть без сохранения?')}
 function render(){
 const d=current.definition;preview=null;
 dialog.innerHTML=header('Редактор квиза')+'<div class="qe-actions"><button data-qe="preview">Пройти как участник</button><button data-qe="review-link">Ссылка на этот черновик</button>'+(current.published?'<button data-qe="links">Ссылки для приглашения</button>':'')+'</div><p>'+(current.published?'Участники видят опубликованную версию. Здесь редактируется черновик.':'Песочница: этот черновик не виден участникам.')+' Одобрение вопросов сохраняется вместе с правками. Публикация — отдельное действие.</p><details class="qe-settings"><summary>Название, правила и связанное занятие</summary><label>Название<input id="qe-title" value="'+esc(d.title)+'"></label>'+coverField('qe-cover',d.cover_url)+'<label>Правила на первом экране<textarea id="qe-rules">'+esc(d.rules)+'</textarea></label><label>Связанное занятие<select id="qe-lecture"><option value="">Без занятия</option>'+lessons.map(l=>'<option value="'+esc(l.slug)+'" '+(l.slug===d.lecture_slug?'selected':'')+'>'+esc(l.title)+'</option>').join('')+(!lessons.some(l=>l.slug===d.lecture_slug)&&d.lecture_slug?'<option selected value="'+esc(d.lecture_slug)+'">'+esc(d.lecture_slug)+'</option>':'')+'</select></label><small>После публикации на занятии появится «Пройти квиз», а в начале и результате квиза — «Посмотреть занятие».</small><div class="qe-grid"><label>Порог прохождения, %<input id="qe-pass" type="number" min="1" max="100" value="'+d.pass_percent+'"></label><label>Баллы за первое успешное прохождение<input id="qe-reward" type="number" min="0" max="10000" value="'+d.reward_points+'"></label></div></details><div id="qe-questions">'+d.questions.map((q,i)=>'<section class="qe-question" data-question="'+i+'"><h3>Вопрос '+(i+1)+'</h3><div class="qe-review-tools"><label><input type="checkbox" class="qe-approval" '+((current.approved||[]).includes(i)?'checked':'')+'> Одобрен</label><button data-qe="up" data-index="'+i+'" '+(!i?'disabled':'')+' aria-label="Переместить вопрос вверх">↑</button><button data-qe="down" data-index="'+i+'" '+(i===d.questions.length-1?'disabled':'')+' aria-label="Переместить вопрос вниз">↓</button><button data-qe="remove" data-index="'+i+'">Удалить</button></div><label>Текст вопроса<textarea class="qe-text">'+esc(q.text)+'</textarea></label><label>Иллюстрация (HTTPS, необязательно)<input class="qe-image" value="'+esc(q.image_url)+'"></label><p>Отметь правильные ответы. Несколько отметок включают множественный выбор.</p><div class="qe-options">'+q.options.map((o,j)=>'<div class="qe-option"><input type="checkbox" aria-label="Правильный вариант '+(j+1)+'" '+(q.correct.includes(j)?'checked':'')+'><textarea class="qe-option-text" aria-label="Вариант '+(j+1)+'">'+esc(o)+'</textarea><button data-qe="remove-option" data-index="'+i+'" data-option="'+j+'" aria-label="Удалить вариант '+(j+1)+'" '+(q.options.length<=2?'disabled':'')+'>×</button></div>').join('')+'</div><button data-qe="option" data-index="'+i+'" '+(q.options.length>=8?'disabled':'')+'>Добавить вариант</button><label>Подсказка / объяснение после ответа<textarea class="qe-explanation">'+esc(q.explanation)+'</textarea></label></section>').join('')+'</div><button data-qe="question" '+(d.questions.length>=50?'disabled':'')+'>Добавить вопрос</button><div class="qe-actions" style="margin-top:24px"><button data-qe="list">Квизы и черновики</button><button data-qe="publish">Опубликовать для участников</button>'+(current.published?'<button data-qe="unpublish">Снять с публикации</button>':'')+'</div>';
 const saveButton=document.createElement('button');saveButton.dataset.qe='save';saveButton.className='primary';saveButton.textContent='Сохранить';dialog.querySelector('header').insertBefore(saveButton,dialog.querySelector('header [data-qe=close]'));
 status(dirty||!current.id?'Есть несохранённые правки.':'Сохранено на сервере · одобрено '+(current.approved||[]).length+' из '+d.questions.length);
 }
 function capture(){current.definition=collect();current.approved=[...dialog.querySelectorAll('.qe-approval')].flatMap((x,i)=>x.checked?[i]:[])}
 function validateDraft(d){if(d.title.trim().length<3)throw Error('Добавь название: минимум 3 символа');if(!d.questions.length)throw Error('Нужен хотя бы один вопрос');for(const [i,q] of d.questions.entries()){if(q.text.trim().length<5||q.explanation.trim().length<5)throw Error('Вопрос '+(i+1)+': заполни вопрос и объяснение (минимум 5 символов)');if(q.options.some(o=>!o.trim())||new Set(q.options).size!==q.options.length)throw Error('Вопрос '+(i+1)+': варианты должны быть заполнены и различаться');if(!q.correct.length||q.correct.length===q.options.length)throw Error('Вопрос '+(i+1)+': отметь правильные и оставь хотя бы один неверный вариант')}}
 function collect(){return {schema_version:1,cover_url:dialog.querySelector('#qe-cover').value.trim(),title:dialog.querySelector('#qe-title').value,rules:dialog.querySelector('#qe-rules').value,lecture_slug:dialog.querySelector('#qe-lecture').value.trim(),pass_percent:Number(dialog.querySelector('#qe-pass').value),reward_points:Number(dialog.querySelector('#qe-reward').value),questions:[...dialog.querySelectorAll('.qe-question')].map(el=>({text:el.querySelector('.qe-text').value,image_url:el.querySelector('.qe-image').value.trim(),explanation:el.querySelector('.qe-explanation').value,options:[...el.querySelectorAll('.qe-option-text')].map(i=>i.value),correct:[...el.querySelectorAll('.qe-option input[type=checkbox]')].flatMap((x,i)=>x.checked?[i]:[])}))}}
 function question(){return {text:'',options:['',''],correct:[0],explanation:'',image_url:''}}
 async function save(){capture();validateDraft(current.definition);dialog.inert=true;try{const definition=current.definition,approved=current.approved;let result;if(current.id){result=await api('/admin/'+current.id,'PUT',{definition,version:current.version,approved})}else{result=await api('/admin','POST',definition);current={...result,approved};result=await api('/admin/'+result.id,'PUT',{definition,version:result.version,approved})}current=result;dirty=false;render();status('Сохранено на сервере · одобрено '+current.approved.length+' из '+definition.questions.length+'. Публикация не изменена.');return result}finally{dialog.inert=false}}
 function previewIntro(){preview={index:0,correct:0,selected:[],answered:false};dialog.innerHTML=header('Пробное прохождение')+'<div class="qe-preview"><small>Песочница · без начисления баллов и записи результата участника</small><h2>'+esc(current.definition.title)+'</h2><p>'+esc(current.definition.rules)+'</p><p>'+current.definition.questions.length+' вопросов · порог '+current.definition.pass_percent+'%</p><button class="primary" data-qe="preview-start">Начать</button></div>';previewBack()}
 function previewBack(){const b=document.createElement('button');b.dataset.qe='preview-back';b.textContent='К редактору';dialog.querySelector('header').insertBefore(b,dialog.querySelector('header button'));dialog.scrollTop=0}
 function previewQuestion(){const d=current.definition,q=d.questions[preview.index];preview.selected=[];preview.answered=false;dialog.innerHTML=header('Пробное прохождение')+'<div class="qe-preview"><div class="qe-progress"><span style="width:'+Math.round(preview.index/d.questions.length*100)+'%"></span></div><p>Вопрос '+(preview.index+1)+' из '+d.questions.length+' · '+(q.correct.length>1?'Выбери все правильные ответы':'Один правильный ответ')+'</p><h2>'+esc(q.text)+'</h2>'+(q.image_url?'<img style="max-width:100%;border-radius:16px" src="'+esc(q.image_url)+'" alt="Иллюстрация">':'')+'<div class="qe-list">'+q.options.map((o,i)=>'<button data-qe="preview-option" data-index="'+i+'" aria-pressed="false">'+esc(o)+'</button>').join('')+'</div><button data-qe="preview-answer" class="primary" disabled>Ответить</button><div id="qe-feedback" aria-live="polite"></div></div>';previewBack()}
 function previewAnswer(){const q=current.definition.questions[preview.index];if(preview.answered||!preview.selected.length)return;preview.answered=true;const correct=q.correct.length===preview.selected.length&&q.correct.every(i=>preview.selected.includes(i));if(correct)preview.correct++;dialog.querySelectorAll('[data-qe=preview-option]').forEach(b=>{b.disabled=true;if(q.correct.includes(Number(b.dataset.index)))b.classList.add('is-correct')});dialog.querySelector('[data-qe=preview-answer]').remove();dialog.querySelector('#qe-feedback').innerHTML='<h3>'+(correct?'Верно':'Разберём ответ')+'</h3><p>'+esc(q.explanation)+'</p><button data-qe="preview-next" class="primary">'+(preview.index+1===current.definition.questions.length?'Посмотреть результат':'Следующий вопрос')+'</button>'}
 function previewResult(){const d=current.definition,passed=preview.correct*100>=d.pass_percent*d.questions.length;dialog.innerHTML=header('Результат пробного прохождения')+'<div class="qe-preview"><h2>'+(passed?'Квиз пройден':'Попробуй ещё раз')+'</h2><p>Правильных ответов: '+preview.correct+' из '+d.questions.length+'</p><p>Это проба: баллы не начисляются, статистика участников не меняется.</p><button data-qe="preview-again">Пройти ещё раз</button></div>';previewBack()}
 // The event picker owns its requests and unsaved selection, independently of the quiz editor.
 async function live(){
  if(document.querySelector('dialog.qe-live[open]'))return;
  const box=document.createElement('dialog');
  box.className='qe qe-live';
  box.setAttribute('aria-labelledby','qe-live-title');
  box.innerHTML=header('Квизы после занятия');
  box.querySelector('h2').id='qe-live-title';
  const close=box.querySelector('[data-qe=close]'),notice=box.querySelector('.qe-status');
  const body=document.createElement('div');body.className='qe-live-body';box.append(body);body.append(notice);
  close.setAttribute('aria-label','Закрыть');
  const msg=text=>{notice.textContent=text};
  let changed=false,writing=false,epoch=0,active='',original=null;
  const unload=e=>{if(changed||writing){e.preventDefault();e.returnValue=''}};
  const leave=()=>!changed||confirm('Закрыть без сохранения выбранных квизов?');
  const dismiss=()=>{if(!writing&&leave())box.close()};
  close.onclick=dismiss;
  box.oncancel=e=>{e.preventDefault();dismiss()};
  const outside=e=>{
   const r=box.getBoundingClientRect();
   return e.target===box&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);
  };
  let backdrop=false;
  box.onpointerdown=e=>{backdrop=outside(e)};
  box.onclick=e=>{if(backdrop&&outside(e))dismiss();backdrop=false};
  box.onclose=()=>{window.removeEventListener('beforeunload',unload);box.remove()};
  document.body.append(box);
  window.addEventListener('beforeunload',unload);
  box.showModal();
  function retry(text,callback){
   msg(text);
   const button=document.createElement('button');
   button.type='button';button.textContent='Повторить загрузку';
   button.onclick=callback;
   notice.append(button);
  }
  async function load(){
   msg('Загружаю занятия и квизы…');
   let events,quizzes;
   try{
    [events,quizzes]=await Promise.all([api('/admin-events'),api('/admin')]);
    if(!box.open)return;
    if(!Array.isArray(events)||!Array.isArray(quizzes)||
       events.some(e=>!Number.isSafeInteger(e?.id)||e.id<=0||typeof e.title!=='string')||
       quizzes.some(q=>typeof q?.id!=='string'||!q.id||typeof q.definition?.title!=='string'||typeof q.published!=='boolean')||
       new Set(events.map(e=>e.id)).size!==events.length||new Set(quizzes.map(q=>q.id)).size!==quizzes.length)throw Error();
   }catch{
    if(box.open)retry('Не удалось загрузить занятия и квизы.',load);
    return;
   }
   if(!events.length)return msg('В расписании пока нет занятий.');
   if(!quizzes.length)return msg('Пока нет квизов. Создай квиз в разделе «Игры».');
   const known=new Set(quizzes.map(q=>q.id));
   body.insertAdjacentHTML('beforeend','<p>После занятия уведомим участников с подтверждённым посещением. Черновики не отправляем.</p>'+
    '<label>Занятие<select id="qe-live-event"></select></label><div id="qe-live-list"></div>'+
    '<button data-qe="live-save" disabled>Сохранить</button>');
   const picker=box.querySelector('select'),rows=box.querySelector('#qe-live-list'),save=box.querySelector('[data-qe=live-save]');
   const names=events.map(e=>{
    const date=/^(\d{4})-(\d{2})-(\d{2})/.exec(e.date||'');
    return (date?date[3]+'.'+date[2]+'.'+date[1]:'Без даты')+' · '+e.title;
   });
   events.forEach((e,i)=>picker.add(new Option((names.indexOf(names[i])!==names.lastIndexOf(names[i])?'№'+e.id+' · ':'')+names[i],String(e.id))));
   const ids=response=>{
    const values=response?.quiz_ids;
    if(!Array.isArray(values)||values.some(id=>!known.has(id))||new Set(values).size!==values.length)throw Error();
    return [...values].sort();
   };
   const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
   const selected=()=>Array.from(rows.querySelectorAll('input:checked'),x=>x.dataset.quiz).sort();
   const read=async id=>ids(await api('/admin-live/'+id));
   function update(){
    if(!original||writing)return;
    const values=selected();
    changed=!same(values,original);
    save.disabled=!changed||values.length>10;
    msg(values.length>10?'Можно выбрать до 10 квизов. Сейчас выбрано '+values.length+'.':changed?'Выбор не сохранён.':'');
   }
   async function liveSelection(){
    const id=picker.value;
    if(writing){picker.value=active;return}
    if(changed&&!confirm(id===active?'Загрузить список заново без сохранения твоих правок?':'Перейти к другому занятию без сохранения выбранных квизов?')){picker.value=active;return}
    const ticket=++epoch;
    active=id;original=null;changed=false;save.disabled=true;
    rows.replaceChildren();body.insertBefore(notice,rows);msg('Загружаю выбор…');
    try{
     const values=await read(id);
     if(!box.open||ticket!==epoch)return;
     original=values;
     for(const q of quizzes){
      const label=document.createElement('label'),input=document.createElement('input');
      input.type='checkbox';input.dataset.quiz=q.id;input.checked=values.includes(q.id);
      label.append(input,q.definition.title+(q.published?'':' — черновик'));rows.append(label);
     }
     body.insertBefore(notice,save);update();
    }catch{
     if(box.open&&ticket===epoch)retry('Не удалось проверить список квизов для занятия.',liveSelection);
    }
   }
   picker.onchange=liveSelection;
   rows.onchange=update;
   save.onclick=async()=>{
    if(!original||writing||!changed||active!==picker.value)return;
    const id=active,values=selected();
    if(values.length>10||same(values,original))return;
    if(!values.length&&!confirm('Убрать все квизы у этого занятия?'))return;
    writing=true;picker.disabled=close.disabled=save.disabled=true;rows.inert=true;
    msg('Проверяю выбор…');
    try{
     const prior=await read(id);
     if(!same(prior,values)){
      if(!same(prior,original)){
       retry('Список изменился в другом окне. Обнови его перед сохранением.',liveSelection);
       return;
      }
      msg('Сохраняю…');
      let confirmed=false;
      try{
       const response=await api('/admin-live/'+id,'PUT',{quiz_ids:values});
       confirmed=same(ids(response),values);
      }catch{}
      if(!confirmed&&!same(await read(id),values))throw Error();
     }
     original=values;changed=false;msg('Выбор сохранён.');
    }catch{msg('Сохранение не подтверждено. Выбор остался в окне.')}
    finally{
     writing=false;picker.disabled=close.disabled=rows.inert=false;
     save.disabled=!changed;notice.scrollIntoView({block:'nearest'});
    }
   };
   await liveSelection();
  }
  await load();
 }
 async function click(e){const b=e.target.closest('[data-qe]');if(!b)return;const action=b.dataset.qe;b.disabled=true;try{
 if(action==='gallery'){await gallery();return}if(action==='gallery-save'){const data={};for(const k of ['ai','god','quizzes'])data[k]=dialog.querySelector('#qe-cover-'+k).value.trim();await api('/admin-gallery','PUT',data);status('Обложки категорий сохранены');return}
 if(action==='links'){await links('kq_'+current.id);return}
 if(action==='close'){if(canLeave()){generation++;dirty=false;dialog.close()}return}if(action==='list'){if(canLeave()){dirty=false;await open()}return}
 if(action==='new'){dirty=true;current={definition:{schema_version:1,title:'',rules:'Ответь на вопросы. Можно попробовать ещё раз.',lecture_slug:'',pass_percent:80,reward_points:50,questions:[question()]},version:0};render();return}
 if(action==='edit'){current=structuredClone(list[Number(b.dataset.index)]);dirty=false;render();return}
 if(action==='prompt'){const d=await api('/admin-prompt');try{await navigator.clipboard.writeText(d.prompt);status('Промпт скопирован. Обсуди квиз с моделью, попроси собрать quiz.txt и импортируй файл.')}catch(err){const area=document.createElement('textarea');area.value=d.prompt;dialog.append(area);area.select();status('Скопируй выделенный промпт.')}return}
 if(action==='import'){dialog.querySelector('#qe-file').click();return}
 if(action==='price'){await api('/admin-settings','PUT',{access_price:Number(dialog.querySelector('#qe-price').value)});status('Цена сохранена');return}
 if(['question','option','remove','remove-option','up','down'].includes(action)){capture();const i=Number(b.dataset.index),qs=current.definition.questions,flags=qs.map((q,j)=>(current.approved||[]).includes(j));if(action==='remove'&&!confirm('Удалить вопрос '+(i+1)+' из черновика?'))return;if(action==='remove-option'){const q=qs[i],j=Number(b.dataset.option);if(q.options.length<=2)return;q.options.splice(j,1);q.correct=q.correct.filter(x=>x!==j).map(x=>x>j?x-1:x);flags[i]=false}if(action==='question'){qs.push(question());flags.push(false)}if(action==='option'){qs[i].options.push('');flags[i]=false}if(action==='remove'){qs.splice(i,1);flags.splice(i,1)}if(action==='up'||action==='down'){const j=i+(action==='up'?-1:1);if(j<0||j>=qs.length)return;[qs[i],qs[j]]=[qs[j],qs[i]];[flags[i],flags[j]]=[flags[j],flags[i]]}current.approved=flags.flatMap((x,j)=>x?[j]:[]);dirty=true;render();return}
 if(action==='preview'){await save();previewIntro();return}
 if(action==='preview-back'){render();return}
 if(action==='preview-again'){previewIntro();return}
 if(action==='preview-start'){previewQuestion();return}
 if(action==='preview-option'){if(preview.answered)return;const i=Number(b.dataset.index),q=current.definition.questions[preview.index];preview.selected=q.correct.length>1?(preview.selected.includes(i)?preview.selected.filter(x=>x!==i):[...preview.selected,i]):[i];dialog.querySelectorAll('[data-qe=preview-option]').forEach(el=>el.setAttribute('aria-pressed',String(preview.selected.includes(Number(el.dataset.index)))));dialog.querySelector('[data-qe=preview-answer]').disabled=!preview.selected.length;return}
 if(action==='preview-answer'){previewAnswer();return}
 if(action==='preview-next'){preview.index++;if(preview.index===current.definition.questions.length)previewResult();else previewQuestion();return}
 if(action==='review-link'){await save();const link=new URL(location.href);link.hash='quiz-review='+current.id;try{await navigator.clipboard.writeText(link.href);status('Ссылка на черновик скопирована. Вход — по обычному PIN дашборда.')}catch(err){const input=document.createElement('input');input.readOnly=true;input.value=link.href;dialog.querySelector('.qe-status').append(input);input.select()}return}
 if(action==='save'){await save();return}
 if(action==='publish'){if(!confirm('Опубликовать эту редакцию для участников клуба?'))return;await save();current=await api('/admin/'+current.id+'/publish','POST',{version:current.version});render();status('Квиз опубликован в приложении.');return}
 if(action==='unpublish'){current=await api('/admin/'+current.id+'/unpublish','POST',{version:current.version});render();return}
 }catch(err){status(err.message)}finally{b.disabled=false}}
 async function generate(lecture_slug,transcript='',title=''){const ticket=++generation;if(!dialog.open)dialog.showModal();dialog.innerHTML=header('Готовлю черновик квиза')+'<p>Составляю вопросы по занятию. После анализа откроется редактор. Публикация требует твоего одобрения.</p>';try{const result=await api('/admin-generate','POST',{lecture_slug,transcript,title});if(ticket!==generation)return;current=result;render();status('Проверь вопросы, правильные ответы и награду. Квиз ещё не опубликован.')}catch(e){if(ticket===generation)status(e.message)}}
 async function links(key){const sheet=document.createElement('dialog');sheet.className='qe';document.body.append(sheet);sheet.innerHTML=header('Ссылки для приглашения');sheet.querySelector('button').onclick=()=>sheet.close();sheet.onclose=()=>sheet.remove();sheet.showModal();try{const rows=await api('/admin-links');if(!key){const list=document.createElement('div');list.className='qe-list';for(const item of rows){const button=document.createElement('button');button.textContent=item.title;button.onclick=()=>links(item.key);list.append(button)}sheet.append(list);return}const x=rows.find(x=>x.key===key);if(!x)throw Error('Сначала сохрани игру');const content=document.createElement('div');content.innerHTML='<h3>'+esc(x.title)+'</h3><p>Ссылки постоянные. Ограничения доступа сохраняются; черновик квиза доступен после публикации.</p>'+['tg','vk','web'].map(k=>'<label>'+({tg:'Telegram',vk:'ВКонтакте',web:'Браузер'}[k])+'<input readonly value="'+esc(x[k])+'" onclick="this.select()"></label>').join('')+'<label>Назначение кнопки в цепочке сообщений<input readonly value="'+esc(x.key)+'" onclick="this.select()"></label>';sheet.append(content)}catch(e){sheet.querySelector('.qe-status').textContent=e.message}}


 function coverField(id,value){return '<label>Обложка — HTTPS-адрес или загруженный файл<input id="'+id+'" value="'+esc(value)+'"></label><input type="file" accept="image/jpeg,image/png,image/webp" data-cover-upload="'+id+'"><small>Горизонтальная картинка 3:2, от 1200 × 800 пикселей, без надписей. Пустое поле — стандартная обложка категории.</small>'}
 async function uploadCover(input){const file=input.files[0];if(!file)return;const field=dialog.querySelector('#'+input.dataset.coverUpload);input.disabled=true;try{if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10000000)throw Error('Выбери JPG, PNG или WebP до 10 МБ');status('Загружаю обложку…');const ext={ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type],slug='cover-'+crypto.randomUUID();const r=await fetch(cfg.base()+'/admin/audio-upload-url?x_admin_token='+encodeURIComponent(cfg.token()),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,kind:'game_image',ext})});const d=await r.json();if(!r.ok)throw Error(d.detail||'Не удалось подготовить загрузку');const put=await fetch(d.upload_url,{method:'PUT',headers:{'Content-Type':d.content_type},body:file});if(!put.ok)throw Error('Не удалось загрузить файл');field.value='s3:game-images/'+slug+'.'+ext;dirty=true;status('Обложка загружена. Сохрани изменения; для квиза затем одобри публикацию.')}catch(e){status(e.message)}finally{input.disabled=false}}
 async function gallery(){generation++;if(!dialog.open)dialog.showModal();dialog.innerHTML=header('Обложки категорий');try{const values=await api('/admin-gallery');dialog.innerHTML=header('Обложки категорий')+'<p>Эти изображения видны на главном экране игр. Собственные обложки игр меняются в настройках каждой игры.</p>'+Object.entries({ai:'Потренироваться с ИИ',god:'Кто ты из богов продаж?',quizzes:'Квизы'}).map(([k,title])=>'<section class="qe-question"><h3>'+title+'</h3>'+coverField('qe-cover-'+k,values[k])+'</section>').join('')+'<button data-qe="gallery-save">Сохранить обложки</button>'}catch(e){status(e.message)}}
 return {init,open,generate,live,links,gallery};
})();
