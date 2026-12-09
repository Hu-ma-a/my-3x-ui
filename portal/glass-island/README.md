# Portal Glass Island

门户「用户管理」操作列使用的 React 玻璃下拉菜单 island，源码来自
[bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass)（MIT），
按该项目的 shadcn registry 组件安装，并包装为可挂载到原生门户页面的独立 bundle。

## 构建

```bash
cd portal/glass-island
npm ci
npm run build
```

构建产物：

```text
dist/glass-widget.js
dist/glass-widget.css
```

把这两个文件复制到门户静态目录：

```bash
cp dist/glass-widget.js  ../public/assets/glass/
cp dist/glass-widget.css ../public/assets/glass/
```

门户端通过 `public/assets/js/core/glass-island.js` 动态加载 bundle；
菜单运行在 Shadow DOM 内，不会污染门户现有 CSS；选择动作后通过
`glass-user-menu-action` 事件回传给原生用户管理页面。

## 说明

- React / UI SDK / Tailwind 只存在于构建期，服务器部署时只需要构建后的两个静态文件；
- `node_modules/`、`.npm-cache/`、`.tmp/`、`dist/` 不提交；
- 源码版权归原作者所有，遵循 MIT License。
