import { GPU_MODELS } from '../utils/gpuModels.js';
export class FavoriteApiError extends Error {
  constructor(message, status = 0, details = [], code = '') { super(message); this.name = 'FavoriteApiError'; Object.assign(this, { status, details, code }); }
}
const text = value => typeof value === 'string' && !!value.trim();
const malformed = () => new FavoriteApiError('즐겨찾기 서버의 응답을 확인할 수 없어요. 다시 시도해 주세요.');
export function favoriteModel(value) {
  if (!text(value)) throw malformed();
  const key = value.replace(/^nvidia[-_ ]/i, '').replace(/[-_ ]/g, '').toUpperCase();
  return GPU_MODELS.find(model => model.replaceAll(' ', '').toUpperCase() === key) || value;
}
export function normalizeServerFavorite(row) {
  if (!row || !text(row.offering_id) || !text(row.provider_id) || !text(row.provider_name)
    || !(row.name === null || typeof row.name === 'string')
    || !(row.gpu_count === null || (Number.isInteger(row.gpu_count) && row.gpu_count > 0))
    || !(row.memory_gb_per_gpu === null || (Number.isFinite(row.memory_gb_per_gpu) && row.memory_gb_per_gpu >= 0))
    || !['on_demand', 'spot', 'reserved', 'custom'].includes(row.billing_type)
    || !(row.contract_months === null || (Number.isInteger(row.contract_months) && row.contract_months > 0))
    || ![null, 'listed', 'delisted'].includes(row.listing_status)
    || !(row.fetched_at === null || (text(row.fetched_at) && Number.isFinite(Date.parse(row.fetched_at))))
    || !text(row.created_at) || !Number.isFinite(Date.parse(row.created_at))) throw malformed();
  return { id: row.offering_id, model: favoriteModel(row.gpu_model), providerId: row.provider_id, providerName: row.provider_name,
    name: row.name, gpu_count: row.gpu_count, memory_gb_per_gpu: row.memory_gb_per_gpu, billing_type: row.billing_type,
    contract_months: row.contract_months, listing_status: row.listing_status, fetched_at: row.fetched_at, created_at: row.created_at };
}
export function createFavoriteApi({ baseUrl = '/api/v1', getAccessToken = () => null, onUnauthorized = () => {}, renewAccessToken = async () => null, fetchImpl = fetch } = {}) {
  async function request(path = '', method = 'GET', signal) {
    let token = getAccessToken();
    if (!token) { onUnauthorized(null); throw new FavoriteApiError('로그인이 필요해요.', 401); }
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
    try {
      const send = () => fetchImpl(`${baseUrl.replace(/\/$/, '')}/me/favorites${path}`, { method, credentials: 'omit', cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
      let response = await send();
      // 401이면 갱신 토큰으로 새 access 토큰을 받아 한 번만 다시 보낸다.
      if (response.status === 401) { const fresh = await renewAccessToken(token); if (fresh && fresh !== token) { token = fresh; response = await send(); } }
      if (response.status === 401) {
        if (getAccessToken() === token) onUnauthorized(token);
        throw new FavoriteApiError('로그인이 만료됐어요. 다시 로그인해 주세요.', 401);
      }
      let payload;
      try { payload = await response.json(); } catch { throw new FavoriteApiError('즐겨찾기 응답을 확인할 수 없어요.', response.status); }
      if (!response.ok || payload?.success !== true) throw new FavoriteApiError(response.status >= 500 ? '즐겨찾기 서버에서 처리하지 못했어요. 다시 시도해 주세요.'
        : payload?.error?.message || '즐겨찾기를 변경하지 못했어요.', response.status, payload?.error?.details || [], payload?.error?.code || '');
      return payload.data;
    } catch (error) {
      if (error instanceof FavoriteApiError || signal?.aborted) throw error;
      throw new FavoriteApiError(controller.signal.aborted ? '응답이 늦어 즐겨찾기 요청을 중단했어요.' : '즐겨찾기 서버에 연결하지 못했어요.');
    } finally { clearTimeout(timer); }
  }
  const idPath = id => { if (!text(id) || id.includes('\0')) throw new FavoriteApiError('상품 ID를 확인해 주세요.'); return `/${encodeURIComponent(id)}`; };
  return {
    list: async signal => {
      const rows = await request('', 'GET', signal);
      if (!Array.isArray(rows) || rows.length > 100) throw malformed();
      const items = rows.map(normalizeServerFavorite);
      if (new Set(items.map(item => item.id)).size !== items.length) throw malformed();
      return items;
    },
    add: async (id, signal) => normalizeServerFavorite(await request(idPath(id), 'PUT', signal)),
    remove: async (id, signal) => { if (await request(idPath(id), 'DELETE', signal) !== null) throw malformed(); },
  };
}
