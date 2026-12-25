import * as THREE from 'three';

export type StyleId = 'ip-signature' | 'gen1-artisanal' | 'ultra-crisp' | 'pixel-craft';

export interface StyleConfig {
  defaultPixelHeight: number; // 0 = native viewport
  ditherStrength: number;
  colorLevels: number;
  quantizeMix: number;
  bloomStrength: number;
  bloomThreshold: number;
  edgeStrength: number;
  exposure: number;
  saturation: number;
}

export const STYLE_PRESETS: Record<StyleId, StyleConfig> = {
  'ip-signature': {
    defaultPixelHeight: 324,
    ditherStrength: 0.030,
    colorLevels: 44.0,
    quantizeMix: 0.52,
    bloomStrength: 0.32,
    bloomThreshold: 1.22,
    edgeStrength: 0.0,
    exposure: 1.30,
    saturation: 0.86,
  },
  'gen1-artisanal': {
    defaultPixelHeight: 220,
    ditherStrength: 0.060,
    colorLevels: 22.0,
    quantizeMix: 0.76,
    bloomStrength: 0.36,
    bloomThreshold: 1.18,
    edgeStrength: 0.0,
    exposure: 1.32,
    saturation: 0.90,
  },
  'ultra-crisp': {
    defaultPixelHeight: 0,
    ditherStrength: 0.0,
    colorLevels: 0.0,
    quantizeMix: 0.0,
    bloomStrength: 0.28,
    bloomThreshold: 1.24,
    edgeStrength: 0.0,
    exposure: 1.28,
    saturation: 0.86,
  },
  'pixel-craft': {
    defaultPixelHeight: 180,
    ditherStrength: 0.068,
    colorLevels: 16.0,
    quantizeMix: 0.86,
    bloomStrength: 0.32,
    bloomThreshold: 1.20,
    edgeStrength: 0.38,
    exposure: 1.30,
    saturation: 0.88,
  },
};

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BLOOM_BLUR_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tInput;
uniform vec2 uTexelSize;
uniform vec2 uDirection;
uniform float uExtract;
uniform float uThreshold;
varying vec2 vUv;

vec3 sampleBright(vec2 uv) {
  vec3 c = texture2D(tInput, clamp(uv, 0.001, 0.999)).rgb;
  if (uExtract > 0.5) {
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float peak = max(max(c.r, c.g), c.b);
    float metric = mix(luma, peak, 0.42);
    float soft = smoothstep(uThreshold * 0.86, uThreshold * 1.48, metric);
    vec3 excess = max(c - vec3(uThreshold * 0.52), vec3(0.0));
    return excess * soft;
  }
  return c;
}

void main() {
  // Focused 9-tap separable Gaussian blur (tight jewel halation, never nuclear flood)
  float w0 = 0.2270270270;
  float w1 = 0.1945945946;
  float w2 = 0.1216216216;
  float w3 = 0.0540540541;
  float w4 = 0.0162162162;

  vec2 stepUv = uTexelSize * uDirection;
  vec3 sum = sampleBright(vUv) * w0;
  sum += (sampleBright(vUv + stepUv * 0.85) + sampleBright(vUv - stepUv * 0.85)) * w1;
  sum += (sampleBright(vUv + stepUv * 1.75) + sampleBright(vUv - stepUv * 1.75)) * w2;
  sum += (sampleBright(vUv + stepUv * 2.75) + sampleBright(vUv - stepUv * 2.75)) * w3;
  sum += (sampleBright(vUv + stepUv * 3.85) + sampleBright(vUv - stepUv * 3.85)) * w4;

  gl_FragColor = vec4(sum, 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform vec2 uVirtualRes;
uniform float uPixelated;
uniform float uDitherStrength;
uniform float uColorLevels;
uniform float uQuantizeMix;
uniform float uBloomStrength;
uniform float uEdgeStrength;
uniform float uExposure;
uniform float uSaturation;
uniform float uCamNear;
uniform float uCamFar;
varying vec2 vUv;

float bayer4x4(vec2 p) {
  int x = int(mod(floor(p.x), 4.0));
  int y = int(mod(floor(p.y), 4.0));
  int i = y * 4 + x;
  float v = 0.0;
  if (i == 0) v = 0.0;
  else if (i == 1) v = 8.0;
  else if (i == 2) v = 2.0;
  else if (i == 3) v = 10.0;
  else if (i == 4) v = 12.0;
  else if (i == 5) v = 4.0;
  else if (i == 6) v = 14.0;
  else if (i == 7) v = 6.0;
  else if (i == 8) v = 3.0;
  else if (i == 9) v = 11.0;
  else if (i == 10) v = 1.0;
  else if (i == 11) v = 9.0;
  else if (i == 12) v = 15.0;
  else if (i == 13) v = 7.0;
  else if (i == 14) v = 13.0;
  else v = 5.0;
  return (v + 0.5) / 16.0 - 0.5;
}

vec3 acesFilmic(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float orthoDepth(vec2 uv) {
  float d = texture2D(tDepth, clamp(uv, 0.001, 0.999)).r;
  return mix(uCamNear, uCamFar, d);
}

void main() {
  vec2 pxCoord = floor(vUv * uVirtualRes);
  vec2 snappedUv = (pxCoord + 0.5) / uVirtualRes;
  vec2 sampleUv = uPixelated > 0.5 ? snappedUv : vUv;

  vec3 hdr = texture2D(tScene, sampleUv).rgb;
  vec3 bloom = texture2D(tBloom, sampleUv).rgb;

  // Optional 1-virtual-pixel silhouette depth edge darkening (for pixel-craft mode)
  if (uEdgeStrength > 0.001) {
    vec2 tx = 1.0 / uVirtualRes;
    float zC = orthoDepth(sampleUv);
    float zL = orthoDepth(sampleUv + vec2(-tx.x, 0.0));
    float zR = orthoDepth(sampleUv + vec2( tx.x, 0.0));
    float zU = orthoDepth(sampleUv + vec2(0.0,  tx.y));
    float zD = orthoDepth(sampleUv + vec2(0.0, -tx.y));
    float dz = max(max(zL - zC, zR - zC), max(zU - zC, zD - zC));
    float edge = smoothstep(0.45, 1.25, dz);
    hdr *= (1.0 - edge * uEdgeStrength);
  }

  // Selective restrained HDR bloom halation
  vec3 col = hdr + bloom * uBloomStrength;

  // ACES Filmic tonemapping
  col = acesFilmic(col * uExposure);

  // Targeted green/yellow-green channel restraint:
  // Keeps foliage in Eddie Lee's warm muted sage-olive without turning the frame greyscale,
  // while preserving genuine HDR emerald visor core & cobalt-steel CRT blue accents!
  float maxRB = max(col.r, col.b);
  float greenExcess = max(0.0, col.g - maxRB);
  float yellowExcess = max(0.0, min(col.r, col.g) - col.b);
  float focalEmissive = smoothstep(1.25, 2.45, max(hdr.g, hdr.b));
  float muteWeight = 1.0 - focalEmissive * 0.78;
  float cLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float gx = clamp(greenExcess * 2.05, 0.0, 1.0) * 0.26 * muteWeight;
  float yx = clamp(yellowExcess * 1.65, 0.0, 1.0) * 0.18 * muteWeight;
  col = mix(col, vec3(cLum * 0.99, cLum * 1.02, cLum * 0.96), gx);
  col = mix(col, vec3(cLum * 1.03, cLum * 1.01, cLum * 0.94), yx);

  // Luma-preserving cinematic film saturation (matching REF HSV_Sat ~54-62 / 21-24%)
  float blueFocal = smoothstep(0.07, 0.30, col.b - max(col.r, col.g) * 0.85);
  float effSat = clamp(uSaturation + blueFocal * 0.14 + focalEmissive * 0.14, 0.0, 1.02);
  float postLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(postLum), col, effSat);

  // Split-toning: luminous sage-charcoal shadows + warm creamy champagne highlights (#e6dec4)
  float toneLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 shadowTint = vec3(0.95, 1.01, 0.96);
  vec3 hiTint = vec3(1.06, 1.02, 0.92);
  col *= mix(shadowTint, hiTint, smoothstep(0.14, 0.74, toneLum));

  // Linear -> sRGB
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // Gentle filmic S-curve contrast + lifted dusty olive-slate shadow floor (matches REF ~65-68 mean)
  vec3 sCurve = col * col * (3.0 - 2.0 * col);
  col = mix(col, sCurve, 0.12);
  col = mix(vec3(0.135, 0.165, 0.148), col, 0.935);

  // Subtle 4x4 Ordered Bayer Dither in virtual pixel space
  if (uDitherStrength > 0.0001) {
    float b = bayer4x4(pxCoord);
    vec3 dithered = clamp(col + b * uDitherStrength, 0.0, 1.0);
    if (uColorLevels > 1.0) {
      vec3 quant = floor(dithered * uColorLevels + 0.5) / uColorLevels;
      col = mix(dithered, quant, uQuantizeMix);
    } else {
      col = dithered;
    }
  }

  // Gentle vignette framing the diorama slab
  vec2 q = vUv - 0.5;
  float vig = 1.0 - dot(q, q) * 0.16;
  col *= clamp(vig, 0.88, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

const SUNBEAM_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SUNBEAM_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;
varying vec2 vUv;

void main() {
  // Wide, ultra-soft atmospheric sun haze (no hard stripes!)
  float dx = (vUv.x - 0.5) * 2.0;
  float radial = exp(-dx * dx * 3.4);
  float edgeY = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
  float breathe = 0.92 + 0.08 * sin(uTime * 0.35 + vUv.y * 2.5);
  float alpha = radial * edgeY * breathe * uOpacity;
  gl_FragColor = vec4(uColor, alpha);
}
`;

export interface HangarLightingRig {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  sunbeamGroup: THREE.Group;
  sunbeamUniforms: { uTime: { value: number }; uOpacity: { value: number }; uColor: { value: THREE.Color } };
  setRelightAngle: (deg: number) => void;
}

export class PixelRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public virtualWidth = 324;
  public virtualHeight = 324;
  public pixelHeight = 324; // 0 = native
  public currentStyle: StyleId = 'ip-signature';

  private viewWidth = 720;
  private viewHeight = 720;
  private lowResRT!: THREE.WebGLRenderTarget;
  private bloomRT_A!: THREE.WebGLRenderTarget;
  private bloomRT_B!: THREE.WebGLRenderTarget;

  private readonly postScene: THREE.Scene;
  private readonly postCam: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly compositeMat: THREE.ShaderMaterial;
  private readonly postMesh: THREE.Mesh;

  private readonly _right = new THREE.Vector3();
  private readonly _up = new THREE.Vector3();
  private readonly _savedPos = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping; // ACES applied in composite pass after HDR bloom
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_BLUR_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 162, 1 / 162) },
        uDirection: { value: new THREE.Vector2(1, 0) },
        uExtract: { value: 1.0 },
        uThreshold: { value: STYLE_PRESETS['ip-signature'].bloomThreshold },
      },
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        tDepth: { value: null },
        tBloom: { value: null },
        uVirtualRes: { value: new THREE.Vector2(324, 324) },
        uPixelated: { value: 1.0 },
        uDitherStrength: { value: STYLE_PRESETS['ip-signature'].ditherStrength },
        uColorLevels: { value: STYLE_PRESETS['ip-signature'].colorLevels },
        uQuantizeMix: { value: STYLE_PRESETS['ip-signature'].quantizeMix },
        uBloomStrength: { value: STYLE_PRESETS['ip-signature'].bloomStrength },
        uEdgeStrength: { value: STYLE_PRESETS['ip-signature'].edgeStrength },
        uExposure: { value: STYLE_PRESETS['ip-signature'].exposure },
        uSaturation: { value: STYLE_PRESETS['ip-signature'].saturation },
        uCamNear: { value: 0.1 },
        uCamFar: { value: 80.0 },
      },
    });

    this.postMesh = new THREE.Mesh(this.quadGeo, this.compositeMat);
    this.postMesh.frustumCulled = false;
    this.postScene.add(this.postMesh);

    this.rebuildTargets(324, 324);
  }

  public setupEnvironmentAndLighting(scene: THREE.Scene): HangarLightingRig {
    // Luminous muted olive-sage industrial hangar backdrop & atmospheric haze
    scene.background = new THREE.Color('#2c352f');
    scene.fog = new THREE.Fog('#4d5a50', 18.0, 32.5);

    // Low-frequency stylized PMREM environment map (crisp metallic speculars on rails/nozzle/rifle without pixel sparkle)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#47534b');

    // Warm creamy champagne overhead sky lightcard aligned with diagonal sunbeam
    const sunCard = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#f8eed0').multiplyScalar(3.6), side: THREE.DoubleSide })
    );
    sunCard.position.set(8.5, 13.0, -4.2);
    sunCard.lookAt(0, 0, 0);
    envScene.add(sunCard);

    // Secondary soft warm bounce strip along upper-right so rail top flanges catch crisp champagne glints
    const railGlintCard = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 7),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#f0e7cc').multiplyScalar(2.9), side: THREE.DoubleSide })
    );
    railGlintCard.position.set(-4.0, 12.5, -5.5);
    railGlintCard.lookAt(0, 0, 0);
    envScene.add(railGlintCard);

    // Dusty olive-sage hangar surround card
    const coolCard = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#5c6c62').multiplyScalar(1.32), side: THREE.DoubleSide })
    );
    coolCard.position.set(-10, 4, 8);
    coolCard.lookAt(0, 0, 0);
    envScene.add(coolCard);

    // Soft mossy charcoal floor bounce
    const floorCard = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshBasicMaterial({ color: '#272f29', side: THREE.DoubleSide })
    );
    floorCard.position.set(0, -10, 0);
    floorCard.rotation.x = -Math.PI / 2;
    envScene.add(floorCard);

    const envRT = pmrem.fromScene(envScene, 0.045);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.88;
    pmrem.dispose();

    // 1. Key Diagonal Warm Creamy Champagne Sunbeam DirectionalLight
    const sunLight = new THREE.DirectionalLight('#f8eed0', 3.30);
    sunLight.position.set(6.5, 11.5, -3.2);
    sunLight.target.position.set(0.35, 0.8, 0.45);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.left = -6.8;
    sunLight.shadow.camera.right = 6.8;
    sunLight.shadow.camera.top = 6.8;
    sunLight.shadow.camera.bottom = -6.8;
    sunLight.shadow.camera.near = 2.0;
    sunLight.shadow.camera.far = 28.0;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.024;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // 2. Luminous Dusty Olive-Sage HemisphereLight (matches REF ambient brightness)
    const hemiLight = new THREE.HemisphereLight('#889a8e', '#3e483e', 1.58);
    scene.add(hemiLight);

    // 3. Soft Olive-Slate Fill Lights sculpting back-right wall, iron shed trusses & mech shadow side
    const rimLight = new THREE.DirectionalLight('#64766c', 0.58);
    rimLight.position.set(-7.5, 5.5, 6.0);
    scene.add(rimLight);

    const backWallFill = new THREE.DirectionalLight('#66776d', 0.48);
    backWallFill.position.set(4.5, 6.0, 9.5);
    scene.add(backWallFill);

    // 4. Subtle Wide Atmospheric Sunbeam Haze (soft single veil — zero hard stripes!)
    const sunbeamGroup = new THREE.Group();
    sunbeamGroup.position.set(0.72, 1.35, 0.55);

    const sunbeamUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.026 },
      uColor: { value: new THREE.Color('#ece5d0') },
    };

    const beamMat = new THREE.ShaderMaterial({
      vertexShader: SUNBEAM_VERT,
      fragmentShader: SUNBEAM_FRAG,
      uniforms: sunbeamUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const beamSpecs = [
      { w: 6.4, h: 10.5, offset: new THREE.Vector3(0.0, 2.5, 0.0), rotY: 0.78 },
      { w: 5.6, h: 9.8, offset: new THREE.Vector3(0.25, 2.3, -0.2), rotY: -0.78 },
    ];
    for (const s of beamSpecs) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), beamMat);
      m.position.copy(s.offset);
      m.rotation.y = s.rotY;
      m.renderOrder = 8;
      sunbeamGroup.add(m);
    }
    scene.add(sunbeamGroup);

    const baseTarget = new THREE.Vector3(0.35, 0.8, 0.45);
    const defaultDelta = new THREE.Vector3(6.5, 11.5, -3.2).sub(baseTarget);
    const horizRadius = Math.hypot(defaultDelta.x, defaultDelta.z);
    const baseAzimuthRad = Math.atan2(defaultDelta.z, defaultDelta.x);
    const defaultUiDeg = 28; // Maps UI 28 deg to exact reference (+6.5, +11.5, -3.2)

    const orientSunbeam = () => {
      const dir = new THREE.Vector3().subVectors(sunLight.position, sunLight.target.position).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      sunbeamGroup.quaternion.copy(quat);
    };

    const setRelightAngle = (deg: number) => {
      const deltaRad = ((deg - defaultUiDeg) * Math.PI) / 180;
      const ang = baseAzimuthRad + deltaRad;
      sunLight.position.set(
        baseTarget.x + Math.cos(ang) * horizRadius,
        11.5,
        baseTarget.z + Math.sin(ang) * horizRadius
      );
      sunLight.shadow.camera.updateProjectionMatrix();
      orientSunbeam();
    };

    orientSunbeam();

    return {
      sunLight,
      hemiLight,
      rimLight,
      sunbeamGroup,
      sunbeamUniforms,
      setRelightAngle,
    };
  }

  public setStyle(style: StyleId, updatePixelHeight = true): void {
    this.currentStyle = style;
    const cfg = STYLE_PRESETS[style];
    this.compositeMat.uniforms.uDitherStrength.value = cfg.ditherStrength;
    this.compositeMat.uniforms.uColorLevels.value = cfg.colorLevels;
    this.compositeMat.uniforms.uQuantizeMix.value = cfg.quantizeMix;
    this.compositeMat.uniforms.uBloomStrength.value = cfg.bloomStrength;
    this.compositeMat.uniforms.uEdgeStrength.value = cfg.edgeStrength;
    this.compositeMat.uniforms.uExposure.value = cfg.exposure;
    this.compositeMat.uniforms.uSaturation.value = cfg.saturation;
    this.blurMat.uniforms.uThreshold.value = cfg.bloomThreshold;

    if (updatePixelHeight) {
      this.setPixelHeight(cfg.defaultPixelHeight);
    }
  }

  public setPixelHeight(h: number): void {
    this.pixelHeight = Math.max(0, Math.round(h));
    this.updateSize(this.viewWidth, this.viewHeight);
  }

  public updateSize(viewW: number, viewH: number): void {
    this.viewWidth = Math.max(1, Math.round(viewW));
    this.viewHeight = Math.max(1, Math.round(viewH));

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.viewWidth, this.viewHeight, false);

    let vW: number;
    let vH: number;
    if (this.pixelHeight > 0) {
      vH = this.pixelHeight;
      vW = Math.max(64, Math.round(vH * (this.viewWidth / this.viewHeight)));
      this.compositeMat.uniforms.uPixelated.value = 1.0;
    } else {
      vW = Math.max(64, Math.round(this.viewWidth * dpr));
      vH = Math.max(64, Math.round(this.viewHeight * dpr));
      this.compositeMat.uniforms.uPixelated.value = 0.0;
    }

    if (vW !== this.virtualWidth || vH !== this.virtualHeight || !this.lowResRT) {
      this.rebuildTargets(vW, vH);
    }
  }

  private rebuildTargets(vW: number, vH: number): void {
    this.virtualWidth = vW;
    this.virtualHeight = vH;

    if (this.lowResRT) {
      this.lowResRT.depthTexture?.dispose();
      this.lowResRT.dispose();
    }
    if (this.bloomRT_A) this.bloomRT_A.dispose();
    if (this.bloomRT_B) this.bloomRT_B.dispose();

    const depthTex = new THREE.DepthTexture(vW, vH);
    depthTex.type = THREE.UnsignedIntType;
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;

    this.lowResRT = new THREE.WebGLRenderTarget(vW, vH, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      depthTexture: depthTex,
      samples: 0,
    });

    const bW = Math.max(32, Math.round(vW * 0.5));
    const bH = Math.max(32, Math.round(vH * 0.5));
    const bloomOpts: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      samples: 0,
    };
    this.bloomRT_A = new THREE.WebGLRenderTarget(bW, bH, bloomOpts);
    this.bloomRT_B = new THREE.WebGLRenderTarget(bW, bH, bloomOpts);

    this.blurMat.uniforms.uTexelSize.value.set(1 / bW, 1 / bH);
    this.compositeMat.uniforms.uVirtualRes.value.set(vW, vH);
    this.compositeMat.uniforms.tScene.value = this.lowResRT.texture;
    this.compositeMat.uniforms.tDepth.value = depthTex;
    this.compositeMat.uniforms.tBloom.value = this.bloomRT_B.texture;
  }

  public render(scene: THREE.Scene, camera: THREE.OrthographicCamera, enableTexelSnap = true): void {
    this.compositeMat.uniforms.uCamNear.value = camera.near;
    this.compositeMat.uniforms.uCamFar.value = camera.far;

    // Anti-shimmer orthographic texel snapping
    let snapped = false;
    if (enableTexelSnap && this.pixelHeight > 0) {
      camera.updateMatrixWorld();
      this._savedPos.copy(camera.position);
      this._right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      this._up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

      const worldUnitsPerPixel = (camera.top - camera.bottom) / (camera.zoom * this.virtualHeight);
      if (worldUnitsPerPixel > 1e-5) {
        const projX = this._savedPos.dot(this._right);
        const projY = this._savedPos.dot(this._up);
        const snapDX = Math.round(projX / worldUnitsPerPixel) * worldUnitsPerPixel - projX;
        const snapDY = Math.round(projY / worldUnitsPerPixel) * worldUnitsPerPixel - projY;
        camera.position.addScaledVector(this._right, snapDX).addScaledVector(this._up, snapDY);
        camera.updateMatrixWorld();
        snapped = true;
      }
    }

    // Pass 1: Render 3D scene into low-res non-AA HalfFloat FBO
    this.renderer.setRenderTarget(this.lowResRT);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    if (snapped) {
      camera.position.copy(this._savedPos);
      camera.updateMatrixWorld();
    }

    // Pass 2a: Extract HDR brights + horizontal Gaussian blur
    this.postMesh.material = this.blurMat;
    this.blurMat.uniforms.tInput.value = this.lowResRT.texture;
    this.blurMat.uniforms.uExtract.value = 1.0;
    this.blurMat.uniforms.uDirection.value.set(1, 0);
    this.renderer.setRenderTarget(this.bloomRT_A);
    this.renderer.render(this.postScene, this.postCam);

    // Pass 2b: Vertical Gaussian blur
    this.blurMat.uniforms.tInput.value = this.bloomRT_A.texture;
    this.blurMat.uniforms.uExtract.value = 0.0;
    this.blurMat.uniforms.uDirection.value.set(0, 1);
    this.renderer.setRenderTarget(this.bloomRT_B);
    this.renderer.render(this.postScene, this.postCam);

    // Pass 3: Final NearestFilter Upscale + Selective Bloom + ACES + 4x4 Bayer Dither -> Canvas
    this.postMesh.material = this.compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}
