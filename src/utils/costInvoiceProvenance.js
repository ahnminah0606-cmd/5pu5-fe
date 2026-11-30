const billFields = { facility: 'facility_krw', network: 'network_krw', operations: 'operations_krw', usage: 'usage_krw', billingHours: 'billing_hours' };
export const billingHoursSources = { invoice_hours: '청구서 시간', days_x24: '청구 일수 × 24', default_720: '기본 720시간' };

// 표시만 계산한다. 원본 bill·입력값·저장 요청은 수정하지 않는다. 빈칸과 0원도 구분한다.
export function costInvoiceProvenance(bill, key, value) {
  if (!Object.hasOwn(billFields, key)) return null;
  const filled = value != null && String(value).trim() !== '';
  const original = bill?.[billFields[key]];
  if (typeof original !== 'number' || !Number.isFinite(original)) {
    return filled ? { badge: '직접 입력', changed: false, original: null, source: key === 'billingHours' ? '직접 입력' : null } : null;
  }
  const changed = !filled || !Number.isFinite(Number(value)) || Number(value) !== original;
  const source = key === 'billingHours' ? billingHoursSources[bill.billing_hours_source] || '출처 미확인' : null;
  const defaultHours = key === 'billingHours' && bill.billing_hours_source === 'default_720';
  return { badge: changed ? '수정됨' : defaultHours ? '기본값' : '엑셀 입력', changed, original, source };
}
