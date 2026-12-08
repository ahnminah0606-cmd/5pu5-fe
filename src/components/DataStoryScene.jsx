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
export default function DataStoryScene({ kind, active, snapshot, news, portal }) {
  const sectionRef = useRef(null);
  const intro = kind === 'intro';
  useEffect(() => {
    if (!active || (intro && portal)) return;
    return createDataStoryMotion(sectionRef.current, intro ? 1 : -1);
  }, [active, intro, !!portal]);

  return <section ref={sectionRef} id={intro ? 'workspace-home' : undefined} className={`data-story-scene data-story-${kind}${intro && news ? ' data-story-has-news' : ''}`} hidden={!active}
    aria-label={intro ? 'GPU, 흐름을 읽다' : '5PUS 마무리'}>
    {intro && snapshot}
    <div className="data-story-sticky">
      <div className="data-story-stage">
        {intro ? <>
          {portal || <>
          <div className="data-story-copy data-story-headline"><div><StoryPhrase as="span" text="GPU," /><StoryPhrase as="h1" text="흐름을 읽다" delay={240} /></div></div>
          <div className="data-story-mascot" aria-hidden="true"><img src="/assets/story/mascot.svg" width="160" height="160" alt="" draggable="false" /></div>
          </>}
          {news}
        </> : <>
          <div className="data-story-copy data-story-brand"><img src="/assets/story/wordmark.svg" width="500" height="180" alt="5PUS" /></div>
          <div className="data-story-cat" aria-hidden="true"><div className="data-story-cat-sprite" /></div>
        </>}
      </div>
    </div>
  </section>;
}
