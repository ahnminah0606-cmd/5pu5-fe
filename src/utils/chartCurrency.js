import { historyScaleCeiling } from './historyScale.js';
// 표시 전용 환산. 원본 USD 응답·계산/저장·조회 조건은 변경하지 않는다.
export function formatChartPrice(value, currency = 'USD', axis = false) {
  if (!Number.isFinite(value)) return currency === 'KRW' ? '미제공' : '—';
  return currency === 'KRW' ? `₩${Math.round(value).toLocaleString('en-US')}` : `$${value.toFixed(axis ? 1 : 2)}`;
}
// 2026-12-11 | 국가 선택 시 표시 금액이 같으면 가격 범위를 한 번만 표시한다.
export function formatChartPriceRange(min, max, currency = 'USD') {
  const lower = formatChartPrice(min, currency), upper = formatChartPrice(max, currency);
  return lower === upper ? lower : `${lower} – ${upper}`;
}
const scale = (value, factor) => Number.isFinite(value) && Number.isFinite(factor) ? value * factor : null;
export function chartPriceOffer(offer, factor) {
  return offer ? { ...offer, price: scale(offer.price, factor) } : offer;
}
export function chartPriceSeries(series, factor) {
  return series.map(line => ({ ...line, offer: chartPriceOffer(line.offer, factor), rows: line.rows.map(row => {
    const converted = { ...row };
    for (const field of ['min_price','median_price','max_price','p25_price','p75_price']) {
      if (Object.hasOwn(row, field)) converted[field] = scale(row[field], factor);
    }
    return converted;
  }) }));
}

// 원본 USD 축을 먼저 확정하고 축 전체를 환산해 선의 위치를 유지한다.
export function chartDisplayCeiling(rows, offers, factor = 1) {
  return historyScaleCeiling(rows, offers) * factor;
}
