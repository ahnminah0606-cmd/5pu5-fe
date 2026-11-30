// # 2026-11-13 | PRICE-002: 전체 약정 조회의 동일 주차 행을 기간별 시계열로 분리
import { contractTermLabel } from './contractTerms.js';
export function historySeries(kinds, rows) {
  return kinds.flatMap(kind => {
    const matching = rows.filter(row => row.billing_type === kind.key);
    if (kind.key !== 'RESERVATION') return [{ ...kind, id: kind.key, rows: matching.sort((a, b) => a.date.localeCompare(b.date)) }];
    const terms = [...new Set(matching.map(row => row.reservation_months))];
    return terms.map(term => ({ ...kind, id: `${kind.key}:${term ?? 'unknown'}`,
      label: `${kind.label} · ${term == null ? '약정기간 미확인' : contractTermLabel(term)}`,
      rows: matching.filter(row => row.reservation_months === term).sort((a, b) => a.date.localeCompare(b.date)) }));
  });
}
