// FX-001 공개 API. 은행 키와 사용자 토큰을 브라우저 요청에 넣지 않는다.
export function validateUsdKrw(data) {
  if (!data || typeof data.fx_krw_per_usd !== 'number' || !Number.isFinite(data.fx_krw_per_usd) || data.fx_krw_per_usd <= 0
    || !/^\d{1,5}(?:\.\d{1,4})?$/.test(String(data.fx_krw_per_usd))
    || !['koreaexim','default'].includes(data.source) || typeof data.source_label !== 'string' || !data.source_label.trim()
    || !(data.base_date === null || (typeof data.base_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.base_date)))
    || typeof data.stale !== 'boolean' || !Array.isArray(data.warnings)
    || data.warnings.some(item => !item || typeof item.code !== 'string' || typeof item.message !== 'string' || !item.message.trim())) throw new Error('환율 응답을 확인할 수 없어요.');
  return data;
}
export async function fetchUsdKrw({ baseUrl = '/api/v1', fetchImpl = fetch } = {}) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetchImpl(`${baseUrl.replace(/\/$/,'')}/fx/usd-krw`, {headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',signal:controller.signal});
    if (!response.ok) throw new Error('환율을 불러오지 못했어요.');
    const payload = await response.json();
    if (payload?.success !== true) throw new Error('환율을 불러오지 못했어요.');
    return validateUsdKrw(payload.data);
  } finally { clearTimeout(timer); }
}
