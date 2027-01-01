(() => {
  'use strict';
  const K = 'slid';
  const root = new URL('.', document.currentScript.src).href;
  const home = document.currentScript.dataset.home || `${root}index.html`;
  try { if (localStorage.getItem(K) === '1') return; } catch { /* 不能儲存時改記在這個分頁 */ }
  if (window.name === K) return;
  // Vue 版只有一個 HTML：總覽原本就不擋，切到其他分頁時由 App.vue 重新載入再進到這裡
  if ('route' in document.currentScript.dataset && /^(#\/?(overview(\/.*)?)?)?$/.test(location.hash)) { window.__locked = true; return; }

  document.write('<body><plaintext hidden>');   // 後面的內容不再解析，頁面程式不會執行
  const css = document.createElement('style');
  css.textContent = `
    html,body{height:100%;margin:0;background:#fff}
    .gt{min-height:100%;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:32px;padding:0 24px 14vh;box-sizing:border-box}
    .gt a{display:block;width:44px;height:44px;border-radius:50%}
    .gt svg{display:block}
    .gt{transition:opacity .22s ease .34s}
    .gt.go{opacity:0}
    .sl{--x:0px;--p:0;position:relative;width:100%;max-width:320px;height:64px;box-sizing:border-box;border-radius:32px;background:linear-gradient(180deg,#e6e9ed,#f2f4f6 55%,#f8f9fa);box-shadow:inset 0 2px 4px rgba(16,24,40,.12),inset 0 0 0 1px rgba(15,17,20,.06),0 1px 0 #fff;user-select:none;-webkit-user-select:none;touch-action:none}
    .sl .fl{position:absolute;inset:0;border-radius:32px;overflow:hidden;opacity:calc(var(--p)*8);clip-path:inset(0 calc(100% - var(--x) - 64px) 0 0 round 32px);background:radial-gradient(90px 64px at calc(var(--x) + 32px) 50%,rgba(227,6,19,.5),transparent),linear-gradient(180deg,#2b313a,#14171b 70%,#0f1114);box-shadow:inset 0 1px 0 rgba(255,255,255,.14)}
    .sl .fl svg{position:absolute;inset:0;width:100%;height:100%;clip-path:inset(0 calc(100% - var(--x) - 32px) 0 0)}
    .sl .ch{position:absolute;right:22px;top:50%;margin-top:-8px;color:#59626d;opacity:calc(1 - var(--p)*1.8)}
    .sl .ch path{animation:gtch 1.8s ease-in-out infinite}
    .sl .ch path:nth-child(2){animation-delay:.18s}
    .sl .ch path:nth-child(3){animation-delay:.36s}
    @keyframes gtch{0%,60%,100%{opacity:.22}25%{opacity:1}}
    .sl .kn{position:absolute;left:5px;top:5px;width:54px;height:54px;border-radius:50%;transform:translateX(var(--x));cursor:grab;touch-action:none}
    .sl .kn:focus{outline:none}
    .sl .kn:focus-visible{outline:2px solid #0f1114;outline-offset:4px}
    .sl .kn i{position:absolute;inset:0;border-radius:50%;display:grid;place-items:center;background:linear-gradient(180deg,#fff,#eff1f4);box-shadow:inset 0 1px 0 #fff,inset 0 -1px 1px rgba(16,24,40,.06),0 0 0 1px rgba(15,17,20,.07),0 1px 2px rgba(16,24,40,.14),0 8px 16px -6px rgba(16,24,40,.34);transition:transform .2s cubic-bezier(.2,.7,.2,1),box-shadow .2s}
    .sl.on .kn{cursor:grabbing}
    .sl.on .kn i{transform:scale(1.08);box-shadow:inset 0 1px 0 #fff,inset 0 -1px 1px rgba(16,24,40,.06),0 0 0 1px rgba(15,17,20,.05),0 3px 6px rgba(16,24,40,.18),0 14px 26px -8px rgba(16,24,40,.5)}
    .sl .kn path{fill:none;stroke:#0f1114;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;transition:opacity .14s,stroke-dashoffset .26s ease .08s}
    .sl .ok{stroke:#e30613 !important;stroke-width:2.2 !important;stroke-dasharray:18;stroke-dashoffset:18;opacity:0}
    .sl.yes .ar{opacity:0}
    .sl.yes .ok{opacity:1;stroke-dashoffset:0}
    .sl .kn::before{content:"";position:absolute;inset:0;border-radius:50%;box-shadow:0 0 0 2px rgba(227,6,19,.55);opacity:0}
    .sl.yes .kn::before{animation:gtrp .5s ease-out}
    @keyframes gtrp{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.9)}}
    .sl.ease .kn{transition:transform .34s cubic-bezier(.3,1.3,.5,1)}
    .sl.ease .fl svg{transition:clip-path .34s cubic-bezier(.3,1.3,.5,1)}
    .sl.ease .fl{transition:clip-path .34s cubic-bezier(.3,1.3,.5,1),opacity .34s}
    .sl.ease .ch{transition:opacity .34s}
    @media(prefers-reduced-motion:reduce){.gt,.gt *,.gt *::before{transition:none !important;animation:none !important}}`;
  document.head.append(css);
  const box = document.createElement('div');
  box.className = 'gt';
  box.innerHTML = `<a href="${home}" aria-label="總覽"><svg viewBox="0 0 26 26" width="44" height="44" aria-hidden="true"><circle cx="13" cy="13" r="12" fill="none" stroke="#0f1114" stroke-width="1.2"/><path d="M3.5 18.5c2 0 2.6-3.2 4-3.2s1.7 2.2 3 2.2 2-10.5 4.8-10.5 3.2 11.5 7.2 11.5" fill="none" stroke="#e30613" stroke-width="1.6" stroke-linecap="round"/></svg></a>
    <div class="sl"><div class="fl"><svg viewBox="0 0 320 64" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="gtg"><stop offset="0" stop-color="#e30613" stop-opacity=".15"/><stop offset=".5" stop-color="#ff3b45"/></linearGradient></defs><path d="M18 42L34 38 46 43 60 33 72 37 88 24 98 31 112 27 126 41 138 35 152 45 168 30 180 34 194 20 206 28 222 23 236 36 250 29 266 18 280 25 302 16" fill="none" stroke="url(#gtg)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></div>
      <svg class="ch" viewBox="0 0 44 16" width="44" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2l6 6-6 6"/><path d="M19 2l6 6-6 6"/><path d="M35 2l6 6-6 6"/></svg>
      <div class="kn" role="slider" tabindex="0" aria-label="→" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i><svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true"><path class="ar" d="M4 10h12M11 5l5 5-5 5"/><path class="ok" d="M4.5 10.5l3.8 3.8 7.2-8"/></svg></i></div></div>`;
  document.body.prepend(box);

  const sl = box.querySelector('.sl'), kn = box.querySelector('.kn');
  const max = () => sl.clientWidth - 64;
  let x = 0, from = null, done = false;
  const put = v => {
    x = Math.max(0, Math.min(max(), v));
    const p = x / max();
    sl.style.setProperty('--x', x + 'px');
    sl.style.setProperty('--p', p);
    kn.setAttribute('aria-valuenow', Math.round(p * 100));
  };
  const end = () => {
    sl.classList.remove('on');
    sl.classList.add('ease');
    if (x < max() * 0.95) { put(0); return; }
    done = true;
    put(max());
    try { localStorage.setItem(K, '1'); } catch { window.name = K; }
    sl.classList.add('yes');
    box.classList.add('go');
    setTimeout(() => location.reload(), 560);
  };
  kn.addEventListener('pointerdown', e => {
    if (done || from !== null || e.button) return;
    from = { id: e.pointerId, at: e.clientX - x };
    kn.setPointerCapture(e.pointerId);
    sl.classList.remove('ease');
    sl.classList.add('on');
  });
  kn.addEventListener('pointermove', e => { if (from && e.pointerId === from.id) put(e.clientX - from.at); });
  for (const t of ['pointerup', 'pointercancel']) kn.addEventListener(t, e => {
    if (!from || e.pointerId !== from.id) return;
    from = null;
    if (t === 'pointercancel') x = 0;
    end();
  });
  kn.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d || done) return;
    e.preventDefault();
    sl.classList.add('ease');
    put(x + d * max() / 8);
    if (x >= max() * 0.95) end();
  });
  addEventListener('resize', () => { if (!done && !from) put(0); });
})();
