import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { parseNewsFeed } from '../services/newsArticles.js';

const NewsContext = createContext(null);
const baselineKey = '5pus-news-baseline-v1';
const readPrefix = '5pus-news-read-v1:';
const refreshMs = 60_000;

function readBaseline() {
  try {
    const ids = JSON.parse(localStorage.getItem(baselineKey));
    return Array.isArray(ids) && ids.every(id => typeof id === 'string') ? ids : null;
  } catch { return null; }
}

export function NewsFeedProvider({ children }) {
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
        baseline.current = readBaseline();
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
        const response = await fetch('/news-articles.json', { cache: 'no-cache', signal: controller.signal });
        if (!response.ok) throw new Error('뉴스 목록을 불러올 수 없어요.');
        const items = parseNewsFeed(await response.json());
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
        if (event.key === baselineKey) baseline.current = readBaseline();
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
  }, []);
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
