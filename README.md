# web-pixel-diorama-3d

An Agent Skill for building **browser-based 3D dioramas** with Three.js and WebGL2. Choose pixel PBR, Cycles surfels, real-time Gaussian splatting or procedural meshes with custom NPR shaders. Compare renders against reference frames in Headless Chrome.

> 面向 Antigravity、Claude Code、Codex 和 Cursor 等编程代理的 Web 3D 微缩场景技能。支持低分像素 PBR、Cycles 烘焙点云、实时 3DGS、程序化 Mesh 与 NPR 着色，包含多幕展厅与同帧验收示例。

![7-Scene 3:4 Portrait Showcase](./docs/images/reel_7scenes_3x4.jpg)

---

## Installation / 一键安装

Install via [skills](https://github.com/vercel-labs/skills) CLI:

```bash
npx skills add wodelt-tishellor/web-pixel-diorama-3d
```

Or copy this repository directly into your project's `.agents/skills/web-pixel-diorama-3d` (or `~/.agents/skills/web-pixel-diorama-3d`).

> **小红书 SkillHub 用户**：也可直接在小红书 SkillHub 搜索 **`3D像素微缩场景全路线`**（ID: `web-pixel-diorama-3d`）一键安装。

---

## Four Web 3D Miniature Routes / 四条技术路线对比

| Route / 路线 | Stack / 底层技术栈 | Visual Strengths / 视觉强项 | Footprint / 体量 |
| :--- | :--- | :--- | :--- |
| **Route A: 324p Pixel-Snapped PBR** *(Eddie Lee / `@eddietree` style)* | Three.js PBR Meshes + 4-channel procedural weathered textures + **non-AA 324p HalfFloat HDR FBO** + `NearestFilter` upscale + 4×4 Bayer dither | Crisp irregular wall paint patches, 3-layer chipped metal & rust drips, authentic 1px jagged silhouette edges, real metallic rail speculars & live CRT bounce light | Ultra-light (~few hundred KB code), locked 60 FPS |
| **Route B: Blender Cycles Baked Surfel Cloud** | Blender 5.2 procedural modeling + **4K Cycles path-traced GI bake** → 3.7M–4.0M binary surfels + GPU skeletal vertex animation + **4 switchable IP styles** | Film-grade natural lighting ceiling (rose-window god-rays, multi-bounce GI, translucent pools, wind-blown dust/tarp) with real-time 3D normal relighting | ~60 MB `.bin` per act (explicit WebGL2 unmount on switch) |
| **Route C: Pure-Code Real-Time EWA 3DGS** | Zero-asset TypeScript procedural generator (130k–315k anisotropic ellipsoids) + WebGL2 EWA covariance projection + 14-bit radix/counting sort + zero-slip bipedal IK | Zero external 3D assets, fast iteration, painterly pointillist atmosphere, world-locked zero-slip bipedal mechs & dynamic searchlights | Lightweight pure code, 60 FPS WebGL2 |
| [**Route D · Procedural Mesh + NPR**](./references/mesh-npr.md) | Reference-calibrated orthographic camera, directional palettes, local light fields, joint batching and supersampling | Fixed-shot image and video matching, soft edges, animated mechanisms and windblown vegetation | Procedural geometry, no baked point file. At 1.32× per axis the scene buffer holds ~1.74× the output pixels |

---

## Try Route D / 试运行路线 D

**Signal 07** is an eight-second Three.js scene with a pivoting semaphore, a pulsing lamp and wind-driven grass. Follow the [camera and shader guide](./references/mesh-npr.md) to adapt the [reusable module](./templates/mesh-npr/MeshNpr.mjs) to a reference frame.

![Signal 07 rendered at t=2s with the Route D template](./docs/images/signal_mesh_npr.png)

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory templates/mesh-npr
```

在仓库根目录运行上述命令，打开 [Signal 07](http://127.0.0.1:8000/)。示例通过 jsDelivr 加载 Three.js 0.160.0。拖动旋转，滚轮缩放，双击复位，空格暂停，P 切换后处理。使用 [暂停模式](http://127.0.0.1:8000/?pause=1) 和 `window.__REC__.renderAt(2)` 可复现上图。离线依赖和单场景验证见[路线 D 指南](./references/mesh-npr.md)。

---

## Visual Showcases / 实机渲染效果展示

### 1. Route A — 324p Pixel-Snapped PBR Side-by-Side & 300% Macro Forensics
*Recreation of the Giant Mech Revival diorama: 2:1 locked isometric orthographic camera, matte military gunmetal `RoundedBoxGeometry` armor, two-walled rusted corrugated-iron shed, live 128×96 Canvas CRT, and 23.71s deterministic awakening sequence.*

![4-Step Side-by-Side Comparison](./docs/images/mech_revival_vs_ref.jpg)

![300% Nearest-Neighbor Macro Forensics](./docs/images/mech_revival_macro_300pct.jpg)

### 2. Route B — 4 Switchable Signature IP Styles on 4M Cycles Surfels
*Real-time zero-reload shader switching balancing high-density clarity and Gen-1 breathable artisanal grain:*
- **`IP 典藏` (`ip-signature`)**: Normal/curvature-adaptive flat-surface thinning + procedural masonry mortar grooves, keeping 100% density on foliage, tracery, cracks & rigged actors.
- **`初代疏朗` (`gen1-artisanal`)**: 3D spatial Voronoi-cluster selection (zero random black-pepper noise) recreating breathable handcrafted pointillism.
- **`高密硬朗` (`ultra-crisp`)**: 100% full 4M Cycles surfel clarity.
- **`像素体素` (`pixel-craft`)**: Vertex-shader 3D voxel lattice snapping + dark-beveled quantized square tiles.

![4 Switchable IP Rendering Styles](./docs/images/ip_styles_4panel.jpg)

### 3. Unified 7-Act Museum Gallery Hub (Zero WebGL2 VRAM Leaks)
*Streams each scene's `dist/` directly without duplicating `.bin` assets, explicitly unmounts prior WebGL2 contexts via `about:blank` transition curtains, and syncs global IP styles across all 7 scenes over `postMessage`.*

![7-Act Unified Gallery Hub & Live Style Switching](./docs/images/gallery_7acts_hub.jpg)

---

## Repository Structure / 仓库结构

```text
web-pixel-diorama-3d/
├── SKILL.md                             # Core Agent Skill instructions & route decision workflow
├── agents/
│   └── openai.yaml                      # Agent interface metadata & default prompt
├── references/
│   ├── pixel-pbr-architecture.md        # Route A: 324p HDR FBO, Bayer dither, 3-layer chipped paint, matte armor
│   ├── cycles-surfel-and-3dgs.md        # Route B & C: Cycles 4K bake pitfalls, Voronoi thinning, 3DGS scale rules
│   ├── mesh-npr.md                      # Route D camera fit, shader workflow and standalone checks
│   └── lookdev-and-gallery-hub.md       # Headless Chrome CDP verification & zero-VRAM-leak Gallery Hub design
├── templates/
│   ├── pixel-pbr/
│   │   ├── PixelRenderer.ts             # Production 324p HDR NearestFilter + Bayer dither + filmic grade + bloom engine
│   │   ├── ProceduralTextures.ts        # 4-channel procedural weathered PBR textures (walls, rust, chipped steel)
│   │   └── CrtScreenCanvas.ts           # Deterministic 128x96 HTML5 Canvas CRT terminal controller
│   ├── mesh-npr/
│   │   ├── MeshNpr.mjs                  # Ortho calibration, rigid batches, palette shader and post passes
│   │   ├── demo.mjs                     # Signal 07 scene and deterministic timeline
│   │   └── index.html                   # Browser entry with versioned Three.js import map
│   └── gallery-hub/
│       └── server.mjs                   # Zero-dependency Node HTTP streamer for multi-scene dist/ galleries
├── scripts/
│   ├── verify_vs_ref.py                 # Headless Chrome CDP 4-timestamp comparison + 300% NN macro + HSV/Luma audit
│   └── record_showcase_3x4.py           # Automated 3:4 portrait smooth-orbit H.264 MP4 showreel recorder
├── docs/images/                         # Rendered verification composites & contact sheets
├── README.md
└── LICENSE
```

---

## Quick Verification & Recording Scripts / 自动化脚本用法

The scripts below target the original gallery. Configure their local paths and reference inputs first. For the standalone Route D example, use [these checks](./references/mesh-npr.md#check).

Requires Python 3 (`opencv-python`, `numpy`, `websockets`, `pillow`), local Google Chrome, and `ffmpeg` (for video recording):

```bash
# 1. Automated 4-timestamp side-by-side comparison + 300% NN macro forensics + Luminance/HSV audit
python scripts/verify_vs_ref.py

# 2. Automated 3:4 portrait (960x1280 @ 24fps) smooth-orbit MP4 showreel with Chinese tech-route captions
python scripts/record_showcase_3x4.py
```

---

## License

MIT © 2026
