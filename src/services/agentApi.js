// # 2026-11-10 | 실제 AI는 message만 받는 SSE. 데모는 별도 모드이며 API 오류 대체 금지
import { createAgentStream } from './agentStream.js';
import { authSession } from './authSession.js';
import { getRuntimeConfig } from './runtimeConfig.js';
import { getPublicSettings } from './publicSettings.js';
export const isAgentPreview = getPublicSettings().agentMode === 'demo';
const streamChat = createAgentStream({ requireAuth: true, getAccessToken: authSession.getAccessToken, onUnauthorized: authSession.invalidate, renewAccessToken: authSession.renew });

export async function sendAgentMessage({ message, context, signal, onEvent }) {
  await getRuntimeConfig();
  const { agentEndpoint: endpoint, agentMode: mode } = getPublicSettings();
  if (mode === 'demo') {
    const { sendDemoMessage } = await import('./demoAgent.js');
    return sendDemoMessage({ message, context, signal });
  }
  if (mode !== 'api' || !endpoint) throw new Error('채팅 API 연결 설정을 확인해 주세요.');
  // 대화 이력·context·conversation_id는 실제 요청에 보내지 않음 (422 방지)
  return streamChat({ endpoint, message, signal, onEvent });
}
