// # 2026-11-16 | 필터와 독립적인 PRICE-004 조회를 목록과 그래프에 공유. 가격·목록 상태는 저장하지 않음
import { useEffect, useState } from 'react';
import { getPriceData } from '../services/priceApi.js';
import { loadFavoriteDetails } from '../utils/favoriteListingStatus.js';
export default function useFavoriteDetails(favorites, model) {
  const key = JSON.stringify(favorites.filter(item => model == null || item.model === model).map(item => ({ model: item.model, offeringId: item.id }))
    .sort((a, b) => a.offeringId.localeCompare(b.offeringId)));
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ key: '', attempt: -1, status: 'loading', results: [] });
  useEffect(() => {
    const targets = JSON.parse(key);
    if (!targets.length) return;
    const controller = new AbortController();
    loadFavoriteDetails(targets, (query, options) => getPriceData('offering', query, options), controller.signal)
      .then(results => { if (!controller.signal.aborted) setState({ key, attempt, status: 'success', results }); })
      .catch(() => { if (!controller.signal.aborted) setState({ key, attempt, status: 'error', results: [] }); });
    return () => controller.abort();
  }, [key, attempt]);
  const current = key === '[]' ? { status: 'success', results: [] }
    : state.key === key && state.attempt === attempt ? state : { status: 'loading', results: [] };
  return { ...current, retry: () => setAttempt(value => value + 1) };
}
