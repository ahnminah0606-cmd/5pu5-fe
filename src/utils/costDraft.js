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
  { key: 'purchasePrice', label: 'GPU 1장 취득가', unit: '원', min: 0, step: 'any', placeholder: '장비 견적 금액' },
  { key: 'lifetimeMonths', label: '내용연수', unit: '개월', min: 1, step: 1, placeholder: '예: 48' },
  { key: 'availability', label: '서비스 가용률', unit: '%', min: 0, max: 100, step: 'any', placeholder: '예: 98' },
  { key: 'utilization', label: '유상가동률', unit: '%', min: 0, max: 100, step: 'any', placeholder: '예: 70' },
  { key: 'margin', label: '목표 매출총이익률', unit: '%', min: 0, max: 99.99, step: 'any', placeholder: '예: 30' },
  { key: 'exchangeRate', label: '환율', unit: '원/USD', min: 0, step: 'any', placeholder: '적용할 환율' },
];
export const createCostDraft = () => Object.fromEntries([
  ['model', ''], ...[...monthlyCostFields, ...additionalCostFields].map(([key]) => [key, '']),
  ...operatingFields.map(({ key }) => [key, '']),
]);

// 입력 합계일 뿐 시간당 원가 계산이 아니다. 빈칸은 0원으로 간주하지 않는다.
export function monthlyCostTotal(draft) {
  const values = [...monthlyCostFields, ...additionalCostFields].map(([key]) => draft[key]);
  const entered = values.filter(value => value !== '' && value != null);
  if (!entered.length || entered.some(value => !Number.isFinite(Number(value)) || Number(value) < 0)) return null;
  const total = entered.reduce((sum, value) => sum + Number(value), 0);
  return Number.isFinite(total) ? total : null;
}
