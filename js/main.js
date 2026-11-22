/* Tab routing, keyboard shortcuts and start-up. Loaded last. */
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

Array.prototype.forEach.call(document.querySelectorAll(".tabs button"),function(b){
  b.addEventListener("click",function(){
    showTab(b.dataset.tab);
    try{history.replaceState(null,"","#"+b.dataset.tab)}catch(e){location.hash=b.dataset.tab}
  });
});
window.addEventListener("hashchange",function(){showTab(location.hash.slice(1))});

document.addEventListener("keydown",function(e){
  var tag=e.target&&e.target.tagName;
  if((tag==="INPUT"&&e.target.type==="text")||tag==="TEXTAREA"||tag==="SELECT")return;
  if(e.key!=="ArrowRight"&&e.key!=="ArrowLeft")return;
  MM.modules[activeTab()].step(e.key==="ArrowRight"?1:-1);
});

TABS.forEach(function(t){MM.modules[t].init()});
showTab(location.hash.slice(1));
})();
