(function(){
/* 總覽：錢荒、共識崩塌、借錢成本、博弈態疊在同一條時間軸。
   顏色分工：背景色帶只給博弈態（三組）；錢荒用柱色、兩個指數用線色分區，彼此不共用背景，避免撞色。 */
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const C={red:"#e30613",blue:"#0b5fd6",green:"#00875a",amber:"#d69600",ink:"#0f1114",mute:"#5c6570"};
const BC=["#00875a","#946000","#c2410c","#e30613"],BN=["低","中","偏高","高"];
const zone=v=>v==null?null:v<40?0:v<60?1:v<75?2:3;
const GCOL={1:C.red,2:"#946000",3:C.blue},GN={1:"臨界時刻",2:"峰值過後",3:"深水靜默"};
const PH={crunch:["錢荒",C.red],refill:["補水",C.blue],recover:["修復",C.green]},PHN=["","crunch","refill","recover"];
function fmt(v,d,sign){if(v===null||v===undefined||isNaN(v)) return "—";const s=Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});return (v<0?"−":sign&&v>0?"+":"")+s}
const md=d=>{const p=d.split("-");return `${p[0]}/${+p[1]}/${+p[2]}`};
const Q=id=>`<button type="button" class="tipq" id="${id}" aria-label="說明">?</button>`;
const pf=x=>x==null?"—":fmt(x*100,1,1)+"%";

function render(){
  const G=window.GSS,R=window.RADAR,B=window.BORROW,BH=window.BORROW_HIST,D=window.DASH,H=window.HIST;
  if(!G||!G.s){$("#errs").innerHTML='<div class="stale">資料載入失敗</div>';return}
  const stamps=[D&&D.updated,R&&R.updated,B&&B.updated].filter(Boolean).sort();
  const t=Date.parse((stamps[stamps.length-1]||"").replace(" UTC","Z").replace(" ","T"));
  $("#stamp").textContent=isNaN(t)?"—":"更新 "+new Date(t).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});

  /* 四張狀態卡 */
  const tiles=[];
  if(D){const by={};D.indicators.forEach(i=>by[i.id]=i);const p=PH[PHN[D.phase]];
    tiles.push(`<a class="card tile hov" href="../index.html" style="--tc:${p[1]}"><h3>黃金錢荒<span>${Q("t-money")}<i>→</i></span></h3><div class="v">${p[0]}期<small></small></div><div class="s">SOFR − IORB ${fmt(by.spread.value,1,1)} bp</div></a>`)}
  if(R&&R.sig){const s=R.sig,z=zone(s.score);
    tiles.push(`<a class="card tile hov" href="../consensus/index.html" style="--tc:${BC[z]}"><h3>共識崩塌<span>${Q("t-ci")}<i>→</i></span></h3><div class="v">${fmt(s.score,0)}<small>${BN[z]}</small></div><div class="s">${esc(R.phaseName)}</div></a>`)}
  if(B&&B.sig){const s=B.sig,z=zone(s.score);
    tiles.push(`<a class="card tile hov" href="../borrow/index.html" style="--tc:${BC[z]}"><h3>借錢成本<span>${Q("t-bi")}<i>→</i></span></h3><div class="v">${fmt(s.score,0)}<small>${BN[z]}</small></div><div class="s">前一日 ${fmt(s.scorePrev,0)}</div></a>`)}
  if(R&&R.gs){const on=R.gs.groups.find(x=>x.on);
    tiles.push(`<a class="card tile hov" href="../consensus/index.html#gs" style="--tc:${on?GCOL[on.k]:C.ink}"><h3>博弈態<i>→</i></h3><div class="gsd">${R.gs.groups.map(x=>{const cs=x.conds.filter(c=>c.ok!==null),ok=cs.filter(c=>c.ok).length;
      return `<span style="color:${x.on?GCOL[x.k]:""}"><b style="color:${x.on?GCOL[x.k]:ok?C.ink:"var(--dim)"}">${ok}<small>/${cs.length}</small></b>${esc(x.name)}${Q("t-gs"+x.k)}</span>`}).join("")}</div></a>`)}
  $("#tiles").innerHTML=tiles.join("");
  if(window.TIP){const b=id=>document.getElementById(id);
    if(D&&H) TIP.bind(b("t-money"),TIP.money(PHN[D.phase],H.rule,H.episodes));
    if(R&&R.cal) TIP.bind(b("t-ci"),TIP.zone("consensus",R.cal.bins,R.cal.base,zone(R.sig.score),R.sig.score));
    if(B&&B.cal) TIP.bind(b("t-bi"),TIP.zone("borrow",B.cal.bins,B.cal.base,zone(B.sig.score),B.sig.score));
    if(R&&R.gs) R.gs.groups.forEach(x=>TIP.bind(b("t-gs"+x.k),TIP.gs(x.k,x.bt,R.gs.base,"S&P 500")))}

  /* 對齊到博弈態交易日 */
  const S=G.s,N=S.length,dates=S.map(r=>r[0]),idx=new Map(dates.map((d,i)=>[d,i]));
  const alignMap=arr=>{const m=new Map(arr);return dates.map(d=>m.has(d)?m.get(d):null)};
  const ci=G.ci||new Array(N).fill(null);
  const bi=BH&&BH.score?alignMap(BH.score):new Array(N).fill(null);
  const sp=H&&H.spread?alignMap(H.spread):new Array(N).fill(null);
  const AS={spx:{name:"S&P 500",short:"S&P 500",o:S.map(r=>r[3]==null?[r[1],r[1],r[1],r[1]]:[r[3],r[4],r[5],r[1]])}};
  if(G.nq) AS.nq={name:"納斯達克 100",short:"納指 100",o:G.nq};
  if(G.gc) AS.gc={name:"黃金期貨",short:"黃金",o:G.gc};
  for(const k in AS){let last=null;AS[k].c=AS[k].o.map(x=>{if(x) last=x[3];return last})}
  let asset="spx";

  /* 博弈態觸發後 21 日（背景色帶）；錢荒階段（錢荒窗格頂端色條） */
  const on={1:[],2:[],3:[]};
  S.forEach((r,i)=>{for(const k of [1,2,3]){const b=1<<(k-1);if((r[2]&b)&&!(i&&(S[i-1][2]&b))) on[k].push(i)}});
  const wins=[];[1,2,3].forEach(k=>on[k].forEach(i=>wins.push({k,i,j:Math.min(i+21,N-1)})));
  const spans=[];[1,2,3].forEach(k=>{let cur=null;wins.filter(w=>w.k===k).forEach(w=>{if(cur&&w.i<=cur.j) cur.j=Math.max(cur.j,w.j);else{cur&&spans.push(cur);cur={k,i:w.i,j:w.j}}});cur&&spans.push(cur)});
  spans.forEach(x=>{x.from=dates[x.i];x.to=dates[x.j]});
  const phases=(H&&H.bands||[]).map(b=>({...b,c:PH[b.phase]?PH[b.phase][1]:C.mute}));
  const phaseAt=d=>{const b=phases.find(b=>d>=b.from&&d<=b.to);return b?b.phase:null};
  class Bands{
    constructor(opt){this.o=opt}
    attached(p){this.chart=p.chart;this.req=p.requestUpdate}
    detached(){}updateAllViews(){}
    paneViews(){const self=this;return[{zOrder:()=>"bottom",renderer:()=>({draw:t=>self.draw(t),drawBackground:()=>{}})}]}
    draw(target){
      const ts=this.chart.timeScale();
      target.useBitmapCoordinateSpace(({context:ctx,bitmapSize:bs,horizontalPixelRatio:hr,verticalPixelRatio:vr})=>{
        const X=d=>ts.timeToCoordinate(d);
        spans.forEach(w=>{const x0=X(w.from),x1=X(w.to);if(x0===null||x1===null) return;
          const a=Math.round(x0*hr),wd=Math.max(2*hr,Math.round(x1*hr)-a);
          ctx.fillStyle=GCOL[w.k]+"1a";ctx.fillRect(a,0,wd,bs.height);
          if(this.o.strip){ctx.fillStyle=GCOL[w.k]+"99";ctx.fillRect(a,bs.height-4*vr,wd,4*vr)}});
        if(this.o.phase) phases.forEach(b=>{let x0=X(b.from),x1=X(b.to);
          if(x0===null&&x1===null) return;if(x0===null) x0=0;if(x1===null) x1=bs.width/hr;
          const a=Math.round(x0*hr),wd=Math.max(2*hr,Math.round(x1*hr)-a);ctx.fillStyle=b.c;ctx.fillRect(a,0,wd,5*vr)});
      });
    }
  }

  const el=$("#ovtv"),mob=el.clientWidth<560;
  const PANES=[
    {id:"sp",name:"錢荒 SOFR − IORB",dg:1,unit:" bp",lines:[0,5]},
    {id:"ci",name:"共識崩塌指數",dg:0,lines:[40,60,75]},
    {id:"bi",name:"借錢成本指數",dg:0,lines:[40,60,75]},
  ];
  el.innerHTML=`<div class="gp k" id="gp-k"></div>`+PANES.map(p=>`<div class="gp" id="gp-${p.id}"><div class="pl" id="pl-${p.id}"></div></div>`).join("");
  const base=(last,logo)=>({autoSize:true,
    layout:{background:{type:"solid",color:"transparent"},textColor:C.mute,fontFamily:"Archivo, Noto Sans TC, sans-serif",fontSize:12,attributionLogo:!!logo},
    grid:{vertLines:{color:"rgba(15,17,20,.04)"},horzLines:{color:"rgba(15,17,20,.045)"}},
    rightPriceScale:{borderColor:"rgba(15,17,20,.2)",minimumWidth:72,scaleMargins:{top:.16,bottom:.08}},
    timeScale:{visible:last,borderColor:"rgba(15,17,20,.2)",rightOffset:4,minBarSpacing:.05},
    crosshair:{mode:0,vertLine:{color:"rgba(15,17,20,.45)",style:2,labelBackgroundColor:"#0f1114",labelVisible:last},horzLine:{color:"rgba(15,17,20,.3)",style:2,labelBackgroundColor:"#0f1114"}},
    handleScale:{axisPressedMouseMove:{time:true,price:false}},localization:{locale:"zh-TW",dateFormat:"yyyy/MM/dd"}});
  const LW=window.LightweightCharts;
  const kc=LW.createChart($("#gp-k"),{...base(false,true),rightPriceScale:{mode:1,borderColor:"rgba(15,17,20,.2)",minimumWidth:72,scaleMargins:{top:.08,bottom:.06}}});
  const cs=kc.addCandlestickSeries({upColor:"#fff",borderUpColor:C.ink,wickUpColor:C.ink,downColor:C.ink,borderDownColor:C.ink,wickDownColor:C.ink,priceLineColor:"rgba(15,17,20,.5)",priceLineStyle:2,priceFormat:{type:"price",precision:0,minMove:1}});
  const candles=k=>AS[k].o.map((x,i)=>x?{time:dates[i],open:x[0],high:x[1],low:x[2],close:x[3]}:{time:dates[i]});
  cs.setData(candles(asset));
  const bands=[new Bands({})];cs.attachPrimitive(bands[0]);
  cs.setMarkers(wins.sort((a,b)=>a.i-b.i).map(w=>({time:dates[w.i],position:"aboveBar",color:GCOL[w.k],shape:"arrowDown",size:.7})));
  const charts=[kc],sers=[cs],vals=[i=>AS[asset].c[i]];
  PANES.forEach((p,n)=>{
    const ch=LW.createChart($("#gp-"+p.id),base(n===PANES.length-1));
    let se;
    if(p.id==="sp"){
      se=ch.addHistogramSeries({priceLineVisible:false,lastValueVisible:false,priceFormat:{type:"price",precision:0,minMove:1}});
      se.setData(dates.map((d,i)=>{const v=sp[i];return v==null?{time:d}:{time:d,value:v,color:v>5?C.red:v>0?C.amber:"rgba(15,17,20,.25)"}}));
      // 負利差（錢很鬆）最深到 −100bp 以上，會把正值壓扁；刻度下限固定 −15，數值仍照實顯示在左上
      se.applyOptions({autoscaleInfoProvider:o=>{const r=o();return r?{priceRange:{minValue:-15,maxValue:Math.max(20,r.priceRange.maxValue)}}:null}});
    }else{
      const arr=p.id==="ci"?ci:bi;
      se=ch.addLineSeries({lineWidth:2,priceLineVisible:false,lastValueVisible:false,crosshairMarkerRadius:3,priceFormat:{type:"price",precision:0,minMove:1}});
      se.setData(dates.map((d,i)=>{const v=arr[i];return v==null?{time:d}:{time:d,value:v,color:BC[zone(v)]}}));
      se.applyOptions({autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})});
    }
    p.lines.forEach(v=>se.createPriceLine({price:v,color:"rgba(15,17,20,.35)",lineWidth:1,lineStyle:2,axisLabelVisible:v!==60,title:""}));
    const b=new Bands({phase:p.id==="sp"});se.attachPrimitive(b);bands.push(b);
    p.arr=p.id==="sp"?sp:p.id==="ci"?ci:bi;
    charts.push(ch);sers.push(se);vals.push(i=>p.arr[i]);
  });

  let lock=false;
  charts.forEach(c=>c.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(lock||!r) return;lock=true;charts.forEach(o=>o!==c&&o.timeScale().setVisibleLogicalRange(r));lock=false}));
  const key=t=>typeof t==="string"?t:`${t.year}-${String(t.month).padStart(2,"0")}-${String(t.day).padStart(2,"0")}`;
  let live=true;
  const show=i=>{const A=AS[asset],c=A.c,o=A.o[i],d=dates[i],dg=(c[i]||0)>=1000?0:1;
    const w=wins.filter(w=>i>=w.i&&i<=w.j&&c[w.i]!=null).map(w=>`<span class="ph" style="background:${GCOL[w.k]}">${GN[w.k]} 第 ${i-w.i} 日 ${pf(c[i]/c[w.i]-1)}</span>`).join("");
    $("#ohlc").innerHTML=`<b>${esc(A.name)}</b><span>${md(d)}</span>${o?`<span>開 <b>${fmt(o[0],dg)}</b></span><span>高 <b>${fmt(o[1],dg)}</b></span><span>低 <b>${fmt(o[2],dg)}</b></span><span>收 <b>${fmt(o[3],2)}</b></span>`:`<span>收 <b>${fmt(c[i],2)}</b></span>`}${w}`;
    // 預設（i 為最後一天）時各序列取各自最新一筆，並註明日期
    const at=(a,raw)=>{if(!live) return [a[i],null];
      if(raw&&raw.length){const l=raw[raw.length-1];return [l[1],l[0]>dates[i]||a[i]==null?l[0]:null]}
      if(a[i]!=null) return [a[i],null];for(let j=i;j>=0;j--) if(a[j]!=null) return [a[j],dates[j]];return [null,null]};
    const tag=x=>x?`<i>${md(x).slice(5)}</i>`:"";
    const [spv,spd]=at(sp,H&&H.spread),ph=phaseAt(spd||d);
    $("#pl-sp").innerHTML=`${PANES[0].name}<b>${spv==null?"—":fmt(spv,1,1)+" bp"}</b>${tag(spd)}${ph?`<span class="z" style="background:${PH[ph][1]}">${PH[ph][0]}</span>`:""}`;
    [["ci",ci,null],["bi",bi,BH&&BH.score]].forEach(([id,a0,raw])=>{const [v,vd]=at(a0,raw),z=zone(v);$("#pl-"+id).innerHTML=`${PANES.find(p=>p.id===id).name}<b>${fmt(v,0)}</b>${tag(vd)}${z!=null?`<span class="z" style="background:${BC[z]}">${BN[z]}</span>`:""}`});
  };
  // 最後一個有值的日子（各序列更新時間不同）
  show(N-1);
  let syncing=false;
  charts.forEach(c=>c.subscribeCrosshairMove(p=>{
    if(syncing) return;syncing=true;
    if(!p||!p.time){charts.forEach(o=>o!==c&&o.clearCrosshairPosition());live=true;show(N-1)}
    else{const i=idx.get(key(p.time));if(i!==undefined){live=false;show(i);charts.forEach((o,oi)=>{if(o===c) return;const v=vals[oi](i);v==null?o.clearCrosshairPosition():o.setCrosshairPosition(v,p.time,sers[oi])})}}
    syncing=false}));

  $("#asset").innerHTML=Object.entries(AS).map(([k,a])=>`<button data-k="${k}" aria-pressed="${k===asset}">${a.short}</button>`).join("");
  $("#asset").addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.dataset.k===asset) return;asset=b.dataset.k;
    $("#asset").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));
    const r=kc.timeScale().getVisibleLogicalRange();cs.setData(candles(asset));if(r) kc.timeScale().setVisibleLogicalRange(r);show(N-1)});
  const RG=[["近 1 年",365],["近 3 年",1096],["近 8 年",2922],["全部",0]];let rg=mob?0:1;
  $("#range").innerHTML=RG.map((r,k)=>`<button data-k="${k}" aria-pressed="${k===rg}">${r[0]}</button>`).join("");
  const setRange=()=>{const n=RG[rg][1];if(!n){kc.timeScale().fitContent();return}
    const end=dates[N-1],t=new Date(end+"T00:00:00Z");t.setUTCDate(t.getUTCDate()-n);kc.timeScale().setVisibleRange({from:t.toISOString().slice(0,10),to:end})};
  setRange();
  $("#range").addEventListener("click",e=>{const b=e.target.closest("button");if(!b) return;rg=+b.dataset.k;
    $("#range").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));setRange()});

  $("#lg").innerHTML=[1,2,3].map(k=>`<span><i style="background:${GCOL[k]}2e;box-shadow:inset 0 -3px 0 ${GCOL[k]}99"></i>${GN[k]}${Q("l-gs"+k)}</span>`).join("")
    +[["crunch","錢荒",C.red],["refill","補水",C.blue],["recover","修復",C.green]].map(([k,n,c])=>`<span><i style="background:${c}"></i>${n}${Q("l-"+k)}</span>`).join("")
    +`<span class="ln">${BC.map((c,k)=>`<i style="background:${c};margin-right:2px"></i>`).join("")}低 → 高</span>`;
  if(window.TIP){const b=id=>document.getElementById(id);
    if(R&&R.gs) R.gs.groups.forEach(x=>TIP.bind(b("l-gs"+x.k),TIP.gs(x.k,x.bt,R.gs.base,"S&P 500")));
    if(H) ["crunch","refill","recover"].forEach(k=>TIP.bind(b("l-"+k),TIP.money(k,H.rule,H.episodes)))}
}
try{render()}catch(e){console.error(e);$("#errs").innerHTML='<div class="stale">頁面渲染失敗：'+esc(e.message)+'</div>'}
})();
