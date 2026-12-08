/**
 * 玻璃 Switch：原生 checkbox 的渐进增强。
 * - 保留原生 checkbox 语义（Tab / Space 可切换）；
 * - 点击轨道切换；按住滑块可左右拖动；
 * - 拖动时滑块放大成透明透镜，跨过轨道时颜色过渡；
 * - 尊重 prefers-reduced-motion。
 */

const KNOB_SIZE = 20;
const TRACK_PADDING = 2;

function travelOf(track) {
  return Math.max(0, track.clientWidth - KNOB_SIZE - TRACK_PADDING * 2);
}

function setKnob(track, input, ratio) {
  const distance = travelOf(track);
  const value = Math.min(1, Math.max(0, ratio));
  track.style.setProperty('--sw-x', `${Math.round(distance * value)}px`);
  const on = value >= 0.5;
  if (input.checked !== on) input.checked = on;
  input.setAttribute('aria-checked', String(on));
}

function initSwitch(control) {
  if (!control || control.dataset.glassSwitch === '1') return;
  const input = control.querySelector('input[type="checkbox"]');
  const track = control.querySelector('.a-switch-track');
  if (!input || !track) return;
  control.dataset.glassSwitch = '1';
  input.setAttribute('role', 'switch');
  if (control.dataset.color) control.style.setProperty('--sw-color', control.dataset.color);

  const sync = () => {
    const distance = travelOf(track);
    track.style.setProperty('--sw-x', `${input.checked ? distance : 0}px`);
    input.setAttribute('aria-checked', String(input.checked));
  };
  sync();
  input.addEventListener('change', sync);

  let drag = null;

  const moveTo = (event) => {
    if (input.disabled) return;
    const rect = track.getBoundingClientRect();
    const distance = Math.max(0, rect.width - KNOB_SIZE - TRACK_PADDING * 2);
    const x = Math.min(Math.max(event.clientX - rect.left - TRACK_PADDING - KNOB_SIZE / 2, 0), distance);
    const ratio = distance ? x / distance : input.checked ? 1 : 0;
    setKnob(track, input, ratio);
  };

  track.addEventListener('pointerdown', (event) => {
    if (input.disabled) return;
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    try {
      track.setPointerCapture(event.pointerId);
    } catch {
      // 某些浏览器/鼠标事件没有 pointer capture，不影响点击切换。
    }
    drag = { startX: event.clientX, moved: false };
    control.classList.add('is-dragging');
    moveTo(event);
  });

  track.addEventListener('pointermove', (event) => {
    if (!drag) return;
    if (Math.abs(event.clientX - drag.startX) > 3) drag.moved = true;
    moveTo(event);
  });

  const finish = (event) => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    control.classList.remove('is-dragging');
    if (!moved) input.checked = !input.checked;
    sync();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  track.addEventListener('pointerup', finish);
  track.addEventListener('pointercancel', finish);
  // 阻止 label 的默认激活，避免手动切换和原生切换叠加导致状态被翻回去。
  track.addEventListener('click', (event) => {
    event.preventDefault();
  });
}

export function initGlassSwitches(root = document) {
  root.querySelectorAll('.a-switch-control').forEach(initSwitch);
}
