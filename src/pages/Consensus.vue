<script setup lang="ts">
import { onMounted, ref } from 'vue';
import TopBar from '../TopBar.vue';
import { mount } from '../logic/consensus';

const el = ref<HTMLElement>();
onMounted(() => { mount(el.value!); });
</script>

<template>
<div ref="el" class="page p-consensus">
<TopBar page="consensus"><a href="#/consensus/hist">指數歷史</a><a href="#/consensus/comp">成分</a><a href="#/consensus/gs">博弈態</a><a class="go" href="#/consensus/mech">機制說明<i>→</i></a></TopBar>
<main class="wrap">
  <div class="dots tr" aria-hidden="true"></div>
  <section class="hero">
    <div class="card scorecard" id="score"></div>
    <div class="card nextcard" id="next"></div>
  </section>
  <div id="errs"></div>

  <section class="sec" id="hist">
    <div class="sechead">
      <div><h2>指數歷史</h2></div>
      <div class="seg" id="symtab" role="group" aria-label="商品"></div>
    </div>
    <div class="card chartcard">
      <div class="ctool">
        <div class="chips" id="ranges" role="group" aria-label="時間範圍"></div>
        <div class="legend" id="legend"></div>
      </div>
      <div class="ohlc" id="ohlc"></div>
      <div id="tv"></div>
    </div>
    <div class="cmp">
      <div class="card tblcard">
        <div class="calhead"><h3>各區之後 21 日的 S&amp;P&nbsp;500 <span class="hmeta" id="calr"></span></h3></div>
        <div class="tblwrap"><table class="calt">
          <thead><tr><th>區間</th><th>出現比例</th><th>跌逾 5%</th><th>跌逾 10%</th></tr></thead>
          <tbody id="cal"></tbody></table></div>
        <p class="calnote" id="calnote"></p>
      </div>
      <div class="card ovcard">
        <h3 id="ovt">恐慌消退曲線</h3>
        <div class="svgwrap" id="ov" style="margin-top:12px"></div>
        <div class="lg" id="ovlg"></div>
      </div>
    </div>
  </section>

  <section class="sec" id="comp">
    <div class="sechead"><div><h2>指數成分</h2></div><span class="meta">5 年百分位・等權</span></div>
    <div class="sigs" id="sigs"></div>
    <div class="card refcard">
      <h3 class="rh">未納入指數</h3>
      <ul class="lights" id="refs"></ul>
    </div>
  </section>

  <section class="sec" id="gs">
    <div class="sechead"><div><h2>博弈態切換訊號</h2></div><span class="meta" id="gsasof"></span></div>
    <div class="seg gspick" id="gspick" role="group" aria-label="博弈態"></div>
    <div class="gsgrid" id="gsl"></div>
    <div class="card chartcard gschart">
      <div class="ctool">
        <div class="seg" id="gsasset" role="group" aria-label="資產"></div>
        <div class="chips" id="gschips" role="group" aria-label="組別"></div>
        <div class="chips" id="gsrange" role="group" aria-label="時間範圍"></div>
      </div>
      <div class="ohlc" id="gsohlc"></div>
      <div class="panes" id="gstv"></div>
      <div class="lgx" id="gslg"></div>
    </div>
    <div class="cmp gscmp">
      <div class="card ovcard"><h3 id="gsovt">觸發後走勢</h3><div class="svgwrap" id="gsov" style="margin-top:12px"></div><div class="lg" id="gsovlg"></div></div>
      <div class="card ovcard"><h3 id="gsbarst">觸發後與全期對照</h3><div id="gsbars"></div></div>
    </div>
  </section>

  <section class="sec">
    <div class="sechead"><div><h2>警示條件</h2></div><span class="meta" id="alcount"></span></div>
    <div class="card alcard" id="alerts"></div>
  </section>

  <section class="sec" id="src">
    <div class="sechead"><div><h2>資料來源</h2></div></div>
    <div class="srcs" id="srcs"></div>
  </section>

  <footer class="foot">
    <span>圖表：<a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView</a> Lightweight Charts™</span>
    <span>非投資建議</span>
  </footer>
</main>
</div>
</template>
