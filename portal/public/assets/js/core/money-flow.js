/**
 * 余额刷新数字动画（NumberFlow 风格的轻量实现）。
 * 在页面显示余额时调用 animateBalances：
 * - 记住上一次余额（localStorage，30 分钟内有效）；
 * - 余额变化时数字从旧值滚动到新值，并带模糊/上浮和颜色提示；
 * - 尊重 prefers-reduced-motion。
 */

const STORE_PREFIX = 'portal:lastBalance';
const MAX_AGE_MS = 30 * 60 * 1000;

function reducedMotion() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function storageKey(ctx, key) {
  const user = (ctx && ctx.me) || {};
  const id = user.id || (user.user && user.user.id) || 'anon';
  return `${STORE_PREFIX}:${id}:${key}`;
}

function readPrevious(ctx, key) {
  try {
    const raw = window.localStorage.getItem(storageKey(ctx, key));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Number.isFinite(Number(parsed.value))) return null;
    if (Date.now() - Number(parsed.at || 0) > MAX_AGE_MS) return null;
    return Number(parsed.value);
  } catch {
    return null;
  }
}

function rememberBalance(ctx, key, cents) {
  try {
    window.localStorage.setItem(
      storageKey(ctx, key),
      JSON.stringify({ value: Number(cents) || 0, at: Date.now() }),
    );
  } catch {
    // 隐私模式/存储不可用时忽略，只做静态展示。
  }
}

function setText(elements, text) {
  for (const el of elements) el.textContent = text;
}

/**
 * @param {HTMLElement|HTMLElement[]} target 显示余额的元素
 * @param {number} cents 最新余额（分）
 * @param {object} ctx 页面上下文（需要 ctx.ui.money 与 ctx.me）
 * @param {{key?: string}} options
 */
export function animateBalances(target, cents, ctx, { key = 'balance' } = {}) {
  const elements = (Array.isArray(target) ? target : [target]).filter(Boolean);
  if (!elements.length) return;
  const format = (value) => ctx.ui.money(Number(value) || 0);
  const value = Number(cents) || 0;
  const previous = readPrevious(ctx, key);
  rememberBalance(ctx, key, value);

  if (reducedMotion() || previous == null || previous === value) {
    setText(elements, format(value));
    return;
  }

  const rising = value > previous;
  setText(elements, format(previous));
  for (const el of elements) {
    el.classList.add('money-flowing', rising ? 'is-up' : 'is-down');
  }

  const distance = Math.abs(value - previous);
  const duration = Math.min(1500, Math.max(600, Math.log10(distance + 1) * 520));
  const startedAt = performance.now();

  const step = (now) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - (1 - progress) ** 3;
    const current = Math.round(previous + (value - previous) * eased);
    setText(elements, format(current));
    if (progress < 1) {
      window.requestAnimationFrame(step);
      return;
    }
    setText(elements, format(value));
    for (const el of elements) {
      el.classList.remove('is-up', 'is-down');
      window.setTimeout(() => el.classList.remove('money-flowing'), 650);
    }
  };
  window.requestAnimationFrame(step);
}
