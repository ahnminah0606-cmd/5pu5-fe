import { useEffect, useRef } from 'react';
import useAuthSession from '../hooks/useAuthSession.js';
import { authEnabled } from '../services/authSession.js';
import CostAccount from './CostAccount.jsx';
import './auth-dialog.css';
export default function AuthDialog() {
  const session = useAuthSession(), dialog = useRef(null), previous = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    if (!authEnabled || !element) return;
    if (session.needsLogin && !element.open) { previous.current = document.activeElement; element.showModal(); element.querySelector('input')?.focus({ preventScroll: true }); }
    else if (!session.needsLogin && element.open) { element.close(); previous.current?.focus?.({ preventScroll: true }); }
  }, [session.needsLogin]);
  if (!authEnabled) return null;
  return <dialog ref={dialog} className="auth-dialog" aria-label="로그인·회원가입" onClose={session.dismissLogin}>
    <header><div className="auth-dialog-brand"><img src="/assets/story/wordmark.svg" width="76" height="24" alt="5PUS" /></div><button type="button" aria-label="로그인 화면 닫기" onClick={session.dismissLogin}>×</button></header>
    {session.needsLogin && <CostAccount session={session} context="원가계산·채팅 이용" variant="dialog" />}
  </dialog>;
}
