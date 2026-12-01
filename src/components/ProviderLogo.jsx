// # 2026-11-16 | API 로고 → 보유 로컬 파일 → 이니셜. 이미지 오류도 같은 방식으로 대체
import { useState } from 'react';
import { localProviderLogo } from '../utils/providerLogo.js';
export default function ProviderLogo({ id, name, logo }) {
  const [failed, setFailed] = useState([]);
  const src = [logo, localProviderLogo(id, name)].find(url => url && !failed.includes(url));
  return src ? <img className="provider-logo-image" src={src} alt="" width="32" height="32" loading="lazy" onError={() => setFailed(previous => [...previous, src])} />
    : <span className="provider-logo-fallback" aria-hidden="true">{name[0]}</span>;
}
