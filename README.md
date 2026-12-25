# web-pixel-diorama-3d

An Agent Skill & production reference kit for building high-craft **browser-based 3D pixel-art miniature dioramas** with **Three.js / WebGL2**, **Blender Cycles path-traced surfel baking**, and **real-time EWA 3D Gaussian Splatting (3DGS)** — complete with switchable IP rendering styles, a zero-VRAM-leak multi-scene Gallery Hub, and an automated Headless Chrome LookDev verification loop.

> 一套面向 AI Coding Agent（Antigravity / Claude Code / Codex / Cursor）的 **Web 3D 像素微缩场景全路线构建 Skill 与开源工程模板**：覆盖 **324p 像素对齐 PBR（Eddie Lee 风格）**、**Blender Cycles 400 万点 Surfel 四重 IP 风格**、**纯前端实时 3D 高斯泼溅（3DGS）**、多幕无显存泄漏展厅与自动化同帧 LookDev 验收闭环。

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

## Three Proven Web 3D Miniature Routes / 三大技术路线对比

| Route / 路线 | Stack / 底层技术栈 | Visual Strengths / 视觉强项 | Footprint / 体量 |
| :--- | :--- | :--- | :--- |
| **Route A: 324p Pixel-Snapped PBR** *(Eddie Lee / `@eddietree` style)* | Three.js PBR Meshes + 4-channel procedural weathered textures + **non-AA 324p HalfFloat HDR FBO** + `NearestFilter` upscale + 4×4 Bayer dither | Crisp irregular wall paint patches, 3-layer chipped metal & rust drips, authentic 1px jagged silhouette edges, real metallic rail speculars & live CRT bounce light | Ultra-light (~few hundred KB code), locked 60 FPS |
| **Route B: Blender Cycles Baked Surfel Cloud** | Blender 5.2 procedural modeling + **4K Cycles path-traced GI bake** → 3.7M–4.0M binary surfels + GPU skeletal vertex animation + **4 switchable IP styles** | Film-grade natural lighting ceiling (rose-window god-rays, multi-bounce GI, translucent pools, wind-blown dust/tarp) with real-time 3D normal relighting | ~60 MB `.bin` per act (explicit WebGL2 unmount on switch) |
| **Route C: Pure-Code Real-Time EWA 3DGS** | Zero-asset TypeScript procedural generator (130k–315k anisotropic ellipsoids) + WebGL2 EWA covariance projection + 14-bit radix/counting sort + zero-slip bipedal IK | Zero external 3D assets, fast iteration, painterly pointillist atmosphere, world-locked zero-slip bipedal mechs & dynamic searchlights | Lightweight pure code, 60 FPS WebGL2 |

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
│   └── lookdev-and-gallery-hub.md       # Headless Chrome CDP verification & zero-VRAM-leak Gallery Hub design
├── templates/
│   ├── pixel-pbr/
│   │   ├── PixelRenderer.ts             # Production 324p HDR NearestFilter + Bayer dither + filmic grade + bloom engine
│   │   ├── ProceduralTextures.ts        # 4-channel procedural weathered PBR textures (walls, rust, chipped steel)
│   │   └── CrtScreenCanvas.ts           # Deterministic 128x96 HTML5 Canvas CRT terminal controller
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
