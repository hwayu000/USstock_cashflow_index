<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { mount } from '../logic/consensus-mech';

const el = ref<HTMLElement>();
onMounted(() => { mount(el.value!); });
</script>

<template>
<div ref="el" class="page p-consensus-mech">
<div class="bar"><div class="in"><b>共識崩塌機制說明</b><a href="#/consensus">← 回雷達</a></div></div>
<div class="wrap">
  <h1>共識的厚度<br>由獨立證據決定</h1>
  <p class="lead">人數決定翻轉時的重量，獨立證據決定翻轉的門檻。多數人共用同一模型的判斷時，門檻下降而重量上升。</p>

  <section>
    <div class="sh"><span>01</span><h2>機制</h2></div>
    <div class="chain">
      <div><h3><i>1</i>共識變薄</h3><p>判斷相關係數為 ρ 時，再多人也只等於 1/ρ 份獨立證據。ρ=0.7 時只剩約 1.43 份，一份可信的新證據就足以推翻。</p></div>
      <div><h3><i>2</i>同時翻轉</h3><p>資訊趨同使所有人同時抵達臨界線，原本陸續翻轉的過程消失，反應與擾動不成比例。</p></div>
      <div><h3><i>3</i>建立慢、崩解快</h3><p>共識靠一個人傳一個人慢慢累積；崩解時所有人同時看到同一個訊號，不需要傳播。</p></div>
      <div><h3><i>4</i>快翻快回</h3><p>看多與看空兩個狀態都已存在，群體只是切換，所以恐慌消退也快。</p></div>
      <div><h3><i>5</i>定價先行</h3><p>翻轉臨近時，選擇權反推的分布會在下方長出第二峰；尾部保險也會變貴。</p></div>
      <div><h3><i>6</i>損益轉移</h3><p>跳空時做市商虧損約為 ½×|Γ|×ΔS²，與跳幅平方成正比，這筆錢轉給持有 Put 的人。</p></div>
    </div>
  </section>

  <section>
    <div class="sh"><span>02</span><h2>三個階段</h2></div>
    <div class="chain">
      <div><h3><i>1</i>沒有恐慌事件</h3><p><b>判定：</b>VIX 沒有達到恐慌條件。</p><p><b>做法：</b>波動安靜時買前端 Put，履約價放第二峰。自身判斷的機率須高於市場定價，倉位以半凱利為上限。</p></div>
      <div><h3><i>2</i>恐慌中</h3><p><b>判定：</b>VIX ≥ VIX3M，且 ≥ 前 20 日中位數 ×1.25。</p><p><b>做法：</b>賣給做市商的強制流，不留到反彈。</p></div>
      <div><h3><i>3</i>恐慌消退</h3><p><b>判定：</b>VIX ≤ 事件高點 ×0.85；超額回到高點時的 25% 即結束。</p><p><b>做法：</b>重新評估，不追賣。</p></div>
    </div>
    <p class="note">買的人一多，第二峰與保費會提前反映，差距隨之收窄，方法須持續重估。1.25 倍與 0.85 倍為本站設定。</p>
  </section>

  <section id="idx">
    <div class="sh"><span>03</span><h2>共識崩塌指數</h2></div>
    <div class="chain">
      <div><h3><i>A</i>翻轉強度</h3><p>VIX ÷ VIX3M 的 5 年百分位。前端恐慌高於中期，代表翻轉正在被定價。來源 Cboe。</p></div>
      <div><h3><i>B</i>市場同步</h3><p>COR3M 隱含相關的 5 年百分位。來源 Cboe。</p></div>
      <div><h3><i>C</i>Gamma 偏低</h3><p>100 減 GEX 的 5 年百分位。做市商 Gamma 越低，越無法緩衝價格跳動。來源 SqueezeMetrics。</p></div>
    </div>
    <p>指數 = 三項等權平均，0 至 100。區間：低 &lt; 40、中 40–60、偏高 60–75、高 ≥ 75。任一來源缺漏時以其餘兩項計算並在頁面標示。</p>
    <p><b>不納入 SKEW：</b>SKEW 與後續大跌呈反向（AUC 低於 0.5），尾部保險貴代表風險已被定價。</p>
    <p><b>區分力（AUC，0.5 為隨機，1 為完美）：</b>預測之後 21 日 SPX 回撤超過 5% 與 10%。</p>
    <div class="tbl"><table>
      <thead><tr><th>期間</th><th class="n">天數</th><th class="n">指數</th><th class="n">只看 VIX</th><th class="n">A 翻轉</th><th class="n">B 同步</th><th class="n">C Gamma</th><th class="n">SKEW</th></tr></thead>
      <tbody id="auc"></tbody>
    </table></div>
    <p class="note">每格為「回撤超過 5%／超過 10%」。成分 B、C 是看過初次回測後才選入，權重與區間門檻則在驗證前寫定；樣本內結果，2015–2020 年對 5% 回撤的區分力不如只看 VIX。</p>
  </section>

  <section>
    <div class="sh"><span>04</span><h2>訊號能信到什麼程度</h2></div>
    <p>只統計非事件日，條件成立後 21 個交易日的情況，區間 <span id="btr"></span>。樣本重疊，適合判斷方向，不適合當勝率。</p>
    <ul id="btn"></ul>
    <div class="tbl"><table>
      <thead><tr><th>條件</th><th class="n">天數</th><th class="n">21 日內翻轉</th><th class="n">回撤超過 5%</th><th class="n">回撤超過 10%</th></tr></thead>
      <tbody id="bt"></tbody>
    </table></div>
    <p class="note">＊ 看過初次回測後才加入，並非事前設定。COR3M 的差異主要來自 2021 年後；2015–2020 年高同步樣本只有 72 日且未見同樣結果。</p>
  </section>

  <section id="gs">
    <div class="sh"><span>05</span><h2>博弈態切換訊號</h2></div>
    <p>用波動率、看跌看漲比、趨勢強度與成交量，辨認市場在震盪、恐慌、退潮、冷清之間的切換。規則寫定後才回測，沒有依結果調整。每組所有條件在同一天成立才算切換，頁面與推播只記第一天。</p>
    <div class="tbl"><table>
      <thead><tr><th>組別</th><th>條件</th></tr></thead>
      <tbody>
        <tr><td style="white-space:nowrap">臨界時刻<br>震盪 → 絞殺</td><td>VIX ≥ 30 且前 20 個交易日內曾 ≤ 20；看跌看漲比 ≥ 1.0 且前 20 個交易日內曾 ≤ 0.7</td></tr>
        <tr><td style="white-space:nowrap">峰值過後<br>絞殺 → 衰退</td><td>前 60 個交易日內 VIX 曾 ≥ 30，且最近 10 個交易日全 &lt; 25；以 VIX 較該段高點回落 ≥ 30% 代表恐慌溢價回落；前 60 個交易日內看跌看漲比曾 ≥ 1.2 且當日 ≤ 0.9</td></tr>
        <tr><td style="white-space:nowrap">深水靜默<br>衰退 → 冷卻</td><td>VIX 連續 ≥ 10 個交易日 &lt; 20；S&amp;P 500 的 ADX(14) 前 60 個交易日內曾 &gt; 30 且當日 &lt; 20；最近 5 個交易日成交量各自低於前 50 日均量</td></tr>
      </tbody>
    </table></div>
    <p>回測區間 <span id="gsr"></span>，報酬為 S&amp;P 500 收盤，從觸發首日起算。同一段行情可能連續觸發多次，樣本彼此重疊。</p>
    <div class="tbl"><table>
      <thead><tr><th>組別</th><th class="n">觸發次數</th><th class="n">21 日報酬中位</th><th class="n">21 日內跌逾 5%</th><th class="n">63 日報酬中位</th><th class="n">63 日上漲比例</th></tr></thead>
      <tbody id="gsbt"></tbody>
    </table></div>
    <ul id="gsn"></ul>
    <p><b>政策不確定指數（EPU）只當背景參考。</b>2006 年以來 EPU 30 日均高於 300 的日子，之後 63 日 S&amp;P 500 報酬中位為 +6.0%，高於全期的 +3.6%，不能拿來預測下跌。頁面上的 200、300 兩條線是本站的參考刻度，官方沒有分級；最近幾天的數值為暫定，之後會修正。</p>
  </section>

  <section>
    <div class="sh"><span>06</span><h2>資料來源</h2></div>
    <ul>
      <li><b>Cboe 官方：</b><a href="https://www.cboe.com/tradable_products/vix/vix_historical_data/" target="_blank" rel="noopener">VIX 系列、SKEW、COR3M、DSPX、SPX 歷史資料</a>與 SPX 延遲選擇權報價，階段判定的唯一依據。Yahoo 為備援，每日比對最近 5 日。</li>
      <li><b>SqueezeMetrics：</b><a href="https://squeezemetrics.com/monitor/dix" target="_blank" rel="noopener">GEX</a>，2011 年起的每日資料。</li>
      <li><b>Yahoo Finance：</b>K 線與 KOSPI 跌幅，KOSPI 以 Naver 備援。盤中跌破 −8% 的日線代理，對照今年報導的 11 次熔斷全部命中，多計 1 日（7/2）。</li>
      <li><b>Cboe 看跌看漲比：</b><a href="https://www.cboe.com/us/options/market_statistics/daily/" target="_blank" rel="noopener">每日市場統計</a>的 TOTAL PUT/CALL RATIO，2019/10/7 起；更早為 Cboe 公布的 totalpc.csv（2006/11 起）。</li>
      <li><b>政策不確定指數：</b><a href="https://www.policyuncertainty.com/us_monthly.html" target="_blank" rel="noopener">policyuncertainty.com</a> 美國每日指數，與 FRED 的 USEPUINDXD 同源。</li>
      <li><b>Yahoo Finance：</b>S&amp;P 500 指數日線的高低點與成交量，用於 ADX 與成交量條件。</li>
    </ul>
    <p>本頁僅供資訊參考，不構成投資建議。選擇權可能損失全部權利金。</p>
  </section>
</div>
</div>
</template>
