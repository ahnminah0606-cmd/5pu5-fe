import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
await mkdir('node_modules/.cache', { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/empty-history-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server';
import PriceHistoryPlot from './src/components/PriceHistoryPlot.jsx';
export const render = props => renderToStaticMarkup(createElement(PriceHistoryPlot, props));`, resolveDir: process.cwd() },
  outfile: `${directory}/render.mjs`, bundle: true, packages: 'external', format: 'esm', platform: 'node', jsx: 'automatic', logLevel: 'silent' });
const { render } = await import(pathToFileURL(`${directory}/render.mjs`));
const axisSeries = [{ id: 'on-demand', key: 'ON_DEMAND', label: 'On-Demand', color: '#2864ed', snapshotDate: '2026-11-12', rows: [{ date: '2026-11-09', median_price: 9.15 }] }];
test('모든 선을 숨겨도 1·3·6·12개월 그래프의 눈금·날짜·영역을 유지', () => {
  for (const months of [1, 3, 6, 12]) {
    const props = { axisSeries, snapshotDate: '2026-11-12', months, description: 'B300 시장 가격 추이' };
    const visible = render({ ...props, series: axisSeries });
    const hidden = render({ ...props, series: [] });
    assert.match(hidden, /viewBox="0 0 760 340"/);
    assert.match(hidden, /aria-label="B300 시장 가격 추이"/);
    assert.equal((hidden.match(/<line /g) || []).length, 5);
    assert.deepEqual(hidden.match(/<text[^>]*>[^<]*<\/text>/g), visible.match(/<text[^>]*>[^<]*<\/text>/g));
    assert.doesNotMatch(hidden, /data-series-id|표시할 가격 이력이 없어요/);
  }
});
test('실제 조회 데이터까지 없을 때는 기존 데이터 없음 안내 유지', () => {
  const html = render({ series: [], axisSeries: [], months: 3, snapshotDate: null, description: 'B300 시장 가격 추이' });
  assert.match(html, /표시할 가격 이력이 없어요/);
  assert.doesNotMatch(html, /<svg/);
});
