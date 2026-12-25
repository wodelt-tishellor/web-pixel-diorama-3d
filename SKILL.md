---
name: web-pixel-diorama-3d
description: 在浏览器中用 Three.js / WebGL2（及可选 Blender Cycles 离线烘焙）构建高质感 3D 像素微缩场景、复古像素 PBR 工业废墟、高密 Cycles 点云（Surfel）与实时 3D 高斯泼溅（3DGS）作品，并提供四重可切换 IP 渲染风格、多场景无显存泄漏展厅整合与自动化 Headless Chrome 同帧 LookDev 验收闭环。
---

# Web 3D 像素微缩场景全路线构建技能（Pixel PBR / Cycles Surfel / 3DGS）

本 Skill 沉淀了从初代纯代码 3D 高斯泼溅到 400 万点 Cycles 路径追踪点云，再到 324p 低分像素对齐 PBR（Eddie Lee 风格）与统一多幕展厅的完整实战经验，帮助你根据题材与艺术目标选择最合适的 Web 3D 渲染路线，并用自动化视觉取证闭环把画面打磨到收藏级质感。

---

## 一、三大技术路线选型矩阵

开工前先根据**核心视觉诉求**选择路线，不要用错误的管线硬扛不擅长的效果：

| 路线 | 底层技术栈 | 适用题材与视觉强项 | 典型体量 / 性能 | 核心取舍 |
| :--- | :--- | :--- | :--- | :--- |
| **路线 A：低分像素对齐 PBR**（Eddie Lee / `@eddietree` 风格） | Three.js 多边形 Mesh + 4 通道程序化旧化 PBR 贴图 + **324p 无抗锯齿 HDR FBO + `NearestFilter` 放大** + 4×4 Bayer 抖动 | **墙面色块/三层掉漆/锈痕划伤**、**锐利 1px 像素锯齿边**、**真实钢轨/水面反光与动态反弹光**、复杂机械关节与长剧情演出 | 极轻（纯代码 ~几百 KB），60fps 极稳 | 适合硬表面工业废墟、角色互动、精细动画与精准光影反射 |
| **路线 B：Blender Cycles 烘焙超密点云（Surfel）** | Blender 5.2 全程序化建模 + **4K Cycles 全路径追踪 GI 烘焙** → 采样为 `.bin` Surfel（370 万–400 万点）+ WebGL2 骨骼顶点动画 + **4 重可切换 IP 风格** | **自然光影天花板**（十瓣花窗丁达尔圣光、多反弹全局光照、通透水底卵石、漫天风沙）、同时兼顾高密写实与疏朗手作切换 | 较重（单幕 ~60MB `.bin`），需按需卸载 WebGL2 上下文 | 光影电影感最强；平地过密易显硬，需配合着色器自适应疏化 |
| **路线 C：纯前端实时 EWA 3D 高斯泼溅（3DGS）** | 纯 TypeScript 程序化生成 13 万–31 万各向异性高斯椭球 + WebGL2 EWA 协方差投影 + 14-bit 计数排序 + 零滑步双足 IK | **零外部美术资源快速出图**、自带梦幻点彩微缩氛围、实时双足机甲/人物巡游与暗夜探照灯重光照 | 轻量（纯代码无大文件），WebGL2 60fps | 极度考验粒子尺度上限控制，避免肥大椭球重叠成“葡萄/糊斑” |

> **混合演进思路**：若想同时兼顾「不露黑洞」与「疏朗砖块呼吸感」，可采用 **极简低模底壳（Proxy Shell）补面 + 40 万–80 万疏朗表层点云**，或为任意路线叠加 **正交像素对齐相机（Pixel-Snapped Ortho）**。

---

## 二、标准创作与复刻工作流

### Step 1：视觉取证与坐标系锁定（复刻参考图/视频必做）
1. **视频/参考图解剖**：用 OpenCV 抽取 12 帧时序分镜表与 **300% 最近邻微距放大图**，先判定底层是点云还是低分像素 PBR（检查是否存在椭球晕边、测量 2D FFT 虚拟像素分辨率，如 `324×324`）。
2. **锁定空间坐标系**：先约定米制单位（`+Y` 朝上）、2:1 正交等距相机方向（`yaw=45°, elevation=35.264°`，相机位于 `(+D, +0.8165D, +D)` 时，`-X` 为屏幕左上、`+X` 为右下、`-Z` 为右上、`+Z` 为左下）。
3. **确立比例锚点**：先测量并锁定角色身高、建筑/设备高度比与主轴对齐关系（例如操作员与终端机高度齐平、主体机甲沿终端 `-X` 正背后入棚），避免后期全局返工。

### Step 2：按路线落地渲染管线与材质
- **选路线 A（324p 像素 PBR）**：详见 **[references/pixel-pbr-architecture.md](./references/pixel-pbr-architecture.md)**，可直接复用 **[templates/pixel-pbr/](./templates/pixel-pbr/)** 中的 `PixelRenderer.ts`、`ProceduralTextures.ts` 与 `CrtScreenCanvas.ts`。
  - 关闭 MSAA，渲染到 HalfFloat HDR 低分 FBO（默认虚拟高度 `324px`），`NearestFilter` 整数倍放大 + 4×4 有序 Bayer 抖动 + 克制高阈值 Bloom。
  - 军工/废墟机械坚持**圆角矩形倒角装甲（`RoundedBoxGeometry` / `ExtrudeGeometry`）**，杜绝过圆球体；材质坚持**死哑光军工灰**（`roughness 0.92–0.95`、`metalness 0.06–0.10`、`envMapIntensity 0.16–0.20`）+ 三层边缘掉漆（漆皮 → 红褐底漆 → 深色原铁）。
  - 所有剧情动画与动态 Canvas 屏幕必须由单一确定性时间 `t` 驱动（`renderAt(t)`），确保暂停、拖拽时间轴与自动化截帧 100% 可复现。
- **选路线 B（Cycles Surfel）或路线 C（实时 3DGS）**：详见 **[references/cycles-surfel-and-3dgs.md](./references/cycles-surfel-and-3dgs.md)**。
  - Blender 多物体共享 UV 图集烘焙时，严禁开启 `use_clear = True`（会清空前序物体导致全黑）；叶片改用方形像素裁切与紧致点径上限，根治“葡萄叶”感。
  - 用 **4 重可切换 IP 风格** 平衡「高密清晰」与「初代手作呼吸感」：
    1. `ip-signature`（**IP 典藏**）：基于法线/切平面的自适应平地疏化 + 程序化砖缝/砂岩微浮雕，同时在边缘/叶片/角色保持 100% 密度；
    2. `gen1-artisanal`（**初代疏朗**）：三维空间 Voronoi 簇选替代白噪声抽稀（消除黑点噪斑），还原颗粒分明的手作点彩；
    3. `ultra-crisp`（**高密硬朗**）：100% 全密度锐利写实；
    4. `pixel-craft`（**像素体素**）：顶点 3D 体素晶格吸附 + 硬边微倒角方形砖片与色彩量化。

### Step 3：多幕统一展厅与零显存泄漏集成
- 详见 **[references/lookdev-and-gallery-hub.md](./references/lookdev-and-gallery-hub.md)**，可直接复用 **[templates/gallery-hub/server.mjs](./templates/gallery-hub/server.mjs)**。
- 所有子场景统一使用 `npx vite build --base=./` 与相对资源路径（`./xxx.bin`），由轻量静态服务直接流式挂载各项目 `dist/`，无需重复拷贝大型点云文件。
- 展厅与子场景统一采用 **暗金博物馆玻璃 HUD**（左侧可收起控制栏避让顶部居中切幕条；嵌入 iframe 时自动隐藏重复顶栏），通过 `postMessage`（`hub:style` / `scene:ready` / `scene:style-changed`）全局同步艺术风格。
- 切幕时先将 `iframe.src = 'about:blank'` 卸载 55ms 再加载下一幕，强制浏览器释放前一个 400 万点 WebGL2 上下文与显存。

### Step 4：自动化 Headless Chrome 视觉与量化 LookDev 闭环
- 详见 **[references/lookdev-and-gallery-hub.md](./references/lookdev-and-gallery-hub.md)**，脚本见 **[scripts/verify_vs_ref.py](./scripts/verify_vs_ref.py)** 与 **[scripts/record_showcase_3x4.py](./scripts/record_showcase_3x4.py)**。
- 每个场景暴露 `window.__REC__`（`renderAt(t)`、`setStyle(style)`、`setView(name)` 等），用本地 Chrome CDP（`--headless=new --enable-webgl --ignore-gpu-blocklist`）自动截取同帧对比图、300% 微距取证图，并检查亮度均值、HSV 饱和度均值、风格切换 `MAD` 与 **0 JS/Console 报错**。
- **铁律**：每次改动都必须用视觉工具亲自审看生成截图，确认肉眼过关后再交付。

---

## 三、高频踩坑速查表

1. **色彩发绿/过饱和像游戏塑料**：用后处理 luma-preserving 去饱和（`0.82–0.88`）+ 针对绿/黄通道温和压制 + 暖香槟高光与冷炭灰暗部，将整图 HSV 饱和度控制在电影级 `20%–25%`。
2. **机械装甲像圆球或硬纸箱**：纯 `BoxGeometry` 太死板、纯 `SphereGeometry` 像雪人；工业机甲首选 **`RoundedBoxGeometry` / 倒角平面板** + 极低 `envMapIntensity` 死哑光涂装。
3. **点云/3DGS 叶片变“葡萄”或平地堆成塑料**：3DGS 必须锁死最大屏幕投影半径与 AA 低通；Cycles Surfel 叶片用方形像素切边，平地用空间 Voronoi 簇选疏化而非随机白噪声。
4. **暗夜/洞窟场景死黑一片**：永远避免无环境反弹的纯黑暗部，用冷蓝/灰绿半球光 + 边缘轮廓光 + 局部暖色点光建立可读的明暗层次（暗夜展品整体平均亮度建议保持在 `40–55 / 255`）。
5. **双足机器人脚部穿模/滑步**：脚步落点世界坐标锁定，足底高度取 5 点足印包络最大值 + 抬升余量（`+6mm`），地形与行走器共享同一份 `terrainHeight(x, z)`。
