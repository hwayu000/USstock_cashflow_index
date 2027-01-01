<script setup lang="ts">
import { onMounted, ref } from 'vue';
import TopBar from '../TopBar.vue';
import { mount } from '../logic/delever';

const el = ref<HTMLElement>();
onMounted(() => { mount(el.value!); });
</script>

<template>
<div ref="el" class="page p-delever">
<TopBar page="delever"><a href="#/delever/hist">指數歷史</a><a href="#/delever/comp">成分</a><a href="#/delever/capex">資本支出</a><a class="go" href="#/delever/mech">機制說明<i>→</i></a></TopBar>
<main class="wrap">
  <div class="dots tr" aria-hidden="true"></div>
  <section class="hero">
    <div class="card scorecard" id="score"></div>
    <div class="card nextcard" id="layers"></div>
  </section>
  <div id="errs"></div>

  <section class="sec" id="hist">
    <div class="sechead">
      <div><h2>指數歷史</h2></div>
    </div>
    <div class="card chartcard">
      <div class="ctool">
        <div class="chips" id="ranges" role="group" aria-label="時間範圍"></div>
        <div class="legend" id="legend"></div>
      </div>
      <div class="ohlc" id="ohlc"></div>
      <div id="tv"></div>
    </div>
    <div class="cmp one">
      <div class="card tblcard">
        <div class="calhead"><h3>各區之後 21 日的 S&amp;P&nbsp;500<span class="hmeta" id="calr"></span></h3></div>
        <div class="tblwrap"><table class="calt">
          <thead><tr><th>區間</th><th>出現比例</th><th>跌逾 5%</th><th>跌逾 10%</th><th>63 日內跌逾 10%</th></tr></thead>
          <tbody id="cal"></tbody></table></div>
        <p class="calnote" id="calnote"></p>
      </div>
    </div>
    <div class="cmp zcmp">
      <div class="card ovcard"><h3 id="zovt">各區之後走勢</h3><div class="chips" id="zchips" role="group" aria-label="分區" style="margin-top:12px"></div><div class="svgwrap" id="zov" style="margin-top:12px"></div><div class="lg" id="zovlg"></div></div>
      <div class="card ovcard"><h3>各區與全期對照<span class="hmeta" id="zbm"></span></h3><div id="zbars"></div></div>
    </div>
  </section>

  <section class="sec" id="comp">
    <div class="sechead"><div><h2>指數成分</h2></div><span class="meta">前兩項進指數</span></div>
    <div class="sigs" id="sigs"></div>
  </section>

  <section class="sec" id="capex">
    <div class="sechead"><div><h2>四大雲端資本支出</h2></div></div>
    <div class="capx"><div class="card ovcard"><h3><span class="fo">四大雲端</span>單季合計<span class="hmeta">億美元，柱頂為季增率</span></h3><div class="svgwrap" id="cap"></div></div><div class="card"><ul class="by" id="capby"></ul></div></div>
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
