import { useEffect, useRef } from 'react';
import { createDataStoryMotion } from '../utils/dataStoryMotion.js';
import './data-story.css';

function StoryPhrase({ as: Tag, text, delay = 0 }) {
  return <Tag className="data-story-phrase" aria-label={text}>
    {Array.from(text).map((character, index) => <span key={index} className="data-story-character" aria-hidden="true"
      style={{ '--speech-character-delay': `${delay + index * 45}ms` }}>{character === ' ' ? '\u00a0' : character}</span>)}
  </Tag>;
}

// # 2026-11-25 | 데이터 영역 밖에서만 재생하는 시작·마무리 장면.
// 숨겨진 원가 화면 뒤에서는 RAF·관찰자를 실행하지 않는다.
export default function DataStoryScene({ kind, active }) {
  const sectionRef = useRef(null);
  const intro = kind === 'intro';
  useEffect(() => {
    if (!active) return;
    return createDataStoryMotion(sectionRef.current, intro ? 1 : -1);
  }, [active, intro]);

  return <section ref={sectionRef} className={`data-story-scene data-story-${kind}`} hidden={!active}
    aria-label={intro ? 'GPU, 흐름을 읽다' : '5PUS 마무리'}>
    <div className="data-story-sticky">
      <div className="data-story-stage">
        {intro ? <>
          <div className="data-story-copy data-story-headline"><div><StoryPhrase as="span" text="GPU," /><StoryPhrase as="h1" text="흐름을 읽다" delay={240} /></div></div>
          <div className="data-story-mascot" aria-hidden="true"><img src="/assets/story/mascot.svg" width="160" height="160" alt="" draggable="false" /></div>
          <div className="data-story-controls">
            <span className="data-story-scroll-note">스크롤해 보세요</span>
            <a href="#price-history">자료 바로 보기</a>
          </div>
        </> : <>
          <div className="data-story-copy data-story-brand"><img src="/assets/story/wordmark.svg" width="500" height="180" alt="5PUS" /></div>
          <div className="data-story-cat" aria-hidden="true"><div className="data-story-cat-sprite" /></div>
          <div className="data-story-controls"><span /><button type="button" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>처음으로</button></div>
        </>}
      </div>
    </div>
  </section>;
}
