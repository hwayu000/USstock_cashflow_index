// 首頁轉到 Vue 版；舊的「#區塊」連結改成總覽的對應路由
(() => {
  const h = location.hash;
  const to = /^#[^/]/.test(h) ? `#/overview/${h.slice(1)}` : h;
  location.replace(`app/index.html${location.search}${to}`);
})();
