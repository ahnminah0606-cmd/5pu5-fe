import { useEffect, useRef, useState } from 'react';
import { getNewsPage } from '../services/newsApi.js';

// 모델별 페이지를 분리하고 탭 변경 전의 늦은 응답을 섞지 않는다.
const empty = model => ({ model, articles: null, status: 'loading', nextBeforeId: null, moreStatus: 'idle', error: null });
export default function useNewsPages(model) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState(() => empty(model));
  const request = useRef(null);
  useEffect(() => {
    const current = { model, controller: new AbortController(), busy: true, cursor: null };
    request.current = current;
    setState(empty(model));
    getNewsPage({ model, signal: current.controller.signal }).then(page => {
      if (current.controller.signal.aborted) return;
      current.cursor = page.nextBeforeId;
      setState({ model, articles: page.articles, status: 'success', nextBeforeId: page.nextBeforeId, moreStatus: 'idle', error: null });
    }).catch(error => {
      if (!current.controller.signal.aborted) setState({ ...empty(model), status: 'error', error });
    }).finally(() => { current.busy = false; });
    return () => current.controller.abort();
  }, [model, revision]);

  async function loadMore() {
    const current = request.current;
    if (!current || current.model !== model || current.busy || current.cursor === null || current.controller.signal.aborted) return;
    current.busy = true;
    setState(previous => ({ ...previous, moreStatus: 'loading', error: null }));
    try {
      const page = await getNewsPage({ model, beforeId: current.cursor, signal: current.controller.signal });
      if (current.controller.signal.aborted) return;
      current.cursor = page.nextBeforeId;
      setState(previous => {
        const seen = new Set(previous.articles.map(article => article.id));
        return { ...previous, articles: [...previous.articles, ...page.articles.filter(article => !seen.has(article.id))],
          nextBeforeId: page.nextBeforeId, moreStatus: 'idle', error: null };
      });
    } catch (error) {
      if (!current.controller.signal.aborted) setState(previous => ({ ...previous, moreStatus: 'error', error }));
    } finally { current.busy = false; }
  }
  // effect가 실행되기 전의 렌더에서도 이전 모델 목록·커서를 노출하지 않는다.
  return { ...(state.model === model ? state : empty(model)), loadMore, retry: () => setRevision(value => value + 1) };
}
