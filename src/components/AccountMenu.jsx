import { useEffect, useId, useRef, useState } from 'react';
import './account-menu.css';

// 탈퇴 API 계약이 확정되기 전에는 삭제 요청을 보내지 않는다.
export default function AccountMenu({ session, preview = false }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [complete, setComplete] = useState(false);
  const menu = useRef(null), trigger = useRef(null), dialog = useRef(null);
  const titleId = useId(), menuId = useId();
  useEffect(() => {
    if (!menuOpen) return;
    const outside = event => { if (!menu.current?.contains(event.target)) setMenuOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menuOpen]);
  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
    else if (!open && dialog.current.open) dialog.current.close();
  }, [open]);
  function close() { setOpen(false); trigger.current?.focus(); }
  function startWithdrawal() {
    setMenuOpen(false); setAcknowledged(false); setComplete(false); setOpen(true);
  }
  return <>
    <div className="account-menu" ref={menu} onKeyDown={event => {
      if (event.key === 'Escape') { setMenuOpen(false); trigger.current?.focus(); }
    }}>
      <button ref={trigger} className="gpu-account-button" type="button" aria-expanded={menuOpen} aria-controls={menuId} onClick={() => setMenuOpen(value => !value)}>계정</button>
      {menuOpen && <div className="account-menu-popover" id={menuId}>
        {!preview && <p>{session.user?.display_name || session.user?.email || '내 계정'}</p>}
        {preview && <a href="/previews/auth/">로그인·회원가입</a>}
        {!preview && <button type="button" onClick={() => { setMenuOpen(false); session.logout(); }}>로그아웃</button>}
        <button className="account-withdraw-link" type="button" onClick={startWithdrawal}>회원 탈퇴</button>
      </div>}
    </div>
    <dialog ref={dialog} className="account-withdraw-dialog" aria-labelledby={titleId} onCancel={close} onClose={() => setOpen(false)}>
      <header><h2 id={titleId}>{complete ? '확인 완료' : '회원 탈퇴'}</h2><button type="button" aria-label="회원 탈퇴 창 닫기" onClick={close}>×</button></header>
      {complete ? <>
        <p role="status">미리보기가 끝났어요. 실제 계정은 삭제되지 않았습니다.</p>
        <div className="account-withdraw-actions"><button type="button" onClick={close}>닫기</button></div>
      </> : <>
        <p>5PUS 회원 탈퇴를 진행하시겠어요?</p>
        <p className="account-withdraw-notice">{preview ? '확인용 화면으로, 실제 계정과 저장한 정보는 삭제되지 않아요.' : '탈퇴 기능 연결 준비 중이에요. 지금은 계정이 삭제되지 않습니다.'}</p>
        <label className="account-withdraw-check"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />안내를 확인했습니다.</label>
        <div className="account-withdraw-actions">
          <button type="button" onClick={close}>취소</button>
          <button type="button" className="account-withdraw-confirm" disabled={!preview || !acknowledged} onClick={() => setComplete(true)}>{preview ? '탈퇴 미리보기' : '회원 탈퇴'}</button>
        </div>
      </>}
    </dialog>
  </>;
}
