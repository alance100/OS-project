/* Tab routing, theme toggle, keyboard shortcuts and start-up. Loaded last. */
(function(){
"use strict";
var $=MM.$,TABS=["replacement","paging","allocation"];

function showTab(name){
  if(TABS.indexOf(name)<0)name="replacement";
  TABS.forEach(function(t){
    $(t).classList.toggle("hidden",t!==name);
    $("t-"+t).setAttribute("aria-selected",t===name?"true":"false");
  });
  MM.stopAll();
}
function activeTab(){return TABS.filter(function(t){return !$(t).classList.contains("hidden")})[0]}

/* Theme persistence (defaults to system preference) */
function effectiveTheme(){
  var attr=document.documentElement.getAttribute("data-theme");
  if(attr==="dark"||attr==="light")return attr;
  return window.matchMedia&&window.matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light";
}
function applyTheme(theme){
  if(theme==="dark"||theme==="light"){
    document.documentElement.setAttribute("data-theme",theme);
    try{localStorage.setItem("mm-theme",theme)}catch(e){}
  }
  var cur=effectiveTheme();
  $("theme-icon").textContent=cur==="dark"?"☀":"☾";
  $("theme-label").textContent=cur==="dark"?"Light":"Dark";
}
(function initTheme(){
  var saved=null;
  try{saved=localStorage.getItem("mm-theme")}catch(e){}
  if(saved==="dark"||saved==="light")document.documentElement.setAttribute("data-theme",saved);
  applyTheme(saved);
})();
$("theme-toggle").addEventListener("click",function(){
  applyTheme(effectiveTheme()==="dark"?"light":"dark");
});

Array.prototype.forEach.call(document.querySelectorAll(".tabs button"),function(b){
  b.addEventListener("click",function(){
    showTab(b.dataset.tab);
    try{history.replaceState(null,"","#"+b.dataset.tab)}catch(e){location.hash=b.dataset.tab}
  });
});
window.addEventListener("hashchange",function(){showTab(location.hash.slice(1))});

document.addEventListener("keydown",function(e){
  var tag=e.target&&e.target.tagName;
  if(tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT")return;
  var mod=MM.modules[activeTab()];
  if(!mod)return;
  if(e.key==="ArrowRight"||e.key==="ArrowLeft"){
    e.preventDefault();
    mod.step(e.key==="ArrowRight"?1:-1);
  }else if(e.key===" "&&mod.togglePlay){
    e.preventDefault();
    mod.togglePlay();
  }
});

TABS.forEach(function(t){MM.modules[t].init()});
showTab(location.hash.slice(1));
})();
