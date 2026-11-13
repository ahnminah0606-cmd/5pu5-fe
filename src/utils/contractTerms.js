// # 2026-11-13 | 005에 없는 약정은 전송하지 않음. 기간 미확인 상품을 12개월로 추정하지 않음
export function reservedTermOptions(metadata) {
  return metadata?.billing_types.find(item => item.code === 'reserved')?.contract_months || [];
}
export function selectedReservedTerm(options, value, useDefault = false) {
  const months = Number(value);
  return options.includes(months) ? months : useDefault ? options[0] ?? null : null;
}
