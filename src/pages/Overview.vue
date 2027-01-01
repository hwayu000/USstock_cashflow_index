<script setup lang="ts">
import { onMounted, ref } from 'vue';
import TopBar from '../TopBar.vue';
import { mount } from '../logic/overview';

const el = ref<HTMLElement>();
onMounted(() => { mount(el.value!); });
</script>

<template>
<div ref="el" class="page p-overview">
<TopBar page="overview"></TopBar>
<main class="wrap">
  <section class="ovtiles" id="tiles" aria-label="四項指標"></section>
  <div id="errs"></div>
  <section class="duo">
    <div class="card box"><h2>觸發中的警示</h2><ul class="onl" id="onl"></ul></div>
    <div class="card box"><h2>博弈態切換訊號<a href="#/consensus/gs">看條件</a></h2><div class="gsb" id="gsb"></div></div>
  </section>
  <section class="duo rev" id="rng">
    <div class="card box"><h2 id="rgh"></h2><div class="rg" id="rg"></div></div>
    <div class="card box"><h2>接下來的事件與當天振幅<button type="button" class="tipq" id="t-ev" aria-label="說明">?</button></h2><table class="evt"><thead><tr><th>台北時間</th><th></th><th>S&amp;P 500</th><th>GOLD</th></tr></thead><tbody id="evs"></tbody></table></div>
  </section>
  <section class="sec" id="ov">
    <div class="sechead"><div><h2>指標對照走勢</h2></div><div class="seg" id="asset" role="group" aria-label="資產"></div></div>
    <div class="card chartcard ovchart">
      <div class="ctool">
        <div class="chips" id="range" role="group" aria-label="時間範圍"></div>
        <div class="seg" id="pane" role="group" aria-label="指標"></div>
      </div>
      <div class="ohlc" id="ohlc"></div>
      <div class="panes" id="ovtv"></div>
      <div class="lgx" id="lg"></div>
    </div>
  </section>
  <section class="sec" id="src">
    <div class="sechead"><div><h2>資料來源</h2></div><span class="meta" id="srcmeta"></span></div>
    <div class="card tblcard srctbl"><table><thead><tr><th>資料</th><th>來源</th><th>最新</th><th>每日核對</th></tr></thead><tbody id="srcs"></tbody></table><button type="button" class="more" id="srcmore"></button></div>
  </section>
  <footer class="foot">
    <span>圖表：<a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView</a> Lightweight Charts™</span>
    <span>非投資建議</span>
  </footer>
</main>
</div>
</template>
