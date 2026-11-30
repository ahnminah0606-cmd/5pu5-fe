// # 2026-11-13 | 약정기간은 1 이상 정수. 기간 미확인 상품을 12개월로 추정하지 않음
export const validContractMonths = value => Number.isInteger(value) && value > 0;
export const contractTermLabel = months => months % 12 === 0 ? `${months / 12}년` : `${months}개월`;
export function reservedTermOptions(metadata) {
  return metadata?.billing_types.find(item => item.code === 'reserved')?.contract_months || [];
}
export function selectedReservedTerm(options, value, useDefault = false) {
  // # 2026-11-13 | PRICE-001 전체 약정기간 선택은 기본 기간으로 치환하지 않고 조건 생략
  if (value === 'all') return null;
  const months = Number(value);
  return options.includes(months) ? months : useDefault ? options[0] ?? null : null;
}
