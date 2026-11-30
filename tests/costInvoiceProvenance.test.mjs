import test from 'node:test';
import assert from 'node:assert/strict';
import { costInvoiceProvenance as status } from '../src/utils/costInvoiceProvenance.js';
const bill = Object.freeze({ facility_krw: 20000000, network_krw: 0, operations_krw: null, usage_krw: 280000, billing_hours: 744, billing_hours_source: 'invoice_hours' });
test('엑셀 원본과 숫자가 같으면 자동 입력, 변경·삭제되면 수정됨, 복원하면 자동 입력으로 돌아옴', () => {
  assert.equal(status(bill, 'facility', '20000000').badge, '엑셀 입력');
  assert.equal(status(bill, 'usage', '280000.00').badge, '엑셀 입력');
  assert.deepEqual(status(bill, 'facility', '21000000'), { badge: '수정됨', changed: true, original: 20000000, source: null });
  for (const value of ['', null, 'NaN']) assert.equal(status(bill, 'network', value).badge, '수정됨');
  assert.equal(status(bill, 'network', '0.00').badge, '엑셀 입력');
  assert.equal(bill.facility_krw, 20000000); assert.equal(bill.billing_hours, 744);
});
test('월 시간 출처는 변경 후에도 원본 기준이며 기본720을 엑셀에서 읽었다고 표시하지 않음', () => {
  assert.deepEqual(status(bill, 'billingHours', '720'), { badge: '수정됨', changed: true, original: 744, source: '청구서 시간' });
  assert.equal(status(bill, 'billingHours', '744').badge, '엑셀 입력');
  const days = { ...bill, billing_hours_source: 'days_x24' };
  assert.equal(status(days, 'billingHours', '744').source, '청구 일수 × 24');
  const fallback = { ...bill, billing_hours: 720, billing_hours_source: 'default_720' };
  assert.equal(status(fallback, 'billingHours', '720').badge, '기본값');
  assert.equal(status(fallback, 'billingHours', '744').source, '기본 720시간');
  assert.equal(status(fallback, 'billingHours', '744').badge, '수정됨');
});
test('엑셀에 없는 항목·직접 입력·초기화는 자동 입력으로 오인하지 않는다', () => {
  assert.equal(status(null, 'facility', ''), null);
  assert.equal(status(null, 'facility', '123').badge, '직접 입력');
  assert.equal(status(bill, 'operations', '123').badge, '직접 입력');
  assert.equal(status(bill, 'operations', ''), null);
  assert.equal(status(null, 'billingHours', '720').source, '직접 입력');
  assert.equal(status(null, 'billingHours', ''), null);
  assert.equal(status(bill, 'labor', '123'), null);
  assert.equal(status(bill, 'purchasePrice', '123'), null);
});
test('재업로드 시 새 bill을 기준으로 표시하고 알 수 없는 시간 출처는 추측하지 않는다', () => {
  const next = Object.freeze({ ...bill, facility_krw: 21000000, billing_hours_source: 'unknown' });
  assert.equal(status(next, 'facility', '21000000').badge, '엑셀 입력');
  assert.equal(status(bill, 'facility', '21000000').badge, '수정됨');
  assert.equal(status(next, 'billingHours', '744').source, '출처 미확인');
});
