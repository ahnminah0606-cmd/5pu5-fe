import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { snowball, snowChildren, arrangeSnow, growSnowball, stackSnowball, stepSnow, moveSnowball, isSnowmanHead } from '../utils/winterSnow.js';
import './winter-scene.css';

export default function WinterScene({ active }) {
  return active ? createPortal(<WinterPlayground />, document.body) : null;
}

function WinterPlayground() {
  const canvas = useRef(null), drift = useRef(null), elements = useRef(new Map());
  const world = useRef({ balls: [], nextId: 1, drag: null });
  const ledgeRef = useRef(null), pile = useRef(.9), ground = useRef(null);
  const [ledge, setLedge] = useState(null);
  const [, refresh] = useState(0);
  const [message, setMessage] = useState('');
  const update = () => refresh(value => value + 1);

  useEffect(() => {
    const context = canvas.current.getContext('2d');
    if (!context) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const started = performance.now();
    let reduced = motion.matches, frame, last = started, lastDraw = 0;
    let width = innerWidth, height = innerHeight, flakes = [], snowMasks = [];
    const resize = () => {
      width = innerWidth; height = innerHeight;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.current.width = width * dpr; canvas.current.height = height * dpr;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = Array.from({ length: Math.min(110, Math.round(width / 15)) }, () => ({
        x: Math.random() * width, y: Math.random() * height, r: .8 + Math.random() * 2.3,
        speed: 18 + Math.random() * 38, phase: Math.random() * Math.PI * 2,
      }));
      for (const ball of world.current.balls.filter(item => !item.parent)) moveSnowball(world.current, ball, ball.x, ball.y, width, height);
    };
    const findLedge = () => {
      const root = document.body;
      snowMasks = [];
      const remember = rect => {
        if (rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < height)
          snowMasks.push({left:rect.left - 5, top:rect.top - 3, width:rect.width + 10, height:rect.height + 6});
      };
      if (root) {
        // Mask actual text lines rather than whole sections, so open space still gets snow.
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let node;
        while ((node = walker.nextNode())) {
          if (!node.textContent.trim() || node.parentElement?.closest('svg,script,style')) continue;
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) remember(rect);
        }
      }
      // 공통 카드·사이드패널은 글자 사이의 빈 공간까지 전부 눈에서 제외한다.
      const panels = new Set(document.querySelectorAll('[data-slot="card"],[data-snow-block],aside,dialog,[role="dialog"],[role="menu"],.gpu-navigation,.portal-search,.product-results-search,.market-history-plot,.price-distribution-chart,.cost-report-controls,.cost-report-preview,.cost-report-sheet,.cost-card,.agent-chat,.tool-dock-tabs,input,textarea,select,button'));
      // 화면별로 별도 만든 패널도 실제 배경/테두리를 기준으로 찾아 공통 적용한다.
      for (const element of document.querySelectorAll('section,article,form,details,[class*="panel"],[class*="card"]')) {
        const style = getComputedStyle(element);
        const bordered = ['Top','Right','Bottom','Left'].some(side => parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none');
        const filled = style.backgroundColor !== 'transparent' && !/rgba\([^)]*,\s*0\s*\)$/.test(style.backgroundColor);
        if (bordered || (filled && parseFloat(style.borderRadius) > 0)) panels.add(element);
      }
      for (const element of panels) {
        const style = getComputedStyle(element);
        if (style.visibility !== 'hidden' && style.display !== 'none') remember(element.getBoundingClientRect());
      }

      const search = document.querySelector('.portal-search');
      const rect = search?.getBoundingClientRect();
      const next = rect?.width > 0 && rect.top > 85 && rect.top < innerHeight - 60
        ? { left: rect.left, right: rect.right, top: rect.top, width: rect.width } : null;
      ledgeRef.current = next;
      setLedge(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    };
    const motionChange = event => { reduced = event.matches; };
    const tick = time => {
      const dt = Math.min((time - last) / 1000, .035); last = time;
      if (!document.hidden) {
        pile.current = Math.min(1.35, pile.current + dt * .035);
        if (stepSnow(world.current, dt, width, height, ledgeRef.current)) {
          if (world.current.balls.some(ball => isSnowmanHead(world.current, ball))) setMessage('눈사람을 만들었어요! 눈덩이는 다시 잡아 옮길 수 있어요.');
          update();
        }
        for (const ball of world.current.balls) {
          const element = elements.current.get(ball.id);
          if (!element) continue;
          element.style.transform = `translate3d(${ball.x - ball.r}px,${ball.y - ball.r}px,0) rotate(${ball.angle}deg)`;
          element.style.width = `${ball.r * 2}px`; element.style.height = `${ball.r * 2}px`;
        }
        if (drift.current) drift.current.style.setProperty('--snow-depth', String(.1 + pile.current * .9));
        if (ground.current) ground.current.style.setProperty('--ground-depth', String(Math.min(1, .72 + (time - started) / 500000)));
        if (time - lastDraw > 32) {
          const drawDt = Math.min((time - lastDraw) / 1000, .07);
          lastDraw = time; context.clearRect(0, 0, width, height); context.fillStyle = '#fff';
          for (const flake of flakes) {
            if (!reduced) {
              flake.y += flake.speed * drawDt; flake.x += Math.sin(time / 2600 + flake.phase) * drawDt * 8;
              if (flake.y > height + 5) { flake.y = -6; flake.x = Math.random() * width; }
            }
            context.beginPath(); context.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2); context.fill();
          }
          for (const rect of snowMasks) context.clearRect(rect.left, rect.top, rect.width, rect.height);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    resize(); findLedge(); frame = requestAnimationFrame(tick);
    const timer = setInterval(findLedge, 300);
    window.addEventListener('resize', resize); window.addEventListener('scroll', findLedge, true);
    motion.addEventListener('change', motionChange);
    return () => { cancelAnimationFrame(frame); clearInterval(timer); window.removeEventListener('resize', resize); window.removeEventListener('scroll', findLedge, true); motion.removeEventListener('change', motionChange); };
  }, []);

  function start(event, existing) {
    if (event.button !== 0) return;
    event.preventDefault(); event.stopPropagation();
    const ball = existing || snowball(world.current, event.clientX, event.clientY - 9);
    if (!ball) { setMessage('눈덩이는 아홉 개까지 만들 수 있어요. 눈 정리를 누르면 다시 시작할 수 있어요.'); return; }
    ball.parent = null; ball.vx = 0; ball.vy = 0;
    world.current.drag = { id: ball.id, pointer: event.pointerId, dx: event.clientX - ball.x, dy: event.clientY - ball.y,
      x: event.clientX, y: event.clientY, time: performance.now() };
    event.currentTarget.setPointerCapture(event.pointerId); update();
  }
  function move(event) {
    const drag = world.current.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    event.preventDefault(); event.stopPropagation();
    const ball = world.current.balls.find(item => item.id === drag.id);
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y, now = performance.now();
    const elapsed = Math.max(.016, (now - drag.time) / 1000);
    ball.vx = Math.max(-650, Math.min(650, dx / elapsed)); ball.vy = Math.max(-500, Math.min(500, dy / elapsed));
    const search = ledgeRef.current;
    const gathering = search && pile.current > .12 && event.clientX >= search.left && event.clientX <= search.right && Math.abs(event.clientY - search.top) < 45;
    if (gathering) {
      const distance = Math.hypot(dx, dy); growSnowball(ball, distance); pile.current = Math.max(.1, pile.current - distance / 1400);
    }
    ball.angle += dx / ball.r * 180 / Math.PI;
    moveSnowball(world.current, ball, event.clientX - drag.dx, gathering ? search.top - ball.r - 1 : event.clientY - drag.dy, innerWidth, innerHeight);
    Object.assign(drag, { x: event.clientX, y: event.clientY, time: now });
  }
  function release(event, cancel = false) {
    const drag = world.current.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    const ball = world.current.balls.find(item => item.id === drag.id);
    if (cancel) { ball.vx = 0; ball.vy = 0; }
    else if (performance.now() - drag.time > 100) { ball.vx = 0; ball.vy = 0; }
    world.current.drag = null;
    stackSnowball(world.current, ball); arrangeSnow(world.current);
    if (world.current.balls.some(item => isSnowmanHead(world.current, item))) setMessage('눈사람을 만들었어요!');
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    update();
  }
  function keyboard(event, ball) {
    const delta = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
    if (!delta) return;
    event.preventDefault(); event.stopPropagation(); ball.parent = null; ball.vx = 0; ball.vy = 0;
    moveSnowball(world.current, ball, ball.x + delta[0], ball.y + delta[1], innerWidth, innerHeight);
    stackSnowball(world.current, ball); update();
  }
  const handlers = { onPointerMove: move, onPointerUp: event => release(event), onPointerCancel: event => release(event, true), onLostPointerCapture: event => release(event, true) };
  return <div className="winter-scene" aria-label="겨울 눈 놀이">
    <canvas ref={canvas} className="winter-snowfall" aria-hidden="true" />
    {ledge && <button type="button" ref={drift} className="winter-drift" style={{ left: ledge.left + 22, top: ledge.top - 17, width: Math.max(30, ledge.width - 44) }}
      aria-label="검색바 위의 눈 · 드래그하여 눈덩이 만들기" title="눈을 옆으로 모아 눈덩이를 만들고, 작은 눈덩이를 위에 올려 보세요"
      onPointerDown={event => start(event)} {...handlers} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); const ball = snowball(world.current, ledge.left + ledge.width / 2, ledge.top - 24); if (ball) { ball.r = 24; update(); } } }}>
      <svg viewBox="0 0 700 22" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="winter-drift-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff"/><stop offset="1" stopColor="#e7f0fa"/></linearGradient></defs>
        <path fill="url(#winter-drift-fill)" d="M0 18C12 17 18 15.5 29 16C44 12 50 16 65 14.7C89 15.2 98 12.5 119 13C143 14.5 154 10 177 11.2C199 12 211 14 235 12.8C258 13.5 265 9.4 286 10.8C306 9.5 319 13.2 343 12C369 12.5 379 10.5 400 11.3C419 12.6 433 14.4 452 13C480 12 484 8.5 506 10C530 9.5 547 13 572 13.2C596 12.5 613 14.8 635 14C653 13.7 663 16 677 16C687 16.5 692 17.2 700 18C615 17.8 575 17 520 17.4C460 17 390 17.6 340 17.2C260 17.4 196 17 126 17.5C70 17.1 27 17.6 0 18Z"/>
        <g fill="#fff"><circle cx="104" cy="12" r="1.1"/><circle cx="183" cy="10" r="1"/><circle cx="282" cy="10" r="1.3"/><circle cx="409" cy="11" r=".8"/><circle cx="511" cy="9.8" r="1.3"/><circle cx="585" cy="12.6" r="1"/></g>
      </svg>
    </button>}
    {world.current.balls.map(ball => <button type="button" key={ball.id} ref={node => { if (node) elements.current.set(ball.id, node); else elements.current.delete(ball.id); }}
      className={`winter-snowball${isSnowmanHead(world.current, ball) ? ' is-snowman-head' : ''}${world.current.balls.some(item => item.parent === ball.id && isSnowmanHead(world.current, item)) ? ' is-snowman-middle' : ''}`}
      style={{ width: ball.r * 2, height: ball.r * 2, transform: `translate3d(${ball.x - ball.r}px,${ball.y - ball.r}px,0)` }}
      aria-label={`눈덩이 ${ball.id} · 잡아서 옮기기, 방향키로 이동`} title="잡아서 옮기기 · 작은 눈덩이를 위에 포개면 눈사람"
      onPointerDown={event => start(event, ball)} {...handlers} onKeyDown={event => keyboard(event, ball)}>
      {isSnowmanHead(world.current, ball) && <span className="winter-snowman-face" aria-hidden="true"><i /><i /><b /></span>}
      {world.current.balls.some(item => item.parent === ball.id && isSnowmanHead(world.current, item)) && <span className="winter-snowman-scarf" aria-hidden="true" />}
    </button>)}
    {createPortal(<svg ref={ground} className="winter-ground" viewBox="0 0 1440 36" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="winter-ground-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff"/><stop offset="1" stopColor="#e5eef9"/></linearGradient></defs>
      <path fill="url(#winter-ground-fill)" d="M0 17C72 11 120 18 209 14S358 7 447 12S612 19 733 13S920 7 1037 12S1270 17 1440 10V36H0Z"/>
      <path fill="none" stroke="#fff" strokeWidth="1.5" d="M0 17C72 11 120 18 209 14S358 7 447 12S612 19 733 13S920 7 1037 12S1270 17 1440 10"/>
    </svg>, document.body)}
    {world.current.balls.length > 0 && <button type="button" className="winter-reset" onClick={() => { world.current.balls = []; world.current.drag = null; pile.current = .9; setMessage('눈을 정리했어요.'); update(); }}>눈 정리</button>}
    <span className="winter-live" role="status">{message}</span>
  </div>;
}
