// # 2026-11-16 | 한 번에 받은 답변은 1.2~2.4초 동안 표시. 서버 작업 지연이 아닌 화면 표시 효과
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
export async function revealAnswer(text, { signal, onText, reducedMotion = false, wait = pause } = {}) {
  const chars = Array.from(text);
  const cancelled = () => { if (signal?.aborted) throw new DOMException('Aborted', 'AbortError'); };
  cancelled();
  if (reducedMotion || !chars.length) { onText(text); return; }
  const duration = Math.max(1200, Math.min(2400, chars.length * 10));
  const frames = Math.ceil(duration / 32);
  for (let frame = 1; frame <= frames; frame++) {
    await wait(32, signal); cancelled();
    onText(chars.slice(0, Math.ceil(chars.length * frame / frames)).join(''));
  }
}
