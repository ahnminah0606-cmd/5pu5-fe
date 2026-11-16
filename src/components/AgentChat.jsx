// # 2026-11-09 | 오른쪽 아래 마스코트로 여는 채팅 UI. 표시용 서비스 이름은 생략
import { useEffect, useId, useRef, useState } from 'react';
import useAgentChat from '../hooks/useAgentChat.js';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import AgentSuggestions from './AgentSuggestions.jsx';
import { isAgentPreview } from '../services/agentApi.js';

// # 2026-11-11 | 답변만 마크다운 표시. HTML은 실행하지 않고 표는 말풍선 안에서 가로 스크롤
const answerComponents = {
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  table: ({ children }) => <div className="agent-answer-table" tabIndex={0} role="region" aria-label="답변 표"><table>{children}</table></div>,
};

export default function AgentChat({ model, filters }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 600px)').matches);
  const dialog = useRef(null);
  const id = useId();
  const field = useRef(null);
  const launcher = useRef(null);
  const bottom = useRef(null);
  // # 2026-11-10 | 추천 질문은 클릭 즉시 전송하고 대화에 답변 표시
  const questions = [
    `${model} 최저가 사업자는 어디인가요?`,
    `${model} 1년·3년 약정 가격을 비교해 주세요.`,
    `${model} 최근 가격은 어떻게 변했나요?`,
  ];
  // # 2026-11-10 | 선택 조건은 데모용. 실제 AI 서버에는 질문 본문만 전송
  const chat = useAgentChat({
    gpu_model: model,
    billing_type: filters.billingType,
    contract_months: filters.contractMonths === 'all' ? null : Number(filters.contractMonths),
    region: filters.region,
    provider: filters.provider,
    gpu_count_range: filters.gpuCount,
    memory_gb_range: model === 'H100' && Array.isArray(filters.memory) ? filters.memory.map(value => Math.max(80, Math.min(94, value))) : null,
    price_usd_per_gpu_hour_range: filters.price,
  });
  // # 2026-11-13 | 모바일 전체 화면과 데스크톱 플로팅 채팅을 동일한 대화 상태로 전환
  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)');
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!open || !compact) return;
    const panel = dialog.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // 전체 화면 뒤의 가격·메뉴에 키보드 포커스가 넘어가지 않도록 잠시 비활성화
    const siblings = [...panel.parentElement.children].filter(element => element !== panel && element !== launcher.current);
    const previousInert = siblings.map(element => element.inert);
    siblings.forEach(element => { element.inert = true; });
    const viewport = window.visualViewport;
    const fit = () => {
      panel.style.setProperty('--chat-visible-height', `${viewport?.height ?? window.innerHeight}px`);
      panel.style.setProperty('--chat-visible-top', `${viewport?.offsetTop ?? 0}px`);
    };
    fit();
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    return () => {
      document.body.style.overflow = previousOverflow;
      siblings.forEach((element, index) => { element.inert = previousInert[index]; });
      viewport?.removeEventListener('resize', fit);
      viewport?.removeEventListener('scroll', fit);
      panel.style.removeProperty('--chat-visible-height');
      panel.style.removeProperty('--chat-visible-top');
    };
  }, [open, compact]);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);
  useEffect(() => { if (open) bottom.current?.scrollIntoView({ block: 'nearest' }); }, [open, chat.messages, chat.pending, chat.stage, chat.error]);
  function close() { setOpen(false); launcher.current?.focus(); }

  return <>
    {open && <section ref={dialog} id={id} className="agent-chat" role="dialog" aria-modal={compact ? true : undefined} aria-label="GPU 가격 질문" onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); close(); }
      // # 2026-11-13 | 모바일 모달의 Tab 이동은 채팅창 안에서 순환
      if (compact && event.key === 'Tab') {
        const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}>
      <header className="agent-chat-header"><img className="agent-chat-brand" src="/assets/5PUS-master.svg" alt="5PUS" width="56" height="24" />{isAgentPreview && <span className="agent-chat-preview" title="실제 AI 연결 전, 예시 데이터로 구성한 답변입니다.">미리보기 · 예시 데이터</span>}<button type="button" onClick={close} aria-label="채팅 닫기">×</button></header>
      {/* # 2026-11-10 | 첫 질문을 보내면 추천 목록을 숨겨 대화 공간 확보 */}
      {!chat.messages.length && !chat.pending && <div className="agent-chat-faq">
        <p>자주 묻는 질문</p>
        <div className="agent-chat-faq-group">
          {questions.map(question => <button key={question} type="button" disabled={chat.pending} onClick={() => { chat.send(question); }}><span>{question}</span><span aria-hidden="true">↗</span></button>)}
        </div>
      </div>}
      <div className="agent-chat-messages" role="log" aria-live="polite" aria-relevant="additions">
        {chat.messages.map(message => <div key={message.id} className={`agent-message agent-message-${message.role}`}>
          {message.role === 'assistant' && message.status === 'streaming' && !message.content && chat.stage !== '질문을 보내고 있어요…' && <div className="agent-typing" role="status" aria-label={chat.stage || '답변 준비 중'}><span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" /></div>}
          {message.content && (message.role === 'assistant'
            ? <div className="agent-answer"><ReactMarkdown remarkPlugins={[remarkGfm]} components={answerComponents} skipHtml>{message.content}</ReactMarkdown></div>
            : <p>{message.content}</p>)}
          {message.status === 'cancelled' && <small>{message.presentationOnly ? '답변 표시 중단' : '답변 생성 중단'}{message.content ? ' · 일부 답변' : ''}</small>}
          {message.status === 'failed' && <small>답변 미완료</small>}
          {message.status === 'completed' && message.memoryResetReason && <small>이전 대화 기억이 초기화되어 새 대화로 답변했어요.</small>}
          {message.sources?.length > 0 && <ul>{message.sources.map((source, index) => <li key={`${source.url}-${index}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>{source.fetchedAt && <time> · {source.fetchedAt}</time>}</li>)}</ul>}
          {message.role === 'assistant' && <AgentSuggestions message={message} latestId={chat.messages.at(-1)?.id} pending={chat.pending} onSelect={chat.send} />}
        </div>)}
        <div ref={bottom} />
      </div>
      {chat.error && <p className="agent-chat-error" role="alert">{chat.error} <button type="button" onClick={chat.retry} disabled={chat.pending}>다시 시도</button></p>}
      <form className="agent-chat-form" onSubmit={async event => { event.preventDefault(); if (await chat.send(input)) setInput(''); }}>
        <textarea ref={field} value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => {
          // # 2026-11-11 | Enter 전송, Shift+Enter 줄바꿈. 한글 조합 중 Enter는 전송하지 않음
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
            event.preventDefault();
            if (!chat.pending && input.trim()) event.currentTarget.form?.requestSubmit();
          }
        }} disabled={chat.pending} rows={1} maxLength={4000} aria-label="질문 입력" />
        {chat.pending
          ? <button type="button" onClick={event => { event.preventDefault(); chat.stop(); }} aria-label="답변 중단">■</button>
          : <button type="submit" disabled={!input.trim()} aria-label="질문 전송">
              {/* # 2026-11-11 | B안: 원형 버튼 중앙의 둥근 선 종이비행기 */}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 3 9.5 14.5M21 3l-7.2 18-4.3-6.5L3 10.2 21 3Z" />
              </svg>
            </button>}
      </form>
    </section>}
    <button ref={launcher} className="agent-chat-launcher" type="button" aria-label={open ? '채팅 닫기' : '채팅 열기'} aria-expanded={open} aria-controls={id} onClick={() => open ? close() : setOpen(true)}>
      {/* # 2026-11-10 | 채팅이 닫혀 있을 때 마스코트 옆 질문 안내 말풍선 */}
      {!open && <span className="agent-chat-invitation" aria-hidden="true">GPU 비교, 제가 도와드릴게요</span>}
      <img src="/favicon.svg" alt="" width="48" height="48" />
    </button>
  </>;
}
