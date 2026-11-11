// # 2026-11-09 | 데이터 조회 상태의 공통 UI. 재시도는 해당 영역만 다시 조회
export default function PriceDataState({ state, empty = false, children }) {
  if (state.status === 'loading') return <div className="price-data-state" role="status" aria-live="polite">가격 데이터를 불러오는 중…</div>;
  // # 2026-11-10 | 입력 검증 오류는 서버가 제공한 안전한 필드 사유를 기존 오류 영역에 표시
  const validation = state.errorCode === 'INVALID_INPUT' ? (state.details || []).filter(item => typeof item?.reason === 'string').map(item => item.reason).join(' ') : '';
  if (state.status === 'error') return <div className="price-data-state" role="alert"><p>{validation || state.error}</p><button type="button" onClick={state.retry}>다시 시도</button></div>;
  if (empty) return <div className="price-data-state">조건에 맞는 데이터가 없어요.</div>;
  return children;
}
