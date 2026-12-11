import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createAgentProgress, receiveAgentStage, finishAgentProgress } from '../src/utils/agentProgress.js';
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/agent-progress-view-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import {createElement} from 'react'; import {renderToStaticMarkup} from 'react-dom/server';
import Progress from './src/components/AgentProgress.jsx';
export const render=(progress,preview=false)=>renderToStaticMarkup(createElement(Progress,{progress,preview}));`, resolveDir: process.cwd() },
  outfile: `${directory}/render.mjs`, bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', logLevel: 'silent' });
const { render } = await import(pathToFileURL(`${directory}/render.mjs`));

test('현재 단계는 화면 문구와 회전 표시, 직전 단계는 완료 체크로 표시한다', () => {
  let progress = receiveAgentStage(createAgentProgress(0), 'accepted', 100);
  progress = receiveAgentStage(progress, 'querying', 200);
  const html = render(progress);
  assert.match(html, /질문 접수/);
  assert.match(html, /가격을 조회하고 있어요/);
  assert.match(html, /aria-current="step"/);
  assert.equal((html.match(/class="agent-progress-spinner"/g) || []).length, 1);
  assert.doesNotMatch(html, /질문 분석|근거 확인|화면 확인용 예시 진행/);
  assert.doesNotMatch(html, /agent-progress-step-status|agent-progress-elapsed|응답 경과 시간/);
});

test('답변이 완료되면 진행 단계 전체를 숨긴다', () => {
  const progress = finishAgentProgress(receiveAgentStage(createAgentProgress(0), 'querying', 100), 'completed', 1000);
  assert.equal(render(progress), '');
});

test('실패·중단 화면은 마지막 단계만 보이고 시간과 회전 표시는 숨긴다', () => {
  for (const status of ['failed', 'cancelled']) {
    const progress = finishAgentProgress(receiveAgentStage(createAgentProgress(1000), 'querying', 2000), status, 6500);
    const html = render(progress);
    assert.match(html, /가격 조회 단계에서/);
    assert.doesNotMatch(html, />5초</);
    assert.doesNotMatch(html, /class="agent-progress-spinner"|aria-current="step"/);
  }
});

test('status 전 대기·실패를 구분하고 도구 이름·결과는 제공될 때만 일반 텍스트로 표시한다', () => {
  const initial = createAgentProgress(0);
  assert.match(render(initial, true), /진행 안내를 기다리고 있어요|화면 확인용 예시 진행/);
  assert.match(render(finishAgentProgress(initial, 'failed', 1000)), /진행 단계를 받기 전에 연결에 실패/);
  const progress = receiveAgentStage(initial, 'querying', 1000);
  const step = progress.steps[0];
  const html = render({ ...progress, steps: [{ ...step, details: [{ name: '<도구 예시>', result: '상품 4개 확인 <script>' }] }] });
  assert.match(html, /&lt;도구 예시&gt;/);
  assert.match(html, /상품 4개 확인 &lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(render(progress), /상품 4개/);
});
