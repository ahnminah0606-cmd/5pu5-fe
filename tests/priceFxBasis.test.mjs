import test from 'node:test';
import assert from 'node:assert/strict';
import { priceFxBasis } from '../src/utils/priceFxBasis.js';
const row = { date: '2026-12-08', base_date: '2026-12-08', source: 'koreaexim', stale: false };
const ready = points => ({ status: 'success', data: { points } });

test('원화 요약의 수집일과 같은 회차의 은행 고시일만 안내한다', () => {
  const text = priceFxBasis('2026-12-08', ready([{ ...row, date: '2026-12-09', base_date: '2026-12-09' }, row]));
  assert.match(text, /2026\.12\.08 기준/);
  assert.doesNotMatch(text, /2026\.12\.09/);
  assert.match(text, /각 상품을 수집할 때 저장한 가격/);
  assert.match(text, /상단의 최신 고시 환율과 다를 수/);
});
test('다른 수집일이나 빈 결과를 최신 환율로 대신 연결하지 않는다', () => {
  for (const [date, points] of [['2026-12-07', [row]], [null, [row]], ['2026-12-08', []]]) {
    const text = priceFxBasis(date, ready(points));
    assert.match(text, /기준일은 제공되지/);
    assert.doesNotMatch(text, /2026\.12\.08 기준/);
  }
});
test('고시일이 없는 과거 환율과 수집 당시 경고를 구분한다', () => {
  assert.match(priceFxBasis(row.date, ready([{ ...row, source: 'stored_prices', base_date: null }])), /고시 기준일은 미제공/);
  assert.match(priceFxBasis(row.date, ready([{ ...row, stale: true }])), /수집 당시 최신 고시 여부/);
  assert.doesNotMatch(priceFxBasis(row.date, ready([row])), /확인하지 못한 값/);
});
test('기준일 조회 실패·로딩·비활성 상태는 원화 금액과 별도로 안내한다', () => {
  assert.match(priceFxBasis(row.date, { status: 'loading' }), /불러오는 중/);
  assert.match(priceFxBasis(row.date, { status: 'error' }), /불러오지 못했어요/);
  assert.match(priceFxBasis(row.date, { status: 'unavailable' }), /기준일은 제공되지/);
});
