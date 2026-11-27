export default function FavoriteSyncNotice({ state }) {
  return <div className="provider-favorite-notice" aria-live="polite">
    {state.storageMode === 'checking' ? <p>로그인 상태를 확인하는 동안 즐겨찾기를 준비하고 있어요.</p>
      : state.status === 'loading' ? <p>계정 즐겨찾기를 불러오는 중…</p>
        : state.status === 'syncing' ? <p>브라우저 즐겨찾기를 계정에 옮기는 중…</p> : null}
    {state.notice && <p>{state.notice}</p>}
    {state.error && <p role="alert">{state.error} <button type="button" disabled={state.busy} onClick={state.retry}>다시 확인</button></p>}
    {state.saveError && <p>브라우저 저장을 사용할 수 없어 즐겨찾기가 현재 화면에서만 유지돼요.</p>}
  </div>;
}
