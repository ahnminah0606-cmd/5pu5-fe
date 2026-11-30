// # 2026-11-10 | 요청별 assistant 한 개 갱신. 완료·실패·취소 구분과 이전 요청 이벤트 차단
import { useEffect, useRef, useState } from 'react';
import { sendAgentMessage } from '../services/agentApi.js';
import { waitForReply, waitForQuestion } from '../utils/chatPresentation.js';
const stageLabels = { accepted: '질문을 접수했어요…', analyzing: '질문을 분석하고 있어요…', querying: '가격을 조회하고 있어요…', clarifying: '필요한 조건을 확인하고 있어요…', formatting: '근거를 확인하고 있어요…', generating: '답변을 작성하고 있어요…' };

export default function useAgentChat(context, sessionKey = 'preview') {
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [stage, setStage] = useState('');
  const request = useRef(null);
  const lastQuestion = useRef('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort(); }; }, []);
  useEffect(() => {
    request.current?.abort(); request.current = null; lastQuestion.current = '';
    setMessages([]); setPending(false); setError(''); setStage('');
  }, [sessionKey]);

  async function send(raw) {
    const message = raw.trim();
    if (!message || request.current) return false;
    const controller = new AbortController();
    request.current = controller;
    lastQuestion.current = message;
    const assistantId = crypto.randomUUID();
    const current = () => mounted.current && request.current === controller;
    const update = fields => { if (current()) setMessages(all => all.map(row => row.id === assistantId ? { ...row, ...fields } : row)); };
    setPending(true); setError(''); setStage('질문을 보내고 있어요…');
    setMessages(all => [...all,
      { id: crypto.randomUUID(), role: 'user', content: message },
      { id: assistantId, role: 'assistant', content: '', status: 'streaming', sources: [] },
    ]);
    let partialAnswer = '';
    try {
      // 질문을 먼저 보여 준 뒤 점 세 개로 대기. SSE 수신·검증은 기존 서비스에서 유지한다.
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      await waitForQuestion({ signal: controller.signal, reducedMotion });
      if (!current()) throw new DOMException('Aborted', 'AbortError');
      const startedAt = performance.now();
      setStage('답변을 준비하고 있어요…');
      const result = await sendAgentMessage({ message, context, signal: controller.signal, onEvent(event, payload) {
        if (!current() || controller.signal.aborted) return;
        if (event === 'status') setStage(stageLabels[payload.stage]);
        if (event === 'delta') {
          partialAnswer += payload.text;
          setStage('답변을 작성하고 있어요…');
        }
      } });
      if (!current() || controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      // 완료 응답을 받은 뒤에도 너무 빠른 데모는 점을 잠깐 보여 주고 전체 답변으로 교체.
      update({ presentationOnly: true });
      await waitForReply({ startedAt, signal: controller.signal, reducedMotion });
      update({ content: result.answer, sources: result.sources, evidence: result.evidence, status: 'completed', presentationOnly: false, suggestedQuestions: result.suggestedQuestions || [], memoryResetReason: result.memoryResetReason || null });
      return true;
    } catch (failure) {
      if (current()) {
        const cancelled = failure.name === 'AbortError';
        update({ content: partialAnswer, status: cancelled ? 'cancelled' : 'failed', sources: [], suggestedQuestions: [] });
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
  return { messages, pending, error, stage, send,
    stop: () => request.current?.abort(),
    retry: () => lastQuestion.current ? send(lastQuestion.current) : Promise.resolve(false),
  };
}
