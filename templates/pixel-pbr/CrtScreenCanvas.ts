import * as THREE from 'three';

export type CrtMode = 'green-code' | 'surge-flash' | 'blue-wave' | 'boot-complete';

export interface CrtScreenState {
  mode: CrtMode;
  glowHex: number;
  glowIntensity: number;
}

const CODE_LINES = [
  'SYS://HANGAR_04 OVERRIDE',
  'LINK > UNIT_04_CORE [OK]',
  'SYNC 0x4F2A -> BUS_A0',
  'BYPASS SAFETY_LOCK_07',
  'LOAD KERNEL_REVIVAL.BIN',
  'MEM 0x88F0: 0110 1011',
  'VOLT AUX_RAIL  +48.2V',
  'OPTIC_VISOR_PWR: WAIT',
  'CHK HYDRAULIC_CHEST 94%',
  'INJECT PULSE_SEQ [03]',
  'DECRYPT AUTH_TOKEN...',
  'WARN: RUST_FRICTION_HI',
  'EXEC WAKE_PROTOCOL_V2',
  'NOZZLE_ACTUATOR: ARMED',
  'SHUNT CAPACITOR_BANK_B',
  'SIGNAL_LOCK: 99.4% OK',
];

function isSurgeFlash(t: number): boolean {
  return (
    Math.abs(t - 3.25) < 0.12 ||
    Math.abs(t - 10.58) < 0.12 ||
    Math.abs(t - 17.50) < 0.12
  );
}

export function getCrtStateAt(t: number): CrtScreenState {
  const ct = ((t % 23.71) + 23.71) % 23.71;
  if (isSurgeFlash(ct)) {
    return { mode: 'surge-flash', glowHex: 0x9cd8f5, glowIntensity: 2.0 };
  }
  if (ct >= 18.50) {
    return { mode: 'boot-complete', glowHex: 0x8ec4eb, glowIntensity: 1.25 };
  }
  if (
    (ct >= 3.25 && ct < 6.42) ||
    (ct >= 10.58 && ct < 13.71) ||
    (ct >= 17.50 && ct < 18.50)
  ) {
    return { mode: 'blue-wave', glowHex: 0x4580d8, glowIntensity: 1.15 };
  }
  return { mode: 'green-code', glowHex: 0x5da47e, glowIntensity: 0.65 };
}

/**
 * Deterministic 128x96 retro CRT terminal screen renderer synced to Eddie Lee's 23.71s choreography.
 */
export class CrtScreenController {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private lastQuantizedFrame = -999;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 128;
    this.canvas.height = 96;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D context for CrtScreenController');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;

    this.renderAt(0, true);
  }

  public renderAt(t: number, force = false): void {
    const ct = Math.max(0, Math.min(23.71, t));
    const qFrame = Math.floor(ct * 24);
    if (!force && qFrame === this.lastQuantizedFrame) return;
    this.lastQuantizedFrame = qFrame;

    const ctx = this.ctx;
    const W = 128;
    const H = 96;
    const state = getCrtStateAt(ct);

    if (state.mode === 'surge-flash') {
      this.drawSurgeFlash(ctx, W, H, ct);
    } else if (state.mode === 'green-code') {
      this.drawGreenCode(ctx, W, H, ct);
    } else if (state.mode === 'blue-wave') {
      this.drawBlueDiagnostic(ctx, W, H, ct);
    } else {
      this.drawBootComplete(ctx, W, H, ct);
    }

    // Subtle CRT horizontal scanlines + dark recessed phosphor frame
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < H; y += 2) {
      ctx.fillRect(0, y, W, 1);
    }

    // Phosphor bezel edge vignette
    ctx.strokeStyle = 'rgba(4, 10, 9, 0.72)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    this.texture.needsUpdate = true;
  }

  private drawSurgeFlash(ctx: CanvasRenderingContext2D, W: number, H: number, t: number): void {
    ctx.fillStyle = '#7bb8e0';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#cde8f8';
    ctx.fillRect(5, 8, W - 10, H - 16);
    // Horizontal surge sync bars
    const barY = Math.floor(((t * 173) % 1) * (H - 18));
    ctx.fillStyle = '#488ee0';
    ctx.fillRect(0, barY, W, 7);
    ctx.fillRect(0, (barY + 34) % H, W, 4);
  }

  private drawGreenCode(ctx: CanvasRenderingContext2D, W: number, H: number, t: number): void {
    // Very dark charcoal-green recessed screen (#0c1814) — low luminance, zero neon lamp glow!
    ctx.fillStyle = '#09120f';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#0c1814';
    ctx.fillRect(4, 4, W - 8, H - 8);

    // Subtle dark recessed header rule + tiny status pips
    ctx.fillStyle = '#152a22';
    ctx.fillRect(7, 7, W - 14, 7);
    ctx.fillStyle = '#5a9476';
    ctx.fillRect(9, 9, 26, 2);
    ctx.fillStyle = '#7ab894';
    ctx.fillRect(W - 22, 9, 10, 2);

    // Tiny crisp pale sage-mint code lines & left-aligned blocks (#7ab894)
    ctx.font = '6px monospace';
    ctx.textBaseline = 'top';
    const scrollIdx = Math.floor(t * 4.8);
    const visibleLines = 8;
    for (let i = 0; i < visibleLines; i++) {
      const lineIdx = (scrollIdx + i) % CODE_LINES.length;
      const y = 18 + i * 8;
      const isRecent = i === visibleLines - 1;
      const isHighlight = lineIdx % 4 === 0;

      // Tiny left-aligned indicator block
      ctx.fillStyle = isRecent ? '#8ec8a6' : isHighlight ? '#7ab894' : '#3a6650';
      ctx.fillRect(8, y + 1, 3, 3);

      // Compact muted sage-mint monospace code line
      ctx.fillStyle = isRecent ? '#8cc8a6' : isHighlight ? '#7ab894' : '#4d8267';
      const txt = CODE_LINES[lineIdx];
      const maxChars = 11 + ((lineIdx * 5) % 6);
      ctx.fillText(txt.slice(0, maxChars), 14, y);

      // Minimal dim right-side telemetry ticks
      if (i % 2 === 0) {
        const barW = 4 + ((lineIdx * 7 + i * 3) % 10);
        ctx.fillStyle = '#2d5240';
        ctx.fillRect(W - 20, y + 2, barW, 2);
      }
    }

    // Subtle blinking pale sage cursor at bottom-left
    if (Math.floor(t * 3.8) % 2 === 0) {
      ctx.fillStyle = '#7ab894';
      ctx.fillRect(14, H - 11, 5, 3);
    }
  }

  private drawBlueDiagnostic(ctx: CanvasRenderingContext2D, W: number, H: number, t: number): void {
    // Deep rich cobalt-steel blue (#163370) matching Crop #2!
    ctx.fillStyle = '#0e2454';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#163370';
    ctx.fillRect(4, 4, W - 8, H - 8);

    // Subtle schematic grid inside main left-center box
    ctx.fillStyle = '#1f4592';
    for (let gx = 16; gx < 86; gx += 12) {
      ctx.fillRect(gx, 10, 1, H - 20);
    }
    for (let gy = 16; gy < H - 10; gy += 12) {
      ctx.fillRect(8, gy, 79, 1);
    }

    // Crisp main left-center diagnostic box border
    ctx.strokeStyle = '#4884d8';
    ctx.lineWidth = 1;
    ctx.strokeRect(7.5, 8.5, 79, H - 17);

    // Primary steel-cyan schematic / waveform line (#7cb8ff with crisp #c2e2ff core)
    const phase = t * 6.8;
    for (let x = 10; x < 84; x += 2) {
      const nx = (x - 10) / 74;
      const envelope = 0.55 + 0.45 * Math.sin(nx * Math.PI);
      const amp = (8 + 5.5 * Math.sin(t * 2.8 + nx * 3.6)) * envelope;
      const y1 = Math.round(
        39 +
          Math.sin(nx * 11.5 + phase) * amp * 0.78 +
          Math.cos(nx * 23.0 - phase * 1.2) * 2.6
      );
      ctx.fillStyle = '#7cb8ff';
      ctx.fillRect(x, Math.max(13, Math.min(62, y1 - 1)), 2, 3);
      ctx.fillStyle = '#c8e4ff';
      ctx.fillRect(x, Math.max(13, Math.min(62, y1)), 2, 1);
    }

    // Secondary lower schematic trace + small crisp readout cluster in lower-left (matches Crop #2!)
    ctx.fillStyle = '#6aa8f2';
    for (let x = 12; x < 82; x += 2) {
      const nx = (x - 12) / 70;
      const y2 = Math.round(58 + Math.sin(nx * 16.0 - phase * 1.1) * 5.2 + Math.cos(nx * 6.0 + phase * 0.7) * 2.5);
      ctx.fillRect(x, Math.max(48, Math.min(70, y2)), 2, 1);
    }

    // Crisp bottom-left white/cyan diagnostic data blocks inside main box
    ctx.fillStyle = '#b8dcff';
    ctx.fillRect(11, 74, 16, 4);
    ctx.fillStyle = '#7cb8ff';
    ctx.fillRect(30, 74, 22, 3);
    ctx.fillStyle = '#3a6ec4';
    ctx.fillRect(11, 80, 34, 2);
    ctx.fillStyle = '#c8e6ff';
    ctx.fillRect(58, 76, 18, 4);

    // Right strip: tidy stacked blue-white telemetry bars (exact match to Crop #2!)
    ctx.strokeStyle = '#4884d8';
    ctx.lineWidth = 1;
    ctx.strokeRect(90.5, 8.5, 30, H - 17);

    // Top small status indicator header inside right strip
    ctx.fillStyle = '#b8dcff';
    ctx.fillRect(93, 12, 11, 4);
    ctx.fillStyle = '#5a96e8';
    ctx.fillRect(106, 12, 12, 4);

    for (let b = 0; b < 7; b++) {
      const by = 20 + b * 9;
      const fillRatio = 0.36 + 0.56 * Math.abs(Math.sin(t * 2.3 + b * 0.92));
      ctx.fillStyle = '#1f499c';
      ctx.fillRect(93, by, 25, 5);
      ctx.fillStyle = b === 0 || b === 3 ? '#cfe6ff' : '#7cb8ff';
      ctx.fillRect(93, by, Math.max(5, Math.round(25 * fillRatio)), 5);
    }
  }

  private drawBootComplete(ctx: CanvasRenderingContext2D, W: number, H: number, t: number): void {
    // Clean two-column Boot-Complete Graphic (ZERO blown-out white wash; razor-sharp at 324p!)
    ctx.fillStyle = '#0c1f4a';
    ctx.fillRect(0, 0, W, H);

    // Subtle deep cobalt outer frame
    ctx.fillStyle = '#153880';
    ctx.fillRect(4, 4, W - 8, H - 8);

    // LEFT 58% (x=7..76, w=69, h=76): Bright off-white/pale-ice square card (#dce8f0)
    const cardX = 7;
    const cardY = 10;
    const cardW = 69;
    const cardH = 76;
    ctx.fillStyle = '#dce8f0';
    ctx.fillRect(cardX, cardY, cardW, cardH);

    // Subtle crisp slate inner hairline border around white card
    ctx.strokeStyle = '#92aec6';
    ctx.lineWidth = 1;
    ctx.strokeRect(cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1);

    // Crisp DARK NAVY/CHARCOAL (#101c34) circular/D-shaped mech boot emblem centered in card
    const cx = cardX + Math.floor(cardW * 0.5);
    const cy = cardY + Math.floor(cardH * 0.5);

    // Outer solid dark circular/D silhouette (bold enough to stay razor-sharp at 324p!)
    ctx.fillStyle = '#101c34';
    ctx.beginPath();
    ctx.arc(cx + 2, cy, 22, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.lineTo(cx - 17, cy + 22);
    ctx.lineTo(cx - 17, cy - 22);
    ctx.closePath();
    ctx.fill();

    // Clean inner pale-ice cutout forming crisp bold D/ring emblem
    ctx.fillStyle = '#dce8f0';
    ctx.beginPath();
    ctx.arc(cx + 2, cy, 12, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.lineTo(cx - 8, cy + 12);
    ctx.lineTo(cx - 8, cy - 12);
    ctx.closePath();
    ctx.fill();

    // Central dark navy core sensor pupil inside the emblem
    ctx.fillStyle = '#101c34';
    ctx.beginPath();
    ctx.arc(cx + 1, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dark registration ticks at top-left & bottom-right of card
    ctx.fillStyle = '#5c748c';
    ctx.fillRect(cardX + 4, cardY + 4, 8, 2);
    ctx.fillRect(cardX + cardW - 12, cardY + cardH - 6, 8, 2);

    // RIGHT 38% (x=79..121, w=42, h=76): Deep cobalt-blue (#1d4ca8) status panel
    const panelX = 79;
    const panelY = 10;
    const panelW = 42;
    const panelH = 76;
    ctx.fillStyle = '#1d4ca8';
    ctx.fillRect(panelX, panelY, panelW, panelH);

    ctx.strokeStyle = '#4882dc';
    ctx.lineWidth = 1;
    ctx.strokeRect(panelX + 0.5, panelY + 0.5, panelW - 1, panelH - 1);

    // Crisp cyan horizontal bar readouts inside the right cobalt status panel
    const barRows = 6;
    for (let i = 0; i < barRows; i++) {
      const by = panelY + 6 + i * 11;
      const trackW = panelW - 8;
      // Dark cobalt trough so each bar reads cleanly at 324p
      ctx.fillStyle = '#112f70';
      ctx.fillRect(panelX + 4, by, trackW, 6);

      const dynamicW =
        i < 3
          ? trackW - 2
          : Math.round(trackW * (0.56 + 0.34 * Math.abs(Math.sin(t * 2.8 + i * 1.15))));
      ctx.fillStyle = i === 0 ? '#cfe8fa' : i < 3 ? '#7cc4ff' : '#58a6f2';
      ctx.fillRect(panelX + 4, by, Math.max(8, dynamicW), 6);
    }
  }
}
