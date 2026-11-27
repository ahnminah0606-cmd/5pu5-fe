import { useEffect, useRef, useState } from 'react';

// 손잡이만 포인터를 잡는다. 상품 본문에서는 모바일 세로 스크롤·별·상세 버튼이 그대로 동작한다.
export default function useFavoriteDrag({ panel, keys, disabled, onMove }) {
  const gesture = useRef(null), frame = useRef(null);
  const [drag, setDrag] = useState(null);
  const signature = JSON.stringify(keys);
  function cancel() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null; gesture.current = null; setDrag(null);
  }
  useEffect(() => { cancel(); return cancel; }, [signature, disabled]);
  function locate() {
    const current = gesture.current;
    if (!current?.active) return;
    const row = document.elementsFromPoint(current.x, current.y).map(element => element.closest('[data-favorite-key]')).find(element => element && panel.current?.contains(element));
    const target = row?.dataset.favoriteKey;
    if (target && keys.includes(target)) current.target = target;
    setDrag(previous => previous?.target === current.target ? previous : { key: current.key, target: current.target });
  }
  function tick() {
    const current = gesture.current, viewport = panel.current?.querySelector('.favorites-panel-content');
    if (!current?.active || !viewport) return;
    const rect = viewport.getBoundingClientRect(), edge = 48;
    // 긴 목록도 손잡이를 가장자리로 가져가면 패널 안에서만 자동 스크롤한다.
    const delta = current.y < rect.top + edge ? -Math.min(14, (rect.top + edge - current.y) / 3)
      : current.y > rect.bottom - edge ? Math.min(14, (current.y - rect.bottom + edge) / 3) : 0;
    if (delta) viewport.scrollTop += delta;
    locate(); frame.current = requestAnimationFrame(tick);
  }
  const handleProps = key => ({
    onPointerDown: event => {
      if (disabled || event.button !== 0 || !event.isPrimary) return;
      event.preventDefault(); event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current = { key, target: key, pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, active: false };
    },
    onPointerMove: event => {
      const current = gesture.current;
      if (!current || current.pointer !== event.pointerId) return;
      current.x = event.clientX; current.y = event.clientY;
      if (!current.active && Math.hypot(current.x - current.startX, current.y - current.startY) >= 6) {
        current.active = true; setDrag({ key, target: key }); frame.current = requestAnimationFrame(tick);
      }
      locate();
    },
    onPointerUp: event => {
      const current = gesture.current;
      if (!current || current.pointer !== event.pointerId) return;
      const bounds = panel.current?.querySelector('.favorites-panel-content')?.getBoundingClientRect();
      const inside = bounds && event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
      if (current.active && inside) onMove(current.key, current.target);
      cancel();
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    },
    onPointerCancel: cancel, onLostPointerCapture: cancel,
  });
  return { drag, handleProps, cancel };
}
