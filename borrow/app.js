(function(){
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const C={red:"#e30613",blue:"#0b5fd6",green:"#00875a",amber:"#946000",ink:"#0f1114",mute:"#5c6570",line:"#e4e7eb",line2:"#cdd2d8"};
const BC=["#00875a","#946000","#c2410c","#e30613"];           // 低／中／偏高／高
function fmt(v,d,sign){
  if(v===null||v===undefined||isNaN(v)) return "—";
  const s=Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
  return (v<0?"−":sign&&v>0?"+":"")+s;
}
const md=d=>{const p=d.split("-");return `${p[0]}/${+p[1]}/${+p[2]}`};
const wd=d=>"日一二三四五六"[new Date(d+"T00:00:00Z").getUTCDay()];
const light=(lv,name,v)=>`<li><i class="${lv}"></i><span>${name}</span><b>${v}</b></li>`;
function debounce(fn,t){let h;return()=>{clearTimeout(h);h=setTimeout(fn,t)}}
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
function spark(id,S,lines,color,d,cap){
  if(!S||S.length<2) return "";
  SPK[id]={S,d};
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
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px"><defs><linearGradient id="g${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.ink}" stop-opacity=".07"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/></linearGradient></defs>${ln}
    <polygon points="${X(0).toFixed(1)},${H} ${pts} ${X(S.length-1).toFixed(1)},${H}" fill="url(#g${id})"/>
    <polyline points="${pts}" fill="none" stroke="${C.ink}" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <line class="cur" x1="0" x2="0" y1="0" y2="${H}" stroke="${C.red}" stroke-width="1" opacity="0" vector-effect="non-scaling-stroke"/>
    <circle cx="${X(S.length-1).toFixed(1)}" cy="${Y(L[1]).toFixed(1)}" r="5" fill="${color}" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>${lb}</div>
    <div class="cap"><span class="tipL">${esc(cap)}</span><span>最新 <b>${fmt(L[1],d)}</b></span></div></div>`;
}
function bindSparks(){
  document.querySelectorAll(".spark").forEach(c=>{
    const {S,d}=SPK[c.dataset.id],svg=c.querySelector("svg"),cur=c.querySelector(".cur"),tl=c.querySelector(".tipL"),def=tl.textContent;
    svg.addEventListener("pointermove",e=>{
      const b=svg.getBoundingClientRect(),k=Math.max(0,Math.min(S.length-1,Math.round((e.clientX-b.left)/b.width*(S.length-1))));
      const x=6+388*k/(S.length-1);cur.setAttribute("x1",x);cur.setAttribute("x2",x);cur.setAttribute("opacity","1");
      tl.textContent=md(S[k][0])+"　"+fmt(S[k][1],d);
    });
    svg.addEventListener("pointerleave",()=>{cur.setAttribute("opacity","0");tl.textContent=def});
  });
}

/* ═════ 主資料 ═════ */
function render(D,G){
  const s=D.sig,B=D.bins,cal=D.cal,bi=s.band,bc=bi===null?C.mute:BC[bi],P=v=>Math.max(0,Math.min(100,v));
  const t=new Date(D.updated.replace(" UTC","Z").replace(" ","T"));
  const st=$("#stamp");
  st.textContent=(isNaN(t)?D.updated:"更新 "+t.toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}))+"　收盤 "+md(D.asof);
  if(D.stale.length) st.classList.add("bad");
  document.documentElement.style.setProperty("--pc",bc);

  /* 指數卡 */
  const cb=bi===null?null:cal.bins[bi];
  const comps=[["高收益對公債",s.A,"HYG ÷ IEF 落後幅度"],["高收益對投資級",s.C,"HYG ÷ LQD 落後幅度"]];
  $("#score").innerHTML=`<div class="bignum"><b>${fmt(s.score,0)}</b><span>/ 100</span><em>${bi===null?"":esc(B[bi][2])+'<button type="button" class="tipq" id="ztip" aria-label="分區說明">?</button>'}</em>
      <small>前一日 ${fmt(s.scorePrev,0)}（${fmt(s.score-s.scorePrev,1,1)}）</small></div>
    <div class="scale">
      <div class="track">${B.map((b,k)=>`<span style="width:${Math.min(b[1],100)-b[0]}%;background:${BC[k]}59"></span>`).join("")}</div>
      <div class="ptr" style="left:${P(s.score)}%;top:-6px"></div>
      <div class="ticks">${[[0,"0"],[40,"40"],[60,"60"],[75,"75"]].map(x=>`<span style="left:${x[0]}%">${x[1]}</span>`).join("")}</div>
    </div>
    <ul class="comps">${comps.map(c=>`<li><span>${c[0]}<small style="display:block;font:500 13px var(--mono2);color:var(--mute)">${c[2]}</small></span><i><u style="width:${P(c[1])}%"></u></i><b>${fmt(c[1],0)}</b></li>`).join("")}</ul>
`;

  /* 三層儀表：管道 → 價格 → 信用（節目的判斷順序） */
  const sp=G&&G.indicators?G.indicators.find(i=>i.id==="spread"):null;
  const pipe=sp?{lv:sp.level,v:`SOFR − IORB ${fmt(sp.value,1,1)} bp`,w:{red:"錢不夠",yellow:"偏緊",green:"錢夠"}[sp.level]||"—",n:`錢荒分頁：${esc(G.regime||"")}`}:{lv:"gray",v:"錢荒資料未載入",w:"—",n:""};
  const rr=s.rate||"—",rlv=rr.startsWith("短端")?"red":rr.startsWith("長端")?"yellow":"green";
  const price={lv:rlv,v:`2 年 ${fmt(s.d2,0,1)}bp　10 年 ${fmt(s.d10,0,1)}bp`,w:rr.split("：")[0],n:`21 日變化；隱含通脹 ${fmt(s.dbei,0,1)}bp`};
  const clv=bi>=3?"red":bi>=2?"yellow":"green";
  const credit={lv:clv,v:`借錢成本指數 ${fmt(s.score,0)}`,w:{red:"貴在低評等",yellow:"低評等轉貴",green:"信用平穩"}[clv],n:`高收益落後公債第 ${fmt(s.A,0)}、落後投資級第 ${fmt(s.C,0)} 百分位`};
  const L3=[["01","管道層","錢夠不夠",pipe],["02","價格層","是不是加息預期",price],["03","信用層","貴在誰身上",credit]];
  const lvC={red:C.red,yellow:C.amber,green:C.green,gray:C.mute};
  $("#layers").innerHTML=`<div class="layers">${L3.map(l=>`<div class="ly"><i>${l[0]}</i><div><b>${l[1]}<small>${l[2]}</small></b><span class="w" style="color:${lvC[l[3].lv]}">${esc(l[3].w)}</span>
      <span class="lv">${l[3].v}</span><span class="ln">${l[3].n}</span></div></div>`).join("")}</div>`;

  /* 校準表 */
  const per=cal.periods[0];
  $("#calr").textContent=`${md(per.from)} → ${md(D.asof)}`;
  $("#cal").innerHTML=cal.bins.map((b,k)=>`<tr class="${k===bi?"curbin":""}"><td><span class="bn"><i style="background:${BC[k]}"></i>${esc(b.name)}　<small style="font:600 14px var(--sans);color:var(--mute)">${b.lo}–${Math.min(b.hi,100)}</small></span></td><td>${fmt(b.share,1)}%</td><td>${fmt(b.d5,1)}%</td><td>${fmt(b.d10,1)}%</td></tr>`).join("")
    +`<tr><td><span class="bn" style="color:var(--mute)">全期平均</span></td><td>100%</td><td>${fmt(cal.base.d5,1)}%</td><td>${fmt(cal.base.d10,1)}%</td></tr>`;
  const a=per.auc;
  $("#calnote").innerHTML=`AUC（21 日回撤 &gt;10%）指數 <b>${fmt(a.score[1],2)}</b>　三成分版 <b>${fmt(a.score3[1],2)}</b>　2 年期上升 <b>${fmt(a.Bp[1],2)}</b>＊　<a href="機制說明.html#idx">機制說明</a>`;

  zoneView(cal,bi,per.from);
  if(window.TIP){TIP.bind($("#ztip"),TIP.zone("borrow",cal.bins,cal.base,bi,s.score));
    document.querySelectorAll("#cal tr").forEach((tr,k)=>{if(k<cal.bins.length){const td=tr.querySelector("td .bn");td.insertAdjacentHTML("beforeend",'<button type="button" class="tipq" aria-label="分區說明">?</button>');TIP.bind(td.lastChild,TIP.zone("borrow",cal.bins,cal.base,k))}})}

  /* 成分卡 */
  const cards=[
    ["01","高收益對公債",s.A,s.aS,`HYG ÷ IEF 21 日 <b>${fmt(-s.Araw,2,1)}%</b>`,"高收益債總報酬落後同期公債越多，代表信用利差在擴大、低評等借錢變貴。","Yahoo Finance HYG、IEF 還原收盤"],
    ["02","高收益對投資級",s.C,s.cS,`HYG ÷ LQD 21 日 <b>${fmt(-s.Craw,2,1)}%</b>`,"低評等落後高評等越多，代表壓力集中在最需要借錢的那一層。","Yahoo Finance HYG、LQD 還原收盤"]];
  let html=cards.map(c=>{const b=bandOf(c[2],B);return `<article class="card sig">
    <h3><i>${c[0]}</i>${c[1]}</h3>
    <div class="main"><span>5 年百分位</span><b style="color:${BC[b]}">${fmt(c[2],0)}</b></div>
    <p class="hint" style="margin-top:8px">${c[4]}</p>
    ${spark("s"+c[0],c[3],[[75,"75",C.red]],BC[b],0,"近 130 日百分位")}
    </article>`}).join("");
  html+=`<article class="card sig">
    <h3><i>03</i>利率重估＊</h3>
    <div class="main"><span>21 日判讀</span><b style="font-size:30px;color:${lvC[rlv]}">${esc(rr.split("：")[1]||rr)}</b></div>
    <p class="hint" style="margin-top:8px">2 年 <b>${fmt(s.y2,2)}%</b>（${fmt(s.d2,0,1)}bp）　10 年 <b>${fmt(s.y10,2)}%</b>（${fmt(s.d10,0,1)}bp）　隱含通脹 <b>${fmt(s.bei,2)}%</b>（${fmt(s.dbei,0,1)}bp）</p>
    ${spark("y2",s.y2S,[],C.ink,2,"近 130 日 2 年期殖利率")}
    </article>`;
  if(D.ice){
    const cc=D.ice.ccc,hy=D.ice.hy,ccl=cc[cc.length-1][1];
    html+=`<article class="card sig"><h3><i>04</i>ICE 信用利差</h3>
      <div class="main"><span>CCC 及以下 OAS</span><b style="color:${ccl<D.params.CCC_STABLE?C.green:C.red}">${fmt(ccl,2)}<small>%</small></b></div>
      <p class="hint" style="margin-top:8px">高收益 OAS <b>${fmt(hy[hy.length-1][1],2)}%</b>　節目企穩線：CCC 回到 <b>${D.params.CCC_STABLE}%</b> 以下</p>
      ${spark("ccc",cc,[[D.params.CCC_STABLE,"企穩線",C.green]],ccl<D.params.CCC_STABLE?C.green:C.red,2,"近 130 日 CCC OAS")}
      </article>`;
  }else{
    html+=`<article class="card sig"><h3><i>04</i>ICE 信用利差</h3>
      <div class="main"><span>CCC 及以下 OAS</span><b style="font-size:30px;color:${C.mute}">待金鑰</b></div>
      <p class="hint" style="margin-top:8px">節目企穩線：CCC 回到 <b>${D.params.CCC_STABLE}%</b> 以下。設定 FRED API 金鑰後顯示。</p>
      </article>`;
  }
  $("#sigs").innerHTML=html;$("#sigs").classList.add("four");
  bindSparks();

  /* 結算日曆：本月起 3 個月月曆格（只列週一至週五） */
  const big=D.params.SETTLE_BIG,SD=new Map(D.settle.map(x=>[x.d,x]));
  const ymd=t=>t.toISOString().slice(0,10),T0=D.updated?new Date(Date.parse(D.updated.replace(" UTC","Z").replace(" ","T"))||Date.now()):new Date();
  const today=new Date(Date.now()+8*3600e3).toISOString().slice(0,10);   // 台北日期
  const tot=x=>x?(x.coupon||0)+(x.coupon_est||0)+(x.bill||0)+(x.bill_est||0):0;
  const cpn=x=>x?(x.coupon||0)+(x.coupon_est||0):0;
  const mx=Math.max(1,...D.settle.map(tot));
  // 觀察日：稅款繳納日（1、4、6、9、12 月 15 日，遇假日順延）、季末與年末（遇假日提前）
  const obs=new Map();const bd=(t,dir)=>{while(t.getUTCDay()===0||t.getUTCDay()===6) t.setUTCDate(t.getUTCDate()+dir);return ymd(t)};
  const y0=+today.slice(0,4);
  for(const y of [y0,y0+1]){[1,4,6,9,12].forEach(m=>obs.set(bd(new Date(Date.UTC(y,m-1,15)),1),"稅款繳納日"));[3,6,9,12].forEach(m=>obs.set(bd(new Date(Date.UTC(y,m,0)),-1),m===12?"年末報表日":"季末報表日"))}
  const m0=new Date(Date.UTC(+today.slice(0,4),+today.slice(5,7)-1,1));
  const months=[0,1,2].map(k=>new Date(Date.UTC(m0.getUTCFullYear(),m0.getUTCMonth()+k,1)));
  const amtS=(a,e)=>{const t=(a||0)+(e||0);return t?`${e&&!a?"約 ":""}${fmt(t,0)} 億`:"—"};
  $("#stl").innerHTML=months.map(M=>{
    const y=M.getUTCFullYear(),m=M.getUTCMonth(),n=new Date(Date.UTC(y,m+1,0)).getUTCDate();
    const lead=(M.getUTCDay()+6)%7;   // 週一=0
    let cells=lead<5?Array(lead).fill('<div class="dc x"></div>'):[],sum=0;
    for(let d=1;d<=n;d++){const t=new Date(Date.UTC(y,m,d)),w=t.getUTCDay();if(w===0||w===6) continue;
      const k=ymd(t),x=SD.get(k),hot=cpn(x)>=big,past=k<today;sum+=tot(x);
      const bar=(v,e,c)=>v||e?`<u class="${c}${e&&!v?" e":""}" style="height:${Math.max(6,Math.round((v+e)/mx*100))}%"></u>`:"";
      cells.push(`<button type="button" class="dc${x?" has":""}${hot?" hot":""}${past?" past":""}${k===today?" today":""}" data-d="${k}"${x||obs.has(k)?"":" disabled"} aria-label="${md(k)}"><b>${d}</b>${obs.has(k)?'<i class="ob"></i>':""}
        <span class="st">${x?bar(x.coupon||0,x.coupon_est||0,"c")+bar(x.bill||0,x.bill_est||0,"b"):""}</span></button>`)}
    return `<div class="mon"><h4>${y} 年 ${m+1} 月<small>${sum?fmt(sum,0)+" 億":""}</small></h4><div class="mg">${["一","二","三","四","五"].map(w=>`<div class="wd">${w}</div>`).join("")}${cells.join("")}</div></div>`}).join("");
  $("#stllg").innerHTML=`<span><i style="background:var(--ink)"></i>附息債</span><span><i style="background:#9aa3ad"></i>短券</span><span><i style="background:repeating-linear-gradient(135deg,#fff 0 2px,#9aa3ad 2px 5px)"></i>估</span><span><i style="background:#fff;box-shadow:inset 0 0 0 2px var(--red)"></i>附息債 ≥ ${fmt(big,0)} 億</span><span><i style="background:#d69600;border-radius:50%;width:8px;height:8px"></i>觀察日</span>`;
  const fut=D.settle.filter(x=>x.d>=today),sumF=fut.reduce((a,x)=>a+tot(x),0);
  $("#stlmeta").innerHTML=`未來 <b>${fut.length}</b> 個結算日・<b>${fmt(sumF,0)}</b> 億`;
  const det=k=>{const x=SD.get(k);
    document.querySelectorAll("#stl .dc.sel").forEach(e=>e.classList.remove("sel"));const c=document.querySelector(`#stl .dc[data-d="${k}"]`);c&&c.classList.add("sel");
    $("#stldet").innerHTML=`<h4>${md(k)}（${wd(k)}）${x?`<span>附息債 <b>${amtS(x.coupon,x.coupon_est)}</b></span><span>短券 <b>${amtS(x.bill,x.bill_est)}</b></span>`:""}</h4>
      ${x?`<ul>${x.items.map(i=>`<li class="${/約|待公告/.test(i)?"e":""}">${esc(i)}</li>`).join("")}</ul>`:""}${obs.has(k)?`<p class="obs">${obs.get(k)}</p>`:""}`};
  const first=(fut.find(x=>cpn(x)>=big)||fut[0]||{}).d;
  first?det(first):$("#stldet").remove();
  $("#stl").addEventListener("click",e=>{const b=e.target.closest(".dc[data-d]");if(b&&!b.disabled) det(b.dataset.d)});

  /* 警示與觀察 */
  $("#alcount").innerHTML=`<b>${D.alerts.filter(a=>a.on).length}</b> / ${D.alerts.length} 觸發`;
  $("#alerts").innerHTML=[...D.alerts].sort((a,b)=>b.on-a.on).map(a=>`<div class="al"><div><span class="tag ${a.on?a.kind:""}">${a.on?"觸發中":"未觸發"}</span></div>
    <div class="n">${esc(a.name)}</div><div class="r">${esc(a.rule)}</div><div class="c">${esc(a.now)}</div></div>`).join("");
  const dv=D.diverge,rc=dv.recent.filter(x=>x.lag);
  $("#refs").innerHTML=[
    light(rc.length?"yellow":"gray",`股漲債不跟`,rc.length?rc.map(x=>md(x.d)).join("、"):"近 5 日未出現"),
    light("gray",`單一公司 CDS 與債券殖利率`,"未納入"),
  ].join("");
  $("#srcs").innerHTML=D.sources.map(x=>`<div><b>${esc(x.name)}</b><span class="u">${esc(x.src)}</span>
    <span class="m"><span class="tag ${D.stale.includes(x.name)?"bad":"good"}">${D.stale.includes(x.name)?"停更":"正常"}</span>${esc(md(x.asof))}</span></div>`).join("");
  if(D.stale.length) $("#errs").innerHTML=`<div class="stale">資料停更：${esc(D.stale.join("、"))}，指數可能失準。</div>`;

  chart(D);
}

/* ═════ 指數歷史圖 ═════ */
function chart(D){
  const H=window.BORROW_HIST,LW=window.LightweightCharts,el=$("#tv"),B=D.bins;
  $("#legend").innerHTML=`<span>上方線＝S&amp;P 500</span><span>下方柱＝借錢成本指數</span>${B.map((b,k)=>`<span style="white-space:nowrap"><i style="background:${BC[k]}"></i>${b[2]}</span>`).join("")}`;
  if(!LW||!H){el.innerHTML='<p style="color:var(--mute);padding:20px">圖表資料載入失敗</p>';return}
  const ch=LW.createChart(el,{autoSize:true,
    layout:{background:{type:"solid",color:"transparent"},textColor:C.mute,fontFamily:"Archivo, Noto Sans TC, sans-serif",fontSize:13},
    grid:{vertLines:{color:"rgba(15,17,20,.05)"},horzLines:{color:"rgba(15,17,20,.05)"}},
    rightPriceScale:{borderColor:"rgba(15,17,20,.2)",scaleMargins:{top:.06,bottom:.3}},
    timeScale:{borderColor:"rgba(15,17,20,.2)",rightOffset:6,minBarSpacing:.3},
    crosshair:{mode:0,vertLine:{color:"rgba(15,17,20,.45)",style:2,labelBackgroundColor:"#0f1114"},horzLine:{color:"rgba(15,17,20,.3)",style:2,labelBackgroundColor:"#0f1114"}},
    handleScale:{axisPressedMouseMove:{time:true,price:false}},
    localization:{locale:"zh-TW",dateFormat:"yyyy/MM/dd"}});
  const line=ch.addLineSeries({color:C.ink,lineWidth:2,priceLineColor:"rgba(227,6,19,.7)",priceLineStyle:2});
  const sh=ch.addHistogramSeries({priceScaleId:"s",priceLineVisible:false,lastValueVisible:false,base:0,priceFormat:{type:"custom",minMove:1,formatter:v=>Math.round(v)}});
  ch.priceScale("s").applyOptions({scaleMargins:{top:.76,bottom:0},visible:false});
  line.setData(H.spx.map(([d,v])=>({time:d,value:v})));
  sh.setData(H.score.map(([d,v])=>({time:d,value:v,color:BC[bandOf(v,B)]+"cc"})));
  const smap=new Map(H.score),pmap=new Map(H.spx),dates=H.spx.map(x=>x[0]);
  const RG=[["近 1 年",365],["近 3 年",1095],["全部",0]];let rg=el.clientWidth<560?0:1;
  $("#ranges").innerHTML=RG.map((r,k)=>`<button data-k="${k}" aria-pressed="${k===rg}">${r[0]}</button>`).join("");
  function setRange(){
    const n=RG[rg][1];if(!n){ch.timeScale().fitContent();return}
    const end=dates[dates.length-1],t=new Date(end+"T00:00:00Z");t.setUTCDate(t.getUTCDate()-n);
    ch.timeScale().setVisibleRange({from:t.toISOString().slice(0,10),to:end});
  }
  function show(d){const v=smap.get(d),b=bandOf(v,B);
    $("#ohlc").innerHTML=`<b>S&amp;P 500</b><span>${md(d)}</span><span>收 <b>${fmt(pmap.get(d),2)}</b></span><span>指數 <b style="color:${b===null?C.mute:BC[b]}">${v===undefined?"—":fmt(v,0)}</b></span>`}
  ch.subscribeCrosshairMove(p=>show(p.time||dates[dates.length-1]));
  $("#ranges").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;rg=+b.dataset.k;
    [...$("#ranges").children].forEach((x,k)=>x.setAttribute("aria-pressed",k===rg));setRange()});
  show(dates[dates.length-1]);setRange();
}

/* 指數落在各區之後：S&P 500 走勢中位（0–63 日）＋四分位帶，對照全期。樣本與校準表相同（回測起點後每一天）。 */
function zoneView(cal,cur,from){
  const H=window.BORROW_HIST;if(!H||!H.spx) return;
  const sc=new Map(H.score),D=H.spx.filter(x=>x[0]>=from),N=D.length,c=D.map(x=>x[1]),z=D.map(x=>{const v=sc.get(x[0]);return v==null?null:v<40?0:v<60?1:v<75?2:3});
  const HZ=63,NM=["低","中","偏高","高"];
  const q=(a,p)=>{const b=a.slice().sort((x,y)=>x-y),n=b.length;if(!n) return null;const k=(n-1)*p,f=Math.floor(k);return b[f]+(b[Math.min(n-1,f+1)]-b[f])*(k-f)};
  const pathStat=idx=>Array.from({length:HZ+1},(_,t)=>{const v=idx.filter(i=>i+t<N).map(i=>c[i+t]/c[i]-1);return [q(v,.25),q(v,.5),q(v,.75)]});
  const all=[...Array(N).keys()],by=[0,1,2,3].map(k=>all.filter(i=>z[i]===k));
  const PS=by.map(pathStat),PB=pathStat(all);
  const st=idx=>{const a=idx.filter(i=>i+21<N),b=idx.filter(i=>i+63<N);
    const dd=a.map(i=>Math.min(...c.slice(i+1,i+22))/c[i]-1);
    return {n:a.length,med:q(a.map(i=>c[i+21]/c[i]-1),.5),dd5:dd.filter(x=>x<=-.05).length/(a.length||1),dd10:dd.filter(x=>x<=-.1).length/(a.length||1),up:b.filter(i=>c[i+63]>c[i]).length/(b.length||1)}};
  const SB=by.map(st),SA=st(all);
  let sel=cur==null?-1:cur;   // -1＝全部
  $("#zchips").innerHTML=[[-1,"全部"],...NM.map((n,k)=>[k,n])].map(([k,n])=>`<button data-k="${k}" aria-pressed="${k===sel}">${k>=0?`<i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${BC[k]};margin-right:7px"></i>`:""}${n}${k===cur?"・目前":""}</button>`).join("");
  const draw=()=>{
    const el=$("#zov"),W=Math.max(300,el.clientWidth||520),HH=W<460?260:300,L=46,R=14,T=12,B=HH-34,lo=-.1,hi=.1;
    const X=t=>L+(W-L-R)*t/HZ,Y=v=>B-(B-T)*(Math.max(lo,Math.min(hi,v))-lo)/(hi-lo);
    const pl=(P,j)=>P.map((v,t)=>v[j]==null?"":`${X(t).toFixed(1)},${Y(v[j]).toFixed(1)}`).filter(Boolean).join(" ");
    const ks=sel>=0?[sel]:[0,1,2,3];
    const grid=[-.1,-.05,0,.05,.1].map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v===0?C.line2:C.line}"/><text x="${L-6}" y="${Y(v)+5}" font-size="13" text-anchor="end" fill="${C.mute}">${v>0?"+":""}${Math.round(v*100)}%</text>`).join("");
    const xa=[0,21,42,63].map(t=>`<text x="${X(t)}" y="${HH-12}" font-size="13" text-anchor="middle" fill="${C.mute}">${t}</text><line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${B}" stroke="${t===21?C.line2:"transparent"}" stroke-dasharray="3 4"/>`).join("");
    const band=sel>=0?`<polygon points="${PS[sel].map((v,t)=>`${X(t).toFixed(1)},${Y(v[2]).toFixed(1)}`).join(" ")} ${PS[sel].map((v,t)=>`${X(t).toFixed(1)},${Y(v[0]).toFixed(1)}`).reverse().join(" ")}" fill="${BC[sel]}" fill-opacity=".12"/>`:"";
    el.innerHTML=`<svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="各區之後走勢">${grid}${xa}${band}
      <polyline points="${pl(PB,1)}" fill="none" stroke="${C.mute}" stroke-width="2" stroke-dasharray="5 5"/>
      ${ks.map(k=>`<polyline points="${pl(PS[k],1)}" fill="none" stroke="${BC[k]}" stroke-width="${k===cur?3.2:2.2}"/>`).join("")}
      <line class="cur" x1="0" x2="0" y1="${T}" y2="${B}" stroke="${C.ink}" opacity="0"/></svg>`;
    attachHover(el,el.querySelector("svg"),x=>{const t=Math.max(0,Math.min(HZ,Math.round((x-L)/(W-L-R)*HZ)));
      return {x:X(t),y:T+10,html:`之後第 ${t} 日<br>${ks.map(k=>`${NM[k]}區 ${fmt(PS[k][t][1]*100,1,1)}%`).join("<br>")}<br>全期 ${fmt(PB[t][1]*100,1,1)}%`}});
    $("#zovt").innerHTML=`各區之後走勢 <span class="hmeta">S&amp;P 500・中位數${sel>=0?"・中間 50%":""}</span>`;
    $("#zovlg").innerHTML=ks.map(k=>`<span class="lgln"><i style="border-color:${BC[k]};border-top-width:3px"></i>${NM[k]}區</span>`).join("")+(sel>=0?`<span class="lgln"><i style="border:0;height:10px;background:${BC[sel]};opacity:.2"></i>中間 50%</span>`:"")+`<span class="lgln"><i style="border-color:${C.mute};border-top-style:dashed"></i>全期</span>`;
  };
  draw();window.addEventListener("resize",debounce(draw,200));
  $("#zchips").addEventListener("click",e=>{const b=e.target.closest("button");if(!b) return;sel=+b.dataset.k;$("#zchips").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));draw()});
  const pf=v=>v==null?"—":fmt(v*100,1,1)+"%",pc=v=>v==null?"—":fmt(v*100,0)+"%";
  const rows=[["21 日報酬中位","med",-.02,.03,pf],["21 日內跌逾 5%","dd5",0,.4,pc],["21 日內跌逾 10%","dd10",0,.2,pc],["63 日上漲比例","up",0,1,pc]];
  $("#zbm").textContent=`${md(from)} 起`;
  $("#zbars").innerHTML=rows.map(([name,k,lo,hi,f])=>{const P=v=>Math.max(0,Math.min(100,(v-lo)/(hi-lo)*100)),zz=P(0),bv=SA[k];
    return `<div class="gbh">${name}<small>全期 ${f(bv)}</small></div>`+SB.map((x,i)=>{const v=x[k],a=Math.min(P(v),zz),w=Math.abs(P(v)-zz);
      return `<div class="gbar${i===cur?" cur":""}"><span>${NM[i]}區</span><i><u style="left:${a}%;width:${Math.max(w,.6)}%;background:${BC[i]}"></u><em style="left:${P(bv)}%"></em></i><b style="color:${BC[i]}">${f(v)}</b></div>`}).join("")}).join("");
}
try{render(window.BORROW,window.DASH)}catch(e){console.error(e);document.querySelector("#errs").innerHTML='<div class="stale">頁面渲染失敗：'+esc(e.message)+'</div>'}
})();
