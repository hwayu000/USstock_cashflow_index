/* 共用說明浮窗：滑鼠移入／鍵盤聚焦顯示，觸控點一下切換。
   內容一律由資料產生：節目原意（固定文字，出處見各頁機制說明）＋觸發條件＋回測數字對照平常＋依數字產生的判讀。 */
(function(){
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const f1=(v,sign)=>v==null||isNaN(v)?"—":(v<0?"−":sign&&v>0?"+":"")+Math.abs(v).toFixed(1);
const pp=v=>v==null?"—":f1(v*100,1)+"%";        // 小數 → 帶號百分比
const pc=v=>v==null?"—":Math.round(v*100)+"%";    // 小數 → 百分比
const row=(k,v,b)=>`<tr><th>${k}</th><td>${v}</td><td>${b}</td></tr>`;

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
  3:{name:"深水靜默",tr:"衰退 → 冷卻",mean:"趨勢消散、成交清淡，市場像一灘死水，也是機構悄悄建倉的時候。",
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
};
function zone(kind,bins,base,z,v){
  const b=bins[z];if(!b) return "";
  const r=base.d10?b.d10/base.d10:null;
  const read=r==null?"":r>=1.5?`<li>21 日內 S&amp;P 500 回撤超過 10% 的機率約平常的 <b class="dn">${r.toFixed(1)} 倍</b></li>`:r<=.67?`<li>回撤超過 10% 的機率<b class="up">低於平常</b></li>`:`<li>回撤超過 10% 的機率與平常相近</li>`;
  return `<h5>${esc(b.name)}區<small>${b.lo}–${Math.min(b.hi,100)}${v!=null?`・目前 ${Math.round(v)}`:""}</small></h5>
    <p>${ZM[kind]}</p>
    <table><thead><tr><th>之後 21 日</th><th>${esc(b.name)}區</th><th>平常</th></tr></thead><tbody>
    ${row("出現比例",f1(b.share)+"%","100%")}
    ${row("回撤超過 5%",f1(b.d5)+"%",f1(base.d5)+"%")}
    ${row("回撤超過 10%",f1(b.d10)+"%",f1(base.d10)+"%")}</tbody></table>
    <ul>${read}</ul><p class="w">指數只衡量風險高低，不預測方向；高區代表下跌時容易跌得深。</p>`;
}

/* 錢荒三階段：rule=HIST.rule，eps=HIST.episodes（stats: {NQ,ES,GC}:{during,dd,after}，單位 %） */
const MP={
  crunch:{name:"錢荒期",mean:"回購市場缺美元，短期資金利率走高。機構先賣流動性最好的資產換現金，黃金往往最先被賣。",key:"enter"},
  refill:{name:"補水期",mean:"財政部釋出帳戶資金、聯準會增購短債，把現金送回市場，壓力減輕中。",key:"refill"},
  recover:{name:"修復期",mean:"資金面恢復正常，被錯殺的資產才有條件收復。",key:"recover"},
};
function money(ph,rule,eps){
  const m=MP[ph];if(!m) return "";
  const med=a=>{const b=a.filter(x=>x!=null).sort((x,y)=>x-y),n=b.length;return n?(n%2?b[n>>1]:(b[n/2-1]+b[n/2])/2):null};
  const A=[["GC","黃金期貨"],["ES","標普 500 期貨"],["NQ","那斯達克 100 期貨"]];
  const S=(eps||[]).filter(e=>e.stats);
  const col=k=>A.map(([s])=>med(S.map(e=>e.stats[s]&&e.stats[s][k])));
  let tb="",read=[];
  if(ph==="crunch"||ph==="refill"){const d=col("during"),dd=col("dd");
    tb=`<table><thead><tr><th>錢荒期間（${S.length} 次中位）</th><th>區間報酬</th><th>最深</th></tr></thead><tbody>${A.map((a,i)=>row(a[1],f1(d[i],1)+"%",f1(dd[i],1)+"%")).join("")}</tbody></table>`;
    read=A.map((a,i)=>d[i]==null?"":`${a[1]}期間${d[i]<0?'<b class="dn">偏跌</b>':'<b class="up">偏漲</b>'}，中途最深 ${f1(dd[i],1)}%`).filter(Boolean)}
  if(ph==="recover"||ph==="refill"){const af=col("after"),n=S.filter(e=>e.stats.GC&&e.stats.GC.after!=null).length;
    tb+=`<table><thead><tr><th>錢荒解除後 ${rule&&rule.after||60} 日（${n} 次中位）</th><th>報酬</th><th></th></tr></thead><tbody>${A.map((a,i)=>row(a[1],f1(af[i],1)+"%","")).join("")}</tbody></table>`;
    read=A.map((a,i)=>af[i]==null?"":`${a[1]}在錢荒解除後 ${rule&&rule.after||60} 日${af[i]<0?'<b class="dn">偏跌</b>':'<b class="up">偏漲</b>'}（中位 ${f1(af[i],1)}%）`).filter(Boolean)}
  return `<h5>${m.name}</h5><p>${m.mean}</p>${rule&&rule[m.key]?`<p class="c">判定：${esc(rule[m.key])}</p>`:""}${tb}
    <ul>${read.map(x=>`<li>${x}</li>`).join("")}</ul>${S.length<10?`<p class="w">2018 年起只有 ${S.length} 次錢荒，數字僅供參考。</p>`:""}`;
}

/* 浮窗本體 */
let box=null,cur=null;
function ensure(){if(box) return box;box=document.createElement("div");box.className="tipbox";box.setAttribute("role","tooltip");box.hidden=true;document.body.appendChild(box);return box}
function show(el){const html=el.__tip||el.getAttribute("data-tip");if(!html) return;const b=ensure();b.innerHTML=html;b.hidden=false;cur=el;
  const r=el.getBoundingClientRect(),w=Math.min(380,innerWidth-24);b.style.width=w+"px";
  let x=r.left+r.width/2-w/2;x=Math.max(12,Math.min(innerWidth-w-12,x));
  const h=b.offsetHeight;let y=r.bottom+10;if(y+h>innerHeight-8&&r.top-h-10>8) y=r.top-h-10;
  b.style.left=(x+scrollX)+"px";b.style.top=(y+scrollY)+"px"}
function hide(){if(box) box.hidden=true;cur=null}
const T=e=>e.target instanceof Element?e.target.closest("[data-tipk]"):null;
document.addEventListener("pointerover",e=>{if(e.pointerType!=="mouse") return;const el=T(e);if(el&&el!==cur) show(el)});
document.addEventListener("pointerout",e=>{if(e.pointerType!=="mouse") return;const el=T(e);if(el&&!el.contains(e.relatedTarget)) hide()});
document.addEventListener("focusin",e=>{const el=T(e);if(el) show(el)});
document.addEventListener("focusout",e=>{const el=T(e);if(el) hide()});
document.addEventListener("click",e=>{const el=T(e);if(el&&el.classList.contains("tipq")){e.preventDefault();e.stopPropagation();cur===el?hide():show(el);return}if(!(box&&box.contains(e.target))) hide()},true);
addEventListener("scroll",()=>{if(cur&&matchMedia("(hover:hover)").matches) hide()},{passive:true});
addEventListener("keydown",e=>{if(e.key==="Escape") hide()});

/* 綁定：el.__tip = html；加上 data-tipk 讓事件找得到 */
function bind(el,html){if(!el) return;el.__tip=html;el.setAttribute("data-tipk","1");if(!el.hasAttribute("tabindex")&&!/^(A|BUTTON)$/.test(el.tagName)) el.tabIndex=0}
const q=(label)=>`<button type="button" class="tipq" aria-label="${esc(label)}說明">?</button>`;
window.TIP={gs,zone,money,bind,q};
})();
