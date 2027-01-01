<script setup lang="ts">
defineProps<{ page: string }>();
</script>

<template>
<header class="bar"><div class="in">
  <div class="brand"><span class="logo" aria-hidden="true"><svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="none" stroke="#0f1114" stroke-width="1.5"/><path d="M3.5 18.5c2 0 2.6-3.2 4-3.2s1.7 2.2 3 2.2 2-10.5 4.8-10.5 3.2 11.5 7.2 11.5" fill="none" stroke="#e30613" stroke-width="1.9" stroke-linecap="round"/></svg></span><div class="tabs" role="navigation" aria-label="儀表板切換"><a :aria-current="page === 'overview' ? 'page' : undefined" :href="page === 'overview' ? undefined : '#/overview'">總覽</a><a :aria-current="page === 'liquidity' ? 'page' : undefined" :href="page === 'liquidity' ? undefined : '#/liquidity'">黃金錢荒</a><a :aria-current="page === 'borrow' ? 'page' : undefined" :href="page === 'borrow' ? undefined : '#/borrow'">借錢成本</a><a :aria-current="page === 'delever' ? 'page' : undefined" :href="page === 'delever' ? undefined : '#/delever'">去槓桿</a><a :aria-current="page === 'consensus' ? 'page' : undefined" :href="page === 'consensus' ? undefined : '#/consensus'">共識崩塌</a></div></div>
  <span class="live" id="stamp">—</span>
  <nav v-if="$slots.default"><slot /></nav>
</div></header>
</template>
