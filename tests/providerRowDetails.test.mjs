import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { favoriteOfferingKey } from '../src/utils/favoriteOfferings.js';

const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/provider-row-`);
after(() => rm(directory, { recursive: true, force: true }));
// 사업자 목록이 펼쳐진 실제 컴포넌트의 버튼 핸들러를 실행한다.
await writeFile(`${directory}/hooks.mjs`, 'export const useId=()=>"rows"; export const useState=()=>[true,()=>{}];');
await build({ entryPoints: ['src/components/ProviderComparisonGroup.jsx'], outfile: `${directory}/group.mjs`,
  bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', logLevel: 'silent',
  plugins: [{ name: 'open-group', setup(builder) {
    builder.onResolve({ filter: /^react$/ }, args => args.importer.endsWith('/ProviderComparisonGroup.jsx') ? { path: `${directory}/hooks.mjs`, external: true } : undefined);
  } }],
});
const { default: Group } = await import(pathToFileURL(`${directory}/group.mjs`));
const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
const row = { id: 'b300-8-12', name: '8B300.256v.2046m-12mo', gpu_count: 8, memory_gb_per_gpu: 288, billing_type: 'reserved', contract_months: 12, normalized_price_usd_per_gpu_hour: 3.08 };
const provider = { id: 'cyfuture', name: 'Cyfuture AI', configurations: [row] };
const props = { provider, model: 'B300', billingType: 'all', selectedKeys: new Set(), favoriteOfferings: { isFavorite: () => false } };
const productButton = tree => nodes(tree).find(node => node.props?.className === 'comparison-product-detail');

test('상품 행 클릭은 같은 상품의 추이 선택과 아래 상세 열기를 함께 실행한다', () => {
  const calls = [], trigger = {};
  const tree = Group({ ...props, onSelectHistory: (...args) => calls.push(['history', ...args]), onShowDetails: (...args) => calls.push(['details', ...args]) });
  productButton(tree).props.onClick({ currentTarget: trigger });
  assert.deepEqual(calls, [['history', provider, row], ['details', provider, row, trigger]]);
});

test('선택된 상품도 상세 열림과 추이 선택 상태를 각각 알린다', () => {
  const tree = Group({ ...props, onSelectHistory() {}, historyProductKey: favoriteOfferingKey({ model: 'B300', id: row.id }),
    detailSelection: { provider, configuration: row }, detailPanelId: 'offering-details' });
  const button = productButton(tree);
  assert.equal(button.props['aria-pressed'], true);
  assert.equal(button.props['aria-expanded'], true);
  assert.equal(button.props['aria-controls'], 'offering-details');
  const closed = productButton(Group({ ...props, onSelectHistory() {} }));
  assert.equal(closed.props['aria-expanded'], false);
});

test('즐겨찾기 별 클릭은 상세나 추이 선택을 실행하지 않는다', () => {
  const calls = [];
  const tree = Group({ ...props, onSelectHistory: () => calls.push('history'), onShowDetails: () => calls.push('details'),
    favoriteOfferings: { isFavorite: () => false, toggleFavorite: () => calls.push('favorite') } });
  nodes(tree).find(node => node.props?.className === 'provider-favorite-button').props.onClick();
  assert.deepEqual(calls, ['favorite']);
});

test('추이 선택 기능이 없는 사용처에서도 기존 상세 버튼은 동작한다', () => {
  let opened;
  productButton(Group({ ...props, onShowDetails: (...args) => { opened = args; } })).props.onClick({ currentTarget: 'button' });
  assert.deepEqual(opened, [provider, row, 'button']);
});
