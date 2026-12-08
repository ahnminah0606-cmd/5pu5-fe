import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { agentElapsedSeconds, createAgentProgress, receiveAgentStage, finishAgentProgress } from '../src/utils/agentProgress.js';
// 데모는 Vite와 같은 JSON 번들 경로로 읽는다(Node의 JSON import 계약과 분리).
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/agent-progress-demo-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ entryPoints: ['./src/services/demoAgent.js'], outfile: `${directory}/demo.mjs`, bundle: true,
  format: 'esm', platform: 'node', logLevel: 'silent' });
const { sendDemoMessage } = await import(pathToFileURL(`${directory}/demo.mjs`));

test('받은 단계만 수신 순서대로 쌓고 직전 단계를 완료한다', () => {
  const initial = createAgentProgress(1000);
  const querying = receiveAgentStage(initial, 'querying', 2000);
  const generating = receiveAgentStage(querying, 'generating', 3000);
  assert.deepEqual(generating.steps.map(step => [step.stage, step.status]), [['querying', 'completed'], ['generating', 'active']]);
  assert.equal(initial.steps.length, 0);
  assert.equal(querying.steps[0].status, 'active');
  assert.equal(generating.steps[0].finishedAt, 3000);
});

test('같은 status 연속 수신은 중복하지 않되 다시 조회하면 별도 단계로 보존한다', () => {
  let progress = receiveAgentStage(createAgentProgress(0), 'querying', 1000);
  assert.equal(receiveAgentStage(progress, 'querying', 2000), progress);
  progress = receiveAgentStage(progress, 'analyzing', 3000);
  progress = receiveAgentStage(progress, 'querying', 4000);
  assert.deepEqual(progress.steps.map(step => step.stage), ['querying', 'analyzing', 'querying']);
  assert.notEqual(progress.steps[0].id, progress.steps[2].id);
  assert.equal(receiveAgentStage(progress, 'unknown', 5000), progress);
});

test('실패·중단은 이전 완료 단계와 마지막 처리 단계를 남기고 후속 이벤트를 받지 않는다', () => {
  for (const outcome of ['failed', 'cancelled']) {
    let progress = receiveAgentStage(createAgentProgress(1000), 'accepted', 1500);
    progress = receiveAgentStage(progress, 'querying', 2500);
    const ended = finishAgentProgress(progress, outcome, 5500);
    assert.deepEqual(ended.steps.map(step => step.status), ['completed', outcome]);
    assert.equal(ended.steps.at(-1).stage, 'querying');
    assert.equal(ended.finishedAt, 5500);
    assert.equal(receiveAgentStage(ended, 'generating', 8000), ended);
    assert.equal(finishAgentProgress(ended, 'completed', 9000), ended);
  }
});

test('첫 status 전 실패·중단에도 없는 단계를 만들지 않고 요청별 시간과 기록을 분리한다', () => {
  const first = finishAgentProgress(createAgentProgress(1000), 'failed', 3500);
  const retry = createAgentProgress(10000);
  assert.deepEqual(first.steps, []);
  assert.equal(agentElapsedSeconds(first, 999999), 2);
  assert.equal(agentElapsedSeconds(retry, 11500), 1);
  assert.deepEqual(retry.steps, []);
  assert.equal(agentElapsedSeconds(retry, 9000), 0);
});

test('정상 완료 시 받은 모든 단계가 완료되고 경과 시간이 고정된다', () => {
  const progress = receiveAgentStage(createAgentProgress(1000), 'generating', 2000);
  const ended = finishAgentProgress(progress, 'completed', 4999);
  assert.equal(ended.steps[0].status, 'completed');
  assert.equal(agentElapsedSeconds(ended, 100000), 3);
});

test('데모는 명시적인 예시 단계만 보내고 기존 답변을 유지한다', async () => {
  const stages = [], waits = [];
  const reply = await sendDemoMessage({ message: 'B300 시장가격', context: { gpu_model: 'B300' },
    onEvent: (event, payload) => { assert.equal(event, 'status'); stages.push(payload.stage); },
    wait: async ms => waits.push(ms),
  });
  assert.deepEqual(stages, ['accepted', 'analyzing', 'querying', 'generating']);
  assert.deepEqual(waits, [900, 900, 900, 900]);
  assert.match(reply.answer, /화면 확인용 예시/);
});

test('데모 대기 중 중단하면 이후 단계와 성공 답변을 보내지 않는다', async () => {
  const controller = new AbortController(), stages = [];
  await assert.rejects(sendDemoMessage({ message: 'B300 시장가격', context: { gpu_model: 'B300' }, signal: controller.signal,
    onEvent: (_event, payload) => stages.push(payload.stage), wait: async () => controller.abort(),
  }), { name: 'AbortError' });
  assert.deepEqual(stages, ['accepted']);
});

test('실제 데모 타이머도 즉시 취소되고 추가 단계를 보내지 않는다', async () => {
  const controller = new AbortController(), stages = [];
  const reply = sendDemoMessage({ message: 'B300 시장가격', context: { gpu_model: 'B300' }, signal: controller.signal,
    onEvent: (_event, payload) => stages.push(payload.stage),
  });
  controller.abort();
  await assert.rejects(reply, { name: 'AbortError' });
  assert.deepEqual(stages, ['accepted']);
});
