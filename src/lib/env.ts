/* 資料檔是原版那些 data/*.js（主機每天更新），外殼只讀全域變數、不打包。各頁拿到自己的複本，互不影響。 */
export const data = (name: string): any => {
  const v = (window as any)[name];
  return v === undefined ? undefined : structuredClone(v);
};
/* 藏起來的分頁寬度是 0，不重畫；切回來時外殼會補一次 resize */
export const onResize = (root: HTMLElement, fn: () => void) =>
  addEventListener('resize', () => { if (root.offsetParent !== null || root.getClientRects().length) fn(); });
