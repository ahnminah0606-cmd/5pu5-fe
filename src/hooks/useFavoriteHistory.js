// # 2026-11-16 | PRICE-002 상품별 주간 관측 조회. 부분 실패·취소·이전 요청 결과를 격리
import { useEffect, useState } from 'react';
import { getPriceData } from '../services/priceApi.js';
import { loadFavoriteHistories } from '../utils/favoriteGraph.js';
import { retainedHistoryResults } from '../utils/retainedHistory.js';
export default function useFavoriteHistory(offers, query, enabled, revision = 0, { retainMatchingResults = false } = {}) {
  // 로고·색상·사양 갱신으로 같은 상품의 네트워크 요청을 반복하지 않는다.
  const key = JSON.stringify({ revision, targets: offers.map(({ model, offeringId }) => ({ model, offeringId }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))), query });
  const [state, setState] = useState({ key: '', results: [], status: 'loading' });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { targets, query: captured } = JSON.parse(key);
    loadFavoriteHistories(targets, captured, (params, options) => getPriceData('history', params, options), controller.signal)
      .then(results => { if (!controller.signal.aborted) setState({ key, results, status: 'success' }); })
      .catch(() => { if (!controller.signal.aborted) setState({ key, results: [], status: 'error' }); });
    return () => controller.abort();
  }, [key, enabled]);
  return enabled && state.key === key ? state : { results: enabled && retainMatchingResults ? retainedHistoryResults(state, key) : [], status: 'loading' };
}
