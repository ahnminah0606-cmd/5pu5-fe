// # 2026-11-17 | 4초마다 시계처럼 전환. 호버·포커스·화면 이탈·일시정지에는 현재 순위를 유지
import { useEffect, useRef, useState } from 'react';
import ProviderLogo from './ProviderLogo.jsx';
import { nextProviderFrame, providerRotationMs } from '../utils/summaryPresentation.js';

export default function SummaryProviderTicker({ entries }) {
  const root = useRef(null);
  const [frame, setFrame] = useState({ index: 0, previous: null, sequence: 0 });
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (!root.current) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motionChanged = () => setReduced(preference.matches);
    const visibilityChanged = () => setHidden(document.visibilityState === 'hidden');
    motionChanged(); visibilityChanged();
    preference.addEventListener('change', motionChanged);
    document.addEventListener('visibilitychange', visibilityChanged);
    let observer;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(items => setVisible(items.some(item => item.isIntersecting)), { threshold: .2 });
      observer.observe(root.current);
    } else setVisible(true);
    return () => { observer?.disconnect(); preference.removeEventListener('change', motionChanged); document.removeEventListener('visibilitychange', visibilityChanged); };
  }, []);
  const advance = () => setFrame(current => nextProviderFrame(current, entries.length));
  useEffect(() => {
    if (entries.length < 2 || paused || hovered || focused || !visible || hidden || reduced) return;
    const timer = setInterval(() => setFrame(current => nextProviderFrame(current, entries.length)), providerRotationMs);
    return () => clearInterval(timer);
  }, [entries.length, paused, hovered, focused, visible, hidden, reduced]);
  useEffect(() => {
    if (frame.previous === null) return;
    const timer = setTimeout(() => setFrame(current => ({ ...current, previous: null })), 420);
    return () => clearTimeout(timer);
  }, [frame.sequence, frame.previous]);
  const entry = entries[frame.index];
  if (!entry) return null;
  function contents(item) {
    return <><span className="summary-provider-rank">{item.tied ? '공동 ' : ''}{item.rank}위</span>
      <ProviderLogo id={item.providerId} name={item.name} logo={item.logo} />
      <span className="summary-provider-name">{item.name}</span><span className="summary-provider-price">${item.price.toFixed(2)}</span></>;
  }
  const caption = `${entry.tied ? '공동 ' : ''}${entry.rank}위 ${entry.name}, GPU 1장 1시간 ${entry.price.toFixed(2)}달러`;
  const rowClass = `summary-provider-row${frame.sequence ? ' is-entering' : ''}`;
  return <div ref={root} className="summary-provider-ticker" role="group" aria-label="가격순 사업자 최대 3곳" data-paused={paused} data-reduced-motion={reduced}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <div className="summary-provider-viewport" aria-live="off">
      {frame.previous !== null && !reduced && <span key={`previous:${frame.sequence}`} className="summary-provider-row is-leaving" aria-hidden="true">{contents(entries[frame.previous])}</span>}
      {entry.sourceUrl ? <a key={frame.sequence} className={rowClass} href={entry.sourceUrl} target="_blank" rel="noreferrer"
        aria-label={`${caption}. 가격 수집 출처 새 탭에서 보기`} title={`${caption} · 가격 수집 출처`}>{contents(entry)}</a>
        : <span key={frame.sequence} className={rowClass} title={caption}>{contents(entry)}</span>}
    </div>
    {entries.length > 1 && <div className="summary-provider-controls">
      {!reduced && <button type="button" aria-pressed={paused} aria-label={paused ? '사업자 순위 자동 전환 재생' : '사업자 순위 자동 전환 일시정지'}
        title={paused ? '자동 전환 재생' : '자동 전환 일시정지'} onClick={() => setPaused(value => !value)}>{paused ? '▷' : 'Ⅱ'}</button>}
      <button type="button" aria-label="다음 사업자 순위 보기" title="다음 순위" onClick={advance}>›</button>
    </div>}
  </div>;
}
