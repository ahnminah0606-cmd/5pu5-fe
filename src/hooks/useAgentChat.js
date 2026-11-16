// # 2026-11-10 | 요청별 assistant 한 개 갱신. 완료·실패·취소 구분과 이전 요청 이벤트 차단
import { useEffect, useRef, useState } from 'react';
import { sendAgentMessage } from '../services/agentApi.js';
const stageLabels = { accepted: '질문을 접수했어요…', analyzing: '질문을 분석하고 있어요…', querying: '가격을 조회하고 있어요…', clarifying: '필요한 조건을 확인하고 있어요…', formatting: '근거를 확인하고 있어요…', generating: '답변을 작성하고 있어요…' };

export default function useAgentChat(context) {
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [stage, setStage] = useState('');
  const request = useRef(null);
  const lastQuestion = useRef('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort(); }; }, []);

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
    try {
      const result = await sendAgentMessage({ message, context, signal: controller.signal, onEvent(event, payload) {
        if (!current() || controller.signal.aborted) return;
        if (event === 'status') setStage(stageLabels[payload.stage]);
        if (event === 'delta') {
          setStage('답변을 작성하고 있어요…');
          setMessages(all => all.map(row => row.id === assistantId ? { ...row, content: row.content + payload.text } : row));
        }
        if (event === 'result') update({ content: payload.answer, evidence: payload.data });
      } });
      if (!current() || controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      update({ content: result.answer, sources: result.sources, evidence: result.evidence, status: 'completed', suggestedQuestions: result.suggestedQuestions || [], memoryResetReason: result.memoryResetReason || null });
      return true;
    } catch (failure) {
      if (current()) {
        const cancelled = failure.name === 'AbortError';
        update({ status: cancelled ? 'cancelled' : 'failed', sources: [], suggestedQuestions: [] });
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
