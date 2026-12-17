(function(){
/* 總覽：錢荒、借錢成本、去槓桿、共識崩塌、博弈態疊在同一條時間軸。
   顏色分工：背景色帶只給博弈態（三組）；錢荒用柱色、三個指數用線色分區，彼此不共用背景，避免撞色。 */
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const C={red:"#e30613",blue:"#0b5fd6",green:"#00875a",amber:"#d69600",ink:"#0f1114",mute:"#4a525c"};
const BC=["#00875a","#946000","#c2410c","#e30613"],BN=["低","中","偏高","高"];
const zone=v=>v==null?null:v<40?0:v<60?1:v<75?2:3;
const GCOL={1:C.red,2:"#5c6570",3:C.blue},GN={1:"臨界時刻",2:"峰值過後",3:"深水靜默"};
const PH={normal:["平常",C.ink],crunch:["錢荒",C.red],refill:["補水",C.blue],recover:["修復",C.green]},PHN=["normal","crunch","refill","recover"];
function fmt(v,d,sign){if(v===null||v===undefined||isNaN(v)) return "—";const s=Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});return (v<0?"−":sign&&v>0?"+":"")+s}
const md=d=>{const p=d.split("-");return `${p[0]}/${+p[1]}/${+p[2]}`};
const Q=id=>`<button type="button" class="tipq" id="${id}" aria-label="說明">?</button>`;
const pf=x=>x==null?"—":fmt(x*100,1,1)+"%";

function render(){
  const G=window.GSS,R=window.RADAR,B=window.BORROW,BH=window.BORROW_HIST,D=window.DASH,H=window.HIST,L=window.DELEVER,LH=window.DELEVER_HIST;
  if(!G||!G.s){$("#errs").innerHTML='<div class="stale">資料載入失敗</div>';return}
  const stamps=[D&&D.updated,R&&R.updated,B&&B.updated,L&&L.updated].filter(Boolean).sort();
  const t=Date.parse((stamps[stamps.length-1]||"").replace(" UTC","Z").replace(" ","T"));
  $("#stamp").textContent=isNaN(t)?"—":"更新 "+new Date(t).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});

  /* 四張狀態卡：各自標資料日期，下方是同區間的歷史結果對照平常 */
  const tiles=[],dd=d=>d?`<time>${md(d).slice(5)}${d?"":""}</time>`:"";
  const tile=(href,name,id,date,col,v,rows,stale)=>tiles.push(`<article class="card tile hov" style="--tc:${col}"><h2><a href="${href}">${name}</a>${Q(id)}${stale?'<time style="color:var(--red)">資料停更</time>':dd(date)}</h2>${v}<dl>${rows}</dl></article>`);
  const idx3=(href,name,id,date,s,cal,stale,pv)=>{const z=zone(s.score),b=cal.bins[z];
    tile(href,name,id,date,BC[z],`<div class="v">${fmt(s.score,0)}<small>${BN[z]}</small></div>`,
      `<dt>${pv||"前一日"}</dt><dd>${fmt(s.scorePrev,0)}</dd><dt>21 日內美股跌逾 10%</dt><dd>${fmt(b.d10,1)}%</dd><dt class="b">平常</dt><dd class="b">${fmt(cal.base.d10,1)}%</dd>`,stale)};
  if(D){const by={};D.indicators.forEach(i=>by[i.id]=i);const p=PH[PHN[D.phase]],V=D.live;
    tile("liquidity/index.html","黃金錢荒","t-money",by.spread.date,p[1],`<div class="v w">${p[0]}期</div>`,
      `<dt>${md(V.since).slice(5)} 起</dt><dd>第 ${V.day} 日</dd><dt>隔夜資金利差</dt><dd>${fmt(by.spread.value,1,1)} bp</dd><dt>資金面紅燈</dt><dd>${D.stress}／${D.indicators.filter(i=>i.group==="repo"||i.group==="pipe").length}</dd>`,D.stale.length)}
  if(B&&B.sig) idx3("borrow/index.html","借錢成本","t-bi",B.asof,B.sig,B.cal,B.stale.length);
  if(L&&L.sig) idx3("delever/index.html","去槓桿","t-dl",L.asof,L.sig,L.cal,L.stale.length,L.sig.monthNew?`融資 ${+L.sig.month.slice(5)} 月資料公布前`:"");
  if(R&&R.sig) idx3("consensus/index.html","共識崩塌","t-ci",R.asof,R.sig,R.cal,(R.stale||[]).length);
  $("#tiles").innerHTML=tiles.join("");

  /* 觸發中的警示：四頁彙整；已在高區就不重複列「偏高」 */
  const AL=[[D,"黃金錢荒","liquidity/index.html"],[B,"借錢成本","borrow/index.html"],[L,"去槓桿","delever/index.html"],[R,"共識崩塌","consensus/index.html"]]
    .flatMap(([X,n,u])=>{const a=X&&X.alerts||[],hi=a.some(x=>x.id==="hi"&&x.on);return a.filter(x=>x.on&&!(x.id==="mid"&&hi)).map(x=>x.id==="settle"?{...x,n:"黃金錢荒",u:"liquidity/index.html#settle"}:{...x,n,u})});
  AL.sort((a,b)=>(a.kind==="good")-(b.kind==="good"));
  $("#onl").innerHTML=AL.length?AL.map(a=>`<li><a href="${a.u}"><i class="${a.kind==="good"?"good":""}"></i><b>${esc(a.name)}<small>${a.n}</small></b><span>${esc(a.now)}</span></a></li>`).join(""):"<li>目前沒有</li>";

  if(R&&R.gs) $("#gsb").innerHTML=R.gs.groups.map(x=>{const cs=x.conds.filter(c=>!c.name.includes("VPIN")),ok=cs.filter(c=>c.ok).length,ms=cs.filter(c=>c.ok===null).length;
    return `<div class="${x.on?"on":""}" style="--gc:${GCOL[x.k]}"><b>${esc(x.name)}${Q("t-gs"+x.k)}</b><p>${ok}／${cs.length}<small>${x.on?"已觸發":"條件成立"}</small></p><span>${x.last?`上次 ${md(x.last)}`:""}${ms?`　${ms} 項缺資料`:""}</span></div>`}).join("");

  if(window.TIP){const b=id=>document.getElementById(id);
    if(D&&H) TIP.bind(b("t-money"),TIP.money(PHN[D.phase],H.rule,H.episodes));
    if(R&&R.cal) TIP.bind(b("t-ci"),TIP.zone("consensus",R.cal.bins,R.cal.base,zone(R.sig.score),R.sig.score));
    if(B&&B.cal) TIP.bind(b("t-bi"),TIP.zone("borrow",B.cal.bins,B.cal.base,zone(B.sig.score),B.sig.score));
    if(L&&L.cal) TIP.bind(b("t-dl"),TIP.zone("delever",L.cal.bins,L.cal.base,zone(L.sig.score),L.sig.score));
    if(R&&R.gs) R.gs.groups.forEach(x=>TIP.bind(b("t-gs"+x.k),TIP.gs(x.k,x.bt,R.gs.base,"S&P 500")))}

  /* 資料來源：每日拿第二來源逐筆對 */
  const SR=window.SRC;
  if(SR){const n=k=>SR.rows.filter(r=>r.state===k).length;
    $("#srcmeta").innerHTML=`<b>${n("ok")}</b> 項與第二來源一致　<b>${n("single")}</b> 項沒有免費第二來源${n("diff")?`　<b>${n("diff")}</b> 項有差異`:""}${n("skip")?`　<b>${n("skip")}</b> 項今天沒比對到`:""}`;
    const st=r=>r.stale?["bad","停更",""]:r.state==="ok"?["good","一致",`${r.second}，${r.n} 筆${r.corr!=null?`，相關 ${r.corr}`:""}`]:r.state==="diff"?["bad","有差異",`${r.second}，${r.n} 筆中 ${r.bad} 筆不同`]:r.state==="skip"?["","今天沒比對到",r.second]:["","單一來源",""];
    const rk=r=>r.stale||r.state==="diff"?0:r.state==="skip"?1:r.state==="ok"?2:3;
    $("#srcs").innerHTML=[...SR.rows].sort((a,b)=>rk(a)-rk(b)).map(r=>{const s=st(r);return `<tr><td>${esc(r.name)}<small>${esc(r.pages)}</small></td><td>${esc(r.src)}</td><td class="d">${r.asof?md(r.asof):"—"}</td><td><span class="tag ${s[0]}">${s[1]}</span><small>${esc(s[2])}</small></td></tr>`}).join("");
    const m=$("#srcmore");m.textContent=`看全部 ${SR.rows.length} 項`;m.addEventListener("click",()=>{$("#src .srctbl").classList.add("all");m.remove()})}

  /* 對齊到博弈態交易日 */
  const S=G.s,N=S.length,dates=S.map(r=>r[0]),idx=new Map(dates.map((d,i)=>[d,i]));
  const alignMap=arr=>{const m=new Map(arr);return dates.map(d=>m.has(d)?m.get(d):null)};
  const ci=G.ci||new Array(N).fill(null);
  const bi=BH&&BH.score?alignMap(BH.score):new Array(N).fill(null);
  const dl=LH&&LH.score?alignMap(LH.score):new Array(N).fill(null);
  const sp=H&&H.spread?alignMap(H.spread):new Array(N).fill(null);
  const AS={spx:{name:"S&P 500",short:"S&P 500",o:S.map(r=>r[3]==null?[r[1],r[1],r[1],r[1]]:[r[3],r[4],r[5],r[1]])}};
  if(G.nq) AS.nq={name:"NAS100",short:"NAS100",o:G.nq};
  if(G.gc) AS.gc={name:"GOLD",short:"GOLD",o:G.gc};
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

  const el=$("#ovtv"),mob=matchMedia("(max-width:820px)").matches;
  const PANES=[
    {id:"sp",name:"隔夜資金利差",short:"錢荒",arr:sp,raw:H&&H.spread,dg:1,unit:" bp",lines:[0,5]},
    {id:"bi",name:"借錢成本",short:"借錢",arr:bi,raw:BH&&BH.score,dg:0,lines:[40,60,75]},
    {id:"dl",name:"去槓桿",short:"去槓桿",arr:dl,raw:LH&&LH.score,dg:0,lines:[40,60,75]},
    {id:"ci",name:"共識崩塌",short:"共識",arr:ci,raw:null,dg:0,lines:[40,60,75]},
  ];
  el.innerHTML=`<div class="gp k" id="gp-k"></div>`+PANES.map(p=>`<div class="gp" id="gp-${p.id}"><div class="pl" id="pl-${p.id}"></div></div>`).join("");
  const base=(last,logo)=>({autoSize:true,
    layout:{background:{type:"solid",color:"transparent"},textColor:C.mute,fontFamily:"Archivo, Noto Sans TC, sans-serif",fontSize:14,attributionLogo:!!logo},
    grid:{vertLines:{color:"rgba(15,17,20,.04)"},horzLines:{color:"rgba(15,17,20,.045)"}},
    rightPriceScale:{borderColor:"rgba(15,17,20,.2)",minimumWidth:72,entireTextOnly:true,scaleMargins:{top:.16,bottom:.08}},
    timeScale:{visible:last,borderColor:"rgba(15,17,20,.2)",rightOffset:4,minBarSpacing:.05},
    crosshair:{mode:0,vertLine:{color:"rgba(15,17,20,.45)",style:2,labelBackgroundColor:"#0f1114",labelVisible:last},horzLine:{color:"rgba(15,17,20,.3)",style:2,labelBackgroundColor:"#0f1114"}},
    handleScale:{axisPressedMouseMove:{time:true,price:false}},localization:{locale:"zh-TW",dateFormat:"yyyy/MM/dd"}});
  const LW=window.LightweightCharts;
  const kc=LW.createChart($("#gp-k"),{...base(false,true),rightPriceScale:{mode:1,borderColor:"rgba(15,17,20,.2)",minimumWidth:72,entireTextOnly:true,scaleMargins:{top:.08,bottom:.06}}});
  const cs=kc.addCandlestickSeries({upColor:"#fff",borderUpColor:C.ink,wickUpColor:C.ink,downColor:C.ink,borderDownColor:C.ink,wickDownColor:C.ink,priceLineColor:"rgba(15,17,20,.5)",priceLineStyle:2,priceFormat:{type:"price",precision:0,minMove:1}});
  const candles=k=>AS[k].o.map((x,i)=>x?{time:dates[i],open:x[0],high:x[1],low:x[2],close:x[3]}:{time:dates[i]});
  cs.setData(candles(asset));
  // 整數刻度太靠近現價標籤就不寫，避免被黑標切掉一半
  let tagOn=true;const near=v=>{if(!tagOn||v%50) return false;const c=AS[asset].c[N-1],a=cs.priceToCoordinate(v),b=cs.priceToCoordinate(c);return a!=null&&b!=null&&Math.abs(a-b)<19};
  cs.applyOptions({priceFormat:{type:"custom",minMove:1,formatter:v=>near(v)?"":String(Math.round(v))}});
  const bands=[new Bands({})];cs.attachPrimitive(bands[0]);
  cs.setMarkers(wins.sort((a,b)=>a.i-b.i).map(w=>({time:dates[w.i],position:"aboveBar",color:GCOL[w.k],shape:"arrowDown",size:.7})));
  const charts=[kc],sers=[cs],vals=[i=>AS[asset].c[i]];
  // 副圖刻度只留門檻（數值看左上），窄窗格才不會數字互蓋
  const lows=[],thin=v=>{const t=v&&innerHeight<520;lows.forEach(l=>l.applyOptions({axisLabelVisible:!t}))};   // 手機橫放窗格太矮，只標上門檻
  const room=v=>{charts.slice(1).forEach(c=>c.priceScale("right").applyOptions({scaleMargins:v&&innerHeight>=520?{top:.34,bottom:.06}:{top:.16,bottom:.08}}))};   // 全螢幕窗格矮，把曲線壓低，不穿過左上的數值
  const tickOnly=f=>({type:"custom",minMove:.01,formatter:f});
  PANES.forEach((p,n)=>{
    const ch=LW.createChart($("#gp-"+p.id),base(n===PANES.length-1));ch.applyOptions({crosshair:{horzLine:{labelVisible:false}}});
    let se;
    if(p.id==="sp"){
      se=ch.addHistogramSeries({priceLineVisible:false,lastValueVisible:false,priceFormat:tickOnly(v=>v===5||v>=20&&v%20===0?String(v):"")});
      se.setData(dates.map((d,i)=>{const v=sp[i];return v==null?{time:d}:{time:d,value:v,color:v>5?C.red:v>0?C.amber:"rgba(15,17,20,.25)"}}));
      // 負利差（錢很鬆）最深到 −100bp 以上，會把正值壓扁；刻度下限固定 −15，數值仍照實顯示在左上
      se.applyOptions({autoscaleInfoProvider:o=>{const r=o();return r?{priceRange:{minValue:-15,maxValue:Math.max(20,r.priceRange.maxValue)}}:null}});
    }else{
      const arr=p.arr;
      se=ch.addLineSeries({lineWidth:2,priceLineVisible:false,lastValueVisible:false,crosshairMarkerRadius:3,priceFormat:tickOnly(v=>v===40||v===75?String(v):"")});
      se.setData(dates.map((d,i)=>{const v=arr[i];return v==null?{time:d}:{time:d,value:v,color:BC[zone(v)]}}));
      se.applyOptions({autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})});
    }
    p.lines.forEach(v=>{const l=se.createPriceLine({price:v,color:"rgba(15,17,20,.35)",lineWidth:1,lineStyle:2,axisLabelVisible:v!==60&&v!==0,axisLabelColor:"#fff",axisLabelTextColor:C.mute,title:""});if(v===40) lows.push(l)});
    const b=new Bands({phase:p.id==="sp"});se.attachPrimitive(b);bands.push(b);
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
    PANES.slice(1).forEach(({id,arr:a0,raw})=>{const [v,vd]=at(a0,raw),z=zone(v);$("#pl-"+id).innerHTML=`${PANES.find(p=>p.id===id).name}<b>${fmt(v,0)}</b>${tag(vd)}${z!=null?`<span class="z" style="background:${BC[z]}">${BN[z]}</span>`:""}`});
  };
  // 最後一個有值的日子（各序列更新時間不同）
  show(N-1);
  // 看歷史價位時先收起現價標籤，避免兩個黑標疊字
  const priceTag=v=>{if(v!==tagOn){tagOn=v;cs.applyOptions({lastValueVisible:v})}};
  let syncing=false;
  charts.forEach(c=>c.subscribeCrosshairMove(p=>{
    if(syncing) return;syncing=true;priceTag(!(p&&p.time));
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

  /* 手機一次只放一個副圖，跟 K 線同屏才對得到 */
  let pane="sp",full=false;
  const setPane=k=>{pane=k;PANES.forEach((p,n)=>{const one=mob&&!full,on=!one||p.id===k;$("#gp-"+p.id).classList.toggle("off",!on);charts[n+1].applyOptions({timeScale:{visible:one?on:n===PANES.length-1}})});
    $("#pane").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.k===k));
    requestAnimationFrame(()=>{const r=kc.timeScale().getVisibleLogicalRange();if(r) charts.forEach(c=>c!==kc&&c.timeScale().setVisibleLogicalRange(r))})};
  $("#pane").innerHTML=PANES.map(p=>`<button data-k="${p.id}">${p.short}</button>`).join("");
  $("#pane").addEventListener("click",e=>{const b=e.target.closest("button");if(b) setPane(b.dataset.k)});
  if(mob) setPane(pane);
  FULL($(".ovchart"),{seg:$("#asset"),range:()=>kc.timeScale().getVisibleLogicalRange(),setRange:r=>kc.timeScale().setVisibleLogicalRange(r),change:v=>{full=v;thin(v);room(v);if(mob) setPane(pane)}});

  $("#lg").innerHTML=[1,2,3].map(k=>`<span><i style="background:${GCOL[k]}2e;box-shadow:inset 0 -3px 0 ${GCOL[k]}99"></i>${GN[k]}${Q("l-gs"+k)}</span>`).join("")
    +[["crunch","錢荒",C.red],["refill","補水",C.blue],["recover","修復",C.green]].map(([k,n,c])=>`<span><i style="background:${c}"></i>${n}${Q("l-"+k)}</span>`).join("")
    +`<span class="ln">${BC.map((c,k)=>`<i style="background:${c};margin-right:2px"></i>`).join("")}低 → 高</span>`;
  if(window.TIP){const b=id=>document.getElementById(id);
    if(R&&R.gs) R.gs.groups.forEach(x=>TIP.bind(b("l-gs"+x.k),TIP.gs(x.k,x.bt,R.gs.base,"S&P 500")));
    if(H) ["crunch","refill","recover"].forEach(k=>TIP.bind(b("l-"+k),TIP.money(k,H.rule,H.episodes)))}
}
try{render()}catch(e){console.error(e);$("#errs").innerHTML='<div class="stale">頁面渲染失敗：'+esc(e.message)+'</div>'}
})();
