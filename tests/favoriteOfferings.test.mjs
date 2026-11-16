// # 2026-11-16 | 같은 회사·동명 상품도 ID로 분리하며 저장·해제·재방문에 사양과 GPU 기준 유지
import test from 'node:test';
import assert from 'node:assert/strict';
import { favoriteOffering, favoriteOfferingKey, favoriteOfferingLabel, parseFavoriteOfferings, toggleFavoriteOffering } from '../src/utils/favoriteOfferings.js';

const provider = { id: 'lium', name: 'Lium' };
const configuration = { id: 'on-demand-1', name: null, gpu_count: 1, memory_gb_per_gpu: 288, billing_type: 'on_demand', contract_months: null, normalized_price_usd_per_gpu_hour: 11.9 };
const make = patch => favoriteOffering('B300', provider, { ...configuration, ...patch });

test('같은 회사·같은 이름의 계약·수량별 상품은 독립적으로 저장하고 하나만 해제', () => {
  const first = make({});
  const second = make({ id: 'spot-1', billing_type: 'spot' });
  const eight = make({ id: 'on-demand-8', gpu_count: 8 });
  let saved = [first, second, eight].reduce(toggleFavoriteOffering, []);
  assert.equal(saved.length, 3);
  saved = toggleFavoriteOffering(saved, first);
  assert.deepEqual(saved.map(item => item.id), ['spot-1', 'on-demand-8']);
  assert.equal(new Set(saved.map(favoriteOfferingKey)).size, 2);
});

test('저장 후 재방문에도 상품 ID·모델·사양 유지. 가격은 브라우저에 저장하지 않음', () => {
  const eight = make({ gpu_count: 8, node_price_usd_per_hour: 95.2 });
  const [restored] = parseFavoriteOfferings(JSON.stringify([eight]));
  assert.deepEqual(restored, eight);
  assert.equal(restored.gpu_count, 8);
  assert.equal(restored.memory_gb_per_gpu, 288);
  assert.equal(Object.hasOwn(restored, 'normalized_price_usd_per_gpu_hour'), false);
  assert.equal(Object.hasOwn(restored, 'node_price_usd_per_hour'), false);
  assert.match(favoriteOfferingLabel(restored), /Lium · B300 · 8장 · 288GB\/장 · On-Demand/);
});

test('상품명이 같거나 없더라도 사양과 계약으로 식별. 다른 모델 선택은 기존 저장을 지우지 않음', () => {
  const b300 = make({});
  const h100 = favoriteOffering('H100', provider, { ...configuration, memory_gb_per_gpu: 80 });
  const saved = [b300, h100].reduce(toggleFavoriteOffering, []);
  assert.equal(saved.length, 2);
  assert.notEqual(favoriteOfferingKey(b300), favoriteOfferingKey(h100));
  assert.match(favoriteOfferingLabel(h100), /H100 · 1장 · 80GB\/장/);
  assert.match(favoriteOfferingLabel(make({ name: 'Secure Cloud', billing_type: 'reserved', contract_months: 18 })), /Secure Cloud.*Reserved.*18개월/);
});

test('손상된 저장·중복·잘못된 사양과 이전 회사 즐겨찾기는 상품으로 해석하지 않음', () => {
  assert.deepEqual(parseFavoriteOfferings('{broken'), []);
  assert.deepEqual(parseFavoriteOfferings('{}'), []);
  assert.deepEqual(parseFavoriteOfferings(JSON.stringify([{ id: 'lium', name: 'Lium' }])), []);
  const valid = make({});
  const parsed = parseFavoriteOfferings(JSON.stringify([valid, valid, { ...valid, gpu_count: 0 }, { ...valid, id: 'bad-term', contract_months: -1 }]));
  assert.deepEqual(parsed, [valid]);
  assert.equal(parseFavoriteOfferings(JSON.stringify([make({ id: 'unknown-memory', memory_gb_per_gpu: null })])).length, 1);
});
