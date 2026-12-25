import * as THREE from 'three';
import { TextureLibrary } from '../scene/types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function toPixelTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function fillGray(ctx: CanvasRenderingContext2D, size: number, v: number) {
  const g = Math.max(0, Math.min(255, Math.round(v * 255)));
  ctx.fillStyle = `rgb(${g},${g},${g})`;
  ctx.fillRect(0, 0, size, size);
}

function grayStyle(v: number, alpha = 1): string {
  const g = Math.max(0, Math.min(255, Math.round(v * 255)));
  return alpha >= 0.999 ? `rgb(${g},${g},${g})` : `rgba(${g},${g},${g},${alpha})`;
}

/**
 * Draw tiled rectangle across wrap boundaries so textures tile seamlessly.
 */
function fillWrappedRect(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  w: number,
  h: number
) {
  for (let ox = -size; ox <= size; ox += size) {
    for (let oy = -size; oy <= size; oy += size) {
      if (x + ox + w >= 0 && x + ox <= size && y + oy + h >= 0 && y + oy <= size) {
        ctx.fillRect(Math.round(x + ox), Math.round(y + oy), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
      }
    }
  }
}

function drawIrregularChip(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  cx: number,
  cy: number,
  rx: number,
  ry: number
) {
  const pts = 5 + Math.floor(rng() * 4);
  ctx.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const radX = rx * (0.45 + rng() * 0.75);
    const radY = ry * (0.45 + rng() * 0.75);
    const px = Math.round(cx + Math.cos(a) * radX);
    const py = Math.round(cy + Math.sin(a) * radY);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * 1. CONCRETE WALL: Painterly color patches, chipped plaster flakes, hairline scratches & water drip streaks
 */
function buildConcreteWall(): TextureLibrary['concreteWall'] {
  const S = 256;
  const rng = mulberry32(104729);
  const [cCol, col] = makeCanvas(S);
  const [cRough, rough] = makeCanvas(S);
  const [cBump, bump] = makeCanvas(S);

  // Base desaturated dusty grey-sage weathered concrete
  col.fillStyle = '#4c534e';
  col.fillRect(0, 0, S, S);
  fillGray(rough, S, 0.85);
  fillGray(bump, S, 0.55);

  // Layered irregular painted color patches (muted cinematic concrete & plaster wear)
  const patchPalette = [
    { hex: '#646b65', r: 0.90, b: 0.62 }, // pale dusty plaster
    { hex: '#555d57', r: 0.85, b: 0.58 }, // mid grey-sage concrete
    { hex: '#3c4340', r: 0.62, b: 0.48 }, // damp dark slate
    { hex: '#313734', r: 0.48, b: 0.44 }, // deep charcoal-moss patch
    { hex: '#5e4b40', r: 0.88, b: 0.52 }, // muted oxidized rust stain
    { hex: '#545b50', r: 0.86, b: 0.57 }, // dusty olive lichen patch
  ];

  for (let i = 0; i < 42; i++) {
    const p = patchPalette[Math.floor(rng() * patchPalette.length)];
    const x = rng() * S;
    const y = rng() * S;
    const w = 18 + rng() * 68;
    const h = 14 + rng() * 54;
    col.fillStyle = p.hex;
    col.globalAlpha = 0.48 + rng() * 0.36;
    fillWrappedRect(col, S, x, y, w, h);

    rough.fillStyle = grayStyle(p.r, 0.7);
    fillWrappedRect(rough, S, x, y, w, h);

    bump.fillStyle = grayStyle(p.b, 0.5);
    fillWrappedRect(bump, S, x, y, w, h);
  }
  col.globalAlpha = 1.0;

  // Fine pixelated masonry grain / stipple
  for (let i = 0; i < 1900; i++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    const sz = rng() < 0.78 ? 1 : 2;
    const bright = rng() > 0.5;
    col.fillStyle = bright ? 'rgba(130,145,132,0.16)' : 'rgba(18,24,21,0.22)';
    col.fillRect(x, y, sz, sz);
    bump.fillStyle = bright ? grayStyle(0.68, 0.32) : grayStyle(0.38, 0.32);
    bump.fillRect(x, y, sz, sz);
  }

  // Horizontal & vertical concrete formwork panel joints + tie-rod holes
  const hJoints = [0, 64, 128, 192];
  for (const jy of hJoints) {
    col.fillStyle = '#1d2621';
    col.fillRect(0, jy, S, 2);
    col.fillStyle = 'rgba(148,160,144,0.26)';
    col.fillRect(0, (jy + 2) % S, S, 1);

    bump.fillStyle = grayStyle(0.18);
    bump.fillRect(0, jy, S, 2);
    bump.fillStyle = grayStyle(0.76);
    bump.fillRect(0, (jy + 2) % S, S, 1);

    // Water/rust drip streaks weeping down from seams
    for (let d = 0; d < 12; d++) {
      const dx = Math.floor(rng() * S);
      const dw = 1 + Math.floor(rng() * 3);
      const dh = 14 + Math.floor(rng() * 48);
      const isRust = rng() < 0.38;
      col.fillStyle = isRust ? 'rgba(94,62,42,0.52)' : 'rgba(26,36,31,0.48)';
      fillWrappedRect(col, S, dx, jy + 2, dw, dh);
      // Damp streaks are noticeably glossier!
      rough.fillStyle = grayStyle(isRust ? 0.62 : 0.28, 0.8);
      fillWrappedRect(rough, S, dx, jy + 2, dw, dh);
    }
  }

  for (const jx of [0, 128]) {
    col.fillStyle = 'rgba(24,31,27,0.75)';
    col.fillRect(jx, 0, 2, S);
    bump.fillStyle = grayStyle(0.24);
    bump.fillRect(jx, 0, 2, S);
  }

  // Formwork tie-rod bolt recesses
  for (const jy of [32, 96, 160, 224]) {
    for (const jx of [32, 96, 160, 224]) {
      col.fillStyle = '#1b221e';
      col.fillRect(jx - 2, jy - 2, 4, 4);
      bump.fillStyle = grayStyle(0.14);
      bump.fillRect(jx - 2, jy - 2, 4, 4);
      // Vertical rust drip from bolt
      col.fillStyle = 'rgba(88,56,38,0.45)';
      col.fillRect(jx - 1, jy + 2, 2, 16 + Math.floor(rng() * 20));
      rough.fillStyle = grayStyle(0.34, 0.65);
      rough.fillRect(jx - 1, jy + 2, 2, 16);
    }
  }

  // Chipped paint flakes revealing darker substrate/brick underneath + crisp 1px rim
  for (let i = 0; i < 28; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const rx = 5 + rng() * 14;
    const ry = 4 + rng() * 11;

    // Subtle bright plaster peel highlight offset
    col.fillStyle = 'rgba(138,148,133,0.45)';
    drawIrregularChip(col, rng, cx + 1, cy + 1, rx * 1.08, ry * 1.08);

    // Dark recessed concrete / exposed brick substrate
    col.fillStyle = rng() < 0.35 ? '#352720' : '#1f2723';
    drawIrregularChip(col, rng, cx, cy, rx, ry);

    bump.fillStyle = grayStyle(0.22);
    drawIrregularChip(bump, rng, cx, cy, rx, ry);

    rough.fillStyle = grayStyle(0.76);
    drawIrregularChip(rough, rng, cx, cy, rx, ry);
  }

  // Crisp diagonal & hairline scratches
  for (let i = 0; i < 36; i++) {
    const x0 = rng() * S;
    const y0 = rng() * S;
    const len = 10 + rng() * 34;
    const ang = (rng() - 0.5) * 1.8 + (rng() < 0.5 ? 0.6 : -0.6);
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    const pale = rng() < 0.45;

    col.strokeStyle = pale ? 'rgba(156,166,148,0.42)' : 'rgba(20,25,22,0.58)';
    col.lineWidth = 1;
    col.beginPath();
    col.moveTo(Math.round(x0), Math.round(y0));
    col.lineTo(Math.round(x1), Math.round(y1));
    col.stroke();

    bump.strokeStyle = pale ? grayStyle(0.74, 0.5) : grayStyle(0.24, 0.6);
    bump.lineWidth = 1;
    bump.beginPath();
    bump.moveTo(Math.round(x0), Math.round(y0));
    bump.lineTo(Math.round(x1), Math.round(y1));
    bump.stroke();
  }

  return {
    map: toPixelTexture(cCol, true, 1, 1),
    roughnessMap: toPixelTexture(cRough, false, 1, 1),
    bumpMap: toPixelTexture(cBump, false, 1, 1),
  };
}

/**
 * 2. CONCRETE FLOOR: Dark mossy hangar slabs + damp puddle specular patches + cracks
 */
function buildConcreteFloor(): TextureLibrary['concreteFloor'] {
  const S = 256;
  const rng = mulberry32(208391);
  const [cCol, col] = makeCanvas(S);
  const [cRough, rough] = makeCanvas(S);
  const [cBump, bump] = makeCanvas(S);

  col.fillStyle = '#3c423e';
  col.fillRect(0, 0, S, S);
  fillGray(rough, S, 0.82);
  fillGray(bump, S, 0.54);

  // Dusty/muted concrete floor patches (catches creamy champagne sunlit pool beneath girl & CRT!)
  const patches = ['#4d524b', '#303733', '#59584d', '#404641', '#615c4e'];
  for (let i = 0; i < 38; i++) {
    col.fillStyle = patches[Math.floor(rng() * patches.length)];
    col.globalAlpha = 0.42 + rng() * 0.34;
    const x = rng() * S;
    const y = rng() * S;
    const w = 16 + rng() * 64;
    const h = 16 + rng() * 64;
    fillWrappedRect(col, S, x, y, w, h);
  }
  col.globalAlpha = 1;

  // Damp glossy floor puddles (low roughness 0.16..0.28 for subtle real-time specular reflections!)
  for (let i = 0; i < 14; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const rx = 14 + rng() * 28;
    const ry = 10 + rng() * 24;
    col.fillStyle = 'rgba(16, 23, 20, 0.52)';
    drawIrregularChip(col, rng, cx, cy, rx, ry);
    rough.fillStyle = grayStyle(0.18 + rng() * 0.12, 0.9);
    drawIrregularChip(rough, rng, cx, cy, rx, ry);
    bump.fillStyle = grayStyle(0.46, 0.6);
    drawIrregularChip(bump, rng, cx, cy, rx, ry);
  }

  // Expansion slab grid lines
  for (const pos of [0, 128]) {
    col.fillStyle = '#141a17';
    col.fillRect(0, pos, S, 2);
    col.fillRect(pos, 0, 2, S);
    bump.fillStyle = grayStyle(0.16);
    bump.fillRect(0, pos, S, 2);
    bump.fillRect(pos, 0, 2, S);
  }

  // Grit & cracks
  for (let i = 0; i < 1800; i++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    col.fillStyle = rng() > 0.5 ? 'rgba(95,105,92,0.18)' : 'rgba(12,16,14,0.28)';
    col.fillRect(x, y, 1 + (rng() > 0.85 ? 1 : 0), 1);
    bump.fillStyle = rng() > 0.5 ? grayStyle(0.66, 0.35) : grayStyle(0.36, 0.35);
    bump.fillRect(x, y, 1, 1);
  }

  // Cracks
  for (let i = 0; i < 12; i++) {
    let x = rng() * S;
    let y = rng() * S;
    col.strokeStyle = 'rgba(16,20,18,0.7)';
    bump.strokeStyle = grayStyle(0.15, 0.8);
    col.beginPath();
    bump.beginPath();
    col.moveTo(x, y);
    bump.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rng() - 0.5) * 18;
      y += (rng() - 0.5) * 18;
      col.lineTo(x, y);
      bump.lineTo(x, y);
    }
    col.stroke();
    bump.stroke();
  }

  return {
    map: toPixelTexture(cCol, true, 1, 1),
    roughnessMap: toPixelTexture(cRough, false, 1, 1),
    bumpMap: toPixelTexture(cBump, false, 1, 1),
  };
}

/**
 * 3. RUSTED STEEL: Deep oxidized rust-brown + flaking dark paint + bare gleaming steel scratches
 */
function buildRustedSteel(): TextureLibrary['rustedSteel'] {
  const S = 256;
  const rng = mulberry32(319427);
  const [cCol, col] = makeCanvas(S);
  const [cRough, rough] = makeCanvas(S);
  const [cBump, bump] = makeCanvas(S);
  const [cMetal, metal] = makeCanvas(S);

  // Dark weathered industrial iron shed paint base (desaturated charcoal-slate)
  col.fillStyle = '#2c302e';
  col.fillRect(0, 0, S, S);
  fillGray(rough, S, 0.70);
  fillGray(bump, S, 0.58);
  fillGray(metal, S, 0.36);

  // Desaturated oxidized rust-sienna patches & vertical weather streaks
  const rustColors = ['#543a30', '#614336', '#453129', '#694b3b'];
  for (let i = 0; i < 55; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const w = 8 + rng() * 44;
    const h = 14 + rng() * 78;
    col.fillStyle = rustColors[Math.floor(rng() * rustColors.length)];
    col.globalAlpha = 0.55 + rng() * 0.4;
    fillWrappedRect(col, S, x, y, w, h);

    // Rust is rough & non-metallic
    rough.fillStyle = grayStyle(0.86 + rng() * 0.1, 0.85);
    fillWrappedRect(rough, S, x, y, w, h);

    metal.fillStyle = grayStyle(0.14, 0.85);
    fillWrappedRect(metal, S, x, y, w, h);

    bump.fillStyle = grayStyle(0.42 + rng() * 0.14, 0.65);
    fillWrappedRect(bump, S, x, y, w, h);
  }
  col.globalAlpha = 1;

  // Flaking dark paint islands still clinging on top
  for (let i = 0; i < 24; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const rx = 6 + rng() * 18;
    const ry = 6 + rng() * 20;
    col.fillStyle = rng() < 0.5 ? '#2c3531' : '#37423d';
    drawIrregularChip(col, rng, cx, cy, rx, ry);
    bump.fillStyle = grayStyle(0.72);
    drawIrregularChip(bump, rng, cx, cy, rx, ry);
    rough.fillStyle = grayStyle(0.56);
    drawIrregularChip(rough, rng, cx, cy, rx, ry);
    metal.fillStyle = grayStyle(0.32);
    drawIrregularChip(metal, rng, cx, cy, rx, ry);
  }

  // Structural flange rivets & vertical seams
  for (const rx of [16, 128, 240]) {
    col.fillStyle = '#1b1f1d';
    col.fillRect(rx, 0, 2, S);
    bump.fillStyle = grayStyle(0.22);
    bump.fillRect(rx, 0, 2, S);
    for (let ry = 12; ry < S; ry += 28) {
      col.fillStyle = '#4c382c';
      col.fillRect(rx + 6, ry, 4, 4);
      col.fillStyle = '#8b948e';
      col.fillRect(rx + 6, ry, 2, 2);
      bump.fillStyle = grayStyle(0.88);
      bump.fillRect(rx + 6, ry, 4, 4);
      metal.fillStyle = grayStyle(0.82);
      metal.fillRect(rx + 6, ry, 4, 4);
    }
  }

  // Exposed gleaming bare steel edge scratches (metalness spikes to 0.88!)
  for (let i = 0; i < 48; i++) {
    const x0 = rng() * S;
    const y0 = rng() * S;
    const len = 8 + rng() * 26;
    const ang = (rng() - 0.5) * 1.4;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;

    col.strokeStyle = 'rgba(168,178,170,0.72)';
    col.lineWidth = rng() < 0.7 ? 1 : 2;
    col.beginPath();
    col.moveTo(x0, y0);
    col.lineTo(x1, y1);
    col.stroke();

    metal.strokeStyle = grayStyle(0.88);
    metal.lineWidth = 2;
    metal.beginPath();
    metal.moveTo(x0, y0);
    metal.lineTo(x1, y1);
    metal.stroke();

    rough.strokeStyle = grayStyle(0.22);
    rough.lineWidth = 2;
    rough.beginPath();
    rough.moveTo(x0, y0);
    rough.lineTo(x1, y1);
    rough.stroke();

    bump.strokeStyle = grayStyle(0.28);
    bump.lineWidth = 1;
    bump.beginPath();
    bump.moveTo(x0, y0);
    bump.lineTo(x1, y1);
    bump.stroke();
  }

  return {
    map: toPixelTexture(cCol, true, 1, 1),
    roughnessMap: toPixelTexture(cRough, false, 1, 1),
    bumpMap: toPixelTexture(cBump, false, 1, 1),
    metalnessMap: toPixelTexture(cMetal, false, 1, 1),
  };
}

/**
 * 4 & 5. MECH ARMOR (Dead-Matte Military Gunmetal Grey & Weathered Cream-Ivory):
 * Rich multi-layered abandoned military paintwork (strictly dead-matte: roughness 0.88–0.98,
 * metalness 0.06–0.12): border-concentrated 3-layer paint chipping exposing dark oxide
 * red-brown primer (#4e3328) and dark raw hammered iron (#252a29), vertical rain/rust drip
 * streaks from rivets & seams, oil-grime pooling, faded stenciled military stripes, diagonal
 * metal-scrape scratches, and subtle damp mossy corner staining.
 */
function buildMechArmor(variant: 'olive' | 'beige'): TextureLibrary['mechArmorOlive'] {
  const S = 256;
  const rng = mulberry32(variant === 'olive' ? 441923 : 558217);
  const [cCol, col] = makeCanvas(S);
  const [cRough, rough] = makeCanvas(S);
  const [cBump, bump] = makeCanvas(S);
  const [cMetal, metal] = makeCanvas(S);

  const isGunmetal = variant === 'olive';
  // Dead-matte military gunmetal grey (#484e4b) & weathered cream-ivory (#cbc2a8)
  col.fillStyle = isGunmetal ? '#484e4b' : '#cbc2a8';
  col.fillRect(0, 0, S, S);
  fillGray(rough, S, isGunmetal ? 0.94 : 0.93);
  fillGray(bump, S, 0.56);
  fillGray(metal, S, isGunmetal ? 0.08 : 0.06);

  // 1. Broad chalky sun-faded & rain-aged tonal weathering patches
  const tones = isGunmetal
    ? ['#59605c', '#505753', '#3d4340', '#333936', '#545b57', '#434946']
    : ['#d8d0b8', '#c1b89e', '#b3a88e', '#d2c9b0', '#a89e85'];

  for (let i = 0; i < 52; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const w = 14 + rng() * 58;
    const h = 12 + rng() * 52;
    col.fillStyle = tones[Math.floor(rng() * tones.length)];
    col.globalAlpha = 0.44 + rng() * 0.34;
    fillWrappedRect(col, S, x, y, w, h);

    // Strictly dead-matte roughness [0.88..0.98]
    rough.fillStyle = grayStyle(0.89 + rng() * 0.09, 0.72);
    fillWrappedRect(rough, S, x, y, w, h);

    metal.fillStyle = grayStyle(isGunmetal ? 0.06 + rng() * 0.05 : 0.04 + rng() * 0.04, 0.65);
    fillWrappedRect(metal, S, x, y, w, h);
  }
  col.globalAlpha = 1;

  // 2. Subtle faded stenciled military identification stripes & tactical bands
  if (isGunmetal) {
    // Weathered muted ochre-olive tactical stripe band across upper-mid armor panel
    col.fillStyle = 'rgba(124, 112, 76, 0.34)';
    col.fillRect(10, 34, S - 20, 13);
    col.fillStyle = 'rgba(92, 86, 62, 0.28)';
    col.fillRect(10, 50, S - 20, 4);
    // Faint stenciled unit hash blocks near lower-left subpanel
    col.fillStyle = 'rgba(136, 128, 102, 0.26)';
    col.fillRect(18, 152, 20, 6);
    col.fillRect(42, 152, 10, 6);
    col.fillRect(18, 162, 34, 3);
    rough.fillStyle = grayStyle(0.95, 0.65);
    rough.fillRect(10, 34, S - 20, 20);
  } else {
    // Subtle muted dark olive-charcoal & faded ochre tactical trim near lower/side glacis edge
    col.fillStyle = 'rgba(64, 70, 62, 0.38)';
    col.fillRect(12, 204, S - 24, 10);
    col.fillStyle = 'rgba(130, 86, 54, 0.30)';
    col.fillRect(12, 217, S - 24, 4);
    // Faint faded military corner registration marks
    col.fillStyle = 'rgba(72, 76, 68, 0.32)';
    col.fillRect(16, 18, 22, 5);
    col.fillRect(16, 26, 12, 3);
    col.fillRect(S - 38, 18, 22, 5);
    rough.fillStyle = grayStyle(0.95, 0.65);
    rough.fillRect(12, 204, S - 24, 18);
  }

  // 3. Oil-grime pooling near bottom edges & recessed joints + damp dark mossy staining on upper corners
  const bottomGrime = col.createLinearGradient(0, S - 46, 0, S);
  bottomGrime.addColorStop(0.0, 'rgba(20, 24, 22, 0.0)');
  bottomGrime.addColorStop(0.6, isGunmetal ? 'rgba(20, 24, 22, 0.24)' : 'rgba(62, 54, 42, 0.22)');
  bottomGrime.addColorStop(1.0, isGunmetal ? 'rgba(16, 20, 18, 0.46)' : 'rgba(46, 38, 30, 0.38)');
  col.fillStyle = bottomGrime;
  col.fillRect(0, S - 46, S, 46);
  rough.fillStyle = grayStyle(0.96, 0.5);
  rough.fillRect(0, S - 36, S, 36);

  // Dark mossy damp corner stains along upward-facing top edges (desaturated dark olive-moss)
  for (let i = 0; i < 12; i++) {
    const mx = rng() < 0.65 ? (rng() < 0.5 ? rng() * 58 : S - rng() * 58) : rng() * S;
    const my = rng() * 40;
    const rx = 8 + rng() * 18;
    const ry = 6 + rng() * 14;
    col.fillStyle = isGunmetal ? 'rgba(46, 58, 44, 0.38)' : 'rgba(72, 80, 62, 0.28)';
    drawIrregularChip(col, rng, mx, my, rx, ry);
    rough.fillStyle = grayStyle(0.98, 0.85);
    drawIrregularChip(rough, rng, mx, my, rx, ry);
    metal.fillStyle = grayStyle(0.04, 0.8);
    drawIrregularChip(metal, rng, mx, my, rx, ry);
  }

  // 4. Fine chalky military primer grain & hammered paint stipple
  for (let i = 0; i < 2200; i++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    const bright = rng() > 0.5;
    const sz = rng() > 0.86 ? 2 : 1;
    col.fillStyle = isGunmetal
      ? bright
        ? 'rgba(108,116,112,0.17)'
        : 'rgba(22,26,24,0.24)'
      : bright
        ? 'rgba(236,228,208,0.18)'
        : 'rgba(98,90,74,0.19)';
    col.fillRect(x, y, sz, sz);
    bump.fillStyle = bright ? grayStyle(0.65, 0.3) : grayStyle(0.42, 0.3);
    bump.fillRect(x, y, sz, sz);
  }

  // 5. Heavy military armor slab panel seams, oil-grime borders & flush bolts
  const panels = [
    [0, 0, 128, 128],
    [128, 0, 128, 92],
    [128, 92, 128, 164],
    [0, 128, 128, 128],
  ];
  for (const [px, py, pw, ph] of panels) {
    // Soft dark oil/soot seam shadow halo
    col.strokeStyle = isGunmetal ? 'rgba(20,24,22,0.44)' : 'rgba(66,58,46,0.34)';
    col.lineWidth = 5;
    col.strokeRect(px + 2, py + 2, pw - 4, ph - 4);

    // Crisp recessed armor panel groove
    col.strokeStyle = isGunmetal ? 'rgba(24,28,26,0.88)' : 'rgba(72,64,50,0.78)';
    col.lineWidth = 2;
    col.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

    // Faint chalky worn paint lip along panel edge
    col.strokeStyle = isGunmetal ? 'rgba(110,118,114,0.38)' : 'rgba(236,230,212,0.46)';
    col.lineWidth = 1;
    col.strokeRect(px + 4, py + 4, pw - 8, ph - 8);

    bump.strokeStyle = grayStyle(0.18);
    bump.lineWidth = 2;
    bump.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

    rough.strokeStyle = grayStyle(0.97);
    rough.lineWidth = 3;
    rough.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

    // Flush armored panel bolts + dark rain/rust drip trails weeping downward
    const boltPts = [
      [px + 10, py + 10],
      [px + pw - 13, py + 10],
      [px + 10, py + ph - 13],
      [px + pw - 13, py + ph - 13],
      [px + Math.round(pw * 0.5), py + 10],
    ];
    for (const [rx, ry] of boltPts) {
      // Bolt socket recess
      col.fillStyle = isGunmetal ? '#202523' : '#5b5344';
      col.fillRect(rx - 1, ry - 1, 5, 5);
      // Raised bolt head
      col.fillStyle = isGunmetal ? '#68706c' : '#dad2ba';
      col.fillRect(rx, ry, 2, 2);
      bump.fillStyle = grayStyle(0.84);
      bump.fillRect(rx, ry, 3, 3);
      metal.fillStyle = grayStyle(isGunmetal ? 0.24 : 0.16);
      metal.fillRect(rx, ry, 3, 3);

      // Multi-stage vertical rust & dark rain grime streak weeping from bolt
      const dripLen = 16 + Math.floor(rng() * 34);
      const isRustDrip = rng() < 0.58;
      col.fillStyle = isRustDrip
        ? isGunmetal
          ? 'rgba(84, 52, 38, 0.52)'
          : 'rgba(104, 66, 44, 0.44)'
        : isGunmetal
          ? 'rgba(22, 26, 24, 0.48)'
          : 'rgba(72, 64, 50, 0.36)';
      col.fillRect(rx, ry + 4, 2, Math.round(dripLen * 0.55));
      col.fillStyle = isRustDrip
        ? 'rgba(78, 50, 36, 0.26)'
        : 'rgba(24, 28, 26, 0.24)';
      col.fillRect(rx + 1, ry + 4 + Math.round(dripLen * 0.45), 1, Math.round(dripLen * 0.55));
      rough.fillStyle = grayStyle(0.96, 0.72);
      rough.fillRect(rx, ry + 4, 2, dripLen);
    }
  }

  // 6. Vertical rain-streak & oxidized rust weep lines across seams and armor faces
  for (let i = 0; i < 44; i++) {
    const gx = Math.floor(rng() * S);
    const gy = rng() < 0.5 ? [0, 92, 128][Math.floor(rng() * 3)] + 2 : Math.floor(rng() * S);
    const gh = 18 + Math.floor(rng() * 58);
    const gw = rng() > 0.65 ? 2 : 1;
    const isRust = rng() < 0.48;
    col.fillStyle = isRust
      ? isGunmetal
        ? 'rgba(86, 54, 40, 0.36)'
        : 'rgba(106, 68, 46, 0.32)'
      : isGunmetal
        ? 'rgba(22, 26, 24, 0.36)'
        : 'rgba(78, 70, 54, 0.28)';
    fillWrappedRect(col, S, gx, gy, gw, gh);
    rough.fillStyle = grayStyle(0.96, 0.6);
    fillWrappedRect(rough, S, gx, gy, gw + 1, gh);
  }

  // 7. Helper: Multi-layer chipped paint flake (peeled lip -> #4e3328 red-brown oxide primer -> #252a29 dark raw iron)
  const drawMultiLayerChip = (cx: number, cy: number, rx: number, ry: number) => {
    // Layer 1: faint chalky lifted paint edge highlight (offset 1px bottom-right)
    col.fillStyle = isGunmetal ? 'rgba(118, 126, 122, 0.42)' : 'rgba(238, 232, 214, 0.50)';
    drawIrregularChip(col, rng, cx + 1, cy + 1, rx * 1.12, ry * 1.12);

    // Layer 2: exposed dark oxide red-brown primer (#4e3328)
    col.fillStyle = rng() < 0.7 ? '#4e3328' : '#5c3c2e';
    drawIrregularChip(col, rng, cx, cy, rx, ry);
    bump.fillStyle = grayStyle(0.36);
    drawIrregularChip(bump, rng, cx, cy, rx, ry);
    rough.fillStyle = grayStyle(0.95);
    drawIrregularChip(rough, rng, cx, cy, rx, ry);
    metal.fillStyle = grayStyle(0.08);
    drawIrregularChip(metal, rng, cx, cy, rx, ry);

    // Layer 3: inner exposed dark raw hammered iron (#252a29)
    const irx = rx * (0.55 + rng() * 0.2);
    const iry = ry * (0.55 + rng() * 0.2);
    col.fillStyle = rng() < 0.65 ? '#252a29' : '#2e3432';
    drawIrregularChip(col, rng, cx, cy, irx, iry);
    // Subtle dull iron core speck so raw iron reads cleanly at 324p without looking shiny
    if (irx > 3.2) {
      col.fillStyle = '#4e5653';
      drawIrregularChip(col, rng, cx - 1, cy - 1, irx * 0.42, iry * 0.42);
    }
    bump.fillStyle = grayStyle(0.24);
    drawIrregularChip(bump, rng, cx, cy, irx, iry);
    rough.fillStyle = grayStyle(0.82);
    drawIrregularChip(rough, rng, cx, cy, irx, iry);
    metal.fillStyle = grayStyle(isGunmetal ? 0.26 : 0.20);
    drawIrregularChip(metal, rng, cx, cy, irx, iry);
  };

  // 7A. Heavy edge-wear paint chipping concentrated along outer armor borders (0..20px & 236..256px)
  // On RoundedBoxGeometry, these UVs map directly onto the beveled slab edges & corners!
  for (let i = 0; i < 36; i++) {
    const side = Math.floor(rng() * 4);
    let cx = 0;
    let cy = 0;
    if (side === 0) {
      cx = rng() * S;
      cy = 3 + rng() * 17;
    } else if (side === 1) {
      cx = rng() * S;
      cy = S - 3 - rng() * 17;
    } else if (side === 2) {
      cx = 3 + rng() * 17;
      cy = rng() * S;
    } else {
      cx = S - 3 - rng() * 17;
      cy = rng() * S;
    }
    const rx = isGunmetal ? 5 + rng() * 12 : 4 + rng() * 10;
    const ry = isGunmetal ? 4 + rng() * 10 : 3.5 + rng() * 8;
    drawMultiLayerChip(cx, cy, rx, ry);
  }

  // 7B. Interior panel-seam & bolt-line chipped paint patches
  for (let i = 0; i < 24; i++) {
    const onVertSeam = rng() < 0.5;
    const cx = onVertSeam ? 128 + (rng() - 0.5) * 18 : rng() * S;
    const cy = onVertSeam ? rng() * S : (rng() < 0.5 ? 128 : 92) + (rng() - 0.5) * 16;
    const rx = 4 + rng() * 9;
    const ry = 3 + rng() * 7;
    drawMultiLayerChip(cx, cy, rx, ry);
  }

  // 7C. Mid-plate impact & flaking chips (moderate on ivory so it stays crisp cream-ivory!)
  const midChips = isGunmetal ? 16 : 12;
  for (let i = 0; i < midChips; i++) {
    const cx = 24 + rng() * (S - 48);
    const cy = 24 + rng() * (S - 48);
    const rx = 3 + rng() * 7;
    const ry = 2.5 + rng() * 6;
    drawMultiLayerChip(cx, cy, rx, ry);
  }

  // 8. Soft oxidized rust-dust smudges & dry grime around chips
  for (let i = 0; i < 20; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const rx = 6 + rng() * 16;
    const ry = 5 + rng() * 13;
    col.fillStyle =
      rng() < 0.62
        ? 'rgba(84, 56, 40, 0.28)' // dry red-brown rust dust
        : 'rgba(104, 100, 88, 0.22)'; // weathered concrete dust smudge
    drawIrregularChip(col, rng, cx, cy, rx, ry);
    rough.fillStyle = grayStyle(0.97, 0.78);
    drawIrregularChip(rough, rng, cx, cy, rx, ry);
    metal.fillStyle = grayStyle(0.04, 0.75);
    drawIrregularChip(metal, rng, cx, cy, rx, ry);
  }

  // 9. Crisp diagonal metal-scrape scratches (dark gouge + dull raw-iron rim, zero glossy glare)
  for (let i = 0; i < 36; i++) {
    const x0 = rng() * S;
    const y0 = rng() * S;
    const len = 8 + rng() * 24;
    const ang = (rng() < 0.5 ? 0.55 : -0.65) + (rng() - 0.5) * 0.7;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;

    // Dark gouge trough
    col.strokeStyle = isGunmetal ? 'rgba(26,30,28,0.68)' : 'rgba(66,52,40,0.56)';
    col.lineWidth = rng() < 0.7 ? 1 : 2;
    col.beginPath();
    col.moveTo(Math.round(x0), Math.round(y0));
    col.lineTo(Math.round(x1), Math.round(y1));
    col.stroke();

    // Adjacent dull scraped-edge rim
    col.strokeStyle = isGunmetal ? 'rgba(112,118,114,0.44)' : 'rgba(164,154,136,0.46)';
    col.lineWidth = 1;
    col.beginPath();
    col.moveTo(Math.round(x0 + 1), Math.round(y0 + 1));
    col.lineTo(Math.round(x1 + 1), Math.round(y1 + 1));
    col.stroke();

    bump.strokeStyle = grayStyle(0.24, 0.75);
    bump.lineWidth = 1;
    bump.beginPath();
    bump.moveTo(x0, y0);
    bump.lineTo(x1, y1);
    bump.stroke();

    metal.strokeStyle = grayStyle(0.26);
    metal.beginPath();
    metal.moveTo(x0, y0);
    metal.lineTo(x1, y1);
    metal.stroke();

    rough.strokeStyle = grayStyle(0.84);
    rough.beginPath();
    rough.moveTo(x0, y0);
    rough.lineTo(x1, y1);
    rough.stroke();
  }

  return {
    map: toPixelTexture(cCol, true, 1, 1),
    roughnessMap: toPixelTexture(cRough, false, 1, 1),
    bumpMap: toPixelTexture(cBump, false, 1, 1),
    metalnessMap: toPixelTexture(cMetal, false, 1, 1),
  };
}

/**
 * 6. CRT PLASTIC: 1980s aged beige-olive ABS computer housing with grime & micro-scuffs
 */
function buildCrtPlastic(): TextureLibrary['crtPlastic'] {
  const S = 256;
  const rng = mulberry32(662311);
  const [cCol, col] = makeCanvas(S);
  const [cRough, rough] = makeCanvas(S);
  const [cBump, bump] = makeCanvas(S);

  // Dusty sage-beige 1980s ABS CRT casing (#989d91)
  col.fillStyle = '#989d91';
  col.fillRect(0, 0, S, S);
  fillGray(rough, S, 0.58);
  fillGray(bump, S, 0.52);

  // Subtle aging & grime tonal patches
  for (let i = 0; i < 24; i++) {
    col.fillStyle = rng() < 0.5 ? '#888d82' : '#a6aba0';
    col.globalAlpha = 0.34;
    fillWrappedRect(col, S, rng() * S, rng() * S, 24 + rng() * 64, 24 + rng() * 64);
    rough.fillStyle = grayStyle(0.46 + rng() * 0.28, 0.5);
    fillWrappedRect(rough, S, rng() * S, rng() * S, 24 + rng() * 52, 24 + rng() * 52);
  }
  col.globalAlpha = 1;

  // Molded casing seam
  col.fillStyle = 'rgba(42,48,40,0.55)';
  col.fillRect(0, 126, S, 2);
  bump.fillStyle = grayStyle(0.25);
  bump.fillRect(0, 126, S, 2);

  // Speckles & scuffs
  for (let i = 0; i < 1200; i++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    col.fillStyle = rng() > 0.5 ? 'rgba(220,224,205,0.16)' : 'rgba(40,46,38,0.18)';
    col.fillRect(x, y, 1, 1);
  }

  for (let i = 0; i < 22; i++) {
    const x0 = rng() * S;
    const y0 = rng() * S;
    const x1 = x0 + (rng() - 0.5) * 26;
    const y1 = y0 + (rng() - 0.5) * 26;
    col.strokeStyle = 'rgba(54,58,48,0.38)';
    col.beginPath();
    col.moveTo(x0, y0);
    col.lineTo(x1, y1);
    col.stroke();
    bump.strokeStyle = grayStyle(0.32);
    bump.beginPath();
    bump.moveTo(x0, y0);
    bump.lineTo(x1, y1);
    bump.stroke();
  }

  return {
    map: toPixelTexture(cCol, true, 1, 1),
    roughnessMap: toPixelTexture(cRough, false, 1, 1),
    bumpMap: toPixelTexture(cBump, false, 1, 1),
  };
}

/**
 * 7. TRANSFORMER LOUVER: Tall sunlit beige/tan electrical cabinet with horizontal vent slats & rust drips
 */
function buildTransformerLouver(): TextureLibrary['transformerLouver'] {
  const S = 256;
  const rng = mulberry32(773191);
  const [cCol, col] = makeCanvas(S);
  const [cRough, rough] = makeCanvas(S);
  const [cBump, bump] = makeCanvas(S);

  // Muted warm-taupe painted metal electrical transformer (#b3ab92)
  col.fillStyle = '#b3ab92';
  col.fillRect(0, 0, S, S);
  fillGray(rough, S, 0.66);
  fillGray(bump, S, 0.56);

  // Subtle vertical weathered panels
  col.fillStyle = '#a59d85';
  col.fillRect(0, 0, 14, S);
  col.fillRect(S - 14, 0, 14, S);
  col.fillStyle = '#585447';
  col.fillRect(14, 0, 2, S);
  col.fillRect(S - 16, 0, 2, S);

  // Horizontal louvered ventilation slats (matching crop #2 & #4!)
  for (let y = 26; y < 176; y += 10) {
    // Upper sunlit louver lip
    col.fillStyle = '#c5bea6';
    col.fillRect(24, y, S - 48, 3);
    bump.fillStyle = grayStyle(0.84);
    bump.fillRect(24, y, S - 48, 3);

    // Mid slope
    col.fillStyle = '#a09880';
    col.fillRect(24, y + 3, S - 48, 2);
    bump.fillStyle = grayStyle(0.55);
    bump.fillRect(24, y + 3, S - 48, 2);

    // Deep dark recessed vent slot
    col.fillStyle = '#2c2f29';
    col.fillRect(24, y + 5, S - 48, 3);
    bump.fillStyle = grayStyle(0.12);
    bump.fillRect(24, y + 5, S - 48, 3);
    rough.fillStyle = grayStyle(0.94);
    rough.fillRect(24, y + 5, S - 48, 3);
  }

  // Lower access door seam + handle + warning plate
  col.strokeStyle = '#524f42';
  col.lineWidth = 2;
  col.strokeRect(22, 188, S - 44, 56);
  bump.strokeStyle = grayStyle(0.22);
  bump.lineWidth = 2;
  bump.strokeRect(22, 188, S - 44, 56);

  // Subtle muted rust drips & bottom grime
  for (let i = 0; i < 18; i++) {
    const dx = 20 + rng() * (S - 40);
    const dy = rng() * 190;
    const dh = 10 + rng() * 34;
    col.fillStyle = 'rgba(96,70,52,0.34)';
    col.fillRect(Math.round(dx), Math.round(dy), 2, Math.round(dh));
    rough.fillStyle = grayStyle(0.86);
    rough.fillRect(Math.round(dx), Math.round(dy), 2, Math.round(dh));
  }

  // Scuffs & chipped paint specks
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    col.fillStyle = rng() > 0.5 ? 'rgba(240,234,200,0.16)' : 'rgba(62,56,42,0.18)';
    col.fillRect(x, y, 1, 1);
  }

  return {
    map: toPixelTexture(cCol, true, 1, 1),
    roughnessMap: toPixelTexture(cRough, false, 1, 1),
    bumpMap: toPixelTexture(cBump, false, 1, 1),
  };
}

/**
 * 8. CHAIN LINK FENCE: Crisp diamond wire mesh alpha map (alphaTest: 0.5)
 */
function buildChainLinkFence(): TextureLibrary['chainLinkFence'] {
  const S = 256;
  const rng = mulberry32(881239);
  const [cCol, col] = makeCanvas(S);
  const [cAlpha, alpha] = makeCanvas(S);

  col.fillStyle = '#525a55';
  col.fillRect(0, 0, S, S);
  alpha.fillStyle = '#000000';
  alpha.fillRect(0, 0, S, S);

  const step = 16;
  // Crisp diagonal diamond wires (muted weathered galvanized steel)
  for (let offset = -S; offset <= S * 2; offset += step) {
    // Forward diagonal
    col.strokeStyle = '#6f7872';
    col.lineWidth = 2;
    col.beginPath();
    col.moveTo(offset, 0);
    col.lineTo(offset + S, S);
    col.stroke();

    alpha.strokeStyle = '#ffffff';
    alpha.lineWidth = 2;
    alpha.beginPath();
    alpha.moveTo(offset, 0);
    alpha.lineTo(offset + S, S);
    alpha.stroke();

    // Backward diagonal
    col.strokeStyle = '#5c645f';
    col.lineWidth = 2;
    col.beginPath();
    col.moveTo(offset, 0);
    col.lineTo(offset - S, S);
    col.stroke();

    alpha.strokeStyle = '#ffffff';
    alpha.lineWidth = 2;
    alpha.beginPath();
    alpha.moveTo(offset, 0);
    alpha.lineTo(offset - S, S);
    alpha.stroke();
  }

  // Occasional muted rust specks on wire intersections
  for (let i = 0; i < 60; i++) {
    const rx = Math.floor(rng() * (S / step)) * step;
    const ry = Math.floor(rng() * (S / step)) * step;
    col.fillStyle = '#5e473b';
    col.fillRect(rx - 2, ry - 2, 4, 4);
  }

  return {
    map: toPixelTexture(cCol, true, 3, 2),
    alphaMap: toPixelTexture(cAlpha, false, 3, 2),
  };
}

/**
 * 9. GRAVEL TRACK: Crushed railway ballast stones + rust dust + dark moss crevices
 */
function buildGravelTrack(): TextureLibrary['gravelTrack'] {
  const S = 256;
  const rng = mulberry32(991247);
  const [cCol, col] = makeCanvas(S);
  const [cRough, rough] = makeCanvas(S);
  const [cBump, bump] = makeCanvas(S);

  col.fillStyle = '#272c29';
  col.fillRect(0, 0, S, S);
  fillGray(rough, S, 0.88);
  fillGray(bump, S, 0.32);

  const stoneColors = ['#4c504b', '#5d584d', '#3c403d', '#52493f', '#323733', '#676255'];
  for (let i = 0; i < 1600; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const w = 2 + rng() * 5;
    const h = 2 + rng() * 4;
    col.fillStyle = stoneColors[Math.floor(rng() * stoneColors.length)];
    fillWrappedRect(col, S, x, y, w, h);

    bump.fillStyle = grayStyle(0.45 + rng() * 0.45);
    fillWrappedRect(bump, S, x, y, w, h);

    rough.fillStyle = grayStyle(0.76 + rng() * 0.2);
    fillWrappedRect(rough, S, x, y, w, h);
  }

  return {
    map: toPixelTexture(cCol, true, 2, 6),
    roughnessMap: toPixelTexture(cRough, false, 2, 6),
    bumpMap: toPixelTexture(cBump, false, 2, 6),
  };
}

/**
 * 10. DARK MOSS: Layered forest emerald & olive foliage/moss texture
 */
function buildDarkMoss(): TextureLibrary['darkMoss'] {
  const S = 256;
  const rng = mulberry32(114731);
  const [cCol, col] = makeCanvas(S);
  const [cRough, rough] = makeCanvas(S);

  // Muted dusty olive-charcoal moss (ZERO cartoon green!)
  col.fillStyle = '#262f27';
  col.fillRect(0, 0, S, S);
  fillGray(rough, S, 0.90);

  const mossColors = ['#2e382e', '#384336', '#444e3e', '#202722', '#4f5745'];
  for (let i = 0; i < 1200; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const w = 2 + rng() * 7;
    const h = 2 + rng() * 6;
    col.fillStyle = mossColors[Math.floor(rng() * mossColors.length)];
    fillWrappedRect(col, S, x, y, w, h);

    rough.fillStyle = grayStyle(0.78 + rng() * 0.18);
    fillWrappedRect(rough, S, x, y, w, h);
  }

  return {
    map: toPixelTexture(cCol, true, 1, 1),
    roughnessMap: toPixelTexture(cRough, false, 1, 1),
  };
}

export function createProceduralTextureLibrary(crtScreen: THREE.CanvasTexture): TextureLibrary {
  return {
    concreteWall: buildConcreteWall(),
    concreteFloor: buildConcreteFloor(),
    rustedSteel: buildRustedSteel(),
    mechArmorOlive: buildMechArmor('olive'),
    mechArmorBeige: buildMechArmor('beige'),
    crtPlastic: buildCrtPlastic(),
    transformerLouver: buildTransformerLouver(),
    chainLinkFence: buildChainLinkFence(),
    gravelTrack: buildGravelTrack(),
    darkMoss: buildDarkMoss(),
    crtScreen,
  };
}
