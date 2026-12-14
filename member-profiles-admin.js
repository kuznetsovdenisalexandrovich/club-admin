/* Add-on entitlement and project review; never changes billing or sends messages. */
(function(){
'use strict';
let seq=0,state=null,uid=null,busy=false,currentBox=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path,method='GET',data,query=''){const r=await fetch(API+'/member-profiles'+path+'?x_admin_token='+encodeURIComponent(ADMIN_TOKEN)+query,{method,cache:'no-store',headers:{'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});const d=await r.json();if(!r.ok)throw Object.assign(Error(typeof d.detail==='string'?d.detail:'Проверь поля профиля и ссылку на сайт.'),{status:r.status});return d;}
function message(text){const e=currentBox?.querySelector('#mp-admin-status');if(e)e.textContent=text;}
function anchor(url){try{const u=new URL(url);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return '';return '<a href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">Открыть ссылку проекта</a>';}catch(e){return '';}}
function render(){const box=currentBox;if(!box||!state)return;const p=state.project;box.innerHTML=(state.has_profile?'<div class="mp-admin-actions"><button type="button" class="action-btn" data-mpa="moderate">'+(state.profile_deleted?'Удалённый профиль':state.member_active?'Изменить профиль':'Профиль в архиве')+'</button></div>':'')+'<h3>Премиальный профиль</h3><p class="pay-meta">Отдельное право участника. Назначение здесь не меняет подписку, не списывает деньги или баллы.</p><p>'+(state.premium_granted?'Право выдано'+(state.premium_active?'':' · сейчас неактивно'):'Право не выдано')+'</p><div class="mp-admin-actions"><button class="action-btn" data-mpa="grant">'+(state.premium_granted?'Снять премиум':'Выдать премиум')+'</button></div>'+(p?'<h3>Проект участника</h3><p class="mp-admin-copy"><b>'+esc(p.title)+'</b></p><p class="mp-admin-copy">'+esc(p.description)+'</p>'+anchor(p.url)+'<p>Статус: '+esc(({pending:'на рассмотрении',approved:'одобрено',rejected:'нужны изменения',hidden:'скрыто',draft:'черновик'})[state.project_status]||state.project_status)+'</p><label class="mp-admin-field">Комментарий участнику<textarea id="mp-admin-note" maxlength="500">'+esc(state.review_note)+'</textarea></label><div class="mp-admin-actions">'+(state.project_status==='pending'?'<button class="action-btn" data-mpa="approve">Одобрить публикацию</button><button class="action-btn" data-mpa="reject">Вернуть на доработку</button>':'')+(state.published?'<button class="action-btn" data-mpa="hide">Скрыть из каталога</button>':'')+'</div>':'<p class="pay-meta">Заявки на публикацию проекта пока нет.</p>')+'<p id="mp-admin-status" role="status" class="mp-admin-copy"></p>';}
async function load(id,target=null){const n=++seq;uid=Number(id);state=null;busy=false;const box=target||document.getElementById('mp-admin-card');if(!box)return;if(currentBox&&currentBox!==box)currentBox.innerHTML='';currentBox=box;box.textContent='Загружаю профиль…';try{const data=await api('/admin/'+uid);if(n!==seq)return;state=data;render();}catch(e){if(n===seq)box.textContent=e.message;}}
async function act(kind){if(busy||!state)return;if(kind==='moderate')return openProfiles(uid);const n=seq,target=uid;busy=true;document.querySelectorAll('[data-mpa]').forEach(e=>e.disabled=true);try{const data=kind==='grant'?await api('/admin/'+target+'/premium','PUT',{revision:state.revision,enabled:!state.premium_granted}):await api('/admin/'+target+'/review','POST',{revision:state.revision,decision:kind,note:document.getElementById('mp-admin-note')?.value||''});if(n!==seq)return;state={...state,...data};render();message('Сохранено.');}catch(e){if(n===seq)message(e.message+' При изменении другим администратором открой карточку заново.');}finally{if(n===seq){busy=false;document.querySelectorAll('[data-mpa]').forEach(e=>e.disabled=false);}}}
async function pending(){const box=document.getElementById('mp-admin-pending');box.hidden=false;box.textContent='Загружаю заявки…';try{const data=await api('/admin-projects/pending');box.innerHTML='<h3>Проекты на одобрение</h3>'+(data.items.length?data.items.map(p=>'<div class="mp-admin-pending-row"><div><b>'+esc(p.project?.title)+'</b><p class="pay-meta">'+esc(p.name||p.display_name)+'</p></div><button class="action-btn" data-mpa-user="'+Number(p.user_id)+'">Рассмотреть</button></div>').join(''):'<p>Новых заявок нет.</p>')+'<button class="action-btn" id="mp-pending-close">Закрыть список</button>';document.getElementById('mp-pending-close').onclick=()=>box.hidden=true;}catch(e){box.textContent=e.message;}}
document.addEventListener('click',e=>{const button=e.target.closest('[data-mpa]');if(button&&currentBox?.contains(button))act(button.dataset.mpa);const person=e.target.closest('[data-mpa-user]');if(person){const id=Number(person.dataset.mpaUser);const box=document.getElementById('mp-admin-pending');box.innerHTML='<button class="action-btn" id="mp-back-pending">Назад к заявкам</button><div id="mp-admin-inline"></div>';document.getElementById('mp-back-pending').onclick=pending;load(id,document.getElementById('mp-admin-inline'));}});
// Keep these rules in sync with BioFields in member_profiles.py.
function moveProfileLink(bio,site,note){
 const match=/(?:https?:\/\/|www\.)[^\s<>"«»]+|(?:[\p{L}\p{N}_-]+\.)+(?:[a-z]{2,63}|рф|рус|москва|онлайн|сайт|xn--[a-z0-9-]+)(?![\p{L}\p{N}_-])(?:[:/?#][^\s<>"«»]*)?/giu;
 const links=new Set();
 const value=bio.value.replace(match,(raw,offset,text)=>{
  if(!/^(?:https?:\/\/|www\.)/i.test(raw)&&/[\p{L}\p{N}_@.-]/u.test(text[offset-1]||''))return raw;
  const link=raw.replace(/[.,;:!?\)\]}…]+$/u,'');
  links.add(link.includes('://')?link:'https://'+link);
  return raw.slice(link.length);
 });
 if(!links.size)return true;
 const url=[...links][0];
 let error='';
 try{
  const parsed=new URL(url);
  if(parsed.username||parsed.password||url.includes('\\')||url.length>500)throw Error();
  if(links.size>1)error='В поле «Сайт» можно оставить одну ссылку. Убери остальные из описания.';
  else if(site.value.trim()&&new URL(site.value.trim()).href!==parsed.href)error='Сайт уже заполнен. Убери ссылку из описания или замени адрес в поле «Сайт».';
 }catch(e){error='Проверь адрес сайта и убери ссылку из описания.'}
 note.hidden=false;note.textContent=error||'Ссылка перенесена в поле «Сайт».';
 if(error)return false;
 if(!site.value.trim())site.value=url;
 bio.value=value.trim();
 return true;
}
function watchProfileLinks(bio,site,note){
 const move=()=>moveProfileLink(bio,site,note);
 bio.addEventListener('input',e=>{
  note.hidden=true;note.textContent='';
  if(e.inputType==='insertFromPaste'||e.inputType==='insertFromDrop')move();
 });
 bio.addEventListener('change',move);
 site.addEventListener('input',()=>{note.hidden=true;note.textContent=''});
 move();
}
let panel,runId=0,selection=null,writing=false,offset=0,origin=null;
const el=id=>panel.querySelector('#pm-'+id);
function boxButton(key,text){
 return '<button type="button" class="action-btn" data-pm="'+key+'">'+esc(text)+'</button>';
}
function setNote(text){el('note').textContent=text}
function listFocus(){el('list').querySelector('[data-pm-id="'+origin+'"]')?.focus({preventScroll:true})}
function openProfiles(id){
 if(!panel){
  panel=document.createElement('dialog');
  panel.id='pm-dialog';panel.setAttribute('aria-labelledby','pm-title');
  panel.innerHTML='<header><h2 id="pm-title">Профили</h2>'+boxButton('close','Закрыть')+'</header>'+
   '<div id="pm-index"><form id="pm-find"><select aria-label="Статус профиля" id="pm-group"><option value="active">Действующие</option><option value="archive">Архив</option><option value="deleted">Удалённые</option></select><input id="pm-query" type="search" maxlength="80" aria-label="Поиск профиля" placeholder="Имя, ник или ID">'+boxButton('find','Найти')+'</form><div id="pm-list"></div></div>'+
   '<div id="pm-detail" hidden></div><p role="status" id="pm-note"></p>';
  document.body.append(panel);
  panel.onclick=pmClick;
  el('find').onsubmit=e=>{e.preventDefault();profiles()};
  el('group').onchange=()=>profiles();
  panel.oncancel=e=>{if(writing)e.preventDefault();else if(!el('detail').hidden){
   if(el('confirm')&&!el('confirm').hidden){e.preventDefault();el('confirm').querySelector('[data-pm=cancel]').click()}
   else if(el('detail').querySelector('[data-pm=back]')){e.preventDefault();returnList()}
  }};
  panel.onclose=()=>{runId++;selection=null};
 }
 panel.showModal();el('query').value='';el('group').value='active';
 el('detail').hidden=true;el('index').hidden=false;setNote('');
 if(id)openProfile(id,true);else profiles();
}
async function profiles(start=0){
 const n=++runId;
 selection=null;offset=start;
 el('index').hidden=false;el('detail').hidden=true;
 el('list').replaceChildren();setNote('Загружаю профили…');
 const group=el('group').value;
 const q=el('query').value.trim();
 try{
  const path='&group='+group+'&offset='+start+'&q='+encodeURIComponent(q);
  const data=await api('/admin-list','GET',undefined,path);
  if(n!==runId)return;
  const rows=data.items.map(row=>{
   const info=['#'+row.id,row.username?'@'+row.username.replace(/^@/,''):'',group==='active'?(row.directory?'В поиске':'Вне поиска'):row.member_active?'Участник клуба':'Членство закончилось'].filter(Boolean).join(' · ');
   return '<button class="action-btn" data-pm-id="'+Number(row.id)+'"><b>'+esc(row.display_name)+'</b><small>'+esc(info)+'</small></button>';
  }).join('');
  el('list').innerHTML=rows+'<div class="pm-actions">'+(start?boxButton('prev','Назад'):'')+(data.next_offset!=null?boxButton('next','Дальше'):'')+'</div>';
  setNote(rows?'':'Профилей не найдено.');
  if(!start)panel.scrollTop=0;
 }catch(e){if(n===runId){setNote('Не удалось загрузить профили.');el('list').innerHTML=boxButton('retry','Повторить')}}
}
function returnList(){
 runId++;selection=null;el('detail').hidden=true;el('index').hidden=false;
 setNote('');panel.scrollTop=el('index')._y||0;listFocus();
}
function pmField(text,key,max,value){
 return '<label>'+text+'<input id="pm-'+key+'" maxlength="'+max+'" value="'+esc(value)+'"></label>';
}
async function openProfile(id,direct=false){
 const n=++runId;
 if(!direct)el('index')._y=panel.scrollTop;
 origin=id;el('index').hidden=true;el('detail').hidden=false;
 el('detail').innerHTML=direct?'':boxButton('back','К списку');
 setNote('Загружаю профиль…');panel.scrollTop=0;
 try{
  const p=await api('/admin/'+id);
  if(runId!==n||!panel.open)return;
  if(p.id!==id||!p.has_profile)throw Error('Профиль не найден.');
  selection=p;const removed=p.profile_deleted;
  const photo=p.avatar?.startsWith('data:image/jpeg;base64,')?'<img alt="Фото профиля" width="64" height="64" src="'+esc(p.avatar)+'">':'';
  el('detail').innerHTML+=(photo||'')+'<b>'+esc(p.display_name)+' · #'+id+'</b>'+
   (removed?'<p>Профиль удалён. '+(p.member_active?'Восстановление вернёт прежние настройки видимости.':'После восстановления профиль останется в архиве до возвращения в клуб.')+'</p>'+boxButton('restore','Восстановить профиль'):
    (!p.member_active?'<p>В архиве до возобновления членства.</p>':'')+
    pmField('Имя в клубе','name',80,p.display_name)+
    '<label>О себе<textarea id="pm-bio" maxlength="500" rows="4">'+esc(p.bio)+'</textarea></label><p role="status" hidden id="pm-link"></p>'+
    pmField('Профессия','job',100,p.profession)+pmField('Специализация через запятую','tags',270,p.tags.join(', '))+
    pmField('Сайт','site',500,p.website)+
    (photo?'<label class="pm-remove"><input type="checkbox" id="pm-remove">Убрать фотографию</label>':'')+
    '<div class="pm-actions">'+boxButton('save','Сохранить')+boxButton('delete','Удалить профиль')+'</div>'+
    '<div id="pm-confirm" hidden><p>Удалить профиль из приложения? Подписка и оплаты сохранятся. Профиль можно будет восстановить.</p><div class="pm-actions">'+boxButton('cancel','Отмена')+boxButton('confirm','Да, удалить')+'</div></div>');
  if(!removed)watchProfileLinks(el('bio'),el('site'),el('link'));
  setNote('');panel.scrollTop=0;
 }catch(e){if(runId===n){el('detail').insertAdjacentHTML('beforeend',boxButton('reload','Повторить'));setNote(e.message)}}
}
async function pmClick(event){
 const btn=event.target.closest('button');
 if(!btn||writing)return;
 if(btn.dataset.pmId)return openProfile(Number(btn.dataset.pmId));
 const action=btn.dataset.pm;
 if(action==='close')return panel.close();
 if(action==='back')return returnList();
 if(action==='find')return profiles();
 if(action==='prev'||action==='next'||action==='retry')return profiles(offset+(action==='next'?25:action==='prev'?-25:0));
 if(action==='reload')return openProfile(origin,!el('detail').querySelector('[data-pm=back]'));
 if(!selection)return;
 if(action==='delete'||action==='cancel'){
  const confirm=action==='delete';
  el('confirm').hidden=!confirm;
  el('confirm').previousElementSibling.hidden=confirm;
  el('detail').querySelector(confirm?'[data-pm=cancel]':'[data-pm=delete]').focus();
  return;
 }
 if(!['save','confirm','restore'].includes(action))return;
 const edit=action==='save',id=selection.id,body={revision:selection.revision};
 if(edit){
  if(!moveProfileLink(el('bio'),el('site'),el('link'))){el('bio').focus();el('link').scrollIntoView({block:'center'});return}
  Object.assign(body,{display_name:el('name').value.trim(),bio:el('bio').value,profession:el('job').value,
    website:el('site').value.trim(),tags:el('tags').value.split(',').map(t=>t.trim()).filter(Boolean),remove_avatar:!!el('remove')?.checked});
  if(!body.display_name){el('name').focus();return setNote('Укажи имя для профиля.')}
  if(body.tags.length>8||body.tags.some(t=>t.length>32)){el('tags').focus();return setNote('До 8 тегов по 32 символа.')}
 }else body.deleted=action==='confirm';
 const direct=!el('detail').querySelector('[data-pm=back]');
 writing=true;setNote('Сохраняю…');
 const controls=[...panel.querySelectorAll('button,input,textarea,select')];
 controls.forEach(c=>c.disabled=true);
 try{
  const saved=await api('/admin/'+id+(edit?'/profile':'/visibility'),'PUT',body);
  if(uid===id&&currentBox?.isConnected){seq++;state=saved;busy=false;render()}
  if(direct)panel.close();
  else{
   await profiles(offset);
   if(offset&&!el('list').querySelector('[data-pm-id]')&&!el('list').querySelector('[data-pm=retry]'))await profiles(offset-25);
   if(!el('list').querySelector('[data-pm=retry]'))setNote(edit?'Профиль сохранён.':body.deleted?'Профиль удалён.':saved.member_active?'Профиль восстановлен.':'Профиль восстановлен в архиве.');
   panel.scrollTop=el('index')._y||0;listFocus();
  }
 }catch(e){setNote(e.message);el('note').scrollIntoView({block:'nearest'});
  if(e.status===409&&!el('detail').querySelector('[data-pm=reload]'))el('detail').insertAdjacentHTML('beforeend',boxButton('reload','Обновить профиль'));
 }finally{writing=false;controls.forEach(c=>c.disabled=false)}
}
window.mpProfiles=openProfiles;

window.loadMemberProfileAdmin=load;window.mpAdminPending=pending;
})();
