// # 2026-11-10 | 요청별 assistant 한 개 갱신. 완료·실패·취소 구분과 이전 요청 이벤트 차단
import { useEffect, useRef, useState } from 'react';
import { sendAgentMessage } from '../services/agentApi.js';
import { waitForReply, waitForQuestion } from '../utils/chatPresentation.js';
import { agentStageLabels, createAgentProgress, receiveAgentStage, finishAgentProgress } from '../utils/agentProgress.js';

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
      const result = await sendAgentMessage({ message, context, signal: controller.signal, onEvent(event, payload) {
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
      if (!current() || controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      // 검증된 done까지 받은 시점에 단계와 경과 시간을 확정한다.
      progress = finishAgentProgress(progress, 'completed');
      update({ presentationOnly: true, progress });
      await waitForReply({ startedAt, signal: controller.signal, reducedMotion });
      update({ content: result.answer, sources: result.sources, evidence: result.evidence, status: 'completed', presentationOnly: false, suggestedQuestions: result.suggestedQuestions || [], memoryResetReason: result.memoryResetReason || null });
      return true;
    } catch (failure) {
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
  return { messages, pending, error, stage, send,
    stop: () => request.current?.abort(),
    retry: () => lastQuestion.current ? send(lastQuestion.current) : Promise.resolve(false),
  };
}
