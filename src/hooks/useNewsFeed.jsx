import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getNewsFeed } from '../services/newsApi.js';
import { getPublicSettings } from '../services/publicSettings.js';

const NewsContext = createContext(null);
const refreshMs = 60_000;

// 2026-12-09 | BE 기사 ID는 예시 기사 ID와 다르므로 읽음 기록을 모드별로 나눈다.
// 같은 키를 쓰면 예시 기사로 만든 기준 목록 때문에 실제 기사 전체가 새 알림으로 뜬다.
// main.jsx가 배포 설정을 읽은 뒤 Provider를 렌더링하므로 모드는 Provider 안에서 정한다.
function newsStorageKeys(mode) {
  return mode === 'api'
    ? { baselineKey: '5pus-news-api-baseline-v1', readPrefix: '5pus-news-api-read-v1:' }
    : { baselineKey: '5pus-news-baseline-v1', readPrefix: '5pus-news-read-v1:' };
}

function readBaseline(baselineKey) {
  try {
    const ids = JSON.parse(localStorage.getItem(baselineKey));
    return Array.isArray(ids) && ids.every(id => typeof id === 'string') ? ids : null;
  } catch { return null; }
}

export function NewsFeedProvider({ children }) {
  const [{ baselineKey, readPrefix }] = useState(() => newsStorageKeys(getPublicSettings().newsDataMode));
  const [articles, setArticles] = useState(null);
  const [failed, setFailed] = useState(false);
  const [readIds, setReadIds] = useState(() => new Set());
  const [arrival, setArrival] = useState(null);
  const baseline = useRef(null);
  const sessionReads = useRef(new Set());

  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    let latest = null;

    function updateReadIds(items) {
      if (baseline.current === null) {
        baseline.current = readBaseline(baselineKey);
        if (baseline.current === null) {
          baseline.current = items.map(article => article.id);
          try { localStorage.setItem(baselineKey, JSON.stringify(baseline.current)); } catch { /* session only */ }
        }
      }
      const read = new Set([...baseline.current, ...sessionReads.current]);
      try {
        for (const { id } of items) if (localStorage.getItem(readPrefix + id)) read.add(id);
      } catch { /* session only */ }
      setReadIds(read);
      return read;
    }

    async function refresh() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        // API 실패는 오류로만 표시하고 예시 기사로 대체하지 않는다. 이전에 받은 목록은 그대로 둔다.
        const items = await getNewsFeed({ signal: controller.signal });
        if (controller.signal.aborted) return;
        const read = updateReadIds(items);
        const previous = new Set(latest?.map(article => article.id));
        const added = items.filter(article => !read.has(article.id) && !previous.has(article.id));
        if (added.length) setArrival(added[0]);
        latest = items;
        setArticles(items);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally { busy = false; }
    }
    function syncRead(event) {
      if (latest && (event.key === baselineKey || event.key?.startsWith(readPrefix))) {
        if (event.key === baselineKey) baseline.current = readBaseline(baselineKey);
        updateReadIds(latest);
      }
    }
    refresh();
    const timer = window.setInterval(refresh, refreshMs);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', syncRead);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', syncRead);
    };
  }, [baselineKey, readPrefix]);
  useEffect(() => {
    if (!arrival) return;
    const timer = setTimeout(() => setArrival(null), 7000);
    return () => clearTimeout(timer);
  }, [arrival]);

  function markRead(id) {
    sessionReads.current.add(id);
    try { localStorage.setItem(readPrefix + id, '1'); } catch { /* session only */ }
    setReadIds(previous => new Set([...previous, id]));
  }

  return <NewsContext.Provider value={{ articles, failed, readIds, markRead, arrival, dismissArrival: () => setArrival(null) }}>{children}</NewsContext.Provider>;
}

export const useNewsFeed = () => useContext(NewsContext);
