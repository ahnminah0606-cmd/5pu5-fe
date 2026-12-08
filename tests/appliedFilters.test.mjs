// 2026-12-08 | 가격표 목록 탭은 계약 방식을 고를 때만 위쪽 필터에 맞춘다(민아님 A안). ProviderList는 [model, tabRevision, comparisonBillingType]이 바뀔 때만 탭을 되돌린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyModelFilters } from '../src/utils/appliedFilters.js';
import { createDefaultFilters } from '../src/utils/filterDefaults.js';

const tabKey = filters => JSON.stringify([filters.tabRevision, filters.comparisonBillingType]);
// 시작 상태: 기본값(On-Demand)에서 필터 패널로 All을 골랐다. 패널은 모든 칸을 함께 보낸다.
const applied = applyModelFilters(createDefaultFilters(), { ...createDefaultFilters(), billingType: 'all' }, { currency: 'USD' });

test('다른 필터만 바꾸면 탭 기준은 그대로 두고 filterRevision만 올린다(Reserved 탭 유지)', () => {
  const next = applyModelFilters(applied, { ...applied, provider: 'aws' }, { currency: 'USD' });
  assert.equal(next.provider, 'aws');
  assert.equal(next.filterRevision, applied.filterRevision + 1, '가격표 안의 목록 필터는 지금처럼 풀린다');
  assert.equal(tabKey(next), tabKey(applied));
  // AI가 사업자만 바꾼 경우도 같다.
  assert.equal(tabKey(applyModelFilters(applied, { ...applied, provider: 'aws' }, { billingChosen: false })), tabKey(applied));
});

test('계약 방식이 바뀌면 탭을 그 계약 방식으로 맞춘다', () => {
  const next = applyModelFilters(applied, { ...applied, billingType: 'reserved', contractMonths: '12' }, { currency: 'USD' });
  assert.equal(next.comparisonBillingType, 'reserved');
  assert.equal(next.tabRevision, applied.tabRevision + 1);
  assert.notEqual(tabKey(next), tabKey(applied));
});

test('AI가 계약 방식을 지정하면 지금과 같은 값이어도 탭을 맞춘다', () => {
  const next = applyModelFilters(applied, { ...applied }, { billingChosen: true });
  assert.equal(next.comparisonBillingType, 'all');
  assert.notEqual(tabKey(next), tabKey(applied), 'Reserved 탭을 보던 사용자가 "전체 계약 보여 줘"라고 하면 All 탭으로 돌아간다');
});

test('요약 계약 방식(summaryBillingType)과 표시 통화는 예전 규칙 그대로', () => {
  assert.equal(applyModelFilters({ billingType: 'reserved' }, { billingType: 'all' }).summaryBillingType, 'reserved');
  assert.equal(applyModelFilters({ billingType: 'all', summaryBillingType: 'spot' }, { billingType: 'on_demand' }).summaryBillingType, 'spot');
  assert.equal(applyModelFilters({ billingType: 'all' }, { billingType: 'all' }).summaryBillingType, 'on_demand');
  assert.equal(applyModelFilters({}, { billingType: 'all' }, { currency: 'KRW' }).currency, 'KRW');
});
