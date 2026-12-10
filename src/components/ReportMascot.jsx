import { useEffect, useRef, useState } from 'react';
import './report-mascot.css';

export default function ReportMascot() {
  const [position, setPosition] = useState(null);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef(null), mascot = useRef(null), fallFrame = useRef(null);
  const cancelFall = () => { cancelAnimationFrame(fallFrame.current); fallFrame.current = null; };
  const clamp = (x, y) => {
    const bounds = mascot.current?.getBoundingClientRect();
    return { x: Math.max(0, Math.min(x, window.innerWidth - (bounds?.width || 88))),
      y: Math.max(54, Math.min(y, window.innerHeight - (bounds?.height || 88))) };
  };
  useEffect(() => {
    const fit = () => setPosition(current => current ? clamp(current.x, current.y) : current);
    window.addEventListener('resize', fit);
    return () => { window.removeEventListener('resize', fit); cancelFall(); };
  }, []);
  const stop = () => {
    if (!gesture.current || !mascot.current) return;
    gesture.current = null; setDragging(false); cancelFall();
    const bounds = mascot.current.getBoundingClientRect();
    let y = bounds.top, speed = 0, previous = null;
    const x = bounds.left;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPosition(clamp(x, window.innerHeight - bounds.height - 12)); return;
    }
    const fall = now => {
      const dt = previous === null ? 0 : Math.min((now - previous) / 1000, 0.04);
      previous = now;
      speed += 1700 * dt;
      const ground = Math.max(54, window.innerHeight - bounds.height - 12);
      y = Math.min(ground, y + speed * dt);
      setPosition(clamp(x, y));
      if (y < ground) fallFrame.current = requestAnimationFrame(fall);
      else fallFrame.current = null;
    };
    fallFrame.current = requestAnimationFrame(fall);
  };
  return <button ref={mascot} type="button" className={`report-mascot-stage${dragging ? ' is-dragging' : ''}`} aria-label="오푸냥이 이동" title="잡아서 이동" style={position ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' } : undefined}
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return;
      cancelFall();
      const bounds = event.currentTarget.getBoundingClientRect();
      gesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: bounds.left, top: bounds.top };
      event.currentTarget.setPointerCapture(event.pointerId); setDragging(true); event.preventDefault();
    }}
    onPointerMove={event => {
      const drag = gesture.current;
      if (drag?.pointerId !== event.pointerId) return;
      setPosition(clamp(drag.left + event.clientX - drag.x, drag.top + event.clientY - drag.y));
    }}
    onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
    onKeyDown={event => {
      const delta = { ArrowLeft: [-10,0], ArrowRight: [10,0], ArrowUp: [0,-10], ArrowDown: [0,10] }[event.key];
      if (!delta) return;
      event.preventDefault(); cancelFall();
      const bounds = event.currentTarget.getBoundingClientRect();
      setPosition(clamp(bounds.left + delta[0], bounds.top + delta[1]));
    }}>
    <img src="/assets/story/mascot.svg" alt="" draggable="false" width="88" height="88" className="report-mascot-illustration" />
  </button>;
}
