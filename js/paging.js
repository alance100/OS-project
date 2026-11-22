(function(){
"use strict";
var $=MM.$,el=MM.el,svg=MM.svg,fillSelect=MM.fillSelect;

/* =================================================================
   2. PAGING & TLB
   ================================================================= */
var P={steps:[],cur:0,timer:null,cfg:null};
var ADDR_BITS=16,T_TLB=10,T_MEM=100,T_FAULT=8000000;
function fmtNs(n){return n>=1e6?(n/1e6).toFixed(2)+" ms":n>=1e3?(n/1e3).toFixed(1)+" µs":Math.round(n)+" ns"}
function bin(n,w){var s=n.toString(2);while(s.length<w)s="0"+s;return s}
function hex(n,w){var s=n.toString(16).toUpperCase();while(s.length<w)s="0"+s;return "0x"+s}
function parseAddrs(text){
  var parts=text.split(/[\s,;]+/).filter(Boolean);
  if(!parts.length)return {error:"Enter at least one address."};
  if(parts.length>40)return {error:"Use at most 40 addresses."};
  var out=[];
  for(var i=0;i<parts.length;i++){
    var s=parts[i],v;
    if(/^0x[0-9a-f]{1,4}$/i.test(s))v=parseInt(s,16);
    else if(/^\d{1,5}$/.test(s))v=parseInt(s,10);
    else return {error:"\""+s.slice(0,12)+"\" is not an address. Use 0x0A3C or a decimal number."};
    if(v>=65536)return {error:s+" is outside the 16-bit address space (0 to 65535)."};
    out.push(v);
  }
  return {addrs:out};
}
function simulatePaging(addrs,cfg){
  var ps=cfg.pageSize,offBits=Math.log2(ps),nF=cfg.frames,nT=cfg.tlb,pol=cfg.policy;
  var tlb=[],frames=[],pt={},seen={},steps=[],seq=0,tTlb=0,tMem=0,tFault=0,cost=0,i;
  for(i=0;i<nT;i++)tlb.push(null);
  for(i=0;i<nF;i++)frames.push({page:null,last:-1});
  addrs.forEach(function(a,t){
    var page=Math.floor(a/ps),off=a%ps,frame,outcome,note,evicted=null,tlbSlot=-1,tlbEvict=null,c;
    seen[page]=true;
    var ti=-1;for(i=0;i<nT;i++)if(tlb[i]&&tlb[i].page===page)ti=i;
    if(ti>=0){
      outcome="tlb";tTlb++;tlb[ti].used=++seq;frame=tlb[ti].frame;tlbSlot=ti;
      note="Page "+page+" is in the TLB, so the frame ("+frame+") comes back without touching the page table.";
      c=T_TLB+T_MEM;
    }else{
      var needFault=pt[page]===undefined;
      if(!needFault){
        outcome="miss";tMem++;frame=pt[page];
        note="TLB miss. The page table maps page "+page+" to frame "+frame+", so no disk access is needed. The entry is cached in the TLB.";
        c=T_TLB+2*T_MEM;
      }else{
        outcome="fault";tFault++;
        var fi=-1;for(i=0;i<nF;i++)if(frames[i].page===null){fi=i;break}
        if(fi<0){fi=0;for(i=1;i<nF;i++)if(frames[i].last<frames[fi].last)fi=i;
          evicted=frames[fi].page;delete pt[evicted];
          for(i=0;i<nT;i++)if(tlb[i]&&tlb[i].page===evicted){tlb[i]=null;tlbEvict=evicted}
        }
        frames[fi].page=page;pt[page]=fi;frame=fi;
        note="Page fault: page "+page+" is not in memory. "+(evicted===null?"Frame "+frame+" was free, so the page is loaded there.":"No free frame, so LRU evicts page "+evicted+" from frame "+frame+" (and drops it from the TLB and page table).");
        c=T_TLB+T_MEM+T_FAULT+T_MEM;
      }
      // insert into TLB
      var slot=-1;for(i=0;i<nT;i++)if(!tlb[i]){slot=i;break}
      if(slot<0){slot=0;for(i=1;i<nT;i++){var ki=pol==="LRU"?"used":"loaded";if(tlb[i][ki]<tlb[slot][ki])slot=i}}
      var ev=tlb[slot];
      tlb[slot]={page:page,frame:frame,used:++seq,loaded:seq};tlbSlot=slot;
      if(ev&&ev.page!==page)note+=" TLB entry for page "+ev.page+" was replaced ("+pol+").";
    }
    frames[frame].last=t;
    cost+=c;
    steps.push({addr:a,page:page,off:off,offBits:offBits,frame:frame,phys:frame*ps+off,outcome:outcome,note:note,
      tlb:tlb.map(function(x){return x?{page:x.page,frame:x.frame}:null}),tlbSlot:tlbSlot,
      frames:frames.map(function(x){return x.page}),
      pt:Object.keys(seen).map(Number).sort(function(a,b){return a-b}).map(function(p){return {page:p,frame:pt[p]===undefined?null:pt[p]}}),
      counts:{tlb:tTlb,miss:tMem,fault:tFault},cost:cost,nF:nF});
  });
  return steps;
}
function cfgP(){return {pageSize:parseInt($("psize").value,10),frames:parseInt($("pframes").value,10),tlb:parseInt($("ptlb").value,10),policy:$("ppol").value}}
function renderP(){
  var k=P.cur,total=P.steps.length,s=k?P.steps[k-1]:null;
  var c=s?s.counts:{tlb:0,miss:0,fault:0};
  $("pTlb").textContent=c.tlb;$("pMiss").textContent=c.miss+c.fault;$("pFault").textContent=c.fault;
  $("pRatio").textContent=k?Math.round(c.tlb/k*100)+"%":"0%";
  $("pEat").textContent=k?fmtNs(s.cost/k):"–";$("pStep").textContent=k+"/"+total;
  $("pnote").textContent=s?s.note:"Press Step or Play. Each virtual address splits into a page number (looked up in the TLB, then the page table) and an offset (copied unchanged).";
  $("p-prev").disabled=k===0;$("p-reset").disabled=k===0;$("p-next").disabled=k===total;$("p-end").disabled=k===total;
  $("p-play").textContent=P.timer?"Pause":(k===total?"Replay":"Play");
  // bits
  var b=$("pbits");b.textContent="";
  if(s){
    var cfg=P.cfg,pb=ADDR_BITS-s.offBits,fb=Math.max(1,Math.ceil(Math.log2(cfg.frames)));
    var seg=function(cls,bits,label){var d=el("div","seg2");d.appendChild(el("span","b "+cls,bits));d.appendChild(el("small","",label));return d};
    var lead=el("div","seg2");lead.appendChild(el("small","","virtual "+hex(s.addr,4)));
    var vr=el("div","bits");
    vr.appendChild(seg("pg",bin(s.page,pb),"page "+s.page+" ("+pb+" bits)"));
    vr.appendChild(seg("of",bin(s.off,s.offBits),"offset "+s.off+" ("+s.offBits+" bits)"));
    lead.insertBefore(vr,lead.firstChild);b.appendChild(lead);
    b.appendChild(el("span","arrow","→"));
    var pill=el("span","pill "+(s.outcome==="tlb"?"hit":s.outcome==="miss"?"miss":"fault"),s.outcome==="tlb"?"TLB HIT":s.outcome==="miss"?"TLB MISS":"PAGE FAULT");
    var mid=el("div","seg2");mid.style.alignSelf="center";mid.appendChild(pill);b.appendChild(mid);
    b.appendChild(el("span","arrow","→"));
    var lead2=el("div","seg2");lead2.appendChild(el("small","","physical "+hex(s.phys,4)));
    var pr=el("div","bits");
    pr.appendChild(seg("fr",bin(s.frame,fb),"frame "+s.frame));
    pr.appendChild(seg("of",bin(s.off,s.offBits),"offset "+s.off));
    lead2.insertBefore(pr,lead2.firstChild);b.appendChild(lead2);
  }
  // tables
  function table(id,head,rows){
    var t=$(id);t.textContent="";var tr=el("tr");head.forEach(function(h){tr.appendChild(el("th","",h))});
    var th=el("thead");th.appendChild(tr);t.appendChild(th);var tb=el("tbody");
    rows.forEach(function(r){var row=el("tr",r.cls||"");r.cells.forEach(function(x){row.appendChild(el("td","",x))});tb.appendChild(row)});t.appendChild(tb);
  }
  var nT=P.cfg.tlb,nF=P.cfg.frames,rowsT=[],rowsF=[],rowsP=[],i;
  for(i=0;i<nT;i++){var e=s?s.tlb[i]:null;rowsT.push({cls:s&&s.tlbSlot===i?"touch":"",cells:[String(i),e?String(e.page):"—",e?String(e.frame):"—"]})}
  for(i=0;i<nF;i++){var pg=s?s.frames[i]:null;rowsF.push({cls:s&&s.frame===i?"touch":"",cells:[String(i),pg===null?"free":"page "+pg]})}
  if(s)s.pt.forEach(function(e){rowsP.push({cls:e.page===s.page?"touch":(e.frame===null?"inv":""),cells:[String(e.page),e.frame===null?"0":"1",e.frame===null?"—":String(e.frame)]})});
  if(!rowsP.length)rowsP.push({cells:["—","—","—"]});
  table("ptlbT",["Slot","Page","Frame"],rowsT);
  table("pptT",["Page","Valid","Frame"],rowsP);
  table("pfrT",["Frame","Holds"],rowsF);
  // log
  var rowsL=[];
  P.steps.slice(0,k).forEach(function(x,j){rowsL.push({cls:j===k-1?"touch":"",cells:[String(j+1),hex(x.addr,4),String(x.page),String(x.off),x.outcome==="tlb"?"TLB hit":x.outcome==="miss"?"TLB miss":"Page fault",hex(x.phys,4)]})});
  table("plog",["#","Virtual","Page","Offset","Result","Physical"],rowsL);
  var lw=$("plog").parentNode;lw.scrollTop=lw.scrollHeight;
}
function runP(){
  stopP();
  var p=parseAddrs($("addrs").value),inp=$("addrs");
  P.cfg=cfgP();
  if(p.error){$("perr").textContent=p.error;inp.setAttribute("aria-invalid","true");return}
  $("perr").textContent="";inp.removeAttribute("aria-invalid");
  P.steps=simulatePaging(p.addrs,P.cfg);P.cur=0;renderP();
}
function goP(k){P.cur=Math.max(0,Math.min(P.steps.length,k));renderP()}
function stopP(){if(P.timer){clearInterval(P.timer);P.timer=null}}
function playP(){
  if(P.timer){stopP();renderP();return}
  if(P.cur===P.steps.length)P.cur=0;
  P.timer=setInterval(function(){
    if(P.cur>=P.steps.length){stopP();renderP();return}
    goP(P.cur+1);if(P.cur>=P.steps.length)stopP();renderP();
  },900);
  goP(P.cur+1);
}
fillSelect($("pframes"),2,8,"frame");fillSelect($("ptlb"),1,8,"entr");
Array.prototype.forEach.call($("ptlb").options,function(o){o.textContent=o.value+(o.value==="1"?" entry":" entries")});
$("pframes").value="4";$("ptlb").value="2";
["psize","pframes","ptlb","ppol"].forEach(function(id){$(id).addEventListener("change",runP)});
$("addrs").addEventListener("input",runP);
$("p-next").addEventListener("click",function(){stopP();goP(P.cur+1)});
$("p-prev").addEventListener("click",function(){stopP();goP(P.cur-1)});
$("p-reset").addEventListener("click",function(){stopP();goP(0)});
$("p-end").addEventListener("click",function(){stopP();goP(P.steps.length)});
$("p-play").addEventListener("click",playP);
$("preset").addEventListener("click",function(){$("addrs").value="0x0A3C 0x1F00 0x0A10 0x2B44 0x0A3C 0x3C01 0x1F20 0x4000 0x0A99 0x2B50 0x0A00 0x4010";runP()});
$("prand").addEventListener("click",function(){
  var pages=[],a=[],ps=parseInt($("psize").value,10),np=ADDR_BITS-Math.log2(ps),i;
  for(i=0;i<6;i++)pages.push(Math.floor(Math.random()*Math.pow(2,np)));
  for(i=0;i<16;i++){var pg=pages[Math.random()<.6?Math.floor(Math.random()*3):Math.floor(Math.random()*6)];a.push(hex(pg*ps+Math.floor(Math.random()*ps),4))}
  $("addrs").value=a.join(" ");runP();
});

MM.register("paging",{
  init:function(){runP();goP(Math.min(5,P.steps.length))},
  stop:function(){stopP();renderP()},
  step:function(d){stopP();goP(P.cur+d)}
});
})();
