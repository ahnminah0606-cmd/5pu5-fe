// 최근 Reserved 관측일의 상품 수로 기간 하나를 고른다. 조회 기간 중 약정기간을 바꿔 이어 붙이지 않는다.
export function representativeReservedTerm(rows) {
  const reserved = rows.filter(row => row.billing_type === 'RESERVATION');
  const latest = reserved.map(row => row.date).sort().at(-1);
  const candidates = reserved.filter(row => row.date === latest);
  candidates.sort((a,b) => (b.offering_count ?? 0) - (a.offering_count ?? 0)
    || (a.reservation_months ?? Infinity) - (b.reservation_months ?? Infinity));
  return candidates[0]?.reservation_months ?? null;
}
