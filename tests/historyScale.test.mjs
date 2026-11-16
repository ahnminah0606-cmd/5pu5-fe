// # 2026-11-16 | 별 토글 시 표시 데이터는 바뀌어도 같은 축 표본을 사용하도록 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { historyScaleCeiling } from '../src/utils/historyScale.js';
test('시장 최고 9.15, 즐겨찾기 현재가 11.9는 표시 여부와 관계없이 상단 12', () => {
  const market = [{ median_price: 9.15 }, { median_price: 5.47 }];
  const favorites = [{ price: 11.9 }];
  const scale = historyScaleCeiling(market, favorites);
  assert.equal(scale, 12);
  const pricePosition = 24 + 250 * (1 - 9.15 / scale);
  for (const on of [false, true, false]) {
    const visibleOffers = on ? favorites : [];
    assert.equal(historyScaleCeiling(market, favorites), scale);
    assert.equal(24 + 250 * (1 - 9.15 / historyScaleCeiling(market, favorites)), pricePosition);
    assert.equal(visibleOffers.length, on ? 1 : 0);
  }
});
test('과거 변경 기록이 현재가보다 높아도 전체 기록을 축 계산에 포함하고 0·빈 결과 보존', () => {
  assert.equal(historyScaleCeiling([{ median_price: 17 }], [{ price: 12 }]), 18);
  assert.equal(historyScaleCeiling([{ median_price: 0 }], [{ price: 0 }]), 2);
  assert.equal(historyScaleCeiling([], []), 2);
  assert.equal(historyScaleCeiling([{ median_price: null }], [{ price: NaN }]), 2);
});
