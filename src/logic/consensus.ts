import * as LWlib from 'lightweight-charts';
const LW: any = LWlib;   // 搬移來的圖表程式用寬鬆型別
import { TIP } from '../lib/tip';
import { FULL } from '../lib/full';
import { data, onResize } from '../lib/env';

export function mount(root: any) {
const $=(s:string):any=>root.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const C={red:"#e30613",blue:"#0b5fd6",green:"#00875a",ink:"#0f1114",mute:"#4a525c",line:"#e4e7eb",line2:"#cdd2d8"};
const BC=["#00875a","#946000","#c2410c","#e30613"];const TK=["#00875a59","#d6960061","#c2410c59","#e3061359"];           // 指數四區顏色：低／中／偏高／高
const PH=[null,{n:"沒有恐慌事件",c:C.ink},{n:"恐慌中",c:C.red},{n:"恐慌消退",c:C.blue}];
function fmt(v?,d?,sign?){
  if(v===null||v===undefined||isNaN(v)) return "—";
  const s=Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
  return (v<0?"−":sign&&v>0?"+":"")+s;
}
const pctv=p=>p===null||p===undefined?"—":fmt(p*100,1)+"%";
const md=d=>{const p=d.split("-");return `${p[0]}/${+p[1]}/${+p[2]}`};
const light=(lv?,name?,v?)=>`<li><i class="${lv}"></i>${name}<b>${v}</b></li>`;
function debounce(fn,t){let h;return()=>{clearTimeout(h);h=setTimeout(fn,t)}}
const tall=(el,h)=>el.closest(".full")?Math.max(200,el.clientHeight):h;   // 全螢幕時圖高跟著卡片
const bandOf=(v,B)=>v===null||v===undefined?null:B.findIndex(b=>v>=b[0]&&v<b[1]);

const SPK={};
function spark(id?,S?,lines?,color?,d?,cap?){
  if(!S||S.length<2) return "";
  SPK[id]={S,d,lines,cap};
  const W=400,H=110,P=6,vals=S.map(x=>x[1]);
  let lo=Math.min(...vals),hi=Math.max(...vals);
  lines.forEach(t=>{lo=Math.min(lo,t[0]);hi=Math.max(hi,t[0])});
  const pad=(hi-lo||1)*.08;lo-=pad;hi+=pad;
  const X=k=>P+(W-2*P)*k/(S.length-1),Y=v=>P+(H-2*P)*(1-(v-lo)/(hi-lo));
  const pts=S.map((x,k)=>X(k).toFixed(1)+","+Y(x[1]).toFixed(1)).join(" ");
  const L=S[S.length-1];
  const ln=lines.map(t=>`<line x1="0" x2="${W}" y1="${Y(t[0]).toFixed(1)}" y2="${Y(t[0]).toFixed(1)}" stroke="${t[2]||C.mute}" stroke-opacity=".8" stroke-dasharray="4 5" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`).join("");
  const lb=lines.map(t=>`<span class="tl" style="top:${(Y(t[0])/H*100).toFixed(1)}%;color:${t[2]||C.mute}">${esc(t[1])}</span>`).join("");
  return `<div class="spark" data-id="${id}"><div class="plot">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px"><defs><linearGradient id="cog${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.ink}" stop-opacity=".07"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/></linearGradient></defs>${ln}
    <polygon points="${X(0).toFixed(1)},${H} ${pts} ${X(S.length-1).toFixed(1)},${H}" fill="url(#cog${id})"/>
    <polyline points="${pts}" fill="none" stroke="${C.ink}" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <line class="cur" x1="0" x2="0" y1="0" y2="${H}" stroke="${C.red}" stroke-width="1" opacity="0" vector-effect="non-scaling-stroke"/>
    <path d="M${X(S.length-1).toFixed(1)} ${Y(L[1]).toFixed(1)}h.01" stroke="${color}" stroke-width="9" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>${lb}</div>
    <div class="cap"><span class="tipL">${esc(cap)}</span><span>最新 <b>${fmt(L[1],d)}</b></span></div></div>`;
}
function bindSparks(){
  root.querySelectorAll(".spark").forEach(c=>{
    const {S,d}=SPK[c.dataset.id],svg=c.querySelector("svg"),cur=c.querySelector(".cur"),tl=c.querySelector(".tipL"),def=tl.textContent;
    svg.addEventListener("pointermove",e=>{
      const b=svg.getBoundingClientRect(),k=Math.max(0,Math.min(S.length-1,Math.round((e.clientX-b.left)/b.width*(S.length-1))));
      const x=6+388*k/(S.length-1);cur.setAttribute("x1",String(x));cur.setAttribute("x2",String(x));cur.setAttribute("opacity","1");
      tl.textContent=md(S[k][0])+"　"+fmt(S[k][1],d);
    });
    svg.addEventListener("pointerleave",()=>{cur.setAttribute("opacity","0");tl.textContent=def});
  });
}
function attachHover(wrap,svg,fn){
  const tip=document.createElement("div");tip.className="tip";tip.hidden=true;wrap.appendChild(tip);
  const cur=svg.querySelector(".cur");
  svg.addEventListener("pointermove",e=>{
    const b=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal,x=(e.clientX-b.left)/b.width*vb.width;
    const r=fn(x);if(!r){tip.hidden=true;return}
    tip.hidden=false;tip.innerHTML=r.html;
    tip.style.left=Math.max(80,Math.min(b.width-80,r.x/vb.width*b.width))+"px";
    tip.style.top=Math.max(56,(r.y??40)/vb.height*b.height)+"px";
    if(cur){cur.setAttribute("x1",r.x);cur.setAttribute("x2",r.x);cur.setAttribute("opacity","1")}
  });
  svg.addEventListener("pointerleave",()=>{tip.hidden=true;if(cur)cur.setAttribute("opacity","0")});
}

/* ═════ 主資料 ═════ */
function render(D){
  const s=D.sig,B=D.bins,cal=D.cal||{bins:[],base:{},periods:[{auc:{score:[null,null],VIXp:[null,null]}}],from:D.asof,to:D.asof},bi=s.band,bc=bi===null?C.mute:BC[bi];
  const t=new Date(D.updated.replace(" UTC","Z").replace(" ","T"));
  const st=$("#stamp");
  st.textContent=(isNaN(+t)?D.updated:"更新 "+t.toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}))+"　收盤 "+md(D.asof);
  if(D.stale.length) st.classList.add("bad");
  root.style.setProperty("--pc",bc);

  /* 指數卡 */
  const cb=bi===null?null:cal.bins[bi]||null,P=v=>Math.max(0,Math.min(100,v));
  const comps=[["翻轉強度",s.A,"VIX／VIX3M"],["市場同步",s.B,"COR3M"],["Gamma 偏低",s.C,"GEX 反向"]];
  $("#score").innerHTML=`<div class="bignum"><b>${s.score===null?"—":fmt(s.score,0)}</b><span>/ 100</span><em>${bi===null?"":esc(B[bi][2])+'<button type="button" class="tipq" id="ztip" aria-label="分區說明">?</button>'}</em>
      <small>前一日 ${fmt(s.scorePrev,0)}（${fmt(s.score-s.scorePrev,1,1)}）${s.scoreN<3?"　· 成分不足，以其餘兩項計算":""}</small></div>
    <div class="scale">
      <div class="track">${B.map((b,k)=>`<span style="width:${Math.min(b[1],100)-b[0]}%;background:${TK[k]}"></span>`).join("")}</div>
      ${s.score===null?"":`<div class="ptr" style="left:${P(s.score)}%;top:-6px"></div>`}
      <div class="ticks">${[[0,"0"],[40,"40"],[60,"60"],[75,"75"]].map(x=>`<span style="left:${x[0]}%">${x[1]}</span>`).join("")}</div>
    </div>
    <ul class="comps">${comps.map(c=>`<li><span>${c[0]}<small style="display:block;font:var(--w-text) var(--t-note) var(--mono2);color:var(--mute)">${c[2]}</small></span><i><u style="width:${c[1]===null?0:P(c[1])}%"></u></i><b>${c[1]===null?"—":fmt(c[1],0)}</b></li>`).join("")}</ul>
`;

  /* 階段卡 */
  const phc=PH[D.phase].c;
  let nx;
  if(D.phase===2){const gate=s.peak*.85;
    nx={r:`進入恐慌消退：VIX 收盤 ≤ ${fmt(gate,2)}（高點 ${fmt(s.peak,2)} ×0.85）`,todo:"持有的 Put 趁恐慌中賣給做市商的強制流，不留到反彈。",p:(s.peak-s.vix)/(s.peak-gate),l:`VIX <b>${fmt(s.vix,2)}</b>`,rr:`高點後第 <b>${D.sincePeak??0}</b> 日`};
  }else if(D.phase===3){const gate=s.evBase+.25*(s.peak-s.evBase);
    nx={r:`事件結束：VIX ≤ ${fmt(gate,2)}（超額回到高點時的 25%）`,todo:`歷史半衰中位 ${fmt(D.halfMed,0)} 日、回落完成中位 ${fmt(D.quarterMed,0)} 日；此階段重新評估，不追賣。`,p:(s.peak-s.vix)/(s.peak-gate),l:`VIX <b>${fmt(s.vix,2)}</b>`,rr:`高點後第 <b>${D.sincePeak??0}</b> 日`};
  }else{const gate=Math.max(s.vix3m,1.25*s.base);
    nx={r:`VIX 收盤到 ${fmt(gate,2)} 才算恐慌（高於 VIX3M，且達 20 日中位數的 1.25 倍）`,todo:`波動安靜時買前端 Put，自身判斷的機率須高於市場定價。目前 VIX 在第 ${fmt(s.vixp,0)} 百分位。`,p:s.vix/gate,l:`VIX <b>${fmt(s.vix,2)}</b>`,rr:`VIX/VIX3M <b>${fmt(s.ratio,2)}</b>`};
  }
  const p=Math.max(0,Math.min(1,nx.p)),on=Math.round(p*20);
  $("#next").style.setProperty("--phc",phc);
  $("#next").innerHTML=`<div class="ph2">${esc(PH[D.phase].n)}</div>
    <div class="minirail">${[1,2,3].map(k=>`<span class="${k===D.phase?"cur":""}">${PH[k].n}</span>`).join("")}</div>
    <p class="rule">下一步　${esc(nx.r)}</p>
    <div class="cells" role="img" aria-label="進度 ${Math.round(p*100)}%">${Array.from({length:20},(_,k)=>`<i class="${k<on?"on":k===19?"goal":""}"></i>`).join("")}</div>
    <div class="pv"><span>${nx.l}</span><span>${nx.rr}</span></div>`;

  /* 校準表 */
  $("#calr").textContent=`${md(cal.from)} → ${md(cal.to)}${cal.stale?"（沿用上次）":""}`;
  $("#cal").innerHTML=cal.bins.map((b,k)=>`<tr class="${k===bi?"curbin":""}"><td><span class="bn"><i style="background:${BC[k]}"></i>${esc(b.name)}　<small style="font:var(--w-text) var(--t-note) var(--sans);color:var(--mute)">${b.lo}–${Math.min(b.hi,100)}</small></span></td><td>${fmt(b.share,1)}%</td><td>${fmt(b.d5,1)}%</td><td>${fmt(b.d10,1)}%</td></tr>`).join("")
    +`<tr><td><span class="bn" style="color:var(--mute)">全期平均</span></td><td>100%</td><td>${fmt(cal.base.d5,1)}%</td><td>${fmt(cal.base.d10,1)}%</td></tr>`;
  const all=cal.periods[0].auc;
  $("#calnote").innerHTML="";
  if(TIP&&cal.bins){TIP.bind($("#ztip"),TIP.zone("consensus",cal.bins,cal.base,bi,s.score));
    root.querySelectorAll("#cal tr").forEach((tr,n)=>{const td=tr.querySelector("td .bn");if(n<cal.bins.length&&td){td.insertAdjacentHTML("beforeend",'<button type="button" class="tipq" aria-label="分區說明">?</button>');TIP.bind(td.lastChild,TIP.zone("consensus",cal.bins,cal.base,n))}})}

  /* 成分卡 */
  const cards: any=[
    ["01","翻轉強度",s.A,s.aS,`VIX ÷ VIX3M <b>${fmt(s.ratio,2)}</b>`,"大於 1 代表前端恐慌高於中期，翻轉正在定價。","Cboe VIX、VIX3M"],
    ["02","市場同步",s.B,s.bS,`隱含相關 COR3M <b>${fmt(s.cor3m,1)}</b>`,`越高代表個股越同進同出；隱含獨立份數 1/ρ 約 ${s.cor3m?fmt(100/s.cor3m,1):"—"} 份。`,"Cboe COR3M"],
    ["03","Gamma 偏低",s.C,s.cS,`GEX <b>${s.gex===null?"無資料":fmt(s.gex,2,1)+" 十億美元"}</b>`,"做市商 Gamma 越低，越無法緩衝價格跳動，取反向百分位。","SqueezeMetrics GEX"]];
  $("#sigs").innerHTML=cards.map(c=>{const b=bandOf(c[2],B);return `<article class="card sig">
    <h3><i>${c[0]}</i>${c[1]}</h3>
    <div class="main"><span>5 年百分位</span><b style="color:${b===null?C.mute:BC[b]}">${c[2]===null?"—":fmt(c[2],0)}</b></div>
    <p class="hint" style="margin-top:8px">${c[4]}</p>
    ${spark("s"+c[0],c[3],[[75,"75",C.red]],b===null?C.mute:BC[b],0,"近 130 日百分位")}
</article>`}).join("");
  bindSparks();
  if(FULL&&FULL.spark) root.querySelectorAll("#sigs .spark").forEach(x=>FULL.spark(x.closest(".sig"),SPK[x.dataset.id]));
  const ex=(D.opt&&D.opt.exps)||[],e30=ex.find(e=>e.tgt===30),k2=ex.filter(e=>e.k2);
  $("#refs").innerHTML=[
    light(s.skewp>=90?"yellow":"gray",`SKEW 尾部保險`,`${fmt(s.skew,1)}（第 ${fmt(s.skewp,0)} 百分位）`),
    light("gray",`${e30?e30.dte:30} 日跌破 −10% 的定價機率`,pctv(e30&&e30.p10)),
    light(k2.length?"red":"gray",`定價分布第二峰`,k2.length?k2.map(e=>fmt(e.k2,0)).join("、"):"未出現"),
    light(D.kospi.last&&D.kospi.last.d===D.asof?"red":"gray",`KOSPI 今年盤中跌 8% 以上`,`${D.kospi.n} 日`),
  ].join("");

  if(D.gs) gsView(D.gs,data("GSS"));

  D.alerts=D.alerts.filter(a=>!(a.id==="mid"&&D.alerts.some(x=>x.id==="hi"&&x.on)));
  $("#alcount").innerHTML=`<b>${D.alerts.filter(a=>a.on).length}</b> / ${D.alerts.length} 觸發`;
  $("#alerts").innerHTML=[...D.alerts].sort((a,b)=>b.on-a.on||+(a.kind==="good")-+(b.kind==="good")).map(a=>`<div class="al"><div><span class="tag ${a.on?a.kind:""}">${a.on?"觸發中":"未觸發"}</span></div>
    <div class="n">${esc(a.name)}</div><div class="r">${esc(a.rule)}</div><div class="c">${esc(a.now)}</div></div>`).join("");
  $("#srcs").innerHTML=D.sources.map(x=>`<div><b>${esc(x.name)}</b><span class="u">${esc(x.use)}</span>
    <span class="m"><span class="tag ${x.ok?"good":"bad"}">${x.ok?"正常":"停更"}</span>${x.asof?esc(md(x.asof.slice(0,10))):"無資料"}</span>
    <span class="m"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.provider)}</a></span>${x.note?`<span class="m">${esc(x.note)}</span>`:""}</div>`).join("");
  if(TIP){TIP.fold($("#alerts"),Math.max(1,D.alerts.filter(a=>a.on).length));TIP.fold($("#srcs"),2)}
  if(D.stale.length) $("#errs").innerHTML=`<div class="stale">資料停更：${esc(D.stale.join("、"))}，指數可能失準。</div>`;

  overlay(D);chart(D);
}

/* ═════ 回落疊圖 ═════ */
function overlay(D){
  const evs=D.events;
  function draw(){
    const W=Math.max(300,$("#ov").clientWidth||520),HH=tall($("#ov"),W<460?260:300),L=40,Rr=20,T=14,B=HH-34,N=15;
    const X=t=>L+(W-L-Rr)*t/N,Y=v=>B-(B-T)*(v+.1)/1.2;
    const recent=evs.filter(e=>e.decay.length>4&&!e.live).slice(0,8),live=evs.find(e=>e.live);
    const path=a=>a.map((v,t)=>`${X(t).toFixed(1)},${Y(Math.max(-.1,Math.min(1.1,v))).toFixed(1)}`).join(" ");
    const ref=Array.from({length:N+1},(_,t)=>Math.pow(.5,t/3));
    const grid=[0,.25,.5,1].map(v=>`<line x1="${L}" x2="${W-Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="${C.line}"/><text x="${L-6}" y="${Y(v)+5}" font-size="14" text-anchor="end" fill="${C.mute}">${v*100}%</text>`).join("");
    const xa=[0,3,6,9,12,15].map(t=>`<text x="${X(t)}" y="${HH-12}" font-size="14" text-anchor="middle" fill="${C.mute}">${t} 日</text>`).join("");
    $("#ov").innerHTML=`<svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="歷次恐慌消退曲線">${grid}${xa}
      ${recent.map(e=>`<polyline points="${path(e.decay)}" fill="none" stroke="${C.line2}" stroke-width="1.5"/>`).join("")}
      <polyline points="${path(ref)}" fill="none" stroke="${C.blue}" stroke-width="2" stroke-dasharray="5 5"/>
      <polyline points="${path(D.decayMed)}" fill="none" stroke="${C.ink}" stroke-width="2.5"/>
      ${live&&live.decay.length?`<polyline points="${path(live.decay)}" fill="none" stroke="${C.red}" stroke-width="2.5"/><circle cx="${X(live.decay.length-1)}" cy="${Y(live.decay[live.decay.length-1])}" r="5" fill="${C.red}" stroke="#fff" stroke-width="2"/>`:""}
      <line class="cur" x1="0" x2="0" y1="${T}" y2="${B}" stroke="${C.red}" opacity="0"/></svg>`;
    attachHover($("#ov"),$("#ov svg"),x=>{
      const t=Math.max(0,Math.min(D.decayMed.length-1,Math.round((x-L)/(W-L-Rr)*N)));
      return {x:X(t),y:Y(D.decayMed[t]),html:`高點後第 ${t} 日<br>中位 ${fmt(D.decayMed[t]*100,0)}%　3 日半衰 ${fmt(ref[t]*100,0)}%${live&&live.decay[t]!==undefined?`<br>本次 ${fmt(live.decay[t]*100,0)}%`:""}`};
    });
    $("#ovt").textContent=`恐慌高點後約 ${fmt(D.halfMed,0)} 天消掉一半`;
    $("#ovlg").innerHTML=`<span class="lgln"><i style="border-color:${C.ink};border-top-width:3px"></i>全部中位數</span><span class="lgln"><i style="border-color:${C.blue};border-top-style:dashed"></i>3 日半衰</span><span class="lgln"><i style="border-color:${C.line2}"></i>最近 8 次</span>${live?`<span class="lgln"><i style="border-color:${C.red};border-top-width:3px"></i>本次</span>`:""}<span>${D.evCount} 次事件；縱軸為 VIX 超額剩餘比例，橫軸為高點後交易日</span>`;
  }
  draw();onResize(root,debounce(draw,200));
  if(FULL&&FULL.view) FULL.view($("#ov").closest(".card"),draw);
}

/* ═════ 指數歷史圖 ═════ */
function chart(D){
  const H=data("RADAR_HIST"),el=$("#tv"),B=D.bins;
  $("#legend").innerHTML=`<span><i style="background:rgba(227,6,19,.3)"></i>恐慌中</span><span><i style="background:rgba(11,95,214,.3)"></i>恐慌消退</span><span>下方柱＝共識崩塌指數</span>${B.map((b,k)=>`<span style="white-space:nowrap"><i style="background:${BC[k]}"></i>${b[2]}</span>`).join("")}`;
  if(!LW||!H||!H.px.SPX){el.innerHTML='<p style="color:var(--mute);padding:20px">圖表資料載入失敗</p>';return}
  const chart=LW.createChart(el,{autoSize:true,
    layout:{background:{type:"solid",color:"transparent"},textColor:C.mute,fontFamily:"Archivo, Noto Sans TC, sans-serif",fontSize:14},
    grid:{vertLines:{color:"rgba(15,17,20,.05)"},horzLines:{color:"rgba(15,17,20,.05)"}},
    rightPriceScale:{borderColor:"rgba(15,17,20,.2)",scaleMargins:{top:.06,bottom:.3}},
    timeScale:{borderColor:"rgba(15,17,20,.2)",rightOffset:6,minBarSpacing:.3},
    crosshair:{mode:0,vertLine:{color:"rgba(15,17,20,.45)",style:2,labelBackgroundColor:"#0f1114"},horzLine:{color:"rgba(15,17,20,.3)",style:2,labelBackgroundColor:"#0f1114"}},
    handleScale:{axisPressedMouseMove:{time:true,price:false}},
    localization:{locale:"zh-TW",dateFormat:"yyyy/MM/dd"}});
  TIP.edge(chart);
  const candle=chart.addSeries(LW.CandlestickSeries,{upColor:"#fff",borderUpColor:C.ink,wickUpColor:C.ink,downColor:C.ink,borderDownColor:C.ink,wickDownColor:C.ink,priceLineColor:"rgba(227,6,19,.7)",priceLineStyle:2});
  const sh=chart.addSeries(LW.HistogramSeries,{priceScaleId:"s",priceLineVisible:false,lastValueVisible:false,base:0,priceFormat:{type:"custom",minMove:1,formatter:v=>Math.round(v)}});
  chart.priceScale("s").applyOptions({scaleMargins:{top:.76,bottom:0},visible:false});
  const smap=new Map<any,any>(H.score);
  sh.setData(H.score.map(([d,v])=>({time:d,value:v,color:BC[bandOf(v,B)]+"cc"})));
  class Bands{ [k: string]: any;
    constructor(){this.items=[]}
    attached(p){this.chart=p.chart;this.req=p.requestUpdate}
    detached(){}
    set(items,dates){this.items=items;this.dates=dates;this.req&&this.req()}
    updateAllViews(){}
    paneViews(){const self=this;return[{zOrder:()=>"bottom",renderer:()=>({draw:t=>self.draw(t),drawBackground:()=>{}})}]}
    x(d,side){
      const ts=this.chart.timeScale(),dates=this.dates;if(!dates||!dates.length) return null;
      let lo=0,hi=dates.length-1;
      if(side>0){while(lo<hi){const m=(lo+hi+1)>>1;if(dates[m]<=d) lo=m;else hi=m-1}}
      else{while(lo<hi){const m=(lo+hi)>>1;if(dates[m]>=d) hi=m;else lo=m+1}}
      const c=ts.timeToCoordinate(dates[lo]);if(c===null) return null;
      return c+(side>0?1:-1)*ts.options().barSpacing/2;
    }
    draw(target){
      target.useBitmapCoordinateSpace(({context:ctx,bitmapSize:bs,horizontalPixelRatio:hr,verticalPixelRatio:vr})=>{
        this.items.forEach(b=>{
          const x0=this.x(b.from,-1),x1=this.x(b.to,1);if(x0===null||x1===null) return;
          const a=Math.round(x0*hr),w=Math.max(2*hr,Math.round(x1*hr)-a),col=PH[b.ph].c;
          ctx.fillStyle=col+"24";ctx.fillRect(a,0,w,Math.round(bs.height*.76-12*vr));
          ctx.fillStyle=col;ctx.fillRect(a,0,w,3*vr);
        });
      });
    }
  }
  const bands=new Bands();candle.attachPrimitive(bands);
  const SYMS=["SPX","NDX","KOSPI"].filter(s=>H.px[s]);
  const SN={SPX:"S&amp;P 500",NDX:"NAS100",KOSPI:"KOSPI"};let sym="SPX",dates=[];
  $("#symtab").innerHTML=SYMS.map(s=>`<button data-s="${s}" aria-pressed="${s===sym}">${SN[s]}</button>`).join("");
  const RG=[["近 1 年",365],["近 3 年",1095],["全部",0]];let rg=el.clientWidth<560?0:1;
  $("#ranges").innerHTML=RG.map((r,k)=>`<button data-k="${k}" aria-pressed="${k===rg}">${r[0]}</button>`).join("");
  function setRange(){
    const n=RG[rg][1];if(!n){chart.timeScale().fitContent();return}
    const end=dates[dates.length-1],t=new Date(end+"T00:00:00Z");t.setUTCDate(t.getUTCDate()-+n);
    chart.timeScale().setVisibleRange({from:TIP.from(t,end,chart.timeScale().width()),to:end});
  }
  function phaseAt(d){for(const b of H.bands) if(d>=b.from&&d<=b.to) return b.ph;return null}
  function showOhlc(r){
    if(!r) return;const ph=phaseAt(r[0]),v=smap.get(r[0]),b=bandOf(v,B);
    $("#ohlc").innerHTML=`<b>${SN[sym]}</b><span>${md(r[0])}</span><span>收 <b>${fmt(r[4],2)}</b></span><span>指數 <b style="color:${b===null?C.mute:BC[b]}">${v===undefined?"—":fmt(v,0)}</b></span>${ph?`<span class="ph" style="background:${PH[ph].c}">${PH[ph].n}</span>`:""}`;
  }
  function setSym(){
    const rows: any=H.px[sym];dates=rows.map(r=>r[0]);
    candle.setData(rows.map(r=>({time:r[0],open:r[1],high:r[2],low:r[3],close:r[4]})));
    bands.set(H.bands,dates);showOhlc(rows[rows.length-1]);setRange();
  }
  chart.subscribeCrosshairMove(p=>{
    const rows: any=H.px[sym];if(!p.time){showOhlc(rows[rows.length-1]);return}
    const r=rows.find(x=>x[0]===p.time);if(r) showOhlc(r);
  });
  $("#symtab").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b)return;sym=b.dataset.s;
    [...$("#symtab").children].forEach(x=>x.setAttribute("aria-pressed",x.dataset.s===sym));setSym()});
  $("#ranges").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b)return;rg=+b.dataset.k;
    [...$("#ranges").children].forEach((x,k)=>x.setAttribute("aria-pressed",String(k===rg)));setRange()});
  if(FULL&&FULL.axis) FULL.axis(candle,el,()=>H.px[sym][H.px[sym].length-1][4],.76);
  if(FULL&&FULL.bars) FULL.bars(chart,candle,sh,el,.76,[[50],[100],[75],[25]]);
  setSym();
  if(FULL&&FULL.view) FULL(el.closest(".chartcard"),{seg:$("#symtab"),range:()=>chart.timeScale().getVisibleLogicalRange(),setRange:r=>chart.timeScale().setVisibleLogicalRange(r)});
}

/* ═════ 博弈態：條件刻度、K 線上的觸發區間、觸發後走勢、對照全期、EPU ═════ */
const GCOL={1:C.red,2:"#5c6570",3:C.blue},GN={1:"臨界時刻",2:"峰值過後",3:"深水靜默"};
const pf=x=>x===null||x===undefined?"—":fmt(x*100,1,1)+"%",pc0=x=>x===null||x===undefined?"—":fmt(x*100,0)+"%";
function gsView(g,SS){
  $("#gsasof").textContent=md(g.asof);
  const meter=c=>{
    const m=c.m;
    if(!m||m.v===null||m.v===undefined) return `<div class="mt na"><span>${esc(c.name)}</span><b>—</b><div class="tk"><i></i></div></div>`;
    const P=v=>Math.max(0,Math.min(100,(v-m.lo)/(m.hi-m.lo)*100)),th=P(m.th);
    const zone=m.dir==="ge"?`left:${th}%;right:0`:`left:0;width:${th}%`;
    const dg=m.hi<=2?2:Number.isInteger(m.v)?0:1,u=m.unit||"";
    return `<div class="mt${c.ok?" ok":""}"><span>${esc(c.name)}</span><b>${fmt(m.v,dg)}${u}</b>
      <div class="tk"><i></i><u style="${zone}"></u><em style="left:${th}%" data-t="${fmt(m.th,m.hi<=2?1:0)}${u.trim()}"></em><s style="left:${P(m.v)}%"></s></div>
      ${m.pt?`<div class="pre ${m.pre?"y":"n"}">${esc(m.pt)}</div>`:""}</div>`;
  };
  $("#gsl").innerHTML=g.groups.map(x=>{
    const cs=x.conds.filter(c=>!c.name.includes("VPIN")),ok=cs.filter(c=>c.ok).length,ms=cs.filter(c=>c.ok===null).length;
    return `<article class="card gsg${x.on?" on":""}" style="--gc:${GCOL[x.k]}">
      <header><h3>${esc(x.name)}<button type="button" class="tipq" data-g="${x.k}" aria-label="${esc(x.name)}說明">?</button><small>${esc(x.tr)}</small></h3><span class="cnt">${ok}<small>/${cs.length}</small></span></header>
      ${cs.map(meter).join("")}${ms?`<p class="miss">${ms} 項今天缺資料</p>`:""}</article>`}).join("");
  /* 手機一次看一組，預設條件成立比例最高的 */
  const gr=x=>{const c=x.conds.filter(c=>!c.name.includes("VPIN"));return (x.on?1:0)+c.filter(c=>c.ok).length/c.length},best=g.groups.reduce((a,b)=>gr(b)>gr(a)?b:a).k;
  const pickG=k=>{g.groups.forEach((x,i)=>$("#gsl").children[i].classList.toggle("off",x.k!==k));$("#gspick").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",+b.dataset.k===k))};
  $("#gspick").innerHTML=g.groups.map(x=>`<button type="button" data-k="${x.k}">${esc(x.name)}</button>`).join("");pickG(best);
  $("#gspick").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(b) pickG(+b.dataset.k)});
  if(!SS||!SS.s){$("#gstv").innerHTML='<p style="color:var(--mute);padding:20px">圖表資料載入失敗</p>';return}
  const S=SS.s,N=S.length,H=63;
  const on={1:[],2:[],3:[]};
  S.forEach((r,i)=>{for(const k of [1,2,3]){const b=1<<(k-1);if((r[2]&b)&&!(i&&(S[i-1][2]&b))) on[k].push(i)}});
  const AS: any=gsAssets(SS);let asset="spx";
  const med=a=>{const b=a.slice().sort((x,y)=>x-y),n=b.length;return n?(n%2?b[n>>1]:(b[n/2-1]+b[n/2])/2):null};
  let P,M,base,BT;
  const calc=()=>{const c=AS[asset].c,st=c.findIndex(v=>v!=null),ons={1:on[1].filter(i=>i>=st),2:on[2].filter(i=>i>=st),3:on[3].filter(i=>i>=st)};
    const path=i=>{const a=[];for(let t=0;t<=H&&i+t<N;t++) a.push(c[i+t]/c[i]-1);return a};
    base=Array.from({length:H+1},(_,t)=>{const v=[];for(let i=st;i+t<N;i++) v.push(c[i+t]/c[i]-1);return med(v)});
    P={1:ons[1].map(path),2:ons[2].map(path),3:ons[3].map(path)};
    const mpath=k=>Array.from({length:H+1},(_,t)=>med(P[k].filter(a=>a.length>t).map(a=>a[t])));
    M={1:mpath(1),2:mpath(2),3:mpath(3)};
    // 與後端 gamestate._stats 同定義：h 日後報酬、期間最低點
    const stat=(idx,h)=>{const xs=idx.filter(i=>i+h<N).map(i=>[c[i+h]/c[i]-1,Math.min(...c.slice(i+1,i+h+1))/c[i]-1]);
      if(!xs.length) return {n:0,med:null,up:null,dd5:null};return {n:xs.length,med:med(xs.map(x=>x[0])),up:xs.filter(x=>x[0]>0).length/xs.length,dd5:xs.filter(x=>x[1]<-.05).length/xs.length}};
    const all=[];for(let i=st;i<N;i++) all.push(i);
    BT={base:{h21:stat(all,21),h63:stat(all,63)},g:[1,2,3].map(k=>({k,name:GN[k],h21:stat(ons[k],21),h63:stat(ons[k],63)}))};
  };
  calc();
  let sel=0;   // 0=全部
  $("#gschips").innerHTML=[[0,"全部"],[1,GN[1]],[2,GN[2]],[3,GN[3]]].map(([k,n])=>`<button data-k="${k}" aria-pressed="${k===sel}">${k?`<i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${GCOL[k]};margin-right:7px"></i>`:""}${n}</button>`).join("");
const gk=[[1,"恐慌快速升溫"],[2,"恐慌退潮"],[3,"波動長時間偏低"]].map(([k,t])=>[`background:${GCOL[k]}2e;box-shadow:inset 0 -3px 0 ${GCOL[k]}99`,GN[k],t]);
  $("#gslg").innerHTML=`<button type="button" class="lgb">${gk.map(x=>`<i style="${x[0]}"></i><span>${x[1]}</span>`).join("")}</button>`;TIP.bind($("#gslg button"),TIP.key("背景色是觸發後 21 個交易日",gk)+"<p class=\"w\">箭頭上的數字是這段期間觸發了幾次</p>");
  const chart=gsChart(S,on,(k)=>sel===0||sel===k,SS.epu,AS);
  const ov=()=>gsOverlay(P,M,base,sel,on,S,AS[asset].name);
  ov();onResize(root,debounce(ov,200));
  if(FULL&&FULL.view){FULL.view($("#gsov").closest(".card"),ov);FULL.view($("#gsbars").closest(".card"))}
  $("#gschips").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b) return;sel=+b.dataset.k;
    $("#gschips").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));chart&&chart.refresh();ov()});
  $("#gsasset").innerHTML=(Object.entries(AS) as any[]).map(([k,a])=>`<button data-k="${k}" aria-pressed="${k===asset}">${a.short}</button>`).join("");
  $("#gsasset").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b||b.dataset.k===asset) return;asset=b.dataset.k;
    $("#gsasset").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));calc();chart&&chart.setAsset(asset);ov();gsBars(BT,AS[asset].name);gsTips()});
  gsBars(BT,AS[asset].name);
  const gsTips=()=>{if(TIP) root.querySelectorAll("#gsl .tipq").forEach(b=>{const k=+b.dataset.g;TIP.bind(b,TIP.gs(k,BT.g[k-1],BT.base,AS[asset].name))})};
  gsTips();
}
/* 博弈態資產：觸發條件都看 S&P 500 的 VIX、P/C、ADX；換資產只換價格。缺值沿用前一日收盤。 */
function gsAssets(SS){
  const S=SS.s,N=S.length,A: any={spx:{name:"S&P 500",short:"S&P 500",o:S.map(r=>r[3]==null?[r[1],r[1],r[1],r[1]]:[r[3],r[4],r[5],r[1]]),vol:true}};
  if(SS.nq) A.nq={name:"NAS100",short:"NAS100",o:SS.nq};
  if(SS.gc) A.gc={name:"GOLD",short:"GOLD",o:SS.gc};
  for(const k in A){let last=null;A[k].c=A[k].o.map(x=>{if(x) last=x[3];return last})}
  return A;
}
function gsChart(S,on,vis,EPU,AS){
  const el=$("#gstv");if(!LW) return null;
  const dates=S.map(r=>r[0]),N=S.length,mob=el.clientWidth<560;
  // EPU 是日曆日資料，對到交易日（取當日或之前最近一筆）
  const epu=new Array(N).fill(null);
  if(EPU&&EPU.length){let j=0;for(let i=0;i<N;i++){while(j+1<EPU.length&&EPU[j+1][0]<=dates[i]) j++;if(EPU[j][0]<=dates[i]) epu[i]=EPU[j][1]}}
  const val=(p,i)=>p.col===undefined?epu[i]:S[i][p.col];
  const PANES: any=[
    {id:"vix",name:"VIX",col:6,dg:2,lines:[20,25,30],ax:[20,30]},
    {id:"pc",name:"看跌看漲比",col:7,dg:2,lines:[.7,.9,1,1.2],ax:[.7,1.2]},
    {id:"adx",name:"ADX",col:8,dg:1,lines:[20,30],ax:[20,30]},
    {id:"epu",name:"政策不確定",dg:0,lines:[200,300],ax:[-1,300]},
  ];
  el.innerHTML=`<div class="gp k" id="gp-k"></div>`+PANES.map(p=>`<div class="gp" id="gp-${p.id}"><div class="pl" id="pl-${p.id}"></div></div>`).join("");
  const base=last=>({autoSize:true,
    layout:{background:{type:"solid",color:"transparent"},textColor:C.mute,fontFamily:"Archivo, Noto Sans TC, sans-serif",fontSize:14,attributionLogo:false},
    grid:{vertLines:{color:"rgba(15,17,20,.04)"},horzLines:{color:"rgba(15,17,20,.045)"}},
    rightPriceScale:{borderVisible:false,minimumWidth:72},
    timeScale:{visible:last,borderColor:"rgba(15,17,20,.2)",rightOffset:4,minBarSpacing:.05},
    crosshair:{mode:0,vertLine:{color:"rgba(15,17,20,.45)",style:2,labelBackgroundColor:"#0f1114",labelVisible:last},horzLine:{color:"rgba(15,17,20,.3)",style:2,labelBackgroundColor:"#0f1114"}},
    handleScale:{axisPressedMouseMove:{time:true,price:false}},localization:{locale:"zh-TW",dateFormat:"yyyy/MM/dd"}});
  const wins=[];[1,2,3].forEach(k=>on[k].forEach(i=>{const j=Math.min(i+21,N-1);wins.push({k,i,j})}));
  const spans=[];[1,2,3].forEach(k=>{let cur=null;wins.filter(w=>w.k===k).forEach(w=>{if(cur&&w.i<=cur.j){cur.j=Math.max(cur.j,w.j);cur.n++}else{cur&&spans.push(cur);cur={k,i:w.i,j:w.j,n:1}}});cur&&spans.push(cur)});
  spans.forEach(x=>{x.from=dates[x.i];x.to=dates[x.j]});
  class Bands{ [k: string]: any;
    constructor(strip){this.strip=strip}
    attached(p){this.chart=p.chart;this.req=p.requestUpdate}
    detached(){}updateAllViews(){}
    paneViews(){const self=this;return[{zOrder:()=>"bottom",renderer:()=>({draw:t=>self.draw(t),drawBackground:()=>{}})}]}
    draw(target){
      const ts=this.chart.timeScale();
      target.useBitmapCoordinateSpace(({context:ctx,bitmapSize:bs,horizontalPixelRatio:hr,verticalPixelRatio:vr})=>{
        spans.filter(w=>vis(w.k)).forEach(w=>{
          const x0=ts.timeToCoordinate(w.from),x1=ts.timeToCoordinate(w.to);if(x0===null||x1===null) return;
          const a=Math.round(x0*hr),wd=Math.max(2*hr,Math.round(x1*hr)-a),col=GCOL[w.k];
          ctx.fillStyle=col+"1c";ctx.fillRect(a,0,wd,bs.height);
          if(this.strip){ctx.fillStyle=col+"99";ctx.fillRect(a,bs.height-4*vr,wd,4*vr)}
        });
      });
    }
  }
  // K 線窗格
  const kb=base(false);kb.layout={...kb.layout,attributionLogo:true};
  const kc=LW.createChart($("#gp-k"),{...kb,rightPriceScale:{mode:1,borderVisible:false,minimumWidth:72,entireTextOnly:true,scaleMargins:{top:.08,bottom:.2}}});
  const cs=kc.addSeries(LW.CandlestickSeries,{upColor:"#fff",borderUpColor:C.ink,wickUpColor:C.ink,downColor:C.ink,borderDownColor:C.ink,wickDownColor:C.ink,priceLineColor:"rgba(15,17,20,.5)",priceLineStyle:2,priceFormat:{type:"price",precision:0,minMove:1}});
  let asset="spx";
  const candles=k=>AS[k].o.map((x,i)=>x?{time:dates[i],open:x[0],high:x[1],low:x[2],close:x[3]}:{time:dates[i]});
  cs.setData(candles(asset));
  // 整數刻度太靠近現價標籤就不寫，避免被黑標切掉一半
  let tagOn=true;const near=v=>{if(!tagOn||v%50) return false;const c=AS[asset].c[N-1],a=cs.priceToCoordinate(v),b=cs.priceToCoordinate(c);return a!=null&&b!=null&&Math.abs(a-b)<19};
  cs.applyOptions({priceFormat:{type:"custom",minMove:1,formatter:v=>near(v)?"":String(Math.round(v))}});
  const vs=kc.addSeries(LW.HistogramSeries,{priceScaleId:"v",priceFormat:{type:"volume"},lastValueVisible:false,priceLineVisible:false});
  kc.priceScale("v").applyOptions({scaleMargins:{top:.84,bottom:0},visible:false});
  vs.setData(S.map((r,i)=>r[9]==null?{time:r[0]}:{time:r[0],value:r[9],color:i&&r[1]<S[i-1][1]?"rgba(15,17,20,.22)":"rgba(15,17,20,.11)"}));
  const bands=[new Bands(true)];cs.attachPrimitive(bands[0]);
  const mk=LW.createSeriesMarkers(cs,[]);
  const marks=()=>mk.setMarkers(spans.filter(w=>vis(w.k)).sort((a,b)=>a.i-b.i).map(w=>({time:dates[w.i],position:"aboveBar",color:GCOL[w.k],shape:"arrowDown",size:.7,...(w.n>1?{text:String(w.n)}:{})})));
  marks();
  const charts=[kc],sers=[cs],vals=[i=>AS[asset].c[i]],lows=[];
  PANES.forEach((p,n)=>{
    const ch=LW.createChart($("#gp-"+p.id),{...base(n===PANES.length-1),rightPriceScale:{borderVisible:false,minimumWidth:72,entireTextOnly:true,scaleMargins:{top:.3,bottom:.07}}});
    const se=ch.addSeries(LW.LineSeries,{color:C.ink,lineWidth:1.4,priceLineVisible:false,lastValueVisible:false,crosshairMarkerRadius:3,priceFormat:{type:"custom",minMove:.01,formatter:v=>p.ax.some(a=>Math.abs(a-v)<1e-6)||v>=p.ax[1]*1.5?String(+v.toFixed(2)):""}});
    ch.applyOptions({crosshair:{horzLine:{labelVisible:false}}});   // 數值看左上；刻度只留門檻，窄窗格才不會互蓋
    se.setData(S.map((r,i)=>{const v=val(p,i);return v==null?{time:r[0]}:{time:r[0],value:v}}));
    p.lines.forEach(v=>{const l=se.createPriceLine({price:v,color:"rgba(15,17,20,.38)",lineWidth:1,lineStyle:2,axisLabelVisible:p.ax.includes(v),axisLabelColor:"#fff",axisLabelTextColor:C.mute,title:""});if(v===p.ax[0]) lows.push(l)});
    const b=new Bands(false);se.attachPrimitive(b);bands.push(b);
    charts.push(ch);sers.push(se);vals.push(i=>val(p,i));p.ch=ch;
  });
  // 時間軸與十字線同步
  let lock=false;
  charts.forEach(TIP.edge);
  charts.forEach(c=>c.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(lock||!r) return;lock=true;charts.forEach(o=>o!==c&&o.timeScale().setVisibleLogicalRange(r));lock=false}));
  const idx=new Map<any,any>(dates.map((d,i)=>[d,i]));
  const key=t=>typeof t==="string"?t:`${t.year}-${String(t.month).padStart(2,"0")}-${String(t.day).padStart(2,"0")}`;
  const f=(v,d)=>v==null?"—":fmt(v,d);
  const show=i=>{const r=S[i];if(!r) return;
    const A: any=AS[asset],c=A.c,o=A.o[i],dg=c[i]>=1000?0:1;
    const w=wins.filter(w=>vis(w.k)&&i>=w.i&&i<=w.j&&c[w.i]!=null).map(w=>`<span class="ph" style="background:${GCOL[w.k]}">${GN[w.k]} 第 ${i-w.i} 日 ${pf(c[i]/c[w.i]-1)}</span>`).join("");
    $("#gsohlc").innerHTML=`<b>${esc(A.name)}</b><span>${md(r[0])}</span>${o?`<span>開 <b>${fmt(o[0],dg)}</b></span><span>高 <b>${fmt(o[1],dg)}</b></span><span>低 <b>${fmt(o[2],dg)}</b></span><span>收 <b>${fmt(o[3],2)}</b></span>`:`<span>收 <b>${fmt(c[i],2)}</b></span>`}${w}`;
    PANES.forEach(p=>{$("#pl-"+p.id).innerHTML=`${p.name}<b>${f(val(p,i),p.dg)}</b>`});
  };
  show(N-1);
  // 看歷史價位時先收起現價標籤，避免兩個黑標疊字
  const priceTag=v=>{if(v!==tagOn){tagOn=v;cs.applyOptions({lastValueVisible:v})}};
  let syncing=false;
  charts.forEach((c,ci)=>c.subscribeCrosshairMove(p=>{
    if(syncing) return;syncing=true;priceTag(!(p&&p.time));
    if(!p||!p.time){charts.forEach(o=>o!==c&&o.clearCrosshairPosition());show(N-1)}
    else{const i=idx.get(key(p.time));if(i!==undefined){show(i);charts.forEach((o,oi)=>{if(o===c) return;const v=vals[oi](i);v==null?o.clearCrosshairPosition():o.setCrosshairPosition(v,p.time,sers[oi])})}}
    syncing=false}));
  const RG=[["近 1 年",365],["近 5 年",1826],["全期",0]];let rg=mob?0:1;
  $("#gsrange").innerHTML=RG.map((r,k)=>`<button data-k="${k}" aria-pressed="${k===rg}">${r[0]}</button>`).join("");
  const setRange=()=>{const n=RG[rg][1];if(!n){kc.timeScale().fitContent();return}
    const end=dates[N-1],t=new Date(end+"T00:00:00Z");t.setUTCDate(t.getUTCDate()-+n);kc.timeScale().setVisibleRange({from:TIP.from(t,end,$("#gp-k").clientWidth-76),to:end})};
  setRange();
  $("#gsrange").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b) return;rg=+b.dataset.k;
    $("#gsrange").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));setRange()});
  TIP.pick($("#gschips"));TIP.pick($("#gsrange"));
  FULL($(".gschart"),{range:()=>kc.timeScale().getVisibleLogicalRange(),setRange:r=>kc.timeScale().setVisibleLogicalRange(r),change:v=>{lows.forEach(l=>l.applyOptions({axisLabelVisible:!(v&&innerHeight<520)}));
    charts.slice(1).forEach(c=>c.priceScale("right").applyOptions({scaleMargins:v&&innerHeight>=520?{top:.36,bottom:.06}:{top:.3,bottom:.07}}))}});
  return {refresh(){bands.forEach(b=>b.req&&b.req());marks()},
    setAsset(k){const r=kc.timeScale().getVisibleLogicalRange();asset=k;cs.setData(candles(k));marks();vs.applyOptions({visible:!!AS[k].vol});
      if(r) kc.timeScale().setVisibleLogicalRange(r);show(N-1)}};
}
function gsOverlay(P,M,base,sel,on,S,an){
  const el=$("#gsov"),W=Math.max(300,el.clientWidth||520),HH=tall(el,W<460?260:300),L=46,big=FULL&&FULL.ends&&el.closest(".full"),R=big?62:14,T=12,B=HH-34,H=63,ks=sel?[sel]:[1,2,3],
    [lo,hi]=big?FULL.fit([...base,...ks.flatMap(k=>M[k]),...(sel?P[sel].flat():[])].filter(v=>v!=null)).map((v,i)=>i?Math.min(.3,v):Math.max(-.3,v)):[-.1,.1];
  const X=t=>L+(W-L-R)*t/H,Y=v=>B-(B-T)*(Math.max(lo,Math.min(hi,v))-lo)/(hi-lo);
  const pl=a=>a.map((v,t)=>v===null?"":`${X(t).toFixed(1)},${Y(v).toFixed(1)}`).filter(Boolean).join(" ");
  const gs=hi-lo>.3?.1:.05,grid=Array.from({length:Math.floor((hi-lo)/gs+1.001)},(_,i)=>Math.round((Math.ceil(lo/gs-.001)+i)*gs*100)/100).filter(v=>v<=hi+.001).map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v===0?C.line2:C.line}"/><text x="${L-6}" y="${Y(v)+5}" font-size="14" text-anchor="end" fill="${C.mute}">${v>0?"+":v<0?"−":""}${Math.abs(Math.round(v*100))}%</text>`).join("");
  const xa=[0,21,42,63].map(t=>`<text x="${X(t)}" y="${HH-12}" font-size="14" text-anchor="${t===63&&!big?"end":"middle"}" fill="${C.mute}">${t} 日</text><line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${B}" stroke="${t===21?C.line2:"transparent"}" stroke-dasharray="3 4"/>`).join("");
  const thin=sel?P[sel].map(a=>`<polyline points="${pl(a)}" fill="none" stroke="${GCOL[sel]}" stroke-opacity=".22" stroke-width="1.2"/>`).join(""):"";
  el.innerHTML=`<svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="觸發後走勢">${grid}${xa}${thin}
    <polyline points="${pl(base)}" fill="none" stroke="${C.mute}" stroke-width="2" stroke-dasharray="5 5"/>
    ${ks.map(k=>`<polyline points="${pl(M[k])}" fill="none" stroke="${GCOL[k]}" stroke-width="${sel?3:2.5}"/>`).join("")}${big?FULL.ends([[Y(base[H]),pf(base[H]),C.mute],...ks.filter(k=>M[k][H]!=null).map(k=>[Y(M[k][H]),pf(M[k][H]),GCOL[k]])],W-R+8,T,B):""}
    <line class="cur" x1="0" x2="0" y1="${T}" y2="${B}" stroke="${C.ink}" opacity="0"/></svg>`;
  attachHover(el,el.querySelector("svg"),x=>{
    const t=Math.max(0,Math.min(H,Math.round((x-L)/(W-L-R)*H)));
    return {x:X(t),y:T+10,html:`觸發後第 ${t} 日<br>${ks.map(k=>`<span style="color:${k===2?"#c3c9d1":k===1?"#ff8a8f":"#8fb7ff"}">${GN[k]}</span> ${pf(M[k][t])}`).join("<br>")}<br>全期 ${pf(base[t])}`};
  });
  $("#gsovt").innerHTML=`觸發後走勢 <span class="hmeta">${esc(an)}・${sel?`${P[sel].length} 次`:"中位數"}</span>`;
  $("#gsovlg").innerHTML=`${ks.map(k=>`<span class="lgln"><i style="border-color:${GCOL[k]};border-top-width:3px"></i>${GN[k]}${sel?"中位數":""}</span>`).join("")}${sel?`<span class="lgln"><i style="border-color:${GCOL[sel]};opacity:.35"></i>各次</span>`:""}<span class="lgln"><i style="border-color:${C.mute};border-top-style:dashed"></i>全期</span>`;
}
function gsBars(T,an){
  const B=T.base,G=T.g;
  const rows: any=[["21 日報酬中位","h21","med",-.04,.06,pf],["21 日內跌逾 5%","h21","dd5",0,.7,pc0],["63 日上漲比例","h63","up",0,1,pc0]];
  $("#gsbarst").innerHTML=`觸發後與全期對照 <span class="hmeta">${esc(an)}</span>`;
  $("#gsbars").innerHTML=rows.map(([name,h,k,lo,hi,f])=>{
    const vs=[...G.map(x=>x[h][k]),B[h][k]].filter(v=>v!=null);if(Math.min(...vs)>=0) lo=0;if(k!=="up"&&lo===0) hi=Math.max(...vs)*1.15;
    const P=v=>Math.max(0,Math.min(100,(v-lo)/(hi-lo)*100)),z=P(0),bv=B[h][k];
    return `<div class="gbh">${name}<small>全期 ${f(bv)}</small></div>`+G.map(x=>{const v=x[h][k];
      const a=v==null?z:Math.min(P(v),z),w=v==null?0:Math.abs(P(v)-z);
      return `<div class="gbar"><span>${esc(x.name)} <small style="color:var(--dim);font-weight:var(--w-text)">${x[h].n}</small></span><i><u style="left:${a}%;width:${Math.max(w,.6)}%;background:${GCOL[x.k]}"></u><em style="left:${P(bv)}%"></em></i><b style="color:${GCOL[x.k]}">${f(v)}</b></div>`}).join("");
  }).join("");
}
try{render(data("RADAR"))}catch(e){console.error(e);root.querySelector("#errs").innerHTML='<div class="stale">頁面渲染失敗：'+esc(e.message)+'</div>'}
}
