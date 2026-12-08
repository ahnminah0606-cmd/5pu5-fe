// 2026-12-04 | 견적 화면 공통 조회 상태. 조건이 바뀌면 이전 요청을 취소하고, 오류를 다른 데이터로 채우지 않는다.
import { useEffect, useRef, useState } from 'react';
export default function useApiResource(load, deps, { enabled = true, keepPrevious = false, delayMs = 0 } = {}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: enabled ? 'loading' : 'idle', data: null, error: null });
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    if (!enabled) { setState({ status: 'idle', data: null, error: null }); return; }
    const controller = new AbortController();
    setState(previous => ({ status: 'loading', data: keepPrevious ? previous.data : null, error: null }));
    const timer = setTimeout(() => {
      Promise.resolve().then(() => loader.current(controller.signal)).then(data => {
        if (!controller.signal.aborted) setState({ status: 'success', data, error: null });
      }).catch(error => {
        if (!controller.signal.aborted) setState(previous => ({ status: 'error', data: keepPrevious ? previous.data : null, error }));
      });
    }, delayMs);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [...deps, attempt, enabled]);
  return { ...state, retry: () => setAttempt(value => value + 1), replace: data => setState({ status: 'success', data, error: null }) };
}
