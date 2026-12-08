/**
 * 登录 / 注册页的 Liquid Glass 交互：
 * - 指针在玻璃卡片上移动时，镜面高光跟随指针；
 * - 卡片做极轻微的 3D 倾斜（<= 2.4deg），离开后弹回；
 * - 触屏或减少动态效果时不启用倾斜。
 */

export function initLiquidAuth(root, ctx) {
  const card = root.querySelector('.auth-card');
  if (!card) return () => {};

  const finePointer = typeof window.matchMedia === 'function'
    && window.matchMedia('(pointer: fine)').matches;
  const reducedMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const reset = () => {
    card.classList.remove('is-pointer');
    card.style.setProperty('--glass-x', '50%');
    card.style.setProperty('--glass-y', '0%');
    card.style.setProperty('--glass-tilt-x', '0deg');
    card.style.setProperty('--glass-tilt-y', '0deg');
  };

  if (!finePointer) {
    reset();
    return () => {};
  }

  let frame = 0;
  let lastEvent = null;

  const apply = () => {
    frame = 0;
    if (!lastEvent) return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(1, Math.max(0, (lastEvent.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (lastEvent.clientY - rect.top) / rect.height));
    card.style.setProperty('--glass-x', `${(x * 100).toFixed(1)}%`);
    card.style.setProperty('--glass-y', `${(y * 100).toFixed(1)}%`);
    if (!reducedMotion) {
      card.style.setProperty('--glass-tilt-x', `${((0.5 - y) * 2.4).toFixed(2)}deg`);
      card.style.setProperty('--glass-tilt-y', `${((x - 0.5) * 2.4).toFixed(2)}deg`);
    }
    card.classList.add('is-pointer');
  };

  const onMove = (event) => {
    lastEvent = event;
    if (frame) return;
    frame = window.requestAnimationFrame(apply);
  };

  const onLeave = () => {
    if (frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
    lastEvent = null;
    reset();
  };

  card.addEventListener('pointermove', onMove, { passive: true });
  card.addEventListener('pointerleave', onLeave);
  card.addEventListener('pointercancel', onLeave);

  const cleanup = () => {
    if (frame) window.cancelAnimationFrame(frame);
    card.removeEventListener('pointermove', onMove);
    card.removeEventListener('pointerleave', onLeave);
    card.removeEventListener('pointercancel', onLeave);
    reset();
  };
  if (ctx && typeof ctx.onCleanup === 'function') ctx.onCleanup(cleanup);
  return cleanup;
}
