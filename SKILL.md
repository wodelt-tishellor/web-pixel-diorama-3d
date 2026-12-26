---
name: web-pixel-diorama-3d
description: 用 Three.js / WebGL2 制作和复刻浏览器 3D 微缩场景。按参考图或视频选择低分像素 PBR、Blender Cycles 烘焙 Surfel、实时 3DGS 或程序化 Mesh + NPR 着色，支持固定镜头构图匹配、剧情动画、同帧验收和多幕展厅。
---

# Web 3D 像素微缩场景全路线构建技能（Pixel PBR / Cycles Surfel / 3DGS / Mesh NPR）

先判断参考画面里最需要保留的特征，再按对应路线搭建场景。用同机位、同时间点的截图检查构图、运动和明暗。

---

## 一、四条技术路线选型矩阵

开工前先根据**核心视觉诉求**选择路线，不要用错误的管线硬扛不擅长的效果：

| 路线 | 底层技术栈 | 适用题材与视觉强项 | 典型体量 / 性能 | 核心取舍 |
| :--- | :--- | :--- | :--- | :--- |
| **路线 A：低分像素对齐 PBR**（Eddie Lee / `@eddietree` 风格） | Three.js 多边形 Mesh + 4 通道程序化旧化 PBR 贴图 + **324p 无抗锯齿 HDR FBO + `NearestFilter` 放大** + 4×4 Bayer 抖动 | **墙面色块/三层掉漆/锈痕划伤**、**锐利 1px 像素锯齿边**、**真实钢轨/水面反光与动态反弹光**、复杂机械关节与长剧情演出 | 极轻（纯代码 ~几百 KB），60fps 极稳 | 适合硬表面工业废墟、角色互动、精细动画与精准光影反射 |
| **路线 B：Blender Cycles 烘焙超密点云（Surfel）** | Blender 5.2 全程序化建模 + **4K Cycles 全路径追踪 GI 烘焙** → 采样为 `.bin` Surfel（370 万–400 万点）+ WebGL2 骨骼顶点动画 + **4 重可切换 IP 风格** | **自然光影天花板**（十瓣花窗丁达尔圣光、多反弹全局光照、通透水底卵石、漫天风沙）、同时兼顾高密写实与疏朗手作切换 | 较重（单幕 ~60MB `.bin`），需按需卸载 WebGL2 上下文 | 光影电影感最强；平地过密易显硬，需配合着色器自适应疏化 |
| **路线 C：纯前端实时 EWA 3D 高斯泼溅（3DGS）** | 纯 TypeScript 程序化生成 13 万–31 万各向异性高斯椭球 + WebGL2 EWA 协方差投影 + 14-bit 计数排序 + 零滑步双足 IK | **零外部美术资源快速出图**、自带梦幻点彩微缩氛围、实时双足机甲/人物巡游与暗夜探照灯重光照 | 轻量（纯代码无大文件），WebGL2 60fps | 极度考验粒子尺度上限控制，避免肥大椭球重叠成“葡萄/糊斑” |
| **路线 D：程序化 Mesh + NPR** | Three.js 实体几何 + 按法线混合三向配色 + 世界空间局部光照 + 超采样、深度遮蔽和细颗粒 | **固定镜头图像或视频复刻**、柔和的手绘质感、几何草叶与可动机械、精确控制局部明暗 | 无需预烘焙点云。每轴 1.32 倍采样约需 1.74 倍场景缓冲像素 | 适合优先匹配指定机位。移动主光源、镜面反射和大幅换景需要额外校准 |

**A 与 D 都能用多边形做机械动画。** 优先保留清晰的像素台阶、金属反射或动态投影时选 A。优先还原特定镜头中的轮廓、色块和局部光斑时选 D。压缩视频里的颗粒只能当线索，无法单独证明原作的渲染管线。

> **混合演进思路**：若想同时兼顾「不露黑洞」与「疏朗砖块呼吸感」，可采用 **极简低模底壳（Proxy Shell）补面 + 40 万–80 万疏朗表层点云**，或为需要稳定像素阶梯的路线叠加 **正交像素对齐相机（Pixel-Snapped Ortho）**。

---

## 二、标准创作与复刻工作流

### Step 1：视觉取证与坐标系锁定（复刻参考图/视频必做）
1. **视频与参考图**　先看全图和关键动作，再将局部按最近邻放大 300%。检查平行线、轮廓台阶、颗粒形状和高光随视角的变化。需要时用多帧频谱辅助估计虚拟像素间距。
2. **空间坐标系**　记录单位和轴向。先区分正交与透视。正交参考可用[两组地面线的斜率反推机位](./references/mesh-npr.md#camera)。无指定机位时可从 45° 方位角起步，俯角 30° 对应 2:1 像素阶梯，35.264° 对应三轴等缩。
3. **确立比例锚点**　测量角色身高、建筑与设备高度比及主轴关系。用脚底、柜顶和立柱等位置检查投影，另留一组锚点独立验证。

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
- **选路线 D（程序化 Mesh + NPR）**　读 [复刻步骤与着色方法](./references/mesh-npr.md)，运行 [信号机示例](./templates/mesh-npr/index.html)，按需移植 [MeshNpr.mjs](./templates/mesh-npr/MeshNpr.mjs)。
  - 先用已知高度把屏幕锚点还原到场景中。以简模检查轮廓和遮挡，再建倒角、关节、线束和草叶。只合并共享刚性变换的部件。
  - 用物体坐标固定磨损，用世界坐标控制受光范围。先检查无后处理画面，再调降采样、接触暗部、光晕和颗粒。动画与屏幕统一由 `renderAt(t)` 驱动。

### Step 3：多幕统一展厅集成（仅多场景项目）
- 详见 **[references/lookdev-and-gallery-hub.md](./references/lookdev-and-gallery-hub.md)**，可直接复用 **[templates/gallery-hub/server.mjs](./templates/gallery-hub/server.mjs)**。
- 所有子场景统一使用 `npx vite build --base=./` 与相对资源路径（`./xxx.bin`），由轻量静态服务直接流式挂载各项目 `dist/`，无需重复拷贝大型点云文件。
- 展厅与子场景统一采用 **暗金博物馆玻璃 HUD**（左侧可收起控制栏避让顶部居中切幕条；嵌入 iframe 时自动隐藏重复顶栏），通过 `postMessage`（`hub:style` / `scene:ready` / `scene:style-changed`）全局同步艺术风格。
- 切幕时先将 `iframe.src = 'about:blank'` 卸载 55ms 再加载下一幕，强制浏览器释放前一个 400 万点 WebGL2 上下文与显存。

### Step 4：自动化 Headless Chrome 视觉与量化 LookDev 闭环
- 详见 **[references/lookdev-and-gallery-hub.md](./references/lookdev-and-gallery-hub.md)**，脚本见 **[scripts/verify_vs_ref.py](./scripts/verify_vs_ref.py)** 与 **[scripts/record_showcase_3x4.py](./scripts/record_showcase_3x4.py)**。
- 用 `window.__REC__.ready` 和 `renderAt(t)` 截取同帧图，核对关键锚点、局部细节、平均亮度与 HSV 饱和度，检查 JS 和着色器错误。只有支持多风格或预设机位的场景才需要 `setStyle`、风格差异 `MAD` 或 `setView`。原验收脚本绑定了示例展厅路径，单场景可用[路线 D 的独立检查方法](./references/mesh-npr.md#check)。
- **铁律**：每次改动都必须用视觉工具亲自审看生成截图，确认肉眼过关后再交付。

---

## 三、高频踩坑速查表

1. **色彩发绿/过饱和像游戏塑料**：用后处理 luma-preserving 去饱和（`0.82–0.88`）+ 针对绿/黄通道温和压制 + 暖香槟高光与冷炭灰暗部，复刻时以参考帧饱和度为准，工业废墟案例约为 `20%–25%`。
2. **机械装甲像圆球或硬纸箱**：纯 `BoxGeometry` 太死板、纯 `SphereGeometry` 像雪人；工业机甲首选 **`RoundedBoxGeometry` / 倒角平面板** + 哑光涂装。A 控制 `envMapIntensity`，D 调整顶面和侧面配色。
3. **点云/3DGS 叶片变“葡萄”或平地堆成塑料**：3DGS 必须锁死最大屏幕投影半径与 AA 低通；Cycles Surfel 叶片用方形像素切边，平地用空间 Voronoi 簇选疏化而非随机白噪声。
4. **暗夜/洞窟场景死黑一片**：永远避免无环境反弹的纯黑暗部，用冷蓝/灰绿半球光 + 边缘轮廓光 + 局部暖色点光建立可读的明暗层次（暗夜展品整体平均亮度建议保持在 `40–55 / 255`）。
5. **双足机器人脚部穿模/滑步**：脚步落点世界坐标锁定，足底高度取 5 点足印包络最大值 + 抬升余量（`+6mm`），地形与行走器共享同一份 `terrainHeight(x, z)`。
