<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { mount } from '../logic/borrow-mech';

const el = ref<HTMLElement>();
onMounted(() => { mount(el.value!); });
</script>

<template>
<div ref="el" class="page p-borrow-mech">
<div class="bar"><div class="in"><b>借錢成本機制說明</b><a href="#/borrow">← 回雷達</a></div></div>
<div class="wrap">
  <h1>錢沒有不見<br>是變貴了</h1>
  <p class="lead">銀行體系的錢夠用，低評等公司借錢還是可能變得很貴。信用債的利差往往先反映壓力，所以除了看錢夠不夠，也要看借錢的價格。</p>

  <section>
    <div class="sh"><span>01</span><h2>機制</h2></div>
    <div class="chain">
      <div><h3><i>1</i>先排除管道</h3><p>隔夜資金缺不缺，看 SOFR − IORB 與常備回購用量。2025/10/31 是 +32bp、504 億美元，2026/11/30 是 +13bp、417 億美元，隔天用量就回落。</p></div>
      <div><h3><i>2</i>準備金帳本</h3><p>準備金變動 ＝ 聯準會證券變動 − TGA 變動 − 逆回購變動 − 流通現金變動。2026/10/7 到 10/28 的週三水位，準備金少 1,268 億，TGA 多 1,298 億，幾乎是一對一。</p></div>
      <div><h3><i>3</i>結算日才抽錢</h3><p>拍賣日不交錢，結算日才從準備金拿走。逆回購餘額偏低時沒有緩衝，月底與大額結算日的資金利率容易跳升。</p></div>
      <div><h3><i>4</i>短端領漲＝加息重估</h3><p>2026/11/9 到 11/13，2 年期升 32bp、10 年期升 27bp。短端升得比長端多，通常反映市場重估升息，而不是國債供給。</p></div>
      <div><h3><i>5</i>借錢成本＝無風險＋利差</h3><p>2026/11/19 的 5 年期美債 4.86%，加上利差後，投資級約 5.80%，CCC 級約 18.47%。11/13 到 11/19 美債降 12bp，高收益利差擴 29bp、CCC 擴 45bp，利率下降的好處被利差抵銷。</p></div>
      <div><h3><i>6</i>看債判斷股</h3><p>指數在高區時，之後 21 日美股出現超過 10% 回撤的比例高於平常，數字列在下方。</p></div>
    </div>
  </section>

  <section>
    <div class="sh"><span>02</span><h2>三層判讀順序</h2></div>
    <div class="chain">
      <div><h3><i>1</i>管道層</h3><p><b>問：</b>錢夠不夠？</p><p><b>看：</b>SOFR − IORB、常備回購用量、準備金、TGA、逆回購。沿用錢荒分頁，不重複計算。</p></div>
      <div><h3><i>2</i>價格層</h3><p><b>問：</b>是不是加息預期？</p><p><b>看：</b>2 年與 10 年期 21 日變化、10 年隱含通脹。2 年期上升 ≥ 25bp 且多於 10 年期，判為短端加息重估。</p></div>
      <div><h3><i>3</i>信用層</h3><p><b>問：</b>貴在誰身上？</p><p><b>看：</b>借錢成本指數。高收益債落後公債、也落後投資級，代表壓力在最需要借錢的低評等。</p></div>
    </div>
  </section>

  <section id="idx">
    <div class="sh"><span>03</span><h2>借錢成本指數</h2></div>
    <div class="chain">
      <div><h3><i>A</i>高收益對公債</h3><p>HYG ÷ IEF 還原收盤的 21 日變化取負號，再算 5 年百分位。高收益債總報酬落後同期公債越多，信用利差擴得越多。</p></div>
      <div><h3><i>C</i>高收益對投資級</h3><p>HYG ÷ LQD 的 21 日變化取負號，再算 5 年百分位。壓力集中在低評等時，這項會比 A 更突出。</p></div>
      <div><h3><i>B</i>短端加息重估＊</h3><p>2 年期殖利率 21 日變化的 5 年百分位。事先列為第三項，回測為反向，移出指數，只留在價格層。</p></div>
    </div>
    <p>指數 ＝ A、C 等權平均，0 至 100。區間：低 &lt; 40、中 40–60、偏高 60–75、高 ≥ 75。用 ETF 比值而非 ICE 利差，是因為 FRED 只提供 ICE 近 3 年資料，不夠算 5 年百分位與回測；ETF 自 2007 年起有每日資料。</p>
    <p><b>區分力（AUC，0.5 為隨機，1 為完美）：</b>預測之後 21 日 SPX 回撤超過 5% 與 10%。</p>
    <div class="tbl"><table>
      <thead><tr><th>期間</th><th class="n">天數</th><th class="n">指數</th><th class="n">事先三成分</th><th class="n">A 對公債</th><th class="n">C 對投資級</th><th class="n">B 短端＊</th></tr></thead>
      <tbody id="auc"></tbody>
    </table></div>
    <p class="note">每格為「回撤超過 5%／超過 10%」。參數（21 日、5 年窗、區間門檻）在回測前寫定。＊ B 在看過結果後移出：大跌多半伴隨降息預期，2 年期反而下行。指數對 10% 回撤有區分力，對 5% 回撤接近隨機；「偏高」區的 10% 回撤比例與全期平均相近，訊號集中在「高」區。</p>
  </section>

  <section>
    <div class="sh"><span>04</span><h2>回測結果</h2></div>
    <ul id="obs"></ul>
  </section>

  <section>
    <div class="sh"><span>05</span><h2>未納入與原因</h2></div>
    <ul>
      <li><b>單一公司 CDS 與債券殖利率：</b>沒有免費可靠的每日來源，不納入。</li>
      <li><b>ICE 信用利差：</b>FRED 只提供近 3 年，不夠算 5 年百分位，因此只放觀察卡。CCC 的參考線 12.15% 是 2026/10/1 的水準。</li>
      <li><b>股漲債不跟：</b>QQQ 單日 ≥ +2% 而高收益債落後時，後續回撤沒有比較多，只留作觀察。</li>
    </ul>
  </section>

  <section>
    <div class="sh"><span>06</span><h2>資料來源</h2></div>
    <ul>
      <li><b>Yahoo Finance：</b>HYG、LQD、IEF、QQQ、S&amp;P 500 還原收盤，信用債 ETF 須用含配息的總報酬；2012/11/1 漏列的配息依 iShares 官方配息表補上。</li>
      <li><b>美國財政部：</b><a href="https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve" target="_blank" rel="noopener">每日名目與實際殖利率</a>，2006 年起。</li>
      <li><b>TreasuryDirect：</b><a href="https://www.treasurydirect.gov/auctions/upcoming/" target="_blank" rel="noopener">標售公告與結果</a>，依結算日加總。</li>
      <li><b>FRED：</b>ICE BofA 高收益、CCC 及以下、投資級 OAS。</li>
    </ul>
    <p>本頁僅供資訊參考，不構成投資建議。</p>
  </section>
</div>
</div>
</template>
