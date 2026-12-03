(function(){
"use strict";
var $=MM.$,el=MM.el,svg=MM.svg,fillSelect=MM.fillSelect;

/* =================================================================
   1. PAGE REPLACEMENT
   ================================================================= */
var ALGOS=[["FIFO","FIFO"],["LRU","LRU"],["MRU","MRU"],["LFU","LFU"],["SC","Second chance"],["CLK","Clock"],["OPT","Optimal"]];
var MAXF=7,MAXLEN=40;
var R={algo:"FIFO",frames:3,refs:[],steps:[],cur:0,timer:null};

function pickVictim(algo,frames,loadedAt,lastUsed,count,bits,hand){
  var n=frames.length,i,best=0;
  if(frames.indexOf(null)>=0||algo==="OPT")return null;
  if(algo==="FIFO"){for(i=1;i<n;i++)if(loadedAt[i]<loadedAt[best])best=i;return best}
  if(algo==="LRU"){for(i=1;i<n;i++)if(lastUsed[i]<lastUsed[best])best=i;return best}
  if(algo==="MRU"){for(i=1;i<n;i++)if(lastUsed[i]>lastUsed[best])best=i;return best}
  if(algo==="LFU"){for(i=1;i<n;i++)if(count[i]<count[best]||(count[i]===count[best]&&loadedAt[i]<loadedAt[best]))best=i;return best}
  if(algo==="SC"){
    var order=frames.map(function(_,idx){return idx}).sort(function(a,b){return loadedAt[a]-loadedAt[b]});
    for(i=0;i<order.length;i++)if(bits[order[i]]===0)return order[i];
    return order[0];
  }
  if(algo==="CLK"){
    for(i=0;i<n;i++){var idx=(hand+i)%n;if(bits[idx]===0)return idx}
    return hand;
  }
  return null;
}

function simulate(algo,refs,n){
  var frames=[],loadedAt=[],lastUsed=[],bits=[],count=[],i,seq=0,hand=0,faults=0,steps=[];
  for(i=0;i<n;i++){frames.push(null);loadedAt.push(0);lastUsed.push(0);bits.push(0);count.push(0)}
  refs.forEach(function(p,t){
    var idx=frames.indexOf(p),fault=idx<0,evicted=null,slot=idx,why="";
    if(!fault){
      lastUsed[idx]=t;count[idx]++;bits[idx]=1;
      why="Page "+p+" is already in frame "+(idx+1)+".";
    }else{
      faults++;
      var empty=frames.indexOf(null);
      if(algo==="CLK"){
        var spins=0;
        while(frames[hand]!==null&&bits[hand]===1){bits[hand]=0;hand=(hand+1)%n;spins++}
        slot=hand;
        if(frames[slot]!==null){evicted=frames[slot];why="The hand cleared "+spins+" reference bit"+(spins===1?"":"s")+" and stopped at frame "+(slot+1)+" (bit 0), evicting page "+evicted+"."}
        else why="Free frame "+(slot+1)+" is available.";
        hand=(slot+1)%n;
      }else if(empty>=0){
        slot=empty;why="Free frame "+(slot+1)+" is available.";
      }else{
        var best=0;
        if(algo==="FIFO"){for(i=1;i<n;i++)if(loadedAt[i]<loadedAt[best])best=i;why="FIFO evicts the oldest resident page, "+frames[best]+" (frame "+(best+1)+")."}
        else if(algo==="LRU"){for(i=1;i<n;i++)if(lastUsed[i]<lastUsed[best])best=i;why="LRU evicts page "+frames[best]+", last used at reference "+(lastUsed[best]+1)+"."}
        else if(algo==="MRU"){for(i=1;i<n;i++)if(lastUsed[i]>lastUsed[best])best=i;why="MRU evicts page "+frames[best]+", the most recently used (reference "+(lastUsed[best]+1)+")."}
        else if(algo==="LFU"){for(i=1;i<n;i++)if(count[i]<count[best]||(count[i]===count[best]&&loadedAt[i]<loadedAt[best]))best=i;why="LFU evicts page "+frames[best]+", used only "+count[best]+" time"+(count[best]===1?"":"s")+" (ties go to the older page)."}
        else if(algo==="SC"){
          var chances=0;
          for(;;){
            var o=0;for(i=1;i<n;i++)if(loadedAt[i]<loadedAt[o])o=i;
            if(bits[o]===1){bits[o]=0;loadedAt[o]=++seq;chances++}else{best=o;break}
          }
          why=(chances?"Gave "+chances+" page"+(chances===1?"":"s")+" a second chance (bit cleared, moved to back of queue), then ":"")+"evicted page "+frames[best]+" (oldest, bit 0).";
        }else{
          var far=-1;
          for(i=0;i<n;i++){
            var nx=refs.indexOf(frames[i],t+1);
            if(nx<0){best=i;far=Infinity;break}
            if(nx>far){far=nx;best=i}
          }
          why=far===Infinity?"Optimal evicts page "+frames[best]+", which is never used again.":"Optimal evicts page "+frames[best]+", whose next use (reference "+(far+1)+") is furthest away.";
        }
        slot=best;evicted=frames[slot];
      }
      frames[slot]=p;loadedAt[slot]=++seq;lastUsed[slot]=t;count[slot]=1;bits[slot]=1;
    }
    var meta=frames.map(function(pg,f){
      if(pg===null)return "";
      if(algo==="FIFO")return "in #"+loadedAt[f];
      if(algo==="LRU"||algo==="MRU")return "used @"+(lastUsed[f]+1);
      if(algo==="LFU")return "uses ×"+count[f];
      if(algo==="SC"||algo==="CLK")return "bit "+bits[f];
      var nx=refs.indexOf(pg,t+1);return nx<0?"never again":"next @"+(nx+1);
    });
    var nextVic=pickVictim(algo,frames,loadedAt,lastUsed,count,bits,hand);
    steps.push({ref:p,frames:frames.slice(),bits:bits.slice(),meta:meta,hand:hand,fault:fault,slot:slot,evicted:evicted,why:why,faults:faults,nextVictim:nextVic});
  });
  return steps;
}

function parseRefs(text){
  var parts=text.split(/[\s,;]+/).filter(Boolean);
  if(!parts.length)return {error:"Enter at least one page number."};
  if(parts.length>MAXLEN)return {error:"Use at most "+MAXLEN+" references."};
  var out=[];
  for(var i=0;i<parts.length;i++){
    if(!/^\d{1,2}$/.test(parts[i]))return {error:"\""+parts[i].slice(0,12)+"\" is not a page number. Use whole numbers from 0 to 99."};
    out.push(parseInt(parts[i],10));
  }
  return {refs:out};
}
function algoName(k){for(var i=0;i<ALGOS.length;i++)if(ALGOS[i][0]===k)return ALGOS[i][1];return k}
function describe(a){
  return {FIFO:"FIFO evicts the page that has been resident longest.",
    LRU:"LRU evicts the page unused for the longest time.",
    MRU:"MRU evicts the page used most recently. It is the opposite of LRU and does well on looping scans larger than memory.",
    LFU:"LFU evicts the page used the fewest times since it was loaded.",
    SC:"Second chance is FIFO plus a reference bit: a page that was used since it was queued gets one more trip through the queue.",
    CLK:"Clock is second chance on a circular list: a hand sweeps the frames, clearing reference bits until it finds bit 0.",
    OPT:"Optimal evicts the page whose next use is furthest away. It needs the whole string in advance, so it is a benchmark, not a real policy."}[a];
}

function renderMem(){
  var m=$("mem");m.textContent="";
  var k=R.cur,s=k?R.steps[k-1]:null,n=R.frames;
  var req=el("div","req");req.appendChild(el("span","","request"));req.appendChild(el("b","",s?String(s.ref):"–"));m.appendChild(req);
  for(var f=0;f<n;f++){
    var v=s?s.frames[f]:null;
    var isVic=s&&s.nextVictim===f;
    var cls="frame"+(v===null?" empty":"");
    if(s&&s.slot===f)cls+=s.fault?" fault":" hit";
    else if(isVic)cls+=" victim";
    var b=el("div",cls);
    if(s&&R.algo==="CLK"&&s.hand===f)b.appendChild(el("div","hand","▼ hand"));
    b.appendChild(el("div","k","Frame "+(f+1)));
    b.appendChild(el("div","p",v===null?"·":String(v)));
    b.appendChild(el("div","m",s?s.meta[f]:""));
    if(isVic)b.appendChild(el("div","victim-tag","next victim"));
    m.appendChild(b);
  }
  if(s&&s.evicted!==null){var e=el("div","evict");e.appendChild(document.createTextNode("evicted "));e.appendChild(el("s","",String(s.evicted)));m.appendChild(e)}
}

function renderTimeline(){
  var t=$("tl");t.textContent="";
  var n=R.frames,bit=R.algo==="SC"||R.algo==="CLK",shown=R.cur;
  $("bitLegend").classList.toggle("hidden",!bit);
  function bindJump(td,stepIdx){
    td.title="Jump to step "+(stepIdx+1);
    td.addEventListener("click",function(){stopR();goR(stepIdx+1)});
  }
  var r=el("tr");r.appendChild(el("th","","Reference"));
  R.steps.forEach(function(s,i){
    var td=el("td","ref"+(i===shown-1?" cur":"")+(i>=shown?" future":""),String(s.ref));
    bindJump(td,i);r.appendChild(td);
  });
  t.appendChild(r);
  for(var f=0;f<n;f++){
    var row=el("tr");row.appendChild(el("th","","Frame "+(f+1)));
    R.steps.forEach(function(s,i){
      var v=s.frames[f],cls="";
      if(i>=shown)cls="future";else if(s.fault&&s.slot===f)cls="new";
      if(i===shown-1)cls+=" cur";
      var c=el("td",cls.trim(),i>=shown?"":(v===null?"·":String(v)));
      if(bit&&v!==null&&i<shown)c.appendChild(el("sup","",String(s.bits[f])));
      bindJump(c,i);
      row.appendChild(c);
    });
    t.appendChild(row);
  }
  var rr=el("tr");rr.appendChild(el("th","","Result"));
  R.steps.forEach(function(s,i){
    var td=i<shown?el("td","res "+(s.fault?"fault":"hit"),s.fault?"FAULT":"HIT"):el("td","res future","");
    bindJump(td,i);rr.appendChild(td);
  });
  t.appendChild(rr);
  var cur=t.querySelector("td.ref.cur"),sc=t.parentNode;
  if(cur){var off=cur.offsetLeft-sc.clientWidth+80;if(off>sc.scrollLeft)sc.scrollLeft=off;if(cur.offsetLeft<sc.scrollLeft+110)sc.scrollLeft=Math.max(0,cur.offsetLeft-110)}
}

function renderStats(){
  var total=R.steps.length,k=R.cur;
  var faults=k?R.steps[k-1].faults:0,hits=k-faults;
  $("sFault").textContent=faults;$("sHit").textContent=hits;
  $("sRatio").textContent=k?Math.round(hits/k*100)+"%":"0%";
  $("sStep").textContent=k+"/"+total;
  var note=$("note");
  if(!k)note.textContent="Press Step or Play to start. "+describe(R.algo);
  else{var s=R.steps[k-1];note.textContent=s.fault?"Page "+s.ref+" is not in memory (fault). "+s.why:"Hit. "+s.why}
  $("prev").disabled=k===0;$("reset").disabled=k===0;
  $("next").disabled=k===total;$("end").disabled=k===total;
  $("play").textContent=R.timer?"Pause":(k===total?"Replay":"Play");
}

function renderChart(){
  var c=$("chart");c.textContent="";
  var W=680,H=210,L=34,Rr=108,T=12,B=26,pw=W-L-Rr,ph=H-T-B,N=R.refs.length;
  var series=ALGOS.map(function(a){var s=simulate(a[0],R.refs,R.frames);return {k:a[0],pts:s.map(function(x){return x.faults})}});
  var ymax=1;series.forEach(function(s){ymax=Math.max(ymax,s.pts[N-1])});
  var X=function(i){return L+(N?i/N:0)*pw},Y=function(v){return T+ph-(v/ymax)*ph};
  var ystep=ymax<=6?1:ymax<=14?2:ymax<=30?5:10;
  for(var v=0;v<=ymax;v+=ystep){
    c.appendChild(svg("line",{x1:L,x2:L+pw,y1:Y(v),y2:Y(v),stroke:"var(--line)","stroke-width":1}));
    var tx=svg("text",{x:L-6,y:Y(v)+3,"text-anchor":"end"});tx.textContent=v;c.appendChild(tx);
  }
  var xs=N<=20?1:N<=30?2:5;
  for(var i=0;i<=N;i+=xs){if(i===0)continue;var t2=svg("text",{x:X(i),y:H-8,"text-anchor":"middle"});t2.textContent=i;c.appendChild(t2)}
  function path(s){var d="M"+X(0)+" "+Y(0);s.pts.forEach(function(p,i){d+=" L"+X(i+1)+" "+Y(p)});return d}
  var order=series.filter(function(s){return s.k!==R.algo&&s.k!=="OPT"}).concat(series.filter(function(s){return s.k==="OPT"&&R.algo!=="OPT"}),series.filter(function(s){return s.k===R.algo}));
  order.forEach(function(s){
    var sel=s.k===R.algo,opt=s.k==="OPT";
    var p=svg("path",{d:path(s),fill:"none","stroke-linejoin":"round",
      stroke:sel?"var(--accent)":opt?"var(--hit)":"var(--grey-line)","stroke-width":sel?3:opt?2:1.5});
    if(opt&&!sel)p.setAttribute("stroke-dasharray","5 4");
    var ti=svg("title",{});ti.textContent=algoName(s.k)+": "+s.pts[N-1]+" faults";p.appendChild(ti);
    c.appendChild(p);
    if(sel||opt){
      var optPts=series.filter(function(q){return q.k==="OPT"})[0].pts[N-1];
      var lb=svg("text",{x:X(N)+6,y:Y(s.pts[N-1])+(sel&&R.algo!=="OPT"&&s.pts[N-1]===optPts?-6:3),
        fill:sel?"var(--accent)":"var(--hit)"});
      lb.style.fill=sel?"var(--accent)":"var(--hit)";lb.textContent=algoName(s.k)+" "+s.pts[N-1];c.appendChild(lb);
    }
  });
  if(R.cur>0){
    var cs=series.filter(function(s){return s.k===R.algo})[0];
    c.appendChild(svg("line",{x1:X(R.cur),x2:X(R.cur),y1:T,y2:T+ph,stroke:"var(--accent)","stroke-width":1,"stroke-dasharray":"2 3"}));
    c.appendChild(svg("circle",{cx:X(R.cur),cy:Y(cs.pts[R.cur-1]),r:5,fill:"var(--accent)",stroke:"var(--surface)","stroke-width":2}));
  }
  c.onclick=function(ev){
    var rect=c.getBoundingClientRect();
    if(!rect.width||!N)return;
    var sx=(ev.clientX-rect.left)/rect.width*W;
    var step=Math.round((sx-L)/pw*N);
    if(step>=0&&step<=N){stopR();goR(step)}
  };
}

function renderSweep(){
  var t=$("sweep");t.textContent="";
  var head=el("tr");head.appendChild(el("th","","Algorithm"));
  for(var f=1;f<=MAXF;f++)head.appendChild(el("th","",f+(f===1?" frame":" frames")));
  var thead=el("thead");thead.appendChild(head);t.appendChild(thead);
  var grid=ALGOS.map(function(a){var row=[];for(var f=1;f<=MAXF;f++){var s=simulate(a[0],R.refs,f);row.push(s[s.length-1].faults)}return row});
  var anomalies=[];
  var tb=el("tbody");
  ALGOS.forEach(function(a,ai){
    var tr=el("tr");tr.appendChild(el("td","",a[1]));
    for(var f=1;f<=MAXF;f++){
      var v=grid[ai][f-1],cls=["clickable"];
      if(a[0]===R.algo&&f===R.frames)cls.push("sel");
      if(v===Math.min.apply(null,grid.map(function(r){return r[f-1]})))cls.push("best");
      if(f>1&&v>grid[ai][f-2]){
        cls.push("bad");
        anomalies.push(a[1]+" ("+(f-1)+"→"+f+" frames: "+grid[ai][f-2]+"→"+v+" faults)");
      }
      var td=el("td",cls.join(" "),String(v));
      td.title="Switch to "+a[1]+" with "+f+" frame"+(f===1?"":"s");
      (function(algoKey,framesCount){
        td.addEventListener("click",function(){setAlgo(algoKey);setFrames(framesCount)});
      })(a[0],f);
      tr.appendChild(td);
    }
    tb.appendChild(tr);
  });
  t.appendChild(tb);
  var banner=$("belady-banner");
  if(anomalies.length){
    banner.classList.remove("hidden");
    banner.textContent="Belady's anomaly detected on this string: "+anomalies.join(" · ");
  }else{
    banner.classList.add("hidden");
  }
}

function renderR(){renderMem();renderTimeline();renderStats();renderChart()}
function runR(keep){
  stopR();
  R.steps=simulate(R.algo,R.refs,R.frames);
  R.cur=keep?Math.min(R.cur,R.steps.length):0;
  renderR();renderSweep();
}
function setRefs(text){
  var p=parseRefs(text),inp=$("refs");
  if(p.error){$("rerr").textContent=p.error;inp.setAttribute("aria-invalid","true");return false}
  $("rerr").textContent="";inp.removeAttribute("aria-invalid");
  R.refs=p.refs;runR(false);return true;
}
function setAlgo(a){
  R.algo=a;
  Array.prototype.forEach.call($("algos").children,function(b){b.setAttribute("aria-pressed",b.dataset.a===a?"true":"false")});
  if(R.refs.length)runR(true);
}
function setFrames(n){R.frames=n;$("frames").value=String(n);if(R.refs.length)runR(true)}
function goR(k){R.cur=Math.max(0,Math.min(R.steps.length,k));renderR()}
function stopR(){if(R.timer){clearInterval(R.timer);R.timer=null}}
function playR(){
  if(R.timer){stopR();renderStats();return}
  if(R.cur===R.steps.length)R.cur=0;
  var ms=MM.speedMs("speed");
  R.timer=setInterval(function(){
    if(R.cur>=R.steps.length){stopR();renderStats();return}
    goR(R.cur+1);if(R.cur>=R.steps.length)stopR();renderStats();
  },ms);
  goR(R.cur+1);
}

fillSelect($("frames"),1,MAXF,"frame");
ALGOS.forEach(function(a){
  var b=el("button","",a[1]);b.type="button";b.dataset.a=a[0];b.setAttribute("aria-pressed","false");
  b.addEventListener("click",function(){setAlgo(a[0])});$("algos").appendChild(b);
});
$("frames").addEventListener("change",function(){setFrames(parseInt(this.value,10))});
$("refs").addEventListener("input",function(){setRefs(this.value)});
$("next").addEventListener("click",function(){stopR();goR(R.cur+1)});
$("prev").addEventListener("click",function(){stopR();goR(R.cur-1)});
$("reset").addEventListener("click",function(){stopR();goR(0)});
$("end").addEventListener("click",function(){stopR();goR(R.steps.length)});
$("play").addEventListener("click",playR);
$("speed").addEventListener("input",function(){if(R.timer){stopR();playR()}});
$("rand").addEventListener("click",function(){
  var len=16+Math.floor(Math.random()*9),pool=4+Math.floor(Math.random()*5),a=[];
  for(var i=0;i<len;i++)a.push(i>2&&Math.random()<.45?a[i-1-Math.floor(Math.random()*3)]:Math.floor(Math.random()*pool));
  $("refs").value=a.join(" ");setRefs($("refs").value);
});
$("belady").addEventListener("click",function(){$("refs").value="1 2 3 4 1 2 5 1 2 3 4 5";setRefs($("refs").value);setFrames(3);setAlgo("FIFO")});
$("classic").addEventListener("click",function(){$("refs").value="7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1";setRefs($("refs").value)});
$("loop").addEventListener("click",function(){$("refs").value="1 2 3 4 1 2 3 4 1 2 3 4 1 2 3 4";setRefs($("refs").value);setFrames(3);setAlgo("MRU")});

MM.register("replacement",{
  init:function(){$("frames").value="3";setRefs($("refs").value);setAlgo("FIFO");goR(Math.min(6,R.steps.length))},
  stop:function(){stopR();renderStats()},
  step:function(d){stopR();goR(R.cur+d)},
  togglePlay:playR
});
})();
