// # 2026-11-09 | 모델별 데이터 분리. 확인한 공개 표본만 사용하며 모델 간 복사하지 않음
import { providers } from './providers.js';
import b300History from './b300History.json';
import modelHistories from './modelHistories.json';

const item = (name, prices, slug, sourceUrl, status = 'Not reported') => ({ name, prices, logo: slug ? `/assets/providers/${slug}.png` : null, sourceUrl, status });
const gb300 = 'https://getdeploying.com/gpus/nvidia-gb300';
const gb200 = 'https://getdeploying.com/gpus/nvidia-gb200';
const h100 = 'https://gpufinder.dev/gpu/h100';
const h200 = 'https://gpufinder.dev/gpu/h200';
export const providersByModel = {
  B300: providers,
  'GB300 NVL72': [
    item('Oracle Cloud', { on_demand: 18 }, 'oracle-cloud', gb300),
    item('GPUaaS', { custom: 5 }, 'gpuaas', gb300, 'In stock'),
    item('CambridgeNexus', { custom: null }, 'cambridgenexus', gb300, 'Pre-order'),
    item('Gcore', { custom: null }, 'gcore', gb300),
    item('CoreWeave', { custom: null }, 'coreweave', gb300),
    item('Nebius', { custom: null }, 'nebius', gb300),
  ],
  'GB200 NVL72': [
    item('CoreWeave', { on_demand: 10.5 }, 'coreweave', gb200),
    item('Oracle Cloud', { on_demand: 16 }, 'oracle-cloud', gb200),
    item('Canopy Wave', { custom: null }, 'canopywave', gb200),
    item('Nebius', { custom: null }, 'nebius', gb200),
  ],
  H100: [
    item('Hyperstack', { on_demand: 2.5 }, 'hyperstack', h100, 'In stock'),
    item('Lium', { on_demand: 2.5 }, 'lium', h100, 'In stock'),
    item('Vast', { on_demand: 2.54 }, null, h100, 'In stock'),
  ],
  H200: [
    item('Koyeb', { on_demand: 3 }, null, h200, 'In stock'),
    item('Runpod', { on_demand: 3.59 }, 'runpod', h200, 'In stock'),
    item('Vast', { on_demand: 3.61, spot: 1.33 }, null, h200, 'In stock'),
    item('Lium', { on_demand: 3.85 }, 'lium', h200, 'In stock'),
    item('Shadeform', { on_demand: 4.63 }, null, h200, 'In stock'),
    item('PrimeIntellect', { on_demand: 5.4 }, null, h200, 'In stock'),
    item('Nebius', { on_demand: 5.4, spot: 1.7 }, 'nebius', h200, 'In stock'),
  ],
  'VR200 NVL72': [],
};
export const historiesByModel = { B300: b300History, ...modelHistories };

export function getModelPriceSample(model) {
  const companies = providersByModel[model] || [];
  const offersFor = type => companies.filter(p => Number.isFinite(p.prices[type])).map(p => ({ provider: p.name, price: p.prices[type] }));
  return { billingType: 'on_demand', unit: 'USD/GPU-hour', offers: offersFor('on_demand'), billingOffers: { spot: offersFor('spot'), reserved: offersFor('reserved') } };
}
