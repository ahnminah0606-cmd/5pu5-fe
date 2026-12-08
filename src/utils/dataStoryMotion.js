// # 2026-11-25 | 승인한 마스코트·고양이 모션만 연결. API·가격·즐겨찾기 상태와 독립적이다.
export function createDataStoryMotion(section,direction){
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const stage=section.querySelector('.data-story-stage');
const copy=section.querySelector('.data-story-copy');
const motionScenes=[{section,stage,copy,direction,value:0,target:0}];
let disposed=false;
let motionFrame=0,lastMotionTime=0;
// A one-time arrival settles upright at the same anchor used by scroll motion.
const introArrival={startedAt:null,progress:reduced.matches?1:0,duration:2200,travelEnd:1700/2200};
function introArrivalOffset(start,width,progress){
 const p=clamp(progress),turn=introArrival.travelEnd,overshoot=Math.min(34,width*.075);
 if(p<turn){const ease=1-Math.pow(1-p/turn,3);return mix(-width*1.05-start,overshoot,ease);}
 const settle=(p-turn)/(1-turn);
 return mix(overshoot,0,settle*settle*(3-2*settle));
}
// One registered 4 × 3 sheet: twelve phases of a full gallop.
const catRun={columns:4,rows:3,frames:12,aspect:.5,strideWidths:1.05};
// Contact absorbs weight first; takeoff extends the body before a low flight arc.
const catPoseTracks={
 lift:[[0,.20],[.28,1],[.53,.08],[.60,0],[.69,0],[.85,.50],[1,.20]],
 compression:[[0,0],[.40,0],[.50,.35],[.62,1],[.70,.80],[.80,0],[1,0]],
 extension:[[0,.10],[.26,1],[.43,.20],[.50,0],[.78,0],[.88,.60],[1,.10]]
};
function catPoseTrack(keys,phase){
 for(let i=1;i<keys.length;i++){
  const [end,to]=keys[i],[start,from]=keys[i-1];
  if(phase<=end){const t=clamp((phase-start)/(end-start));return mix(from,to,t*t*(3-2*t));}
 }
 return keys[0][1];
}
function catRunPose(phase,width){
 const compression=catPoseTrack(catPoseTracks.compression,phase);
 const extension=catPoseTrack(catPoseTracks.extension,phase);
 return {
  scaleX:1+compression*.04+extension*.012,
  scaleY:1-compression*.10+extension*.025,
  lift:catPoseTrack(catPoseTracks.lift,phase)*Math.min(28,width*.04)
 };
}

// Read only the approved assets' alpha edges. No circular or rectangular eraser.
const silhouetteCanvas=document.createElement('canvas');silhouetteCanvas.width=384;silhouetteCanvas.height=384;
const silhouetteContext=silhouetteCanvas.getContext('2d',{willReadFrequently:true});
const mascotContours=new Map(),catContours=[];let mascotImage=null;
function alphaRightEdges(ctx,width,height,originX,originY,scale){
 const pixels=ctx.getImageData(0,0,width,height).data,edges=new Float32Array(height);edges.fill(NaN);
 for(let row=0;row<height;row++)for(let col=width-1;col>=0;col--){
 if(pixels[(row*width+col)*4+3]>150){edges[row]=(col-originX)/scale;break;}
 }
 return edges;
}
async function prepareSilhouettes(){
 try{
 if(direction===1){mascotImage=new Image();mascotImage.src='/assets/story/mascot.svg';await mascotImage.decode();return;}
 const catImage=new Image();catImage.src='/assets/story/cat-run.png';
 await catImage.decode();
 const ctx=silhouetteContext,fw=catImage.naturalWidth/catRun.columns,fh=catImage.naturalHeight/catRun.rows;
 catRun.aspect=fh/fw;
 for(let i=0;i<catRun.frames;i++){
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,384,384);
 ctx.translate(256,0);ctx.scale(-1,1);
 ctx.drawImage(catImage,(i%catRun.columns)*fw,Math.floor(i/catRun.columns)*fh,fw,fh,0,0,256,256*catRun.aspect);
 ctx.setTransform(1,0,0,1,0,0);
 catContours.push(alphaRightEdges(ctx,384,384,0,0,256));
 }
 }catch(error){mascotImage=null;console.warn('Character alpha mask unavailable; using concealed text fallback.');}
}
function mascotContour(angle){
 const degrees=Math.round(angle*180/Math.PI)%360;
 if(mascotContours.has(degrees))return mascotContours.get(degrees);
 if(!mascotImage)return null;
 const ctx=silhouetteContext;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,384,384);
 ctx.translate(192,192);ctx.rotate(degrees*Math.PI/180);ctx.drawImage(mascotImage,-128,-128,256,256);
 ctx.setTransform(1,0,0,1,0,0);
 const contour=alphaRightEdges(ctx,384,384,192,192,256);mascotContours.set(degrees,contour);return contour;
}
function applySilhouetteWipe(s,x,angle,frame=0,renderTop=s.size.top,scaleX=1,scaleY=1){
 const {w,h,d,top}=s.size,contour=s.direction===1?mascotContour(angle):catContours[frame];
 const points=[];
 for(let py=0;py<=h+2;py+=2){
 const yy=Math.min(py,h);
 const row=s.direction===1?Math.round((yy-top-d*.5)/d*256+192):Math.round((yy-renderTop)/(d*scaleY)*256);
 const edge=contour&&row>=0&&row<contour.length?contour[row]:NaN;
 // The clipping edge is tucked two pixels UNDER the opaque silhouette.
 // A row without a character pixel keeps a trailing edge, never an imaginary arc.
 const cutoff=Number.isFinite(edge)?(s.direction===1?x+d*.5+edge*d:x+edge*d*scaleX)-2:(s.direction===1?x-d*.22:x+d*scaleX*.10);
 points.push(`${clamp(cutoff,0,w).toFixed(1)}px ${yy}px`);
 }
 s.copy.style.clipPath=`polygon(${points.join(',')},${w}px ${h}px,${w}px 0px)`;
 s.copy.dataset.wipeShape=contour?'asset-alpha':'fallback';
}
function measureMotions(){
 const header=parseFloat(getComputedStyle(section).getPropertyValue('--dashboard-header-height'))||54;
 for(const s of motionScenes){const w=s.stage.clientWidth,h=s.stage.clientHeight,mobile=w<=700;
 const news=s.direction===1?s.stage.querySelector('.home-updates'):null;
 const reserved=news?news.getBoundingClientRect().height+100:0;
 const heroHeight=Math.max(200,h-reserved);
 const d=s.direction===1?(mobile?Math.min(w*.60,280):Math.min(heroHeight*.62,w*.36,news?420:470)):(mobile?Math.min(w*.98,420):Math.min(w*.56,740));
 const objH=s.direction===1?d:d*catRun.aspect;
 const centerY=s.direction===1?Math.max(d*.5+24,(h-header)*.5-(news?20:0)):h*.5;
 const top=centerY-objH*.5;
 // Centre the visible mascot/headline group, allowing for the SVG's clear side inset.
 const copyWidth=s.copy.firstElementChild.getBoundingClientRect().width;
 const introStart=mobile?(w-d-16-copyWidth)*.5:(w-d-32-copyWidth)*.5-d*.035;
 if(s.direction===1){
  s.stage.style.setProperty('--intro-copy-x',`${mobile?introStart+d+16:introStart+d+32}px`);
  s.stage.style.setProperty('--intro-center-y',`${centerY}px`);
 }
 s.size={w,h,d,objH,top,mobile,introStart};s.header=header;if(!Number.isFinite(s.value))s.value=0;
 s.stage.style.setProperty('--object-width',`${d}px`);s.stage.style.setProperty('--object-height',`${objH}px`);
 }
 readMotion();for(const s of motionScenes)renderMotion(s);
}
function readMotion(){
 for(const s of motionScenes){if(!s.size||!Number.isFinite(s.header))continue;const span=s.section.offsetHeight-s.stage.clientHeight;s.target=span>0?clamp((s.header-s.section.getBoundingClientRect().top)/span):0;}
 if(!motionFrame)motionFrame=requestAnimationFrame(tickMotion);
}
function renderMotion(s){
 if(!s.size)return;const {w,h,d,objH,top,mobile}=s.size;
 const t=clamp(s.value/.92),start=s.direction===1?s.size.introStart:w+d*.05,end=s.direction===1?w+d*.15:-d*1.10;
 const scrollX=mix(start,end,t);
 const arrivalOffset=s.direction===1?introArrivalOffset(start,d,introArrival.progress):0;
 const x=scrollX+arrivalOffset,travel=Math.abs(scrollX-start);
 s.stage.style.setProperty('--object-x',`${x.toFixed(2)}px`);
 if(s.direction===1){
 s.stage.style.setProperty('--object-y',`${top.toFixed(2)}px`);
 const angle=(scrollX-start+arrivalOffset)/(d*.46);
 s.stage.style.setProperty('--mascot-rotation',`${angle.toFixed(5)}rad`);
 s.stage.dataset.entrance=introArrival.progress<introArrival.travelEnd?'arriving':introArrival.progress<1?'settling':'parked';
 applySilhouetteWipe(s,x,angle);
 s.copy.firstElementChild.style.transform='translateY(-50%)';
 s.copy.setAttribute('aria-hidden',String(s.value>.96));
 }else{
 // A full running stride travels about one sprite width, rather than tiny steps.
 const stride=travel/(d*catRun.strideWidths),frame=Math.floor(stride*catRun.frames)%catRun.frames;
 const pose=catRunPose(stride%1,d);
 // Anchor compression at the feet instead of shrinking around the centre.
 const renderX=x+d*(1-pose.scaleX)*.5;
 const renderTop=top+objH*.90*(1-pose.scaleY)-pose.lift;
 s.stage.style.setProperty('--object-x',`${renderX.toFixed(2)}px`);
 s.stage.style.setProperty('--object-y',`${renderTop.toFixed(2)}px`);
 s.stage.style.setProperty('--object-width',`${(d*pose.scaleX).toFixed(2)}px`);
 s.stage.style.setProperty('--object-height',`${(objH*pose.scaleY).toFixed(2)}px`);
 s.stage.style.setProperty('--sprite-x',`${frame%catRun.columns/(catRun.columns-1)*100}%`);
 s.stage.style.setProperty('--sprite-y',`${Math.floor(frame/catRun.columns)/(catRun.rows-1)*100}%`);
 s.stage.dataset.motion='running';s.stage.dataset.liftPx=pose.lift.toFixed(2);s.stage.dataset.bounce='landing-compression';s.stage.dataset.scaleY=pose.scaleY.toFixed(3);s.stage.dataset.frameCount=String(catRun.frames);s.stage.dataset.frame=String(frame);
 applySilhouetteWipe(s,renderX,0,frame,renderTop,pose.scaleX,pose.scaleY);
 }
}
// Time-based easing keeps the same pace on 60/120 Hz displays, with a gentle stop.
function tickMotion(now){
 if(disposed)return;
 motionFrame=0;let active=false;
 if(introArrival.startedAt===null){
  introArrival.startedAt=now;
  // Restored deep links and reduced motion should open directly at their content.
  if(motionScenes[0].target>.08||reduced.matches)introArrival.progress=1;
 }
 if(introArrival.progress<1){
  introArrival.progress=reduced.matches?1:clamp((now-introArrival.startedAt)/introArrival.duration);
  active=introArrival.progress<1;
 }
 const dt=lastMotionTime?clamp(now-lastMotionTime,1,40):16.67;
 const follow=1-Math.exp(-dt/130);lastMotionTime=now;
 for(const s of motionScenes){
 if(!s.size)continue;if(!Number.isFinite(s.value))s.value=s.target;
 s.value=reduced.matches||Math.abs(s.target-s.value)<.0002?s.target:mix(s.value,s.target,follow);
 renderMotion(s);if(Math.abs(s.target-s.value)>.0002)active=true;
 }
 if(active)motionFrame=requestAnimationFrame(tickMotion);else lastMotionTime=0;
}

const observer=new ResizeObserver(()=>measureMotions());
const onChange=()=>{introArrival.progress=reduced.matches?1:introArrival.progress;measureMotions();};
window.addEventListener('scroll',readMotion,{passive:true});
window.addEventListener('resize',measureMotions);
reduced.addEventListener('change',onChange);
observer.observe(stage);
measureMotions();
Promise.all([document.fonts.ready,prepareSilhouettes()]).then(()=>{
 if(disposed)return;
 measureMotions();
});
return ()=>{
 disposed=true;
 cancelAnimationFrame(motionFrame);
 observer.disconnect();
 window.removeEventListener('scroll',readMotion);
 window.removeEventListener('resize',measureMotions);
 reduced.removeEventListener('change',onChange);
 mascotContours.clear();
};
}
