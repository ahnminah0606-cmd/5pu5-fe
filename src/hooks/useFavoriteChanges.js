// # 2026-11-16 | 추가 선 조회 오류가 기존 시장 그래프를 가리지 않도록 별도 상태 관리
import { useEffect, useState } from 'react';
import { getPriceData } from '../services/priceApi.js';
import { loadFavoriteChanges } from '../utils/favoriteGraph.js';
export default function useFavoriteChanges(offers, query, enabled) {
  const key = JSON.stringify({ providers: [...new Set(offers.map(offer => offer.providerId).filter(Boolean))].sort(), query });
  const [state, setState] = useState({ key: '', results: [], status: 'loading' });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { providers, query: captured } = JSON.parse(key);
    loadFavoriteChanges(providers, captured, (params, options) => getPriceData('changes', params, options), controller.signal)
      .then(results => { if (!controller.signal.aborted) setState({ key, results, status: 'success' }); })
      .catch(() => { if (!controller.signal.aborted) setState({ key, results: [], status: 'error' }); });
    return () => controller.abort();
  }, [key, enabled]);
  return enabled && state.key === key ? state : { results: [], status: 'loading' };
}
