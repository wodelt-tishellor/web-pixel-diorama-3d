import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { referenceFrame, rigidBatch, paletteMaterial, createPasses } from './MeshNpr.mjs';

const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({ canvas, antialias:false });
const scene = new T.Scene();
scene.background = new T.Color(0x152324);
const reference = {
  width:720, height:720, origin:[360,478], rise:.425, fall:.39, pixelsPerUnit:77
};
const { camera, target, at } = referenceFrame(reference);
const controls = new OrbitControls(camera,canvas);
controls.target.copy(target);
controls.maxPolarAngle = Math.PI*.48;
controls.minZoom = .65;
controls.maxZoom = 4;
controls.update();
controls.saveState();
const material = paletteMaterial(), u = material.uniforms;
const passes = createPasses(renderer);
const steel = [0x485a57,0x263536,0x818374];
const dark = [0x263534,0x172323,0x434e49];
const cream = [0xccc5a1,0x797663,0xebe6c4];
const oxide = [0xa04426,0x6b3527,0xcc6d36];
const enamel = [0x36716d,0x274b4c,0x659181];
const brass = [0xb88746,0x77552d,0xe9c277];
const timber = [0x594535,0x382d26,0x725a41];
const base=[], arm=[];
function part(list,name,geometry,[front,side,top],wear=.33,emission=0) {
  list.push({name,geometry,front,side,top,wear,emission});
}
function box(name,p,size,colors,r=0,list=base) {
  const g = r ? new RoundedBoxGeometry(...size,2,r) : new T.BoxGeometry(...size);
  part(list,name,g.translate(...p),colors);
}
function disc(name,p,r,length,colors,emission=0,list=base) {
  const g=new T.CylinderGeometry(r,r,length,24).rotateX(Math.PI/2).translate(...p);
  part(list,name,g,colors,.22,emission);
}
function wire(points,r,colors) {
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  part(base,'conduit',new T.TubeGeometry(path,32,r,7),colors);
}
let seed=342;
function rand() {
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  return seed/4294967296;
}

// Ballast, timber ties, two profiled rails.
box('foundation',[0,-.31,0],[6.5,.6,4.35],dark,.07);
box('ballast',[0,-.075,0],[6.52,.15,4.37],[0x655e4f,0x46483b,0x67684f],.03);
for(let i=-6;i<=6;i++) {
  const x=i*.49;
  box('tie',[x,.045,1.24],[.23,.13,1.74],timber,.018);
  for(const z of [.67,1.81]) {
    box('plate',[x,.12,z],[.22,.029,.28],dark);
    for(const dz of [-.1,.1]) box('bolt',[x,.15,z+dz],[.06,.06,.05],steel);
  }
}
for(const z of [.67,1.81]) {
  box('web',[0,.205,z],[6.5,.15,.06],timber);
  box('rail head',[0,.275,z],[6.5,.065,.105],steel,.014);
}
for(let i=0;i<580;i++) {
  const x=rand()*6.36-3.18,z=rand()*4.22-2.11;
  if(z>.32 && Math.abs(x/.49-Math.round(x/.49))<.29) continue;
  const g=new T.DodecahedronGeometry(.025+rand()*.069)
    .scale(1,.63,1).rotateY(rand()*3).translate(x,0,z);
  part(base,'stone',g,rand()<.5?dark:steel);
}

// The foot of the signal is defined by an image landmark.
const mast=at(272,478);
const X=mast.x, Z=mast.z;
box('foot',[X,.2,Z],[1.25,.4,1.16],steel,.055);
box('shoe',[X,.49,Z],[.75,.2,.68],dark,.025);
box('post',[X,2.37,Z],[.36,3.63,.34],cream,.028);
for(const y of [.77,1.41,2.05,2.69,3.33]) box('band',[X,y,Z],[.38,.32,.36],dark,.018);
for(const x of [X-.46,X-.18]) box('ladder',[x,2,Z-.24],[.045,4,.05],steel);
for(let i=0;i<15;i++) box('rung',[X-.32,.27+i*.25,Z-.24],[.36,.038,.052],steel);
box('housing',[X,3.64,Z+.17],[1.06,1.86,.69],enamel,.125);
box('face',[X,3.64,Z+.52],[.88,1.67,.12],dark,.055);
box('visor',[X,4.52,Z+.41],[1.21,.108,1.08],steel,.044);
for(const y of [3.28,4.03]) {
  disc('rim',[X,y,Z+.615],.347,.13,steel);
  disc('seal',[X,y,Z+.69],.297,.041,dark);
  disc('lens',[X,y,Z+.735],.241,.068,y>3.5?brass:enamel,y>3.5?1.7:0);
  box('shade',[X,y+.315,Z+.79],[.74,.047,.49],steel,.019);
}
u.lampCenter.value.set(X,4.03,Z+.9);
u.sunCenter.value.set(1.64,.48,.22);
u.sunRadius.value.set(2.7,4.1,1.56);

// The rotating semaphore stays in its own local frame. The axle reaches the post.
box('blade',[1.29,0,0],[2.67,.38,.11],oxide,.035,arm);
for(const x of [2.08,2.45]) box('stripe',[x,0,0],[.19,.385,.119],cream,0,arm);
disc('pivot',[0,0,0],.23,.24,brass,0,arm);
disc('axle',[X,3.41,Z-.31],.12,.65,dark);

// Weathered relay, recessed vents and number plate.
box('pad',[1.55,.105,-.82],[1.62,.21,1.27],steel,.025);
box('relay',[1.55,1.1,-.82],[1.28,1.8,.91],enamel,.07);
box('roof',[1.55,2.03,-.82],[1.43,.115,1.03],cream,.024);
base.at(-1).lightMask=.16; // Limit the bright patch on the pale roof.
box('access',[1.55,1.07,-.351],[1.1,1.55,.064],cream,.037);
for(let i=0;i<7;i++) box('vent',[1.55,.55+i*.077,-.307],[.79,.033,.05],dark);
box('id plate',[1.55,1.44,-.3],[.88,.6,.04],dark);
for(const [i,row] of ['1110111','1010001','1010010','1010010','1110010'].entries()) {
  for(let j=0;j<row.length;j++) if(row[j]==='1')
    box('type',[1.55+(j-3)*.083,1.44+(2-i)*.083,-.268],[.084,.084,.032],cream);
}
for(const y of [.6,1.53]) box('hinge',[1.025,y,-.32],[.074,.17,.09],brass);
for(let i=0;i<3;i++) wire([[X,2.38+i*.22,Z],[X+.41,1.69+i*.21,Z-.15],
  [X+.99,.9+i*.13,-.78],[.87,1.05+i*.16,-.84],[1.02,1.34+i*.17,-.89]],.032,i?dark:timber);

// Each blade has a fixed root, a bent middle, and a mobile tip.
for(const colors of [[0x7e8749,0x424d2e,0xbbb471],[0xb5a761,0x686033,0xe8c583],enamel]) {
  const points=[],indices=[],flex=[];
  for(let i=0;i<840;i++) {
    const x=rand()*6.36-3.18, z=rand()*2.35-2.1;
    if((Math.abs(x-X)<.69 && Math.abs(z-Z)<.63) ||
       (Math.abs(x-1.55)<.86 && Math.abs(z+.82)<.69)) continue;
    const h=(.16+rand()*.51)*(.75+.31*Math.cos(3*x+z));
    const w=.006+rand()*.014, bend=h*(rand()-.32)*.65, i0=flex.length;
    points.push(x-w,0,z, x+w,0,z, x+.29*bend-w,h*.55,z+.04,
      x+.29*bend+w,h*.55,z+.04, x+bend,h,z+.119);
    indices.push(i0,i0+1,i0+2, i0+2,i0+1,i0+3, i0+2,i0+3,i0+4);
    flex.push(0,0,h*.05,h*.05,h*.205);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  part(base,'grass',g,colors,.13);
  base.at(-1).flex=flex;
}

const stand=rigidBatch(material,base), lever=rigidBatch(material,arm);
lever.position.set(X,3.41,Z-.57);
scene.add(stand,lever);
for (const list of [base,arm]) {
  for (const p of list) p.geometry.dispose();
  list.length=0;
}

let playing=!new URLSearchParams(location.search).has('pause') &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches;
let t=0, last=0, fx=1, loop;
function renderAt(seconds) {
  t=((seconds%8)+8)%8;
  const phase=t*Math.PI/4;
  u.phase.value=phase;
  u.power.value=.08+.92*T.MathUtils.smoothstep(Math.sin(phase),-.16,.16);
  lever.rotation.z=.03+.46*T.MathUtils.smoothstep(Math.sin(phase-.35),-.55,.55);
  passes.render(scene,camera,fx);
}
function samplePose() {
  const tip = lever.localToWorld(new T.Vector3(2.625,0,0)).project(camera);
  return { lamp:u.power.value, tipU:(tip.x+1)*reference.width/2, tipV:(1-tip.y)*reference.height/2 };
}
function resize() {
  const {width,height}=reference;
  const fit=Math.min(document.documentElement.clientWidth/width,document.body.clientHeight/height);
  canvas.style.width=width*fit+'px';
  canvas.style.height=height*fit+'px';
  const scale=Math.min(fit*devicePixelRatio,1280/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
  renderer.setSize(w,h,false);
  passes.resize(w,h);
  renderAt(t);
}
function tick(now) {
  if(playing && last) renderAt(t+(now-last)/1000);
  last=now;
  loop=requestAnimationFrame(tick);
}
window.__REC__={ready:false,renderAt,samplePose};
controls.addEventListener('change',()=>renderAt(t));
canvas.ondblclick=()=>controls.reset();
window.addEventListener('keydown',e=>{
  if(e.code==='Space'){ e.preventDefault(); playing=!playing; }
  if(e.code==='KeyP'){ fx=1-fx; renderAt(t); }
});
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{last=0;});
window.addEventListener('pagehide',e=>{
  if(e.persisted) return;
  cancelAnimationFrame(loop);
  controls.dispose();
  stand.geometry.dispose();
  lever.geometry.dispose();
  material.dispose();
  passes.dispose();
  renderer.dispose();
});
resize();
window.__REC__.ready=true;
loop=requestAnimationFrame(tick);
