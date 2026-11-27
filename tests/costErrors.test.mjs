import test from 'node:test';
import assert from 'node:assert/strict';
import { costErrorFeedback } from '../src/utils/costErrors.js';

test('400 입력 필드를 화면 칸에 연결하고 나머지는 전체 안내로 남긴다', () => {
  const fields = ['gpu_count', 'unit_price_krw', 'useful_life_months', 'availability_rate', 'paid_utilization_rate', 'target_margin_rate', 'billing_hours', 'fx_krw_per_usd', 'monthly_opex', 'monthly_opex.facility_krw', 'monthly_opex.network_krw', 'monthly_opex.operations_krw', 'monthly_opex.usage_krw', 'monthly_opex.labor_krw', 'monthly_opex.software_license_krw', 'monthly_opex.maintenance_support_krw'];
  const keys = ['gpuCount', 'purchasePrice', 'lifetimeMonths', 'availability', 'utilization', 'margin', 'billingHours', 'exchangeRate', 'monthlyCosts', 'facility', 'network', 'operations', 'usage', 'labor', 'license', 'maintenance'];
  const result = costErrorFeedback({ status: 400, message: '입력을 확인해 주세요.', details: [...fields.map((field, i) => ({ field, reason: `오류 ${i}` })), { field: 'bill.file_sha256', reason: '청구서 해시 오류' }, { field: '__proto__', reason: '미지원 필드' }, null] });
  assert.deepEqual(result.errors, Object.fromEntries(keys.map((key, i) => [key, `오류 ${i}`])));
  assert.equal(result.message, '입력을 확인해 주세요. 청구서 해시 오류 미지원 필드');
});
test('같은 칸의 여러 사유는 보존하고 400 외 오류는 칸에 연결하지 않는다', () => {
  const details = [{ field: 'billing_hours', reason: '744 이하' }, { field: 'billing_hours', reason: '양수' }];
  assert.equal(costErrorFeedback({ status: 400, message: '입력 오류', details }).errors.billingHours, '744 이하 양수');
  assert.deepEqual(costErrorFeedback({ status: 500, message: '서버 오류', details }), { errors: {}, message: '서버 오류 744 이하 양수' });
  assert.deepEqual(costErrorFeedback(new Error('연결 실패')), { errors: {}, message: '연결 실패' });
});
