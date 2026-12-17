/* 圖表放大到整個畫面：K 線與全部副圖同時放進一屏。
   整頁進入瀏覽器全螢幕、卡片鋪滿，說明浮窗才不會被蓋住；不支援全螢幕的瀏覽器只鋪滿視窗。 */
(function(){
const ICON={on:'<path d="M7 2.5H2.5V7M11 2.5h4.5V7M7 15.5H2.5V11M11 15.5h4.5V11"/>',off:'<path d="M2.5 7H7V2.5M15.5 7H11V2.5M2.5 11H7v4.5M15.5 11H11v4.5"/>'};
window.FULL=function(card,o){
  const tool=card.querySelector(".ctool"),root=document.documentElement,btn=document.createElement("button");
  btn.type="button";btn.className="fullb";tool.append(btn);
  let on=false,home=null,y=0;
  const face=()=>{const n=on?"離開全螢幕":"全螢幕";btn.innerHTML=`<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">${ICON[on?"off":"on"]}</svg><span>${n}</span>`;btn.setAttribute("aria-label",n);btn.setAttribute("aria-pressed",on)};
  const set=v=>{
    if(v===on) return;const r=o.range();on=v;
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
})();
