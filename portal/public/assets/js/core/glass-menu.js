/**
 * 轻量玻璃下拉菜单（零依赖、原生 DOM）。
 * 行为参考 liquid glass dropdown：按钮展开为玻璃面板，键盘/ARIA 可用，
 * 点击外部、Esc、滚动/尺寸变化时关闭。
 */

let activeMenu = null;

function menuId() {
  return `gdm-${Math.random().toString(36).slice(2, 8)}`;
}

function createIcon(svg) {
  const span = document.createElement('span');
  span.className = 'gdm-icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = svg || '';
  return span;
}

function buildPanel(items) {
  const panel = document.createElement('div');
  panel.className = 'gdm-panel';
  panel.id = menuId();
  panel.setAttribute('role', 'menu');
  panel.tabIndex = -1;
  panel.dataset.role = 'gdm-panel';

  for (const item of items) {
    if (!item) continue;
    if (item.type === 'separator') {
      const sep = document.createElement('div');
      sep.className = 'gdm-sep';
      sep.setAttribute('role', 'separator');
      panel.appendChild(sep);
      continue;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gdm-item';
    button.setAttribute('role', 'menuitem');
    button.tabIndex = -1;
    if (item.disabled) {
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
    }
    if (item.danger) button.dataset.danger = 'true';
    if (item.tone) button.dataset.tone = item.tone;
    button.appendChild(createIcon(item.icon));
    const label = document.createElement('span');
    label.textContent = item.label || '';
    button.appendChild(label);
    if (item.hint) {
      const hint = document.createElement('span');
      hint.className = 'gdm-hint';
      hint.textContent = item.hint;
      button.appendChild(hint);
    }
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled) return;
      const handler = item.onSelect;
      closeActiveMenu({ restoreFocus: false });
      if (typeof handler === 'function') {
        try {
          handler();
        } catch (err) {
          // 动作内部自行提示错误，这里避免菜单状态卡住。
          console.error(err);
        }
      }
    });
    panel.appendChild(button);
  }

  panel.addEventListener('keydown', (event) => {
    const focusable = () => [...panel.querySelectorAll('.gdm-item:not(:disabled)')];
    const itemsList = focusable();
    if (!itemsList.length) return;
    const current = document.activeElement;
    const index = itemsList.indexOf(current);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      itemsList[(index + 1 + itemsList.length) % itemsList.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      itemsList[(index - 1 + itemsList.length) % itemsList.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      itemsList[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      itemsList[itemsList.length - 1].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeActiveMenu();
    } else if (event.key === 'Tab') {
      closeActiveMenu({ restoreFocus: false });
    }
  });

  return panel;
}

function positionPanel(panel, trigger, align = 'end') {
  panel.style.visibility = 'hidden';
  panel.style.top = '0px';
  panel.style.left = '0px';
  const rect = trigger.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  const gap = 8;
  let top = rect.bottom + gap;
  if (top + panelRect.height > window.innerHeight - 8) {
    top = Math.max(8, rect.top - panelRect.height - gap);
  }
  let left = align === 'start' ? rect.left : rect.right - panelRect.width;
  left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - panelRect.width - 8));
  panel.style.top = `${Math.round(top)}px`;
  panel.style.left = `${Math.round(left)}px`;
  panel.style.visibility = 'visible';
}

function onDocumentPointerDown(event) {
  if (!activeMenu) return;
  const { panel, trigger } = activeMenu;
  if (panel.contains(event.target) || trigger.contains(event.target)) return;
  closeActiveMenu({ restoreFocus: false });
}

function onWindowChange() {
  if (activeMenu) closeActiveMenu({ restoreFocus: false });
}

function onKeyDown(event) {
  if (activeMenu && event.key === 'Escape') {
    event.preventDefault();
    closeActiveMenu();
  }
}

export function closeActiveMenu({ restoreFocus = true } = {}) {
  if (!activeMenu) return;
  const { panel, trigger, cleanup } = activeMenu;
  activeMenu = null;
  cleanup();
  trigger.setAttribute('aria-expanded', 'false');
  trigger.classList.remove('is-open');
  panel.classList.add('is-closing');
  window.setTimeout(() => panel.remove(), 130);
  if (restoreFocus) trigger.focus({ preventScroll: true });
}

/**
 * @param {HTMLElement} trigger
 * @param {() => Array<{label?:string, icon?:string, onSelect?:Function, danger?:boolean, tone?:string, disabled?:boolean, type?:'separator'}|null>} getItems
 * @param {{align?: 'start'|'end'}} options
 */
export function attachGlassMenu(trigger, getItems, { align = 'end' } = {}) {
  if (!trigger) return () => {};
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');

  const toggle = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (activeMenu && activeMenu.trigger === trigger) {
      closeActiveMenu();
      return;
    }
    closeActiveMenu({ restoreFocus: false });
    const items = typeof getItems === 'function' ? getItems() : getItems;
    if (!Array.isArray(items) || !items.length) return;
    const panel = buildPanel(items);
    document.body.appendChild(panel);
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', panel.id);
    trigger.classList.add('is-open');
    positionPanel(panel, trigger, align);
    panel.querySelector('.gdm-item:not(:disabled)')?.focus({ preventScroll: true });

    const cleanup = () => {
      document.removeEventListener('pointerdown', onDocumentPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onWindowChange);
      window.removeEventListener('scroll', onWindowChange, true);
    };
    const menu = { panel, trigger, cleanup };
    activeMenu = menu;
    document.addEventListener('pointerdown', onDocumentPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onWindowChange);
    window.addEventListener('scroll', onWindowChange, true);
  };

  trigger.addEventListener('click', toggle);
  return () => {
    trigger.removeEventListener('click', toggle);
    if (activeMenu && activeMenu.trigger === trigger) closeActiveMenu({ restoreFocus: false });
  };
}

export const GLASS_MENU_ICONS = {
  wallet:
    '<svg viewBox="0 0 24 24"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><path d="M4 10h16"/><path d="M15.5 14.5h1.5"/></svg>',
  key: '<svg viewBox="0 0 24 24"><circle cx="8.5" cy="12" r="3.5"/><path d="M12 12h8"/><path d="M17 12v3"/><path d="M20 12v2"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/></svg>',
  unlock:
    '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.2-1.8"/></svg>',
  trash:
    '<svg viewBox="0 0 24 24"><path d="M4.5 7h15"/><path d="M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7"/><path d="M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12"/><path d="M10 11v5.5M14 11v5.5"/></svg>',
  shield:
    '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v5.2c0 4.3-2.9 7.8-7 9.8-4.1-2-7-5.5-7-9.8V6l7-3z"/><path d="M9.2 12.2l2 2 3.6-3.8"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="M6.5 9.5L12 15l5.5-5.5"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.3" fill="currentColor" stroke="none"/></svg>',
};
