// # 2026-11-10 | AI팀 SSE v1 계약. POST 질문만 전송하고 스트림·한글 분할·종료·취소 검증
// 2026-12-08 | AI feat/85: 선택 필드 conversation_id·new_conversation·view_context 전송, result.workspace·conversation_id 수신
import { EventSourceParserStream } from 'eventsource-parser/stream';
import { parseWorkspaceBatch } from '../utils/workspaceContract.js';

const stages = ['accepted', 'analyzing', 'querying', 'clarifying', 'formatting', 'generating'];
const codes = ['REQUEST_TIMEOUT', 'DB_UNAVAILABLE', 'MODEL_UNAVAILABLE', 'AGENT_ERROR'];
// selection_result: AI V3 영역 선택 설명(data.intent=selection). 화면 동작 없이 답변만 표시한다.
const statuses = ['sample_results', 'insufficient_collected_evidence', 'needs_details', 'calculation_preview', 'personal_data', 'workspace_actions', 'selection_result'];
const invalid = () => new Error('채팅 응답 형식을 확인할 수 없어요.');
const abortError = () => new DOMException('Aborted', 'AbortError');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isConversationId = value => typeof value === 'string' && uuid.test(value);

// 요청 본문. 서버는 모르는 필드(messages, context 등)를 400으로 거부하므로 계약에 있는 필드만 싣는다.
export function chatRequestBody({ message, conversationId = null, newConversation = false, viewContext = null }) {
  return {
    message: message.trim(),
    // 새 대화를 시작할 때는 대화 ID를 함께 보내지 않는다(서버 검증).
    ...(newConversation ? { new_conversation: true } : isConversationId(conversationId) ? { conversation_id: conversationId } : {}),
    ...(viewContext ? { view_context: viewContext } : {}),
  };
}

// 선택 필드가 없는 기존 SSE와 호환하되, 추천은 전송 가능한 문자열 최대 3개만 허용한다.
export function suggestedQuestions(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 3 || value.some(text => typeof text !== 'string' || !text.trim() || Array.from(text.trim()).length > 4000)) throw invalid();
  return [...new Set(value.map(text => text.trim()))];
}

export function sourcesFromEvidence(data) {
  const seen = new Set();
  return (data?.rows || []).flatMap(row => {
    try {
      const url = new URL(row?.source_url);
      if (!['http:', 'https:'].includes(url.protocol) || seen.has(url.href)) return [];
      seen.add(url.href);
      return [{ url: url.href, title: [row.provider, row.product].filter(Boolean).join(' · ') || '출처', fetchedAt: row.fetched_at || null }];
    } catch { return []; }
  });
}

export function createAgentStream({ fetchImpl = globalThis.fetch, timeoutMs = 75000, getAccessToken = () => null, onUnauthorized = () => {}, renewAccessToken = async () => null, requireAuth = false } = {}) {
  return async function streamChat({ endpoint, message, conversationId = null, newConversation = false, viewContext = null, workspaceEnabled = true, signal, onEvent = () => {} }) {
    if (typeof message !== 'string' || !message.trim() || Array.from(message.trim()).length > 4000) throw new Error('질문은 1~4000자로 입력해 주세요.');
    const body = JSON.stringify(chatRequestBody({ message, conversationId, newConversation, viewContext: workspaceEnabled ? viewContext : null }));
    if (signal?.aborted) throw abortError();
    let token = getAccessToken();
    if (requireAuth && !token) {
      onUnauthorized(null);
      throw Object.assign(new Error('채팅을 이용하려면 로그인해 주세요.'), { status: 401, code: 'UNAUTHORIZED' });
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    let timedOut = false, reader;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    let requestId, sequence = 0, result, failure, conversation = null;
    try {
      const send = () => fetchImpl(endpoint, {
        method: 'POST', signal: controller.signal,
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body,
      });
      let response = await send();
      // ingress가 401을 주면 질문은 아직 처리 전이다. 갱신 토큰으로 새 access 토큰을 받아 한 번만 다시 보낸다.
      if (response.status === 401 && token) {
        const fresh = await renewAccessToken(token);
        if (fresh && fresh !== token) { try { await response.body?.cancel(); } catch { /* 첫 401 본문은 읽지 않음 */ } token = fresh; response = await send(); }
      }
      if (response.status === 401) {
        // ingress의 401은 HTML/텍스트/빈 본문일 수 있다. JSON 파싱 전에 상태로 처리한다.
        onUnauthorized(token);
        try { await response.body?.cancel(); } catch { /* 401 상태 판단은 본문 오류와 무관 */ }
        throw Object.assign(new Error('로그인이 만료됐어요. 다시 로그인해 주세요.'), { status: 401, code: 'UNAUTHORIZED' });
      }
      if (!response.ok) {
        let payload;
        try { payload = await response.json(); } catch { /* HTTP 상태로 오류 안내 */ }
        const fallback = response.status === 400 ? '질문 형식을 확인해 주세요. (HTTP 400)' : response.status === 422 ? '질문 형식을 확인해 주세요. (HTTP 422)'
          : response.status === 503 ? '채팅 서버가 아직 준비되지 않았어요. (HTTP 503)'
          : `채팅 요청을 처리하지 못했어요. (HTTP ${response.status})`;
        const detail = payload?.error || payload?.detail;
        const details = Array.isArray(detail?.details) ? detail.details.filter(item => typeof item?.field === 'string' && typeof item?.reason === 'string') : [];
        const message = typeof detail?.message === 'string' && detail.message.trim() ? detail.message : fallback;
        throw Object.assign(new Error(message), { status: response.status, code: detail?.code || 'HTTP_ERROR', details });
      }
      if (!response.headers.get('content-type')?.includes('text/event-stream') || !response.body) {
        await response.body?.cancel();
        throw new Error('SSE 응답을 확인해 주세요.');
      }
      // 서버가 이번 턴을 저장한 대화. 답변이 실패해도 같은 대화를 이어 갈 수 있게 헤더 값을 먼저 기억한다.
      const headerConversation = response.headers.get('x-conversation-id');
      if (isConversationId(headerConversation)) conversation = headerConversation;
      reader = response.body.pipeThrough(new TextDecoderStream())
        .pipeThrough(new EventSourceParserStream({ onError: 'terminate', maxBufferSize: 2 * 1024 * 1024 })).getReader();
      while (true) {
        const frame = await reader.read();
        if (controller.signal.aborted) throw abortError();
        if (frame.done) throw failure || new Error('답변 완료 전에 연결이 끊겼어요. 받은 내용은 미완성입니다.');
        const { event, data, id } = frame.value;
        const payload = JSON.parse(data);
        if (!payload || typeof payload !== 'object') throw invalid();
        if (payload.schema_version !== 1) throw new Error('지원하지 않는 채팅 응답 버전이에요.');
        if (typeof payload.request_id !== 'string' || !payload.request_id || !Number.isInteger(payload.sequence)
          || payload.sequence !== sequence + 1 || (requestId && payload.request_id !== requestId)
          || id !== `${payload.request_id}:${payload.sequence}`) throw invalid();
        requestId = payload.request_id; sequence = payload.sequence;
        if (event === 'status') {
          if (result || failure || !stages.includes(payload.stage)) throw invalid();
        } else if (event === 'delta') {
          if (result || failure || typeof payload.text !== 'string' || !payload.text) throw invalid();
        } else if (event === 'result') {
          if (result || failure || payload.format !== 'markdown' || typeof payload.answer !== 'string' || !payload.answer.trim()
            || !payload.data || payload.data.schema_version !== 1 || !statuses.includes(payload.data.status)
            || !Array.isArray(payload.data.rows)) throw invalid();
          if (payload.data.status === 'needs_details' && (!Array.isArray(payload.data.missing_fields)
            || !payload.data.missing_fields.length || payload.data.missing_fields.some(field => typeof field !== 'string' || !field.trim()))) {
            throw Object.assign(new Error('AI가 확인할 조건이나 분석 결과를 보내지 못했어요. 질문을 다시 보내 주세요.'), { code: 'EMPTY_CLARIFICATION' });
          }
          if (payload.memory_reset_reason != null && !['turn_limit', 'token_limit'].includes(payload.memory_reset_reason)) throw invalid();
          if (payload.conversation_id != null && !isConversationId(payload.conversation_id)) throw invalid();
          if (payload.conversation_id) conversation = payload.conversation_id;
          // 화면 동작이 계약과 다르면 답변은 살리고 동작만 버린다(부분 실행 금지).
          let workspace = null, workspaceError = null;
          try { workspace = parseWorkspaceBatch(payload.workspace, viewContext); }
          catch (error) { workspaceError = error.message; }
          result = { answer: payload.answer, evidence: payload.data, sources: sourcesFromEvidence(payload.data),
            suggestedQuestions: suggestedQuestions(payload.suggested_questions), memoryResetReason: payload.memory_reset_reason ?? null,
            requestId: payload.request_id, workspace, workspaceError };
        } else if (event === 'error') {
          if (failure || !codes.includes(payload.code) || typeof payload.message !== 'string') throw invalid();
          failure = Object.assign(new Error(payload.message || '답변 생성에 실패했어요.'), { code: payload.code });
        } else if (event === 'done') {
          if (!['completed', 'failed'].includes(payload.outcome) || (payload.outcome === 'completed' && (!result || failure))) throw invalid();
          onEvent(event, payload);
          if (payload.outcome === 'failed') throw failure || new Error('답변 생성에 실패했어요. 받은 내용은 미완성입니다.');
          return { ...result, conversationId: conversation };
        } else throw invalid();
        onEvent(event, payload);
      }
    } catch (error) {
      // 실패·취소에도 서버가 알려 준 대화 ID를 붙여 다음 질문이 같은 대화로 이어지게 한다.
      const withConversation = value => (conversation && value && typeof value === 'object' ? Object.assign(value, { conversationId: conversation }) : value);
      if (signal?.aborted) throw withConversation(abortError());
      if (timedOut) throw withConversation(Object.assign(new Error('답변 대기 시간이 초과됐어요. 다시 시도해 주세요.'), { code: 'CLIENT_TIMEOUT' }));
      if (error instanceof SyntaxError) throw withConversation(invalid());
      if (error instanceof TypeError) throw withConversation(new Error('채팅 서버에 연결할 수 없어요.'));
      throw withConversation(error);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (reader) {
        try { await reader.cancel(); } catch { /* 이미 닫힌 스트림 */ }
        finally { reader.releaseLock(); }
      }
    }
  };
}
