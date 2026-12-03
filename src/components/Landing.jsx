import { useEffect, useRef, useState } from 'react';
import { BarChart3, SlidersHorizontal, Calculator, MessageCircle, Check, Pause, Play, Star, FileSpreadsheet } from 'lucide-react';
import './landing.css';

function Chip({ className = '' }) {
  return <svg className={`lp-chip ${className}`} viewBox="0 0 120 120" fill="none" aria-hidden="true"><rect x="25" y="25" width="70" height="70" rx="17"/><rect x="40" y="40" width="40" height="40" rx="8"/>{[38,60,82].map(n=><g key={n}><path d={`M${n} 12v13M${n} 95v13M12 ${n}h13M95 ${n}h13`}/></g>)}<path d="m51 61 7 7 14-16"/></svg>;
}
function MarketDrawing({ model }) {
  return <div className="lp-market-drawing" key={model}>
    <div className="lp-window-bar"><img src="/assets/story/wordmark.svg" width="54" height="18" alt="5PUS"/><span>시장 가격</span></div>
    <div className="lp-market-heading"><div><span className="lp-small-label">선택한 GPU</span><strong>{model}</strong></div><span className="lp-unit">GPU 1장 · 1시간</span></div>
    <div className="lp-contracts"><span>On-Demand</span><span>Spot</span><span>Reserved</span></div>
    <svg className="lp-chart" viewBox="0 0 480 160" role="img" aria-label="계약 유형별 가격 흐름을 표현한 개념 그림"><path className="lp-grid" d="M0 30H480M0 80H480M0 130H480"/><path className="lp-chart-fill" d="M0 70 60 75 120 55 180 60 240 40 300 50 360 25 420 35 480 20V160H0Z"/><path className="lp-chart-line" d="M0 70 60 75 120 55 180 60 240 40 300 50 360 25 420 35 480 20" pathLength="1"/><path className="lp-chart-secondary" d="M0 120 60 115 120 125 180 100 240 110 300 95 360 110 420 90 480 95"/><path className="lp-chart-tertiary" d="M0 145 60 138 120 140 180 132 240 130 300 134 360 124 420 128 480 120"/><g className="lp-chart-tracker" aria-hidden="true"><line x1="300" y1="12" x2="300" y2="150"/><circle cx="300" cy="50" r="5"/></g></svg>
    <div className="lp-chart-bottom"><span>가격 범위</span><span>중앙값</span><span>가격 추이</span></div>
  </div>;
}
function HeroVisual({ active, model }) {
  return <div className={`lp-hero-visual lp-flow-visual lp-flow-${active}`} aria-label="흩어진 가격표를 같은 기준으로 비교하고 원가를 더하는 과정">
    <div className="lp-flow-grid" aria-hidden="true"/>
    <svg className="lp-flow-connections" viewBox="0 0 520 430" aria-hidden="true"><path d="M76 116V151Q76 162 90 162H260V194M260 104V194M444 116V151Q444 162 430 162H260M260 335V387H444"/><path className="lp-flow-packet" d="M76 116V151Q76 162 90 162H260V194M260 104V194M444 116V151Q444 162 430 162H260"/></svg>
    <div className="lp-flow-board"><div className="lp-flow-board-head"><img src="/assets/story/wordmark.svg" width="45" alt="5PUS"/><span>{['가격표를 모아','상품 조건 비교','시장 가격'][active]}</span><Chip/></div><div className="lp-flow-units"><span>{model}</span><strong>GPU 1장 · 1시간</strong></div><div className="lp-flow-columns"><span>계약 조건</span><span>같은 단위로 비교</span></div><div className="lp-flow-board-lines" aria-hidden="true"><i/><i/><i/></div></div>
    {['On-Demand','1년 약정','3년 약정'].map((term,i)=><div key={term} className={`lp-flow-source lp-flow-source-${i}`}><div><span className="lp-source-mark">{['A','B','C'][i]}</span><strong>사업자 {['A','B','C'][i]}</strong><Check size={15}/></div><span className="lp-flow-term">{term}</span><div className="lp-source-bars" aria-hidden="true"><i/><i/></div></div>)}
    <div className="lp-flow-cost"><div><Calculator size={18}/><strong>우리 원가</strong></div><span>운영비 + GPU 운영 조건</span><div className="lp-cost-meter" aria-hidden="true"><i/></div></div>
    <div className="lp-flow-result"><Check size={17}/><div><span>{active===2?'시장과 원가를 함께':'단위는 같게, 조건은 분명하게'}</span><strong>{active===2?'제안할 가격의 근거':'비교의 기준을 정리합니다'}</strong></div></div>
    <div className="lp-flow-stage-label" key={active}>{['흩어진 가격표가 한곳으로','조건의 차이를 나란히','시장 가격에 우리 원가까지'][active]}</div>
  </div>;
}
export default function Landing({ opening, dashboard, setOpening, showDashboard }) {
  const rootRef=useRef(null);
  const lastScroll=useRef(0);
  const [active,setActive]=useState(0);
  const [playing,setPlaying]=useState(true);
  const [model,setModel]=useState('B300');
  useEffect(()=>{
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange=()=>{if(preference.matches)setPlaying(false);};onChange();
    preference.addEventListener('change',onChange);
    return ()=>preference.removeEventListener('change',onChange);
  },[]);
  useEffect(()=>{
    if(!playing||dashboard||opening)return;
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible' && Date.now()-lastScroll.current>1600)setActive(i=>(i+1)%3);},4600);
    return ()=>window.clearInterval(timer);
  },[playing,dashboard,opening]);
  useEffect(()=>{
    if(dashboard||opening)return;
    let raf=0;
    const update=()=>{
      raf=0;
      const track=rootRef.current?.querySelector('.lp-hero-scroll');
      if(!track||!playing||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const box=track.getBoundingClientRect();
      const travel=box.height-window.innerHeight+54;
      if(travel<=0||box.top>54||box.bottom<window.innerHeight)return;
      const progress=Math.min(1,Math.max(0,(54-box.top)/travel));
      setActive(Math.min(2,Math.floor(progress*3)));
    };
    const onScroll=()=>{lastScroll.current=Date.now();if(!raf)raf=requestAnimationFrame(update);};
    window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('resize',onScroll);
    return ()=>{window.removeEventListener('scroll',onScroll);window.removeEventListener('resize',onScroll);cancelAnimationFrame(raf);};
  },[dashboard,opening,playing]);
  useEffect(()=>{
    if(!playing||dashboard||opening)return;
    const timer=window.setInterval(()=>{
      const section=rootRef.current?.querySelector('.lp-market-section')?.getBoundingClientRect();
      if(document.visibilityState!=='visible'||!section||section.bottom<0||section.top>window.innerHeight)return;
      setModel(current=>{const models=['B300','H100','GB300 NVL72'];return models[(models.indexOf(current)+1)%models.length];});
    },5200);
    return ()=>window.clearInterval(timer);
  },[playing,dashboard,opening]);
  useEffect(()=>{
    if(!rootRef.current||dashboard||opening)return;
    if(!('IntersectionObserver' in window)){rootRef.current.querySelectorAll('[data-lp-reveal]').forEach(el=>el.classList.add('lp-visible'));return;}
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
      entry.target.classList.toggle('lp-visible',entry.isIntersecting);
    }),{threshold:.13});
    rootRef.current.querySelectorAll('[data-lp-reveal]').forEach(el=>observer.observe(el));
    return ()=>observer.disconnect();
  },[dashboard,opening]);
  const jumpToStory=e=>{e.preventDefault();document.getElementById('landing-story')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});};
  return <>
    <div id="opening" className={opening?'opening':'opening done'} aria-label="5PUS 오프닝"><img src="/assets/5PUS-master.svg" width="142" alt="5PUS"/><button type="button" onClick={()=>setOpening(false)}>오프닝 건너뛰기</button></div>
    <section id="landing" ref={rootRef} className={`lp-landing${playing?' lp-animation-playing':' lp-animation-paused'}${opening?' lp-pre-reveal':''}`} hidden={dashboard} aria-labelledby="landing-title">
      <div className="lp-hero-scroll"><div className="lp-hero lp-container">
        <div className="lp-hero-copy">
          <p className="lp-eyebrow"><BarChart3 size={19}/> GPU PRICE INTELLIGENCE</p>
          <h1 id="landing-title">GPU 가격,<br/>비교의 기준을<br/><em>분명하게.</em></h1>
          <p className="lp-lead">흩어진 시장 가격부터 우리 원가까지.<br/>고객에게 제안할 가격의 근거를 찾아보세요.</p>
          <div className="lp-actions"><button type="button" className="lp-button lp-primary" onClick={showDashboard}>GPU 가격 살펴보기</button><a className="lp-button lp-outline" href="#landing-story" onClick={jumpToStory}>5PUS 알아보기</a></div>
        </div>
        <div className={`lp-hero-media${playing?'':' lp-motion-paused'}`}>
          <HeroVisual active={active} model={model}/>
          <div className="lp-scene-controls"><div className="lp-auto-steps" aria-label="자동으로 이어지는 서비스 흐름">{['시장 확인','상품 비교','원가 계산'].map((label,i)=><span key={label} aria-current={active===i?'step':undefined}>{label}</span>)}</div><button className="lp-play" type="button" aria-label={playing?'소개 애니메이션 일시정지':'소개 애니메이션 재생'} onClick={()=>setPlaying(p=>!p)}>{playing?<Pause size={15}/>:<Play size={15}/>}</button></div>

        </div>
      </div>
      </div><div className="lp-capabilities lp-container" aria-label="서비스 핵심 기능">{[[BarChart3,'시장 가격·추이'],[Star,'즐겨찾기·상품 비교'],[Calculator,'원가·권장 판매가'],[MessageCircle,'Agent에게 질문']].map(([Icon,label])=><div key={label}><Icon size={21}/><span>{label}</span></div>)}</div>
      <section id="landing-story" className="lp-market-section" aria-labelledby="lp-market-title">
        <div className="lp-purple-backdrop" aria-hidden="true"/>
        <div className="lp-container lp-market-layout" data-lp-reveal>
          <div className="lp-dashboard-visual"><MarketDrawing model={model}/><div className="lp-model-switch" aria-label="자동으로 바뀌는 GPU 모델">{['B300','H100','GB300 NVL72'].map(name=><span key={name} aria-current={model===name?'true':undefined}>{name}</span>)}</div></div>
          <div className="lp-market-copy"><p className="lp-eyebrow">시장의 흐름부터</p><h2 id="lp-market-title">가격표를 오가는 대신,<br/>한눈에 살펴보세요.</h2><p>GPU 모델별 가격 범위와 중앙값, 시간에 따른 변화를<br/>하나의 화면에서 확인하세요.</p><p>온디맨드·스팟·약정 가격의 차이도 함께 보입니다.</p><button className="lp-text-button" type="button" onClick={showDashboard}>시장 가격 확인하기</button></div>
        </div>
      </section>
      <section className="lp-story-row lp-container" data-lp-reveal aria-labelledby="lp-compare-title">
        <div className="lp-story-copy"><p className="lp-eyebrow">숫자 뒤에 있는 조건까지</p><h2 id="lp-compare-title">낮은 가격 하나로는<br/>비교할 수 없으니까.</h2><p>같은 GPU라도 수량, 메모리, 계약 기간이 다릅니다.<br/>관심 상품을 즐겨찾기에 저장하고, 최대 3개까지<br/>나란히 놓고 조건을 확인하세요.</p><div className="lp-inline-features"><span>GPU 수량·메모리</span><span>계약 조건</span><span>재고 상태</span></div></div>
        <div className="lp-comparison-visual"><div className="lp-round-shape" aria-hidden="true"/><div className="lp-comparison-window"><div className="lp-window-bar"><strong>상품 비교</strong><Star size={17}/></div><div className="lp-comparison-table"><div className="lp-table-head"><span>선택 상품</span><strong>사업자 A</strong><strong>사업자 B</strong></div><div><span>GPU 모델</span><b>{model}</b><b>{model}</b></div><div><span>GPU 수량</span><span>1장</span><span>1장</span></div><div><span>계약 조건</span><strong className="lp-contract-highlight">On-Demand</strong><strong className="lp-contract-highlight">1년 약정</strong></div><div><span>비교 단위</span><span>GPU 1장 / 1시간</span><span>GPU 1장 / 1시간</span></div></div></div><div className="lp-floating-note"><Check size={18}/><span>단위는 같게, 조건의 차이는 분명하게</span></div></div>
      </section>
      <section className="lp-story-row lp-story-reverse lp-container" data-lp-reveal aria-labelledby="lp-cost-title">
        <div className="lp-cost-visual"><div className="lp-cost-sheet"><div className="lp-window-bar"><FileSpreadsheet size={20}/><strong>월 운영비</strong></div>{['상면·전력·냉각','네트워크','운영·부가서비스'].map((label,i)=><div className="lp-cost-line" key={label}><span>{label}</span><i style={{width:`${90-i*20}px`}}/></div>)}<div className="lp-cost-input-note"><FileSpreadsheet size={14}/> 엑셀 불러오기 또는 직접 입력</div></div><div className="lp-result-sheet"><span className="lp-result-icon"><Calculator size={24}/></span><p>GPU 운영 조건과 함께 계산</p><h3>시간당 원가</h3><div className="lp-result-rule"><i/></div><h3>권장 판매가</h3><span>목표 이익률을 반영한 계산 결과</span></div></div>
        <div className="lp-story-copy"><p className="lp-eyebrow">시장에서 우리 사업으로</p><h2 id="lp-cost-title">시장 가격을 알았다면,<br/>우리 원가를 더해보세요.</h2><p>월 운영비와 GPU 취득가, 가동률을 입력하면<br/>시간당 원가와 권장 판매가를 계산합니다.<br/>입력 조건을 바꾸며 제안할 가격을 검토하세요.</p><div className="lp-inline-features"><span>엑셀·직접 입력</span><span>계산 기록 불러오기</span></div></div>
      </section>
      <section className="lp-agent-section" aria-labelledby="lp-agent-title"><div className="lp-container lp-agent-layout" data-lp-reveal><div className="lp-story-copy"><p className="lp-eyebrow">더 궁금한 점은 Agent에게</p><h2 id="lp-agent-title">숫자를 보고 생긴 질문,<br/>이어서 물어보세요.</h2><p>시장 가격과 약정 조건, 고객 제안가가 궁금할 때.<br/>답변의 출처와 기준일, 확인이 필요한 한계까지<br/>함께 살펴보세요.</p></div><div className="lp-chat-visual"><div className="lp-chat-question">H100의 가격 범위와 약정 조건을 알려주세요.</div><div className="lp-chat-typing" aria-hidden="true"><i/><i/><i/></div><div className="lp-chat-answer"><img src="/assets/story/mascot.svg" alt="" width="34" height="34"/><div><strong>가격과 조건을 함께 살펴보세요.</strong><p>시장 가격 확인</p><div className="lp-answer-lines" aria-hidden="true"><i/><i/></div><span>출처 · 기준일 · 확인할 점</span></div></div></div></div></section>
      <section className="lp-final lp-container" data-lp-reveal aria-label="시작하기"><Chip/><p className="lp-eyebrow">비교에서 제안까지, 5PUS</p><h2>이제, 가격을 정할<br/><em>근거를 만나보세요.</em></h2><button type="button" className="lp-button lp-primary" onClick={showDashboard}>GPU 가격 비교 시작하기</button></section>
    </section>
  </>;
}
