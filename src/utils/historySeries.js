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

// 2026-12-09 | 외부 주간 시장 추이(BE #140)를 그래프 선으로 바꾼다. 우리 수집 선과 섞지 않도록 id·external·출처를 붙인다.
// 화면 표시 여부(범례 켜기·끄기)와 원화 화면 처리는 그리는 쪽이 정한다. 값은 USD 그대로 두고 환산하지 않는다.
export function marketHistorySeries(kinds, data, contractMonths = null) {
  if (!data?.source || !Array.isArray(data.rows)) return [];
  const rows = data.rows.filter(row => row.billing_type !== 'RESERVATION' || contractMonths == null || row.reservation_months === contractMonths);
  return historySeries(kinds, rows).filter(line => line.rows.length).map(line => ({ ...line, id: `external:${line.id}`,
    label: `${data.source.name} 주간 · ${line.label}`, external: true, interval: 'weekly', currency: data.currency, source: data.source,
    latestDate: data.latest_date }));
}

// Join only matching contract series at the source boundary; keep real dates and values.
export function joinedMarketHistory(current, historical, boundary) {
  const keys = new Set([...current.map(line => line.id), ...historical.map(line => line.id.replace(/^external:/, ''))]);
  return [...keys].map(id => {
    const recent = current.find(line => line.id === id);
    const past = historical.find(line => line.id === `external:${id}`);
    const rows = [
      ...(past?.rows ?? []).filter(row => row.date < boundary).map(row => ({...row, external:true})),
      ...(recent?.rows ?? []).filter(row => !past || row.date >= boundary),
    ].sort((a,b) => a.date.localeCompare(b.date));
    return {...(recent || past), id, external:false, interval:'weekly', rows};
  });
}

// 최신 관측일에서 상품 수가 가장 많은 약정을 대표로 고른다. 동수면 짧은 약정을 쓴다.
export function representativeReservedTerm(rows) {
  const reserved = rows.filter(row => row.billing_type === 'RESERVATION' && row.reservation_months != null && Number.isFinite(row.offering_count));
  if (!reserved.length) return null;
  const latest = reserved.reduce((date, row) => row.date > date ? row.date : date, '');
  return reserved.filter(row => row.date === latest).sort((a, b) => b.offering_count - a.offering_count || a.reservation_months - b.reservation_months)[0].reservation_months;
}
