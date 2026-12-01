import { contractTermLabel, validContractMonths } from './contractTerms.js';

const billing = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' };

export function comparisonContract(data) {
  if (!data || !billing[data.billing_type]) return { label: '계약 조건 미확인', key: null };
  const type = data.billing_type;
  const months = validContractMonths(data.contract_months) ? data.contract_months : null;
  const term = months ? `${contractTermLabel(months)} 약정`
    : type === 'on_demand' ? '약정 없음' : type === 'reserved' ? '약정 기간 미확인' : null;
  return {
    label: [billing[type], term].filter(Boolean).join(' · '),
    key: type === 'reserved' && !months ? null : JSON.stringify([type, months]),
  };
}

export function comparisonContractsDiffer(contracts) {
  return new Set(contracts.map(contract => contract.key).filter(Boolean)).size > 1;
}
