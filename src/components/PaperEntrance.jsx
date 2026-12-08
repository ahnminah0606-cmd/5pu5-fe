import { useEffect, useLayoutEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import { mountPaper } from '../utils/paperSurface.js';
import './paper-entrance.css';

export default function PaperEntrance({ onEnter }) {
  const dialog = useRef(null);
  const canvas = useRef(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    const element = canvas.current;
    const leave = () => onEnter();
    element.addEventListener('webglcontextlost', leave);
    window.addEventListener('hashchange', leave);
    const dispose = mountPaper(element, onEnter);
    if (!dispose) onEnter();
    return () => {
      dispose?.();
      element.removeEventListener('webglcontextlost', leave);
      window.removeEventListener('hashchange', leave);
    };
  }, [onEnter]);

  return <dialog ref={dialog} className="paper-entrance" aria-label="5PU5 종이 랜딩페이지. 종이를 세 번 찢으면 GPU 가격 화면이 열립니다."
    onCancel={event => { event.preventDefault(); onEnter(); }}>
    <canvas ref={canvas} aria-hidden="true" />
    <button type="button" className="paper-skip" aria-label="인트로 건너뛰기" onClick={onEnter}><ArrowRight size={18} aria-hidden="true" /></button>
  </dialog>;
}
