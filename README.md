# Taro Mobile DevTools

面向 Taro React 的真机调试面板，支持手机 H5 和微信小程序。面板在当前页面中打开，无需 WebView、调试服务器或额外业务域名。

- **Console** 查看和筛选日志与运行时异常
- **Network** 查看 H5 的 Fetch、XHR 和微信小程序的 `Taro.request`，包括状态码、耗时、请求与响应详情
- **Storage** 只读查看浏览器本地/会话存储或微信小程序缓存

悬浮入口默认在右下角，可拖到视口内的其他位置。记录保存在当前会话的内存里，面板会遮蔽常见凭证字段。

## 安装

```sh
npm install -D taro-mobile-devtools
```

适用于 Taro 4.3.3 及以上的 4.x React 18 项目。包复用宿主的 React 和 Taro。

## 接入

在允许调试的构建中使用以下入口。

```ts
// src/devtools-entry.ts
import 'taro-mobile-devtools/style.css'
export { DevtoolsPanel, startDevtools } from 'taro-mobile-devtools'
```

在应用入口首次发出请求前调用 `startDevtools()`，把 `<DevtoolsPanel />` 放在需要调试的页面或公共页面布局内。H5 根据手机浏览器 UA 显示，小程序根据微信版本标识在开发预览环境中显示。

需要由应用自己的调试开关启用时，调用 `startDevtools({ force: true })`。此选项允许桌面 H5 和微信体验版、正式版启动调试工具。已挂载的面板会随启动状态更新，采集持续到本次页面或小程序运行结束。

### 将调试工具从发布包中排除

由开发预览构建显式设置 `TARO_APP_DEVTOOLS=1`。Taro 配置按环境将 `@devtools` 指向实际入口或空实现，让灰度、正式构建默认排除调试代码和样式。

```ts
// config/index.ts 中的 Taro 配置
const entry = process.env.TARO_APP_DEVTOOLS === '1'
  ? '../src/devtools-entry.ts'
  : '../src/devtools-disabled.ts'

const alias = { '@devtools': resolve(__dirname, entry) }
```

```ts
// src/devtools-disabled.ts
export function startDevtools (): void {}
export function DevtoolsPanel (): null { return null }
```

```ts
// src/app.ts 或 src/app.tsx
import { startDevtools } from '@devtools'

startDevtools()
```

页面从 `@devtools` 导入 `DevtoolsPanel`。在项目的 `tsconfig.json` 中，把 `@devtools` 添加到 `compilerOptions.paths` 并指向 `./src/devtools-entry.ts`。微信上传开发版的流水线应关闭编译开关，因为同一份上传包可以进一步设为体验版和正式版。

## 开发和打包

使用 Node.js 22.12 或更新版本。

```sh
npm ci
npm run typecheck
npm test
npm run build
npm pack
```

Vite 库模式生成 ESM 和 CSS，TypeScript 生成类型声明。
