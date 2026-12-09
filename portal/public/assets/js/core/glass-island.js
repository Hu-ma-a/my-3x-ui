/**
 * 加载 / 卸载用户管理页的 React 玻璃下拉菜单 island。
 * 组件与样式全部运行在 Shadow DOM 中，不污染门户现有 CSS。
 */

let loading = null

export function loadGlassIsland() {
  if (window.PortalGlassUserMenu) return Promise.resolve(window.PortalGlassUserMenu)
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = '/assets/glass/glass-widget.js'
    script.async = true
    script.onload = () => {
      if (window.PortalGlassUserMenu) resolve(window.PortalGlassUserMenu)
      else reject(new Error('玻璃菜单组件未初始化'))
    }
    script.onerror = () => {
      loading = null
      reject(new Error('玻璃菜单组件加载失败'))
    }
    document.head.appendChild(script)
  })
  return loading
}

export function mountGlassUserMenus() {
  window.PortalGlassUserMenu?.mount()
}

export function unmountGlassUserMenus() {
  window.PortalGlassUserMenu?.unmountAll()
}
