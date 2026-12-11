// # 2026-11-20 | 오른쪽 세로 탭으로 여는 채팅 패널. 기존 대화·SSE 처리는 유지
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import useAgentChat from '../hooks/useAgentChat.js';
import { selectionRequestText } from '../utils/selectionQuestion.js';
import { agentPanelMinimum, agentPanelDefault, agentPanelMaximum, clampAgentPanelWidth, draggedAgentPanelWidth } from '../utils/agentPanelWidth.js';
import ReactMarkdown from 'react-markdown';
import { markdownRemarkPlugins } from '../utils/markdownPlugins.js';
import { remarkAgentSupportingDetails } from '../utils/agentSupportingDetails.js';
import { remarkAgentAnswerSections, remarkAgentKeyTerms, remarkAgentSupplyDetails, remarkAgentMarketOrder } from '../utils/agentAnswerSections.js';
import AgentSuggestions from './AgentSuggestions.jsx';
import AgentProgress from './AgentProgress.jsx';
import { agentEntryQuestion, agentFollowupQuestions, pageStarterQuestions } from '../utils/agentQuestionCatalog.js';
import { GPU_MODELS } from '../utils/gpuModels.js';
import useAuthSession from '../hooks/useAuthSession.js';
import { isAgentPreview } from '../services/agentApi.js';
import { useWorkspaceRegistry } from '../hooks/useWorkspaceBridge.js';
import WorkspaceRunStatus from './WorkspaceRunStatus.jsx';
import { workspaceAnswerText } from '../utils/agentSuggestions.js';
import { agentSourceTime } from '../utils/agentSourceTime.js';

// 2026-12-08 | AI 추천은 답변(또는 화면 동작을 마친) 화면용. 사용자가 다른 메뉴로 옮겼으면 AI 추천만 숨긴다.
function suggestionsForPage(message, page) {
  const stale = Boolean(message.suggestionsPage && page && message.suggestionsPage !== page);
  const interrupted = message.workspace && message.workspace.status !== 'completed';
  return stale || interrupted ? { ...message, suggestedQuestions: [] } : message;
}

// # 2026-11-11 | 답변만 마크다운 표시. HTML은 실행하지 않고 표는 말풍선 안에서 가로 스크롤
const answerComponents = {
  details: ({ children, className }) => <details className={className || "agent-supporting-details"}>{children}</details>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  table: ({ children }) => <div className="agent-answer-table" tabIndex={0} role="region" aria-label="답변 표"><table>{children}</table></div>,
};
// 2026-12-11 | 물결표·한국어 굵게 처리는 markdownRemarkPlugins에서 맞춘다.
const answerRemarkPlugins = sources => [...markdownRemarkPlugins, remarkAgentAnswerSections, remarkAgentKeyTerms, [remarkAgentSupportingDetails, { sources: (sources || []).map(source => ({ ...source, label: agentSourceTime(source.fetchedAt)?.label })) }], remarkAgentSupplyDetails, remarkAgentMarketOrder];

export default function AgentChat({ onFillCostExamples, onSellersToggle, sellersOpen = false, workspacePage = null, selectionRequest, onSelectionConsumed, model, filters, open, onOpenChange, favoritesOpen = false, onFavoritesToggle, favoriteCount = 0, homeSelected, onHomeSelect, onCostSelect, costSelected = false, onReportSelect, reportSelected = false, onQuoteSelect, quoteSelected = false, panelWidth = agentPanelDefault, onPanelWidthChange, onResizeStateChange }) {
  const session = useAuthSession();
  const authorized = isAgentPreview || session.status === 'signed-in';
  const [input, setInput] = useState('');
  const [selectionNotice, setSelectionNotice] = useState('');
  const consumedSelection = useRef(null);
  const [choosingModel, setChoosingModel] = useState(false);
  const entryChoices = useRef(null);
  useEffect(() => { entryChoices.current?.querySelector('button')?.focus({preventScroll:true}); }, [choosingModel]);
  useEffect(() => { setChoosingModel(false); }, [session.revision, workspacePage]);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 600px)').matches);
  const dialog = useRef(null);
  const resizeGesture = useRef(null);
  function stopResize() { resizeGesture.current = null; onResizeStateChange?.(false); }
  useEffect(() => {
    if (!open || compact) stopResize();
    return () => { resizeGesture.current = null; onResizeStateChange?.(false); };
  }, [open, compact, onResizeStateChange]);
  const id = useId();
  const field = useRef(null);
  // 내용과 패널 폭에 따라 높이를 맞추고, 긴 입력은 최대 높이에서 스크롤한다.
  useLayoutEffect(() => {
    const textarea = field.current;
    if (!open || !textarea) return undefined;
    const resize = () => {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(160, Math.max(compact ? 44 : 42, textarea.scrollHeight))}px`;
      textarea.style.overflowY = textarea.scrollHeight > textarea.clientHeight ? 'auto' : 'hidden';
    };
    resize();
    let width = textarea.parentElement?.clientWidth;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      const next = textarea.parentElement?.clientWidth;
      if (next !== width) { width = next; resize(); }
    });
    if (observer && textarea.parentElement) observer.observe(textarea.parentElement);
    return () => observer?.disconnect();
  }, [input, open, compact]);
  const launcher = useRef(null);
  const restoreFocus = useRef(false);
  const bottom = useRef(null);
  const messageList = useRef(null);
  const latestAnswer = useRef(null);
  const previousMessage = useRef(null);
  // 목적과 모델을 고른 뒤 구체적인 첫 질문을 전송한다.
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
  }, isAgentPreview ? 'preview' : session.revision, { workspace: useWorkspaceRegistry() });
  // 2026-12-08 | 영역 선택 카드(AI V3 selection). 같은 화면에서 다음 질문을 보낼 때까지 유지하고, 메뉴를 옮기면 버린다(대화는 유지).
  const [selection, setSelection] = useState(null);
  const activeSelection = selection && selection.page === workspacePage ? selection : null;
  useEffect(() => {
    setSelection(previous => previous && previous.page !== workspacePage ? null : previous);
  }, [workspacePage]);
  function sendInput() {
    // 선택 문구를 고치지 않고 보내면 읽기 전용 설명이라 이번 턴 화면 동작은 허용하지 않는다(capabilities: []).
    const readOnly = activeSelection && input.trim() === activeSelection.prompt.trim();
    return chat.send(input, activeSelection ? { sector: activeSelection.sector,
      selection: { excerpt: activeSelection.excerpt, offeringKeys: activeSelection.offeringKeys }, capabilities: readOnly ? [] : null } : {});
  }
  useEffect(() => {
    if (!open || !authorized || chat.pending || !selectionRequest || consumedSelection.current === selectionRequest.id) return;
    consumedSelection.current = selectionRequest.id;
    const next = selectionRequestText(input, selectionRequest);
    if (next.length <= 4000) { setInput(next);setSelectionNotice('');setChoosingModel(false);
      if (selectionRequest.autoSend) {
        setSelection(null);
        void chat.send(next).then(sent => { if (sent) setInput(current => current === next ? '' : current); });
      } else setSelection({ sector: selectionRequest.sector ?? null, excerpt: selectionRequest.excerpt || '', offeringKeys: selectionRequest.offeringKeys || [], page: selectionRequest.page ?? null, prompt: next });
      requestAnimationFrame(() => field.current?.focus({preventScroll:true})); }
    else setSelectionNotice('입력한 질문이 길어 선택한 내용을 추가하지 못했어요. 질문을 줄인 뒤 다시 선택해 주세요.');
    onSelectionConsumed?.();
  }, [open, authorized, chat.pending, selectionRequest, onSelectionConsumed, input]);
  useEffect(() => { if (!authorized) { setInput(''); setSelection(null); } }, [authorized]);
  // # 2026-11-20 | 모바일 전체 화면과 데스크톱 사이드 패널을 동일한 대화 상태로 전환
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
    const siblings = [...panel.parentElement.children].filter(element => element !== panel);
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
  useEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      launcher.current?.focus({ preventScroll: true });
    }
  }, [open]);
  // 2026-12-11 | 채팅을 다시 열면 최신 답변의 시작부터 읽을 수 있게 한다.
  useLayoutEffect(() => {
    if (!open || !authorized || !messageList.current) return;
    const list = messageList.current, answer = latestAnswer.current;
    if (answer) list.scrollTop += answer.getBoundingClientRect().top - list.getBoundingClientRect().top - 12;
    else list.scrollTop = list.scrollHeight;
  }, [open, authorized]);
  useLayoutEffect(() => {
    const last = chat.messages.at(-1);
    const previous = previousMessage.current;
    previousMessage.current = last ? { id: last.id, status: last.status } : null;
    if (!open || !last) return;
    if (last.role === 'assistant' && last.status === 'completed' && last.content && previous?.status === 'streaming' && previous.id === last.id) {
      const list = messageList.current, answer = latestAnswer.current;
      if (list && answer) list.scrollTop += answer.getBoundingClientRect().top - list.getBoundingClientRect().top - 12;
    } else if (last.id !== previous?.id && last.status === 'streaming') {
      bottom.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, chat.messages]);
  function close() { restoreFocus.current = true; onOpenChange(false); }
  const selectQuestion = prompt => {
    if (workspacePage === 'cost' && prompt === '원가계산 입력해줘' && onFillCostExamples) {
      onFillCostExamples(); return;
    }
    return chat.send(prompt);
  };
  const latest = chat.messages.at(-1);
  const starterQuestions = pageStarterQuestions(workspacePage ?? 'prices', model);
  const asked = new Set(chat.messages.filter(row => row.role === 'user').map(row => row.content));
  const fallbackQuestions = workspacePage === 'prices' ? agentFollowupQuestions(model, chat.messages)
    : starterQuestions.filter(question => (workspacePage === 'cost' && question.prompt === '원가계산 입력해줘') || !asked.has(question.prompt));

  const suggestedMessage = latest?.role === 'assistant' ? suggestionsForPage(latest, workspacePage) : null;
  const costMessage = suggestedMessage && workspacePage === 'cost' ? { ...suggestedMessage,
    suggestedQuestions: [starterQuestions[0], ...(suggestedMessage.suggestedQuestions?.length ? suggestedMessage.suggestedQuestions : fallbackQuestions)
      .filter(question => (typeof question === 'string' ? question : question.prompt) !== '원가계산 입력해줘')].slice(0,3) } : suggestedMessage;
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
      {!compact && onPanelWidthChange && <div className="agent-panel-resize-handle" role="separator" tabIndex={0} aria-label="Agent 사이드바 너비 조절" aria-orientation="vertical"
        aria-valuemin={agentPanelMinimum} aria-valuemax={agentPanelMaximum(window.innerWidth)} aria-valuenow={panelWidth} aria-valuetext={`${Math.round(panelWidth)}픽셀`} aria-controls={id}
        title="끌어서 너비 조절 · 방향키로 조절 · 두 번 누르면 기본 너비"
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.preventDefault(); event.currentTarget.focus({ preventScroll: true });
          resizeGesture.current = { pointerId: event.pointerId, x: event.clientX, width: dialog.current.getBoundingClientRect().width };
          event.currentTarget.setPointerCapture(event.pointerId); onResizeStateChange?.(true);
        }}
        onPointerMove={event => { const gesture = resizeGesture.current; if (gesture?.pointerId === event.pointerId) onPanelWidthChange(draggedAgentPanelWidth(gesture.width, gesture.x, event.clientX, window.innerWidth)); }}
        onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); stopResize(); }}
        onPointerCancel={stopResize} onLostPointerCapture={stopResize} onDoubleClick={() => onPanelWidthChange(agentPanelDefault)}
        onKeyDown={event => {
          const step = event.shiftKey ? 64 : 24;
          const value = { ArrowLeft: panelWidth + step, ArrowRight: panelWidth - step, Home: agentPanelMinimum, End: agentPanelMaximum(window.innerWidth) }[event.key];
          if (value === undefined) return;
          event.preventDefault(); event.stopPropagation(); onPanelWidthChange(clampAgentPanelWidth(value, window.innerWidth));
        }}><span aria-hidden="true" /></div>}
      <header className="agent-chat-header"><img className="agent-chat-brand" src="/assets/5PUS-master.svg" alt="5PUS" width="56" height="24" /><button type="button" onClick={close} aria-label="채팅 닫기">×</button></header>
      {!authorized ? <div className="agent-chat-faq"><p>{session.status === 'checking' ? '로그인 상태를 확인하고 있어요…' : '채팅을 이용하려면 로그인해 주세요.'}</p><button type="button" onClick={session.requireLogin}>로그인</button></div> : <>
      <div ref={messageList} className="agent-chat-messages" role="log" aria-live="polite" aria-relevant="additions">
        {chat.messages.map(message => {
          const answer = workspaceAnswerText(message.content, message.workspace);
          return <div key={message.id} className={`agent-message agent-message-${message.role}`}>
          {message.role === 'assistant' && <img className="agent-answer-mascot" src="/assets/story/mascot.svg" width="28" height="28" alt="오푸냥이" draggable="false" />}
          {message.role === 'assistant' && message.progress && <AgentProgress progress={message.progress} preview={isAgentPreview} />}
          {(answer || (message.role === 'assistant' && message.sources?.length > 0)) && (message.role === 'assistant'
            ? <div ref={message.id === chat.messages.at(-1)?.id ? latestAnswer : undefined} className="agent-answer"><ReactMarkdown remarkPlugins={answerRemarkPlugins(message.sources)} components={answerComponents} skipHtml>{answer || ''}</ReactMarkdown></div>
            : <p>{message.content}</p>)}
          {message.status === 'cancelled' && <small>{message.presentationOnly ? '답변 표시 중단' : '답변 생성 중단'}{message.content ? ' · 일부 답변' : ''}</small>}
          {message.status === 'failed' && <small>답변 미완료</small>}
          {message.status === 'completed' && message.memoryResetReason && <small>이전 대화 기억이 초기화되어 새 대화로 답변했어요.</small>}
          <WorkspaceRunStatus run={message.workspace} onStop={() => chat.stopWorkspace(message.id)} />

        </div>; })}
        <div ref={bottom} />
      </div>
      {chat.error && <p className="agent-chat-error" role="alert">{chat.error} <button type="button" onClick={chat.retry} disabled={chat.pending}>다시 시도</button></p>}
      {/* 입력창 가까이에서 고를 수 있게 하단에 둔다. 첫 질문을 보내면 숨겨 대화 공간을 확보한다. */}
      {!chat.messages.length && !chat.pending && <details className="agent-chat-faq" open>
        <summary aria-label="추천 질문 접기 또는 펼치기"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 8 5 5 5-5"/></svg></summary>
        {choosingModel && <p>어떤 GPU를 보고 계세요?</p>}
        {choosingModel ? <>
          <div ref={entryChoices} className="agent-entry-models" role="group" aria-label="GPU 모델 선택">
            {GPU_MODELS.map(name => <button key={name} type="button" onClick={() => { const question = agentEntryQuestion(name, 'market'); if (question) chat.send(question.prompt); }}>{name}</button>)}
          </div>
          <button type="button" className="agent-entry-back" onClick={() => setChoosingModel(false)}>다른 질문 고르기</button>
        </> : <>
          <div ref={entryChoices} className="agent-chat-faq-group">
            {starterQuestions.map(question => <button key={question.prompt} type="button" onClick={() => selectQuestion(question.prompt)}><span>{question.label}</span><span aria-hidden="true">↗</span></button>)}
          </div>
          <button type="button" className="agent-entry-back" onClick={() => setChoosingModel(true)}>다른 GPU 모델 질문하기</button>
        </>}
      </details>}
      {latest?.role === 'assistant' && <AgentSuggestions key={latest.id} message={costMessage} latestId={latest.id} pending={chat.pending || latest.workspace?.status === 'running'} fallbackQuestions={fallbackQuestions} onSelect={selectQuestion} />}
      {selectionNotice && <p className="agent-selection-notice" role="status">{selectionNotice}</p>}
      <form className="agent-chat-form" onSubmit={async event => {
        event.preventDefault();
        const submitted = input;
        if (!submitted.trim() || chat.pending) return;
        setInput('');
        const sent = await sendInput();
        if (sent) setSelection(null);
        else setInput(current => current || submitted);
      }}>
        <div className="agent-chat-composer" data-state={chat.pending ? 'pending' : input.trim() ? 'ready' : 'empty'}>
        <textarea ref={field} value={input} onChange={event => { setInput(event.target.value); if (!event.target.value.trim()) setSelection(null); }} onKeyDown={event => {
          // # 2026-11-11 | Enter 전송, Shift+Enter 줄바꿈. 한글 조합 중 Enter는 전송하지 않음
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
            event.preventDefault();
            if (!chat.pending && input.trim()) event.currentTarget.form?.requestSubmit();
          }
        }} disabled={chat.pending} rows={1} maxLength={4000} aria-label="질문 입력" placeholder="오푸냥이와 대화하세요" />
        {chat.pending
          ? <button type="button" onClick={event => { event.preventDefault(); chat.stop(); }} aria-label="답변 중단">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
            </button>
          : <button type="submit" disabled={!input.trim()} aria-label="질문 전송">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 19V5m-7 7 7-7 7 7" />
              </svg>
            </button>}
        </div>
      </form></>}
    </section>}
    {/* # 2026-11-20 | Gmail처럼 오른쪽 끝에 고정된 한 개의 도구 탭. 둥근 하단 버튼은 대체 */}
    <aside className="agent-rail" aria-label="화면과 도구">
      {onHomeSelect && <button className="agent-rail-tab home-rail-tab" type="button" aria-label="검색 홈" aria-pressed={homeSelected}
        aria-controls="search-home" onClick={onHomeSelect}>
        {/* # 2026-11-24 | 홈을 맨 위에 두고 Agent·즐겨찾기·원가계산 순으로 배치한다. */}
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9" />
        </svg>
        <span className="agent-rail-tooltip" aria-hidden="true">홈</span>
      </button>}
      <button ref={launcher} className="agent-rail-tab" type="button" aria-label={open ? '채팅 닫기' : '채팅 열기'}
        aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => open ? close() : onOpenChange(true)}>
        <img src="/favicon.svg" alt="" width="28" height="28" />
        <span className="agent-rail-tooltip" aria-hidden="true">Agent</span>
      </button>
      {onFavoritesToggle && <button className="agent-rail-tab favorites-rail-tab" type="button" aria-label="즐겨찾기&비교 보기" aria-expanded={favoritesOpen} onClick={onFavoritesToggle}>
        <svg width="25" height="25" viewBox="0 0 24 24" fill="#ffe697" stroke="#d9b65d" strokeWidth="1.1" strokeLinejoin="round" aria-hidden="true"><path d="M11.1 3.9Q12 2.1 12.9 3.9L15.1 8.3Q15.3 8.7 15.8 8.8L20.6 9.5Q22.6 9.8 21.1 11.2L17.6 14.6Q17.2 14.9 17.3 15.4L18.1 20.2Q18.4 22.2 16.6 21.2L12.4 19Q12 18.8 11.6 19L7.4 21.2Q5.6 22.2 5.9 20.2L6.7 15.4Q6.8 14.9 6.4 14.6L2.9 11.2Q1.4 9.8 3.4 9.5L8.2 8.8Q8.7 8.7 8.9 8.3Z" /></svg>
        {favoriteCount > 0 && <span className="favorites-rail-count" aria-hidden="true">{favoriteCount}</span>}
        <span className="agent-rail-tooltip" aria-hidden="true">즐겨찾기&amp;비교</span>
      </button>}
      {onCostSelect && <button className="agent-rail-tab cost-rail-tab" type="button" aria-label="원가계산 보기" aria-pressed={costSelected}
        aria-controls="workspace-cost" onClick={onCostSelect}>
        {/* # 2026-11-24 | 원가계산 바로가기의 + / − 픽토그램. 펼침/접힘 기호가 아닌 탭 아이콘이다. */}
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M4 9h6M7 6v6M10.5 17 13.5 7M14 15h6" />
        </svg>
        <span className="agent-rail-tooltip" aria-hidden="true">원가계산</span>
      </button>}
      {onReportSelect && <button className="agent-rail-tab report-rail-tab" type="button" aria-label="원가 분석 보고서 보기" aria-pressed={reportSelected}
        aria-controls="workspace-report" onClick={onReportSelect}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 3h9l5 5v13H5zM14 3v5h5M8 11h8M8 17v1M12 15v3M16 13v5" />
        </svg>
        <span className="agent-rail-tooltip" aria-hidden="true">원가 보고서</span>
      </button>}
      {/* 2026-12-04 | 원가 다음 단계인 견적 화면. 원가와 같은 로그인을 쓴다. */}
      {onQuoteSelect && <button className="agent-rail-tab quote-rail-tab" type="button" aria-label="견적 보기" aria-pressed={quoteSelected}
        aria-controls="workspace-quotes" onClick={onQuoteSelect}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6.5 3h7.5l4.5 4.5V21h-12z" /><path d="M14 3v4.5h4.5M9.5 12.5h6M9.5 16.5h4" />
        </svg>
        <span className="agent-rail-tooltip" aria-hidden="true">견적</span>
      </button>}
      {onSellersToggle && <button className="agent-rail-tab sellers-rail-tab" type="button" aria-label="판매처 목록" aria-expanded={sellersOpen} onClick={onSellersToggle}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 9l2-5h14l2 5M4 11v9h16v-9M9 20v-6h6v6M3 9c0 4 4 4 4 0 0 4 5 4 5 0 0 4 5 4 5 0 0 4 4 4 4 0"/></svg>
        <span className="agent-rail-tooltip" aria-hidden="true">판매처</span>
      </button>}
    </aside>
  </>;
}
