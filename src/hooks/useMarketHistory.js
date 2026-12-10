// 2026-12-09 | 외부 주간 시장 추이(BE #140, GET /api/v1/prices/market-history) 조회. 화면 없이 상태만 돌려준다.
// infra가 넣은 GetDeploying 주간 CSV(2025-12~)라 우리 수집(2026-11-24~)보다 앞 기간을 보여 줄 수 있다.
// 통화는 usePriceData가 화면 선택값을 전달한다. FE에서 환율로 재계산하지 않는다.
import usePriceData from './usePriceData.js';
import { marketHistoryQuery } from '../services/priceApi.js';

export default function useMarketHistory(model, { periodMonths = null, contractMonths = null, enabled = true } = {}) {
  return usePriceData('marketHistory', marketHistoryQuery(model, { periodMonths, contractMonths }), { enabled: enabled && Boolean(model) });
}
