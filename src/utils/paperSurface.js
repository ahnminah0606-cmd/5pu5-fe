// Positions are in cloth space. A low-pass contact profile bridges gaps in the
// cooler so a taut sheet reveals mostly the shoulder and a hint of each fan.
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function surface(x, y) {
  const u = x * .989 + y * .148;
  const v = -x * .148 + y * .989;
  const dx = Math.abs(u) - 1.02, dy = Math.abs(v) - .38;
  const gap = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - .09;
  const edge = Math.max(gap, 0);
  const contact = 1 - smooth(-.14, .20, gap);
  const tent = Math.exp(-3.25 * edge * edge);
  let shape = (.135 + .014 * u + .014 * v) * tent + .051 * contact;
  for (const cx of [-.54, .51]) {
    const rx = u - cx, ry = v + .008;
    const r = Math.hypot(rx, ry);
    shape += .0035 * Math.exp(-((r - .285) ** 2) / .0035)
      + .0016 * Math.exp(-10 * r * r) * (1 - smooth(.15, .28, r));
  }
  // Unequal crease lengths and gently curving ridges running out of corners.
  let pleats = 0;
  for (const [ox, oy, angle, length, strength] of seams) {
    const ax = u - ox, ay = v - oy;
    const d = ax * Math.cos(angle) + ay * Math.sin(angle);
    if (d < -.18 || d > length * 1.7) continue;
    const across = -ax * Math.sin(angle) + ay * Math.cos(angle) - .073 * d * d;
    const w = .049 + .098 * Math.max(0, d);
    const t = across / w;
    pleats += strength * (Math.exp(-t*t) - .50*Math.exp(-((t-1.3)**2)/1.5))
      * smooth(-.18, .14, d) * Math.exp(-2.5 * d*d / (length*length));
  }
  const field = Math.exp(-.52*u*u - .95*v*v);
  const slack = field * (.016 * Math.sin(5*v + 1.2*u + .72*Math.sin(2*u))
    + .009 * Math.sin(8*v - 2.1*u + .55*u*u) + .005*Math.cos(4*u + 3*v));
  return [shape, pleats, slack];
}
const seams = [
  [-.99,.33,2.79,1.55,.057],[-.92,.38,2.12,1.19,.042],[-.72,.38,1.37,.88,.024],
  [1.02,.30,.50,1.48,.054],[.82,.39,1.16,1.11,.038],
  [-1.02,-.29,-2.78,1.27,.046],[-.86,-.39,-2.02,1.46,.065],[-.48,-.39,-1.38,1.10,.030],
  [.98,-.35,-.51,1.51,.061],[.78,-.37,-1.03,1.21,.046],[.23,-.38,-1.66,1.04,.037],
];

// Both pieces use the same torn edge in undeformed paper coordinates.
const tearGeometry = `
uniform vec4 scars[2];         // start.xy, unit direction.zw
uniform vec4 scarShape;        // first length/bend, second length/bend
uniform vec2 origin, direction;
uniform float piece, opened, reach, bend;
float rough(float s){
  return .014*sin(s*22.+.9*sin(s*7.))+.008*sin(s*55.)+.004*sin(s*119.);
}
// The first two gestures leave finite, tapered openings in the same sheet.
vec2 scarEdge(vec2 p, int index){
  vec4 cut=scars[index];
  vec2 shape=index==0 ? scarShape.xy : scarShape.zw;
  if(shape.x<=0.)return vec2(100.,0.);
  vec2 delta=p-cut.xy;
  float t=dot(delta,cut.zw);
  float span=smoothstep(0.,.13,t)*(1.-smoothstep(shape.x-.13,shape.x,t));
  float center=dot(delta,vec2(-cut.w,cut.z))-shape.y*tanh(t)*t*.24-rough(t);
  float width=(.052+.028*float(index)+.018*sin(t*2.1))*span;
  return vec2(abs(center)-width,span);
}
vec2 seam(vec2 p){
  vec2 delta=p-origin;
  float along=dot(delta,direction);
  float across=dot(delta,vec2(-direction.y,direction.x));
  return vec2(along,across-bend*tanh(along)*along*.24-rough(along));
}
`;
const vertex = `#version 300 es
precision highp float;
${tearGeometry}
in vec2 xy;
in vec3 field, slopeX, slopeY;
uniform vec2 view;
uniform float time, lift, recoil, indent, pull;
uniform vec2 mouse;
uniform vec3 pulses[5];
out vec3 normal;
out vec2 fabric;
out float fold;

float heightAt(vec2 p, vec3 relief){
  float contact = smoothstep(.02,.97,lift + p.x*.10);
  float z = relief.x*contact + relief.y*(.27 + .95*lift + recoil)
    + relief.z*(.74 - .28*lift + recoil*.6);
  z += .004*sin(time*.62 + p.x*2.8 + p.y*3.)*exp(-dot(p,p)*.52);
  vec2 hit = p-mouse;
  z -= .076*indent*exp(-dot(hit,hit)*12.);
  for(int i=0;i<5;i++){
    float age = time - pulses[i].z;
    float r = length(p-pulses[i].xy);
    float dist = r-age*.92;
    z += .010*cos(dist*16.)*exp(-dist*dist*16.-max(age,0.)*1.85)
      *smoothstep(0.,.12,age)*(1.-smoothstep(2.,3.,age));
  }
  for(int i=0;i<2;i++){
    vec2 rim=scarEdge(p,i);
    z+=.074*rim.y*exp(-((rim.x/.085)*(rim.x/.085)));
  }
  return z;
}
vec3 gather(vec2 p, float z) {
  vec2 line=seam(p);
  vec2 outward=piece*vec2(-direction.y,direction.x);
  float released=(1.-smoothstep(reach-.12,reach+.12,line.x))
    *smoothstep(-.22,-.02,line.x)*smoothstep(0.,.22,reach);
  float curl=exp(-abs(line.y)*2.3)*released;
  float gatherWave=sin(5.*line.x+2.7*line.y+opened*8.);
  float sweep=opened*opened*(1.7-.7*opened);
  vec2 offset=outward*(curl*(.13+.035*gatherWave) + 2.8*length(view)*sweep);
  offset+=direction*(.055*curl+piece*.28*sweep);
  z+=curl*(.19+.035*gatherWave)+opened*(1.-opened)*sin(line.y*3.+piece*2.)*.65;
  return vec3(p+offset+vec2(-.055,.31)*z,z);
}
void main(){
  vec2 p=xy;
  const float e=.002;
  vec3 point=gather(p,heightAt(p,field));
  vec2 u=p+vec2(e,0.), v=p+vec2(0.,e);
  vec3 tangent=gather(u,heightAt(u,field+e*slopeX))-point;
  vec3 bitangent=gather(v,heightAt(v,field+e*slopeY))-point;
  normal=normalize(cross(tangent,bitangent));
  fabric=p;
  fold=max(opened,.3*smoothstep(0.,.6,reach));

  gl_Position=vec4(point.xy/view,clamp(-point.z*.45,-.9,.9),1.);
}`;
const fragment = `#version 300 es
precision highp float;
${tearGeometry}

in vec3 normal;
in vec2 fabric;
in float fold;

out vec4 color;
void main(){
  float edge=piece*seam(fabric).y;
  if(edge<0.)discard;
  float scarFiber=0.;
  for(int i=0;i<2;i++){
    vec2 rim=scarEdge(fabric,i);
    if(rim.x<0.)discard;
    scarFiber=max(scarFiber,(1.-smoothstep(.002,.020,rim.x))*rim.y);
  }
  vec3 N=normalize(normal);
  vec3 light=normalize(vec3(-.57,.68,.65));
  float side=dot(N,light)-light.z;
  vec2 center=(fabric-vec2(1.35,0.))*vec2(.59,.9);
  float gradient=exp(-dot(center,center));
  float weave=(sin(fabric.x*610.) * sin(fabric.y*590.))
    *(1.-smoothstep(.4,2.8,max(fwidth(fabric.x),fwidth(fabric.y))*600.));
  float sheet=.944 + .82*side + .002*weave;
  float grey=mix(1.,clamp(sheet,.60,1.), mix(gradient,1.,max(fold,step(.001,scarShape.x)*.60)));

  float grain=fract(sin(dot(floor(fabric*280.),vec2(12.97,67.31)))*4375.6);
  vec3 paper=vec3(.986,.985,.979)*(grey+(grain-.5)*.015);
  float fibers=(1.-smoothstep(.003,.018,edge))*smoothstep(0.,.28,reach);
  color=vec4(mix(paper,vec3(.96,.955,.943),max(fibers,scarFiber)),1.);
}`;

function makeMesh() {
  const cols=284, rows=140, stride=11;
  const vertices=new Float32Array((cols+1)*(rows+1)*stride);
  const indices=new Uint16Array(cols*rows*6);
  let v=0, i=0;
  for (let row=0; row<=rows; row++) {
    const y=(row/rows*2-1)*2.12;
    for (let col=0; col<=cols; col++) {
      const x=(col/cols*2-1)*4.25;
      vertices.set([x,y,...surface(x-1.35,y)],v); v+=stride;
      if (col<cols && row<rows) {
        const n=row*(cols+1)+col, up=n+cols+1;
        indices.set([n,n+1,up,up,n+1,up+1],i); i+=6;
      }
    }
  }
  // Central differences give continuous lighting across triangle boundaries.
  for(let row=0;row<=rows;row++) for(let col=0;col<=cols;col++) {
    const index=(row*(cols+1)+col)*stride;
    const left=col ? index-stride : index, right=col<cols ? index+stride : index;
    const down=row ? index-(cols+1)*stride : index, up=row<rows ? index+(cols+1)*stride : index;
    for(let k=2;k<5;k++) {
      vertices[index+k+3]=(vertices[right+k]-vertices[left+k])/(vertices[right]-vertices[left]);
      vertices[index+k+6]=(vertices[up+k]-vertices[down+k])/(vertices[up+1]-vertices[down+1]);
    }
  }
  return {vertices, indices};
}
let geometry;
export function mountPaper(canvas, onEnter) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,powerPreference:'low-power'});
  if (!gl) return;
  const program=gl.createProgram();
  const shaders=[vertex,fragment].map((source,i)=>{
    const shader=gl.createShader(i===0?gl.VERTEX_SHADER:gl.FRAGMENT_SHADER);
    gl.shaderSource(shader,source); gl.compileShader(shader); gl.attachShader(program,shader);
    return shader;
  });
  gl.linkProgram(program);
  shaders.forEach(shader=>gl.deleteShader(shader));
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    console.error('Paper surface',gl.getProgramInfoLog(program)); gl.deleteProgram(program); return;
  }
  geometry ??= makeMesh();
  const {vertices,indices}=geometry;
  const vao=gl.createVertexArray(); gl.bindVertexArray(vao);
  const points=gl.createBuffer(), triangles=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,points); gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  for (const [name,size,offset] of [['xy',2,0],['field',3,8],['slopeX',3,20],['slopeY',3,32]]) {
    const loc=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,size,gl.FLOAT,false,44,offset);
  }
  const uniform=Object.fromEntries(['scars[0]','scarShape','piece','opened','reach','origin','direction','bend','view','time','lift','recoil','indent','mouse','pulses[0]']
    .map(name=>[name,gl.getUniformLocation(program,name)]));
  let vx=1,vy=1, frame=0, onscreen=false, last=0, time=0;
  let lift=0, speed=0, indent=0, pressSpeed=0, hover=0, mx=0,my=0, tx=0,ty=0;
  let lastPulse=-10, slot=0;
  const pulses=new Float32Array(15);
  for(let i=2;i<15;i+=3)pulses[i]=-20;
  const scarLines=new Float32Array(8);
  const scarShapes=new Float32Array(4);
  let completed=0;
  let down=null, start=null, reach=0, dx=1,dy=.12,ox=0,oy=0,bend=0;
  let aligned=false, initialReach=0;
  const entrance=canvas.parentElement;
  function finishTear(){
    if(start!==null)return;
    initialReach=reach; start=time;
    entrance.dataset.pulling='';
  }
  function coords(event){
    const rect=canvas.getBoundingClientRect();
    return [((event.clientX-rect.left)/rect.width*2-1)*vx,
      (1-(event.clientY-rect.top)/rect.height*2)*vy];
  }
  function press(event){
    if(start!==null || !event.isPrimary || event.button!==0)return;
    down=coords(event);[ox,oy]=down;
    aligned=false;reach=0;bend=0;
    canvas.setPointerCapture(event.pointerId);
  }
  function release(event){
    if(!down || !event.isPrimary)return;
    down=null;
    if(event.type==='pointercancel' || reach<.13){
      if(completed<2)scarShapes[completed*2]=0;
      reach=0;
      return;
    }
    if(completed===2)finishTear();
    else {
      completed++;
      reach=0;
    }
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h)return;
    const density=Math.min(devicePixelRatio || 1,1.6);
    canvas.width=Math.round(w*density);canvas.height=Math.round(h*density);
    gl.viewport(0,0,canvas.width,canvas.height);
    const scale=Math.max(w/8.2,h/4.05);
    vx=w/(2*scale);vy=h/(2*scale);
  }
  function draw(now){
    frame=0;
    const elapsed=last ? (now-last)/1000 : 1/60;
    const dt=Math.min(.04,elapsed);
    last=now; time+=elapsed;
    const phase=start===null ? 0 : Math.min(1,(time-start)/1.24);
    const opening=smooth(.12,1,phase);
    if(phase>=1 || reduce.matches){onEnter();return;}
    const currentReach=initialReach+(2.4*Math.hypot(vx,vy))*smooth(0,.62,phase);
    const target=.76*smooth(0,2.3,time)*(1-.40*smooth(3.,5.8,time));
    speed+=((target-lift)*19-speed*5.1)*dt; lift+=speed*dt;
    pressSpeed+=((hover-indent)*38-pressSpeed*9)*dt;indent+=pressSpeed*dt;
    mx+=(tx-mx)*(1-Math.exp(-dt*12));my+=(ty-my)*(1-Math.exp(-dt*12));
    gl.clearColor(0,0,0,0);gl.enable(gl.DEPTH_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);gl.bindVertexArray(vao);
    gl.uniform4fv(uniform['scars[0]'],scarLines);
    gl.uniform4fv(uniform.scarShape,scarShapes);
    gl.uniform2f(uniform.origin,ox,oy);gl.uniform2f(uniform.direction,dx,dy);
    gl.uniform1f(uniform.bend,bend);gl.uniform1f(uniform.opened,opening);
    gl.uniform1f(uniform.reach,start===null ? (completed===2 && down ? reach : 0) : currentReach);gl.uniform2f(uniform.view,vx,vy);gl.uniform1f(uniform.time,reduce.matches?0:time);
    gl.uniform1f(uniform.lift,lift);gl.uniform1f(uniform.recoil,-speed*.55);
    gl.uniform1f(uniform.indent,indent);gl.uniform2f(uniform.mouse,mx,my);
    gl.uniform3fv(uniform['pulses[0]'],pulses);
    for(const side of [-1,1]){
      gl.uniform1f(uniform.piece,side);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    }
    if (!entrance.hasAttribute('data-ready')) entrance.dataset.ready='';
    frame=requestAnimationFrame(draw);
  }
  function activity(){
    if(onscreen && !document.hidden){if(!frame){last=0;frame=requestAnimationFrame(draw);}}
    else {cancelAnimationFrame(frame);frame=0;}
  }
  function move(e){
    if(down && e.isPrimary){
      const [x,y]=coords(e), ax=x-ox, ay=y-oy, distance=Math.hypot(ax,ay);
      if(!aligned && distance>.055){dx=ax/distance;dy=ay/distance;aligned=true;}
      if(aligned){
        reach=Math.max(reach,ax*dx+ay*dy);
        bend=Math.max(-1.25,Math.min(1.25,(ay*dx-ax*dy)/Math.max(.16,reach*.24)));
        if(completed<2){
          scarLines.set([ox,oy,dx,dy],completed*4);
          scarShapes.set([reach,bend],completed*2);
        }
      }
    }
    const rect=canvas.getBoundingClientRect();
    tx=((e.clientX-rect.left)/rect.width*2-1)*vx;
    ty=(1-(e.clientY-rect.top)/rect.height*2)*vy;
    if(!hover){mx=tx;my=ty;} hover=1;
    if(!reduce.matches && time-lastPulse>.22){
      pulses.set([tx,ty,time],slot*3);slot=(slot+1)%5;lastPulse=time;
    }
  }
  const leave=()=>{hover=0;};
  const observer=new IntersectionObserver(([entry])=>{onscreen=entry.isIntersecting;activity();});
  const size=new ResizeObserver(resize);resize();size.observe(canvas);observer.observe(canvas);
  canvas.addEventListener('pointerdown',press);
  window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);
  canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerleave',leave);
  document.addEventListener('visibilitychange',activity);
  return ()=>{
    cancelAnimationFrame(frame);observer.disconnect();size.disconnect();
    document.removeEventListener('visibilitychange',activity);
    canvas.removeEventListener('pointerdown',press);
    window.removeEventListener('pointerup',release);window.removeEventListener('pointercancel',release);
    canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerleave',leave);
    gl.deleteBuffer(points);gl.deleteBuffer(triangles);gl.deleteVertexArray(vao);gl.deleteProgram(program);
  };
}
