import { createRoot, type Root } from 'react-dom/client'

import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from './components/liquid-glass/glass-dropdown-menu'

type UserMenuData = {
  id: string
  username: string
  status: string
  role: string
}

function emit(action: string, data: UserMenuData) {
  window.dispatchEvent(
    new CustomEvent('glass-user-menu-action', {
      detail: { action, userId: data.id, username: data.username },
    }),
  )
}

const Chevron = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M6.5 9.5 12 15l5.5-5.5" />
  </svg>
)

const Wallet = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" />
    <path d="M4 10h16M15.5 14.5h1.5" />
  </svg>
)

const Key = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="8.5" cy="12" r="3.5" />
    <path d="M12 12h8M17 12v3M20 12v2" />
  </svg>
)

const Lock = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="5" y="10.5" width="14" height="9.5" rx="2.4" />
    <path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" />
  </svg>
)

const Unlock = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="5" y="10.5" width="14" height="9.5" rx="2.4" />
    <path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.2-1.8" />
  </svg>
)

const Trash = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4.5 7h15M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7" />
    <path d="M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12M10 11v5.5M14 11v5.5" />
  </svg>
)

const Shield = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M12 3l7 3v5.2c0 4.3-2.9 7.8-7 9.8-4.1-2-7-5.5-7-9.8V6l7-3z" />
  </svg>
)

function UserMenu({ data, container }: { data: UserMenuData; container: HTMLElement }) {
  const isAdmin = data.role === 'admin'
  const isActive = data.status === 'active' || !data.status
  const activateLabel = data.status === 'banned' ? '解除封禁' : '启用账号'

  return (
    <GlassDropdownMenu over="center" container={container}>
      <GlassDropdownMenuTrigger asChild>
        <button type="button" className="glass-user-trigger">
          操作
          <Chevron />
        </button>
      </GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent container={container}>
        {isAdmin ? (
          <GlassDropdownMenuItem onSelect={() => emit('manage-admins', data)}>
            <Shield />
            管理员管理
          </GlassDropdownMenuItem>
        ) : (
          <>
            <GlassDropdownMenuItem onSelect={() => emit('balance', data)}>
              <Wallet />
              调整余额
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem onSelect={() => emit('reset-password', data)}>
              <Key />
              重置密码
            </GlassDropdownMenuItem>
            <GlassDropdownMenuSeparator />
            <GlassDropdownMenuItem onSelect={() => emit('toggle-status', data)}>
              {isActive ? <Lock /> : <Unlock />}
              {isActive ? '封禁用户' : activateLabel}
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem destructive onSelect={() => emit('delete-user', data)}>
              <Trash />
              删除用户
            </GlassDropdownMenuItem>
          </>
        )}
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  )
}

const roots = new Map<HTMLElement, { root: Root; shadow: ShadowRoot }>()

function stylesheetHref() {
  const script = document.currentScript as HTMLScriptElement | null
  if (script?.src) return new URL('glass-widget.css', script.src).href
  const found = [...document.scripts].find((item) => item.src.includes('glass-widget'))
  return found ? new URL('glass-widget.css', found.src).href : '/assets/glass/glass-widget.css'
}

function mountAll() {
  const cssHref = stylesheetHref()
  document.querySelectorAll<HTMLElement>('[data-glass-user-menu]').forEach((host) => {
    if (roots.has(host)) return
    const shadow = host.attachShadow({ mode: 'open' })
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = cssHref
    const style = document.createElement('style')
    style.textContent = `
      :host { display: inline-flex; align-items: center; }
      .glass-user-trigger {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 32px;
        padding: 0 12px;
        border: 1px solid rgba(0, 0, 0, .12);
        border-radius: 999px;
        background: linear-gradient(180deg, rgba(255, 255, 255, .88), rgba(255, 255, 255, .58));
        box-shadow: 0 1px 2px rgba(16, 24, 40, .08), inset 0 1px 0 rgba(255, 255, 255, .9);
        color: #171717;
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        -webkit-backdrop-filter: blur(10px) saturate(150%);
        backdrop-filter: blur(10px) saturate(150%);
        transition: transform .18s ease, box-shadow .18s ease, background .18s ease;
      }
      .glass-user-trigger:hover {
        transform: translateY(-1px);
        background: linear-gradient(180deg, rgba(255, 255, 255, .96), rgba(255, 255, 255, .7));
        box-shadow: 0 6px 16px rgba(16, 24, 40, .13), inset 0 1px 0 #fff;
      }
      .glass-user-trigger:active { transform: translateY(0) scale(.97); }
      .glass-user-trigger svg { width: 14px; height: 14px; opacity: .65; }
      :host-context(html[data-theme="dark"]) .glass-user-trigger {
        border-color: rgba(255, 255, 255, .16);
        background: linear-gradient(180deg, rgba(45, 52, 66, .9), rgba(28, 33, 44, .7));
        color: #e7ebf3;
        box-shadow: 0 1px 2px rgba(0, 0, 0, .4), inset 0 1px 0 rgba(255, 255, 255, .12);
      }
      :host-context(html[data-theme="dark"]) .glass-user-trigger:hover {
        background: linear-gradient(180deg, rgba(55, 63, 79, .95), rgba(36, 42, 55, .8));
      }
    `
    const mount = document.createElement('div')
    shadow.append(style, link, mount)

    const data: UserMenuData = {
      id: host.dataset.userId || '',
      username: host.dataset.username || '',
      status: host.dataset.status || '',
      role: host.dataset.role || 'user',
    }
    const root = createRoot(mount)
    roots.set(host, { root, shadow })
    root.render(<UserMenu data={data} container={mount} />)
  })
}

function unmountAll() {
  for (const { root } of roots.values()) {
    try {
      root.unmount()
    } catch {
      // 已随表格一起移除的节点忽略。
    }
  }
  roots.clear()
}

declare global {
  interface Window {
    PortalGlassUserMenu?: { mount: () => void; unmountAll: () => void }
  }
}

window.PortalGlassUserMenu = { mount: mountAll, unmountAll }

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountAll)
} else {
  mountAll()
}
