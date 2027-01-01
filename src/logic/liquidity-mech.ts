import { data } from '../lib/env';

export function mount(root: any) {
const H=data("HIST"),el=root.querySelector("#ep");if(!H||!el) return;
const f=v=>v==null?"—":(v<0?"−":v>0?"+":"")+Math.abs(v).toFixed(1)+"%",c=s=>s?`${f(s.during)}／${f(s.dd)}`:"—";
el.innerHTML=H.episodes.filter(e=>!e.live&&e.stats).map(e=>`<tr><td>${e.name}</td>${["GC","ES","NQ"].map(k=>`<td class="n">${c(e.stats[k])}</td>`).join("")}</tr>`).join("");
}
