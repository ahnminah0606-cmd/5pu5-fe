// # 2026-11-10 | Spring 공통 응답: HTTP 상태와 success를 함께 검사. Agent SSE에는 적용하지 않음
export async function readApiResponse(response) {
  let payload;
  try { payload = await response.json(); }
  catch (cause) {
    const error = new Error(`응답 데이터 형식을 확인할 수 없어요.${response.ok ? '' : ` (HTTP ${response.status})`}`, { cause });
    error.status = response.status;
    error.code = 'INVALID_JSON_RESPONSE';
    throw error;
  }
  if (!response.ok || payload?.success !== true) {
    const error = new Error(payload?.error?.message || `요청을 처리하지 못했어요. (HTTP ${response.status})`);
    error.status = response.status;
    error.code = payload?.error?.code || 'UNKNOWN_ERROR';
    error.details = Array.isArray(payload?.error?.details) ? payload.error.details : [];
    throw error;
  }
  if (!Object.hasOwn(payload, 'data')) throw new Error('응답 데이터 형식을 확인할 수 없어요.');
  return payload.data;
}
