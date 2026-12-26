import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Reference pixels have their origin at top left. +X rises right, +Z falls right.
export function referenceFrame({ width, height, origin, rise, fall, pixelsPerUnit = 1 }) {
  const [u0, v0] = origin;
  if (![width, height, rise, fall, pixelsPerUnit].every(x => Number.isFinite(x) && x > 0)
      || !Number.isFinite(u0 + v0) || rise * fall >= 1) {
    throw new RangeError('Check pixel scale, origin and the two orthogonal ground slopes');
  }
  const yaw = Math.atan(Math.sqrt(rise / fall));
  const elevation = Math.asin(Math.sqrt(rise * fall));
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const d = Math.sin(elevation), h = Math.cos(elevation);
  const at = (u, v, y = 0) => {
    const a = (u - u0) / pixelsPerUnit;
    const b = ((v - v0) / pixelsPerUnit + y * h) / d;
    return new T.Vector3(c * a - s * b, y, s * a + c * b);
  };
  const halfW = width / (2 * pixelsPerUnit), halfH = height / (2 * pixelsPerUnit);
  const target = at(width / 2, height / 2);
  const distance = 6 * Math.max(halfW, halfH);
  const camera = new T.OrthographicCamera(-halfW, halfW, halfH, -halfH, distance / 1000, distance * 2);
  camera.position.set(-s * h, d, c * h).multiplyScalar(distance).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return { at, camera, target, yaw, elevation };
}

// Each source geometry is in joint-local coordinates. Sources remain caller-owned.
// flex, when provided, is an array of tip displacement amplitudes, one per vertex.
export function rigidBatch(material, parts) {
  if (!parts.length) throw new Error('A rigid batch needs at least one part');
  const ranges = [];
  let start = 0;
  const geometries = parts.map(({ name, geometry, front, side, top, wear = 0.2, emission = 0, flex, lightMask = 1 }) => {
    const count = geometry.attributes.position.count;
    if (flex && flex.length !== count) throw new Error('Invalid flex count for ' + name);
    const g = new T.BufferGeometry();
    g.setAttribute('position', geometry.attributes.position);
    g.setAttribute('normal', geometry.attributes.normal);
    g.setIndex(geometry.index ?? Array.from({ length: count }, (_, i) => i));
    for (const [key, value] of Object.entries({ front, side, top })) {
      const color = new T.Color(value); // sRGB hex -> linear
      const data = new Float32Array(count * 3);
      for (let i = 0; i < count; ++i) color.toArray(data, 3 * i);
      g.setAttribute(key, new T.BufferAttribute(data, 3));
    }
    const data = new Float32Array(count * 4);
    for (let i = 0; i < count; ++i) data.set([wear, emission, flex?.[i] ?? 0, lightMask], 4 * i);
    g.setAttribute('finish', new T.BufferAttribute(data, 4));
    ranges.push({ name, start, count: g.index.count });
    start += g.index.count;
    return g;
  });
  const geometry = mergeGeometries(geometries);
  if (!geometry) throw new Error('Incompatible position or normal attributes');
  const mesh = new T.Mesh(geometry, material);
  mesh.userData.indexRanges = ranges;
  return mesh;
}

export function paletteMaterial() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      phase: { value: 0 },
      sunCenter: { value: new T.Vector3(1, 0, 1) },
      sunRadius: { value: new T.Vector3(3, 4, 2) },
      sunTint: { value: new T.Vector3(1.65, 1.32, 0.76) },
      lampCenter: { value: new T.Vector3() },
      lampRadius: { value: 0.85 },
      lampTint: { value: new T.Color(0xffab45) },
      power: { value: 0 }
    },
    vertexShader: `
      attribute vec3 front, side, top;
      attribute vec4 finish;
      varying vec3 vPaint, vRest, vWorld, vNormalW;
      varying vec3 vFinish;
      uniform float phase;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        vec3 n = normalize((normalMatrix * normal) * mat3(viewMatrix));
        vec3 w = n*n;
        vPaint = w.x*side + w.y*top + w.z*front;
        if (n.y < 0.) vPaint *= 1. - 0.66*w.y;
        float wave = sin(phase*3. + p.x*1.8 + p.z) + .4*sin(phase*5. - p.z*4.);
        p.xz += finish.z * wave * vec2(1., .35);
        vRest = position;
        vWorld = p.xyz;
        vNormalW = n;
        vFinish = finish.xyw;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 sunCenter, sunRadius, sunTint, lampCenter, lampTint;
      uniform float lampRadius, power;
      varying vec3 vPaint, vRest, vWorld, vNormalW;
      varying vec3 vFinish;
      float hash(vec3 p) {
        p = fract(p * .1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float field(vec3 p) { return exp(-dot(p,p)); }
      void main() {
        vec3 n = normalize(vNormalW);
        float grain = hash(floor(vRest*82.));
        float rust = hash(floor(vRest*15.));
        float wear = vFinish.x;
        vec3 base = vPaint * (1. + wear * (grain + .65*rust - .825));
        base = mix(base, vec3(.156,.056,.021), wear*smoothstep(1.45,1.85,grain+rust));
        vec3 d = lampCenter - vWorld;
        float key = field((vWorld - sunCenter) / max(sunRadius, vec3(.001)));
        float facing = max(0., dot(n,normalize(vec3(.28,.83,.63))));
        vec3 color = base * (1. + sunTint * key * vFinish.z * (.24 + facing));
        float spill = field(d / max(lampRadius, .001)) * (.26 + max(0.,dot(n,d)/max(length(d),.001)));
        color += lampTint * power * (spill*.48*vFinish.z + vFinish.y);
        gl_FragColor = vec4(color,1.);
      }`
  });
}

const fullscreen = `varying vec2 uv0;
void main() { uv0=uv; gl_Position=vec4(position.xy,0.,1.); }`;

const blur = `
  varying vec2 uv0;
  uniform sampler2D img;
  uniform vec2 axis;
  uniform bool extract;
  void main() {
    vec3 sum = vec3(0.);
    for(int i=-4;i<=4;i++) {
      float f = float(i);
      vec3 c = texture2D(img, uv0 + f*axis).rgb;
      if(extract) c=max(c-.66,vec3(0.));
      sum+=c*exp(-.20*f*f);
    }
    gl_FragColor=vec4(sum*.253,1.);
  }`;

const grade = `
  varying vec2 uv0;
  uniform sampler2D img, depthMap, glow;
  uniform vec2 texel;
  uniform float depthScale, worldPixel, strength;
  void main() {
    vec2 dx=vec2(texel.x,0.)*.52, dy=vec2(0.,texel.y)*.52;
    vec3 c=.25*(texture2D(img,uv0+dx+dy).rgb + texture2D(img,uv0+dx-dy).rgb
               +texture2D(img,uv0-dx+dy).rgb + texture2D(img,uv0-dx-dy).rgb);
    float z=texture2D(depthMap,uv0).r;
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    float occ=0.;
    for(int i=0;i<12;i++) {
      float a=2.4*float(i)+noise*2.;
      float r=1.5+.92*float(i);
      vec2 off=texel*vec2(cos(a),sin(a))*r;
      float dz=(z-texture2D(depthMap,uv0+off).r)*depthScale/worldPixel;
      occ+=smoothstep(r*.7,r*.7+2.,dz)*(1.-smoothstep(12.,34.,dz));
    }
    vec3 lit=c*(1.-.037*occ)+.39*texture2D(glow,uv0).rgb;
    float l=dot(lit,vec3(.2126,.7152,.0722));
    lit=mix(vec3(l),lit,.88) + vec3(.002,.004,.004);
    gl_FragColor=vec4(mix(c,lit,strength),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=noise*.026*strength;
  }`;

// One instance per renderer. Call resize with output buffer pixels, after DPR.
export function createPasses(renderer) {
  const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
  const color = new T.WebGLRenderTarget(1,1,{ type, depthTexture: new T.DepthTexture(1,1) });
  const a = new T.WebGLRenderTarget(1,1,{ type, depthBuffer:false });
  const b = a.clone();
  const plane = new T.PlaneGeometry(2,2);
  const camera = new T.OrthographicCamera(-1,1,1,-1,0,2);
  const pass = (fragmentShader, values) => new T.ShaderMaterial({
    vertexShader:fullscreen, fragmentShader, depthTest:false, depthWrite:false,
    uniforms:Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]))
  });
  const blurMat = pass(blur,{ img:null, axis:new T.Vector2(), extract:true });
  const gradeMat = pass(grade,{ img:color.texture, depthMap:color.depthTexture, glow:b.texture,
    texel:new T.Vector2(), depthScale:1, worldPixel:1, strength:1 });
  const quad = new T.Mesh(plane,blurMat);
  quad.frustumCulled=false;
  return {
    resize(width,height,scale=1.32) {
      const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
      color.setSize(w,h);
      a.setSize(Math.ceil(w/3),Math.ceil(h/3));
      b.setSize(a.width,a.height);
      gradeMat.uniforms.texel.value.set(1/w,1/h);
    },
    render(scene,view,strength=1) {
      if (!view.isOrthographicCamera) throw new TypeError('Depth pass needs an orthographic camera');
      const dest=renderer.getRenderTarget();
      const u=gradeMat.uniforms, f=blurMat.uniforms;
      u.depthScale.value=view.far-view.near;
      u.worldPixel.value=(view.top-view.bottom)/(view.zoom*color.height);
      u.strength.value=strength;
      renderer.setRenderTarget(color);
      renderer.render(scene,view);
      quad.material=blurMat;
      f.img.value=color.texture;
      f.axis.value.set(1/a.width,0);
      f.extract.value=true;
      renderer.setRenderTarget(a);
      renderer.render(quad,camera);
      f.img.value=a.texture;
      f.axis.value.set(0,1/b.height);
      f.extract.value=false;
      renderer.setRenderTarget(b);
      renderer.render(quad,camera);
      renderer.setRenderTarget(dest);
      quad.material=gradeMat;
      renderer.render(quad,camera);
    },
    dispose() {
      for(const item of [color,a,b,plane,blurMat,gradeMat]) item.dispose();
    }
  };
}
