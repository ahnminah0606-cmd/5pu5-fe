// # 2026-11-09 | 대화 상태·중복 전송 방지·취소·오류 처리. API 응답은 서비스에서 해석
import { useEffect, useRef, useState } from 'react';
import { sendAgentMessage } from '../services/agentApi.js';

export default function useAgentChat(context) {
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const conversation = useRef(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  async function send(raw) {
    const message = raw.trim();
    if (!message || request.current) return false;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError('');
    try {
      const result = await sendAgentMessage({ message, messages, context, conversationId: conversation.current, signal: controller.signal });
      if (controller.signal.aborted) return false;
      conversation.current = result.conversationId;
      setMessages(current => [...current,
        { id: crypto.randomUUID(), role: 'user', content: message },
        { id: crypto.randomUUID(), role: 'assistant', content: result.answer, sources: result.sources },
      ]);
      return true;
    } catch (failure) {
      if (failure.name !== 'AbortError') setError(failure.message || '연결을 확인해 주세요.');
      return false;
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }
  return { messages, pending, error, send };
}
