import { costOpexKeys } from './costRequest.js';

const inputFields = {
  gpu_count: 'gpuCount', unit_price_krw: 'purchasePrice', useful_life_months: 'lifetimeMonths',
  availability_rate: 'availability', paid_utilization_rate: 'utilization', target_margin_rate: 'margin',
  billing_hours: 'billingHours', fx_krw_per_usd: 'exchangeRate', monthly_opex: 'monthlyCosts',
  label: 'label', selected_price_krw: 'customPrice', selected_strategy: 'strategy',
  ...Object.fromEntries(Object.entries(costOpexKeys).map(([key, field]) => [`monthly_opex.${field}`, key])),
};

// 400만 입력 오류로 연결한다. 알려지지 않은 필드·기타 오류는 전체 안내에 남긴다.
export function costErrorFeedback(error) {
  const errors = {}, messages = [error.message];
  for (const item of Array.isArray(error.details) ? error.details : []) {
    if (typeof item?.reason !== 'string' || !item.reason.trim()) continue;
    const key = error.status === 400 && Object.hasOwn(inputFields, item.field) ? inputFields[item.field] : null;
    if (key) errors[key] = [errors[key], item.reason].filter(Boolean).join(' ');
    else messages.push(item.reason);
  }
  return { errors, message: messages.filter(Boolean).join(' ') };
}
