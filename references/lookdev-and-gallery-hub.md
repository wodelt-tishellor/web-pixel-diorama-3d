# 自动化 LookDev 视觉验收与多幕统一展厅架构

## 一、Headless Chrome CDP 自动化视觉取证闭环

不要凭“代码跑通无报错”猜测视觉效果。每个场景完成后必须跑自动化截图并亲自用视觉工具检查：

### 1. 场景端统一验证钩子 (`window.__REC__`)
每个场景在 `main.ts` 暴露标准验证接口，并支持 `?pause=1&style=<id>` 参数：
- `ready: boolean`（全部点云/贴图就绪后置 `true`）
- `renderAt(t: number)`（确定性推进到第 `t` 秒并立刻渲染一帧）
- `setStyle(style: 'ip-signature' | 'gen1-artisanal' | 'ultra-crisp' | 'pixel-craft')`
- `setView(presetName: string)` / `setRelightAngle(deg: number)`

### 2. 三张必出验收图 + 四项量化指标
用本地 Chrome（`--headless=new --enable-webgl --ignore-gpu-blocklist`）连接 CDP 端口采集：
1. **多节点同帧对比图**（如 `0s / 11.75s / 20.96s / 23.0s`）：上排参考视频原帧，下排我方实时渲染，直观核对构图、人物/道具比例、仓库围合与剧情高潮。
2. **300% 最近邻微距取证图（2×2）**：紧扣墙面掉漆划痕、CRT 锯齿边与人物、机甲装甲与火花、铁轨高光与草丛，肉眼排查圆球感、反光过亮、屏幕遮挡或脚部穿模。
3. **展厅全屏与风格切换图（`1280×840`）**：验证 0 HUD 遮挡、缩略图全部加载、不同 IP 风格肉眼差异明显。
4. **量化验收门槛**：
   - `Console / Runtime Errors === 0`；
   - 平均亮度与参考图误差控制在 `±3 / 255` 内；
   - HSV 饱和度均值对齐参考图（电影感低饱和场景约 `20%–25%`）；
   - 风格切换像素 `MAD > 8.0`（确保不是肉眼难辨的微调）。

---

## 二、多幕统一展厅（Gallery Hub）零显存泄漏架构

将多套不同技术路线的作品（像素 PBR / 400 万 Cycles Surfel / 实时 3DGS）汇总到同一个博物馆级单页展厅：

1. **零冗余磁盘流式挂载**：
   - 所有子项目统一以相对路径构建：`npx vite build --base=./`（`.bin`/`.json` 等大文件均使用 `./xxx` 相对请求）。
   - 展厅轻量 Node HTTP 服务将 `/scenes/<id>/*` 直接流式映射到 `<workspace>/<id>/dist/*`，无需重复拷贝 120MB+ 点云资产，并对裸路径 `/scenes/<id>` 自动 `302` 重定向至 `/scenes/<id>/`。
2. **零 WebGL2 显存泄漏切幕**：
   - 切幕时先显示平滑暗色过渡幕布，显式执行 `iframe.src = 'about:blank'` 停留 `55ms` 强制浏览器销毁前一个 WebGL2 上下文与显存，再挂载目标场景 URL（附带当前全局 `?style=<id>`）。
3. **统一「暗金博物馆玻璃」UI 与 `postMessage` 协议**：
   - 视觉 Token：暗黑磨砂玻璃 `rgba(12, 15, 14, 0.78)` + `backdrop-filter: blur(16px)` + 暖金边框 `rgba(217, 185, 120, 0.22)` + 金色高亮 `#d9b978`。
   - 零遮挡布局：展厅顶栏居中悬浮（`top: 12px`），子场景控制面板统一放置于左侧可收起栏（`left: 20px; top: 68px`），并在检测到 `window.self !== window.top` 时自动隐藏子场景自身的顶部标题栏。
   - 双向同步协议：
     - Hub → Scene：`{ type: 'hub:style', style }`
     - Scene → Hub：`{ type: 'scene:ready', id, style }`、`{ type: 'scene:style-changed', style }`
   - 实景无 UI 缩略图：自动化脚本在截缩略图瞬间隐藏所有非 `<canvas>` 叠加层，生成干净的 `640×400` 作品封面。
