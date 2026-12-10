// admin-theme-v1 — local preference only; no timers or network requests.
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
 let preference=read();
 function apply(){
  const resolved=preference==='auto'?(query?.matches?'dark':'light'):preference;
  document.documentElement.dataset[attr]=resolved;
  document.documentElement.style.colorScheme=resolved;
  document.querySelectorAll('[data-theme-choice]').forEach(el=>{el.value=preference});
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',resolved==='dark'?'#171420':'#f3efe9');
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
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null){preference=read();apply()}});
})();
