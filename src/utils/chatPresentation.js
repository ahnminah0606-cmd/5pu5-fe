// # 2026-11-16 | 질문 먼저 표시 → 점 세 개 → 최종 답변. 서버 작업과 화면 대기를 구분
function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); signal?.removeEventListener('abort', cancel); reject(new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); resolve(); }, ms);
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
  });
}
// 새 질문을 읽을 짧은 간격. 중단하면 서버 요청도 시작하지 않는다.
export async function waitForQuestion({ signal, reducedMotion = false, wait = pause } = {}) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (!reducedMotion) await wait(600, signal);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
}
export async function waitForReply({ startedAt, signal, reducedMotion = false, now = () => performance.now(), wait = pause } = {}) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  // 이미 오래 걸린 실제 응답에는 지연을 더하지 않는다.
  const remaining = Math.max(0, 900 - (now() - startedAt));
  if (!reducedMotion && remaining > 0) await wait(remaining, signal);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
}
