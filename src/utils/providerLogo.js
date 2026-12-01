// 실제 보유한 로고만 사용한다. API ID와 파일명이 다르면 알려진 사업자 이름으로 찾는다.
import { providers } from '../services/providers.js';
const assets = new Set(providers.map(provider => provider.logo).filter(Boolean));
const nameKey = value => typeof value === 'string' ? value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '') : '';
const names = new Map();
for (const provider of providers) {
  if (!provider.logo) continue;
  const key = nameKey(provider.name);
  // 이름이 모호하면 임의의 다른 사업자 로고를 표시하지 않는다.
  names.set(key, names.has(key) && names.get(key) !== provider.logo ? null : provider.logo);
}
export function localProviderLogo(id, name) {
  const path = typeof id === 'string' && /^[a-z0-9-]+$/.test(id) ? `/assets/providers/${id}.png` : null;
  return assets.has(path) ? path : names.get(nameKey(name)) || null;
}
