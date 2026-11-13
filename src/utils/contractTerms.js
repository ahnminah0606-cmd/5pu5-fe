// # 2026-11-13 | 약정기간은 1 이상 정수. 기간 미확인 상품을 12개월로 추정하지 않음
export const validContractMonths = value => Number.isInteger(value) && value > 0;
export const contractTermLabel = months => months % 12 === 0 ? `${months / 12}년` : `${months}개월`;
export function reservedTermOptions(metadata) {
  return metadata?.billing_types.find(item => item.code === 'reserved')?.contract_months || [];
}
export function selectedReservedTerm(options, value, useDefault = false) {
  const months = Number(value);
  return options.includes(months) ? months : useDefault ? options[0] ?? null : null;
}
