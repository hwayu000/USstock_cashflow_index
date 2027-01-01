<script setup lang="ts">
import { onMounted, ref } from 'vue';
import TopBar from '../TopBar.vue';
import { mount } from '../logic/liquidity';
import { mountSettle } from '../logic/settle';

const el = ref<HTMLElement>();
onMounted(() => { mount(el.value!); mountSettle(el.value!); });
</script>

<template>
<div ref="el" class="page p-liquidity">
<TopBar page="liquidity"><a href="#/liquidity/hist">歷次對照</a><a href="#/liquidity/sig">訊號</a><a href="#/liquidity/settle">結算日曆</a><a class="go" href="#/liquidity/mech">機制說明<i>→</i></a></TopBar>
<main class="wrap">
  <div class="dots tr" aria-hidden="true"></div>
  <section class="hero">
    <div class="card phasecard">
      <h1 class="phase" id="phase">—</h1>
      <div class="rail" id="rail"></div>
      <div class="orb" aria-hidden="true"></div>
    </div>
    <div class="card nextcard" id="next"></div>
  </section>

  <section class="sec" id="hist">
    <div class="sechead">
      <div><h2>歷次錢荒對照</h2></div>
      <div class="seg" id="symtab" role="group" aria-label="商品"></div>
    </div>
    <div class="card chartcard">
      <div class="ctool">
        <div class="chips" id="chips"></div>
        <div class="legend">
          <span><i style="background:rgba(227,6,19,.3)"></i>錢荒</span>
          <span><i style="background:rgba(11,95,214,.3)"></i>補水</span>
          <span><i style="background:rgba(0,135,90,.3)"></i>修復</span>
          <span><i style="background:repeating-linear-gradient(135deg,var(--pc) 0 2px,transparent 2px 5px)"></i>目前階段</span>
          <span><span class="bar_"><i style="height:14px;background:rgba(227,6,19,.85)"></i><i style="height:9px;background:rgba(214,150,0,.7)"></i><i style="height:6px;background:rgba(15,17,20,.28)"></i></span>隔夜資金利差 &gt;5／0–5／&lt;0 bp</span>
        </div>
      </div>
      <div class="ohlc" id="ohlc"></div>
      <div id="tv"></div>
    </div>
    <div class="cmp">
      <div class="card tblcard"><div class="tblwrap"><table>
        <thead><tr><th>事件</th><th>階段</th><th>利差高點</th><th>事件期間</th><th>期間最深</th><th>修復後 60 日</th></tr></thead>
        <tbody id="eps"></tbody></table></div></div>
      <div class="card ovcard">
        <h3 id="ovt">各次走勢疊圖</h3>
        <div id="ov"></div>
        <div class="lg" id="ovlg"></div>
      </div>
    </div>
  </section>

  <section class="sec" id="sig">
    <div class="sechead"><div><h2>訊號</h2></div></div>
    <div class="sigs" id="sigs"></div>
    <div class="err" id="errs"></div>
  </section>

  <section class="sec" id="settle">
    <div class="sechead"><div><h2>國債結算日曆</h2></div><span class="meta" id="stlmeta"></span></div>
    <div class="card calwrap">
      <div class="callg" id="stllg"></div>
      <div class="seg" id="stlm" role="group" aria-label="月份"></div>
      <div class="months" id="stl"></div>
      <div class="cdet" id="stldet"></div>
    </div>
  </section>

  <section class="sec">
    <div class="sechead"><div><h2>警示條件</h2></div><span class="meta" id="alcount"></span></div>
    <div class="card alcard" id="alerts"></div>
  </section>

  <div class="dots bl" aria-hidden="true"></div>
  <footer class="foot">
    <span>資料：<a href="#/overview/src">來源與每日核對</a></span>
    <span>圖表：<a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView</a> Lightweight Charts™</span>
    <span>非投資建議</span>
  </footer>
</main>
</div>
</template>
