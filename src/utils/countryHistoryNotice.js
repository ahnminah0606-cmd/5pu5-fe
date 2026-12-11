export function countryHistoryEmptyReason({ providers, status, excludeOutOfStock, selectedTerm }) {
  if (status !== 'success') return '';
  const configurations = (providers || []).flatMap(provider => provider.configurations || []);
  if (!configurations.length) return '';
  if (configurations.every(item => item.billing_type?.toLowerCase() === 'custom')) {
    return '이 국가 판매처는 가격을 공개하지 않아 추이가 없어요.';
  }
  return excludeOutOfStock || selectedTerm !== null ? '‘재고 있는 상품만’을 끄거나 약정 기간을 바꿔 보세요.' : '';
}

// 2026-12-11 | 국가 선택 시 외부 집계 경계선과 연결선을 숨긴다.
export function countryHistoryDivider(region, boundary) {
  const countrySelected = Boolean(region && region !== 'all');
  return { dividerDate: countrySelected ? null : boundary, joinExternal: !countrySelected && Boolean(boundary) };
}

// 2026-12-11 | 국가 선택 시 실제 시장·외부 이력이 없는 범례는 비활성화한다.
export function historyKindHasData(key, rows, external) {
  return rows.some(row => row.billing_type === key) || external.some(line => line.key === key && line.rows.length > 0);
}
