export function createSearchArrival(canvas, onDone, { skipFlight = false } = {}) {
  const context = canvas.getContext('2d');
  if (!context) { onDone(); return () => {}; }
  const winter = document.documentElement.dataset.season === 'winter';
  const flightDuration = skipFlight ? 0 : winter ? .48 : 1.15;
  const arrivalTime = flightDuration + (!skipFlight && winter ? .14 : 0);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame, start, stopped = false, width = 0, height = 0;
  const smooth = (a, b, value) => {
    const t = Math.max(0, Math.min(1, (value-a)/(b-a)));
    return t*t*(3-2*t);
  };
  // The normal themes use the site's own 2D icon; no 3D home character.
  const icon = new Image();
  let iconUrl;
  if (!winter) {
    const svg = document.querySelector('#search-home .portal-cat')?.cloneNode(true);
    if (svg) {
      svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
      if (document.documentElement.dataset.theme === 'dark') {
        svg.querySelectorAll('[fill="#16181c"]').forEach(node => node.setAttribute('fill','#f4f4f6'));
        svg.querySelectorAll('[stroke="#16181c"]').forEach(node => node.setAttribute('stroke','#f4f4f6'));
        svg.querySelectorAll('[fill="#fff"]').forEach(node => node.setAttribute('fill','#16181c'));
      }
      iconUrl = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
      icon.src = iconUrl;
    }
  }
  function dispose() {
    if (stopped) return;
    stopped = true; cancelAnimationFrame(frame);
    if (iconUrl) URL.revokeObjectURL(iconUrl);
  }
  function finish() { if (!stopped) { dispose(); onDone(); } }
  function snowball(x,y,r,angle) {
    context.save(); context.translate(x,y); context.rotate(angle);
    const shade = context.createRadialGradient(-r*.3,-r*.35,r*.1,0,0,r);
    shade.addColorStop(0,'#fff'); shade.addColorStop(.68,'#f7fbff'); shade.addColorStop(1,'#cfdeeb');
    context.fillStyle=shade; context.beginPath();
    for(let i=0;i<=36;i++) {
      const a=i/36*Math.PI*2, edge=r*(1+.018*Math.sin(i*2.7));
      const px=Math.cos(a)*edge,py=Math.sin(a)*edge;
      if(i===0)context.moveTo(px,py);else context.lineTo(px,py);
    }
    context.closePath();context.fill();
    context.fillStyle='rgba(171,191,208,.22)';
    for(let i=0;i<11;i++) {
      const a=i*2.4, d=r*(.2+(i%4)*.15);
      context.beginPath();context.arc(Math.cos(a)*d,Math.sin(a)*d,1+(i%2)*.5,0,Math.PI*2);context.fill();
    }
    context.restore();
  }
  function draw(now) {
    if(stopped)return;
    const target=document.querySelector('#search-home .portal-mascot');
    if(reduced.matches || !target?.getClientRects().length || document.hidden){finish();return;}
    start ??= now;
    const seconds=(now-start)/1000;
    if(width!==innerWidth || height!==innerHeight) {
      width=innerWidth;height=innerHeight;
      const dpr=Math.min(devicePixelRatio||1,1.75);
      canvas.width=width*dpr;canvas.height=height*dpr;context.setTransform(dpr,0,0,dpr,0,0);
    }
    context.clearRect(0,0,width,height);
    const rect=target.getBoundingClientRect(), search=target.closest('.portal-search').getBoundingClientRect();
    const x=rect.left+rect.width/2, y=rect.top+rect.height/2;
    const t=skipFlight ? 1 : Math.min(seconds/flightDuration,1), ease=1-(1-t)**2;
    const endY=y;
    const endX=winter ? search.left-14 : x;
    const px=-40+(endX+40)*(winter ? t : ease);
    const py=winter ? endY : endY+55*(1-ease)-Math.sin(t*Math.PI)*105;
    if(t<1) {
      if(winter) snowball(px,py,26-8*ease,t*Math.PI*5);
      else if(icon.complete && icon.naturalWidth) {
        const size=70-24*ease;
        context.save();context.translate(px,py);context.rotate(-Math.PI*4*(1-ease));
        context.drawImage(icon,-size/2,-size/2,size,size);context.restore();
      }
    }
    if(winter && t===1 && seconds<arrivalTime) {
      const entry=smooth(flightDuration,arrivalTime,seconds);
      snowball(endX+(x-endX)*entry,y,18*(1-entry),Math.PI*5);
    }
    if(seconds>=arrivalTime)canvas.dataset.phase='reveal';
    if(seconds>=arrivalTime+.85){finish();return;}
    frame=requestAnimationFrame(draw);
  }
  frame=requestAnimationFrame(draw);
  return dispose;
}
