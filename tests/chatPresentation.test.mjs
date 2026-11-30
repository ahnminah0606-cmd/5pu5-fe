import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForReply, waitForQuestion } from '../src/utils/chatPresentation.js';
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
test('빠른 답변은 점 표시 최소 900ms를 채우고 늦은 답변에는 추가 지연 없음', async () => {
  const waits = [];
  await waitForReply({ startedAt: 100, now: () => 300, wait: async ms => waits.push(ms) });
  await waitForReply({ startedAt: 100, now: () => 1400, wait: async () => assert.fail('추가 지연 없음') });
  assert.deepEqual(waits, [700]);
});
test('동작 줄이기는 답변 표시 지연을 생략', async () => {
  await waitForReply({ startedAt: 100, now: () => 100, reducedMotion: true, wait: async () => assert.fail('대기 생략') });
});
test('점 표시 중 취소하면 완료 답변 표시 단계로 넘어가지 않음', async () => {
  const controller = new AbortController(); let shown = false;
  await assert.rejects(async () => {
    await waitForReply({ startedAt: 100, now: () => 100, signal: controller.signal, wait: async () => controller.abort() });
    shown = true;
  }, { name: 'AbortError' });
  assert.equal(shown, false);
});
