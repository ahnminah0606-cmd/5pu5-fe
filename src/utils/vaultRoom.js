import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

import { createVaultMascot } from './vaultMascot.js';

export function createVaultRoom(canvas, {onReady,onHunt,onCatch,onError}) {
  let disposed=false, frame=0, last=0, elapsed=0, progress=0, loaded=false;
  let pointerX=0,pointerY=0,aimX=0,aimY=0,scrollEnergy=0;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#020305');
  scene.fog=new THREE.FogExp2('#000000',.105);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.35;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const mascot = createVaultMascot();
  scene.add(mascot.root);
  let huntTime = 0, hunting = false, caught = false, keyboardAim = false;
  const raycaster = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const beamDirection = new THREE.Vector3();
  const targetDirection = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const camera=new THREE.PerspectiveCamera(47,1,.08,75);
  camera.position.set(0,1.64,-5.7);
  const pmrem=new THREE.PMREMGenerator(renderer);
  const environment=new RoomEnvironment();
  const environmentMap=pmrem.fromScene(environment,.03);
  scene.environment=environmentMap.texture;
  scene.environmentIntensity=.065;
  environment.dispose();pmrem.dispose();
  scene.add(new THREE.HemisphereLight('#7290b5','#07090c',.13));
  const textures=[],materials=[],geometries=[];
  function material(options){const m=new THREE.MeshStandardMaterial(options);materials.push(m);return m;}
  function geometry(g){geometries.push(g);return g;}
  const metal=material({color:0x1d2530,metalness:.78,roughness:.38});
  const rubber=material({color:0x080b0e,roughness:.9});
  const wall=material({color:0x131923,metalness:.2,roughness:.8});
  const floorTexture=document.createElement('canvas');
  floorTexture.width=floorTexture.height=256;
  const ctx=floorTexture.getContext('2d');
  let seed=51;
  function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
  const image=ctx.createImageData(256,256);
  for(let i=0;i<image.data.length;i+=4){
    const value=102+Math.floor(random()*14);
    image.data.set([value,value+3,value+6,255],i);
  }
  ctx.putImageData(image,0,0);
  ctx.strokeStyle='#303b44';ctx.lineWidth=1;ctx.strokeRect(.5,.5,255,255);
  const tileMap=new THREE.CanvasTexture(floorTexture);
  tileMap.colorSpace=THREE.SRGBColorSpace;tileMap.wrapS=tileMap.wrapT=THREE.RepeatWrapping;
  tileMap.repeat.set(10,65);tileMap.anisotropy=renderer.capabilities.getMaxAnisotropy();
  textures.push(tileMap);
  const floorMaterial=material({map:tileMap,color:0x88929b,metalness:.26,roughness:.32});
  const floor=new THREE.Mesh(geometry(new THREE.PlaneGeometry(6,39)),floorMaterial);
  floor.rotation.x=-Math.PI/2;floor.position.set(0,-.002,-11.3);floor.receiveShadow=true;scene.add(floor);
  const boxGeometry=geometry(new THREE.BoxGeometry(1,1,1));
  function box(x,y,z,w,h,d,mat=metal){
    const mesh=new THREE.Mesh(boxGeometry,mat);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.receiveShadow=true;mesh.castShadow=true;
    scene.add(mesh);return mesh;
  }
  box(0,2.84,-12,6,.10,40,wall);
  box(-2.95,1.4,-12,.1,2.8,40,wall);box(2.95,1.4,-12,.1,2.8,40,wall);
  // Raised floor access handles, tray rungs and expansion strips.
  const fittingGeometry=geometry(new THREE.BoxGeometry(.045,.003,.008));
  const handles=new THREE.InstancedMesh(fittingGeometry,metal,90);
  const matrix=new THREE.Matrix4();
  for(let i=0;i<90;i++){matrix.makeTranslation(((i%3)-1)*.60,.001,3-Math.floor(i/3)*.6);handles.setMatrixAt(i,matrix);}
  handles.receiveShadow=true;scene.add(handles);
  const rungGeometry=geometry(new THREE.BoxGeometry(.48,.028,.034));
  const rungs=new THREE.InstancedMesh(rungGeometry,metal,144);
  for(let i=0;i<144;i++){matrix.makeTranslation(i%2===0?-1.55:1.55,2.56,5-Math.floor(i/2)*.46);rungs.setMatrixAt(i,matrix);}
  scene.add(rungs);
  for(const side of [-1,1]){
    box(side*1.79,2.55,-10,.025,.08,34);box(side*1.30,2.55,-10,.025,.08,34);
    // Bundled service lines curve continuously over the access aisle.
    for(let k=0;k<4;k++){
      const path=new THREE.CatmullRomCurve3([
        new THREE.Vector3(side*(1.38+k*.035),2.61,6),
        new THREE.Vector3(side*(1.39+k*.035),2.615,-5),
        new THREE.Vector3(side*(1.38+k*.035),2.61,-16),
        new THREE.Vector3(side*1.9,2.48,-25)
      ]);
      const cable=new THREE.Mesh(geometry(new THREE.TubeGeometry(path,48,.009,5,false)),rubber);scene.add(cable);
    }
  }
  const practicalMaterial=material({color:0xb8c9d9,emissive:0x819bb9,emissiveIntensity:.38,roughness:.4});
  for(const z of [2,-3,-8]){
    box(0,2.765,z,.72,.025,.10,metal);
    box(0,2.747,z,.62,.008,.055,practicalMaterial);
    const light=new THREE.PointLight(0x7896bb,1.1,7,2);
    light.position.set(0,2.57,z);scene.add(light);
  }
  // Handheld light has a narrow hot spot inside a broad, soft falloff.
  const flashlight=new THREE.SpotLight(0xfff1da,1800,11,.32,.8,2);
  flashlight.castShadow=true;flashlight.shadow.mapSize.set(1024,1024);
  flashlight.shadow.normalBias=.025;flashlight.shadow.bias=-.0002;
  const spill=new THREE.SpotLight(0xd3d9df,90,8,.64,1,2);
  const target=new THREE.Object3D();scene.add(target);flashlight.target=target;spill.target=target;
  scene.add(flashlight,spill);
  const localBounce=new THREE.PointLight(0xb6c4d3,2.3,5.5,2);
  scene.add(localBounce);
  // Dust is sparse, only lit by proximity to the flashlight pool.
  const dustPositions=new Float32Array(120*3);
  for(let i=0;i<dustPositions.length;i+=3){
    dustPositions[i]=(random()-.5)*3.1;dustPositions[i+1]=random()*2.5;dustPositions[i+2]=4-random()*31;
  }
  const dustGeo=geometry(new THREE.BufferGeometry());dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));
  const dustMat=new THREE.PointsMaterial({color:0x8298ad,size:.006,transparent:true,opacity:.07,depthWrite:false});
  materials.push(dustMat);scene.add(new THREE.Points(dustGeo,dustMat));
  // The unlit last bay provides a real spatial blackout before the handoff.
  const corner = box(2.02,1.36,-18.18,1.48,2.72,.18,wall);
  box(0,1.4,-28,6,2.8,.2,material({color:0x000000,roughness:1}));
  new GLTFLoader().load('/assets/vault/gpu-cabinet.glb',gltf=>{
    if(disposed){
      gltf.scene.traverse(o=>{o.geometry?.dispose();if(o.material){for(const m of [].concat(o.material)){for(const value of Object.values(m))if(value?.isTexture)value.dispose();m.dispose();}}});
      return;
    }
    // Preserve Blender transforms and batch repeated cabinets into ten draws.
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(object=>{
      if(!object.isMesh)return;
      const instances=new THREE.InstancedMesh(object.geometry,object.material,40);
      instances.castShadow=true;instances.receiveShadow=true;
      const placement=new THREE.Matrix4(),rotation=new THREE.Matrix4();
      let index=0;
      for(let row=0;row<20;row++)for(const side of [-1,1]){
        placement.makeTranslation(side*2.02,0,3-row*1.12);
        rotation.makeRotationY(side===1?-Math.PI/2:Math.PI/2);
        placement.multiply(rotation).multiply(object.matrixWorld);
        instances.setMatrixAt(index++,placement);
      }
      instances.instanceMatrix.needsUpdate=true;
      scene.add(instances);
    });
    renderer.compileAsync(scene,camera).then(()=>{
      if(disposed)return;
      loaded=true;onReady();
    }).catch(onError);
  },undefined,onError);
  const resize=()=>{
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height,false);
  };
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  function pointer(e){
    const bounds=canvas.getBoundingClientRect();
    keyboardAim = false;
    pointerX=(e.clientX-bounds.left)/bounds.width*2-1;
    pointerY=1-(e.clientY-bounds.top)/bounds.height*2;
  }
  function scroll(e){
    e.preventDefault();
    if (!hunting) scrollEnergy=Math.min(3,scrollEnergy+Math.max(0,e.deltaY)*.006);
  }
  function key(e){
    if(e.target.tagName !== 'BUTTON' && ['ArrowDown','PageDown',' '].includes(e.key)){
      e.preventDefault();
      if (!hunting) scrollEnergy=Math.min(3,scrollEnergy+1.4);
    }
  }
  function mascotInBeam() {
    if (!hunting || caught || mascot.root.position.x > 1.43) return false;
    cursor.set(pointerX, pointerY);
    raycaster.setFromCamera(cursor, camera);
    const hit = raycaster.intersectObject(mascot.root, true)[0];
    if (!hit) return false;
    const edge = raycaster.intersectObject(corner)[0];
    if (edge && edge.distance < hit.distance) return false;
    beamDirection.copy(target.position).sub(flashlight.position).normalize();
    targetDirection.copy(hit.point).sub(flashlight.position).normalize();
    return targetDirection.dot(beamDirection) > Math.cos(flashlight.angle * 0.9);
  }
  function catchMascot(x, y) {
    if (caught || disposed) return;
    caught = true;
    canvas.style.cursor = '';
    onCatch(x, y);
  }
  function click(e) {
    pointer(e);
    if (mascotInBeam()) catchMascot((pointerX + 1) / 2, (1 - pointerY) / 2);
  }
  function aimWithKeyboard() {
    if (hunting) keyboardAim = true;
  }
  function catchWithKeyboard() {
    if (!hunting || caught || mascot.root.position.x > 1.43) return;
    projected.copy(mascot.root.position);
    projected.y += 0.27;
    projected.project(camera);
    catchMascot((projected.x + 1) / 2, (1 - projected.y) / 2);
  }
  const dialog=canvas.parentElement;
  dialog.addEventListener('pointermove',pointer);
  dialog.addEventListener('wheel',scroll,{passive:false});
  dialog.addEventListener('keydown',key);
  canvas.addEventListener('click',click);
  function draw(now){
    if(disposed || caught)return;
    const dt=last?Math.min((now-last)/1000,.05):0;last=now;
    if(document.hidden){frame=requestAnimationFrame(draw);return;}
    if(loaded){
      // Previous corridor pace × 1.4; hunting and pointer response keep real time.
      const walkDelta = hunting ? dt : dt * 1.96;
      elapsed += walkDelta;
      scrollEnergy *= Math.exp(-dt * 1.2);
      progress = Math.min(1, progress + walkDelta * (.17 + scrollEnergy * .09));
      const t=progress;
      aimX+=(pointerX-aimX)*(1-Math.exp(-dt*5.5));
      aimY+=(pointerY-aimY)*(1-Math.exp(-dt*5.5));
      const lastBay = THREE.MathUtils.smoothstep(t, 0.73, 1);
      const gait=Math.sin(elapsed*7.4) * (1 - lastBay);
      // Brake beside the final cabinet, with its footwell in view.
      const travel = t <= 0.8 ? t : 0.8 + 0.2 * (1 - ((1 - t) / 0.2) ** 2) / 2;
      const cameraZ=-5.7-travel*8.65;
      camera.position.set(Math.sin(elapsed*3.7)*.012*(1-lastBay),1.64+Math.cos(elapsed*7.4)*.008*(1-lastBay),cameraZ);
      camera.lookAt(aimX * .38, camera.position.y, cameraZ - 8);
      camera.updateMatrixWorld();
      flashlight.position.set(.19+gait*.014,1.37+Math.cos(elapsed*7.4)*.009,cameraZ-.08);
      spill.position.copy(flashlight.position);
      localBounce.position.set(0,1.30,cameraZ-.4);
      target.position.set(aimX*2.4+.10+gait*.035,.95+aimY*1.7,cameraZ-3.8);
      flashlight.intensity=1800-1270*lastBay;
      spill.intensity=90-83*lastBay;
      localBounce.intensity=2.3-2.18*lastBay;
      scene.environmentIntensity=.065-.055*lastBay;
      scene.fog.density=.105+.025*lastBay;
      if(t>=1){
        if (!hunting) { hunting = true; onHunt(); }
        huntTime += dt;
        mascot.update(huntTime);
        mascot.root.updateMatrixWorld(true);
        if (keyboardAim) {
          projected.copy(mascot.root.position);
          projected.y += 0.27;
          projected.project(camera);
          pointerX = projected.x;
          pointerY = projected.y;
          aimX = pointerX; aimY = pointerY;
        }
        // Aim through the cursor at the animal's depth so the light and hit test agree.
        cursor.set(aimX, aimY);
        raycaster.setFromCamera(cursor, camera);
        raycaster.ray.at((mascot.root.position.z-cameraZ)/raycaster.ray.direction.z, target.position);
        canvas.style.cursor = mascotInBeam() ? 'pointer' : '';
      }
    }
    renderer.render(scene,camera);
    frame=requestAnimationFrame(draw);
  }
  frame=requestAnimationFrame(draw);
  function dispose() {
    disposed=true;cancelAnimationFrame(frame);observer.disconnect();
    canvas.removeEventListener('click',click);
    dialog.removeEventListener('pointermove',pointer);dialog.removeEventListener('wheel',scroll);dialog.removeEventListener('keydown',key);
    const allGeometry=new Set(geometries),allMaterials=new Set(materials),allTextures=new Set(textures);
    scene.traverse(o=>{if(o.geometry)allGeometry.add(o.geometry);if(o.material)for(const m of [].concat(o.material)){allMaterials.add(m);for(const value of Object.values(m))if(value?.isTexture)allTextures.add(value);}});
    allGeometry.forEach(g=>g.dispose());allMaterials.forEach(m=>m.dispose());allTextures.forEach(t=>t.dispose());
    flashlight.shadow.dispose();environmentMap.dispose();renderer.dispose();
  }
  return { dispose, aimWithKeyboard, catchWithKeyboard };
}
