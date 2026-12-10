import {useId, useState} from 'react';
import {Search} from 'lucide-react';
import './portal-search.css';
import SearchArrival from './SearchArrival.jsx';
function ReindeerTeam(){
 return <span className="portal-reindeer-team" aria-hidden="true"><i className="portal-reindeer-rope"/>{[0,1,2].map(index=><svg key={index} viewBox="0 0 100 80" className="portal-reindeer" style={{'--deer-delay':`${index * -.09}s`}}>
  <g fill="#b98a61"><ellipse cx="43" cy="43" rx="25" ry="13"/><path d="M60 43L67 24L78 23L76 45Z"/><ellipse cx="77" cy="24" rx="12" ry="8"/><ellipse cx="70" cy="15" rx="4" ry="8" transform="rotate(-35 70 15)"/></g>
  <path d="M67 20L62 5M63 10L55 6M63 13L70 6" fill="none" stroke="#d8b88c" strokeWidth="3" strokeLinecap="round"/>
  <path d="M21 40L12 33" stroke="#b98a61" strokeWidth="6" strokeLinecap="round"/>
  <g stroke="#a47652" strokeWidth="5" strokeLinecap="round" fill="none"><path className="deer-front-leg" d="M56 48L61 60L55 72"/><path className="deer-back-leg" d="M28 48L23 60L31 72"/></g>
  <path d="M63 31L75 36" stroke="#cd3f4d" strokeWidth="4"/><circle cx="81" cy="22" r="1.6" fill="#24232d"/><circle cx="89" cy="27" r="4" fill="#ed5a60"/>
 </svg>)}</span>;
}
export default function PortalSearch({models,onModel,onAsk,onCost,onReport,arrival=false,onArrivalDone}){
 const [value, setValue] = useState('');
 const [open, setOpen] = useState(false);
 const [activeIndex, setActiveIndex] = useState(-1);
 const listId = useId();
 const query = value.trim().toLowerCase();
 const prefixes = query ? models.filter(model => model.toLowerCase().startsWith(query)) : [];
 const matches = prefixes.length || query.length < 2
   ? prefixes
   : models.filter(model => model.toLowerCase().includes(query));
 const expanded = open && matches.length > 0;

 function closeSuggestions() {
   setOpen(false);
   setActiveIndex(-1);
 }
 function selectModel(model) {
   setValue('');
   closeSuggestions();
   onModel(model);
 }
 function submit(event) {
   event.preventDefault();
   if (!query) return;
   const model = matches[activeIndex] ?? matches[0];
   if (model) {
     selectModel(model);
   } else {
     const question = value.trim();
     setValue('');
     closeSuggestions();
     onAsk(question, { submit: true });
   }
 }
 function handleKeyDown(event) {
   if (event.nativeEvent.isComposing) return;
   if (event.key === 'Escape') {
     closeSuggestions();
     return;
   }
   if (!matches.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
   event.preventDefault();
   setOpen(true);
   const last = matches.length - 1;
   setActiveIndex(index => event.key === 'ArrowDown'
     ? (index + 1) % matches.length
     : (index <= 0 ? last : index - 1));
 }
 return <div id="search-home" className={`portal-home${arrival ? ' is-arriving' : ''}`} aria-label="5PUS 검색과 바로가기">
  {arrival && <SearchArrival skipFlight={arrival === 'settle'} onDone={onArrivalDone} />}
  <div className="portal-winter-title-run" aria-hidden="true"><span>GPU 가격비교</span><ReindeerTeam/></div>
  <div className="portal-brand">
   <ReindeerTeam/>
   <img className="portal-brand-wordmark" src="/assets/5PUS-master.svg" width="2400" height="1000" alt="5PUS" />
   <img className="portal-brand-hat" src="/assets/story/santa-cap.png" width="420" height="306" alt="" />
  </div>
  <form className="portal-search" role="search" onSubmit={submit}>
   <button className="portal-mascot" type="button" aria-label="오푸냥이와 대화하기" onClick={()=>onAsk(value.trim())}>
    <span className="portal-runner"><svg className="portal-cat" viewBox="160 78 160 160" width="46" height="46" aria-hidden="true"><g transform="translate(88 0)"><g transform="translate(30.4 54) scale(.8)"><g fill="#16181c"><rect className="portal-leg portal-leg-left" x="118" y="180" width="18" height="25" rx="6"/><rect className="portal-leg portal-leg-right" x="174" y="180" width="18" height="25" rx="6"/><rect x="90" y="66" width="124" height="124" rx="18"/><rect x="110" y="55" width="17" height="28" rx="6"/><rect x="177" y="55" width="17" height="28" rx="6"/></g><g stroke="#16181c" strokeWidth="5" strokeLinecap="round"><path d="M68 115H96M208 115H236"/><path d="M68 128H96M208 128H236"/><path d="M68 141H96M208 141H236"/></g><g fill="#fff"><ellipse cx="135" cy="123" rx="4.5" ry="8.5"/><ellipse cx="170" cy="123" rx="4.5" ry="8.5"/></g></g></g></svg></span>
   </button>
   <input role="combobox" aria-label="GPU 모델 검색 또는 오푸냥이에게 질문" placeholder=" "
     aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
     aria-activedescendant={expanded && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
     value={value} onChange={event => {
       setValue(event.target.value);
       setActiveIndex(-1);
       setOpen(true);
     }} onFocus={() => setOpen(true)} onBlur={closeSuggestions} onKeyDown={handleKeyDown}
     maxLength={4000} autoComplete="off" />
   <span className={`portal-placeholder${value ? ' is-hidden' : ''}`} aria-hidden="true">{[...'제품명'].map((letter, index) => <span key={index} style={{ '--letter-delay': `${[0, .11, .25][index]}s`, '--letter-height': `${[-38, -46, -34][index]}px`, '--letter-tilt': `${[-18, 16, -12][index]}deg` }}>{letter}</span>)}</span>
   <button className="portal-submit" type="submit" aria-label="검색" disabled={!value.trim()}>
    <Search size={22} strokeWidth={1.8} aria-hidden="true" />
   </button>
   {expanded && <div className="portal-suggestions" id={listId} role="listbox" aria-label="추천 GPU 모델">
     {matches.map((model, index) => {
       const start = model.toLowerCase().indexOf(query);
       return <button type="button" key={model} id={`${listId}-${index}`} role="option"
         tabIndex={-1} aria-selected={index === activeIndex} aria-label={model}
         onMouseDown={event => event.preventDefault()} onClick={() => selectModel(model)}>
         <Search size={19} aria-hidden="true" />
         <span>{model.slice(0, start)}<strong>{model.slice(start, start + query.length)}</strong>{model.slice(start + query.length)}</span>
       </button>;
     })}
   </div>}
  </form>
  <nav className="portal-shortcut-row" aria-label="바로가기">
   <a href="#price-history" aria-label="가격 대시보드 바로가기" title="가격 대시보드">
    <svg viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
     <rect x="4" y="21" width="5" height="7" rx="1.5" fill="currentColor" opacity=".4" />
     <rect x="13" y="16" width="5" height="12" rx="1.5" fill="currentColor" opacity=".72" />
     <rect x="22" y="12" width="5" height="16" rx="1.5" fill="currentColor" />
     <path d="M5 16.5 13 10a2 2 0 0 1 2-.3l2.8 1a2 2 0 0 0 2-.3L26 5" stroke="#111" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
     <circle cx="26" cy="5" r="2.5" fill="#111" />
    </svg>
   </a>
   <a href="#gpu-news" aria-label="GPU 뉴스 바로가기" title="GPU 뉴스">
    <svg viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
     <g stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M27 27H7a3 3 0 0 1-3-3V5h20v19a3 3 0 0 0 6 0V10h-6" />
      <path d="M8 10h12M17 15h3M17 19h3M8 23h12" />
     </g>
     <rect x="8" y="14" width="7" height="6" rx="1.2" fill="currentColor" />
    </svg>
   </a>
   <button type="button" aria-label="원가계산 바로가기" title="원가계산" onClick={onCost}>
    <svg viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
     <rect x="6" y="3" width="20" height="26" rx="3.5" stroke="#111" strokeWidth="2" />
     <rect x="10" y="7" width="12" height="6" rx="1.5" fill="currentColor" />
     <g fill="#111">
      <rect x="10" y="17" width="3" height="3" rx=".7" /><rect x="15" y="17" width="3" height="3" rx=".7" />
      <rect x="10" y="22" width="3" height="3" rx=".7" /><rect x="15" y="22" width="3" height="3" rx=".7" />
     </g>
     <rect x="20" y="17" width="3" height="8" rx=".7" fill="currentColor" />
    </svg>
   </button>
   <button type="button" aria-label="원가 분석 보고서 바로가기" title="원가 분석 보고서" onClick={onReport}>
    <svg viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
     <path d="M7 3h12l6 6v20H7zM19 3v6h6" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
     <path d="M11 13h10" stroke="#111" strokeWidth="2" strokeLinecap="round" />
     <rect x="11" y="21" width="2.8" height="4" rx=".6" fill="currentColor" opacity=".45" />
     <rect x="15" y="18" width="2.8" height="7" rx=".6" fill="currentColor" opacity=".72" />
     <rect x="19" y="16" width="2.8" height="9" rx=".6" fill="currentColor" />
    </svg>
   </button>
  </nav>
 </div>;
}
