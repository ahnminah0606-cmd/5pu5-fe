import { useEffect, useId, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useNewsFeed } from '../hooks/useNewsFeed.jsx';
import { newsDateLabel } from '../services/newsArticles.js';
import './news-bell.css';

export default function NewsBell() {
  const { articles, failed, readIds, markRead, arrival, dismissArrival } = useNewsFeed();
  const [open, setOpen] = useState(false);
  const root = useRef(null), toggle = useRef(null);
  const panelId = useId();
  const unread = articles?.filter(article => !readIds.has(article.id)) ?? [];
  const notice = arrival && unread.some(article => article.id === arrival.id) ? arrival : null;

  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!root.current.contains(event.target)) setOpen(false); };
    const escape = event => {
      if (event.key === 'Escape') { setOpen(false); toggle.current.focus(); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return <div ref={root} className="news-bell">
    <button ref={toggle} type="button" className="news-bell-button" aria-label={unread.length ? `뉴스 알림, 읽지 않은 기사 ${unread.length}건` : '뉴스 알림'}
      aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => { setOpen(!open); dismissArrival(); }}>
      <Bell size={22} strokeWidth={1.6} aria-hidden="true" />
      {unread.length > 0 && <span className="news-bell-count" aria-hidden="true">{unread.length > 99 ? '99+' : unread.length}</span>}
    </button>
    {open && <section id={panelId} className="news-bell-panel" aria-label="뉴스 알림">
      <h2>뉴스 알림</h2>
      {unread.length ? <ul>{unread.map(article => <li key={article.id}>
        <a href={article.url} target="_blank" rel="noopener noreferrer" onClick={() => { toggle.current.focus(); markRead(article.id); }}>
          <strong>{article.title}</strong><small>{article.source} · {newsDateLabel(article)}</small>
        </a>
      </li>)}</ul> : <p>{articles === null ? (failed ? '뉴스를 불러오지 못했어요.' : '뉴스를 불러오는 중이에요.') : '새 기사가 없어요.'}</p>}
      <a className="news-bell-all" href="#gpu-news" onClick={() => setOpen(false)}>전체 뉴스 보기</a>
    </section>}
    <div role="status">{notice && !open && <a className="news-bell-toast" href={notice.url} target="_blank" rel="noopener noreferrer" onClick={() => markRead(notice.id)}><small>새 뉴스</small><strong>{notice.title}</strong></a>}</div>
  </div>;
}
