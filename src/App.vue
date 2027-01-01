<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { createChart, LineSeries, type IChartApi, type ISeriesApi } from 'lightweight-charts';
import type { DashboardData, IndicatorItem } from './types';

type TabId = 'overview' | 'mechanics';

const activeTab = ref<TabId>('overview');
const data = ref<DashboardData | null>(null);
const loading = ref(true);
const errorMsg = ref('');
const selectedId = ref<string>('spread');
const chartContainer = ref<HTMLElement | null>(null);
const hoverReadout = ref<{ date: string; val: number } | null>(null);
let chartApi: IChartApi | null = null;
let lineSeries: ISeriesApi<'Line'> | null = null;
let resizeObs: ResizeObserver | null = null;

onMounted(async () => {
  try {
    const res = await fetch('./data/data.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as DashboardData;
    data.value = json;
    if (json.indicators.length > 0) {
      selectedId.value = json.indicators[0].id;
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '無法載入資料';
  } finally {
    loading.value = false;
  }
});

const selectedIndex = computed(() => {
  if (!data.value) return 0;
  const idx = data.value.indicators.findIndex((i) => i.id === selectedId.value);
  return idx >= 0 ? idx : 0;
});

const selectedIndicator = computed<IndicatorItem | null>(() => {
  if (!data.value || data.value.indicators.length === 0) return null;
  return data.value.indicators[selectedIndex.value] ?? data.value.indicators[0];
});

const activeAlertsCount = computed(() => {
  if (!data.value) return 0;
  return data.value.alerts.filter((a) => a.on).length;
});

const phaseSteps = [
  { id: 0, label: '平常期', desc: 'SOFR−IORB 正常' },
  { id: 1, label: '錢荒期', desc: '5 日內 3 天 > 5bp' },
  { id: 2, label: '退潮期', desc: '連續 20 日 ≤ 0bp' },
];

// 渲染 Lightweight Charts Canvas 圖表
function renderChart() {
  const el = chartContainer.value;
  const ind = selectedIndicator.value;
  if (!el || !ind || ind.series.length === 0) return;

  if (!chartApi) {
    chartApi = createChart(el, {
      width: el.clientWidth,
      height: 260,
      layout: {
        background: { color: '#ffffff' },
        textColor: '#4b5563',
        fontFamily: 'JetBrains Mono, monospace',
      },
      grid: {
        vertLines: { color: '#f3f4f6' },
        horzLines: { color: '#f3f4f6' },
      },
      rightPriceScale: {
        borderColor: '#e4e7eb',
      },
      timeScale: {
        borderColor: '#e4e7eb',
      },
      crosshair: {
        vertLine: { color: '#0f1114', width: 1, style: 3 },
        horzLine: { color: '#0f1114', width: 1, style: 3 },
      },
    });

    lineSeries = chartApi.addSeries(LineSeries, {
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
    });

    chartApi.subscribeCrosshairMove((param) => {
      if (!param.time || !lineSeries) {
        hoverReadout.value = null;
        return;
      }
      const pt = param.seriesData.get(lineSeries) as { value?: number } | undefined;
      if (pt && typeof pt.value === 'number') {
        hoverReadout.value = { date: String(param.time), val: pt.value };
      } else {
        hoverReadout.value = null;
      }
    });

    resizeObs = new ResizeObserver(() => {
      if (chartApi && chartContainer.value) {
        chartApi.applyOptions({ width: chartContainer.value.clientWidth });
      }
    });
    resizeObs.observe(el);
  }

  const color = ind.level === 'red' ? '#c80510' : '#0f1114';
  lineSeries?.applyOptions({ color });
  lineSeries?.setData(ind.series.map(([time, value]) => ({ time, value })));
  chartApi.timeScale().fitContent();
}

watch([selectedIndicator, activeTab, chartContainer], () => {
  if (activeTab.value === 'overview') {
    requestAnimationFrame(renderChart);
  }
});

onBeforeUnmount(() => {
  resizeObs?.disconnect();
  chartApi?.remove();
  chartApi = null;
  lineSeries = null;
});

function formatLevel(level: IndicatorItem['level']): string {
  if (level === 'red') return '警戒';
  if (level === 'yellow') return '留意';
  return '正常';
}

function selectIndicator(id: string) {
  selectedId.value = id;
  hoverReadout.value = null;
}
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <span class="brand-mark">US</span>
        <span>錢荒・借錢成本・去槓桿・共識崩塌</span>
      </div>

      <nav class="nav-pills" aria-label="主導覽">
        <button
          type="button"
          class="nav-pill"
          :class="{ active: activeTab === 'overview' }"
          @click="activeTab = 'overview'"
        >
          總覽儀表板
        </button>
        <button
          type="button"
          class="nav-pill"
          :class="{ active: activeTab === 'mechanics' }"
          @click="activeTab = 'mechanics'"
        >
          機制說明
        </button>
        <a class="nav-pill" href="./consensus/index.html" style="text-decoration: none">共識崩塌</a>
        <a class="nav-pill" href="./borrow/index.html" style="text-decoration: none">借錢成本</a>
        <a class="nav-pill" href="./delever/index.html" style="text-decoration: none">去槓桿</a>
        <a class="nav-pill" href="./liquidity/index.html" style="text-decoration: none">流動性</a>
      </nav>
    </div>
  </header>

  <main class="wrap">
    <div v-if="loading" class="card" style="text-align: center; padding: 48px">
      <span class="mono" style="color: var(--mute)">載入即時數據中...</span>
    </div>

    <div v-else-if="errorMsg" class="card" style="border-color: var(--red)">
      <strong style="color: var(--red)">資料載入失敗：</strong>
      <span class="mono">{{ errorMsg }}</span>
    </div>

    <!-- 分頁 1：總覽儀表板（統一白底 + 圖1排版 + 圖2卡片） -->
    <template v-else-if="data && activeTab === 'overview'">
      <section class="hero-grid">
        <!-- 左卡：階段與進度條（參考圖 2） -->
        <div class="card">
          <div class="card-head">
            <div>
              <div class="mono label-sm">CURRENT REGIME</div>
              <h1 class="regime-title">{{ data.regime }}</h1>
            </div>
            <span class="status-badge">
              <span class="dot-live" />
              Ready · {{ data.live.asof }}
            </span>
          </div>

          <div class="stepper" role="list" aria-label="階段進度">
            <div
              v-for="step in phaseSteps"
              :key="step.id"
              class="step-item"
              :class="{ current: data.phase === step.id }"
              role="listitem"
            >
              <div class="step-circle" />
              <div class="step-label">{{ step.label }}</div>
              <div class="step-desc">{{ step.desc }}</div>
            </div>
          </div>

          <div v-if="data.next[0]" class="next-box">
            <div class="mono label-sm">NEXT TRIGGER · {{ data.next[0].h }}</div>
            <p class="next-desc">{{ data.next[0].p }}</p>
            <div class="progress-track">
              <div
                class="progress-fill"
                :style="{ width: `${Math.min(100, (data.next[0].cur / Math.max(1, data.next[0].goal)) * 100)}%` }"
              />
            </div>
            <div class="mono progress-meta">
              <span>目前進度</span>
              <span>{{ data.next[0].cur }} / {{ data.next[0].goal }} {{ data.next[0].unit }}</span>
            </div>
          </div>
        </div>

        <!-- 右卡：等寬字體規格摘要（參考圖 2） -->
        <div class="card spec-card">
          <div class="spec-title">系統狀態摘要</div>
          <div class="spec-list mono">
            <div class="spec-row">
              <span class="spec-k">資料基準日</span>
              <span class="spec-v">{{ data.live.asof }}</span>
            </div>
            <div class="spec-row">
              <span class="spec-k">季節因子</span>
              <span class="spec-v">{{ data.live.season }}</span>
            </div>
            <div class="spec-row">
              <span class="spec-k">壓力指數</span>
              <span class="spec-v">{{ data.stress }} / 10</span>
            </div>
            <div class="spec-row">
              <span class="spec-k">觸發警示</span>
              <span class="spec-v">{{ activeAlertsCount }} / {{ data.alerts.length }}</span>
            </div>
            <div class="spec-row">
              <span class="spec-k">最後更新</span>
              <span class="spec-v">{{ data.updated }}</span>
            </div>
          </div>

          <div class="spec-foot">
            <span class="mono" style="font-size: 12px; color: var(--mute)">main · ready</span>
            <button type="button" class="btn-black" @click="activeTab = 'mechanics'">
              查看機制說明
            </button>
          </div>
        </div>
      </section>

      <!-- 數據圖表與對照表（參考圖 1 排版，統一白底） -->
      <section v-if="selectedIndicator" class="card" style="margin-top: 20px">
        <div class="editorial-head">
          <div class="mono editorial-num">
            <span style="color: var(--red)">{{ String(selectedIndex + 1).padStart(2, '0') }}</span>
            <span> / {{ String(data.indicators.length).padStart(2, '0') }}</span>
            <span class="editorial-group">{{ selectedIndicator.group.toUpperCase() }}</span>
          </div>
          <div class="mono editorial-src">{{ selectedIndicator.src }}</div>
        </div>

        <h2 class="editorial-title">{{ selectedIndicator.name }}</h2>
        <p class="editorial-sub">{{ selectedIndicator.why }}</p>

        <!-- Lightweight Charts Canvas 折線圖 -->
        <div class="chart-box">
          <div ref="chartContainer" class="chart-canvas" />

          <div class="mono chart-readout">
            <template v-if="hoverReadout">
              <span>{{ hoverReadout.date }}</span>
              <strong>{{ hoverReadout.val }} {{ selectedIndicator.unit }}</strong>
            </template>
            <template v-else>
              <span>數據筆數：{{ selectedIndicator.series.length }} 筆</span>
              <span>
                最新：<strong>{{ selectedIndicator.value }} {{ selectedIndicator.unit }}</strong>
              </span>
            </template>
          </div>
        </div>

        <!-- 數據對照表（點擊切換上方圖表） -->
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr class="mono">
                <th>指標名稱</th>
                <th class="num">最新數值</th>
                <th>狀態</th>
                <th class="num">更新日期</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="ind in data.indicators"
                :key="ind.id"
                :class="{ selected: ind.id === selectedIndicator.id }"
                @click="selectIndicator(ind.id)"
              >
                <td>
                  <span class="ind-dot" :class="ind.level" />
                  {{ ind.name }}
                </td>
                <td class="num mono">{{ ind.value }} {{ ind.unit }}</td>
                <td>
                  <span class="lvl-pill" :class="ind.level">{{ formatLevel(ind.level) }}</span>
                </td>
                <td class="num mono" style="color: var(--mute)">{{ ind.date }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- 分頁 2：機制說明（參考圖 3：藍圈編號 + 左文右圖） -->
    <section v-else-if="activeTab === 'mechanics'" class="card">
      <div class="mech-block">
        <div class="mech-text">
          <div class="mech-head">
            <span class="blue-num">1</span>
            <h2>錢荒判定（SOFR − IORB 利差）</h2>
          </div>
          <p>
            當隔夜擔保融資利率（SOFR）高於銀行準備金餘額利率（IORB）超過 5bp，代表銀行體系在回購市場借錢比把錢放在聯儲還貴。
          </p>
          <p class="mech-note">
            排除月初、月底與年底的季節性波動；若連續 5 個一般交易日內有 3 天高於 5bp，即進入「錢荒期」。
          </p>
        </div>
        <div class="mech-diagram">
          <svg viewBox="0 0 320 140" class="diagram-svg">
            <line x1="20" y1="90" x2="300" y2="90" stroke="#0f1114" stroke-width="1.5" stroke-dasharray="4 4" />
            <text x="24" y="82" font-size="11" fill="#6b7280" font-family="JetBrains Mono">IORB + 5bp 門檻</text>
            <polyline points="30,110 90,100 150,60 210,45 270,35" fill="none" stroke="#e30613" stroke-width="2.5" />
            <circle cx="150" cy="60" r="4" fill="#e30613" />
            <circle cx="210" cy="45" r="4" fill="#e30613" />
            <circle cx="270" cy="35" r="4" fill="#e30613" />
            <text x="195" y="25" font-size="11" fill="#e30613" font-family="Noto Sans TC">進入錢荒（3/5 日）</text>
          </svg>
        </div>
      </div>

      <hr class="mech-divider" />

      <div class="mech-block">
        <div class="mech-text">
          <div class="mech-head">
            <span class="blue-num">2</span>
            <h2>退潮與解除條件</h2>
          </div>
          <p>
            當聯儲透過淨買債（RMP）或財政部 TGA 放水回補銀行準備金，使 SOFR − IORB 連續 3 日回落至 0bp 以下，並維持 20 個交易日，系統才判定「錢荒解除」。
          </p>
        </div>
        <div class="mech-diagram">
          <svg viewBox="0 0 320 140" class="diagram-svg">
            <line x1="20" y1="70" x2="300" y2="70" stroke="#0f1114" stroke-width="1.5" stroke-dasharray="4 4" />
            <text x="24" y="62" font-size="11" fill="#6b7280" font-family="JetBrains Mono">0bp 基準線</text>
            <polyline points="30,35 90,50 150,85 210,95 270,100" fill="none" stroke="#00875a" stroke-width="2.5" />
            <text x="175" y="118" font-size="11" fill="#00875a" font-family="Noto Sans TC">連續 20 日 ≤ 0 解除</text>
          </svg>
        </div>
      </div>

      <div class="mech-footer mono">PAGE 1 / 1</div>
    </section>
  </main>
</template>

<style scoped>
.hero-grid {
  display: grid;
  grid-template-columns: 1.25fr 1fr;
  gap: 20px;
}

@media (max-width: 900px) {
  .hero-grid {
    grid-template-columns: 1fr;
  }
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.label-sm {
  font-size: 12px;
  color: var(--mute);
  letter-spacing: 0.04em;
}

.regime-title {
  margin: 6px 0 0;
  font-size: 36px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  font-size: 12px;
  font-family: var(--mono);
  color: var(--ink-2);
}

.dot-live {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--green);
}

.stepper {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-top: 28px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}

.step-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  opacity: 0.45;
}

.step-item.current {
  opacity: 1;
}

.step-circle {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--line-strong);
  margin-bottom: 4px;
}

.step-item.current .step-circle {
  border-color: var(--ink);
  background: var(--ink);
}

.step-label {
  font-size: 14px;
  font-weight: 700;
}

.step-desc {
  font-size: 12px;
  color: var(--mute);
}

.next-box {
  margin-top: 24px;
  padding-top: 18px;
  border-top: 1px solid var(--line);
}

.next-desc {
  margin: 6px 0 12px;
  font-size: 13px;
  color: var(--ink-2);
}

.progress-track {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--ink);
}

.progress-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 12px;
  color: var(--mute);
}

.spec-card {
  display: flex;
  flex-direction: column;
}

.spec-title {
  font-size: 15px;
  font-weight: 700;
  margin-bottom: 16px;
}

.spec-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 13px;
}

.spec-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
}

.spec-k {
  color: var(--mute);
}

.spec-v {
  color: var(--ink);
  font-weight: 500;
}

.spec-foot {
  margin-top: auto;
  padding-top: 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.editorial-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
}

.editorial-num {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}

.editorial-group {
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  color: var(--ink-2);
}

.editorial-src {
  color: var(--mute);
}

.editorial-title {
  margin: 12px 0 6px;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.editorial-sub {
  margin: 0 0 18px;
  font-size: 14px;
  color: var(--ink-2);
}

.chart-box {
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px;
  background: #fff;
}

.chart-svg {
  width: 100%;
  height: auto;
  display: block;
}

.chart-readout {
  display: flex;
  justify-content: space-between;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--mute);
}

.chart-readout strong {
  color: var(--ink);
}

.table-wrap {
  margin-top: 20px;
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.data-table th,
.data-table td {
  padding: 12px 10px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}

.data-table th {
  font-size: 12px;
  color: var(--mute);
  font-weight: 500;
}

.data-table th.num,
.data-table td.num {
  text-align: right;
}

.data-table tbody tr {
  cursor: pointer;
  transition: background 0.12s ease;
}

.data-table tbody tr:hover {
  background: var(--surface-subtle);
}

.data-table tbody tr.selected {
  background: #f3f4f6;
  font-weight: 600;
}

.ind-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  margin-right: 8px;
}

.ind-dot.red {
  background: var(--red);
}

.ind-dot.yellow {
  background: var(--amber);
}

.ind-dot.green {
  background: var(--green);
}

.lvl-pill {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--line);
}

.lvl-pill.red {
  color: var(--red);
  border-color: rgba(227, 6, 19, 0.3);
}

.lvl-pill.yellow {
  color: var(--amber);
  border-color: rgba(180, 83, 9, 0.3);
}

.lvl-pill.green {
  color: var(--green);
  border-color: rgba(0, 135, 90, 0.3);
}

.mech-block {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 28px;
  align-items: center;
}

@media (max-width: 820px) {
  .mech-block {
    grid-template-columns: 1fr;
  }
}

.mech-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.mech-head h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.blue-num {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--blue);
  color: #fff;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  flex: none;
}

.mech-text p {
  margin: 0 0 10px;
  font-size: 14px;
  line-height: 1.65;
  color: var(--ink-2);
}

.mech-note {
  color: var(--mute) !important;
  font-size: 13px !important;
}

.mech-diagram {
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px;
  background: #fff;
}

.diagram-svg {
  width: 100%;
  height: auto;
  display: block;
}

.mech-divider {
  border: 0;
  border-top: 1px solid var(--line);
  margin: 28px 0;
}

.mech-footer {
  margin-top: 24px;
  text-align: right;
  font-size: 12px;
  color: var(--mute);
}
</style>
