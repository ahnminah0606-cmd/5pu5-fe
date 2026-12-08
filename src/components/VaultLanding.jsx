import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './vault-landing.css';

export default function VaultLanding({ onEnter }) {
  const dialog = useRef(null);
  const canvas = useRef(null);
  const room = useRef(null);
  const finish = useRef(onEnter);
  const [phase, setPhase] = useState('loading');
  finish.current = onEnter;

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    const surface = canvas.current;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let stopped = false;
    let finished = false;
    let fadeTimer, exitTimer;
    function enterMain() {
      if (stopped || finished) return;
      finished = true;
      finish.current();
    }
    if (reduced.matches) { enterMain(); return; }

    function caught(x, y) {
      if (stopped || finished) return;
      dialog.current.style.setProperty('--catch-x', `${x * 100}%`);
      dialog.current.style.setProperty('--catch-y', `${y * 100}%`);
      setPhase('flash');
      window.scrollTo({ top: 0, behavior: 'instant' });
      fadeTimer = setTimeout(() => setPhase('reveal'), 480);
      exitTimer = setTimeout(enterMain, 1030);
    }
    import('../utils/vaultRoom.js').then(({ createVaultRoom }) => {
      if (stopped || finished) return;
      room.current = createVaultRoom(surface, {
        onReady: () => { if (!stopped) setPhase('walk'); },
        onHunt: () => { if (!stopped) setPhase('hunt'); },
        onCatch: caught,
        onError: enterMain,
      });
    }).catch(enterMain);
    surface.addEventListener('webglcontextlost', enterMain);
    const motionChange = () => {if(reduced.matches) enterMain();};
    reduced.addEventListener('change', motionChange);
    return () => {
      stopped = true;
      clearTimeout(fadeTimer);
      clearTimeout(exitTimer);
      surface.removeEventListener('webglcontextlost', enterMain);
      reduced.removeEventListener('change', motionChange);
      room.current?.dispose();
      room.current = null;
    };
  }, []);

  return (
    <dialog ref={dialog} className="gpu-room-intro" data-phase={phase}
      aria-label="5PUS 데이터센터 손전등 인트로"
      onCancel={event => { event.preventDefault(); finish.current(); }}>
      <canvas ref={canvas} aria-hidden="true" />
      {phase === 'loading' && <div className="gpu-room-loading" role="status">
        <img src="/assets/story/wordmark.svg" alt="5PUS" /><span>공간을 준비하고 있어요</span>
      </div>}
      {phase === 'hunt' && <>
        <p className="gpu-room-hunt-hint" role="status">손전등으로 오푸냥이를 찾아 클릭하세요.</p>
        <button className="gpu-room-key-catch" onFocus={() => room.current?.aimWithKeyboard()}
          onClick={() => room.current?.catchWithKeyboard()}>오푸냥이 잡기</button>
      </>}
      {phase !== 'flash' && phase !== 'reveal' &&
        <button className="gpu-room-skip" onClick={() => finish.current()}
          aria-label="인트로 건너뛰고 메인 보기">건너뛰기 ↗</button>}
      <div className="gpu-room-flash" aria-hidden="true" />
    </dialog>
  );
}
