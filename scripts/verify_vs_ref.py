"""
Independent Visual & Side-by-Side LookDev Verification Script for `mech-revival-pixel-diorama`
and its 7-Act Gallery Hub Integration.

Generates & copies to BOTH verifier and coordinator artifact dirs:
  1. mech_revival_vs_ref_4step.png    - 4x2 native 720x720 comparison (Eddie Lee ref vs our render at 0.00s, 11.75s, 20.96s, 23.00s)
  2. mech_revival_macro_forensics.png - 2x2 300% Nearest-Neighbor macro crops (wall/fence, CRT/girl, mech visor/nozzle/VFX, tracks/grass)
  3. mech_revival_hub_and_styles.png  - 2x2 full-window 1280x840 Hub captures (7-act Drawer, ip-signature, ultra-crisp, pixel-craft)

Also generates crisp 640x400 hero thumbnail into:
  d:\\AGY_project\\blender-threejs\\gaussian-gallery-hub\\thumbs\\mech-revival-pixel-diorama.jpg
"""
import argparse
import asyncio
import base64
import json
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

import cv2
import numpy as np
import websockets

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
HUB_DIR = Path(r"d:\AGY_project\blender-threejs\gaussian-gallery-hub")
THUMBS_DIR = HUB_DIR / "thumbs"
REF_DIR = Path(r"C:\Users\12412\.gemini\antigravity\brain\f9fd7a9b-4319-4a04-98f8-fd304f7f12b0")
VERIFIER_OUT = Path(r"C:\Users\12412\.gemini\antigravity\brain\118daa96-9c5a-4674-8a6e-efce1037098c")
COORD_OUT = Path(r"C:\Users\12412\.gemini\antigravity\brain\c08fbbe9-7f88-4501-bbb6-e1f40182415a")

REF_STEPS = [
    (0.00, "ref_frame_start.png", "t=0.00s (Idle / Hacking)"),
    (11.75, "ref_frame_mid1.png", "t=11.75s (Peak Emerald Visor)"),
    (20.96, "ref_frame_mid2.png", "t=20.96s (Climax Hatch + Nozzle + VFX)"),
    (23.00, "ref_frame_end.png", "t=23.00s (Awakened Hold)"),
]


class CDP:
    def __init__(self, ws):
        self.ws = ws
        self.mid = 0
        self.errors: list[str] = []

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
            else:
                m = d.get("method", "")
                if m == "Runtime.exceptionThrown":
                    ex = d.get("params", {}).get("exceptionDetails", {})
                    self.errors.append(
                        f"EXCEPTION: {ex.get('text')} {ex.get('exception', {}).get('description', '')}"
                    )
                elif m == "Runtime.consoleAPICalled":
                    p = d.get("params", {})
                    if p.get("type") == "error":
                        args = " ".join(
                            str(a.get("value", a.get("description", ""))) for a in p.get("args", [])
                        )
                        self.errors.append(f"CONSOLE_ERR: {args}")

    async def js(self, expr: str, await_p: bool = False):
        r = await self.send(
            "Runtime.evaluate",
            {"expression": expr, "returnByValue": True, "awaitPromise": await_p},
        )
        if "exceptionDetails" in r:
            raise RuntimeError(f"JS exception: {r['exceptionDetails']}")
        return r.get("result", {}).get("value")

    async def screenshot(self) -> np.ndarray:
        res = await self.send("Page.captureScreenshot", {"format": "png"})
        buf = np.frombuffer(base64.b64decode(res["data"]), dtype=np.uint8)
        return cv2.imdecode(buf, cv2.IMREAD_COLOR)


def save_both(filename: str, img: np.ndarray, copy_to_coord: bool = True) -> Path:
    VERIFIER_OUT.mkdir(parents=True, exist_ok=True)
    p1 = VERIFIER_OUT / filename
    cv2.imwrite(str(p1), img)
    if copy_to_coord:
        COORD_OUT.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p1, COORD_OUT / filename)
    return p1


def draw_badge(img: np.ndarray, text: str, top: bool = True) -> np.ndarray:
    out = img.copy()
    font = cv2.FONT_HERSHEY_SIMPLEX
    scale = 0.62
    thick = 2
    (tw, th), _ = cv2.getTextSize(text, font, scale, thick)
    pad_x, pad_y = 12, 8
    x1 = 12
    y1 = 12 if top else out.shape[0] - th - pad_y * 2 - 12
    x2 = x1 + tw + pad_x * 2
    y2 = y1 + th + pad_y * 2
    overlay = out.copy()
    cv2.rectangle(overlay, (x1, y1), (x2, y2), (14, 17, 16), -1)
    cv2.addWeighted(overlay, 0.80, out, 0.20, 0, out)
    cv2.rectangle(out, (x1, y1), (x2, y2), (110, 175, 195), 1)
    cv2.putText(out, text, (x1 + pad_x, y2 - pad_y + 1), font, scale, (232, 238, 240), thick, cv2.LINE_AA)
    return out


def check_http_status(url: str) -> int:
    try:
        with urllib.request.urlopen(url, timeout=5) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return -1


async def wait_rec_ready(cdp: CDP, timeout_s: float = 40.0):
    t0 = time.time()
    while time.time() - t0 < timeout_s:
        ok = await cdp.js("Boolean(window.__REC__ && window.__REC__.ready)")
        if ok:
            await asyncio.sleep(0.35)
            return
        await asyncio.sleep(0.2)
    raise TimeoutError("Timed out waiting for window.__REC__.ready")


async def wait_hub_act01_ready(cdp: CDP, timeout_s: float = 40.0):
    t0 = time.time()
    while time.time() - t0 < timeout_s:
        ok = await cdp.js(
            """(() => {
                const curtain = document.getElementById('curtain');
                if (curtain && curtain.classList.contains('show')) return false;
                const fr = document.getElementById('sceneFrame');
                if (!fr || !fr.contentWindow) return false;
                return Boolean(fr.contentWindow.__REC__ && fr.contentWindow.__REC__.ready);
            })()"""
        )
        if ok:
            await asyncio.sleep(0.5)
            return
        await asyncio.sleep(0.2)
    raise TimeoutError("Timed out waiting for Hub Act 01 iframe ready")


async def check_hud_overlap(cdp: CDP) -> dict:
    return await cdp.js(
        """(() => {
            const hubBar = document.querySelector('header, .top-bar, .topbar, .hub-bar, #topBar, .nav-pill, nav');
            const hubRect = hubBar ? hubBar.getBoundingClientRect() : null;
            const fr = document.getElementById('sceneFrame');
            if (!fr || !fr.contentDocument) return { ok: false, reason: 'no iframe' };
            const doc = fr.contentDocument;
            const win = fr.contentWindow;
            const panels = [...doc.querySelectorAll('aside, section, div, nav, header')].filter(el => {
                if (el.tagName === 'CANVAS') return false;
                const st = win.getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') < 0.05) return false;
                if (st.position !== 'fixed' && st.position !== 'absolute') return false;
                const r = el.getBoundingClientRect();
                return r.width >= 120 && r.width <= 520 && r.height >= 40 && r.height <= 800;
            });
            const overlaps = [];
            if (hubRect) {
                for (const el of panels) {
                    const r = el.getBoundingClientRect();
                    const ix = Math.max(0, Math.min(hubRect.right, r.right) - Math.max(hubRect.left, r.left));
                    const iy = Math.max(0, Math.min(hubRect.bottom, r.bottom) - Math.max(hubRect.top, r.top));
                    if (ix > 4 && iy > 4) {
                        overlaps.push({
                            cls: el.className || el.id || el.tagName,
                            rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
                            hub: [Math.round(hubRect.left), Math.round(hubRect.top), Math.round(hubRect.right), Math.round(hubRect.bottom)],
                        });
                    }
                }
            }
            return {
                hubRect: hubRect ? [Math.round(hubRect.left), Math.round(hubRect.top), Math.round(hubRect.right), Math.round(hubRect.bottom)] : null,
                panelCount: panels.length,
                overlaps,
            };
        })()"""
    )


def hsv_stats(bgr: np.ndarray) -> tuple[float, float, float]:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    s_mean = float(hsv[:, :, 1].mean())
    v_mean = float(hsv[:, :, 2].mean())
    s_p90 = float(np.percentile(hsv[:, :, 1], 90))
    return s_mean, s_p90, v_mean


def crop_300_nearest(img720: np.ndarray, x: int, y: int, size: int = 240) -> np.ndarray:
    x = max(0, min(img720.shape[1] - size, x))
    y = max(0, min(img720.shape[0] - size, y))
    patch = img720[y : y + size, x : x + size]
    return cv2.resize(patch, (size * 3, size * 3), interpolation=cv2.INTER_NEAREST)


def crop_300_nearest_rect(img720: np.ndarray, x: int, y: int, w: int, h: int) -> np.ndarray:
    x = max(0, min(img720.shape[1] - w, x))
    y = max(0, min(img720.shape[0] - h, y))
    patch = img720[y : y + h, x : x + w]
    return cv2.resize(patch, (w * 3, h * 3), interpolation=cv2.INTER_NEAREST)


async def run_verify(port: int, thumb_time: float):
    base_url = f"http://127.0.0.1:{port}"
    scene_url = f"{base_url}/scenes/mech-revival-pixel-diorama/"

    st_new = check_http_status(scene_url)
    st_old = check_http_status(f"{base_url}/scenes/desert-radar-diorama/")
    print(f"[HTTP] /scenes/mech-revival-pixel-diorama/ -> {st_new} (expect 200)")
    print(f"[HTTP] /scenes/desert-radar-diorama/       -> {st_old} (expect 404)")
    if st_new != 200:
        raise RuntimeError(f"Scene endpoint not serving 200 on port {port} (got {st_new})")

    cdp_port = 9289
    ud = tempfile.mkdtemp(prefix="mech_verify_")
    proc = subprocess.Popen(
        [
            CHROME_EXE,
            "--headless=new",
            f"--remote-debugging-port={cdp_port}",
            f"--user-data-dir={ud}",
            "--enable-webgl",
            "--ignore-gpu-blocklist",
            "--window-size=1280,840",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        ws_url = None
        for _ in range(50):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json", timeout=1) as r:
                    ts = json.loads(r.read())
                ws_url = next(x["webSocketDebuggerUrl"] for x in ts if x.get("type") == "page")
                break
            except Exception:
                time.sleep(0.2)
        if not ws_url:
            raise RuntimeError("Chrome CDP failed to launch")

        async with websockets.connect(ws_url, max_size=64 * 1024 * 1024) as ws:
            cdp = CDP(ws)
            await cdp.send("Page.enable")
            await cdp.send("Runtime.enable")

            # =========================================================================
            # 1. Standalone 720x720 Exact-Timestamp Captures vs Eddie Lee Reference
            # =========================================================================
            print("\n=== Phase 1: 720x720 Exact-Timestamp Capture vs Eddie Lee Reference ===")
            await cdp.send(
                "Emulation.setDeviceMetricsOverride",
                {"width": 720, "height": 720, "deviceScaleFactor": 1, "mobile": False},
            )
            cdp.errors.clear()
            await cdp.send("Page.navigate", {"url": f"{scene_url}?hideui=1&pause=1&t=0"})
            await wait_rec_ready(cdp)

            ref_tiles = []
            our_tiles = []
            our_raw: dict[float, np.ndarray] = {}
            ref_sats: list[float] = []
            our_sats: list[float] = []
            mads: list[float] = []

            for t_val, ref_name, label in REF_STEPS:
                ref_path = REF_DIR / ref_name
                ref_img = cv2.imread(str(ref_path))
                if ref_img is None:
                    raise FileNotFoundError(f"Missing reference frame: {ref_path}")
                if ref_img.shape[:2] != (720, 720):
                    ref_img = cv2.resize(ref_img, (720, 720), interpolation=cv2.INTER_AREA)

                await cdp.js(f"window.__REC__.renderAt({t_val:.2f})")
                await asyncio.sleep(0.22)
                our_img = await cdp.screenshot()
                our_raw[t_val] = our_img
                save_both(f"our_720_t{t_val:.2f}.png", our_img, copy_to_coord=False)

                mad = float(np.abs(ref_img.astype(np.float32) - our_img.astype(np.float32)).mean())
                ref_mean = float(ref_img.mean())
                our_mean = float(our_img.mean())
                our_std = float(our_img.std())
                ref_s, ref_s90, ref_v = hsv_stats(ref_img)
                our_s, our_s90, our_v = hsv_stats(our_img)
                ref_sats.append(ref_s)
                our_sats.append(our_s)
                mads.append(mad)
                print(
                    f"  t={t_val:5.2f}s | mean REF={ref_mean:5.1f} OURS={our_mean:5.1f} std={our_std:4.1f} | "
                    f"HSV_Sat REF={ref_s:5.1f} ({ref_s/2.55:4.1f}%, p90={ref_s90:5.1f}) "
                    f"OURS={our_s:5.1f} ({our_s/2.55:4.1f}%, p90={our_s90:5.1f}) "
                    f"delta={our_s - ref_s:+5.1f} | V REF={ref_v:5.1f} OURS={our_v:5.1f} | MAD={mad:5.1f}"
                )

                ref_tiles.append(draw_badge(ref_img, f"REF | {label}", top=True))
                our_tiles.append(draw_badge(our_img, f"OURS | {label}", top=True))

            avg_ref_s = float(np.mean(ref_sats))
            avg_our_s = float(np.mean(our_sats))
            avg_mad = float(np.mean(mads))
            print(
                f"  [4-FRAME AVG] HSV_Sat REF={avg_ref_s:5.1f} ({avg_ref_s/2.55:4.1f}%) "
                f"OURS={avg_our_s:5.1f} ({avg_our_s/2.55:4.1f}%) "
                f"delta={avg_our_s - avg_ref_s:+5.1f} (ratio={avg_our_s / max(1e-3, avg_ref_s):.2f}x) | "
                f"MAD={avg_mad:5.1f}"
            )

            standalone_errors = list(cdp.errors)
            print(f"  Standalone 720x720 console/runtime errors: {len(standalone_errors)}")
            for e in standalone_errors[:10]:
                print(f"    -> {e}")

            grid_4step = np.vstack([np.hstack(ref_tiles), np.hstack(our_tiles)])
            p_4step = save_both("mech_revival_vs_ref_4step.png", grid_4step, copy_to_coord=True)
            print(f"  [SAVED] {p_4step} ({grid_4step.shape[1]}x{grid_4step.shape[0]})")

            # =========================================================================
            # 2. 300% Nearest-Neighbor Macro Forensics (2x2 Grid, 1440x1440)
            # =========================================================================
            print("\n=== Phase 2: 300% Nearest-Neighbor Macro Forensics ===")
            # (1) Chipped military paintwork, compact ivory chestplate, emerald visor & orange-collar nozzle (t=20.96)
            m1 = draw_badge(
                crop_300_nearest(our_raw[20.96], x=95, y=145, size=240),
                "1. 300% NN: Chipped Armor + Chest + Visor + Nozzle",
                top=True,
            )
            # (2) Girl + CRT + Compact Transformer scale & CRT blue UI (t=11.75)
            m2 = draw_badge(
                crop_300_nearest(our_raw[11.75], x=305, y=355, size=240),
                "2. 300% NN: Girl + CRT + Compact Transformer (11.75s)",
                top=True,
            )
            # (3) Two-walled ruined warehouse entrance: Left Wall+Roof+Vines | Right Wall+Lintel+Balcony (t=0.00)
            m3_left = crop_300_nearest_rect(our_raw[0.00], x=0, y=20, w=120, h=240)
            m3_right = crop_300_nearest_rect(our_raw[0.00], x=375, y=45, w=120, h=240)
            m3_split = np.hstack([m3_left, m3_right])
            cv2.line(m3_split, (360, 0), (360, 720), (110, 175, 195), 2)
            m3 = draw_badge(
                m3_split,
                "3. 300% NN: Warehouse Left Wall+Roof | Right Wall+Jamb",
                top=True,
            )
            # (4) Steel rails + muted sunlit grass (t=11.75)
            m4 = draw_badge(
                crop_300_nearest(our_raw[11.75], x=440, y=465, size=240),
                "4. 300% NN: Steel Rails + Muted Grass (11.75s)",
                top=True,
            )
            grid_macro = np.vstack([np.hstack([m1, m2]), np.hstack([m3, m4])])
            p_macro = save_both("mech_revival_macro_forensics.png", grid_macro, copy_to_coord=True)
            print(f"  [SAVED] {p_macro} ({grid_macro.shape[1]}x{grid_macro.shape[0]})")

            # =========================================================================
            # 3. Crisp 640x400 Hero Thumbnail for Gallery Hub
            # =========================================================================
            print(f"\n=== Phase 3: Generating 640x400 Hero Thumbnail (t={thumb_time:.2f}s) ===")
            await cdp.send(
                "Emulation.setDeviceMetricsOverride",
                {"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False},
            )
            await cdp.send("Page.navigate", {"url": f"{scene_url}?hideui=1&pause=1&t={thumb_time:.2f}"})
            await wait_rec_ready(cdp)
            await cdp.js(f"window.__REC__.renderAt({thumb_time:.2f})")
            await asyncio.sleep(0.25)
            hero_1280 = await cdp.screenshot()
            save_both("mech_revival_hero_clean_1280x800.png", hero_1280, copy_to_coord=False)
            thumb_640 = cv2.resize(hero_1280, (640, 400), interpolation=cv2.INTER_AREA)
            THUMBS_DIR.mkdir(parents=True, exist_ok=True)
            thumb_path = THUMBS_DIR / "mech-revival-pixel-diorama.jpg"
            cv2.imwrite(str(thumb_path), thumb_640, [cv2.IMWRITE_JPEG_QUALITY, 93])
            print(
                f"  [SAVED] {thumb_path} (640x400, mean={thumb_640.mean():.1f}, std={thumb_640.std():.1f})"
            )

            # =========================================================================
            # 4. Full-Window 1280x840 Gallery Hub & Global IP Styles Verification
            # =========================================================================
            print("\n=== Phase 4: Full-Window 1280x840 Hub Drawer & IP Styles ===")
            await cdp.send(
                "Emulation.setDeviceMetricsOverride",
                {"width": 1280, "height": 840, "deviceScaleFactor": 1, "mobile": False},
            )
            cdp.errors.clear()
            await cdp.send("Page.navigate", {"url": f"{base_url}/"})
            await wait_hub_act01_ready(cdp)

            # Freeze Act 01 at peak emerald visor (t=11.75s) for crisp apples-to-apples style comparison
            await cdp.js(
                "document.getElementById('sceneFrame').contentWindow.__REC__.renderAt(11.75)"
            )
            await asyncio.sleep(0.35)

            # Panel 1: Hub with 7-act Gallery Drawer open
            await cdp.js("window.__HUB__.setDrawerOpen(true)")
            await asyncio.sleep(0.75)
            drawer_info = await cdp.js(
                """(() => {
                    const imgs = [...document.querySelectorAll('#cardGrid img')];
                    return {
                        cardCount: imgs.length,
                        imgs: imgs.map(i => [i.getAttribute('src'), i.complete && i.naturalWidth > 0, i.naturalWidth, i.naturalHeight]),
                    };
                })()"""
            )
            print("  Hub Drawer cards:", drawer_info)
            snap_drawer = await cdp.screenshot()
            save_both("hub_7act_drawer_1280x840.png", snap_drawer, copy_to_coord=False)

            await cdp.js("window.__HUB__.setDrawerOpen(false)")
            await asyncio.sleep(0.45)

            # Panel 2: Act 01 live in default ip-signature
            await cdp.js("window.__HUB__.setStyle('ip-signature')")
            await asyncio.sleep(0.45)
            await cdp.js(
                "document.getElementById('sceneFrame').contentWindow.__REC__.renderAt(11.75)"
            )
            await asyncio.sleep(0.35)
            overlap_info = await check_hud_overlap(cdp)
            print("  Act 01 HUD overlap check:", overlap_info)
            snap_sig = await cdp.screenshot()
            save_both("hub_act01_ip_signature_1280x840.png", snap_sig, copy_to_coord=False)

            # Panel 3: Act 01 switched to ultra-crisp
            await cdp.js("window.__HUB__.setStyle('ultra-crisp')")
            await asyncio.sleep(0.45)
            await cdp.js(
                "document.getElementById('sceneFrame').contentWindow.__REC__.renderAt(11.75)"
            )
            await asyncio.sleep(0.35)
            snap_ultra = await cdp.screenshot()
            save_both("hub_act01_ultra_crisp_1280x840.png", snap_ultra, copy_to_coord=False)

            # Panel 4: Act 01 switched to pixel-craft
            await cdp.js("window.__HUB__.setStyle('pixel-craft')")
            await asyncio.sleep(0.45)
            await cdp.js(
                "document.getElementById('sceneFrame').contentWindow.__REC__.renderAt(11.75)"
            )
            await asyncio.sleep(0.35)
            snap_pixel = await cdp.screenshot()
            save_both("hub_act01_pixel_craft_1280x840.png", snap_pixel, copy_to_coord=False)

            # Restore default ip-signature
            await cdp.js("window.__HUB__.setStyle('ip-signature')")

            # Compute style pixel diffs on center artwork area
            crop_sig = snap_sig[120:760, 340:1220].astype(np.float32)
            crop_ult = snap_ultra[120:760, 340:1220].astype(np.float32)
            crop_pix = snap_pixel[120:760, 340:1220].astype(np.float32)
            print(f"  Style diff ip-signature vs ultra-crisp: MAD={np.abs(crop_sig - crop_ult).mean():.2f}")
            print(f"  Style diff ip-signature vs pixel-craft: MAD={np.abs(crop_sig - crop_pix).mean():.2f}")
            print(f"  Style diff ultra-crisp  vs pixel-craft: MAD={np.abs(crop_ult - crop_pix).mean():.2f}")

            hub_errors = list(cdp.errors)
            print(f"  Hub console/runtime errors: {len(hub_errors)}")
            for e in hub_errors[:10]:
                print(f"    -> {e}")

            p1 = cv2.resize(
                draw_badge(snap_drawer, "1. Hub 7-Act Gallery Drawer (Act 01 Featured)", top=False),
                (960, 630),
                interpolation=cv2.INTER_AREA,
            )
            p2 = cv2.resize(
                draw_badge(snap_sig, "2. Act 01 Live: ip-signature (324p Pixel PBR)", top=False),
                (960, 630),
                interpolation=cv2.INTER_AREA,
            )
            p3 = cv2.resize(
                draw_badge(snap_ultra, "3. Act 01 Switched: ultra-crisp (Native HD PBR)", top=False),
                (960, 630),
                interpolation=cv2.INTER_AREA,
            )
            p4 = cv2.resize(
                draw_badge(snap_pixel, "4. Act 01 Switched: pixel-craft (180p Voxel Pixel)", top=False),
                (960, 630),
                interpolation=cv2.INTER_AREA,
            )
            grid_hub = np.vstack([np.hstack([p1, p2]), np.hstack([p3, p4])])
            p_hub = save_both("mech_revival_hub_and_styles.png", grid_hub, copy_to_coord=True)
            print(f"  [SAVED] {p_hub} ({grid_hub.shape[1]}x{grid_hub.shape[0]})")

            total_errs = len(standalone_errors) + len(hub_errors)
            print(f"\n=== SUMMARY: total_errors={total_errs} ===")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        shutil.rmtree(ud, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=5190)
    ap.add_argument("--thumb-time", type=float, default=11.75)
    args = ap.parse_args()
    asyncio.run(run_verify(args.port, args.thumb_time))


if __name__ == "__main__":
    main()
