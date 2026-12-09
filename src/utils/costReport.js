import { costAmount } from './costFormat.js';

export const reportSections = [
  ['market', '시장 가격 비교', '계산 당시의 시장 범위와 선택 판매가'],
  ['strategy', '판매가 비교', '공격형·균형형·프리미엄 판매가'],
  ['cost', '월 원가 내역', '운영비·감가상각·총원가'],
  ['assumptions', '계산 조건', 'GPU 수량·가동률·내용연수·환율'],
  ['checks', '검토 사항', '계산 경고와 시장 비교 주의사항'],
  ['formula', '산출 근거', '원가·판매가 산식'],
  ['invoice', '청구서 대조', '원본과 최종 입력값 비교'],
  ['snapshot', '시장 집계 내역', '분위값·기준일·표본 수'],
];
export const reportPresets = {
  basic: ['checks'], pricing: ['market', 'strategy', 'cost', 'assumptions', 'checks'],
  full: reportSections.map(([key]) => key),
};
export const customerSections = [['billing', '과금 기준'], ['service', '서비스 조건'], ['terms', '견적 안내']];
export const reportOpexFields = [
  ['facility_krw', '상면·전력·냉각'], ['network_krw', '네트워크'], ['operations_krw', '운영·부가서비스'],
  ['usage_krw', '종량·초과 요금'], ['labor_krw', '운영인건비'], ['software_license_krw', '소프트웨어·라이선스'],
  ['maintenance_support_krw', '유지보수·기술지원'],
];
export const reportStrategyLabels = { aggressive: '공격형', balanced: '균형형', premium: '프리미엄', custom: '직접 입력' };
export const reportNumber = (value, suffix = '') => typeof value === 'number' && Number.isFinite(value)
  ? `${costAmount(value)}${suffix}` : '미기재';
export const reportPercent = value => typeof value === 'number' && Number.isFinite(value) ? `${costAmount(value * 100)}%` : '미기재';
export function reportDate(value) {
  if (typeof value !== 'string' || !/T.*(?:Z|[+-]\d\d:\d\d)$/i.test(value) || !Number.isFinite(Date.parse(value))) return '시각 미기재';
  return `${new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))} (한국 시간)`;
}
export function hasReportRecord(record) {
  return !!record?.input && !!record.result && typeof record.input.gpu_model === 'string'
    && /^\d+$/.test(String(record.calculation_id)) && Number(record.calculation_id) > 0;
}
// 보고서는 저장 당시 값을 표시한다. 현재 환율·시장 가격으로 재계산하지 않는다.
export function reportSelectedPrice(record) {
  const price = record?.selected_price_krw;
  return typeof price === 'number' && Number.isFinite(price) && price >= 0 ? price : null;
}
export function canPrintCostReport(record, audience) {
  return hasReportRecord(record) && (audience === 'internal' || (audience === 'customer' && reportSelectedPrice(record) !== null));
}
