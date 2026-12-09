import { useEffect, useId, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useNewsFeed } from '../hooks/useNewsFeed.jsx';
import useNewsAlerts from '../hooks/useNewsAlerts.js';
import { newsDateLabel } from '../services/newsArticles.js';
import NewsAlertItem from './NewsAlertItem.jsx';
import './news-bell.css';

export default function NewsBell() {
  const { articles, failed, readIds, markRead, arrival, dismissArrival } = useNewsFeed();
  const alerts = useNewsAlerts();
  const [open, setOpen] = useState(false), [settingsOpen, setSettingsOpen] = useState(false), [keyword, setKeyword] = useState('');
  const [now, setNow] = useState(Date.now);
  const root = useRef(null), toggle = useRef(null);
  const panelId = useId();
  const accountMode = ['ready', 'checking'].includes(alerts.access);
  const ready = alerts.access === 'ready';
  const unread = articles?.filter(article => !readIds.has(article.id)) ?? [];
  const count = accountMode ? alerts.unreadCount : unread.length;
  const notice = !accountMode && arrival && unread.some(article => article.id === arrival.id) ? arrival : null;
  useEffect(() => { if (!alerts.settings) setKeyword(''); }, [alerts.settings]);
  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [open]);
  // 읽음 처리는 store가 현재 목록에 반영한다. 배지 변경마다 첫 쪽을 다시 읽으면 더보기 목록이 사라진다.
  useEffect(() => { if (open && ready) void alerts.loadNotifications(); }, [open, ready, alerts.accountKey, alerts.loadNotifications]);
  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!root.current.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setOpen(false); toggle.current.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  async function addKeyword(event) {
    event.preventDefault();
    if (await alerts.addKeyword(keyword)) setKeyword('');
  }
  return <div ref={root} className="news-bell">
    <button ref={toggle} type="button" className="news-bell-button" aria-label={count > 0 ? `뉴스 알림, 읽지 않은 기사 ${count}건` : '뉴스 알림'}
      aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => { setOpen(!open); dismissArrival(); }}>
      <Bell size={22} strokeWidth={1.6} aria-hidden="true" />
      {count > 0 && <span className="news-bell-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
    </button>
    {open && <section id={panelId} className="news-bell-panel" aria-label="뉴스 알림">
      <div className="news-bell-heading"><h2>{accountMode ? '키워드 알림' : '뉴스 알림'}</h2>
        {ready && <button type="button" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>키워드 설정</button>}</div>
      {accountMode ? <>
        {!ready && <p role="status">로그인 상태를 확인하는 중이에요.</p>}
        {ready && settingsOpen && <div className="news-alert-settings" aria-label="뉴스 키워드 설정">
          {!alerts.settings ? <p role={alerts.settingsError ? 'alert' : 'status'}>{alerts.settingsError || '설정을 불러오는 중이에요.'}{alerts.settingsError && <button type="button" onClick={alerts.loadSettings}>다시 시도</button>}</p> : <>
            <label className="news-alert-enabled"><input type="checkbox" checked={alerts.settings.enabled} disabled={alerts.saving} onChange={event => alerts.setEnabled(event.target.checked)} />키워드 알림 받기</label>
            <form onSubmit={addKeyword}><label htmlFor={`${panelId}-keyword`}>관심 키워드 ({alerts.settings.keywords.length}/10)</label>
              <div className="news-alert-add"><input id={`${panelId}-keyword`} value={keyword} maxLength={30} placeholder="예: B300, 엔비디아" disabled={alerts.saving || alerts.settings.keywords.length >= 10}
                aria-invalid={!!alerts.fieldError} aria-describedby={`${panelId}-rules`} onChange={event => { setKeyword(event.target.value); alerts.clearErrors(); }} />
                <button type="submit" disabled={alerts.saving || !keyword.trim() || alerts.settings.keywords.length >= 10}>{alerts.saving ? '저장 중…' : '추가'}</button></div>
            </form>
            <small id={`${panelId}-rules`}>2~30자, 최대 10개 · 제목과 매체명에서 찾아요.</small>
            <div className="news-alert-keywords">{alerts.settings.keywords.map(word => <span key={word}>{word}<button type="button" disabled={alerts.saving} aria-label={`${word} 키워드 삭제`} onClick={() => alerts.removeKeyword(word)}>×</button></span>)}</div>
            <small>처음 저장하면 최근 3일 기사도 알림에 포함될 수 있어요.</small>
          </>}
          {(alerts.fieldError || alerts.saveError) && <p role="alert">{alerts.fieldError?.message || alerts.saveError}</p>}
        </div>}
        {ready && <>
          <div className="news-alert-actions"><button type="button" disabled={alerts.listStatus === 'loading'} onClick={alerts.loadNotifications}>새로고침</button>
            <button type="button" disabled={!alerts.notifications.some(row => !row.read) || alerts.markingIds.includes('all')} onClick={alerts.markAllRead}>모두 읽음</button></div>
          {alerts.listStatus === 'loading' && !alerts.notifications.length && <p role="status">알림을 불러오는 중이에요.</p>}
          {alerts.listStatus === 'ready' && !alerts.notifications.length && <p>{alerts.settings?.keywords.length ? '키워드와 맞는 새 알림이 없어요.' : '키워드 설정에서 관심 있는 제품이나 주제를 추가해 보세요.'}</p>}
          {alerts.listError && <p role="alert">{alerts.listError} <button type="button" onClick={alerts.loadNotifications}>다시 시도</button></p>}
          {alerts.unreadError && <p role="alert">{alerts.unreadError} <button type="button" onClick={alerts.refreshUnread}>알림 수 다시 확인</button></p>}
          {!!alerts.notifications.length && <ul>{alerts.notifications.map(item => <NewsAlertItem key={item.id} item={item} articles={articles || []} now={now}
            onRead={id => { toggle.current.focus(); void alerts.markRead(id); }} />)}</ul>}
          {alerts.nextBeforeId != null && <button type="button" disabled={alerts.loadingMore} onClick={alerts.loadMoreNotifications}>{alerts.loadingMore ? '불러오는 중…' : '더 보기'}</button>}
          {alerts.actionError && <p role="alert">{alerts.actionError}</p>}
        </>}
      </> : <>
        {unread.length ? <ul>{unread.map(article => <li key={article.id}><a href={article.url} target="_blank" rel="noopener noreferrer" onClick={() => { toggle.current.focus(); markRead(article.id); }}>
          <strong>{article.title}</strong><small>{article.source} · {newsDateLabel(article)}</small>
        </a></li>)}</ul> : <p>{articles === null ? (failed ? '뉴스를 불러오지 못했어요.' : '뉴스를 불러오는 중이에요.') : '새 기사가 없어요.'}</p>}
      </>}
      <a className="news-bell-all" href="#gpu-news" onClick={() => setOpen(false)}>전체 뉴스 보기</a>
    </section>}
    <div role="status">{notice && !open && <a className="news-bell-toast" href={notice.url} target="_blank" rel="noopener noreferrer" onClick={() => markRead(notice.id)}><small>새 뉴스</small><strong>{notice.title}</strong></a>}</div>
  </div>;
}
