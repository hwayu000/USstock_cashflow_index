import * as LWlib from 'lightweight-charts';
const LW: any = LWlib;   // 搬移來的圖表程式用寬鬆型別
/* 圖表放大到整個畫面。FULL：有工具列的主圖；FULL.view：標題列加鈕，放大時重畫；FULL.spark：訊號卡的小走勢，放大時換成有日期與刻度的走勢圖。
   整頁進入瀏覽器全螢幕、卡片鋪滿，說明浮窗才不會被蓋住；不支援全螢幕的瀏覽器只鋪滿視窗。 */

const ICON={on:'<path d="M7 2.5H2.5V7M11 2.5h4.5V7M7 15.5H2.5V11M11 15.5h4.5V11"/>',off:'<path d="M2.5 7H7V2.5M15.5 7H11V2.5M2.5 11H7v4.5M15.5 11H11v4.5"/>'};
const FULL: any = function(card: any, o: any){
  const tool=o.tool||card.querySelector(".ctool"),root=document.documentElement,btn=document.createElement("button");
  btn.type="button";btn.className="fullb";tool.append(btn);
  let on=false,home=null,y=0;
  const face=()=>{const n=on?"離開全螢幕":"全螢幕";btn.innerHTML=`<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">${ICON[on?"off":"on"]}</svg><span>${n}</span>`;btn.setAttribute("aria-label",n);btn.setAttribute("aria-pressed",String(on))};
  const set=v=>{
    if(v===on) return;const r=o.range&&o.range();on=v;
    if(on){y=scrollY;if(o.seg){home=document.createComment("");o.seg.before(home);tool.prepend(o.seg)}}
    else if(home){home.replaceWith(o.seg);home=null}
    card.classList.toggle("full",on);root.classList.toggle("fullon",on);face();
    if(o.change) o.change(on);
    if(!on) scrollTo({top:y,behavior:"instant"});
    // 寬度改變後圖表會保留每根寬度，日期範圍會跑掉，所以放回原本的範圍
    [30,160,420].forEach(t=>setTimeout(()=>{if(on===v&&r) o.setRange(r)},t));
  };
  btn.addEventListener("click",()=>{
    if(on){set(false);if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});return}
    set(true);if(root.requestFullscreen) root.requestFullscreen().catch(()=>{});
  });
  document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement) set(false)});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&on&&!document.fullscreenElement) set(false)});
  face();
};
/* 價格刻度：整數、不和現價標籤疊在一起、柱子那一段不寫價位。last() 是最新價，dg 是讀值的小數位數 */
FULL.axis=function(se,el,last,floor){
  se.applyOptions({priceFormat:{type:"custom",minMove:.01,formatter:v=>{
    if(v%5) return String(Math.round(v));
    const y=se.priceToCoordinate(v),c=se.priceToCoordinate(last());
    return y!=null&&(y<9||(c!=null&&Math.abs(y-c)<16&&Math.abs(v-last())>1e-6)||y>(el.clientHeight-28)*floor-20)?"":String(Math.round(v))}}});
};
/* 下方柱子的刻度，寫在右軸。vals 依重要順序，放得下才寫；floor 是柱子區的上緣 */
FULL.bars=function(ch,se,hist,el,floor,vals,u="",back){
  const pane=()=>el.clientHeight-ch.timeScale().height(),list=()=>{const H=pane(),out=[];
    vals.forEach(([v,t])=>{const y=hist.priceToCoordinate(v);if(y!=null&&y>H*floor-3&&y<H-7&&!out.some(o=>Math.abs(o.y-y)<18)) out.push({y,t:t||v+u})});
    return out.map(o=>({coordinate:()=>o.y,text:()=>o.t,textColor:()=>"#5c6570",backColor:()=>"rgba(255,255,255,0)",visible:()=>true,tickVisible:()=>false}))};
  // 價格的格線不進柱子區：先清掉，再畫柱子自己的格線（和右軸刻度同一組座標）與分隔線。back 重畫被清掉的底色帶
  const rule=(t,axis)=>t.useBitmapCoordinateSpace(({context:c,bitmapSize:b,verticalPixelRatio:r})=>{
    const y=Math.round((pane()*floor-12)*r),h=Math.max(1,Math.round(r));
    if(!axis){c.save();c.beginPath();c.rect(0,y,b.width,b.height-y);c.clip();c.clearRect(0,y,b.width,b.height-y);if(back) back(t);c.restore();
      c.fillStyle="rgba(15,17,20,.07)";list().forEach(o=>c.fillRect(0,Math.round(o.coordinate()*r),b.width,h))}
    c.fillStyle="rgba(15,17,20,.2)";c.fillRect(0,y,b.width,h)});
  const view=axis=>[{zOrder:()=>axis?"bottom":"normal",renderer:()=>({draw:t=>rule(t,axis)})}];
  se.attachPrimitive({updateAllViews(){},priceAxisViews:list,paneViews:()=>view(false),priceAxisPaneViews:()=>view(true)});
};
/* 線尾數值：放大時寫在線的右邊，太近就上下錯開。L：[y, 文字, 顏色] */
FULL.ends=function(L,x,top,bot){
  const a=L.map(([y,t,c])=>({y,t,c})).sort((p,q)=>p.y-q.y);
  for(let i=1;i<a.length;i++) a[i].y=Math.max(a[i].y,a[i-1].y+18);
  for(let i=a.length-1;i>=0;i--) a[i].y=Math.min(a[i].y,i===a.length-1?bot:a[i+1].y-18);
  return a.map(o=>`<text x="${x}" y="${(Math.max(top,o.y)+5).toFixed(1)}" font-size="14" font-weight="500" fill="${o.c}">${o.t}</text>`).join("");
};
/* 放大時縱軸貼著資料，不留半張空白。回傳 [下緣, 上緣]，5% 一格 */
FULL.fit=vs=>[Math.min(0,Math.floor(Math.min(...vs)*20)/20),Math.max(.05,Math.ceil(Math.max(...vs)*20)/20)];
/* 標題列：標題文字會重寫，所以鈕放在標題外面 */
FULL.view=function(card,draw){
  const h=card.querySelector("h3"),w=document.createElement("div");w.className="fhead";h.before(w);w.append(h);
  FULL(card,{tool:w,change:draw});
};
FULL.spark=function(card,s){
  const h=card.querySelector("h3"),sp=card.querySelector(".spark");if(!LW||!h||!sp) return;
  const day=d=>d.length===7?d+"-01":d,mon=s.S.every(x=>/^\d{4}-\d\d(-01)?$/.test(x[0])),name=d=>mon?d.slice(0,7).replace("-","/"):d.split("-").map(Number).join("/"),num=v=>v.toLocaleString("en-US",{minimumFractionDigits:s.d,maximumFractionDigits:s.d}).replace("-","−");
  const at=new Map<any,any>(s.S.map(x=>[day(x[0]),x])),last=s.S[s.S.length-1],u=s.unit?" "+s.unit:"";let big=null,ch=null;
  FULL(card,{tool:h,change:v=>{
    if(!v){if(ch) ch.remove();if(big) big.remove();ch=big=null;return}
    big=document.createElement("div");big.className="bigs";big.innerHTML='<div class="ohlc"></div><div class="bigc"></div>';sp.after(big);
    const nm=l=>l[1].replace(/\s*[\d.,/]+\s*(bp|億|%)?$/,"");
    const slim=innerWidth<560,rd=x=>{big.firstChild.innerHTML=`<span>${s.cap}</span><span>${name(x[0])}</span><span><b>${num(x[1])}</b>${u}</span>`};rd(last);
    ch=LW.createChart(big.lastChild,{autoSize:true,
      layout:{background:{type:"solid",color:"transparent"},textColor:"#5c6570",fontFamily:"Archivo, Noto Sans TC, sans-serif",fontSize:14},
      grid:{vertLines:{color:"rgba(15,17,20,.05)"},horzLines:{color:"rgba(15,17,20,.05)"}},
      rightPriceScale:{borderColor:"rgba(15,17,20,.2)",scaleMargins:{top:.08,bottom:.08}},timeScale:{borderColor:"rgba(15,17,20,.2)",rightOffset:0,tickMarkFormatter:(t,k)=>{const [Y,M,D]=typeof t==="string"?t.split("-").map(Number):[t.year,t.month,t.day];return k===0?Y+"年":k===1?M+"月":M+"/"+D}},
      crosshair:{mode:0,vertLine:{color:"rgba(15,17,20,.45)",style:2,labelBackgroundColor:"#0f1114"},horzLine:{color:"rgba(15,17,20,.3)",style:2,labelBackgroundColor:"#0f1114"}},
      handleScale:{axisPressedMouseMove:{time:true,price:false}},localization:{locale:"zh-TW",dateFormat:mon?"yyyy/MM":"yyyy/MM/dd"}});
    const L=s.lines||[],vs=s.S.map(x=>x[1]),lo=Math.min(...vs),hi=Math.max(...vs),gap=(hi-lo)||1,near=L.filter(l=>l[0]>lo-gap*.6&&l[0]<hi+gap*.6).map(l=>l[0]);
    let a=null;a=ch.addSeries(LW.AreaSeries,{lineColor:"#0f1114",lineWidth:2,topColor:"rgba(15,17,20,.10)",bottomColor:"rgba(15,17,20,0)",priceLineVisible:false,priceFormat:{type:"custom",minMove:Math.pow(10,-s.d),formatter:v=>{const own=L.find(l=>Math.abs(l[0]-v)<1e-6);if(own) return own[0].toLocaleString("en-US");const y=a&&a.priceToCoordinate(v),hit=y!=null&&(y<9||[last[1],...near].some(p=>Math.abs(p-v)>1e-6&&Math.abs(a.priceToCoordinate(p)-y)<20));return hit?"":gap>=10&&Math.abs(v-Math.round(v))<1e-6?Math.round(v).toLocaleString("en-US").replace("-","−"):num(v)}},
      autoscaleInfoProvider:()=>({priceRange:{minValue:Math.min(lo,...near),maxValue:Math.max(hi,...near)}})});
    a.setData(s.S.map(x=>({time:day(x[0]),value:x[1]})));
    L.filter(l=>near.includes(l[0])).forEach(l=>a.createPriceLine({price:l[0],color:l[2]||"#5c6570",lineWidth:1,lineStyle:2,axisLabelVisible:true,title:nm(l)}));
    const n=s.S.length,tag=L.some(l=>near.includes(l[0])&&nm(l)),fit=()=>ch&&ch.timeScale().setVisibleLogicalRange({from:-n*(slim?.08:.04),to:n*(1+(tag?76/(big.clientWidth-156):slim?.08:.03))});fit();   // 左邊留一點，第一個日期才不會被切
    ch.subscribeCrosshairMove(p=>{const t=p&&p.time;rd(t&&at.get(typeof t==="string"?t:`${t.year}-${String(t.month).padStart(2,"0")}-${String(t.day).padStart(2,"0")}`)||last)});
    [60,300,600].forEach(t=>setTimeout(fit,t));
  }});
};

export { FULL };
