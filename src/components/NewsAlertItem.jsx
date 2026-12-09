import { newsNotification } from '../utils/newsNotification.js';

export default function NewsAlertItem({ item, articles, now, onRead }) {
  const copy = newsNotification(item, articles, now);
  return <li data-read={item.read} className="news-alert-item">
    <a href={item.article.url} target="_blank" rel="noopener noreferrer" title={copy.originalTitle} onClick={() => onRead(item.id)}>
      <strong>{!item.read && <span className="sr-only">읽지 않음 · </span>}{copy.heading}</strong>
      <span className="news-alert-summary">{copy.description}</span>
      <small className="news-alert-meta">
        {copy.keywordLabel && <>{copy.keywordLabel}<span aria-hidden="true"> · </span></>}
        {copy.source}
        {copy.age && <><span aria-hidden="true"> · </span><time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}>{copy.age}</time></>}
      </small>
    </a>
  </li>;
}
