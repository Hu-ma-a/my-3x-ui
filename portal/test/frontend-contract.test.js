import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const PAGES_DIR = path.join(PUBLIC, 'assets/js/pages');
const ADMIN_DIR = path.join(PUBLIC, 'assets/js/admin');

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;

function read(relative) {
  return fs.readFileSync(path.join(PUBLIC, relative), 'utf8');
}

function listJs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.js'))
    .map((name) => path.join(dir, name));
}

function extract(pattern, source) {
  return [...source.matchAll(pattern)].map((match) => match[1]);
}

describe('前端模块与核心 API 契约一致', () => {
  it('index.html 引用的样式与脚本都存在', () => {
    const html = read('index.html');
    const assets = extract(/(?:href|src)="(\/assets\/[^"]+)"/g, html);
    assert.ok(assets.length >= 4, `应引用 base/portal/admin 样式与 main.js，实际 ${assets.length}`);
    for (const asset of assets) {
      const filePath = path.join(PUBLIC, asset.replace(/^\//, ''));
      assert.ok(fs.existsSync(filePath), `index.html 引用的 ${asset} 不存在`);
    }
    assert.ok(!html.includes('id="app-main"'), '壳容器由 main.js 渲染');
    assert.ok(html.includes('id="app"'));
  });

  it('main.js 的路由表与实际页面文件一一对应', () => {
    const main = read('assets/js/main.js');
    const imports = extract(/import\('\.\/([^']+)'\)/g, main);
    assert.ok(imports.length >= 14, `应注册用户侧与管理侧路由，实际 ${imports.length}`);
    for (const relative of imports) {
      const filePath = path.join(PUBLIC, 'assets/js', relative);
      assert.ok(fs.existsSync(filePath), `路由引用的页面模块 ${relative} 不存在`);
    }
    for (const expected of [
      'pages/login.js',
      'pages/register.js',
      'pages/dashboard.js',
      'pages/plans.js',
      'pages/recharge.js',
      'pages/orders.js',
      'pages/account.js',
      'pages/mock-pay.js',
      'pages/not-found.js',
      'admin/overview.js',
      'admin/users.js',
      'admin/plans.js',
      'admin/orders.js',
      'admin/recharges.js',
      'admin/redeem-keys.js',
      'admin/settings.js',
    ]) {
      assert.ok(imports.includes(expected), `路由表缺少 ${expected}`);
    }
  });

  it('所有页面模块导出 meta 与 render', () => {
    const main = read('assets/js/main.js');
    const imports = extract(/import\('\.\/([^']+)'\)/g, main);
    for (const relative of imports) {
      const source = fs.readFileSync(path.join(PUBLIC, 'assets/js', relative), 'utf8');
      assert.match(source, /export const meta = \{/, `${relative} 缺少 meta 导出`);
      assert.match(source, /export async function render\(root, ctx\)/, `${relative} 缺少 render(root, ctx) 导出`);
    }
  });

  it('页面使用到的 api 方法都存在于 core/api.js', () => {
    const apiSource = read('assets/js/core/api.js');
    const pageFiles = listJs(PAGES_DIR).concat(listJs(ADMIN_DIR));
    const used = new Set();
    for (const file of pageFiles) {
      for (const match of fs.readFileSync(file, 'utf8').matchAll(/\bapi\.(?:admin\.)?([a-zA-Z]+)/g)) {
        used.add(match[0]);
      }
    }
    assert.ok(used.size > 10, '页面应调用 API');
    for (const usage of used) {
      const method = usage.replace(/^api\.(?:admin\.)?/, '');
      if (usage.startsWith('api.admin.')) {
        assert.match(apiSource, new RegExp(`${method}:`), `core/api.js 缺少方法 admin.${method}`);
      } else {
        assert.match(apiSource, new RegExp(`\\b${method}[:(]`), `core/api.js 缺少方法 ${method}`);
      }
    }
  });

  it('页面使用到的 ui 辅助方法都存在于 core/ui.js', () => {
    const uiSource = read('assets/js/core/ui.js');
    const pageFiles = listJs(PAGES_DIR).concat(listJs(ADMIN_DIR));
    const used = new Set();
    for (const file of pageFiles) {
      for (const match of fs.readFileSync(file, 'utf8').matchAll(/(?<![\w.-])(?:ctx\.ui|ui)\.([a-zA-Z]+)/g)) {
        used.add(match[1]);
      }
    }
    const whitelist = new Set(['escape', 'portalName', 'money', 'amount', 'currencyCode', 'currencySymbol', 'currencyName', 'setCurrency', 'bytes', 'pct', 'date', 'dateTime', 'relative', 'statusText', 'kindText', 'badge', 'latencyBadge', 'qs', 'qsa', 'on', 'toast', 'confirm', 'empty', 'spinner', 'pagination', 'copy', 'tone']);
    for (const method of used) {
      assert.ok(whitelist.has(method), `core/ui.js 缺少方法 ${method}`);
      assert.match(uiSource, new RegExp(`\\b${method}[:(]`), `core/ui.js 未导出 ${method}`);
    }
    // 页面不得使用浏览器原生阻塞式对话框。
    for (const file of pageFiles) {
      const source = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(source, /(?<![.\w])(?:window\.)?(?:alert|confirm|prompt)\s*\(/, `${path.basename(file)} 使用了阻塞式对话框`);
    }
  });

  it('页面没有引入 npm 依赖或 TypeScript/JSX 语法', () => {
    const pageFiles = listJs(path.join(PUBLIC, 'assets/js'));
    for (const file of pageFiles) {
      const source = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(source, /from ['"][^./][^'"]*['"]/, `${path.basename(file)} 引入了非相对路径依赖`);
      assert.doesNotMatch(source, /<\/?[A-Z][a-zA-Z]*\s*\/?>/, `${path.basename(file)} 疑似包含 JSX`);
    }
  });

  it('用户管理操作接入 React GlassDropdownMenu island', () => {
    const users = read('assets/js/admin/users.js');
    const loader = read('assets/js/core/glass-island.js');
    const widget = path.join(PUBLIC, 'assets/glass/glass-widget.js');
    const widgetCss = path.join(PUBLIC, 'assets/glass/glass-widget.css');
    assert.match(users, /from '\.\.\/core\/glass-island\.js'/, '用户管理应引入玻璃菜单 island 加载器');
    assert.match(users, /data-glass-user-menu/, '操作列应输出 React 菜单挂载点');
    assert.match(users, /glass-user-menu-action/, '页面应监听 React 菜单动作事件');
    assert.match(loader, /glass-widget\.js/, '加载器应加载 glass-widget.js');
    assert.ok(fs.existsSync(widget), '缺少已构建的 glass-widget.js');
    assert.ok(fs.existsSync(widgetCss), '缺少已构建的 glass-widget.css');
    assert.ok(fs.statSync(widget).size > 100000, 'glass-widget.js 构建产物不完整');
    assert.match(fs.readFileSync(widget, 'utf8'), /attachShadow/, '菜单应运行在 Shadow DOM 中避免样式污染');
    assert.match(loader, /mount|Mount/, '加载器需要挂载方法');
  });

  it('充值按钮接入 sweep 波纹转场', () => {
    const recharge = read('assets/js/pages/recharge.js');
    const sweep = read('assets/js/core/sweep.js');
    const css = read('assets/css/portal.css');
    assert.match(recharge, /from '\.\.\/core\/sweep\.js'/, '充值页应引入 sweep 转场');
    assert.match(recharge, /sweepPage\(\{/, '充值提交应调用 sweepPage');
    assert.match(sweep, /prefersReducedMotion/, '转场需要尊重减少动态效果');
    assert.match(sweep, /SWEEP_GREEN/, '转场需要默认绿色波纹');
    assert.match(css, /\.sweep-overlay/, '缺少 sweep 波纹样式');
    assert.match(css, /is-sweep-success/, '缺少充值成功按钮样式');
  });

  it('设置开关使用玻璃 Switch（原生 checkbox 渐进增强）', () => {
    const settings = read('assets/js/admin/settings.js');
    const switcher = read('assets/js/core/glass-switch.js');
    const css = read('assets/css/admin.css');
    assert.match(settings, /from '\.\.\/core\/glass-switch\.js'/, '设置页应引入玻璃 Switch');
    assert.match(settings, /initGlassSwitches\(/, '设置页应初始化玻璃 Switch');
    assert.match(switcher, /role', 'switch'/, 'Switch 需要 role=switch');
    assert.match(switcher, /aria-checked/, 'Switch 需要同步 aria-checked');
    assert.match(switcher, /pointerdown/, 'Switch 应支持拖动');
    assert.match(css, /\.a-switch-track::after/, '缺少玻璃滑块样式');
    assert.match(css, /is-dragging/, '缺少拖动放大透镜样式');
  });

  it('充值后余额使用数字滚动动画', () => {
    const flow = read('assets/js/core/money-flow.js');
    const dashboard = read('assets/js/pages/dashboard.js');
    const recharge = read('assets/js/pages/recharge.js');
    const css = read('assets/css/portal.css');
    assert.match(dashboard, /from '\.\.\/core\/money-flow\.js'/, '仪表盘应引入余额动画');
    assert.match(dashboard, /animateBalances\(/, '仪表盘余额应播放动画');
    assert.match(recharge, /animateBalances\(/, '充值页余额应播放动画');
    assert.match(flow, /requestAnimationFrame/, '余额动画需要逐帧更新数字');
    assert.match(flow, /reducedMotion/, '余额动画需要尊重减少动态效果');
    assert.match(css, /money-roll/, '缺少余额滚动动画样式');
  });

  it('操作按钮使用玻璃按钮样式', () => {
    const base = read('assets/css/base.css');
    for (const token of ['.btn::before', '.btn-primary', '.btn-accent', '.btn-secondary', '.btn-icon']) {
      assert.ok(base.includes(token), `缺少玻璃按钮样式 ${token}`);
    }
    assert.match(base, /\.btn \{[^}]*backdrop-filter/s, '玻璃按钮需要背景模糊');
    assert.match(base, /html\[data-theme="dark"\] \.btn/, '玻璃按钮需要深色主题适配');
    assert.match(base, /\.auth-eye \{[^}]*backdrop-filter/s, '密码眼睛按钮也应使用玻璃样式');
  });

  it('登录 / 注册页使用 Liquid Glass 卡片与指针高光', () => {
    const main = read('assets/js/main.js');
    const liquid = read('assets/js/core/liquid-auth.js');
    const base = read('assets/css/base.css');
    assert.match(main, /from '\.\/core\/liquid-auth\.js'/, 'main.js 应引入 Liquid Glass 交互');
    assert.match(main, /initLiquidAuth\(main, ctx\)/, '认证页应初始化 Liquid Glass');
    assert.match(liquid, /pointermove/, '玻璃卡片需要跟随指针');
    assert.match(liquid, /--glass-tilt/, '玻璃卡片需要轻微 3D 倾斜');
    assert.match(base, /auth-aurora-a/, '缺少背景极光动画');
    assert.match(base, /auth-card-in/, '缺少卡片入场动画');
    assert.match(base, /--glass-x/, '缺少镜面高光变量');
  });
});

describe('视觉规范 v3（卡片定价页风格）', () => {
  it('base.css 提供卡片与定价卡片设计系统', () => {
    const base = read('assets/css/base.css');
    for (const token of ['--ink:', '--line:', '--accent:', '--surface:', '--radius-card:', '--shadow-card:', '--content:', '--content-wide:', '--topbar-h:']) {
      assert.ok(base.includes(token), `base.css 缺少设计令牌 ${token}`);
    }
    for (const component of [
      '.card',
      '.card-grid',
      '.card-head',
      '.card-body',
      '.price-grid',
      '.price-card',
      '.price-topbar',
      '.price-icon',
      '.price-amount',
      '.price-divider',
      '.check-list',
      '.check-item',
      '.pill-label',
      '.display',
      '.btn-accent',
      '.table',
      '.modal',
      '.toast',
      '.track',
      '.badge',
    ]) {
      assert.ok(base.includes(component), `base.css 缺少组件 ${component}`);
    }
    assert.ok(base.includes('.price-card.featured'), 'base.css 缺少推荐卡 .price-card.featured');
    assert.ok(base.includes('.page-wide'), 'base.css 缺少 .page-wide');
    assert.ok(base.includes('.page-narrow'), 'base.css 缺少 .page-narrow');
  });

  it('所有页面用卡片组织内容，且不再套自带宽度容器', () => {
    const pageFiles = listJs(PAGES_DIR).concat(listJs(ADMIN_DIR));
    for (const file of pageFiles) {
      const source = fs.readFileSync(file, 'utf8');
      assert.match(source, /class="[^"]*\bcard\b/, `${path.basename(file)} 应使用 .card 卡片布局`);
      assert.doesNotMatch(source, /class="[^"]*\bcontainer\b/, `${path.basename(file)} 不应再套 .container（#app-main 已居中）`);
      assert.doesNotMatch(source, /class="[^"]*\bstat\b/, `${path.basename(file)} 不应使用已删除的 .stat 类`);
    }
  });

  it('套餐页使用参考图的定价卡片结构', () => {
    const source = fs.readFileSync(path.join(PAGES_DIR, 'plans.js'), 'utf8');
    for (const marker of [
      'price-grid',
      'price-card',
      'featured',
      'price-topbar',
      'price-icon',
      'price-amount',
      'price-divider',
      'check-list',
      'check-item',
      'btn-accent',
    ]) {
      assert.ok(source.includes(marker), `plans.js 缺少定价卡片元素 ${marker}`);
    }
    assert.match(source, /plan\.featured|plan\?\.featured/, 'plans.js 应根据 plan.featured 标记推荐卡');
  });

  it('页面不使用 emoji 作为图标（图标应为内联 SVG）', () => {
    const pageFiles = listJs(PAGES_DIR).concat(listJs(ADMIN_DIR));
    for (const file of pageFiles) {
      const source = fs.readFileSync(file, 'utf8');
      assert.ok(!EMOJI.test(source), `${path.basename(file)} 包含 emoji 图标，请改用内联 SVG`);
    }
  });

  it('界面不出现上游品牌字样（含管理后台，品牌清洗函数除外）', () => {
    const coreDir = path.join(PUBLIC, 'assets/js/core');
    const files = [
      path.join(PUBLIC, 'index.html'),
      path.join(PUBLIC, 'assets/js/main.js'),
      ...listJs(PAGES_DIR),
      ...listJs(ADMIN_DIR),
      ...listJs(coreDir).filter((file) => !file.endsWith('ui.js')),
    ];
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(source, /3x-ui/i, `${path.basename(file)} 仍包含 3x-ui 品牌字样，请使用中性的「面板 / 用户中心」`);
    }
  });

  it('样式文件包含设计令牌且页面样式使用私有前缀', () => {
    const portal = read('assets/css/portal.css');
    assert.ok(/\.p-[a-z]/.test(portal), 'portal.css 应使用 p- 前缀的页面专属类');
    const admin = read('assets/css/admin.css');
    assert.ok(/\.a-[a-z]/.test(admin), 'admin.css 应使用 a- 前缀的页面专属类');
  });
});
