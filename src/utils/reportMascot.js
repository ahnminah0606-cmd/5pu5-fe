import * as THREE from 'three';
import { createVaultMascot } from './vaultMascot.js';

function santaHat() {
  const hat = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({color:0xb51f30,roughness:.92});
  const fur = new THREE.MeshStandardMaterial({color:0xfffcf4,roughness:1});
  const rings=24, sides=36, vertices=[], indices=[];
  // A tapered, bending cloth surface: the cap tip droops to the right.
  for(let ring=0;ring<=rings;ring++) {
    const t=ring/rings, radius=.235*Math.pow(1-t,.85)+.002;
    const x=.22*t*t, y=.59+.37*t-.15*t*t*t;
    for(let side=0;side<=sides;side++) {
      const angle=side/sides*Math.PI*2;
      const fold=1+.025*Math.sin(angle*5+t*4)*Math.sin(t*Math.PI);
      vertices.push(x+Math.cos(angle)*radius*fold,y,Math.sin(angle)*radius*.72*fold);
      if(ring<rings && side<sides) {
        const a=ring*(sides+1)+side, b=a+sides+1;
        indices.push(a,b,a+1,b,b+1,a+1);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const cap=new THREE.Mesh(geometry,cloth);hat.add(cap);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.235,.039,12,48),fur);
  rim.rotation.x=Math.PI/2;rim.scale.set(1,.72,1);rim.position.y=.59;hat.add(rim);
  const pom=new THREE.Mesh(new THREE.SphereGeometry(.049,20,16),fur);
  pom.position.set(.22,.80,0);hat.add(pom);
  return hat;
}

export function createReportMascot(canvas,onError) {
  let renderer,frame,disposed=false,visible=true,printing=false,last=0,time=0,width=0,height=0;
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(0,1,1,0,.1,2000);camera.position.z=1000;
  const mascot=createVaultMascot({frontFeet:true});mascot.root.add(santaHat());scene.add(mascot.root);
  scene.add(new THREE.HemisphereLight(0xe6efff,0x4b546a,2.3));
  const key=new THREE.DirectionalLight(0xfff6e8,3.8);key.position.set(-300,500,700);scene.add(key);
  const rim=new THREE.DirectionalLight(0xa9c7ff,2);rim.position.set(500,250,-200);scene.add(rim);
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=128;shadowCanvas.height=64;
  const ctx=shadowCanvas.getContext('2d');
  if(ctx){const g=ctx.createRadialGradient(64,32,0,64,32,60);g.addColorStop(0,'rgba(0,0,0,.22)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,64);}
  const shadowMap=new THREE.CanvasTexture(shadowCanvas);
  const shadow=new THREE.Sprite(new THREE.SpriteMaterial({map:shadowMap,transparent:true,depthWrite:false}));shadow.scale.set(115,23,1);scene.add(shadow);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let resizeObserver,intersectionObserver;
  function dispose(){
    if(disposed)return;disposed=true;cancelAnimationFrame(frame);
    resizeObserver?.disconnect();intersectionObserver?.disconnect();
    document.removeEventListener('visibilitychange',schedule);
    window.removeEventListener('beforeprint',beforePrint);window.removeEventListener('afterprint',afterPrint);
    motion.removeEventListener('change',schedule);canvas.removeEventListener('webglcontextlost',fail);
    const geometries=new Set(),materials=new Set();
    scene.traverse(object=>{if(object.geometry)geometries.add(object.geometry);if(object.material)materials.add(object.material);});
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());shadowMap.dispose();renderer?.dispose();
  }
  function fail(){dispose();onError();}
  function draw(now){
    if(disposed)return;
    const dt=last?Math.min((now-last)/1000,.05):0;last=now;
    if(!motion.matches)time+=dt;
    const range=Math.max(1,width-160),distance=(time*52+range*.22)%(range*2);
    const forward=distance<range, x=80+(forward?distance:range*2-distance);
    mascot.pose(time,motion.matches?0:1);
    mascot.root.scale.setScalar(152);mascot.root.position.set(x,4,0);
    mascot.root.rotation.y=0;
    shadow.position.set(x,4,-100);renderer.render(scene,camera);
    if(!motion.matches && visible && !document.hidden && !printing)frame=requestAnimationFrame(draw);
  }
  function schedule(){
    cancelAnimationFrame(frame);last=0;
    if(!disposed && visible && !document.hidden && !printing)frame=requestAnimationFrame(draw);
  }
  function beforePrint(){printing=true;cancelAnimationFrame(frame);}
  function afterPrint(){printing=false;schedule();}
  try{
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
    resizeObserver=new ResizeObserver(()=>{
      if(disposed)return;
      const rect=canvas.getBoundingClientRect();width=Math.max(1,rect.width);height=Math.max(1,rect.height);
      renderer.setSize(width,height,false);camera.right=width;camera.top=height;camera.updateProjectionMatrix();schedule();
    });resizeObserver.observe(canvas);
    intersectionObserver=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;schedule();});intersectionObserver.observe(canvas);
    document.addEventListener('visibilitychange',schedule);motion.addEventListener('change',schedule);
    window.addEventListener('beforeprint',beforePrint);window.addEventListener('afterprint',afterPrint);
    canvas.addEventListener('webglcontextlost',fail);schedule();
  }catch{fail();}
  return dispose;
}
