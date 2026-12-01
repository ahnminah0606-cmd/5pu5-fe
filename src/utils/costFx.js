// 직접 입력(빈칸으로 지운 경우 포함)·기록 복원 후에는 초기 환율로 덮어쓰지 않는다.
export function applyInitialFx(draft, protectedValue, data) {
  return protectedValue || draft.exchangeRate !== '' || data.source === 'default' ? draft : {...draft,exchangeRate:String(data.fx_krw_per_usd)};
}
export function costFxSourceLabel(source, date) {
  if (source === 'koreaexim') return ['은행 고시',date].filter(Boolean).join(' ');
  return {default:'기본값',manual:'직접 입력'}[source] || '';
}

// BE 호출 실패나 서버 기본값 응답은 회색 예시를 유지하고 계산에만 기본 환율을 쓴다.
// 화면 초안은 비워 두며, 직접 지운 칸이나 복원된 값은 이 규칙으로 채우지 않는다.
export function costDraftWithFxFallback(draft, status, protectedValue, data) {
  return (status === 'error' || (status === 'success' && data?.source === 'default')) && !protectedValue && draft.exchangeRate === ''
    ? {...draft,exchangeRate:'1440'} : draft;
}
