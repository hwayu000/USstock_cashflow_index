<script setup lang="ts">
import { nextTick, onMounted, reactive, ref } from 'vue';
import Overview from './pages/Overview.vue';
import Liquidity from './pages/Liquidity.vue';
import Borrow from './pages/Borrow.vue';
import Delever from './pages/Delever.vue';
import Consensus from './pages/Consensus.vue';
import LiquidityMech from './pages/LiquidityMech.vue';
import BorrowMech from './pages/BorrowMech.vue';
import DeleverMech from './pages/DeleverMech.vue';
import ConsensusMech from './pages/ConsensusMech.vue';

const VIEWS: Record<string, { comp: any; title: string }> = {
  'overview': { comp: Overview, title: '總覽｜錢荒・借錢成本・去槓桿・共識崩塌' },
  'liquidity': { comp: Liquidity, title: '黃金錢荒儀表板' },
  'borrow': { comp: Borrow, title: '借錢成本雷達' },
  'delever': { comp: Delever, title: '去槓桿雷達' },
  'consensus': { comp: Consensus, title: '共識崩塌雷達' },
  'liquidity-mech': { comp: LiquidityMech, title: '錢荒機制說明' },
  'borrow-mech': { comp: BorrowMech, title: '借錢成本機制說明' },
  'delever-mech': { comp: DeleverMech, title: '去槓桿機制說明' },
  'consensus-mech': { comp: ConsensusMech, title: '共識崩塌機制說明' },
};

/* #/頁[/區塊] ｜ #/頁/mech[:段落] */
const parse = () => {
  const [page = '', sub = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const mech = /^mech(:|$)/.test(sub);
  const key = mech ? `${page}-mech` : page;
  if (!VIEWS[key]) return { key: 'overview', anchor: '' };
  return { key, anchor: mech ? sub.split(':')[1] || '' : sub };
};

const current = ref(parse().key);
const visited = reactive(new Set<string>([current.value]));

async function go() {
  /* 交割段搬到黃金錢荒了，舊網址照原版轉過去 */
  if (/^#\/?borrow\/settle$/.test(location.hash)) return location.replace('#/liquidity/settle');
  const { key, anchor } = parse();
  /* 總覽原本就不擋，其他頁沒解鎖要過滑動門：重新載入讓 gate.js 接手 */
  if (key !== 'overview' && (window as any).__locked) return location.reload();
  current.value = key;
  visited.add(key);
  document.title = VIEWS[key].title;
  await nextTick();
  const el = document.querySelector<HTMLElement>(`.p-${key}`)!;
  document.documentElement.style.setProperty('--pc', el.style.getPropertyValue('--pc'));
  /* 原版只有這四頁的 html 有捲動留白；錢荒頁與說明頁沒有 */
  document.documentElement.style.scrollPaddingTop = /^(overview|borrow|delever|consensus)$/.test(key) ? '84px' : '';
  dispatchEvent(new Event('resize'));   // 藏著的時候改過視窗大小，切回來要重畫
  /* 等圖表量完寬度重畫完再捲，否則上方高度還會變、落點會偏 */
  if (anchor) await document.fonts.ready;   // 字型晚到會把上面撐高
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const target = anchor ? el.querySelector(`#${anchor}`) : null;
  if (target) target.scrollIntoView();
  else scrollTo({ top: 0, behavior: 'instant' });
}

onMounted(() => {
  addEventListener('hashchange', go);
  /* 網址沒變時再點同一個錨點，原版一樣會捲過去 */
  document.addEventListener('click', e => {
    const a = (e.target as Element).closest?.('a[href^="#/"]');
    if (a && a.getAttribute('href') === location.hash) go();
  });
  go();
});
</script>

<template>
<template v-for="(v, key) in VIEWS" :key="key">
  <component :is="v.comp" v-if="visited.has(key as string)" v-show="current === key" />
</template>
</template>
