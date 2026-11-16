// # 2026-11-16 | 실제 보유한 39개 로고만 ID로 선택. 없는 파일은 이니셜로 남긴다.
import { providers } from '../services/providers.js';
const assets = new Set(providers.map(provider => provider.logo).filter(Boolean));
export function localProviderLogo(id) {
  const path = typeof id === 'string' && /^[a-z0-9-]+$/.test(id) ? `/assets/providers/${id}.png` : null;
  return assets.has(path) ? path : null;
}
