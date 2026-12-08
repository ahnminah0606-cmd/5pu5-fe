// 2026-12-08 | 원가 환율은 BE 값만 쓴다. BE는 은행 조회가 실패해도 마지막으로 받은 고시 환율(전날 값 등)을 준다.
// BE가 받은 값이 하나도 없어 기본값(source: default)을 주거나 호출이 실패하면, FE는 환율을 만들지 않고 직접 입력을 받는다.
export const costFxMissingWarning = Object.freeze({ code: 'FE_FX_UNAVAILABLE', message: '환율을 불러오지 못했어요. 적용할 환율을 직접 입력해 주세요.' });

// 은행 고시 값(오래되었거나 조회 실패로 이전 값을 준 경우 포함)일 때만 환율 칸에 쓸 수 있다.
const usableFx = data => data?.source === 'koreaexim';

// 직접 입력(빈칸으로 지운 경우 포함)·기록 복원 후에는 초기 환율로 덮어쓰지 않는다.
export function applyInitialFx(draft, protectedValue, data) {
  return protectedValue || draft.exchangeRate !== '' || !usableFx(data) ? draft : {...draft,exchangeRate:String(data.fx_krw_per_usd)};
}

// 환율 칸 아래 안내. 쓸 수 있는 BE 환율이면 기준일·출처와 BE 경고(조회 실패, 오래된 고시 등)를 그대로,
// 기본값 응답이나 호출 실패면 직접 입력 안내를 돌려준다. BE 기본값 경고(FX_DEFAULT_USED)는 그 값을 쓰지 않으므로 보이지 않는다.
// 불러오는 중이거나 원가 API가 꺼져 조회하지 않았으면 null.
export function costFxNotice(status, data) {
  if (usableFx(data)) return { label: [data.base_date, data.source_label].filter(Boolean).join(' '), warnings: data.warnings };
  if (data || status === 'error') return { label: null, warnings: [costFxMissingWarning] };
  return null;
}

export function costFxSourceLabel(source, date) {
  if (source === 'koreaexim') return ['은행 고시',date].filter(Boolean).join(' ');
  return {default:'기본값',manual:'직접 입력'}[source] || '';
}
