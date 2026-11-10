// # 2026-11-09 | Agent HTTP 연결 전용. UI와 분리하고 API 키는 브라우저에 보관하지 않음
const endpoint = import.meta.env?.VITE_AGENT_ENDPOINT || '';
// # 2026-11-10 | 명시적 데모 또는 미연결일 때만 데모 사용. 실제 API 실패는 그대로 오류 처리
const mode = import.meta.env?.VITE_AGENT_MODE || (endpoint ? 'api' : 'demo');

export async function sendAgentMessage({ message, messages, context, conversationId, signal }) {
  if (mode === 'demo') {
    const { sendDemoMessage } = await import('./demoAgent.js');
    return sendDemoMessage({ message, context, conversationId, signal });
  }
  if (!endpoint) throw new Error('아직 채팅 서비스가 연결되지 않았어요.');
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      message,
      conversation_id: conversationId,
      messages: messages.map(({ role, content }) => ({ role, content })),
      context,
    }),
  });
  if (!response.ok) throw new Error('답변을 받지 못했어요. 잠시 후 다시 시도해 주세요.');
  const data = await response.json();
  if (typeof data.answer !== 'string' || !data.answer.trim()) throw new Error('답변 형식을 확인할 수 없어요.');
  return {
    answer: data.answer,
    conversationId: typeof data.conversation_id === 'string' ? data.conversation_id : conversationId,
    sources: Array.isArray(data.sources) ? data.sources.filter(source => {
      try { return ['http:', 'https:'].includes(new URL(source.url).protocol); } catch { return false; }
    }).map(source => ({ url: source.url, title: source.title || '출처', fetchedAt: source.fetched_at || null })) : [],
  };
}
