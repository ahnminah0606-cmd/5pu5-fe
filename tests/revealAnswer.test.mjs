import test from 'node:test';
import assert from 'node:assert/strict';
import { revealAnswer, waitForQuestion } from '../src/utils/revealAnswer.js';
test('질문을 먼저 보여주는 600ms 간격을 지키고 동작 줄이기에서는 생략', async () => {
  const waits = [];
  await waitForQuestion({ wait: async ms => waits.push(ms) });
  await waitForQuestion({ reducedMotion: true, wait: async () => assert.fail('대기 생략') });
  assert.deepEqual(waits, [600]);
});
test('질문 대기 중 취소하면 이후 요청 단계로 넘어가지 않음', async () => {
  const controller = new AbortController(); let requested = false;
  await assert.rejects(async () => {
    await waitForQuestion({ signal: controller.signal, wait: async () => controller.abort() });
    requested = true;
  }, { name: 'AbortError' });
  assert.equal(requested, false);
});
test('실제 타이머 대기도 중단 시 즉시 정리', async () => {
  const controller = new AbortController();
  const waiting = waitForQuestion({ signal: controller.signal });
  controller.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
});
test('답변은 순서대로 표시하고 한글·이모지 문자를 자르지 않음', async () => {
  const frames = []; let elapsed = 0;
  const answer = '한글🙂 답변입니다.';
  await revealAnswer(answer, { onText: text => frames.push(text), wait: async ms => { elapsed += ms; } });
  assert.equal(frames.at(-1), answer); assert.ok(frames.length > 1); assert.ok(elapsed >= 1200 && elapsed <= 2432);
  assert.ok(frames.every(text => new TextDecoder().decode(new TextEncoder().encode(text)) === text && answer.startsWith(text)));
});
test('동작 줄이기 설정은 지연 없이 한 번에 표시', async () => {
  const frames = [];
  await revealAnswer('답변', { reducedMotion: true, onText: text => frames.push(text), wait: async () => assert.fail('지연 없음') });
  assert.deepEqual(frames, ['답변']);
});
test('중단 후 추가 문구를 표시하지 않음', async () => {
  const controller = new AbortController(); const frames = [];
  await assert.rejects(revealAnswer('미완성 답변', { signal: controller.signal, onText: text => frames.push(text), wait: async () => { controller.abort(); } }), { name: 'AbortError' });
  assert.equal(frames.length, 0);
});
