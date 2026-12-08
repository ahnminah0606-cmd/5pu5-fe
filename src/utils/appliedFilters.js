// 2026-12-08 | GPU별 가격 필터를 적용한 뒤의 상태. 가격표 목록 탭은 계약 방식을 고를 때만 위쪽 필터에 맞춘다(민아님 A안).
// - filterRevision: 필터를 적용할 때마다 오른다. 가격표 안의 목록 필터(listSelection)는 이 값이 바뀌면 풀린다.
// - tabRevision, comparisonBillingType: 계약 방식을 골랐을 때만 바뀐다. 가격표 탭은 이 둘이 바뀔 때만 위쪽 필터 값으로 돌아간다.
//   그래서 Reserved 탭을 보다가 사업자·수량 같은 다른 필터만 바꾸면 탭은 Reserved로 남는다.

/**
 * @param {object} previous 이 GPU에 지금 적용된 필터 상태
 * @param {object} filters 새로 적용할 필터(필터 패널 값 또는 AI apply_filters를 풀어 쓴 값)
 * @param {object} [options]
 * @param {string} [options.currency] 지금 표시 통화
 * @param {boolean} [options.billingChosen] 계약 방식을 직접 골랐는지. AI가 계약 방식을 지정하면 같은 값이어도 true.
 *   생략하면 계약 방식 값이 바뀌었는지로 판단한다(필터 패널은 모든 칸을 함께 보내서 바뀐 칸만 고른 것으로 본다).
 */
export function applyModelFilters(previous, filters, { currency, billingChosen } = {}) {
  // 요약 API(001)는 '전체'를 지원하지 않아, 전체로 바꾸기 직전의 개별 계약 방식을 기억해 둔다(기존 App 규칙 그대로).
  const summaryBillingType = previous.billingType === 'all' ? previous.summaryBillingType || 'on_demand' : previous.billingType;
  const chosen = billingChosen ?? filters.billingType !== previous.billingType;
  return { ...previous, ...filters, currency, summaryBillingType, filterRevision: (previous.filterRevision || 0) + 1,
    ...(chosen ? { comparisonBillingType: filters.billingType, tabRevision: (previous.tabRevision || 0) + 1 } : {}) };
}
