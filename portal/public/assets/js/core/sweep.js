/**
 * 轻量版 sweep 页面转场：充值成功后从按钮位置扩散一圈彩色波纹，
 * 页面轻微前倾/模糊，波纹盖住旧页面后切换路由，再淡出露出新页面。
 *
 * 纯原生实现，不依赖 WebGL；尊重 prefers-reduced-motion。
 * 用法：
 *   await sweepPage({
 *     trigger: button,
 *     colors: ['#0d4d1e', '#3fae2a', '#86d44a', '#e4f5dc'],
 *     work: api.recharge(...),      // 等待的异步工作；失败则不播动画
 *     change: (result) => navigate(), // 波纹盖住后执行页面切换
 *   });
 */

export const SWEEP_GREEN = ['#0d4d1e', '#3fae2a', '#86d44a', '#e4f5dc'];

let sweeping = false;

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function pageRoot() {
  return document.getElementById('app');
}

function clearPageState() {
  const root = pageRoot();
  if (!root) return;
  root.classList.remove('is-sweep-waiting', 'is-sweep-wave');
}

function buildOverlay(trigger, colors) {
  const rect = trigger.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const overlay = document.createElement('div');
  overlay.className = 'sweep-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.setProperty('--sweep-x', `${Math.round(x)}px`);
  overlay.style.setProperty('--sweep-y', `${Math.round(y)}px`);
  const palette = Array.isArray(colors) && colors.length === 4 ? colors : SWEEP_GREEN;
  palette.forEach((color, index) => overlay.style.setProperty(`--sweep-c${index + 1}`, color));
  return overlay;
}

/**
 * @param {{
 *   trigger: HTMLElement,
 *   work?: Promise<unknown>,
 *   change: (value: unknown) => unknown,
 *   colors?: string[],
 * }} options
 * @returns {Promise<boolean>} 是否播放了波纹
 */
export async function sweepPage({ trigger, work, change, colors = SWEEP_GREEN }) {
  const canAnimate = Boolean(trigger) && !prefersReducedMotion() && !sweeping;
  if (!canAnimate) {
    const value = work ? await work : undefined;
    await change(value);
    return false;
  }

  sweeping = true;
  const root = pageRoot();
  trigger.classList.add('is-sweep-pending');
  root?.classList.add('is-sweep-waiting');

  let value;
  try {
    value = work ? await work : undefined;
  } catch (err) {
    trigger.classList.remove('is-sweep-pending');
    clearPageState();
    sweeping = false;
    throw err;
  }

  trigger.classList.remove('is-sweep-pending');
  trigger.classList.add('is-sweep-success');
  let overlay = null;
  try {
    await sleep(220);

    overlay = buildOverlay(trigger, colors);
    document.body.appendChild(overlay);
    // 触发一帧后再播放，确保过渡动画开始。
    overlay.getBoundingClientRect();
    overlay.classList.add('is-running');
    root?.classList.add('is-sweep-wave');

    await sleep(520);
    await change(value);
    root?.classList.remove('is-sweep-wave');

    await sleep(260);
    overlay.classList.add('is-leaving');
    clearPageState();
    await sleep(340);
    overlay.remove();
    overlay = null;
    trigger.classList.remove('is-sweep-success');
    return true;
  } finally {
    clearPageState();
    if (overlay && overlay.isConnected) overlay.remove();
    trigger.classList.remove('is-sweep-pending', 'is-sweep-success');
    sweeping = false;
  }
}
