// # 2026-11-09 | 영역별 로딩·오류·재시도. 이전 조건 응답은 취소하고 화면에서 즉시 제외
import { useEffect, useState } from 'react';
import { getPriceData } from '../services/priceApi.js';

export default function usePriceData(resource, query, { enabled = true } = {}) {
  const key = `${resource}:${JSON.stringify(query)}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ key: '', attempt: -1, status: 'loading', data: null, error: '' });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState({ key, attempt, status: 'loading', data: null, error: '' });
    const parsed = JSON.parse(key.slice(key.indexOf(':') + 1));
    getPriceData(resource, parsed, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ key, attempt, status: 'success', data, error: '' });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ key, attempt, status: 'error', data: null, error: error.message, errorCode: error.code || null, httpStatus: error.status || null, details: error.details || [] });
    });
    return () => controller.abort();
  }, [key, resource, attempt, enabled]);
  const current = state.key === key && state.attempt === attempt ? state : { status: 'loading', data: null, error: '' };
  return { ...(enabled ? current : { status: 'loading', data: null, error: '' }), retry: () => setAttempt(value => value + 1) };
}
