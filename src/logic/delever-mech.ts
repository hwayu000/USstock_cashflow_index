import { data } from '../lib/env';

export function mount(root: any) {
const D=data("DELEVER");if(!D) return;
const a=x=>x.slice(1).map(v=>v===null?"—":v.toFixed(2)).join("／");
root.querySelector("#auc").innerHTML=D.cal.periods.map(p=>`<tr><td>${p.name}</td><td class="n">${p.n.toLocaleString("en-US")}</td>${["score","Mp","Dp","Vp","Rp","Yp"].map(k=>`<td class="n">${a(p.auc[k])}</td>`).join("")}</tr>`).join("");
const h=D.cal.bins[3],b=D.cal.base;
root.querySelector("#eps").textContent=`高區之後 21 日回撤超過 10% 的比例 ${h.d10.toFixed(1)}%，全期平均 ${b.d10.toFixed(1)}%；命中只集中在 ${D.cal.eps} 段行情，實際獨立樣本遠少於天數。`;
}
