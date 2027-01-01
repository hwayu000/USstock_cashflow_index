"use strict";
/* 放在儀表板網站上就讀同一站的資料（GitHub、主機各讀各的）；用外殼開（app.localhost）讀 GitHub 上的最新資料 */
const BASE=location.hostname==="app.localhost"?"https://hwayu000.github.io/USstock_cashflow_index/":"../";
const $=id=>document.getElementById(id);
/* 預設開燈；按過關燈就記住 */
const lamp=off=>{document.documentElement.classList.toggle("off",off);$("lamp").textContent=off?"開燈":"關燈"};
lamp(localStorage.getItem("quiet.off")==="1");
$("lamp").onclick=()=>{const off=!document.documentElement.classList.contains("off");localStorage.setItem("quiet.off",off?"1":"0");lamp(off)};
const md=d=>{const p=d.split("-");return `${+p[1]}/${+p[2]}`};
const fx=(v,d)=>v==null||isNaN(v)?"—":(v<0?"−":"")+Math.abs(v).toFixed(d);

/* 資金利差：月底、月初、年底的跳升不算錢荒（scripts/history.py season()）。
   序列本身就是交易日，跟前後一筆不同月就是月初或月底；最後一筆用資料檔自己算好的 season。 */
function seasonal(S,i,last){
  const d=S[i][0],m=+d.slice(5,7),day=+d.slice(8);
  if((m===12&&day>=24)||(m===1&&day<=3)) return true;
  if(i===S.length-1) return !!last;
  const mon=x=>x&&x[0].slice(0,7);
  return mon(S[i+1])!==d.slice(0,7)||(i>0&&mon(S[i-1])!==d.slice(0,7));
}
const PHASE={normal:"平常期",crunch:"錢荒期",refill:"補水期",recover:"修復期"};
const ZONE=v=>v==null?"—":v<40?"低":v<60?"中":v<75?"偏高":"高";

function money(D){
  const s=D.indicators.find(i=>i.id==="spread"),S=s.series,phase=PHASE[D.live.phase];
  const hot=i=>S[i][1]>5&&!seasonal(S,i,s.season);           // >5bp 紅燈（scripts/update.py 指標規則）
  const on=hot(S.length-1),vals=S.map(x=>x[1]);
  /* 顯示到看得出有沒有超過 5 為止（5.04 不寫成 5.0） */
  const val=s.value>5&&fx(s.value,1)==="5.0"?fx(s.value,2):fx(s.value,1);
  return {val,unit:"bp",numCls:on?"red":"",word:s.value>5&&!on&&s.season?phase+"・"+s.season+"跳升":phase,wordCls:D.live.phase==="crunch"?"red":"",
    S,hot,th:5,thLabel:"5 bp",lo:Math.min(0,...vals),hi:Math.max(10,...vals),cap:`隔夜資金利差・近 ${S.length} 日`,date:s.date,bad:D.stale.length>0};
}
function index(D){
  const s=D.sig,S=s.scoreS,hot=i=>S[i][1]>=75;                // 高區門檻 75（scripts/hizone.py THR）
  const on=s.score>=75;
  /* 74.6 不寫成 75：四捨五入會跨級時多給一位小數 */
  const val=ZONE(Math.round(s.score))!==ZONE(s.score)?fx(Math.floor(s.score*10)/10,1):fx(s.score,0);
  return {val,unit:"/ 100",numCls:on?"red":"",word:ZONE(s.score),wordCls:on?"red":"",
    S,hot,th:75,thLabel:"75",lo:0,hi:100,cap:`近 ${S.length} 日`,date:D.asof,bad:(D.stale||[]).length>0};
}
const RADARS=[
  {key:"money",name:"黃金錢荒",url:"data/data.json",to:"liquidity",make:money},
  {key:"borrow",name:"借錢成本",url:"borrow/data/data.json",to:"borrow",make:D=>index(D)},
  {key:"consensus",name:"共識崩塌",url:"consensus/data/data.json",to:"consensus",make:D=>index(D)},
];

/* 平常整條灰；只有「現在」超過門檻時，這一段超過的部分才上色（虛線以上） */
function plot(c){
  const S=c.S,n=S.length-1,X=i=>(i/n*1000).toFixed(1),Y=v=>(1000-(v-c.lo)/(c.hi-c.lo)*1000).toFixed(1);
  const path=from=>"M"+S.slice(from).map((p,k)=>X(from+k)+" "+Y(p[1])).join("L");
  let k=n;while(k>=0&&c.hot(k))k--;
  const on=k<n,id="c-"+c.th+"-"+c.cap.length;
  return `<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" role="img" aria-label="${c.cap}">
    <line x1="0" x2="1000" y1="${Y(c.th)}" y2="${Y(c.th)}" stroke="var(--th)" stroke-width="1" stroke-dasharray="3 6"/>
    <path d="${path(0)}" stroke="var(--line)" stroke-width="2"/>
    ${on?`<clipPath id="${id}"><rect x="-50" y="-50" width="1100" height="${+Y(c.th)+50}"/></clipPath><path class="hot" d="${path(Math.max(k,0))}" stroke="var(--red)" stroke-width="2.5" clip-path="url(#${id})"/>`:""}
    <path d="M${X(n)} ${Y(S[n][1])}h.01" stroke="${on?"var(--red)":"var(--num)"}" stroke-width="9"/></svg>
    <span class="th" style="top:${Y(c.th)/10}%">${c.thLabel}</span>`;
}
function draw(r,D,offline){
  let c;
  try{c=D&&r.make(D)}catch(e){console.error(r.key,e)}
  const a=$(r.key);
  r.last=[D,offline];
  if(c&&a.clientWidth<340&&c.S.length>60){
    const off=c.S.length-60,hot=c.hot;
    c.S=c.S.slice(off);c.hot=i=>i>=0&&hot(i+off);c.cap=c.cap.replace(/近 \d+ 日/,"近 60 日");
  }
  if(!c){a.innerHTML=`<header><h2>${r.name}</h2><span class="date bad">讀不到資料</span></header><div class="empty">連上網路後自動重抓</div>`;lost();return}
  const old=(Date.now()-Date.parse(c.date))/864e5>5;        // 週末加假日最多差 4 天
  a.innerHTML=`<header><h2>${r.name}</h2><span class="date${offline||c.bad||old?" bad":""}">${offline?"離線 ":""}${md(c.date)}</span></header>
    <div class="read"><div class="val"><b class="${c.numCls}">${c.val}</b><small>${c.unit}</small></div>
    <div class="word ${c.wordCls}">${c.word}</div></div>
    <div class="plot">${plot(c)}</div>
    <footer><span>${c.cap}</span></footer>`;
  lost();
}
function lost(){
  const all=RADARS.every(r=>$(r.key).querySelector(".empty"));
  $("m").hidden=all;$("none").hidden=!all;
}
const store=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
async function load(r){
  try{
    const res=await fetch(BASE+r.url,{cache:"no-cache",signal:AbortSignal.timeout(15000)});
    if(!res.ok) throw new Error(res.status);
    const D=await res.json();
    localStorage.setItem("quiet."+r.key,JSON.stringify(D));
    draw(r,D,false);
  }catch(e){console.warn(r.key,e);draw(r,store("quiet."+r.key),true)}
}
$("home").href=BASE+"app/index.html";
$("m").innerHTML=RADARS.map(r=>`<a id="${r.key}" href="${BASE}app/index.html#/${r.to}"></a>`).join("");
RADARS.forEach(r=>{const d=store("quiet."+r.key);if(d) draw(r,d,false)});
const refresh=()=>RADARS.forEach(load);
refresh();
setInterval(refresh,30*60*1000);
addEventListener("online",refresh);
addEventListener("resize",()=>RADARS.forEach(r=>r.last&&draw(r,...r.last)));
