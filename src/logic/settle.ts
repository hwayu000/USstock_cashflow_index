import { data } from '../lib/env';

/* 國債結算日曆：資料來自 borrow/data（財政部標售公告），放在黃金錢荒頁，回答哪一天會抽走現金。 */
export function mountSettle(root: any) {
const D=data("BORROW"),$=s=>root.querySelector(s);if(!D||!D.settle||!$("#stl")) return;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmt=(v,d)=>v==null||isNaN(v)?"—":(v<0?"−":"")+Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const md=d=>{const p=d.split("-");return `${p[0]}/${+p[1]}/${+p[2]}`},wd=d=>"日一二三四五六"[new Date(d+"T00:00:00Z").getUTCDay()];
  /* 結算日曆：本月起 3 個月月曆格（只列週一至週五） */
  const big=D.params.SETTLE_BIG,SD=new Map<any,any>(D.settle.map(x=>[x.d,x]));
  const ymd=t=>t.toISOString().slice(0,10);
  const today=new Date(Date.now()+8*3600e3).toISOString().slice(0,10);   // 台北日期
  const tot=x=>x?(x.coupon||0)+(x.coupon_est||0)+(x.bill||0)+(x.bill_est||0):0;
  const cpn=x=>x?(x.coupon||0)+(x.coupon_est||0):0;
  const mx=Math.max(1,...D.settle.map(tot));
  // 觀察日：稅款繳納日（1、4、6、9、12 月 15 日，遇假日順延）、季末與年末（遇假日提前）
  const obs=new Map<any,any>();const bd=(t,dir)=>{while(t.getUTCDay()===0||t.getUTCDay()===6) t.setUTCDate(t.getUTCDate()+dir);return ymd(t)};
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
    return `<div class="mon" data-m="${y}-${m}"><h4>${y} 年 ${m+1} 月<small>${sum?fmt(sum,0)+" 億":""}</small></h4><div class="mg">${["一","二","三","四","五"].map(w=>`<div class="wd">${w}</div>`).join("")}${cells.join("")}</div></div>`}).join("");
  $("#stllg").innerHTML=`<span><i style="background:var(--ink)"></i>附息債</span><span><i style="background:#9aa3ad"></i>短券</span><span><i style="background:repeating-linear-gradient(135deg,#fff 0 2px,#9aa3ad 2px 5px)"></i>估</span><span><i style="background:#fff;box-shadow:inset 0 0 0 2px var(--red)"></i>附息債 ≥ ${fmt(big,0)} 億</span><span><i style="background:#d69600;border-radius:50%;width:8px;height:8px"></i>觀察日</span>`;
  const fut=D.settle.filter(x=>x.d>=today),nb=fut.find(x=>cpn(x)>=big);
  $("#stlmeta").innerHTML=nb?`下一個大額結算 <b>${md(nb.d).slice(5)}</b>・附息債${nb.coupon?"":"約"} <b>${fmt(cpn(nb),0)}</b> 億`:"已公告範圍內沒有大額結算";
  const det=k=>{const x=SD.get(k);
    root.querySelectorAll("#stl .dc.sel").forEach(e=>e.classList.remove("sel"));const c=root.querySelector(`#stl .dc[data-d="${k}"]`);c&&c.classList.add("sel");
    $("#stldet").innerHTML=`<h4>${md(k)}（${wd(k)}）${x?`<span>附息債 <b>${amtS(x.coupon,x.coupon_est)}</b></span><span>短券 <b>${amtS(x.bill,x.bill_est)}</b></span>`:""}</h4>
      ${x?`<ul>${x.items.map(i=>`<li class="${/約|待公告/.test(i)?"e":""}">${esc(i)}</li>`).join("")}</ul>`:""}${obs.has(k)?`<p class="obs">${obs.get(k)}</p>`:""}`};
  const first=(fut.find(x=>cpn(x)>=big)||fut[0]||{}).d;
  first?det(first):$("#stldet").remove();
  $("#stl").addEventListener("click",e=>{const b=(e.target as any).closest(".dc[data-d]");if(b&&!b.disabled) det(b.dataset.d)});

  /* 手機一次看一個月，明細緊接在月曆下方 */
  const pick=k=>{root.querySelectorAll("#stl .mon").forEach((e,i)=>e.classList.toggle("off",i!==k));root.querySelectorAll("#stlm button").forEach((e,i)=>e.setAttribute("aria-pressed",String(i===k)))};
  $("#stlm").innerHTML=months.map((M,i)=>`<button type="button" data-i="${i}">${M.getUTCMonth()+1} 月</button>`).join("");
  $("#stlm").addEventListener("click",e=>{const b=(e.target as any).closest("button");if(b) pick(+b.dataset.i)});
  pick(Math.max(0,months.findIndex(M=>first&&first.slice(0,7)===ymd(M).slice(0,7))));
}
