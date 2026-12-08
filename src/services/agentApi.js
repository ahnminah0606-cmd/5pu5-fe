// # 2026-11-10 | 실제 AI SSE. 데모는 별도 모드이며 API 오류 대체 금지
// 2026-12-08 | AI feat/85: 대화 ID 유지, 화면 상태(view_context) 전송, 대화 이력 복원
import { createAgentStream, isConversationId } from './agentStream.js';
import { authSession } from './authSession.js';
import { getRuntimeConfig } from './runtimeConfig.js';
import { getPublicSettings } from './publicSettings.js';
export const isAgentPreview = getPublicSettings().agentMode === 'demo';
const streamChat = createAgentStream({ requireAuth: true, getAccessToken: authSession.getAccessToken, onUnauthorized: authSession.invalidate, renewAccessToken: authSession.renew });

export async function sendAgentMessage({ message, context, conversationId = null, newConversation = false, viewContext = null, signal, onEvent }) {
  await getRuntimeConfig();
  const { agentEndpoint: endpoint, agentMode: mode, agentDemoWorkspace, agentWorkspaceEnabled } = getPublicSettings();
  if (mode === 'demo') {
    // 데모 답변은 대화 ID를 서버에 남기지 않는다. 화면 동작은 agentDemoWorkspace를 켰을 때만 흉내 낸다.
    const { sendDemoMessage } = await import('./demoAgent.js');
    return sendDemoMessage({ message, context, conversationId, viewContext, workspace: agentDemoWorkspace, signal, onEvent });
  }
  if (mode !== 'api' || !endpoint) throw new Error('채팅 API 연결 설정을 확인해 주세요.');
  // 대화 이력과 화면 필터 원문(context)은 보내지 않는다(서버가 400으로 거부). 화면 상태는 view_context 계약으로만 보낸다.
  return streamChat({ endpoint, message, conversationId, newConversation, viewContext, workspaceEnabled: agentWorkspaceEnabled, signal, onEvent });
}

// GET /api/v1/chat/history 검증. 실패·중단 턴은 질문에만 status가 붙는다. 근거·추천·화면 동작은 이력에 없다.
export function normalizeChatHistory(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.messages)
    || (data.conversation_id != null && !isConversationId(data.conversation_id))) throw new Error('대화 이력 형식을 확인할 수 없어요.');
  const messages = data.messages.map(row => {
    if (!row || !['user', 'assistant'].includes(row.role) || typeof row.content !== 'string'
      || (row.status != null && !['COMPLETED', 'STOPPED', 'ERROR'].includes(row.status))) throw new Error('대화 이력 형식을 확인할 수 없어요.');
    return { role: row.role, content: row.content, status: row.status || 'COMPLETED' };
  });
  return { conversationId: data.conversation_id ?? null, messages };
}

export function agentHistoryEndpoint(streamEndpoint) {
  return typeof streamEndpoint === 'string' && /\/stream\/?$/.test(streamEndpoint) ? streamEndpoint.replace(/\/stream\/?$/, '/history') : null;
}

// 새로고침 뒤 내 최근 대화(또는 지정 대화)를 다시 보여 줄 때 쓴다. 화면 동작은 다시 실행하지 않는다.
export async function fetchAgentHistory({ conversationId = null, signal, fetchImpl = globalThis.fetch, getAccessToken = authSession.getAccessToken, endpoint } = {}) {
  await getRuntimeConfig();
  const settings = getPublicSettings();
  if (settings.agentMode !== 'api') return { conversationId: null, messages: [] };
  const url = endpoint || agentHistoryEndpoint(settings.agentEndpoint);
  if (!url) throw new Error('채팅 이력 주소를 확인해 주세요.');
  const token = getAccessToken();
  if (!token) throw Object.assign(new Error('채팅을 이용하려면 로그인해 주세요.'), { status: 401, code: 'UNAUTHORIZED' });
  const query = isConversationId(conversationId) ? `?conversation_id=${encodeURIComponent(conversationId)}` : '';
  const response = await fetchImpl(`${url}${query}`, { signal, credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
  if (response.status === 401) { authSession.invalidate(token); throw Object.assign(new Error('로그인이 만료됐어요. 다시 로그인해 주세요.'), { status: 401, code: 'UNAUTHORIZED' }); }
  if (response.status === 404) throw Object.assign(new Error('대화를 찾을 수 없어요.'), { status: 404, code: 'RESOURCE_NOT_FOUND' });
  if (!response.ok) throw Object.assign(new Error(`대화 이력을 불러오지 못했어요. (HTTP ${response.status})`), { status: response.status });
  return normalizeChatHistory(await response.json());
}
