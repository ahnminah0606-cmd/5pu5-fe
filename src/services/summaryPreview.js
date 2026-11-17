// # 2026-11-17 | 기존 요약과 같은 데모 표본. 전일 수치는 디자인 시연용이며 API 모드에서는 사용하지 않음
import { demoPrices } from './demoPrices.js';
import { getModelPriceSample, providersByModel } from './modelData.js';
import { providerSourceUrls } from './providerSourceUrls.js';
import { rankProviderOffers } from '../utils/summaryPresentation.js';

const previousExamples = {
  B300: { on_demand: { min: 6.95, median: 9.07, max: 11.44 }, spot: { min: 4.08, median: 5.86, max: 6.75 } },
  'GB300 NVL72': { on_demand: { min: 17.9, median: 18, max: 18.2 } },
  'GB200 NVL72': { on_demand: { min: 10.5, median: 13.25, max: 16.2 } },
  H100: { on_demand: { min: 2.5, median: 2.5, max: 2.5 } },
  H200: { on_demand: { min: 2.95, median: 3.85, max: 5.5 } },
};

export function demoSummaryPresentation(query) {
  // 표본에는 국가·수량·메모리 등 조건별 과거 자료가 없다. 다른 조건의 예시를 재사용하지 않는다.
  const filtered = (query.region && query.region !== 'all') || (query.provider && query.provider !== 'all')
    || ['gpu_count_min', 'gpu_count_max', 'price_min', 'price_max', 'memory_gb_min', 'memory_gb_max'].some(key => query[key] != null);
  if (filtered) return { entries: [], previous: null };
  const sample = demoPrices[query.gpu_model] || getModelPriceSample(query.gpu_model);
  const source = query.billing_type === sample.billingType ? sample.offers : sample.billingOffers?.[query.billing_type] || [];
  const offers = query.billing_type === 'reserved' ? source.filter(item => item.contractMonths === Number(query.contract_months)) : source;
  const catalog = providersByModel[query.gpu_model] || [];
  const entries = rankProviderOffers(offers.map(offer => {
    const company = catalog.find(item => item.name === offer.provider);
    return { providerId: company?.id || offer.provider, name: offer.provider, logo: company?.logo,
      sourceUrl: providerSourceUrls[offer.provider] || null, price: offer.price };
  }));
  return { entries, previous: previousExamples[query.gpu_model]?.[query.billing_type] || null };
}
