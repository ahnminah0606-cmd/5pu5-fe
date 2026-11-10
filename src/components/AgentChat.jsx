// # 2026-11-09 | 오른쪽 아래 마스코트로 여는 채팅 UI. 표시용 서비스 이름은 생략
import { useEffect, useId, useRef, useState } from 'react';
import useAgentChat from '../hooks/useAgentChat.js';

export default function AgentChat({ model, filters }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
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
  // # 2026-11-09 | 전송 순간 선택 조건을 요청에 첨부. BE·AI와 합의할 제안 형식
  const chat = useAgentChat({
    gpu_model: model,
    billing_type: filters.billingType,
    contract_months: filters.contractMonths === 'all' ? null : Number(filters.contractMonths),
    region: filters.region,
    provider: filters.provider,
    gpu_count_range: filters.gpuCount,
    memory_gb_range: model === 'H100' ? filters.memory.map(value => Math.max(80, Math.min(94, value))) : null,
    price_usd_per_gpu_hour_range: filters.price,
  });
  useEffect(() => { if (open) field.current?.focus(); }, [open]);
  useEffect(() => { if (open) bottom.current?.scrollIntoView({ block: 'nearest' }); }, [open, chat.messages, chat.pending, chat.error]);
  function close() { setOpen(false); launcher.current?.focus(); }

  return <>
    {open && <section id={id} className="agent-chat" role="dialog" aria-label="GPU 가격 질문" onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } }}>
      <header className="agent-chat-header"><button type="button" onClick={close} aria-label="채팅 닫기">×</button></header>
      {/* # 2026-11-10 | 첫 질문을 보내면 추천 목록을 숨겨 대화 공간 확보 */}
      {!chat.messages.length && !chat.pending && <div className="agent-chat-faq">
        <p>자주 묻는 질문</p>
        <div className="agent-chat-faq-group">
          {questions.map(question => <button key={question} type="button" disabled={chat.pending} onClick={() => { chat.send(question); }}><span>{question}</span><span aria-hidden="true">↗</span></button>)}
        </div>
      </div>}
      <div className="agent-chat-messages" role="log" aria-live="polite" aria-relevant="additions">
        {chat.messages.map(message => <div key={message.id} className={`agent-message agent-message-${message.role}`}>
          <p>{message.content}</p>
          {message.sources?.length > 0 && <ul>{message.sources.map((source, index) => <li key={`${source.url}-${index}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>{source.fetchedAt && <time> · {source.fetchedAt}</time>}</li>)}</ul>}
        </div>)}
        {chat.pending && <p className="agent-chat-status">답변을 기다리고 있어요…</p>}
        <div ref={bottom} />
      </div>
      {chat.error && <p className="agent-chat-error" role="alert">{chat.error}</p>}
      <form className="agent-chat-form" onSubmit={async event => { event.preventDefault(); if (await chat.send(input)) setInput(''); }}>
        <textarea ref={field} value={input} onChange={event => setInput(event.target.value)} disabled={chat.pending} rows={1} maxLength={4000} aria-label="질문 입력" />
        <button type="submit" disabled={chat.pending || !input.trim()} aria-label="질문 전송">↑</button>
      </form>
    </section>}
    <button ref={launcher} className="agent-chat-launcher" type="button" aria-label={open ? '채팅 닫기' : '채팅 열기'} aria-expanded={open} aria-controls={id} onClick={() => open ? close() : setOpen(true)}>
      {/* # 2026-11-10 | 채팅이 닫혀 있을 때 마스코트 옆 질문 안내 말풍선 */}
      {!open && <span className="agent-chat-invitation" aria-hidden="true">GPU 비교, 제가 도와드릴게요</span>}
      <img src="/favicon.svg" alt="" width="48" height="48" />
    </button>
  </>;
}
