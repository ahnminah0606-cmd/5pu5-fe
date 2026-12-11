import test from 'node:test';
import assert from 'node:assert/strict';
import { groupCostWarnings } from '../src/utils/costWarnings.js';
test('경고 5종은 문장이 같거나 바뀌어도 code로 묶고 미지원 코드는 숨기지 않는다', () => {
  const warnings = ['MONTHLY_OPEX_NOT_ENTERED', 'MONTHLY_OPEX_NOT_ENTERED', 'TARGET_MARGIN_CAPPED', 'MARKET_DATA_UNAVAILABLE', 'RECOMMENDED_PRICE_BELOW_MARKET_MIN', 'RECOMMENDED_PRICE_ABOVE_MARKET_MAX', 'NEW_CODE'].map((code, index) => ({ code, field: index === 0 ? 'monthly_opex.labor_krw' : null, message: '같은 문장' }));
  const groups = groupCostWarnings(warnings);
  assert.deepEqual(groups.map(group => [group.title, group.items.length]), [['시장 비교', 3], ['입력한 운영비', 2], ['계산에 적용된 이익률', 1], ['기타 확인 사항', 1]]);
  assert.deepEqual(groups.flatMap(group => group.items).map(warning => warning.code).sort(), warnings.map(warning => warning.code).sort());
  assert.deepEqual(groupCostWarnings([]), []);
});
