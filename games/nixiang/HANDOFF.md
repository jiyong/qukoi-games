# 《逆向推箱子》nixiang 开发交接文档

> 状态：**逻辑层 100% 完成并测试通过，表现层完成 1/10，游戏当前尚不可运行（缺 index.html）。**
> 最后更新：2026-12-05。本文档供接手同学继续开发，读完即可上手，不需要再反向推导设计。

## 1. 一句话玩法

传统推箱子是把箱子推上目标点，容易推死角全盘重来。本游戏反过来：箱子初始卡在仓库死角，玩家扮演黄帽搬运工，把箱子**拉**出来运到绿色传送带出口，箱子到位即被运走（从棋盘移除，产生“清理仓库”的解压感）。站点风格关键词：轻量、规则一眼懂、单局快节奏、关卡递进。

## 2. 仓库与运行环境

- 仓库根：`qukoi-games`，纯静态 HTML5 游戏厅，零依赖、零 CDN，逻辑/表现分离，UMD IIFE 挂载到 window，Node 与浏览器同源代码。
- 开发规范必读：仓库根 `README.md`（createGame 依赖注入、相对路径、Web Audio、`.overlay + .btn-primary` 截图友好、node:test 约定、提交与构建规范）。
- 架构模板：**以最新的 `games/qiangtan/` 13 文件结构为准**逐文件同构；`games/huarongdao/` 是早期多文件结构，仅可参考其关卡/星级存档与弹窗交互，不要照抄结构（它还引用了 Google 字体，违反现行零 CDN 规范）。
- 环境：macOS、Node v22.23.2（无第三方依赖）；无头 Chrome 默认路径 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`。
- 本地预览：仓库根或本目录起 `python3 -m http.server 8766`，访问 `http://localhost:8766/games/nixiang/`（file:// 直开也能跑，但预览用 http 更稳）。
- 跑测试：**必须在仓库根无参数执行 `node --test`**（给目录/单文件参数曾出现 MODULE_NOT_FOUND 问题）。当前全仓 253 个用例全绿，其中本游戏 14 个。

## 3. 已完成文件（4 个，均已落盘未提交过）

| 文件 | 内容 | 状态 |
| --- | --- | --- |
| `data.js` | 字符表 TILE / GATE_DIR / BOX_KIND、parseMap（含等宽/缺 P/缺箱/缺 E/非法字符校验）、starsFor、**10 关定稿 LEVELS（含 par 与 hint）** | 完成 |
| `engine.js` | 纯逻辑规则引擎，无 DOM；createGame({onEvent})，含求解器专用 exportState/importState | 完成 |
| `engine.test.js` | 14 个 node:test 用例：解析校验、走/拉/推、铁箱拒推、单向门顺逆与携箱禁止、裂纹塌陷、蓝箱按钮开门与归位、出口消除、撤销重置、starsFor、**内置 BFS 逐关可解且 par 等于最短步**、机关覆盖断言 | 完成，全绿 |
| `save.js` | localStorage 存档，key `nixiang:v1`：`{unlocked(1-10), stars:{关卡id:1-3}, muted, lefthand}`，含脏数据 sanitize 与 recordWin | 完成 |

全局挂载名：`NXData / NXEngine / NXSave / NXSfx / NXScene / NXArt / NXRender`（UI 不挂全局，沿用 qiangtan 的匿名 IIFE）。

## 4. 已定稿的规则（不要擅自改引擎语义）

### 4.1 地图字符

- 地表：`#` 墙、`.` 空地、`X` 裂纹地板、`E` 出口传送带、`K` 蓝色按钮、`D` 按钮大门
- 单向门：`^ v < >`，GATE_DIR 映射方向；**空手只许顺箭头通过，携箱（推或拉）一律禁止**
- 实体：`P` 玩家、`B` 木箱 wood（可推可拉）、`H` 铁箱 iron（推即 denied('ironPush')，只能拉）、`b` 蓝箱 blue（电源箱）

### 4.2 动作与判定（engine.move(dx, dy, grabbing)）

1. **拉**：grabbing 且玩家身后(-dx,-dy)紧贴箱子，玩家退入前格、箱子移入玩家旧格；前路阻挡或玩家当前站在单向门格上（等于携箱过门）则拒绝。
2. **推**：前格有箱，铁箱直接拒；箱前格墙/箱/门关、路径任一格是单向门均拒。
3. 空手行走；任何被拒动作不计步、发 `denied` 事件。
4. 裂纹：**箱子离开**某 X 格后该格塌陷为动态墙（dynWalls 存 `"x,y"`，发 crack 事件）；玩家空手踩裂纹不塌。
5. 大门 D：蓝箱压住 K，或门格正被实体占用时视为开启。
6. 箱子进入 E 立即从 boxes 移除并发 `exit` 事件（表现层负责补 0.3s 运走动画）。
7. **胜利条件**：boxes 清空；或剩余箱子全部是 blue 且都压在 K 上。关键设计结论：蓝箱是电源箱，**最终压在按钮 K 上即归位**，不参与传送带离场（否则一离按钮门就关，成死局）。
8. 撤销：每步成功前压栈快照，undo 恢复且 steps-1，done 态禁用；retry() 直接重置并进入 playing。
9. 星级 starsFor：≤par 三星；≤ par+max(4,ceil(par×0.3)) 二星；其余一星。par 即 BFS 最短步数（三星=完美解）。

事件类型：`walk / push / pull / exit / crack / denied(reason) / undo / win`，本游戏无随机数，createGame 不需要 rng。

## 5. 用户硬性交互要求（表现层必须遵守）

1. **移动只绑定键盘方向键，明确禁止 WASD。** 键盘：方向键移动、Space 按住抓取（keydown 抓/keyup 放）、Z 撤销、R 重置、P 或 Esc 暂停。方向键要 preventDefault 阻止页面滚动。
2. 移动端：**左手十字方向键、右手功能键**（抓取是主战大键，另有撤销/重置），两区物理拉开间距防误触；提供**左右手换边开关**（存档字段 lefthand 已预留），换边后保持同样安全间距。触摸目标 ≥44px，适配 safe-area-inset，语义化 `<button>` + aria-label，遵守 prefers-reduced-motion。
3. 视觉：扁平几何风。黄帽工人（抓取时双手伸出、与箱子间显示高亮虚线连接）；木箱木色、铁箱深灰带拉环、蓝箱电源色；E 是绿色闪烁传送带；K 蓝色圆钮、D 关门金属感/开门只留门框；单向门地面画箭头。
4. 必备功能：无限撤销、一键重置、HUD 显示步数与三星线、关卡卡片按解锁递进、胜负弹层（.overlay + .btn-primary，构建截图依赖这个类名体系）。
5. 图标 favicon 拟用 📦；静态资源版本号沿用 `?v=YYYYMMDD-n` 形式（当日 20261205 系列，qiangtan 已用到 -2）。

## 6. 10 关定稿（地图已在 data.js，BFS 全部验证可解，勿凭手感改）

| 关 | 名称 | par 最短步 | 教学点 |
| -- | -- | -- | -- |
| 1 | 死角拔萝卜 | 14 | 壁龛里推位被墙封死，必须拉（最短解含 2 次拉） |
| 2 | 长廊转运 | 15 | 封闭长廊只能拉（4 次拉、0 推） |
| 3 | 双箱错车 | 36 | 双箱错车空间规划（拉 5 推 8） |
| 4 | 铁箱难推 | 6 | 铁箱拒推、只能拉的短教学关 |
| 5 | 单行通道 | 10 | 空手顺单向门、携箱禁行 |
| 6 | 门后双箱 | 21 | 进门无回头路，双箱次序 |
| 7 | 裂纹险境 | 10 | 箱子离格裂纹塌陷（最短解必触发 1 次） |
| 8 | 步步塌陷 | 12 | 铁箱+裂纹，拉 4 次 |
| 9 | 蓝箱开门 | 30 | 蓝箱压 K 开 D，木箱必须经大门运到后方出口 |
| 10 | 仓库总管 | 24 | 综合关：蓝箱门+铁箱+裂纹+单向门同场 |

**改图后无需自建求解器**：engine.test.js 末尾的 BFS 用例会自动对全部 LEVELS 求最短步并断言等于 par，改完直接 `node --test`，红灯就说明无解或 par 漂移。

### 改图拓扑教训（BFS 多轮迭代实证，避免重踩）

- **铁箱只能拉，而拉箱要求玩家退到箱子的另一侧。贴外墙（顶/底/左/右边缘）的 E，铁箱永远进不去**（玩家要退进外墙格）。含铁箱的关卡（L4/L8/L10）E 必须内嵌、箱子入位方向的反侧留玩家格；木箱靠推可以入贴边角的 E。
- 单列宽走廊/竖管，箱子抵达端口后玩家无法绕到箱子另一侧，必然死锁；端口要给两列宽缓冲（如 `#..##..#`、廊底开两个口）形成绕行环。
- E 贴底墙时，箱子只能横向入位；要纵向落底行，必须保证箱子正上方有玩家推位（下方是底墙拉不动）。
- 单向门格前后若不都是可走格就是死门；单向门不要放在箱子必经路线上（携箱禁行会直接导致无解），它是给玩家空手绕位用的。
- L10 的 v 单向门在最短解中不经过（L5/L6 已专门教学），但地图中保留且方向/连通经人工核对可用，无需强行改成必经。

## 7. 待办清单（按顺序）

1. 补齐表现层 9 个文件，目标 13 文件同构：`audio.js / art.js / scene.js / render.js / ui.js / style.css / index.html / game.json / README.md`（index.html 末尾引 `../../back.js`，script 按 data→engine→save→art→scene→render→audio→ui 顺序加载）。
   - audio.js：Web Audio 合成，建议音效 step/pull/push/exit(上行叮咚)/crack(噪声碎裂)/denied(低咚)/undo/click/win，沿用 qiangtan audio.js 的 unlock/节流写法。
   - art/scene/render：网格制，按关卡 w/h（现有 8×7、8×8、9×7 三种）动态算逻辑像素与棋盘 aspect-ratio，DPR 上限 3；exit 运走、crack 塌陷做轻量特效并尊重 reduced-motion。
   - ui.js：菜单/简介/对局/暂停/胜负状态机、HUD、键盘（无 WASD）、触屏左右分区+换边、棋盘 swipe 可选补充。
   - game.json：tags 复用现有“益智/解谜”类标签；createdAt/updatedAt 用实际日期。
2. 全量 `node --test` 保持全绿（逻辑测试不必改，若新增纯函数再补用例）。
3. CDP 无头实测：端口 9378 惯例，确认控制台零报错、键盘与触屏控件可用、10 关均可通关、换边与撤销重置正常。杀调试 Chrome 用 `lsof -ti tcp:9378 | xargs kill`（本机 pkill 受 entitlements 限制）。
4. 构建收录第 15 款：先确认没有残留 thumb，再跑 `node tools/build.js`，会生成 `thumbs/nixiang.jpg` 并把本游戏写入根 `games.json`（当前 14 款，构建后应为 15 款）；目检厅页卡片与截图（build 的 DEMO_BOOTSTRAP 会自动点 .btn-primary 进对局，静态棋盘进入后即完整画面，满足截图要求）。
5. 本地试玩验收由产品负责人完成，**验收通过前不要自行部署**；线上部署由负责人跑 `deploy/deploy.sh`。

## 8. Git 与交付惯例

- 远程 `origin=git@github.com:jiyong/qukoi-games.git`，分支 main。
- 推送前缀惯例：`GIT_SSH_COMMAND='ssh -o BatchMode=yes -o ConnectTimeout=15' git push origin main`。
- 提交信息：新游戏首提 `feat: add nixiang game`；构建产物随附时参考 README 的 `chore: update games.json`。
- `games.json` 与 `thumbs/` 是构建产物，跟游戏改动一起提交，不要手改 games.json。
- 注意：工作区里 `games/one-stroke-road-builder/`、`games/tank-battle-road/` 等其他未跟踪目录与本任务无关，**不要 add、不要动**；提交时显式只 add `games/nixiang`（及后续构建产物）。
