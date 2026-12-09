export const priceCurrencies = ['USD', 'KRW'];
export function priceCurrency(data) {
  const currency = data.currency || (data.unit === 'KRW/GPU-hour' ? 'KRW' : 'USD');
  if (!priceCurrencies.includes(currency) || (data.unit != null && data.unit !== `${currency}/GPU-hour`)) throw new Error('가격 통화 형식을 확인할 수 없어요.');
  return currency;
}
export function configurationPrice(row, currency = row?.currency || 'USD') {
  if (!row) return null;
  if (Object.hasOwn(row, 'normalized_price_per_gpu_hour')) return row.normalized_price_per_gpu_hour;
  return currency === 'USD' ? row.normalized_price_usd_per_gpu_hour ?? null : null;
}
export function configurationNodePrice(row, currency = row?.currency || 'USD') {
  if (!row) return null;
  if (Object.hasOwn(row, 'node_price_per_hour')) return row.node_price_per_hour;
  return currency === 'USD' ? row.node_price_usd_per_hour ?? null : null;
}
export function displayPrice(value, currency = 'USD') {
  return Number.isFinite(value) ? currency === 'KRW' ? `₩${Math.round(value).toLocaleString('en-US')}` : `$${value.toFixed(2)}` : currency === 'KRW' ? '원화 없음' : '견적 문의';
}
export function currencyQuery(resource, query, currency) {
  // 2026-12-08 | 통화 점검·환율 추이(BE #123)도 가격 통화가 없는 조회다.
  // 2026-12-09 | 외부 주간 시장 추이(BE #140)는 USD만 있어 화면 통화를 붙이지 않는다(붙이면 400).
  if (['models', 'collectionStatus', 'currencyChecks', 'fxHistory', 'marketHistory'].includes(resource)) { const { currency: ignored, ...rest } = query; return rest; }
  return { ...query, currency: query.currency || currency };
}
