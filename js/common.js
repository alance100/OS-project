/* Shared helpers and module registry. Loaded first; every other script uses window.MM. */
window.MM=(function(){
  var modules={};
  function $(id){return document.getElementById(id)}
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
  function svg(tag,attrs){var e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(var k in attrs)e.setAttribute(k,attrs[k]);return e}
  function fillSelect(sel,from,to,unit){for(var i=from;i<=to;i++){var o=el("option","",i+" "+unit+(i===1?"":"s"));o.value=i;sel.appendChild(o)}}
  return {
    $:$,el:el,svg:svg,fillSelect:fillSelect,modules:modules,
    register:function(name,m){modules[name]=m},
    stopAll:function(){Object.keys(modules).forEach(function(k){modules[k].stop()})}
  };
})();
