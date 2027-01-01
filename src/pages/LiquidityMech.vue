<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { mount } from '../logic/liquidity-mech';

const el = ref<HTMLElement>();
onMounted(() => { mount(el.value!); });
</script>

<template>
<div ref="el" class="page p-liquidity-mech">
<div class="bar"><div class="in"><b>錢荒機制說明</b><a href="#/liquidity">← 回儀表板</a></div></div>
<div class="wrap">
  <h1>隔夜資金缺錢時<br>資產怎麼走</h1>
  <p class="lead">儀表板追蹤的邏輯：美元資金緊張時，需要現金的機構可能賣出容易變現的資產；資金補上後，壓力才會消退。</p>

  <section>
    <div class="sh"><span>01</span><h2>機制</h2></div>
    <div class="chain">
      <div><h3><i>1</i>利多卻下跌</h3><p>利率與美元條件對黃金有利，金價卻大跌時，要多看一項：是不是有人急著換現金。</p></div>
      <div><h3><i>2</i>回購市場缺美元</h3><p>短期資金利率走高，市場寧可付高價借錢，也不願使用聯準會的緊急窗口。</p></div>
      <div><h3><i>3</i>賣資產換現金</h3><p>黃金與股票當天就能換成現金，可能被賣來籌錢。歷次錢荒期間的實際漲跌列在下方，黃金並沒有每次都跌。</p></div>
      <div><h3><i>4</i>緩衝耗盡</h3><p>銀行體系的閒置資金與逆回購餘額偏低，吸收衝擊的能力下降。</p></div>
      <div><h3><i>5</i>補水</h3><p>財政部釋出帳戶資金、聯準會增購短債，把現金送回市場。</p></div>
      <div><h3><i>6</i>修復</h3><p>隔夜資金利率回到正常，觀察 20 個交易日確認沒有再度緊張。</p></div>
    </div>
  </section>

  <section>
    <div class="sh"><span>02</span><h2>三個階段</h2></div>
    <div class="chain">
      <div><h3><i>1</i>錢荒期</h3><p>隔夜資金利率持續偏高。月初月底與年底每年固定會跳高，不算在內。</p></div>
      <div><h3><i>2</i>補水期</h3><p>聯準會淨買債，資金開始回流。</p></div>
      <div><h3><i>3</i>修復期</h3><p>隔夜資金利率回到正常，觀察期。</p></div>
    </div>
  </section>

  <section>
    <div class="sh"><span>03</span><h2>歷次錢荒期間的漲跌</h2></div>
    <div class="tbl"><table>
      <thead><tr><th>事件</th><th class="n">GOLD</th><th class="n">S&amp;P 500</th><th class="n">NAS100</th></tr></thead>
      <tbody id="ep"></tbody>
    </table></div>
    <p class="note">每格為「期間報酬／期間最深」，報酬用期貨收盤、最深用盤中低點，從錢荒前一日算到補水結束，沒有補水的算到錢荒結束。次數少，只能看方向。</p>
  </section>

  <section>
    <div class="sh"><span>04</span><h2>資料來源</h2></div>
    <p>紐約聯儲、美國財政部、FRED、CFTC、Yahoo Finance，每個交易日自動更新。本頁僅供資訊參考，不構成投資建議。</p>
  </section>
</div>
</div>
</template>
