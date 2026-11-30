// # 2026-11-16 | 현재 순위 밖의 보관 표시와 상세 가격 의미를 실제 컴포넌트로 검증
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
await mkdir('node_modules/.cache', { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/listing-render-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server';
import RemovedFavoriteOfferings from './src/components/RemovedFavoriteOfferings.jsx';
import { OfferingDetails } from './src/components/ProviderDetails.jsx';
export const removed = props => renderToStaticMarkup(createElement(RemovedFavoriteOfferings, props));
export const detail = props => renderToStaticMarkup(createElement(OfferingDetails, props));`, resolveDir: process.cwd() },
  outfile: `${directory}/render.mjs`, bundle: true, packages: 'external', format: 'esm', platform: 'node', jsx: 'automatic', logLevel: 'silent' });
const render = await import(pathToFileURL(`${directory}/render.mjs`));
const favorite = { model: 'B300', id: 'one', providerName: 'Daytona', name: 'GPU-only', gpu_count: 1, memory_gb_per_gpu: 288, billing_type: 'spot', contract_months: null };
const data = { ...favorite, listing_status: 'delisted', fetched_at: '2026-11-12T23:30:00Z', vcpu: null, ram_gb: null, normalized_price_usd_per_gpu_hour: 4.08, node_price_usd_per_hour: 4.08, availability: 'out_of_stock' };
const props = value => ({ model: 'B300', favoriteOfferings: { favorites: [favorite], detailsState: { status: 'success', results: [{ model: 'B300', offeringId: 'one', status: 'success', data: value }] } } });
test('보관 카드는 마지막 확인·상세·즐겨찾기 해제를 제공하고 현재 가격은 표시하지 않음', () => {
  const html = render.removed(props(data));
  assert.match(html, /목록에서 내려감/); assert.match(html, /마지막 확인 11\/12 \(UTC\)/);
  assert.match(html, /상세 보기/); assert.match(html, /즐겨찾기 해제/);
  assert.doesNotMatch(html, /판매 종료|\$4\.08|현재 단가/);
});
test('listed 재등장·null·상세 조회 실패를 목록에서 내려감으로 표시하지 않음', () => {
  assert.equal(render.removed(props({ ...data, listing_status: 'listed' })), '');
  assert.equal(render.removed(props({ ...data, listing_status: null })), '');
  const failed = props(data); failed.favoriteOfferings.detailsState.results[0] = { model: 'B300', offeringId: 'one', status: 'error' };
  const html = render.removed(failed);
  assert.match(html, /다시 확인/); assert.doesNotMatch(html, /목록에서 내려감/);
});
test('내려간 상품 상세는 과거 확인 가격과 저장한 수량을 구분하고 UTC 날짜 보존', () => {
  const html = render.detail({ model: 'B300', configuration: favorite, panelId: 'detail', onClose() {}, resolvedState: { status: 'success', data } });
  assert.match(html, /목록에서 내려감/); assert.match(html, /2026-11-12 23:30:00 UTC/);
  assert.match(html, /저장한 GPU 수량/); assert.match(html, /마지막 확인 단가/); assert.match(html, /\$4\.08/);
});
