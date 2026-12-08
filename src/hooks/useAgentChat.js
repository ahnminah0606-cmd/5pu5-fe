// # 2026-11-10 | 요청별 assistant 한 개 갱신. 완료·실패·취소 구분과 이전 요청 이벤트 차단
// 2026-12-08 | AI feat/85 V3: 같은 대화 ID 유지, 질문 시점 화면 상태(view_context) 캡처, 완료 뒤 화면 동작(workspace) 한 번 실행
import { useEffect, useRef, useState } from 'react';
import { fetchAgentHistory, sendAgentMessage } from '../services/agentApi.js';
import { waitForReply, waitForQuestion } from '../utils/chatPresentation.js';
import { agentStageLabels, createAgentProgress, receiveAgentStage, finishAgentProgress } from '../utils/agentProgress.js';

// workspace: createWorkspaceRegistry()가 만든 등록소(없으면 화면 상태 없이 질문만 보낸다).
export default function useAgentChat(context, sessionKey = 'preview', { workspace = null } = {}) {
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [stage, setStage] = useState('');
  const [conversationId, setConversationId] = useState(null);
  const request = useRef(null);
  const lastQuestion = useRef({ message: '', options: {} });
  const mounted = useRef(true);
  // 대화 ID는 렌더와 무관하게 다음 요청에 바로 쓰도록 ref에도 둔다. startNew는 "새 대화" 다음 질문 한 번만 true.
  const conversation = useRef({ id: null, startNew: false });
  const epoch = useRef(0);
  const run = useRef(null);
  const runMessageId = useRef(null);
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort(); run.current?.abort(); }; }, []);
  function resetConversation(startNew) {
    epoch.current += 1;
    request.current?.abort(); request.current = null; run.current?.abort(); run.current = null;
    lastQuestion.current = { message: '', options: {} };
    conversation.current = { id: null, startNew };
    setMessages([]); setPending(false); setError(''); setStage(''); setConversationId(null);
  }
  // 계정이 바뀌면 이전 계정의 대화를 이어 가지 않는다.
  useEffect(() => { resetConversation(false); }, [sessionKey]);
  const rememberConversation = id => {
    if (!id) return;
    conversation.current = { id, startNew: false };
    if (mounted.current) setConversationId(id);
  };
  // 요청이 끝난 뒤에도(화면 동작 진행) 같은 세션의 메시지만 고친다.
  const patchMessage = (id, fields, version = epoch.current) => {
    if (mounted.current && version === epoch.current) setMessages(all => all.map(row => row.id === id ? { ...row, ...fields } : row));
  };

  // 응답의 화면 동작을 실행하고 진행 상태를 그 답변 메시지의 workspace 칸에 적는다.
  // 끝까지 실행하면 추천 질문을 도착한 화면용으로 바꾼다(suggestionsPage). 새 동작이 오면 이전 실행은 멈춘다.
  async function runWorkspace({ messageId, result, snapshot, version }) {
    const registry = workspaceRef.current;
    if (!registry) return;
    run.current?.abort();
    const runner = new AbortController();
    run.current = runner;
    runMessageId.current = messageId;
    try {
      const outcome = await registry.execute({ requestId: result.requestId, batch: result.workspace, snapshot, signal: runner.signal,
        onProgress: value => patchMessage(messageId, { workspace: value }, version) });
      if (outcome?.status !== 'completed') return;
      let page = null;
      try { page = registry.capture()?.context.page ?? null; } catch { page = null; }
      if (page) patchMessage(messageId, { suggestionsPage: page }, version);
    } catch (failure) {
      patchMessage(messageId, { workspace: { status: 'failed', steps: [], error: failure?.message || '화면 동작을 실행하지 못했어요.' } }, version);
    } finally {
      if (run.current === runner) run.current = null;
    }
  }

  // options.sector: 가리킨 화면 구역, options.selection: { excerpt, offeringKeys } 사용자가 고른 영역,
  // options.capabilities: 이번 턴에 허용할 동작(읽기 전용 설명은 []). 생략하면 화면이 지원하는 동작 전체를 허용한다.
  async function send(raw, { sector = null, selection = null, capabilities = null } = {}) {
    const message = raw.trim();
    if (!message || request.current) return false;
    const controller = new AbortController();
    request.current = controller;
    lastQuestion.current = { message, options: { sector, selection, capabilities } };
    const version = epoch.current;
    // 응답을 기다리는 동안 화면이 바뀔 수 있으므로 보내는 순간의 상태를 고정한다.
    let snapshot = null;
    try { snapshot = workspaceRef.current?.capture({ sector, selection, capabilities }) ?? null; } catch { snapshot = null; }
    const assistantId = crypto.randomUUID();
    let progress = createAgentProgress();
    const current = () => mounted.current && request.current === controller;
    const update = fields => { if (current()) setMessages(all => all.map(row => row.id === assistantId ? { ...row, ...fields } : row)); };
    setPending(true); setError(''); setStage('질문을 보내고 있어요…');
    setMessages(all => [...all,
      { id: crypto.randomUUID(), role: 'user', content: message },
      { id: assistantId, role: 'assistant', content: '', status: 'streaming', sources: [], progress },
    ]);
    let partialAnswer = '';
    try {
      // 질문을 먼저 표시한다. 서버 단계는 실제 수신한 status만 누적한다.
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      await waitForQuestion({ signal: controller.signal, reducedMotion });
      if (!current()) throw new DOMException('Aborted', 'AbortError');
      const startedAt = performance.now();
      setStage('답변을 준비하고 있어요…');
      const { id: previousConversation, startNew } = conversation.current;
      const result = await sendAgentMessage({ message, context, conversationId: previousConversation, newConversation: startNew,
        viewContext: snapshot?.context ?? null, signal: controller.signal, onEvent(event, payload) {
        if (!current() || controller.signal.aborted) return;
        if (event === 'status') {
          progress = receiveAgentStage(progress, payload.stage);
          setStage(agentStageLabels[payload.stage]?.active || '답변을 준비하고 있어요…');
          update({ progress });
        }
        if (event === 'delta') {
          partialAnswer += payload.text;
          setStage('답변을 작성하고 있어요…');
        }
      } });
      if (version === epoch.current) rememberConversation(result.conversationId);
      if (!current() || controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      // 검증된 done까지 받은 시점에 단계와 경과 시간을 확정한다.
      progress = finishAgentProgress(progress, 'completed');
      update({ presentationOnly: true, progress });
      await waitForReply({ startedAt, signal: controller.signal, reducedMotion });
      update({ content: result.answer, sources: result.sources, evidence: result.evidence, status: 'completed', presentationOnly: false,
        // 추천은 이 화면(동작을 실행했다면 실행을 마친 화면)용이다. 사용자가 다른 화면으로 옮기면 숨긴다.
        suggestedQuestions: result.suggestedQuestions || [], suggestionsPage: snapshot?.context.page ?? null, memoryResetReason: result.memoryResetReason || null,
        ...(result.workspaceError ? { workspace: { status: 'failed', steps: [], error: result.workspaceError } } : {}) });
      // done.completed 뒤, 답변을 보여 준 다음에 화면 동작을 순서대로 한 번 실행한다(기다리지 않음).
      if (result.workspace && snapshot) void runWorkspace({ messageId: assistantId, result, snapshot, version });
      return true;
    } catch (failure) {
      if (version === epoch.current) {
        if (failure?.conversationId) rememberConversation(failure.conversationId);
        // 지난 대화 ID가 더는 내 것이 아니면(404) 다음 질문은 최근 대화로 보낸다. 자동 재전송은 하지 않는다.
        if (failure?.status === 404) { conversation.current = { id: null, startNew: false }; if (mounted.current) setConversationId(null); }
      }
      if (current()) {
        const cancelled = failure.name === 'AbortError';
        progress = finishAgentProgress(progress, cancelled ? 'cancelled' : 'failed');
        update({ content: partialAnswer, status: cancelled ? 'cancelled' : 'failed', sources: [], suggestedQuestions: [], progress });
        if (!cancelled) setError(failure.message || '연결을 확인해 주세요.');
      }
      return false;
    } finally {
      // 취소를 포함한 모든 종료에서 해제. 과거 요청이 새 요청을 해제하지 않음
      if (request.current === controller) {
        request.current = null;
        if (mounted.current) { setPending(false); setStage(''); }
      }
    }
  }

  // 새로고침 뒤 이전 대화를 보여 줄 때만 쓴다. 이력의 답변으로 화면 동작을 다시 실행하지 않는다.
  async function loadHistory({ conversationId: selected = conversation.current.id, signal } = {}) {
    if (request.current) return false;
    const version = epoch.current;
    const history = await fetchAgentHistory({ conversationId: selected, signal });
    if (!mounted.current || version !== epoch.current || request.current) return false;
    rememberConversation(history.conversationId);
    setMessages(history.messages.map(row => ({ id: crypto.randomUUID(), role: row.role, content: row.content, restored: true,
      status: row.role === 'assistant' ? 'completed' : row.status === 'COMPLETED' ? undefined : row.status === 'STOPPED' ? 'cancelled' : 'failed', sources: [] })));
    return true;
  }

  return { messages, pending, error, stage, send, conversationId, loadHistory,
    stop: () => request.current?.abort(),
    // 진행 중인 화면 동작만 멈춘다. 이미 끝난 단계는 화면에 남는다.
    stopWorkspace: messageId => { if (messageId === runMessageId.current) run.current?.abort(); },
    // 다음 질문을 서버의 새 대화로 시작한다(new_conversation: true).
    startNewConversation: () => resetConversation(true),
    retry: () => lastQuestion.current.message ? send(lastQuestion.current.message, lastQuestion.current.options) : Promise.resolve(false),
  };
}
