(function(){
"use strict";
var $=MM.$,el=MM.el,svg=MM.svg,fillSelect=MM.fillSelect;

/* =================================================================
   3. CONTIGUOUS ALLOCATION
   ================================================================= */
var MEM=1000;
var FITS=[["FIRST","First fit"],["BEST","Best fit"],["WORST","Worst fit"],["NEXT","Next fit"]];
var A={algo:"FIRST",mem:null,ptr:0,fail:0,ops:[],pos:0,log:[]};
function freshMem(){return [{start:0,size:MEM,pid:null}]}
function mergeHoles(m){
  var out=[];m.forEach(function(b){var l=out[out.length-1];if(l&&l.pid===null&&b.pid===null)l.size+=b.size;else out.push({start:b.start,size:b.size,pid:b.pid})});return out;
}
function allocate(ctx,pid,size){
  var m=ctx.mem,cand=[],i;
  for(i=0;i<m.length;i++)if(m[i].pid===null&&m[i].size>=size)cand.push(i);
  if(!cand.length)return false;
  var pick=cand[0];
  if(ctx.algo==="BEST"){cand.forEach(function(c){if(m[c].size<m[pick].size)pick=c})}
  else if(ctx.algo==="WORST"){cand.forEach(function(c){if(m[c].size>m[pick].size)pick=c})}
  else if(ctx.algo==="NEXT"){var after=cand.filter(function(c){return m[c].start>=ctx.ptr});pick=after.length?after[0]:cand[0]}
  var h=m[pick],blk={start:h.start,size:size,pid:pid};
  if(h.size===size)m[pick]=blk;
  else m.splice(pick,1,blk,{start:h.start+size,size:h.size-size,pid:null});
  ctx.ptr=(blk.start+size)%MEM;
  return h;
}
function freePid(ctx,pid){
  var f=false;ctx.mem.forEach(function(b){if(b.pid===pid){b.pid=null;f=true}});
  if(f)ctx.mem=mergeHoles(ctx.mem);return f;
}
function compactMem(ctx){
  var pos=0,out=[];
  ctx.mem.filter(function(b){return b.pid!==null}).forEach(function(b){out.push({start:pos,size:b.size,pid:b.pid});pos+=b.size});
  if(pos<MEM)out.push({start:pos,size:MEM-pos,pid:null});
  ctx.mem=out;ctx.ptr=0;
}
function metrics(m){
  var free=0,holes=0,large=0;m.forEach(function(b){if(b.pid===null){free+=b.size;holes++;large=Math.max(large,b.size)}});
  return {used:MEM-free,free:free,holes:holes,large:large,frag:free?Math.round((1-large/free)*100):0};
}
function applyOp(ctx,op){
  if(op.t==="compact"){compactMem(ctx);return {ok:true,msg:"compact: all processes slid to address 0; free space is now one hole."}}
  var exists=ctx.mem.some(function(b){return b.pid===op.pid});
  if(op.t==="free"){
    if(!exists)return {ok:false,msg:op.pid+"-: no such process in memory.",kind:"skip"};
    freePid(ctx,op.pid);return {ok:true,msg:op.pid+"-: freed."};
  }
  if(exists)return {ok:false,msg:op.pid+"+"+op.size+": "+op.pid+" is already in memory.",kind:"skip"};
  var h=allocate(ctx,op.pid,op.size);
  if(h)return {ok:true,msg:op.pid+"+"+op.size+": placed at "+h.start+" in the "+h.size+" KB hole ("+algoLabel(ctx.algo)+")."};
  var mt=metrics(ctx.mem);
  return {ok:false,kind:"fail",msg:op.pid+"+"+op.size+": FAILED. "+(mt.free>=op.size?mt.free+" KB is free but the largest hole is only "+mt.large+" KB (external fragmentation).":"only "+mt.free+" KB free.")};
}
function algoLabel(k){for(var i=0;i<FITS.length;i++)if(FITS[i][0]===k)return FITS[i][1].toLowerCase();return k}
function parseOps(text){
  var parts=text.split(/[\s,;]+/).filter(Boolean),out=[];
  if(parts.length>60)return {error:"Use at most 60 operations."};
  for(var i=0;i<parts.length;i++){
    var s=parts[i],m;
    if(/^compact$/i.test(s))out.push({t:"compact"});
    else if((m=/^([A-Za-z][A-Za-z0-9]{0,2})\+(\d{1,4})$/.exec(s))){
      var sz=parseInt(m[2],10);if(sz<1||sz>MEM)return {error:s+": size must be 1 to "+MEM+" KB."};
      out.push({t:"alloc",pid:m[1],size:sz});
    }else if((m=/^([A-Za-z][A-Za-z0-9]{0,2})-$/.exec(s)))out.push({t:"free",pid:m[1]});
    else return {error:"\""+s.slice(0,12)+"\" is not an operation. Use A+200, A- or compact."};
  }
  if(!out.length)return {error:"Enter at least one operation."};
  return {ops:out};
}
function hue(pid){var h=0;for(var i=0;i<pid.length;i++)h=(h*31+pid.charCodeAt(i)*47)%360;return h}
function logA(msg,kind){A.log.unshift({msg:msg,kind:kind});if(A.log.length>80)A.log.pop()}
function renderA(){
  var bar=$("a-bar");bar.textContent="";
  A.mem.forEach(function(b){
    var w=b.size/MEM*100,d;
    if(b.pid===null){d=el("div","seg-blk hole");d.setAttribute("aria-label","Hole, "+b.size+" KB at "+b.start)}
    else{d=el("button","seg-blk proc");d.type="button";d.style.setProperty("--h",hue(b.pid));d.setAttribute("aria-label","Free process "+b.pid+" ("+b.size+" KB)");
      d.addEventListener("click",function(){var r=applyOp(A,{t:"free",pid:b.pid});logA(r.msg,"ok");renderA()})}
    d.style.flexBasis=w+"%";d.title=(b.pid===null?"hole":b.pid)+" · "+b.size+" KB · starts at "+b.start;
    if(w>=6)d.appendChild(el("span","",b.pid===null?"":b.pid));
    if(w>=8)d.appendChild(el("small","",b.size+" KB"));
    bar.appendChild(d);
  });
  var sc=$("a-scale");sc.textContent="";
  [0,250,500,750,1000].forEach(function(v){var s=el("span","",String(v));s.style.left=v/MEM*100+"%";sc.appendChild(s)});
  var mt=metrics(A.mem);
  $("aUsed").textContent=mt.used;$("aFree").textContent=mt.free;$("aHoles").textContent=mt.holes;$("aLarge").textContent=mt.large;
  $("aFrag").textContent=mt.frag+"%";$("aFail").textContent=A.fail;
  var ul=$("a-log");ul.textContent="";
  if(!A.log.length)ul.appendChild(el("li","info","Press Step to run the script one request at a time, or click Run all."));
  A.log.forEach(function(l){ul.appendChild(el("li",l.kind,l.msg))});
  $("a-step").disabled=A.pos>=A.ops.length;$("a-run").disabled=A.pos>=A.ops.length;
  $("a-step").textContent=A.pos>=A.ops.length?"Script done":"Step ▶ ("+A.pos+"/"+A.ops.length+")";
  $("a-pid").value=nextName();
}
function nextName(){
  for(var i=1;i<200;i++){var n="P"+i;if(!A.mem.some(function(b){return b.pid===n}))return n}return "PX";
}
function execNext(){
  if(A.pos>=A.ops.length)return;
  var r=applyOp(A,A.ops[A.pos++]);
  if(r.kind==="fail")A.fail++;
  logA(r.msg,r.ok?"ok":"bad");
}
function renderASweep(){
  var t=$("a-sweep");t.textContent="";
  var th=el("thead"),hr=el("tr");["Strategy","Failed requests","Free (KB)","Holes","Largest hole","External fragmentation"].forEach(function(h){hr.appendChild(el("th","",h))});th.appendChild(hr);t.appendChild(th);
  var rows=FITS.map(function(f){
    var ctx={algo:f[0],mem:freshMem(),ptr:0},fail=0;
    A.ops.forEach(function(op){var r=applyOp(ctx,op);if(r.kind==="fail")fail++});
    return {k:f[0],name:f[1],fail:fail,m:metrics(ctx.mem)};
  });
  var minFail=Math.min.apply(null,rows.map(function(r){return r.fail}));
  var tb=el("tbody");
  rows.forEach(function(r){
    var tr=el("tr",r.k===A.algo?"sel":"");
    tr.appendChild(el("td","",r.name));
    var c=el("td",r.fail===minFail?"best":"",String(r.fail));tr.appendChild(c);
    [r.m.free,r.m.holes,r.m.large,r.m.frag+"%"].forEach(function(v){tr.appendChild(el("td","",String(v)))});
    tb.appendChild(tr);
  });
  t.appendChild(tb);
}
function loadScript(){
  var p=parseOps($("ops").value),inp=$("ops");
  if(p.error){$("aerr").textContent=p.error;inp.setAttribute("aria-invalid","true");return false}
  $("aerr").textContent="";inp.removeAttribute("aria-invalid");
  A.ops=p.ops;resetA();return true;
}
function resetA(){A.mem=freshMem();A.ptr=0;A.fail=0;A.pos=0;A.log=[];renderA();renderASweep()}
FITS.forEach(function(f){
  var b=el("button","",f[1]);b.type="button";b.dataset.a=f[0];b.setAttribute("aria-pressed",f[0]===A.algo?"true":"false");
  b.addEventListener("click",function(){
    A.algo=f[0];Array.prototype.forEach.call($("a-algos").children,function(x){x.setAttribute("aria-pressed",x.dataset.a===f[0]?"true":"false")});
    renderASweep();
  });$("a-algos").appendChild(b);
});
$("ops").addEventListener("input",loadScript);
$("a-step").addEventListener("click",function(){execNext();renderA()});
$("a-run").addEventListener("click",function(){while(A.pos<A.ops.length)execNext();renderA()});
$("a-reset").addEventListener("click",resetA);
$("a-compact").addEventListener("click",function(){var r=applyOp(A,{t:"compact"});logA(r.msg,"ok");renderA()});
$("a-alloc").addEventListener("click",function(){
  var pid=$("a-pid").value.trim(),size=parseInt($("a-size").value,10);
  if(!/^[A-Za-z][A-Za-z0-9]{0,2}$/.test(pid)||!(size>=1&&size<=MEM)){logA("Enter a name (1 to 3 letters/digits) and a size from 1 to "+MEM+" KB.","bad");renderA();return}
  var r=applyOp(A,{t:"alloc",pid:pid,size:size});if(r.kind==="fail")A.fail++;logA(r.msg,r.ok?"ok":"bad");renderA();
});

MM.register("allocation",{
  init:function(){loadScript()},
  stop:function(){},
  step:function(d){if(d===1){execNext();renderA()}}
});
})();
