/* 共用說明浮窗：滑鼠移入／鍵盤聚焦顯示，觸控點一下切換。
   內容一律由資料產生：意義（固定文字）＋觸發條件＋回測數字對照平常＋依數字產生的判讀。 */

const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const f1=(v?,sign?)=>v==null||isNaN(v)?"—":(v<0?"−":sign&&v>0?"+":"")+Math.abs(v).toFixed(1);
const pp=v=>v==null?"—":f1(v*100,1)+"%";        // 小數 → 帶號百分比
const pc=v=>v==null?"—":Math.round(v*100)+"%";    // 小數 → 百分比
const row=(k?,v?,b?)=>`<tr><th>${k}</th><td>${v}</td><td>${b}</td></tr>`;

/* 依數字產生判讀（門檻寫死在這裡，不依個別結果調整） */
function readout(st,base){
  const out=[];
  if(st.h21.med!=null&&base.h21.med!=null){const d=st.h21.med-base.h21.med;
    out.push(d<=-.005?`<b class="dn">21 日偏跌</b>（中位比平常低 ${f1(-d*100)} 個百分點）`:d>=.005?`<b class="up">21 日偏漲</b>（中位比平常高 ${f1(d*100)} 個百分點）`:"21 日報酬與平常相近")}
  if(st.h21.dd5!=null&&base.h21.dd5){const r=st.h21.dd5/base.h21.dd5;
    if(r>=1.5) out.push(`21 日內跌逾 5% 的機率約平常的 <b class="dn">${r.toFixed(1)} 倍</b>`);
    else if(r<=.67) out.push(`21 日內跌逾 5% 的機率<b class="up">低於平常</b>`)}
  if(st.h63.up!=null&&base.h63.up!=null){const d=st.h63.up-base.h63.up;
    out.push(d>=.08?`<b class="up">63 日上漲機率高於平常</b>（${pc(st.h63.up)} 對 ${pc(base.h63.up)}）`:d<=-.08?`<b class="dn">63 日上漲機率低於平常</b>（${pc(st.h63.up)} 對 ${pc(base.h63.up)}）`:"63 日上漲機率與平常相近")}
  return out;
}

const GS={
  1:{name:"臨界時刻",tr:"震盪 → 絞殺",mean:"市場從震盪轉入多空貼身肉搏，恐慌快速升溫。",
     cond:"VIX 由 20 以下升到 30 以上；看跌看漲比由 0.7 以下升破 1.0（20 個交易日內）。"},
  2:{name:"峰值過後",tr:"絞殺 → 衰退",mean:"最狂暴的絞殺期已經過去，期權的恐慌溢價崩塌。",
     cond:"VIX 曾在 30 以上、近 10 日全低於 25；VIX 自高點回落 ≥ 30%；看跌看漲比由 1.2 以上回到 0.9 以下。"},
  3:{name:"深水靜默",tr:"衰退 → 冷卻",mean:"趨勢消散、成交清淡，波動長時間偏低。",
     cond:"VIX 連續 10 個交易日低於 20；ADX 由 30 以上降到 20 以下；成交量連續 5 日低於 50 日均量。"},
};
/* 博弈態：st={h21:{n,med,up,dd5},h63:{...}}，base 同結構，asset=資產名稱 */
function gs(k,st,base,asset){
  const g=GS[k],n=st.h21.n;
  return `<h5>${g.name}<small>${g.tr}</small></h5>
    <p>${g.mean}</p><p class="c">${g.cond}</p>
    <table><thead><tr><th>觸發後 ${esc(asset)}</th><th>${n} 次</th><th>平常</th></tr></thead><tbody>
    ${row("21 日報酬中位",pp(st.h21.med),pp(base.h21.med))}
    ${row("21 日內跌逾 5%",pc(st.h21.dd5),pc(base.h21.dd5))}
    ${row("63 日上漲比例",pc(st.h63.up),pc(base.h63.up))}</tbody></table>
    <ul>${readout(st,base).map(x=>`<li>${x}</li>`).join("")}</ul>
    ${n<20?`<p class="w">樣本只有 ${n} 次，數字波動大，僅供參考。</p>`:""}<p class="w">2006 年起回測；條件只看 S&amp;P 500 的波動與期權資料，換資產只換報酬。</p>`;
}

/* 指數分區（共識崩塌、借錢成本）：bins=[{name,lo,hi,share,d5,d10}]，base={d5,d10}（百分比數字） */
const ZM={
  consensus:"翻轉強度、市場同步、Gamma 偏低三項 5 年百分位等權平均。越高代表市場越容易一起往同一邊擠。",
  borrow:"高收益債相對公債、相對投資級債的落後幅度，取 5 年百分位等權平均。越高代表低評等借錢越貴。",
  delever:"債市波動 MOVE、融資餘額 3 個月縮水程度，兩項 5 年百分位等權平均。越高代表靠借錢和靠波動定部位的人都在收手。",
};
function zone(kind,bins,base,z,v){
  const b=bins[z];if(!b) return "";
  const r=base.d10?b.d10/base.d10:null;
  const read=r==null?"":r>=1.5?`<li>21 日內 S&amp;P 500 跌逾 10% 的機率約平常的 <b class="dn">${r.toFixed(1)} 倍</b></li>`:r<=.67?`<li>跌逾 10% 的機率<b class="up">低於平常</b></li>`:`<li>跌逾 10% 的機率與平常相近</li>`;
  return `<h5>${esc(b.name)}區<small>${b.lo}–${Math.min(b.hi,100)}${v!=null?`・目前 ${Math.round(v)}`:""}</small></h5>
    <p>${ZM[kind]}</p>
    <table><thead><tr><th>之後 21 日</th><th>${esc(b.name)}區</th><th>平常</th></tr></thead><tbody>
    ${row("出現比例",f1(b.share)+"%","100%")}
    ${row("跌逾 5%",f1(b.d5)+"%",f1(base.d5)+"%")}
    ${row("跌逾 10%",f1(b.d10)+"%",f1(base.d10)+"%")}</tbody></table>
    <ul>${read}</ul><p class="w">指數只衡量風險高低，不預測方向；高區代表下跌時容易跌得深。</p>`;
}

/* 錢荒三階段：rule=HIST.rule，eps=HIST.episodes（stats: {NQ,ES,GC}:{during,dd,after}，單位 %） */
const MP={
  normal:{name:"平常期",mean:"隔夜資金利率沒有持續高於存款準備金利率，沒有錢荒。",key:"enter"},
  crunch:{name:"錢荒期",mean:"回購市場缺美元，短期資金利率走高。需要現金的機構會賣出容易變現的資產，歷次期間的實際漲跌見下表。",key:"enter"},
  refill:{name:"補水期",mean:"聯準會淨買債，把現金送回銀行體系。",key:"refill"},
  recover:{name:"修復期",mean:"隔夜資金利率回到正常，觀察 20 個交易日確認沒有再度緊張。",key:"recover"},
};
function money(ph,rule,eps){
  const m=MP[ph];if(!m) return "";
  const med=a=>{const b=a.filter(x=>x!=null).sort((x,y)=>x-y),n=b.length;return n?(n%2?b[n>>1]:(b[n/2-1]+b[n/2])/2):null};
  const A: any=[["GC","GOLD 期貨"],["ES","S&amp;P 500 期貨"],["NQ","NAS100 期貨"]];
  const S=(eps||[]).filter(e=>e.stats&&!e.live),dir=v=>Math.abs(v)<.5?"持平":v<0?'<b class="dn">偏跌</b>':'<b class="up">偏漲</b>';   // 進行中的這次不算進中位數
  const col=k=>A.map(([s])=>med(S.map(e=>e.stats[s]&&e.stats[s][k])));
  let tb="",read=[];
  if(ph==="crunch"||ph==="refill"){const d=col("during"),dd=col("dd");
    tb=`<table><thead><tr><th>錢荒期間（${S.length} 次中位）</th><th>區間報酬</th><th>最深</th></tr></thead><tbody>${A.map((a,i)=>row(a[1],f1(d[i],1)+"%",f1(dd[i],1)+"%")).join("")}</tbody></table>`;
    read=A.map((a,i)=>d[i]==null?"":`${a[1]}期間${dir(d[i])}，中途最深 ${f1(dd[i],1)}%`).filter(Boolean)}
  if(ph==="recover"||ph==="refill"){const af=col("after"),n=S.filter(e=>e.stats.GC&&e.stats.GC.after!=null).length;
    tb+=`<table><thead><tr><th>錢荒解除後 ${rule&&rule.after||60} 日（${n} 次中位）</th><th>報酬</th><th></th></tr></thead><tbody>${A.map((a,i)=>row(a[1],f1(af[i],1)+"%","")).join("")}</tbody></table>`;
    read=A.map((a,i)=>af[i]==null?"":`${a[1]}在錢荒解除後 ${rule&&rule.after||60} 日${dir(af[i])}（中位 ${f1(af[i],1)}%）`).filter(Boolean)}
  return `<h5>${m.name}</h5><p>${m.mean}</p>${rule&&rule[m.key]?`<p class="c">判定：${esc(rule[m.key])}</p>`:""}${tb}
    <ul>${read.map(x=>`<li>${x}</li>`).join("")}</ul>${S.length<10?`<p class="w">2018 年起只有 ${S.length} 次已結束的錢荒，數字僅供參考。</p>`:""}`;
}

/* 浮窗本體 */
let box=null,cur=null;
function ensure(){if(box) return box;box=document.createElement("div");box.className="tipbox";box.setAttribute("role","tooltip");box.hidden=true;document.body.appendChild(box);return box}
function show(el){const html=el.__tip||el.getAttribute("data-tip");if(!html) return;const b=ensure();b.innerHTML=html;b.hidden=false;cur=el;
  const r=el.getBoundingClientRect(),w=Math.min(380,innerWidth-24);b.style.width=w+"px";
  const x=Math.max(12,Math.min(innerWidth-w-12,r.left-16)),top=()=>y<r.top;   // 左緣對齊按鈕，箭頭指回去

  const h=b.offsetHeight;let y=r.bottom+10;if(y+h>innerHeight-8&&r.top-h-10>76) y=r.top-h-10;
  b.style.setProperty("--ax",Math.max(14,Math.min(w-26,r.left+Math.min(r.width,20)/2-x-6))+"px");b.classList.toggle("up",top());
  b.style.left=(x+scrollX)+"px";b.style.top=(y+scrollY)+"px"}
function hide(){if(box) box.hidden=true;cur=null}
const T=e=>e.target instanceof Element?e.target.closest("[data-tipk]"):null;
document.addEventListener("pointerover",e=>{if(e.pointerType!=="mouse") return;const el=T(e);if(el&&el!==cur) show(el)});
document.addEventListener("pointerout",e=>{if(e.pointerType!=="mouse") return;const el=T(e);if(el&&!el.contains(e.relatedTarget)) hide()});
document.addEventListener("focusin",e=>{const el=T(e);if(el&&el.matches(":focus-visible")) show(el)});   // 只給鍵盤；觸控交給 click，否則會開了又關
document.addEventListener("focusout",e=>{const el=T(e);if(el) hide()});
document.addEventListener("click",e=>{const el=T(e);if(el&&el.matches(".tipq,.lgb")){e.preventDefault();e.stopPropagation();cur===el?hide():show(el);return}if(!(box&&box.contains(e.target))) hide()},true);
addEventListener("scroll",()=>{if(cur&&matchMedia("(hover:hover)").matches) hide()},{passive:true});
addEventListener("keydown",e=>{if(e.key==="Escape") hide()});

/* 綁定：el.__tip = html；加上 data-tipk 讓事件找得到 */
function bind(el,html){if(!el) return;el.__tip=html;el.setAttribute("data-tipk","1");if(!el.hasAttribute("tabindex")&&!/^(A|BUTTON)$/.test(el.tagName)) el.tabIndex=0}
const q=(label)=>`<button type="button" class="tipq" aria-label="${esc(label)}說明">?</button>`;
/* 手機長清單收合：前 keep 項之後的先藏起來（桌機不受影響） */
function fold(el,keep,label){
  if(!el||el.children.length<=keep) return;
  [...el.children].forEach((c,i)=>c.classList.toggle("xt",i>=keep));
  const b=document.createElement("button");b.type="button";b.className="foldb";b.textContent=label||`看全部 ${el.children.length} 項`;
  b.addEventListener("click",()=>{el.classList.add("open");b.remove()});el.after(b);
}
/* 單項指標：i=data.json 的 indicator */
function ind(i,d,unit){
  if(!i) return "";
  const z=(i.gauge&&i.gauge.zones)||[],N={green:"寬鬆",yellow:"留意",red:"緊張"},n=v=>Math.abs(v).toLocaleString("en-US",{maximumFractionDigits:1}),s=v=>(v<0?"−":"")+n(v);
  return `<h5>${esc(i.name)}</h5>${i.gauge&&i.gauge.q?`<p>${esc(i.gauge.q)}</p>`:""}
    ${z.length?`<table><tbody>${z.map((a,k)=>`<tr><th><i class="dot ${a[2]}"></i>${N[a[2]]}</th><td>${k===0?`低於 ${s(a[1]*(d||1))}`:k===z.length-1?`高於 ${s(a[0]*(d||1))}`:`${s(a[0]*(d||1))} 到 ${s(a[1]*(d||1))}`} ${unit||""}</td></tr>`).join("")}</tbody></table>`:""}
    ${i.date?`<p class="w">資料日期 ${i.date.split("-").map(Number).join("/")}</p>`:""}`;
}
/* 圖表起點：若離下一個年初太近，年份標籤會被左緣切掉，往前多留一點 */
function from(t,end,w){const D=864e5,need=34*(Date.parse(end)-t)/D/(w||600),y=Date.UTC(t.getUTCFullYear()+1,0,2),gap=(y-t)/D;
  return new Date(gap<need?y-need*D:+t).toISOString().slice(0,10)}
/* 圖例：rows=[[色塊樣式,名稱,意義]] */
const key=(t,rows)=>`<h5>${t}</h5><table class="k"><tbody>${rows.map(r=>`<tr><th><i style="${r[0]}"></i>${r[1]}</th><td>${r[2]}</td></tr>`).join("")}</tbody></table>`;
/* 一排按鈕的下拉版：窄畫面或全螢幕時取代按鈕排，選了就等於按那顆 */
function pick(g){
  if(!g) return;const w=document.createElement("label"),s=document.createElement("select");w.className="pick";s.setAttribute("aria-label",g.getAttribute("aria-label")||"");w.append(s);g.after(w);g.classList.add("haspick");
  const B=()=>[...g.querySelectorAll("button")],sync=()=>{const i=B().findIndex(b=>b.getAttribute("aria-pressed")==="true");if(i>=0) s.selectedIndex=i};
  s.innerHTML=B().map(b=>`<option>${esc(b.textContent.trim())}</option>`).join("");sync();
  s.addEventListener("change",()=>{B()[s.selectedIndex].click();sync()});
  new MutationObserver(sync).observe(g,{subtree:true,attributes:true,attributeFilter:["aria-pressed"]});
}
/* 時間軸兩端放不下的刻度字不畫（函式庫只會在資料的頭尾往內推，縮放範圍內的邊緣會切掉半個字） */
function edge(ch){ch.applyOptions({timeScale:{tickMarkFormatter:(t,k)=>{const ts=ch.timeScale(),x=ts.timeToCoordinate(t),h=k===0?17:12;return x!==null&&(x<h||x>ts.width()-h)?"":null}}})}
export const TIP: any = {key,pick,gs,zone,money,bind,q,fold,ind,from,edge};

