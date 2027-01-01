<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { mount } from '../logic/delever-mech';

const el = ref<HTMLElement>();
onMounted(() => { mount(el.value!); });
</script>

<template>
<div ref="el" class="page p-delever-mech">
<div class="bar"><div class="in"><b>去槓桿機制說明</b><a href="#/delever">← 回雷達</a></div></div>
<div class="wrap">
  <h1>跌得深<br>多半是有人非賣不可</h1>
  <p class="lead">借錢買股的人、照波動定部位的基金，碰到線就得賣，跟看不看好無關。他們開始縮部位時，同樣的壞消息會跌得比較深。</p>

  <section>
    <div class="sh"><span>01</span><h2>機制</h2></div>
    <div class="chain">
      <div><h3><i>1</i>跌一點，要賣很多</h3><p>本金 100、保證金 20%、持倉 500。跌 4% 後本金剩 80，只能持有 400，等於要再賣 80。保證金同時調高到 25%，就要賣 160。</p></div>
      <div><h3><i>2</i>波動變大，部位自己縮</h3><p>部位 ＝ 目標波動 ÷ 實際波動。波動加倍，部位砍半，沒有人需要看壞市場。</p></div>
      <div><h3><i>3</i>賣單引出賣單</h3><p>每輪引出的比例是 x，總跌幅約為最初的 1 ÷（1 − x）。x 由 0.5 升到 0.8，放大倍數由 2 倍變 5 倍。</p></div>
    </div>
  </section>

  <section id="idx">
    <div class="sh"><span>02</span><h2>去槓桿指數</h2></div>
    <div class="chain">
      <div><h3><i>A</i>債市波動 MOVE＊</h3><p>MOVE 日收盤的 5 年百分位。公債是全市場的抵押品，它的波動一升，各類槓桿資金都要縮部位。</p></div>
      <div><h3><i>B</i>融資餘額縮水＊</h3><p>FINRA 融資借款 3 個月變化取負號，再算 5 年百分位。回測時某月資料一律以次月 25 日才算看得到；實際提早公布時，從第一次看到的交易日起算。</p></div>
      <div><h3><i>=</i>指數</h3><p>A、B 等權平均，0 至 100。區間：低 &lt; 40、中 40–60、偏高 60–75、高 ≥ 75。</p></div>
    </div>
    <p><b>區分力（AUC，0.5 為隨機，1 為完美）：</b>前一個數字是之後 21 日回撤超過 10%，後一個是 63 日回撤超過 10%。</p>
    <div class="tbl"><table>
      <thead><tr><th>期間</th><th class="n">天數</th><th class="n">指數</th><th class="n">A MOVE</th><th class="n">B 融資縮水</th><th class="n">波動控制減碼</th><th class="n">借款 ÷ 現金</th><th class="n">融資年增率</th></tr></thead>
      <tbody id="auc"></tbody>
    </table></div>
    <p class="note">＊ 兩項是從 10 個候選裡看過回測後選入，成績會偏樂觀。單看 MOVE 的區分力和指數相近，加入融資的好處是 2016 年以後 63 日的判別較好。2016 年以後整體區分力比之前弱。</p>
    <p class="note" id="eps"></p>
  </section>

  <section>
    <div class="sh"><span>03</span><h2>測過但沒有納入</h2></div>
    <ul>
      <li><b>借款 ÷ 現金、融資年增率：</b>方向相反，數字越高的時候之後大跌反而少。借款 ÷ 現金留在頁面，說明跌下來時有多少緩衝。</li>
      <li><b>波動控制減碼：</b>減碼多半發生在已經下跌之後，全期區分力不到 0.6，只看狀態。</li>
      <li><b>等權重落後市值加權、日圓急升、費半超漲：</b>2016 年以後的區分力在 0.5 上下或方向相反，沒有放進頁面。</li>
      <li><b>四大雲端資本支出：</b>一季一筆，樣本太少，無法回測，只看季增率有沒有連續放緩。</li>
    </ul>
  </section>

  <section>
    <div class="sh"><span>04</span><h2>資料來源</h2></div>
    <ul>
      <li><b>Yahoo Finance：</b>標普 500、MOVE 日收盤。</li>
      <li><b>FINRA：</b><a href="https://www.finra.org/rules-guidance/key-topics/margin-accounts/margin-statistics" target="_blank" rel="noopener">Margin Statistics</a>，每月公布，1997 年起。</li>
      <li><b>SEC EDGAR：</b>微軟、Alphabet、亞馬遜、Meta 的資本支出。申報是年初累計值，相減還原成單季；亞馬遜採「購買生產性資產」項目，其餘採「購買不動產、廠房及設備」。</li>
    </ul>
    <p>本頁僅供資訊參考，不構成投資建議。</p>
  </section>
</div>
</div>
</template>
