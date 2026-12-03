# game.qukoi.com 游戏厅

纯静态的 HTML5 小游戏合集。首页 `index.html` 读取 `games.json` 渲染游戏卡片，`games.json` 和缩略图由 `tools/build.js` 扫描 `games/` 目录生成。

线上地址：https://game.qukoi.com/
仓库：`git@codeup.aliyun.com:tup/qu/game-qukoi-com.git`（分支 `main`）

## 目录结构

```
index.html            首页（自适应，手机/平板/桌面）
portal.js             读取 games.json 渲染卡片、搜索
games.json            游戏清单（生成文件，不要手改）
thumbs/               缩略图（生成文件）
games/<id>/           每个游戏一个目录，入口必须是 index.html
games/<id>/game.json  可选，覆盖首页上的标题、描述、标签与完成日期
tools/build.js        生成 games.json 和缩略图
deploy/deploy.sh      服务器上的发布脚本
deploy/nginx/         nginx server 配置
```

当前收录：华容道 `huarongdao`、空战英豪 `kongzhanyinghao`、消消乐 `xiaoxiaole`、打地鼠 `dadishu`、芽芽保卫战 `yayabaoweizhan`。`zhiwujiangshidazhan` 只有 README，没有 `index.html`，构建时会跳过。

## 新增一个游戏

1. 新建目录 `games/<id>/`，`<id>` 用小写拼音或英文，会出现在网址里。
2. 入口文件为 `games/<id>/index.html`。资源一律用相对路径，不要写 `/js/...` 这类根路径，否则部署到 `games/<id>/` 下会失效。
3. 可选：添加 `games/<id>/game.json`：

   ```json
   { "title": "芽芽保卫战", "desc": "一句话介绍", "tags": ["塔防", "策略"], "createdAt": "2026-11-08", "order": 0 }
   ```

   | 字段 | 说明 |
   |------|------|
   | `title` | 卡片标题，不填则取 `<title>` |
   | `desc` | 卡片描述，不填则取 `<meta name="description">` |
   | `tags` | 标签数组，参与首页搜索 |
   | `createdAt` | 游戏完成/开发日期，`YYYY-MM-DD`；首页按它倒序排列，新游戏在最上面；不填则回退 git 首次提交日期 |
   | `order` | 手动置顶权重，越大越靠前；默认 0，日常新增不用填，相同时按 `createdAt` 倒序 |
   | `thumb` | 自定义缩略图，相对游戏目录，例如 `"cover.jpg"`；填了就不再自动截图 |

4. 运行构建命令（见下节），再提交推送。

## 更新命令

在本地（macOS，需安装 Google Chrome 和 Node.js 18+）项目根目录执行：

```bash
node --test games/            # 运行各游戏的单元测试（*.test.js）
node tools/build.js           # 生成 games.json，只给新游戏或有改动的游戏重新截图
node tools/build.js --force   # 强制重新截取全部缩略图
node tools/build.js --no-shots  # 只更新 games.json，不截图
```

截图规则：游戏目录里任何文件比现有缩略图新，就会重新截图。截图通过 CDP 驱动一个 Chrome 无头实例（1280×800）：打开游戏后自动关闭开场弹层、向画布注入模拟鼠标并补发 Enter 确认键，等待约 5 秒进入实战画面再截屏，最后用 `sips` 压缩成最长边 720px 的 JPG 放到 `thumbs/<id>.jpg`；CDP 不可用时回退为普通首屏截图。全程只用 Node 内置模块，无额外依赖。Chrome 不在默认位置时，用 `CHROME_PATH=/path/to/chrome node tools/build.js` 指定。

本地预览：

```bash
python3 -m http.server 8766   # 浏览器打开 http://localhost:8766/
```

提交并推送：

```bash
git add games/<id> games.json thumbs/<id>.jpg
git commit -m "feat: add <id> game"
git push
```

## 发布到服务器

首次部署：

1. 给服务器配置这个 codeup 仓库的 SSH 读权限（部署密钥）。
2. 把 `deploy/nginx/game.qukoi.com.conf` 复制到 `/etc/nginx/conf.d/`，把 `ssl_certificate` 和 `ssl_certificate_key` 改成实际证书路径。
3. 把 `deploy/deploy.sh` 放到服务器上执行，然后 `nginx -t && nginx -s reload`。

之后每次更新，推送后在服务器上执行：

```bash
bash deploy.sh
```

`deploy.sh` 把仓库拉到 `/opt/game-qukoi-com`，再用 rsync 只同步 `index.html`、`portal.js`、`games.json`、`thumbs/`、`games/` 到网站根目录 `/var/www/game.qukoi.com`。`tools/`、`deploy/` 不会公开。路径可通过环境变量 `SRC`、`WEB_ROOT`、`BRANCH` 覆盖。

nginx 对 html、js、css、json 设置为每次访问都向服务器确认更新，所以发布后用户刷新即可看到新版本，不需要改文件名。

## 页脚备案

页脚备案号 `京ICP备2026064856号-1` 写在 `index.html` 中，链接到 https://beian.miit.gov.cn/ ，修改首页时不要删除。

---

## 游戏开发规范（补充）

以下规范从现有代码中提取，新游戏应遵循。

### 架构：逻辑与 UI 分离

每个游戏至少拆分为两层模块，保证核心玩法可脱离 DOM 单独测试：

| 层 | 文件命名惯例 | 职责 | 可依赖 |
|----|-------------|------|--------|
| **逻辑层** | `game.js` / `engine.js` / `data.js` / `map.js` / `solver.js` | 状态机、规则、数值计算；导出工厂函数或纯函数 | 无 DOM / 浏览器 API |
| **表现层** | `ui.js` / `render.js` / `menu.js` / `scene.js` / `style.css` | DOM 操作、动画、输入绑定、音频播放 | 逻辑层导出的接口 |

逻辑层通过**依赖注入**暴露可控的随机源和事件回调，避免内部直接调用 `Math.random()` 或操作 DOM：

```js
// game.js — 推荐签名
function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
  // ...
  return { start, tick, hit, pause, resume, nextLevel, state };
}
module.exports = { createGame, levelConfig };
```

这样测试时可以传入确定性 RNG 和事件收集器，无需 mock 全局对象。

### HTML 入口模板

每个游戏的 `index.html` 必须包含以下 head 元素：

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
  <meta name="description" content="一句话描述，与 game.json desc 保持一致">
  <title>游戏标题</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🎮</text></svg>">
  <!-- CSS / JS 引用一律相对路径 -->
</head>
```

要点：
- `viewport-fit=cover` + CSS `env(safe-area-inset-*)` 适配刘海屏。
- `user-scalable=no` 防止移动端双击缩放干扰游戏操作。
- `<title>` 和 `<meta description>` 是 `game.json` 缺省时的回退值，务必填写。
- favicon 使用内联 SVG emoji，保持零外部请求。
- **禁止引用 CDN 资源**（字体除外）。所有 JS/CSS/图片/音频必须随游戏目录一起提交。如果确实需要 Google Fonts，使用 `<link rel="preconnect">` 预连接。

### 资源路径

> ⚠️ **最常见的部署 bug**：写了绝对路径 `/js/game.js`，部署后变成 `https://game.qukoi.com/js/game.js` 而不是 `https://game.qukoi.com/games/<id>/js/game.js`。

- CSS / JS / 图片 / 音频：**始终用相对路径**（`style.css`、`js/game.js`、`assets/bgm.mp3`）。
- 不允许出现以 `/` 开头的资源引用。
- 不允许引用其他游戏目录的资源，每个游戏自包含。

### 单元测试

使用 Node.js 内置测试运行器，不引入第三方框架：

```bash
node --test games/          # 递归执行所有 *.test.js
```

约定：
- 测试文件放在游戏目录下，命名为 `<module>.test.js`（如 `game.test.js`、`engine.test.js`、`map.test.js`）。
- 使用 `node:test` + `node:assert/strict`。
- 只测逻辑层，不测 DOM。
- 通过依赖注入控制随机数和事件，断言状态变化而非渲染结果。
- 新增游戏**至少覆盖**：初始状态、核心操作的成功/失败分支、关卡/难度递进、边界条件。

示例骨架：

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./game.js');

test('初始状态正确', () => {
  const g = createGame({ rng: () => 0.5 });
  g.start(0);
  assert.equal(g.state.score, 0);
});
```

### 样式与响应式

- 纯 CSS，不使用预处理器或 CSS-in-JS。
- 优先使用 CSS Grid / Flexbox 布局，支持 320px ~ 1440px 宽度。
- 触摸目标最小 44×44px（Apple HIG）。
- 使用 CSS 自定义属性定义配色，方便后续统一换肤。
- 尊重 `prefers-reduced-motion`：禁用非必要动画。
- 颜色对比度满足 WCAG AA（正文 ≥ 4.5:1）。

### 无障碍

- 交互元素使用语义化标签（`<button>` 而非 `<div onclick>`）。
- 动态内容区域加 `aria-live="polite"`。
- 对话框/遮罩层加 `role="dialog"` + `aria-modal="true"`。
- 图标按钮必须有 `aria-label`。
- 键盘可达：所有操作可通过 Tab + Enter/Space 完成。

### 音频

- 使用 Web Audio API 合成音效优先于加载音频文件，减少资源体积。
- 如需加载音频文件，格式优先 `.mp3`（兼容性最好），备选 `.ogg`。
- 首次用户交互后才初始化 AudioContext（浏览器自动播放策略）。
- 提供静音/暂停控制。

### 性能

- **零外部依赖**：不使用 npm 包、不使用构建工具。所有代码为原生 ES2020+。
- 单游戏首屏资源总量建议 < 200KB（不含音频）。
- Canvas 游戏使用 `requestAnimationFrame`，不在 `setInterval` 里做渲染。
- 避免每帧分配对象，复用数组/对象池。
- 图片资源优先 SVG 内联或 Canvas 绘制；位图用 JPG/WebP，缩略图由构建工具自动生成。

### 截图友好

构建工具会用 Chrome 无头模式（CDP 远程调试）进入实战对局后截图，目标是让列表卡片直接呈现玩法画面而不是开场菜单。为了让自动截图好看：

- 开场弹层使用 `.overlay`（隐藏时加 `.hidden` 或移除 `.show`）与语义化 `<button>`，主操作按钮带 `.btn-primary`，引导脚本会自动逐层点击进入对局。
- 画布交互同时兼容 `pointermove/pointerdown` 与 `mousemove/mousedown`；canvas 内绘制的开始菜单应支持 Enter 或 Space 确认（引导会补发按键）。
- 进入对局后即使没有玩家输入，也应在 5 秒内出现有意义的动态画面（来车、敌人、棋盘等），不要停在纯色等待页。
- 实战画面确实不适合做封面时，可在 `game.json` 里指定 `"thumb": "cover.jpg"` 提供手动制作的 16:10 封面图，构建时将跳过自动截图。

### Commit 规范

```
feat: add <id> game           # 新增游戏
fix(<id>): 修复xxx            # 修复某个游戏
refactor(<id>): 重构xxx       # 重构
docs: update README           # 文档
chore: update games.json      # 构建产物更新
```

- 一个游戏一个 commit，不要把多个新游戏混在一起。
- `games.json` 和 `thumbs/` 由构建生成，跟对应游戏改动一起提交。
- 不要提交 `.DS_Store`、`node_modules/`、`*.log`（已在 `.gitignore` 中）。

### game.json 完整字段参考

```jsonc
{
  "title": "游戏标题",        // string, 可选, 回退到 <title>
  "desc": "一句话介绍",       // string, 可选, 回退到 <meta description>
  "tags": ["分类1", "分类2"], // string[], 可选, 用于首页搜索过滤
  "createdAt": "2026-11-30",  // string, 可选, 完成日期 YYYY-MM-DD, 决定首页排序(新的在上), 缺省回退 git 首次提交日期
  "order": 0,                 // number, 可选, 默认 0, 手动置顶权重, 越大越靠前
  "thumb": "cover.jpg"        // string, 可选, 相对游戏目录的路径;
                              // 设置后跳过自动截图
}
```

- 文件必须是合法 JSON，解析失败时构建脚本会打印警告并使用 HTML 回退值。
- `tags` 建议使用已有标签以保持首页筛选一致性。当前已用标签：休闲、反应、塔防、策略、益智、解谜、射击、闯关、消除。
- 首页默认按 `createdAt` 倒序（新完成的游戏在上），同一天再按最近更新时间、目录名兜底；`order` 仅在需要手动置顶时使用，日常新增保持默认 `0` 即可。
- `createdAt` 也可以不填，构建脚本会尝试读取该目录的 git 首次提交日期；非 git 环境再回退文件修改时间。

### 浏览器兼容目标

- Chrome / Edge / Safari / Firefox 最新两个主版本。
- iOS Safari ≥ 15、Android Chrome ≥ 100。
- 不使用实验性 API（如 View Transitions、Popover API 等），除非有充分的 fallback。
- 触摸事件同时处理 `pointerdown` / `pointerup`（优先）和 `touchstart` / `touchend`（兜底）。
