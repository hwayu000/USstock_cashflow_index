import * as LWlib from 'lightweight-charts';
const LW: any = LWlib;   // 搬移來的圖表程式用寬鬆型別
import { TIP } from '../lib/tip';
import { FULL } from '../lib/full';
import { data, onResize } from '../lib/env';

export function mount(root: any) {
const $=(s:string):any=>root.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const C={red:"#e30613",blue:"#0b5fd6",green:"#00875a",amber:"#946000",ink:"#0f1114",mute:"#4a525c",line:"#e4e7eb",line2:"#cdd2d8"};
const BC=["#00875a","#946000","#c2410c","#e30613"];const TK=["#00875a59","#d6960061","#c2410c59","#e3061359"];           // 低／中／偏高／高
function fmt(v?,d?,sign?){
  if(v===null||v===undefined||isNaN(v)) return "—";
  const s=Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
  return (v<0?"−":sign&&v>0?"+":"")+s;
}
const md=d=>{const p=d.split("-");return `${p[0]}/${+p[1]}/${+p[2]}`};
const wd=d=>"日一二三四五六"[new Date(d+"T00:00:00Z").getUTCDay()];
const light=(lv?,name?,v?)=>`<li><i class="${lv}"></i><span>${name}</span><b>${v}</b></li>`;
function debounce(fn,t){let h;return()=>{clearTimeout(h);h=setTimeout(fn,t)}}
const tall=(el,h)=>el.closest(".full")?Math.max(200,el.clientHeight):h;   // 全螢幕時圖高跟著卡片
const bandOf=(v,B)=>v===null||v===undefined?null:B.findIndex(b=>v>=b[0]&&v<b[1]);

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
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px"><defs><linearGradient id="dlg${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.ink}" stop-opacity=".07"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/></linearGradient></defs>${ln}
    <polygon points="${X(0).toFixed(1)},${H} ${pts} ${X(S.length-1).toFixed(1)},${H}" fill="url(#dlg${id})"/>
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

/* ═════ 主資料 ═════ */
function render(D){
  const s=D.sig,B=D.bins,cal=D.cal,bi=s.band,bc=BC[bi],P=v=>Math.max(0,Math.min(100,v));
  const t=new Date(D.updated.replace(" UTC","Z").replace(" ","T"));
  $("#stamp").textContent="更新 "+t.toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false})+"　收盤 "+md(D.asof);
  if(D.stale.length) $("#stamp").classList.add("bad");
  root.style.setProperty("--pc",bc);
  const mon=m=>{const p=m.split("-");return `${p[0]} 年 ${+p[1]} 月`};

  /* 指數卡 */
  const comps=[["債市波動",s.M,"MOVE 指數"],["融資餘額縮水",s.D,"FINRA 借款 3 個月變化"]];
  $("#score").innerHTML=`<div class="bignum"><b>${fmt(s.score,0)}</b><span>/ 100</span><em>${esc(B[bi][2])}<button type="button" class="tipq" id="ztip" aria-label="分區說明">?</button></em>
      <small>前一日 ${fmt(s.scorePrev,0)}（${fmt(s.score-s.scorePrev,1,1)}）${s.monthNew?`，其中 ${fmt(s.dD,1,1)} 來自融資餘額 ${+s.month.slice(5)} 月資料公布`:""}</small></div>
    <div class="scale">
      <div class="track">${B.map((b,k)=>`<span style="width:${Math.min(b[1],100)-b[0]}%;background:${TK[k]}"></span>`).join("")}</div>
      <div class="ptr" style="left:${P(s.score)}%;top:-6px"></div>
      <div class="ticks">${[[0,"0"],[40,"40"],[60,"60"],[75,"75"]].map(x=>`<span style="left:${x[0]}%">${x[1]}</span>`).join("")}</div>
    </div>
    <ul class="comps">${comps.map(c=>`<li><span>${c[0]}<small style="display:block;font:var(--w-text) var(--t-note) var(--mono2);color:var(--mute)">${c[2]}</small></span><i><u style="width:${P(c[1])}%"></u></i><b>${fmt(c[1],0)}</b></li>`).join("")}</ul>`;

  /* 三群人：誰正在縮部位 */
  const cp=D.capex,c0=cp[cp.length-1],c1=cp[cp.length-2],on=id=>D.alerts.find(a=>a.id===id).on;
  const L3: any[]=[["01","借錢買股的人","融資餘額",on("margin")?["red","正在還錢"]:["green","還在加借"],`3 個月 ${fmt(s.d3,1,1)}%`,`${mon(s.month)}，每 1 美元現金對應 ${fmt(s.ratio,2)} 美元借款`],
    ["02","波動控制資金","理論部位",on("vc")?["red","機械式減碼"]:s.vcd<0?["yellow","小幅減碼"]:["green","沒有減碼"],`部位 ${fmt(s.vc,0)}%　10 日 ${fmt(s.vcd,0,1)} 個百分點`,"目標波動 10% ÷ S&amp;P 500 的 21 日實際波動"],
    ["03","雲端業者","資本支出",on("capex")?["red","連兩季放緩"]:c0.g<c1.g?["yellow","增速放慢一季"]:["green","還在加速"],`季增 ${fmt(c1.g,1,1)}% → ${fmt(c0.g,1,1)}%`,`${mon(c0.q)}止，單季 ${fmt(c0.v*10,0)} 億美元`]];
  const lvC={red:C.red,yellow:C.amber,green:C.green};
  $("#layers").innerHTML=`<div class="layers">${L3.map(l=>`<div class="ly"><i>${l[0]}</i><div><b>${l[1]}<small>${l[2]}</small></b><span class="w" style="color:${lvC[l[3][0]]}">${l[3][1]}</span>
      <span class="lv">${l[4]}</span><span class="ln">${l[5]}</span></div></div>`).join("")}</div>`;

  /* 校準表 */
  const per=cal.periods[0],a=per.auc;
  $("#calr").textContent=`${md(per.from)} → ${md(D.asof)}`;
  $("#cal").innerHTML=cal.bins.map((b,k)=>`<tr class="${k===bi?"curbin":""}"><td><span class="bn"><i style="background:${BC[k]}"></i>${esc(b.name)}　<small style="font:var(--w-text) var(--t-note) var(--sans);color:var(--mute)">${b.lo}–${Math.min(b.hi,100)}</small></span></td><td>${fmt(b.share,1)}%</td><td>${fmt(b.d5,1)}%</td><td>${fmt(b.d10,1)}%</td><td>${fmt(b.d10q,1)}%</td></tr>`).join("")
    +`<tr><td><span class="bn" style="color:var(--mute)">全期平均</span></td><td>100%</td><td>${fmt(cal.base.d5,1)}%</td><td>${fmt(cal.base.d10,1)}%</td><td>${fmt(cal.base.d10q,1)}%</td></tr>`;
  $("#calnote").innerHTML=`高區的 10% 回撤集中在 <b>${cal.eps}</b> 段行情，樣本少。`;
  zoneView(cal,bi,per.from);
  if(TIP){TIP.bind($("#ztip"),TIP.zone("delever",cal.bins,cal.base,bi,s.score));
    root.querySelectorAll("#cal tr").forEach((tr,k)=>{if(k<cal.bins.length){const td=tr.querySelector("td .bn");td.insertAdjacentHTML("beforeend",'<button type="button" class="tipq" aria-label="分區說明">?</button>');TIP.bind(td.lastChild,TIP.zone("delever",cal.bins,cal.base,k))}})}

  /* 成分卡：前兩張進指數，後兩張只看狀態 */
  const card=(n,name,lab,val,col,hint,sp)=>`<article class="card sig"><h3><i>${n}</i>${name}</h3><div class="main"><span>${lab}</span><b style="color:${col}">${val}</b></div><p class="hint" style="margin-top:8px">${hint}</p>${sp}</article>`;
  const m=bandOf(s.M,B),d=bandOf(s.D,B);
  $("#sigs").innerHTML=card("01","債市波動 MOVE","5 年百分位",fmt(s.M,0),BC[m],`MOVE <b>${fmt(s.move,1)}</b>`,spark("mv",s.moveS,[],BC[m],1,"近 130 日 MOVE"))
    +card("02","融資餘額 3 個月變化","縮水程度百分位",fmt(s.D,0),BC[d],`3 個月 <b>${fmt(s.d3,1,1)}%</b>　年增 <b>${fmt(s.yoy,1,1)}%</b>`,spark("db",s.debitS,[],BC[d],2,"近 60 個月融資借款（兆美元）"))
    +card("03","借款 ÷ 現金","不進指數",fmt(s.ratio,2),C.ink,"越高，跌下來時能補保證金的錢越少",spark("rt",s.ratioS,[],C.ink,2,"近 60 個月"))
    +card("04","波動控制部位","不進指數",fmt(s.vc,0)+"<small>%</small>",C.ink,`10 日變化 <b>${fmt(s.vcd,0,1)}</b> 個百分點`,spark("vc",s.vcS,[],C.ink,0,"近 130 日理論部位（%）"));
  $("#sigs").classList.add("four");bindSparks();
  if(FULL&&FULL.spark) root.querySelectorAll("#sigs .spark").forEach(x=>FULL.spark(x.closest(".sig"),SPK[x.dataset.id]));

  capChart(cp);onResize(root,debounce(()=>capChart(cp),200));
  if(FULL&&FULL.view) FULL.view($("#cap").closest(".card"),()=>capChart(cp));
  $("#capby").innerHTML=(Object.entries(c0.by) as any[]).sort((x,y)=>y[1]-x[1]).map(([n,v])=>`<li>${esc(n)}<span><b>${fmt(v*10,0)}</b><small>季增 ${fmt((v/c1.by[n]-1)*100,0,1)}%</small></span></li>`).join("");

  D.alerts=D.alerts.filter(a=>!(a.id==="mid"&&D.alerts.some(x=>x.id==="hi"&&x.on)));
  $("#alcount").innerHTML=`<b>${D.alerts.filter(a=>a.on).length}</b> / ${D.alerts.length} 觸發`;
  $("#alerts").innerHTML=[...D.alerts].sort((a,b)=>b.on-a.on||+(a.kind==="good")-+(b.kind==="good")).map(a=>`<div class="al"><div><span class="tag ${a.on?a.kind:""}">${a.on?"觸發中":"未觸發"}</span></div>
    <div class="n">${esc(a.name)}</div><div class="r">${esc(a.rule)}</div><div class="c">${esc(a.now)}</div></div>`).join("");
  $("#srcs").innerHTML=D.sources.map(x=>`<div><b>${esc(x.name)}</b><span class="u">${esc(x.src)}</span>
    <span class="m"><span class="tag ${D.stale.includes(x.name)?"bad":"good"}">${D.stale.includes(x.name)?"停更":"正常"}</span>${esc(x.src.startsWith("FINRA")?mon(x.asof.slice(0,7)):md(x.asof))}</span></div>`).join("");
  if(TIP){TIP.fold($("#alerts"),Math.max(1,D.alerts.filter(a=>a.on).length));TIP.fold($("#srcs"),2);TIP.fold($("#zbars"),5,"看其餘 3 項對照")}
  if(D.stale.length) $("#errs").innerHTML=`<div class="stale">資料停更：${esc(D.stale.join("、"))}，指數可能失準。</div>`;
  chart(D);
}

/* 資本支出：柱＝單季合計，柱頂數字＝季增率 */
function capChart(S){
  const el=$("#cap"),W=Math.max(290,el.clientWidth||700),sm=W<520,X=sm?S.slice(-6):S,H=tall(el,sm?270:320),T=34,Bt=H-34,n=X.length,g=sm?6:12,bw=(W-g*(n-1))/n,mx=Math.max(...X.map(x=>x.v)),Y=v=>(Bt-T)*v/mx;
  const lab=(q,i)=>{const [y,m]=q.split("-");return sm?(m==="03"||i===0?`${y.slice(2)}Q${m/3}`:`Q${m/3}`):`${y.slice(2)} Q${m/3}`};
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="四大雲端單季資本支出與季增率">${X.map((x,i)=>{const h=Y(x.v),l=i*(bw+g),k=i===n-1;
    return `<rect x="${l.toFixed(1)}" y="${(Bt-h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="5" fill="${k?C.ink:"#c3c9d1"}"/>
      <text x="${(l+bw/2).toFixed(1)}" y="${(Bt-h-9).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="400" fill="${x.g<0?C.red:k?C.ink:C.mute}" font-family="Archivo">${fmt(x.g,0,1)}%</text>
      ${h>40?`<text x="${(l+bw/2).toFixed(1)}" y="${Bt-12}" text-anchor="middle" font-size="14" font-weight="500" fill="${k?"#fff":C.ink}" font-family="Archivo">${fmt(x.v*10,0)}</text>`:""}
      <text x="${(l+bw/2).toFixed(1)}" y="${H-10}" text-anchor="middle" font-size="14" font-weight="400" fill="${C.mute}">${lab(x.q,i)}</text>`}).join("")}</svg>`;
}

/* ═════ 指數歷史圖 ═════ */
function chart(D){
  const H=data("DELEVER_HIST"),el=$("#tv"),B=D.bins;
  $("#legend").innerHTML=`<span>上方線＝S&amp;P 500</span><span>下方柱＝去槓桿指數</span>${B.map((b,k)=>`<span style="white-space:nowrap"><i style="background:${BC[k]}"></i>${b[2]}</span>`).join("")}`;
  if(!LW||!H){el.innerHTML='<p style="color:var(--mute);padding:20px">圖表資料載入失敗</p>';return}
  const ch=LW.createChart(el,{autoSize:true,
    layout:{background:{type:"solid",color:"transparent"},textColor:C.mute,fontFamily:"Archivo, Noto Sans TC, sans-serif",fontSize:14},
    grid:{vertLines:{color:"rgba(15,17,20,.05)"},horzLines:{color:"rgba(15,17,20,.05)"}},
    rightPriceScale:{borderColor:"rgba(15,17,20,.2)",scaleMargins:{top:.06,bottom:.3}},
    timeScale:{borderColor:"rgba(15,17,20,.2)",rightOffset:6,minBarSpacing:.3},
    crosshair:{mode:0,vertLine:{color:"rgba(15,17,20,.45)",style:2,labelBackgroundColor:"#0f1114"},horzLine:{color:"rgba(15,17,20,.3)",style:2,labelBackgroundColor:"#0f1114"}},
    handleScale:{axisPressedMouseMove:{time:true,price:false}},
    localization:{locale:"zh-TW",dateFormat:"yyyy/MM/dd"}});
  TIP.edge(ch);
  const line=ch.addSeries(LW.LineSeries,{color:C.ink,lineWidth:2,priceLineColor:"rgba(227,6,19,.7)",priceLineStyle:2});
  const sh=ch.addSeries(LW.HistogramSeries,{priceScaleId:"s",priceLineVisible:false,lastValueVisible:false,base:0,priceFormat:{type:"custom",minMove:1,formatter:v=>Math.round(v)}});
  ch.priceScale("s").applyOptions({scaleMargins:{top:.76,bottom:0},visible:false});
  line.setData(H.spx.map(([d,v])=>({time:d,value:v})));
  if(FULL&&FULL.axis) FULL.axis(line,el,()=>H.spx[H.spx.length-1][1],.76);
  if(FULL&&FULL.bars) FULL.bars(ch,line,sh,el,.76,[[50],[100],[75],[25]]);
  sh.setData(H.score.map(([d,v])=>({time:d,value:v,color:BC[bandOf(v,B)]+"cc"})));
  const smap=new Map<any,any>(H.score),pmap=new Map<any,any>(H.spx),dates=H.spx.map(x=>x[0]);
  const RG=[["近 1 年",365],["近 3 年",1095],["全部",0]];let rg=el.clientWidth<560?0:1;
  $("#ranges").innerHTML=RG.map((r,k)=>`<button data-k="${k}" aria-pressed="${k===rg}">${r[0]}</button>`).join("");
  function setRange(){
    const n=RG[rg][1];if(!n){ch.timeScale().fitContent();return}
    const end=dates[dates.length-1],t=new Date(end+"T00:00:00Z");t.setUTCDate(t.getUTCDate()-+n);
    ch.timeScale().setVisibleRange({from:TIP.from(t,end,ch.timeScale().width()),to:end});
  }
  function show(d){const v=smap.get(d),b=bandOf(v,B);
    $("#ohlc").innerHTML=`<b>S&amp;P 500</b><span>${md(d)}</span><span>收 <b>${fmt(pmap.get(d),2)}</b></span><span>指數 <b style="color:${b===null?C.mute:BC[b]}">${v===undefined?"—":fmt(v,0)}</b></span>`}
  ch.subscribeCrosshairMove(p=>show(p.time||dates[dates.length-1]));
  $("#ranges").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b)return;rg=+b.dataset.k;
    [...$("#ranges").children].forEach((x,k)=>x.setAttribute("aria-pressed",String(k===rg)));setRange()});
  show(dates[dates.length-1]);setRange();
  if(FULL&&FULL.view) FULL(el.closest(".chartcard"),{range:()=>ch.timeScale().getVisibleLogicalRange(),setRange:r=>ch.timeScale().setVisibleLogicalRange(r)});
}

/* 指數落在各區之後：S&P 500 走勢中位（0–63 日）＋四分位帶，對照全期。樣本與校準表相同（回測起點後每一天）。 */
function zoneView(cal,cur,from){
  const H=data("DELEVER_HIST");if(!H||!H.spx) return;
  const sc=new Map<any,any>(H.score),D=H.spx.filter(x=>x[0]>=from),N=D.length,c=D.map(x=>x[1]),z=D.map(x=>{const v=sc.get(x[0]);return v==null?null:v<40?0:v<60?1:v<75?2:3});
  const HZ=63,NM=["低","中","偏高","高"];
  const q=(a,p)=>{const b=a.slice().sort((x,y)=>x-y),n=b.length;if(!n) return null;const k=(n-1)*p,f=Math.floor(k);return b[f]+(b[Math.min(n-1,f+1)]-b[f])*(k-f)};
  const pathStat=idx=>Array.from({length:HZ+1},(_,t)=>{const v=idx.filter(i=>i+t<N).map(i=>c[i+t]/c[i]-1);return [q(v,.25),q(v,.5),q(v,.75)]});
  const all=[...Array(N).keys()],by: any=[0,1,2,3].map(k=>all.filter(i=>z[i]===k));
  const PS=by.map(pathStat),PB=pathStat(all);
  const st=idx=>{const a=idx.filter(i=>i+21<N),b=idx.filter(i=>i+63<N);
    const dd=a.map(i=>Math.min(...c.slice(i+1,i+22))/c[i]-1);
    return {n:a.length,med:q(a.map(i=>c[i+21]/c[i]-1),.5),dd5:dd.filter(x=>x<=-.05).length/(a.length||1),dd10:dd.filter(x=>x<=-.1).length/(a.length||1),up:b.filter(i=>c[i+63]>c[i]).length/(b.length||1)}};
  const SB=by.map(st),SA=st(all);
  let sel=cur==null?-1:cur;   // -1＝全部
  $("#zchips").innerHTML=([[-1,"全部"],...NM.map((n,k)=>[k,n])] as any[]).map(([k,n])=>`<button data-k="${k}" aria-pressed="${k===sel}">${k>=0?`<i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${BC[k]};margin-right:7px"></i>`:""}${n}${k===cur?"・目前":""}</button>`).join("");
  const draw=()=>{
    const el=$("#zov"),W=Math.max(300,el.clientWidth||520),HH=tall(el,W<460?260:300),L=46,big=FULL&&FULL.ends&&el.closest(".full"),R=big?62:14,T=12,B=HH-34,ks=sel>=0?[sel]:[0,1,2,3],
      [lo,hi]=big?FULL.fit([...PB.map(v=>v[1]),...ks.flatMap(k=>PS[k].flatMap(v=>sel>=0?v:[v[1]]))].filter(v=>v!=null)):[-.1,.1];
    const X=t=>L+(W-L-R)*t/HZ,Y=v=>B-(B-T)*(Math.max(lo,Math.min(hi,v))-lo)/(hi-lo);
    const pl=(P,j)=>P.map((v,t)=>v[j]==null?"":`${X(t).toFixed(1)},${Y(v[j]).toFixed(1)}`).filter(Boolean).join(" ");
    const grid=Array.from({length:Math.round((hi-lo)/.05)+1},(_,i)=>Math.round((lo+i*.05)*100)/100).map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v===0?C.line2:C.line}"/><text x="${L-6}" y="${Y(v)+5}" font-size="14" text-anchor="end" fill="${C.mute}">${v>0?"+":v<0?"−":""}${Math.abs(Math.round(v*100))}%</text>`).join("");
    const xa=[0,21,42,63].map(t=>`<text x="${X(t)}" y="${HH-12}" font-size="14" text-anchor="${t===63&&!big?"end":"middle"}" fill="${C.mute}">${t} 日</text><line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${B}" stroke="${t===21?C.line2:"transparent"}" stroke-dasharray="3 4"/>`).join("");
    const band=sel>=0?`<polygon points="${PS[sel].map((v,t)=>`${X(t).toFixed(1)},${Y(v[2]).toFixed(1)}`).join(" ")} ${PS[sel].map((v,t)=>`${X(t).toFixed(1)},${Y(v[0]).toFixed(1)}`).reverse().join(" ")}" fill="#0f1114" fill-opacity=".07"/>`:"";
    el.innerHTML=`<svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="各區之後走勢">${grid}${xa}${band}
      <polyline points="${pl(PB,1)}" fill="none" stroke="${C.mute}" stroke-width="2" stroke-dasharray="5 5"/>
      ${ks.map(k=>`<polyline points="${pl(PS[k],1)}" fill="none" stroke="${BC[k]}" stroke-width="${k===cur?3.2:2.2}"/>`).join("")}${big?FULL.ends([[Y(PB[HZ][1]),fmt(PB[HZ][1]*100,1,1)+"%",C.mute],...ks.map(k=>[Y(PS[k][HZ][1]),fmt(PS[k][HZ][1]*100,1,1)+"%",BC[k]])],W-R+8,T,B):""}
      <line class="cur" x1="0" x2="0" y1="${T}" y2="${B}" stroke="${C.ink}" opacity="0"/></svg>`;
    attachHover(el,el.querySelector("svg"),x=>{const t=Math.max(0,Math.min(HZ,Math.round((x-L)/(W-L-R)*HZ)));
      return {x:X(t),y:T+10,html:`之後第 ${t} 日<br>${ks.map(k=>`${NM[k]}區 ${fmt(PS[k][t][1]*100,1,1)}%`).join("<br>")}<br>全期 ${fmt(PB[t][1]*100,1,1)}%`}});
    $("#zovt").innerHTML=`各區之後走勢 <span class="hmeta">S&amp;P 500・中位數${sel>=0?"・中間 50%":""}</span>`;
    $("#zovlg").innerHTML=ks.map(k=>`<span class="lgln"><i style="border-color:${BC[k]};border-top-width:3px"></i>${NM[k]}區</span>`).join("")+(sel>=0?`<span class="lgln"><i style="border:0;height:10px;background:#0f1114;opacity:.12"></i>中間 50%</span>`:"")+`<span class="lgln"><i style="border-color:${C.mute};border-top-style:dashed"></i>全期</span>`;
  };
  draw();onResize(root,debounce(draw,200));
  if(FULL&&FULL.view){FULL.view($("#zov").closest(".card"),draw);FULL.view($("#zbars").closest(".card"))}
  $("#zchips").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b) return;sel=+b.dataset.k;$("#zchips").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));draw()});
  const pf=v=>v==null?"—":fmt(v*100,1,1)+"%",pc=v=>v==null?"—":fmt(v*100,0)+"%";
  const rows: any=[["21 日報酬中位","med",-.02,.03,pf],["21 日內跌逾 5%","dd5",0,.4,pc],["21 日內跌逾 10%","dd10",0,.2,pc],["63 日上漲比例","up",0,1,pc]];
  $("#zbm").textContent=`${md(from)} 起`;
  $("#zbars").innerHTML=rows.map(([name,k,lo,hi,f])=>{const vs=[...SB,SA].map(x=>x[k]).filter(v=>v!=null);if(Math.min(...vs)>=0) lo=0;if(k!=="up") hi=Math.max(...vs)*1.15;const P=v=>Math.max(0,Math.min(100,(v-lo)/(hi-lo)*100)),zz=P(0),bv=SA[k];
    return `<div class="gbh">${name}<small>全期 ${f(bv)}</small></div>`+SB.map((x,i)=>{const v=x[k],a=Math.min(P(v),zz),w=Math.abs(P(v)-zz);
      return `<div class="gbar${i===cur?" cur":""}"><span>${NM[i]}區</span><i><u style="left:${a}%;width:${Math.max(w,.6)}%;background:${BC[i]}"></u><em style="left:${P(bv)}%"></em></i><b style="color:${BC[i]}">${f(v)}</b></div>`}).join("")}).join("");
}
try{render(data("DELEVER"))}catch(e){console.error(e);root.querySelector("#errs").innerHTML='<div class="stale">頁面渲染失敗：'+esc(e.message)+'</div>'}
}
