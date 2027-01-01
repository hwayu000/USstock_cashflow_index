import * as LWlib from 'lightweight-charts';
const LW: any = LWlib;   // 搬移來的圖表程式用寬鬆型別
import { TIP } from '../lib/tip';
import { FULL } from '../lib/full';
import { data } from '../lib/env';

export function mount(root: any) {
/* 總覽：錢荒、借錢成本、去槓桿、共識崩塌、博弈態疊在同一條時間軸。
   顏色分工：背景色帶只給博弈態（三組）；錢荒用柱色、三個指數用線色分區，彼此不共用背景，避免撞色。 */
const $=(s:string):any=>root.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const C={red:"#e30613",blue:"#0b5fd6",green:"#00875a",amber:"#d69600",ink:"#0f1114",mute:"#4a525c"};
const BC=["#00875a","#946000","#c2410c","#e30613"],BN=["低","中","偏高","高"];
const zone=v=>v==null?null:v<40?0:v<60?1:v<75?2:3;
const GCOL={1:C.red,2:"#5c6570",3:C.blue},GN={1:"臨界時刻",2:"峰值過後",3:"深水靜默"};
const PH={normal:["平常",C.ink],crunch:["錢荒",C.red],refill:["補水",C.blue],recover:["修復",C.green]},PHN=["normal","crunch","refill","recover"];
function fmt(v?,d?,sign?){if(v===null||v===undefined||isNaN(v)) return "—";const s=Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});return (v<0?"−":sign&&v>0?"+":"")+s}
const md=d=>{const p=d.split("-");return `${p[0]}/${+p[1]}/${+p[2]}`};
const Q=id=>`<button type="button" class="tipq" id="${id}" aria-label="說明">?</button>`;
const pf=x=>x==null?"—":fmt(x*100,1,1)+"%";

function render(){
  const G=data("GSS"),R=data("RADAR"),B=data("BORROW"),BH=data("BORROW_HIST"),D=data("DASH"),H=data("HIST"),L=data("DELEVER"),LH=data("DELEVER_HIST");
  if(!G||!G.s){$("#errs").innerHTML='<div class="stale">資料載入失敗</div>';return}
  const stamps=[D&&D.updated,R&&R.updated,B&&B.updated,L&&L.updated].filter(Boolean).sort();
  const t=Date.parse((stamps[stamps.length-1]||"").replace(" UTC","Z").replace(" ","T"));
  $("#stamp").textContent=isNaN(+t)?"—":"更新 "+new Date(t).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});

  /* 四張狀態卡：各自標資料日期，下方是同區間的歷史結果對照平常 */
  const tiles=[],dd=d=>d?`<time>${md(d).slice(5)}${d?"":""}</time>`:"";
  const tile=(href,name,id,date,col,v,rows,stale)=>tiles.push(`<article class="card tile hov" style="--tc:${col}"><h2><a href="${href}">${name}</a>${Q(id)}${stale?'<time style="color:var(--red)">資料停更</time>':dd(date)}</h2>${v}<dl>${rows}</dl></article>`);
  const idx3=(href?,name?,id?,date?,s?,cal?,stale?,pv?)=>{const z=zone(s.score),b=cal.bins[z];
    tile(href,name,id,date,BC[z],`<div class="v">${fmt(s.score,0)}<small>${BN[z]}</small></div>`,
      `<dt>${pv||"前一日"}</dt><dd>${fmt(s.scorePrev,0)}</dd><dt>21 日內美股跌逾 10%</dt><dd>${fmt(b.d10,1)}%</dd><dt class="b">平常</dt><dd class="b">${fmt(cal.base.d10,1)}%</dd>`,stale)};
  if(D){const by: any={};D.indicators.forEach(i=>by[i.id]=i);const p=PH[PHN[D.phase]],V=D.live;
    tile("#/liquidity","黃金錢荒","t-money",by.spread.date,p[1],`<div class="v w">${p[0]}期</div>`,
      `<dt>${md(V.since).slice(5)} 起</dt><dd>第 ${V.day} 日</dd><dt>隔夜資金利差</dt><dd>${fmt(by.spread.value,1,1)} bp</dd><dt>資金面紅燈</dt><dd>${D.stress}／${D.indicators.filter(i=>i.group==="repo"||i.group==="pipe").length}</dd>`,D.stale.length)}
  if(B&&B.sig) idx3("#/borrow","借錢成本","t-bi",B.asof,B.sig,B.cal,B.stale.length);
  if(L&&L.sig) idx3("#/delever","去槓桿","t-dl",L.asof,L.sig,L.cal,L.stale.length,L.sig.monthNew?`融資 ${+L.sig.month.slice(5)} 月資料公布前`:"");
  if(R&&R.sig) idx3("#/consensus","共識崩塌","t-ci",R.asof,R.sig,R.cal,(R.stale||[]).length);
  $("#tiles").innerHTML=tiles.join("");

  /* 觸發中的警示：四頁彙整；已在高區就不重複列「偏高」 */
  const AL=[[D,"黃金錢荒","#/liquidity"],[B,"借錢成本","#/borrow"],[L,"去槓桿","#/delever"],[R,"共識崩塌","#/consensus"]]
    .flatMap(([X,n,u])=>{const a=X&&X.alerts||[],hi=a.some(x=>x.id==="hi"&&x.on);return a.filter(x=>x.on&&!(x.id==="mid"&&hi)).map(x=>x.id==="settle"?{...x,n:"黃金錢荒",u:"#/liquidity/settle"}:{...x,n,u})});
  AL.sort((a,b)=>+(a.kind==="good")-+(b.kind==="good"));
  $("#onl").innerHTML=AL.length?AL.map(a=>`<li><a href="${a.u}"><i class="${a.kind==="good"?"good":""}"></i><b>${esc(a.name)}<small>${a.n}</small></b><span>${esc(a.now)}</span></a></li>`).join(""):"<li>目前沒有</li>";

  if(R&&R.gs) $("#gsb").innerHTML=R.gs.groups.map(x=>{const cs=x.conds.filter(c=>!c.name.includes("VPIN")),ok=cs.filter(c=>c.ok).length,ms=cs.filter(c=>c.ok===null).length;
    return `<div class="${x.on?"on":""}" style="--gc:${GCOL[x.k]}"><b>${esc(x.name)}${Q("t-gs"+x.k)}</b><p>${ok}／${cs.length}<small>${x.on?"已觸發":"條件成立"}</small></p><span>${x.last?`上次 ${md(x.last)}`:""}${ms?`　${ms} 項缺資料`:""}</span></div>`}).join("");

  if(TIP){const b=id=>root.querySelector("#"+id);
    if(D&&H) TIP.bind(b("t-money"),TIP.money(PHN[D.phase],H.rule,H.episodes));
    if(R&&R.cal) TIP.bind(b("t-ci"),TIP.zone("consensus",R.cal.bins,R.cal.base,zone(R.sig.score),R.sig.score));
    if(B&&B.cal) TIP.bind(b("t-bi"),TIP.zone("borrow",B.cal.bins,B.cal.base,zone(B.sig.score),B.sig.score));
    if(L&&L.cal) TIP.bind(b("t-dl"),TIP.zone("delever",L.cal.bins,L.cal.base,zone(L.sig.score),L.sig.score));
    if(R&&R.gs) R.gs.groups.forEach(x=>TIP.bind(b("t-gs"+x.k),TIP.gs(x.k,x.bt,R.gs.base,"S&P 500")))}

  /* 下一個交易日的振幅、接下來的事件 */
  const RN=data("RANGE");
  if(!RN) $("#rng").hidden=true;
  else{const A: any=RN.assets,wk=d=>{const x=new Date(d+"T00:00:00Z");return `${x.getUTCMonth()+1}/${x.getUTCDate()}（${"日一二三四五六"[x.getUTCDay()]}）`},mx=Math.max(...A.flatMap(a=>[a.hi,a.mid]));
    const top=Math.ceil(mx*2)/2+.5,P=v=>(v/top*100).toFixed(2)+"%";   // 共同刻度，從 0 開始
    // 小山＝過去誤差分布推出的可能性：上下界各含一成，左右寬度不同
    const hill=(a,k)=>{const m=Math.log(a.pred),s1=(m-Math.log(a.lo))/1.2816,s2=(Math.log(a.hi)-m)/1.2816,pt=[];
      for(let x=.02*top;x<=top;x+=top/160){const z=(Math.log(x)-m)/(x<a.pred?s1:s2);pt.push([x,Math.exp(-z*z/2)])}
      const path=q=>q.length?`M${(q[0][0]/top*100).toFixed(2)} 58`+q.map(([x,y])=>`L${(x/top*100).toFixed(2)} ${(58-y*52).toFixed(1)}`).join("")+`L${(q[q.length-1][0]/top*100).toFixed(2)} 58Z`:"";
      return `<svg viewBox="0 0 100 58" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="rh${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(var(--c),.42)" style="stop-color:rgba(var(--c),.42)"/><stop offset="1" style="stop-color:rgba(var(--c),.1)"/></linearGradient></defs><path d="${path(pt)}" style="fill:rgba(var(--c),.07)"/><path d="${path(pt.filter(q=>q[0]>=a.lo&&q[0]<=a.hi))}" fill="url(#rh${k})"/></svg>`};
    const tk=[];for(let v=0;v<=top;v++) tk.push(v);
    $("#rgh").innerHTML=`${wk(RN.next.d)}美股振幅預估${Q("t-rg")}`;
    $("#rg").innerHTML=A.map((a,k)=>`<div class="r"><span class="n">${a.name}${a.id==="gc"?"<small>美股時段</small>":""}</span><span class="p${a.pct>=90?" hot":""}"><b>${fmt(a.pred,1)}%</b><small>約 ${fmt(a.pts[0],0)} ${a.id==="gc"?"美元":"點"}</small></span><span class="w" role="img" aria-label="八成落在 ${fmt(a.lo,1)}% 到 ${fmt(a.hi,1)}%">${tk.map(v=>`<i class="g" style="left:${P(v)}"></i>`).join("")}${hill(a,k)}<i class="a" style="left:${P(a.mid)}"></i><i class="o" style="left:${P(a.pred)}"></i></span></div>`).join("")
      +`<div class="ax">${tk.map(v=>`<span style="left:${P(v)}">${v}%</span>`).join("")}</div><div class="rgk"><span><i class="o"></i>預估</span>${A.some(a=>a.pct>=90)?`<span><i class="o" style="background:${C.red}"></i>近 5 年前 10%</span>`:""}<span><i class="l"></i>八成落在深色範圍</span><span><i class="a"></i>近 5 年中位數</span></div>`;
    const mu=v=>`<td class="${v>=1.2?"big":v<=.8?"sm":""}">${fmt(v,2)} 倍</td>`;
    $("#evs").innerHTML=RN.events.map(e=>`<tr><td><span>${wk(e.t.slice(0,10)).replace("（","<u>（").replace("）","）</u>")}</span> <span>${e.t.slice(11)}</span></td><td>${esc(e.name)}</td>${mu(A[0].mult[e.k])}${mu(A[2].mult[e.k])}</tr>`).join("");
    if(TIP){const n=A[0].oos;
      const L=A[0].last;
      TIP.bind(root.querySelector("#t-rg"),`<h5>當日高低差，八成落在這個範圍</h5><table class="r"><tbody>${A.map(a=>`<tr><th>${a.name}</th><td>${fmt(a.lo,1)}–${fmt(a.hi,1)}%</td></tr>`).join("")}</tbody></table>`);
      TIP.bind(root.querySelector("#t-ev"),`<h5>當天振幅是平日的幾倍<small>2011 年以來</small></h5><table class="m"><thead><tr><th></th><th>S&amp;P 500</th><th>NAS100</th><th>GOLD</th></tr></thead><tbody>${[["fomc","利率決議"],["nfp","非農就業"],["cpi","CPI"],["half","提早收盤"]].map(([k,t])=>`<tr><th>${t}（${A[0].cnt[k]} 次）</th>${A.map(a=>`<td>${fmt(a.mult[k],2)}</td>`).join("")}</tr>`).join("")}</tbody></table><p class="w">CPI 與非農在開盤前公布，跳空不算在內。</p>`)}}

  /* 資料來源：每日拿第二來源逐筆對 */
  const SR=data("SRC");
  if(SR){const n=k=>SR.rows.filter(r=>r.state===k).length;
    $("#srcmeta").innerHTML=`<b>${n("ok")}</b> 項與第二來源一致　<b>${n("single")}</b> 項沒有免費第二來源${n("diff")?`　<b>${n("diff")}</b> 項有差異`:""}${n("skip")?`　<b>${n("skip")}</b> 項今天沒比對到`:""}`;
    const st=r=>r.stale?["bad","停更",""]:r.state==="ok"?["good","一致",`${r.second}，${r.n} 筆${r.corr!=null?`，相關 ${r.corr}`:""}`]:r.state==="diff"?["bad","有差異",`${r.second}，${r.n} 筆中 ${r.bad} 筆不同`]:r.state==="skip"?["","今天沒比對到",r.second]:["","單一來源",""];
    const rk=r=>r.stale||r.state==="diff"?0:r.state==="skip"?1:r.state==="ok"?2:3;
    $("#srcs").innerHTML=[...SR.rows].sort((a,b)=>rk(a)-rk(b)).map(r=>{const s=st(r);return `<tr><td>${esc(r.name)}<small>${esc(r.pages)}</small></td><td>${esc(r.src)}</td><td class="d">${r.asof?md(r.asof):"—"}</td><td><span class="tag ${s[0]}">${s[1]}</span><small>${esc(s[2])}</small></td></tr>`}).join("");
    const m=$("#srcmore");m.textContent=`看全部 ${SR.rows.length} 項`;m.addEventListener("click",()=>{$("#src .srctbl").classList.add("all");m.remove()})}

  /* 對齊到博弈態交易日 */
  const S=G.s,N=S.length,dates=S.map(r=>r[0]),idx=new Map<any,any>(dates.map((d,i)=>[d,i]));
  const alignMap=arr=>{const m=new Map<any,any>(arr);return dates.map(d=>m.has(d)?m.get(d):null)};
  const ci=G.ci||new Array(N).fill(null);
  const bi=BH&&BH.score?alignMap(BH.score):new Array(N).fill(null);
  const dl=LH&&LH.score?alignMap(LH.score):new Array(N).fill(null);
  const sp=H&&H.spread?alignMap(H.spread):new Array(N).fill(null);
  const AS: any={spx:{name:"S&P 500",short:"S&P 500",o:S.map(r=>r[3]==null?[r[1],r[1],r[1],r[1]]:[r[3],r[4],r[5],r[1]])}};
  if(G.nq) AS.nq={name:"NAS100",short:"NAS100",o:G.nq};
  if(G.gc) AS.gc={name:"GOLD",short:"GOLD",o:G.gc};
  for(const k in AS){let last=null;AS[k].c=AS[k].o.map(x=>{if(x) last=x[3];return last})}
  let asset="spx";

  /* 博弈態觸發後 21 日（背景色帶）；錢荒階段（錢荒窗格頂端色條） */
  const on={1:[],2:[],3:[]};
  S.forEach((r,i)=>{for(const k of [1,2,3]){const b=1<<(k-1);if((r[2]&b)&&!(i&&(S[i-1][2]&b))) on[k].push(i)}});
  const wins=[];[1,2,3].forEach(k=>on[k].forEach(i=>wins.push({k,i,j:Math.min(i+21,N-1)})));
  const spans=[];[1,2,3].forEach(k=>{let cur=null;wins.filter(w=>w.k===k).forEach(w=>{if(cur&&w.i<=cur.j){cur.j=Math.max(cur.j,w.j);cur.n++}else{cur&&spans.push(cur);cur={k,i:w.i,j:w.j,n:1}}});cur&&spans.push(cur)});
  spans.forEach(x=>{x.from=dates[x.i];x.to=dates[x.j]});
  const phases=(H&&H.bands||[]).map(b=>({...b,c:PH[b.phase]?PH[b.phase][1]:C.mute}));
  const phaseAt=d=>{const b=phases.find(b=>d>=b.from&&d<=b.to);return b?b.phase:null};
  class Bands{ [k: string]: any;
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
  const PANES: any=[
    {id:"sp",name:"隔夜資金利差",short:"錢荒",arr:sp,raw:H&&H.spread,dg:1,unit:" bp",lines:[0,5]},
    {id:"bi",name:"借錢成本",short:"借錢",arr:bi,raw:BH&&BH.score,dg:0,lines:[40,60,75]},
    {id:"dl",name:"去槓桿",short:"去槓桿",arr:dl,raw:LH&&LH.score,dg:0,lines:[40,60,75]},
    {id:"ci",name:"共識崩塌",short:"共識",arr:ci,raw:null,dg:0,lines:[40,60,75]},
  ];
  el.innerHTML=`<div class="gp k" id="gp-k"></div>`+PANES.map(p=>`<div class="gp" id="gp-${p.id}"><div class="pl" id="pl-${p.id}"></div></div>`).join("");
  const base=(last,logo?)=>({autoSize:true,
    layout:{background:{type:"solid",color:"transparent"},textColor:C.mute,fontFamily:"Archivo, Noto Sans TC, sans-serif",fontSize:14,attributionLogo:!!logo},
    grid:{vertLines:{color:"rgba(15,17,20,.04)"},horzLines:{color:"rgba(15,17,20,.045)"}},
    rightPriceScale:{borderVisible:false,minimumWidth:72,entireTextOnly:true,scaleMargins:{top:.3,bottom:.07}},
    timeScale:{visible:last,borderColor:"rgba(15,17,20,.2)",rightOffset:4,minBarSpacing:.05},
    crosshair:{mode:0,vertLine:{color:"rgba(15,17,20,.45)",style:2,labelBackgroundColor:"#0f1114",labelVisible:last},horzLine:{color:"rgba(15,17,20,.3)",style:2,labelBackgroundColor:"#0f1114"}},
    handleScale:{axisPressedMouseMove:{time:true,price:false}},localization:{locale:"zh-TW",dateFormat:"yyyy/MM/dd"}});
  
  const kc=LW.createChart($("#gp-k"),{...base(false,true),rightPriceScale:{mode:1,borderVisible:false,minimumWidth:72,entireTextOnly:true,scaleMargins:{top:.08,bottom:.06}}});
  const cs=kc.addSeries(LW.CandlestickSeries,{upColor:"#fff",borderUpColor:C.ink,wickUpColor:C.ink,downColor:C.ink,borderDownColor:C.ink,wickDownColor:C.ink,priceLineColor:"rgba(15,17,20,.5)",priceLineStyle:2,priceFormat:{type:"price",precision:0,minMove:1}});
  const candles=k=>AS[k].o.map((x,i)=>x?{time:dates[i],open:x[0],high:x[1],low:x[2],close:x[3]}:{time:dates[i]});
  cs.setData(candles(asset));
  // 整數刻度太靠近現價標籤就不寫，避免被黑標切掉一半
  let tagOn=true;const near=v=>{if(!tagOn||v%50) return false;const c=AS[asset].c[N-1],a=cs.priceToCoordinate(v),b=cs.priceToCoordinate(c);return a!=null&&b!=null&&Math.abs(a-b)<19};
  cs.applyOptions({priceFormat:{type:"custom",minMove:1,formatter:v=>near(v)?"":String(Math.round(v))}});
  const bands=[new Bands({})];cs.attachPrimitive(bands[0]);
  LW.createSeriesMarkers(cs,spans.slice().sort((a,b)=>a.i-b.i).map(w=>({time:dates[w.i],position:"aboveBar",color:GCOL[w.k],shape:"arrowDown",size:.7,...(w.n>1?{text:String(w.n)}:{})})));
  const charts=[kc],sers=[cs],vals=[i=>AS[asset].c[i]];
  // 副圖刻度只留門檻（數值看左上），窄窗格才不會數字互蓋
  const lows=[],thin=v=>{const t=v&&innerHeight<520;lows.forEach(l=>l.applyOptions({axisLabelVisible:!t}))};   // 手機橫放窗格太矮，只標上門檻
  const room=v=>{charts.slice(1).forEach(c=>c.priceScale("right").applyOptions({scaleMargins:v&&innerHeight>=520?{top:.34,bottom:.06}:{top:.3,bottom:.07}}))};   // 全螢幕窗格矮，把曲線壓低，不穿過左上的數值
  const tickOnly=f=>({type:"custom",minMove:.01,formatter:f});
  PANES.forEach((p,n)=>{
    const ch=LW.createChart($("#gp-"+p.id),base(n===PANES.length-1));ch.applyOptions({crosshair:{horzLine:{labelVisible:false}}});
    let se;
    if(p.id==="sp"){
      se=ch.addSeries(LW.HistogramSeries,{priceLineVisible:false,lastValueVisible:false,priceFormat:tickOnly(v=>v===5||v>=20&&v%20===0?String(v):"")});
      se.setData(dates.map((d,i)=>{const v=sp[i];return v==null?{time:d}:{time:d,value:v,color:v>5?C.red:v>0?C.amber:"rgba(15,17,20,.25)"}}));
      // 負利差（錢很鬆）最深到 −100bp 以上，會把正值壓扁；刻度下限固定 −15，數值仍照實顯示在左上
      se.applyOptions({autoscaleInfoProvider:o=>{const r=o();return r?{priceRange:{minValue:-15,maxValue:Math.max(20,r.priceRange.maxValue)}}:null}});
    }else{
      const arr=p.arr;
      se=ch.addSeries(LW.LineSeries,{lineWidth:2,priceLineVisible:false,lastValueVisible:false,crosshairMarkerRadius:3,priceFormat:tickOnly(v=>v===40||v===75?String(v):"")});
      se.setData(dates.map((d,i)=>{const v=arr[i];return v==null?{time:d}:{time:d,value:v,color:BC[zone(v)]}}));
      se.applyOptions({autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})});
    }
    p.lines.forEach(v=>{const l=se.createPriceLine({price:v,color:"rgba(15,17,20,.35)",lineWidth:1,lineStyle:2,axisLabelVisible:v!==60&&v!==0,axisLabelColor:"#fff",axisLabelTextColor:C.mute,title:""});if(v===40) lows.push(l)});
    const b=new Bands({phase:p.id==="sp"});se.attachPrimitive(b);bands.push(b);
    charts.push(ch);sers.push(se);vals.push(i=>p.arr[i]);
  });

  let lock=false;
  charts.forEach(TIP.edge);
  charts.forEach(c=>c.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(lock||!r) return;lock=true;charts.forEach(o=>o!==c&&o.timeScale().setVisibleLogicalRange(r));lock=false}));
  const key=t=>typeof t==="string"?t:`${t.year}-${String(t.month).padStart(2,"0")}-${String(t.day).padStart(2,"0")}`;
  let live=true;
  const show=i=>{const A: any=AS[asset],c=A.c,o=A.o[i],d=dates[i],dg=(c[i]||0)>=1000?0:1;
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

  $("#asset").innerHTML=(Object.entries(AS) as any[]).map(([k,a])=>`<button data-k="${k}" aria-pressed="${k===asset}">${a.short}</button>`).join("");
  $("#asset").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b||b.dataset.k===asset) return;asset=b.dataset.k;
    $("#asset").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));
    const r=kc.timeScale().getVisibleLogicalRange();cs.setData(candles(asset));if(r) kc.timeScale().setVisibleLogicalRange(r);show(N-1)});
  const RG=[["近 1 年",365],["近 3 年",1096],["近 8 年",2922],["全部",0]];let rg=mob?0:1;
  $("#range").innerHTML=RG.map((r,k)=>`<button data-k="${k}" aria-pressed="${k===rg}">${r[0]}</button>`).join("");
  const setRange=()=>{const n=RG[rg][1];if(!n){kc.timeScale().fitContent();return}
    const end=dates[N-1],t=new Date(end+"T00:00:00Z");t.setUTCDate(t.getUTCDate()-+n);kc.timeScale().setVisibleRange({from:TIP.from(t,end,$("#gp-k").clientWidth-76),to:end})};
  setRange();
  $("#range").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(!b) return;rg=+b.dataset.k;
    $("#range").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));setRange()});

  /* 手機一次只放一個副圖，跟 K 線同屏才對得到 */
  let pane="sp",full=false;
  const setPane=k=>{pane=k;PANES.forEach((p,n)=>{const one=mob&&!full,on=!one||p.id===k;$("#gp-"+p.id).classList.toggle("off",!on);charts[n+1].applyOptions({timeScale:{visible:one?on:n===PANES.length-1}})});
    $("#pane").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.k===k));
    requestAnimationFrame(()=>{const r=kc.timeScale().getVisibleLogicalRange();if(r) charts.forEach(c=>c!==kc&&c.timeScale().setVisibleLogicalRange(r))})};
  $("#pane").innerHTML=PANES.map(p=>`<button data-k="${p.id}">${p.short}</button>`).join("");
  $("#pane").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(b) setPane(b.dataset.k)});
  if(mob) setPane(pane);
  FULL($(".ovchart"),{seg:$("#asset"),range:()=>kc.timeScale().getVisibleLogicalRange(),setRange:r=>kc.timeScale().setVisibleLogicalRange(r),change:v=>{full=v;thin(v);room(v);if(mob) setPane(pane)}});

  const sw=k=>`background:${GCOL[k]}2e;box-shadow:inset 0 -3px 0 ${GCOL[k]}99`,PL=[["crunch","錢荒",C.red,"短期資金缺口，利率走高"],["refill","補水",C.blue,"聯準會把現金送回銀行"],["recover","修復",C.green,"利率回到正常，觀察 20 日"]],GL=[[1,"恐慌快速升溫"],[2,"恐慌退潮"],[3,"波動長時間偏低"]];
  const kg=GL.map(([k,t])=>[sw(k),GN[k],t]),kp=PL.map(x=>["background:"+x[2],x[1],x[3]]),kz=BC.map((c,k)=>["background:"+c,BN[k],["0–40","40–60","60–75","75 以上"][k]]);
  $("#lg").innerHTML=([["g",kg],["p",kp],["z",kz]] as any[]).map(([k,r])=>`<button type="button" class="lgb" id="lg-${k}">${k==="z"?r.map(x=>`<i style="${x[0]}"></i>`).join("")+"<span>風險低到高</span>":r.map(x=>`<i style="${x[0]}"></i><span>${x[1]}</span>`).join("")}</button>`).join("")+`<button type="button" class="lgb one" id="lg-a"><span>圖例</span></button>`;
  if(TIP){const T=[TIP.key("背景色是博弈態觸發後 21 個交易日",kg)+"<p class=\"w\">箭頭上的數字是這段期間觸發了幾次</p>",TIP.key("色條是錢荒階段",kp),TIP.key("曲線顏色是指數分區",kz)];["g","p","z"].forEach((k,n)=>TIP.bind($("#lg-"+k),T[n]));TIP.bind($("#lg-a"),T.join(""));TIP.pick($("#range"));TIP.pick($("#pane"))}
}
try{render()}catch(e){console.error(e);$("#errs").innerHTML='<div class="stale">頁面渲染失敗：'+esc(e.message)+'</div>'}
}
