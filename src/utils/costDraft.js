// # 2026-11-24 | 화면 초안만 관리한다. 원가·권장가 산식과 OFFER 요청은 서버 계약 확정 후 연결한다.
export const monthlyCostFields = [
  ['facility', '상면·전력·냉각'], ['network', '네트워크'],
  ['operations', '운영·부가서비스'], ['usage', '종량·초과 요금'],
];
export const additionalCostFields = [
  ['labor', '운영인건비'], ['license', '소프트웨어·라이선스'], ['maintenance', '유지보수·기술지원'],
];
export const operatingFields = [
  { key: 'gpuCount', label: 'GPU 수량', unit: '장', min: 1, step: 1, placeholder: '예: 24' },
  { key: 'purchasePrice', label: 'GPU 1장 취득가', unit: '원', min: 0.01, step: 0.01, placeholder: '장비 견적 금액' },
  { key: 'lifetimeMonths', label: '내용연수', unit: '개월', min: 1, step: 1, placeholder: '예: 48' },
  { key: 'availability', label: '서비스 가용률', unit: '%', min: 0.0001, max: 100, step: 0.0001, placeholder: '예: 98' },
  { key: 'utilization', label: '유상가동률', unit: '%', min: 0.0001, max: 100, step: 0.0001, placeholder: '예: 70' },
  { key: 'margin', label: '목표 매출총이익률', unit: '%', min: 0, max: 99.9999, step: 0.0001, placeholder: '예: 30' },
  { key: 'exchangeRate', label: '환율', unit: '원/USD', min: 0.0001, step: 0.0001, placeholder: '적용할 환율' },
];
export const createCostDraft = () => Object.fromEntries([
  ['model', ''], ['billingHours', ''], ...[...monthlyCostFields, ...additionalCostFields].map(([key]) => [key, '']),
  ...operatingFields.map(({ key }) => [key, '']),
]);

// 팀 청구서/산식 검증에 사용한 입력 예시다. 실제 비용·현재 환율이나 엑셀 원본으로 취급하지 않는다.
// 2026-12-08 | 환율은 예시를 두지 않는다. BE 환율(은행 고시, 실패 시 마지막 고시 값)이나 직접 입력만 쓴다.
export const costExampleValues = Object.freeze({
  facility: '20000000', network: '4260000', operations: '800000', usage: '280000', billingHours: '744',
  gpuCount: '24', purchasePrice: '40000000', lifetimeMonths: '48', availability: '98',
  utilization: '70', margin: '30',
});
export const createPrefilledCostDraft = () => ({ ...createCostDraft(), ...costExampleValues });

// 회색 예시 운영비는 실제 입력이 아니다. 합계와 계산 요청에 같은 기준을 쓴다.
export function enteredCostDraft(draft, presetKeys) {
  const entered = { ...draft };
  for (const [key] of [...monthlyCostFields, ...additionalCostFields]) {
    if (presetKeys.has(key)) entered[key] = '';
  }
  return entered;
}

export function billingHoursError(value) {
  if (value === '' || value == null) return '월 시간을 입력해 주세요.';
  const hours = Number(value);
  if (!Number.isFinite(hours) || hours <= 0 || hours > 744) return '월 시간은 0보다 크고 744 이하여야 해요.';
  if (Math.abs(hours * 100 - Math.round(hours * 100)) > 1e-7) return '월 시간은 소수 둘째 자리까지 입력해 주세요.';
  return '';
}

// FE 입력 정규화. 최종 API 필드명은 계약 문서 확인 후 별도로 매핑한다.
function decimalFits(raw, integer, fraction) {
  return new RegExp(`^\\d{1,${integer}}(?:\\.\\d{1,${fraction}})?$`).test(String(raw));
}
export function normalizeCostInput(draft) {
  const errors = {}, values = {};
  for (const [key, label] of [...monthlyCostFields, ...additionalCostFields]) {
    const raw = draft[key];
    if (raw === '' || raw == null) continue;
    if (!decimalFits(raw, 15, 2) || !Number.isFinite(Number(raw)) || Number(raw) < 0 || !Number.isSafeInteger(Math.round(Number(raw) * 100))) errors[key] = `${label} 금액과 자릿수를 확인해 주세요. 소수 둘째 자리까지 입력할 수 있어요.`;
    else values[key] = Number(raw);
  }
  if (![...monthlyCostFields, ...additionalCostFields].some(([key]) => draft[key] !== '' && draft[key] != null)) {
    errors.monthlyCosts = '월 운영비를 한 항목 이상 입력해 주세요. 0원도 입력값으로 인정합니다.';
  }
  const hoursError = billingHoursError(draft.billingHours);
  if (hoursError) errors.billingHours = hoursError;
  else values.billingHours = Number(draft.billingHours);
  for (const { key, label, min, max, step } of operatingFields) {
    const raw = draft[key], value = Number(raw);
    const precision = key === 'purchasePrice' ? decimalFits(raw, 15, 2) && Number.isSafeInteger(Math.round(value * 100)) : key === 'exchangeRate' ? decimalFits(raw, 5, 4)
      : ['availability', 'utilization', 'margin'].includes(key) ? decimalFits(raw, 3, 4) : Number.isSafeInteger(value) && value <= 2147483647;
    if (raw === '' || raw == null || !precision || !Number.isFinite(value) || value < min || (max != null && value > max) || (step === 1 && !Number.isInteger(value))) {
      errors[key] = `${label} 입력값을 확인해 주세요.`;
    } else values[key] = ['availability', 'utilization', 'margin'].includes(key) ? Number((value / 100).toFixed(6)) : value;
  }
  values.model = draft.model;
  return { values, errors, valid: !Object.keys(errors).length };
}

// 입력 합계일 뿐 시간당 원가 계산이 아니다. 빈칸은 0원으로 간주하지 않는다.
export function monthlyCostTotal(draft) {
  const values = [...monthlyCostFields, ...additionalCostFields].map(([key]) => draft[key]);
  const entered = values.filter(value => value !== '' && value != null);
  if (!entered.length || entered.some(value => !Number.isFinite(Number(value)) || Number(value) < 0)) return null;
  const total = entered.reduce((sum, value) => sum + Number(value), 0);
  return Number.isFinite(total) ? total : null;
}

// 추천 질문의 명시적 예시 입력: 실제 입력(0 포함)과 은행 환율은 유지한다.
export function fillCostExampleValues(draft, presetKeys = new Set()) {
  return Object.fromEntries(Object.entries(draft).map(([key, value]) => [key,
    Object.hasOwn(costExampleValues, key) && (value === '' || value == null || presetKeys.has(key)) ? costExampleValues[key] : value]));
}
