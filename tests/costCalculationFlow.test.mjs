import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
await mkdir('node_modules/.cache', { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/cost-flow-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import {createElement} from 'react'; import {renderToStaticMarkup} from 'react-dom/server';
import Flow from './src/components/CostCalculationFlow.jsx';
import Result from './src/components/CostCalculationResult.jsx';
export const render=result=>renderToStaticMarkup(createElement(Flow,{result}));
export const renderResult=(result,input)=>renderToStaticMarkup(createElement(Result,{result,input,saveState:{status:'idle'},strategy:'balanced'}));`, resolveDir: process.cwd() }, outfile: `${directory}/render.mjs`, bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', logLevel: 'silent' });
const { render, renderResult } = await import(pathToFileURL(`${directory}/render.mjs`));
const result = { monthly_opex_krw: 500, monthly_depreciation_krw: 1000, monthly_total_cost_krw: 1777.77,
  paid_gpu_hours: 12.34, cost_per_gpu_hour_krw: 222.22, recommended_price_krw: 333.33, applied_target_margin_rate: .9, strategies: [] };

test('계산 흐름의 금액과 시간은 합계·나눗셈으로 재구성하지 않고 BE 값을 그대로 쓴다', () => {
  // 일부러 산식과 맞지 않는 응답: FE가 직접 계산하면 아래 값이 바뀌어 실패한다.
  const html = render(result);
  for (const value of ['500원', '1,000원', '1,777.77', '12.34', '222.22', '333.33']) assert.ok(html.includes(value), value);
  assert.equal((html.match(/<li>/g) || []).length, 4);
  assert.match(html, /월 총원가를 월 유상 GPU 시간으로 나눈 값/);
});
test('계산 결과 안에 흐름을 한 번 표시하고 요청한 95% 대신 BE 적용 90%를 설명한다', () => {
  const html = renderResult(result, { target_margin_rate: .95 });
  assert.equal((html.match(/aria-label="계산 흐름"/g) || []).length, 1);
  assert.match(html, /<b>90%<\/b>/); assert.doesNotMatch(html, /95%/);
  assert.match(html, /원 \/ GPU 1장 \/ 1시간/);
});
test('값이 없으면 입력이나 다른 결과로 보충하지 않고 미확인, 명시한 0원은 0원으로 표시', () => {
  const html = render({ ...result, monthly_opex_krw: 0, paid_gpu_hours: null, cost_per_gpu_hour_krw: undefined, applied_target_margin_rate: null });
  assert.match(html, /<dd>0원<\/dd>/); assert.match(html, /<strong>—<small>GPU 시간 \/ 월/);
  assert.match(html, /<strong>—<small>원 \/ GPU/); assert.match(html, /<b>—<\/b>/);
});
