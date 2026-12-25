"""
Record a Xiaohongshu-ready 3:4 Vertical Portrait (960x1280 @ 24fps H.264 MP4)
showcase reel of all 7 curated scenes on http://127.0.0.1:5190/scenes/<id>/:
- Smooth automatic camera orbit (eased CDP pointer drag) on every scene
- Extended durations on story-driven scenes so viewers see full climaxes
  (including Giant Mech chest-hatch revival, Abyssal Leviathan crimson eye
  opening & tracking the submarine, and Ruin Splat stealth hacking climax!)
- Clean 3:4 Museum-Glass bottom subtitle bar with concise tech route caption
"""
import asyncio
import base64
import json
import math
import shutil
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

import cv2
import numpy as np
import websockets
from PIL import Image, ImageDraw, ImageFont

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
FFMPEG_EXE = shutil.which("ffmpeg") or "ffmpeg"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_REG = r"C:\Windows\Fonts\msyh.ttc"

OUT_MP4 = Path(r"d:\AGY_project\blender-threejs\gaussian-gallery-hub\pixel_diorama_7scenes_3x4.mp4")
VERIFY_PNG = Path(r"C:\Users\12412\.gemini\antigravity\brain\c08fbbe9-7f88-4501-bbb6-e1f40182415a\reel_7scenes_3x4_verify.png")

W, H = 960, 1280  # Exact 3:4 Xiaohongshu Portrait!
FPS = 24
FADE_FRAMES = 8

SCENES = [
    {
        "id": "mech-revival-pixel-diorama",
        "title": "01 / 07  巨神苏醒 · 像素废墟机库",
        "route": "技术路线：Three.js 实体 PBR + 324p 无抗锯齿像素渲染 & Bayer 抖动",
        "sec": 10.0,
        "t_start": 13.7,
        "t_end": 23.7,
        "query": "?pause=1",
        "is_ultra": False,
        "wait_rec": True,
        "zoom_out_ticks": 2,
        "orbit_px": 95.0,
        "verify_frac": 0.72,  # t ≈ 20.9s climax chest hatch + nozzle + sparks!
    },
    {
        "id": "emerald-cathedral-ultra",
        "title": "02 / 07  翠绿圣光 · 哥特植物圣殿",
        "route": "技术路线：Blender Cycles 4K 烘焙 400 万 Surfel 点云 + 12 骨骼巡游",
        "sec": 8.0,
        "t_start": 0.0,
        "t_end": 9.6,
        "query": "?pause=1",
        "is_ultra": True,
        "wait_rec": True,
        "zoom_out_ticks": 3,
        "orbit_px": 175.0,
        "verify_frac": 0.50,
    },
    {
        "id": "desert-radar-ultra",
        "title": "03 / 07  落日沙海雷达站 · 终极版",
        "route": "技术路线：Blender Cycles 烘焙 369 万 Surfel 点云 + 大风掀布/烤火/巡游",
        "sec": 8.0,
        "t_start": 0.0,
        "t_end": 10.4,
        "query": "?pause=1",
        "is_ultra": True,
        "wait_rec": True,
        "zoom_out_ticks": 3,
        "orbit_px": 175.0,
        "verify_frac": 0.50,
    },
    {
        "id": "overpass-shelter-diorama",
        "title": "04 / 07  断桥避难所 · 战后高架雨夜",
        "route": "技术路线：纯代码实时 WebGL2 3DGS（31.5 万点）+ 双层双足机甲巡逻",
        "sec": 9.0,
        "t_start": 1.0,
        "t_end": 10.0,
        "query": "",
        "is_ultra": False,
        "wait_rec": False,
        "zoom_out_ticks": 3,
        "orbit_px": 165.0,
        "verify_frac": 0.50,
    },
    {
        "id": "bioluminescent-grotto-diorama",
        "title": "05 / 07  幽光荧光洞窟 · 生物发光溶洞",
        "route": "技术路线：纯代码实时 WebGL2 3DGS（21 万点）+ 生物荧光晶簇与暗河",
        "sec": 9.0,
        "t_start": 12.0,
        "t_end": 21.0,
        "query": "",
        "is_ultra": False,
        "wait_rec": False,
        "zoom_out_ticks": 3,
        "orbit_px": 170.0,
        "verify_frac": 0.50,
    },
    {
        "id": "abyssal-leviathan-diorama",
        "title": "06 / 07  深渊巨兽 · 冰海遗骸",
        "route": "技术路线：纯代码实时 WebGL2 3DGS + 深海潜航探照 & 海怪赤瞳苏醒",
        "sec": 13.0,
        "t_start": 9.5,
        "t_end": 22.5,
        "query": "",
        "is_ultra": False,
        "wait_rec": False,
        "zoom_out_ticks": 3,
        "orbit_px": 140.0,
        "verify_frac": 0.58,  # t ≈ 17.0s colossal crimson Leviathan eye WIDE OPEN!
    },
    {
        "id": "ruin-splat-diorama",
        "title": "07 / 07  废墟街角 · 初代 3DGS 实验",
        "route": "技术路线：纯代码实时 WebGL2 3DGS 初代原型（13.3 万疏朗砖纹点云）",
        "sec": 12.0,
        "t_start": 10.5,
        "t_end": 22.5,
        "query": "",
        "is_ultra": False,
        "wait_rec": False,
        "zoom_out_ticks": 3,
        "orbit_px": 145.0,
        "verify_frac": 0.65,  # t ≈ 18.3s girl hacking CRT while twin mechs patrol!
    },
]


class CDP:
    def __init__(self, ws):
        self.ws = ws
        self.mid = 0

    async def send(self, method: str, params: dict | None = None) -> dict:
        self.mid += 1
        cid = self.mid
        await self.ws.send(json.dumps({"id": cid, "method": method, "params": params or {}}))
        while True:
            d = json.loads(await self.ws.recv())
            if d.get("id") == cid:
                if "error" in d:
                    raise RuntimeError(f"CDP {method}: {d['error']}")
                return d.get("result", {})

    async def js(self, expr: str, await_p: bool = False):
        r = await self.send(
            "Runtime.evaluate",
            {"expression": expr, "returnByValue": True, "awaitPromise": await_p},
        )
        if "exceptionDetails" in r:
            raise RuntimeError(f"JS exception: {r['exceptionDetails']}")
        return r.get("result", {}).get("value")

    async def snap_bgr(self) -> np.ndarray:
        res = await self.send("Page.captureScreenshot", {"format": "jpeg", "quality": 93})
        buf = np.frombuffer(base64.b64decode(res["data"]), dtype=np.uint8)
        img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if img.shape[1] != W or img.shape[0] != H:
            img = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)
        return img

    async def mouse_event(self, ev_type: str, x: float, y: float, button: str = "left", buttons: int = 1, delta_y: float = 0.0):
        params = {
            "type": ev_type,
            "x": float(x),
            "y": float(y),
            "button": button,
            "buttons": buttons,
        }
        if ev_type == "mouseWheel":
            params["deltaX"] = 0.0
            params["deltaY"] = float(delta_y)
        await self.send("Input.dispatchMouseEvent", params)


def make_caption_overlay(title: str, route: str) -> tuple[np.ndarray, np.ndarray]:
    """Pre-render 3:4 Portrait Museum Glass bottom caption bar (960x160)."""
    bar_h = 160
    img = Image.new("RGBA", (W, bar_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    for y in range(bar_h):
        t = y / max(1, bar_h - 1)
        alpha = int((t ** 1.35) * 224)
        draw.line([(0, y), (W, y)], fill=(10, 13, 12, alpha))

    draw.rounded_rectangle([(36, 44), (41, 122)], radius=2, fill=(217, 185, 120, 248))

    f_title = ImageFont.truetype(FONT_BOLD, 28)
    f_route = ImageFont.truetype(FONT_REG, 19)

    draw.text((58, 42), title, font=f_title, fill=(246, 242, 232, 255))
    draw.text((58, 86), route, font=f_route, fill=(232, 204, 143, 248))

    rgba = np.array(img, dtype=np.uint8)
    bgr = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2BGR).astype(np.float32)
    alpha = (rgba[:, :, 3:4].astype(np.float32)) / 255.0
    return bgr, alpha


def composite_caption(frame: np.ndarray, ov_bgr: np.ndarray, ov_alpha: np.ndarray, fade: float) -> np.ndarray:
    out = frame.copy()
    bar_h = ov_bgr.shape[0]
    roi = out[H - bar_h : H, :, :].astype(np.float32)
    blended = roi * (1.0 - ov_alpha) + ov_bgr * ov_alpha
    out[H - bar_h : H, :, :] = np.clip(blended, 0, 255).astype(np.uint8)
    if fade < 0.999:
        out = np.clip(out.astype(np.float32) * fade, 0, 255).astype(np.uint8)
    return out


async def wait_scene_ready(cdp: CDP, scene: dict, timeout_s: float = 45.0):
    t0 = time.time()
    while time.time() - t0 < timeout_s:
        ready = await cdp.js(
            f"""(() => {{
                const cvs = document.querySelector('canvas');
                if (!cvs || cvs.width < 100 || cvs.height < 100) return false;
                if ({'true' if scene['is_ultra'] else 'false'}) {{
                    return Boolean(window.__REC__ && window.__REC__.pointCount > 0);
                }}
                if ({'true' if scene['wait_rec'] else 'false'}) {{
                    return Boolean(window.__REC__ && window.__REC__.ready);
                }}
                const loaders = [...document.querySelectorAll('[id*="load"], [class*="load"]')];
                const visibleLoader = loaders.some(el => {{
                    const st = getComputedStyle(el);
                    return st.display !== 'none' && parseFloat(st.opacity || '1') > 0.1 && el.offsetWidth > 100 && el.offsetHeight > 50;
                }});
                return !visibleLoader;
            }})()"""
        )
        if ready:
            break
        await asyncio.sleep(0.25)
    await asyncio.sleep(1.1)


async def hide_scene_ui(cdp: CDP):
    await cdp.js(
        """(() => {
            const cvs = document.querySelector('canvas');
            if (!cvs) return;
            const keep = new Set();
            let cur = cvs;
            while (cur) { keep.add(cur); cur = cur.parentElement; }
            document.querySelectorAll('body *').forEach(el => {
                if (!keep.has(el) && !cvs.contains(el)) {
                    el.style.visibility = 'hidden';
                    el.style.opacity = '0';
                }
            });
        })()"""
    )


async def main_async():
    port = 9292
    ud = tempfile.mkdtemp(prefix="reel34_cap_")
    chrome = subprocess.Popen(
        [
            CHROME_EXE,
            "--headless=new",
            f"--remote-debugging-port={port}",
            f"--user-data-dir={ud}",
            "--enable-webgl",
            "--ignore-gpu-blocklist",
            f"--window-size={W},{H}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    OUT_MP4.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg_cmd = [
        FFMPEG_EXE,
        "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-pix_fmt", "bgr24",
        "-s", f"{W}x{H}",
        "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "17",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(OUT_MP4),
    ]
    ff = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    verify_frames = []
    total_sec = sum(s["sec"] for s in SCENES)
    t_total0 = time.time()

    try:
        ws_url = None
        for _ in range(50):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=1) as r:
                    ts = json.loads(r.read())
                ws_url = next(x["webSocketDebuggerUrl"] for x in ts if x.get("type") == "page")
                break
            except Exception:
                time.sleep(0.2)
        if not ws_url:
            raise RuntimeError("Chrome CDP failed to start")

        async with websockets.connect(ws_url, max_size=64 * 1024 * 1024) as ws:
            cdp = CDP(ws)
            await cdp.send("Page.enable")
            await cdp.send("Runtime.enable")
            await cdp.send(
                "Emulation.setDeviceMetricsOverride",
                {"width": W, "height": H, "deviceScaleFactor": 1, "mobile": False},
            )

            for idx, sc in enumerate(SCENES):
                t_sc0 = time.time()
                n_frames = int(round(sc["sec"] * FPS))
                url = f"http://127.0.0.1:5190/scenes/{sc['id']}/{sc['query']}"
                await cdp.send("Page.navigate", {"url": url})
                await wait_scene_ready(cdp, sc)
                await hide_scene_ui(cdp)
                await asyncio.sleep(0.15)

                # Slight zoom-out so wide dioramas breathe cleanly in 3:4 vertical portrait
                cx, cy = W * 0.5, H * 0.46
                for _ in range(sc["zoom_out_ticks"]):
                    await cdp.mouse_event("mouseWheel", cx, cy, button="none", buttons=0, delta_y=120.0)
                    await asyncio.sleep(0.06)
                # Let OrbitControls damping settle after zoom
                await asyncio.sleep(0.35)

                has_render_at = bool(
                    await cdp.js("Boolean(window.__REC__ && typeof window.__REC__.renderAt === 'function')")
                )
                if has_render_at:
                    await cdp.js(
                        "if (window.__REC__ && typeof window.__REC__.setPaused === 'function') window.__REC__.setPaused(true);"
                    )

                ov_bgr, ov_alpha = make_caption_overlay(sc["title"], sc["route"])

                # Start smooth pointer drag for gentle 3D camera orbit!
                drag_start_x = cx - sc["orbit_px"] * 0.45
                await cdp.mouse_event("mouseMoved", drag_start_x, cy, button="none", buttons=0)
                await cdp.mouse_event("mousePressed", drag_start_x, cy, button="left", buttons=1)

                verify_idx = int(n_frames * sc["verify_frac"])
                for f_idx in range(n_frames):
                    frac = f_idx / max(1, n_frames - 1)
                    # Smooth sine-eased horizontal orbit sweep (zero jerky start/stop)
                    ease = 0.5 - 0.5 * math.cos(math.pi * frac)
                    cur_x = drag_start_x + ease * sc["orbit_px"]
                    await cdp.mouse_event("mouseMoved", cur_x, cy, button="left", buttons=1)

                    if has_render_at:
                        sim_t = sc["t_start"] + frac * (sc["t_end"] - sc["t_start"])
                        await cdp.js(f"window.__REC__.renderAt({sim_t:.4f});")
                    else:
                        await asyncio.sleep(0.036)

                    raw = await cdp.snap_bgr()
                    fade = 1.0
                    if f_idx < FADE_FRAMES:
                        fade = (f_idx + 1) / float(FADE_FRAMES)
                    elif f_idx >= n_frames - FADE_FRAMES:
                        fade = (n_frames - f_idx) / float(FADE_FRAMES)
                    comp = composite_caption(raw, ov_bgr, ov_alpha, fade)
                    ff.stdin.write(comp.tobytes())

                    if f_idx == verify_idx:
                        verify_frames.append(comp.copy())

                await cdp.mouse_event("mouseReleased", drag_start_x + sc["orbit_px"], cy, button="left", buttons=0)
                print(
                    f"  [{idx+1}/7] {sc['id']:32s} | {sc['sec']:4.1f}s ({n_frames}f) | orbit={sc['orbit_px']:.0f}px | in {time.time()-t_sc0:.1f}s"
                )
                await cdp.send("Page.navigate", {"url": "about:blank"})
                await asyncio.sleep(0.25)

    finally:
        if ff.stdin:
            ff.stdin.close()
        _, ff_err = ff.communicate(timeout=60)
        if ff.returncode != 0:
            print("FFMPEG ERROR:", ff_err.decode("utf-8", errors="ignore"))
        chrome.terminate()
        try:
            chrome.wait(timeout=5)
        except Exception:
            chrome.kill()
        shutil.rmtree(ud, ignore_errors=True)

    # Save 2x4 3:4 portrait verification sheet
    if len(verify_frames) == 7:
        tw, th = 420, 560
        tiles = [cv2.resize(im, (tw, th), interpolation=cv2.INTER_AREA) for im in verify_frames]
        summary = np.full((th, tw, 3), (14, 17, 16), dtype=np.uint8)
        pil_s = Image.fromarray(cv2.cvtColor(summary, cv2.COLOR_BGR2RGB))
        dr = ImageDraw.Draw(pil_s)
        f1 = ImageFont.truetype(FONT_BOLD, 26)
        f2 = ImageFont.truetype(FONT_REG, 17)
        dr.text((28, 120), "3:4 竖屏展厅成片校验", font=f1, fill=(232, 204, 143))
        dr.text((28, 182), f"比例：{W}×{H} (3:4 @ {FPS}fps)", font=f2, fill=(235, 232, 224))
        dr.text((28, 218), f"总时长：{total_sec:.1f} 秒（含高潮加长）", font=f2, fill=(235, 232, 224))
        dr.text((28, 254), "镜头：全幕丝滑缓动环绕旋转", font=f2, fill=(235, 232, 224))
        dr.text((28, 290), f"文件体积：{OUT_MP4.stat().st_size / (1024*1024):.2f} MB", font=f2, fill=(235, 232, 224))
        tiles.append(cv2.cvtColor(np.array(pil_s), cv2.COLOR_RGB2BGR))
        grid = np.vstack([
            np.hstack(tiles[0:4]),
            np.hstack(tiles[4:8]),
        ])
        cv2.imwrite(str(VERIFY_PNG), grid)
        print(f"Saved 3:4 contact sheet: {VERIFY_PNG}")

    size_mb = OUT_MP4.stat().st_size / (1024 * 1024) if OUT_MP4.exists() else 0.0
    print(f"DONE! 3:4 Video: {OUT_MP4} ({size_mb:.2f} MB, {total_sec:.1f}s) in {time.time()-t_total0:.1f}s")


if __name__ == "__main__":
    asyncio.run(main_async())
