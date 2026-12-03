import { useEffect, useRef, useState } from 'react';
import './landing-price-story.css';

export default function LandingPriceStory() {
  const frame = useRef(null);
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => { setReduced(preference.matches); if (preference.matches) { setPlaying(false); setStage(2); } };
    update(); preference.addEventListener('change', update);
    if (preference.matches || !('IntersectionObserver' in window)) return () => preference.removeEventListener('change', update);
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      setPlaying(true); observer.disconnect();
    }, { threshold: 0.3 });
    observer.observe(frame.current);
    return () => { observer.disconnect(); preference.removeEventListener('change', update); };
  }, []);
  useEffect(() => {
    if (!playing || reduced) return;
    const timer = window.setTimeout(() => {
      if (stage < 2) setStage(stage + 1);
      else setPlaying(false);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [stage, playing, reduced]);
  const labels = ['흩어진 가격표를 모아', '같은 기준으로 비교하고', '우리 비용까지 함께'];
  return <section id="landing-story" ref={frame} className={`price-story${playing ? ' is-playing' : ''}`} aria-label="5PUS가 가격 비교를 돕는 과정">
    <div className="price-story-toolbar"><p>가격표에서, 제안의 근거까지</p><button type="button" onClick={() => {
      if (playing) setPlaying(false);
      else if (stage === 2) { setStage(0); setPlaying(true); }
      else setPlaying(true);
    }} disabled={reduced}>{playing ? '일시정지' : stage === 2 ? '다시 보기' : '재생'}</button></div>
    <div className="price-story-flow">
      <article className={`price-story-stage story-sources${stage === 0 ? ' is-current' : ''}${stage > 0 ? ' is-complete' : ''}`}>
        <h2>{labels[0]}</h2>
        <div className="story-source-stack" aria-label="사업자마다 다른 계약 조건과 가격표">
          {['A', 'B', 'C'].map((letter, index) => <div className={`story-source-sheet sheet-${index}`} key={letter}>
            <div className="story-sheet-head"><span className="story-provider-icon"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="5" width="10" height="10" rx="2"/><path d="M7 2v3m6-3v3M7 15v3m6-3v3M2 7h3m-3 6h3m10-6h3m-3 6h3"/></svg></span><strong>사업자 {letter}</strong><span className="story-price-symbol">$</span></div>
            <span className="story-contract">{['On-Demand', 'Reserved · 1년', 'Reserved · 3년'][index]}</span>
            <div className="story-sheet-lines" aria-hidden="true"><i/><i/><i/></div>
          </div>)}
        </div>
        <p>여러 사업자의 GPU 가격과 계약 조건</p>
      </article>
      <div className={`story-connector${stage > 0 ? ' is-connected' : ''}`} aria-hidden="true"><span/></div>
      <article className={`price-story-stage story-normalized${stage === 1 ? ' is-current' : ''}${stage > 1 ? ' is-complete' : ''}`}>
        <h2>{labels[1]}</h2>
        <div className="story-comparison-window">
          <div className="story-window-top"><img src="/assets/story/wordmark.svg" width="50" height="16" alt="5PUS"/><span>상품 비교</span></div>
          <div className="story-unit">GPU <strong>1장</strong><span>·</span><strong>1시간</strong></div>
          <div className="story-mini-table"><div><span>상품</span><strong>A</strong><strong>B</strong><strong>C</strong></div><div><span>GPU</span><span>동일 모델</span><span>동일 모델</span><span>동일 모델</span></div><div><span>계약</span><i/><i/><i/></div><div><span>단가</span><i/><i/><i/></div></div>
          <div className="story-scan" aria-hidden="true"/>
        </div>
        <p>같은 단위로, 조건의 차이까지 확인</p>
      </article>
      <div className={`story-connector${stage > 1 ? ' is-connected' : ''}`} aria-hidden="true"><span/></div>
      <article className={`price-story-stage story-decision${stage === 2 ? ' is-current' : ''}`}>
        <h2>{labels[2]}</h2>
        <div className="story-decision-window">
          <div className="story-window-top"><strong>고객 제안가 검토</strong><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12 4 4 8-9"/></svg></div>
          <div className="story-price-bar"><span>시장 가격</span><div><i/></div></div>
          <div className="story-price-bar cost-bar"><span>우리 원가</span><div><i/></div></div>
          <div className="story-proposal"><span>조건과 비용을 반영한</span><strong>제안할 가격의 근거</strong><div className="story-proposal-line" aria-hidden="true"/></div>
        </div>
        <p>시장 가격에 원가를 더해 판단</p>
      </article>
    </div>
    <p className="price-story-caption">서비스 이용 흐름을 표현한 그림입니다.</p>
  </section>;
}
