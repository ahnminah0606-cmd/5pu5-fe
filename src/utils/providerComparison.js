// # 2026-11-24 | 회사당 한 선. 상품별 원본 관측을 날짜별로 모아 중앙값을 계산한다.
import { favoriteOfferingKey } from './favoriteOfferings.js';
import { representativeReservedTerm } from './representativeContract.js';
export const comparisonCompanyKey = item => JSON.stringify([item.model, item.providerId || item.providerName]);
export const comparisonCompanies = items => [...new Map(items.map(item => [comparisonCompanyKey(item), item])).values()];
const palette = ['blue', 'rose', 'violet', 'green', 'brown', 'slate', 'gold', 'wine'].map(name => `var(--comparison-${name})`);
export function comparisonContractColor(color, billingType) {
  const tone = { on_demand: 'light', ON_DEMAND: 'light', spot: 'medium', SPOT: 'medium', reserved: 'deep', RESERVATION: 'deep' }[billingType];
  return tone && /^var\(--comparison-[a-z]+\)$/.test(color || '') ? color.replace(')', `-${tone})`) : color;
}
export function assignComparisonColors(existing, companyKeys) {
  let result = existing;
  const used = new Set(Object.values(existing));
  for (const key of companyKeys) {
    if (result[key]) continue;
    if (result === existing) result = { ...existing };
    const color = palette.find(value => !used.has(value)) || palette[Object.keys(result).length % palette.length];
    result[key] = color;
    used.add(color);
  }
  return result;
}

export function toggleProviderComparison(current, offerings) {
  if (!offerings.length) return current;
  const company = comparisonCompanyKey(offerings[0]);
  if (current.some(item => comparisonCompanyKey(item) === company)) return current.filter(item => comparisonCompanyKey(item) !== company);
  return [...current, ...offerings];
}

const median = values => {
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
export function providerComparisonSeries(targets, results, currentOffers, query = {}, colors = {}) {
  const groups = new Map();
  for (const target of targets) {
    const key = comparisonCompanyKey(target);
    if (!groups.has(key)) groups.set(key, new Map());
    groups.get(key).set(favoriteOfferingKey({ model: target.model, id: target.offeringId }), target);
  }
  const series = [], current = [];
  for (const [company, group] of groups) {
    const items = [...group.values()], target = items[0];
    const selected = new Set(items.map(item => favoriteOfferingKey({ model: item.model, id: item.offeringId })));
    const prices = currentOffers.filter(item => selected.has(favoriteOfferingKey({ model: item.model, id: item.offeringId }))).map(item => item.price).filter(Number.isFinite);
    const offer = { id: `provider:${company}`, providerId: target.providerId, providerName: target.providerName,
      logo: target.logo, model: target.model, color: colors[company] || target.color, aggregate: 'provider', productName: '상품 가격 중앙값',
      billingType: query.billing_type || 'all', contractMonths: query.contract_months ?? null,
      sampleCount: prices.length, price: prices.length ? median(prices) : null };
    if (prices.length) current.push(offer);
    const responses = items.map(item => results.find(result => result.model === item.model && result.offeringId === item.offeringId));
    // 일부 상품 요청이 실패했을 때 나머지만으로 완전한 회사 중앙값처럼 그리지 않는다.
    if (responses.some(result => result?.status !== 'success')) continue;
    const dates = new Map();
    responses.forEach((result, index) => {
      for (const row of result.data.rows) {
        if (!Number.isFinite(row.median_price)) continue;
        if (!dates.has(row.date)) dates.set(row.date, new Map());
        dates.get(row.date).set(items[index].id, row.median_price);
      }
    });
    const rows = [...dates].sort(([a], [b]) => a.localeCompare(b)).map(([date, observations]) => {
      const values = [...observations.values()];
      return { date, median_price: median(values), min_price: Math.min(...values), max_price: Math.max(...values), provider_count: 1, offering_count: values.length };
    });
    if (rows.length) series.push({ id: offer.id, key: 'PROVIDER', label: offer.providerName, favorite: true, color: offer.color,
      offer, rows, snapshotDate: responses.map(result => result.data.snapshotDate).filter(Boolean).sort().at(-1) || null });
  }
  return { series, current };
}

// 데모 전용: 상품 한 개의 관측값들을 계약별로 모은다. 실제 API의 기간별 중앙값에는 쓰지 않는다.
export function demoProviderContractSeries(targets, results, currentOffers, query = {}, colors = {}) {
  const series = [], current = [];
  for (const [billingType, key, label] of [['on_demand','ON_DEMAND','On-Demand'],['spot','SPOT','Spot'],['reserved','RESERVATION','Reserved']]) {
    if (query.billing_type && !['all', billingType].includes(query.billing_type)) continue;
    let selected = targets.filter(target => target.billingType === billingType);
    const terms = new Map();
    if (billingType === 'reserved') {
      selected = comparisonCompanies(selected).flatMap(company => {
        const companyTargets = selected.filter(target => comparisonCompanyKey(target) === comparisonCompanyKey(company));
        const buckets = new Map();
        for (const target of companyTargets) {
          const result=results.find(row=>row.model===target.model&&row.offeringId===target.offeringId);
          for (const row of result?.status==='success'?result.data.rows:[]) {
            const id=JSON.stringify([row.date,target.contractMonths??null]);
            if (!buckets.has(id)) buckets.set(id,{date:row.date,billing_type:'RESERVATION',reservation_months:target.contractMonths??null,ids:new Set()});
            buckets.get(id).ids.add(target.offeringId);
          }
        }
        const term=representativeReservedTerm([...buckets.values()].map(row=>({...row,offering_count:row.ids.size})));
        terms.set(comparisonCompanyKey(company),term);
        return companyTargets.filter(target=>(target.contractMonths??null)===term);
      });
    }
    const grouped = providerComparisonSeries(selected, results, currentOffers, { ...query, billing_type: billingType }, colors);
    const decorate = offer => ({ ...offer, id: `${offer.id}:${key}`, key,
      contractMonths:billingType==='reserved'?terms.get(comparisonCompanyKey(offer)):null,color: comparisonContractColor(offer.color, key) });
    current.push(...grouped.current.map(decorate));
    series.push(...grouped.series.map(line => {
      const offer = decorate(line.offer);
      return { ...line, id:offer.id, key, label:`${offer.providerName} · ${label}${billingType==='reserved'?` · ${offer.contractMonths==null?'약정기간 미확인':`${offer.contractMonths}개월`}`:''}`, color:offer.color, offer,
        rows:line.rows.map(row => ({ ...row, billing_type:key, reservation_months:offer.contractMonths })) };
    }));
  }
  return { series, current };
}
