// admin-theme-v2 — local preference only; no timers or network requests.
(()=>{
 'use strict';
 const script=document.currentScript, key=script?.dataset.key||'theme';
 const attr=script?.dataset.attribute||'theme';
 const query=window.matchMedia?.('(prefers-color-scheme: dark)');
 const normalize=value=>{
  try{value=JSON.parse(value)}catch{}
  return value==='light'||value==='dark'?value:'auto';
 };
 function read(){
  let value=null;
  try{value=localStorage.getItem(key)}catch{}
  if(value===null)try{value=sessionStorage.getItem(key)}catch{}
  return normalize(value);
 }
 // Only the dashboard opts in. Other pages share brightness, not its design.
 const designs=script?.dataset.designs?.split(' ')||[];
 const designKey='club-admin-design';
 let design=readDesign();
 function readDesign(){
  if(!designs.length)return 'default';
  let value;
  try{value=localStorage.getItem(designKey)}catch{}
  if(value==null)try{value=sessionStorage.getItem(designKey)}catch{}
  return designs.includes(value)?value:'default';
 }
 function renderDesign(){
  const root=document.documentElement;
  if(design==='default')delete root.dataset.adminDesign;
  else root.dataset.adminDesign=design;
  const picker=document.getElementById('admin-appearance');
  if(!picker)return;
  for(const button of picker.querySelectorAll('button[data-skin]')){
   const active=button.dataset.skin===design;
   button.setAttribute('aria-pressed',String(active));
   if(active){
    const summary=picker.querySelector('summary');
    summary.dataset.skin=design;
    summary.querySelector('span').textContent=button.textContent;
    summary.setAttribute('aria-label','Оформление дашборда, '+button.textContent);
   }
  }
 }
 if(designs.length){
  document.addEventListener('DOMContentLoaded',()=>{
   const picker=document.getElementById('admin-appearance');
   if(!picker)return;
   const summary=picker.querySelector('summary');
   function close(){picker.open=false;summary.focus({preventScroll:true})}
   picker.addEventListener('click',e=>{
    const button=e.target.closest('button[data-skin]');
    if(!button||!designs.includes(button.dataset.skin))return;
    design=button.dataset.skin;
    try{localStorage.setItem(designKey,design)}catch{}
    try{sessionStorage.setItem(designKey,design)}catch{}
    close();apply();
   });
   picker.addEventListener('keydown',e=>{
    if(!picker.open)return;
    if(e.key==='Escape'){e.preventDefault();close();return}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    e.preventDefault();
    const buttons=Array.from(picker.querySelectorAll('button[data-skin]'));
    const i=buttons.indexOf(document.activeElement);
    const last=buttons.length-1;
    const next=e.key==='Home'?0:e.key==='End'?last:e.key==='ArrowDown'?(i+1)%buttons.length:i<=0?last:i-1;
    buttons[next].focus();
   });
   const outside=e=>{if(picker.open&&!picker.contains(e.target))picker.open=false};
   document.addEventListener('click',outside);
   document.addEventListener('focusin',outside);
  });
  document.addEventListener('change',e=>{
   if(e.target.matches('[data-theme-choice]'))document.querySelector('#admin-appearance[open]')?.removeAttribute('open');
  });
 }
 let preference=read();
 function apply(){
  const resolved=preference==='auto'?(query?.matches?'dark':'light'):preference;
  document.documentElement.dataset[attr]=resolved;
  document.documentElement.style.colorScheme=resolved;
  if(designs.length)renderDesign();
  document.querySelectorAll('[data-theme-choice]').forEach(el=>{el.value=preference});
  const tint=design!=='default'&&getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',tint||(resolved==='dark'?'#171420':'#f3efe9'));
  window.dispatchEvent(new CustomEvent('club-theme-change',{detail:{preference,resolved}}));
 }
 function set(value){
  preference=normalize(value);
  try{localStorage.setItem(key,preference)}catch{}
  try{sessionStorage.setItem(key,preference)}catch{}
  apply();
 }
 window.ClubTheme={get preference(){return preference},set,apply};
 apply();document.addEventListener('DOMContentLoaded',apply);
 document.addEventListener('change',e=>{if(e.target.matches('[data-theme-choice]'))set(e.target.value)});
 const changed=()=>{if(preference==='auto')apply()};
 if(query?.addEventListener)query.addEventListener('change',changed);
 else query?.addListener?.(changed);
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null||designs.length&&e.key===designKey){
   if(e.key!==designKey)preference=read();
   if(e.key!==key)design=readDesign();
   apply();
  }});
})();
