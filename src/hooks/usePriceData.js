// # 2026-11-09 | 영역별 로딩·오류·재시도. 이전 조건 응답은 취소하고 화면에서 즉시 제외
import { useEffect, useState } from 'react';
import { useChartCurrency } from '../components/ChartCurrencyToggle.jsx';
import { currencyQuery } from '../utils/priceCurrency.js';
import { getPriceData } from '../services/priceApi.js';

export default function usePriceData(resource, query, { enabled = true, delayMs = 0 } = {}) {
  const display = useChartCurrency();
  const effectiveQuery = currencyQuery(resource, query, resource === 'offering' ? 'USD' : display.currency);
  const key = `${resource}:${JSON.stringify(effectiveQuery)}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ key: '', attempt: -1, status: 'loading', data: null, error: '' });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState({ key, attempt, status: 'loading', data: null, error: '' });
    const parsed = JSON.parse(key.slice(key.indexOf(':') + 1));
    // # 2026-11-13 | 연속 필터 조작은 대기 후 조회하고 이전 조건은 타이머와 요청 모두 취소
    const timer = setTimeout(() => getPriceData(resource, parsed, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ key, attempt, status: 'success', data, error: '' });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ key, attempt, status: 'error', data: null, error: error.message, errorCode: error.code || null, httpStatus: error.status || null, details: error.details || [] });
    }), delayMs);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, resource, attempt, enabled, delayMs]);
  const current = state.key === key && state.attempt === attempt ? state : { status: 'loading', data: null, error: '' };
  return { ...(enabled ? current : { status: 'loading', data: null, error: '' }), retry: () => setAttempt(value => value + 1) };
}
