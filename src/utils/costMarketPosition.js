import { costCustomPrice } from './costRequest.js';
const price = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;

// 환율 환산이나 원가 산식은 수행하지 않는다. BE의 원화 값과 사용자 선택을 비교한다.
export function costMarketPosition(result, strategy, customPrice) {
  const selected = strategy === 'custom' ? costCustomPrice(customPrice)
    : result.strategies?.find(item => item.strategy === strategy)?.price_krw;
  const selectedPrice = price(selected) && (strategy !== 'custom' || selected > 0) ? selected : null;
  const market = result.market;
  if (!market) return { status: 'empty', selectedPrice };
  const values = market.prices_krw;
  if (market.billing_type !== 'on_demand' || !values || !price(values.min) || !price(values.max) || values.min > values.max
    || market.sample_count === 0) return { status: 'unavailable', selectedPrice };
  let previous = values.min;
  for (const key of ['p25', 'median', 'p75']) {
    if (values[key] == null) continue;
    if (!price(values[key]) || values[key] < previous || values[key] > values.max) return { status: 'unavailable', selectedPrice };
    previous = values[key];
  }
  const cost = price(result.cost_per_gpu_hour_krw) ? result.cost_per_gpu_hour_krw : null;
  const points = [values.min, values.max, cost, selectedPrice].filter(price);
  const low = Math.min(...points), high = Math.max(...points);
  const position = value => high === low ? 50 : (value - low) / (high - low) * 100;
  let comparison = '';
  if (selectedPrice !== null) {
    comparison = selectedPrice < values.min ? '시장 최저가보다 낮아요.'
      : selectedPrice > values.max ? '시장 최고가보다 높아요.'
        : values.min === values.max ? '수집된 시장 가격과 같아요.'
          : selectedPrice === values.min ? '시장 최저가와 같아요.'
            : selectedPrice === values.max ? '시장 최고가와 같아요.'
              : values.median == null ? '시장 가격 범위 안에 있어요.'
                : selectedPrice < values.median ? '시장 중앙값보다 낮아요.'
                  : selectedPrice > values.median ? '시장 중앙값보다 높아요.' : '시장 중앙값과 같아요.';
  }
  return { status: 'ready', selectedPrice, cost, values, low, high, position, comparison };
}
