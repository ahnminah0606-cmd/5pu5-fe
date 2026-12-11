import { Children, cloneElement, isValidElement, useEffect, useId, useState } from 'react';
import { ArrowUp, ChevronDown, ChevronUp, Square, Sparkles, Search } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { markdownRemarkPlugins } from '../utils/markdownPlugins.js';
import useAgentChat from '../hooks/useAgentChat.js';
import useAuthSession from '../hooks/useAuthSession.js';
import { isAgentPreview } from '../services/agentApi.js';
import './search-ai-briefing.css';

function highlightFacts(children) {
  return Children.map(children, child => {
    if (typeof child === 'string') {
      const facts = /([$₩]\s?[\d,]+(?:\.\d+)?(?:\s*[~–-]\s*[$₩]?\s?[\d,]+(?:\.\d+)?)?|\d[\d,.]*\s?(?:%|개|곳|GB|TB|원))/g;
      return child.split(facts).map((part, index) => index % 2
        ? <mark className="search-ai-fact" key={index}>{part}</mark> : part);
    }
    return isValidElement(child) ? cloneElement(child, {}, highlightFacts(child.props.children)) : child;
  });
}

const markdown = {
  li: ({ children }) => <li>{highlightFacts(children)}</li>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  table: ({ children }) => <div className="search-ai-table" tabIndex={0} role="region" aria-label="AI 답변 표"><table>{children}</table></div>,
};
function BriefingArtwork() {
  return <img className="search-ai-artwork" src="/assets/search/opunyang-gpu-research.png"
    width="768" height="512" alt="" aria-hidden="true" draggable="false" decoding="async" />;
}
export default function SearchAiBriefing({ question, model }) {
  const session = useAuthSession();
  const authorized = isAgentPreview || session.status === 'signed-in';
  return <section id="product-result-ai" className="search-ai-briefing" aria-label="오푸냥이 AI 브리핑">
    <header><span><img src="/assets/story/mascot.svg" width="25" height="25" alt="" />오푸냥이 AI 브리핑</span><Sparkles size={20} aria-hidden="true" /></header>
    {authorized ? <BriefingConversation key={`${isAgentPreview ? 'preview' : session.revision}:${question}`} question={question} model={model} sessionKey={isAgentPreview ? 'preview' : session.revision} />
      : <div className="search-ai-signin"><BriefingArtwork /><p>{['checking','loading'].includes(session.status) ? '로그인 상태를 확인하고 있어요…' : '로그인하면 검색한 내용에 대한 AI 브리핑과 이어지는 질문을 이용할 수 있어요.'}</p><button type="button" onClick={session.requireLogin}>로그인하고 질문하기</button></div>}
  </section>;
}
function BriefingConversation({ question, model, sessionKey }) {
  const chat = useAgentChat({ gpu_model:model }, sessionKey);
  const [input,setInput] = useState('');
  const [expanded,setExpanded] = useState(false);
  const contentId = useId();
  // 화면 검색은 읽기 전용 대화다. 기존 사이드바 대화·화면 조작과 별도로 관리한다.
  useEffect(() => {
    const timer = setTimeout(() => { void chat.send(question, { capabilities:[] }); }, 0);
    return () => clearTimeout(timer);
  }, [question]);
  const answers = chat.messages.filter(message => message.role === 'assistant');
  const latest = answers.at(-1);
  const sources = [...new Map(answers.flatMap(message => message.sources || []).filter(source=>/^https?:\/\//i.test(source.url || '')).map(source=>[source.url,source])).values()];
  const collapsible = answers.some(message => message.content.length > 650) || answers.length > 1;
  async function submit(event) {
    event.preventDefault();
    const value = input.trim();
    if (!value || value.length > 4000 || chat.pending) return;
    setExpanded(true);
    if (await chat.send(value,{capabilities:[]})) setInput(current=>current===value?'':current);
  }
  return <>
    {isAgentPreview && <small className="search-ai-preview">AI 응답 미리보기</small>}
    <div id={contentId} className={`search-ai-content${collapsible && !expanded ? ' is-collapsed' : ''}`}>
      <BriefingArtwork />
      {chat.messages.map(message=>message.role==='user' ? <p key={message.id} className="search-ai-question">{message.content}</p>
        : <div key={message.id} className="search-ai-answer">
          {message.content && <ReactMarkdown skipHtml remarkPlugins={markdownRemarkPlugins} components={markdown}>{message.content}</ReactMarkdown>}
          {message.status==='cancelled' && <small>답변 생성 중단 · 일부 답변</small>}
          {message.status==='failed' && <small>답변 미완료</small>}
        </div>)}
    </div>
    {chat.pending && <div className="search-ai-loading" role="status"><span aria-hidden="true" />{chat.stage || '답변을 준비하고 있어요…'}</div>}
    {!chat.pending && !chat.error && latest?.status==='completed' && <span className="search-ai-complete">답변 완료</span>}
    {chat.error && <div className="search-ai-error" role="alert">{chat.error}<button type="button" onClick={()=>chat.retry()} disabled={chat.pending}>다시 시도</button></div>}
    {collapsible && <button type="button" className="search-ai-expand" aria-expanded={expanded} aria-controls={contentId} onClick={()=>setExpanded(!expanded)}>{expanded?'접기':'펼쳐서 더보기'}{expanded?<ChevronUp size={18}/>:<ChevronDown size={18}/>}</button>}
    {sources.length>0 && <div className="search-ai-sources" aria-label="AI 답변 출처">{sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.title || '출처 보기'}</a>)}</div>}
    <form className="search-ai-followup" role="search" aria-label="오푸냥이에게 추가 질문" onSubmit={submit}>
      <Search className="search-ai-input-icon" size={20} aria-hidden="true" />
      <input aria-label="AI 브리핑에 추가 질문" placeholder="이어서 물어보세요" value={input} maxLength={4000} onChange={event=>setInput(event.target.value)} />
      {chat.pending ? <button type="button" aria-label="AI 브리핑 답변 중단" onClick={chat.stop}><Square size={17}/></button>
        : <button type="submit" aria-label="AI 브리핑 질문 전송" disabled={!input.trim()}><ArrowUp size={23}/></button>}
    </form>
  </>;
}
