import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { costMarketPosition } from '../src/utils/costMarketPosition.js';
import { costSaveRequest } from '../src/utils/costRequest.js';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const result = { cost_per_gpu_hour_krw: 1000, strategies: [{ strategy: 'balanced', price_krw: 3500, price_usd: 999 }],
  market: { billing_type: 'on_demand', snapshot_date: '2026-11-27', sample_count: 10, provider_count: 3,
    prices_krw: { min: 2000, p25: 3000, median: 4000, p75: 5000, max: 6000 },
    prices_usd: { min: 99, max: 100 } } };
test('BE 원화 시장·전략 가격을 비교하고 원가와 범위 밖 판매가를 같은 축에 포함', () => {
  const view = costMarketPosition(result, 'balanced');
  assert.equal(view.selectedPrice, 3500); assert.equal(view.cost, 1000);
  assert.equal(view.comparison, '시장 중앙값보다 낮아요.'); assert.equal(view.low, 1000); assert.equal(view.high, 6000);
  assert.equal(view.position(1000), 0); assert.equal(view.position(6000), 100);
  const high = costMarketPosition(result, 'custom', '12000');
  assert.equal(high.high, 12000); assert.equal(high.position(12000), 100); assert.equal(high.comparison, '시장 최고가보다 높아요.');
  assert.equal(costMarketPosition(result, 'custom', '500').comparison, '시장 최저가보다 낮아요.');
});
test('판매가 직접 입력의 표시와 저장 검증을 동일하게 적용, 전략 누락은 권장가로 대체하지 않음', () => {
  for (const value of ['', '0', '-1', '1e3', '1.234', 'NaN', 'Infinity', ' 3000']) {
    assert.equal(costMarketPosition(result, 'custom', value).selectedPrice, null, value);
    assert.throws(() => costSaveRequest({}, { strategy: 'custom', customPrice: value }));
  }
  assert.equal(costMarketPosition(result, 'custom', '1234.56').selectedPrice, 1234.56);
  assert.equal(costSaveRequest({}, { strategy: 'custom', customPrice: '1234.56' }).selected_price_krw, 1234.56);
  assert.equal(costMarketPosition({ ...result, recommended_price_krw: 8888 }, 'premium').selectedPrice, null);
  assert.equal(costMarketPosition({ ...result, strategies: [{ strategy: 'balanced', price_krw: 0 }] }, 'balanced').selectedPrice, 0);
});
test('표본 없음·누락·잘못된 시장은 추정하지 않고 동일 가격 시장에서도 좌표가 유효', () => {
  assert.equal(costMarketPosition({ ...result, market: null }, 'balanced').status, 'empty');
  for (const patch of [{ prices_krw: null }, { sample_count: 0 }, { billing_type: 'spot' }, { prices_krw: { min: 2000, max: 1000 } }, { prices_krw: { min: 2000, p25: 6000, median: 3000, max: 7000 } }]) {
    assert.equal(costMarketPosition({ ...result, market: { ...result.market, ...patch } }, 'balanced').status, 'unavailable');
  }
  const same = costMarketPosition({ cost_per_gpu_hour_krw: 500, market: { billing_type: 'on_demand', prices_krw: { min: 500, max: 500 } } }, 'custom', '500');
  assert.equal(same.position(500), 50); assert.equal(same.comparison, '수집된 시장 가격과 같아요.');
  const partial = costMarketPosition({ ...result, market: { ...result.market, prices_krw: { min: 2000, max: 6000 } } }, 'balanced');
  assert.equal(partial.status, 'ready'); assert.equal(partial.comparison, '시장 가격 범위 안에 있어요.');
});
await mkdir('node_modules/.cache', { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/cost-market-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';
import Position from './src/components/CostMarketPosition.jsx';
export const render=(result,strategy='balanced',customPrice='')=>renderToStaticMarkup(createElement(Position,{result,strategy,customPrice,input:{fx_krw_per_usd:1440}}));`, resolveDir: process.cwd() }, outfile: `${directory}/render.mjs`, bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', logLevel: 'silent' });
const { render } = await import(pathToFileURL(`${directory}/render.mjs`));
test('시장 기준·표본·원화 단위를 표시하며 정확한 순위나 가짜 분포를 만들지 않음', () => {
  const html = render(result);
  for (const text of ['3,500원', '시장 중앙값보다 낮아요.', '2,000원', '6,000원', '2026-11-27', '표본 상품 10개', '사업자 3곳', '1,440원/USD', 'KRW / GPU 1장 / 1시간']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /하위 \d+%|상위 \d+%|999원/);
  assert.match(html, /정확한 순위를 뜻하지 않아요/);
  const missing = render({ ...result, market: null });
  assert.match(missing, /비교할 시장 가격 표본이 없어요/); assert.doesNotMatch(missing, /cost-position-chart/);
  const invalid = render(result, 'custom', '');
  assert.match(invalid, /판매가를 소수 둘째 자리까지/); assert.doesNotMatch(invalid, /cost-position-chart/);
});
