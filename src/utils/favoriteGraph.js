// # 2026-11-16 | 개별 상품의 현재 단가와 날짜가 확인된 PRICE-007 변경 기록만 그래프에 사용
import { favoriteOfferingKey } from './favoriteOfferings.js';
import { offeringName } from './offeringName.js';
import { providers as logoCatalog } from '../services/providers.js';

const billingKeys = { on_demand: 'ON_DEMAND', spot: 'SPOT', reserved: 'RESERVATION', custom: 'CUSTOM' };
const allowedHues = [...Array.from({ length: 80 }, (_, i) => 275 + i), ...Array.from({ length: 10 }, (_, i) => i)];
export const validFavoriteHue = hue => Number.isFinite(hue) && ((hue >= 275 && hue < 355) || (hue >= 0 && hue < 10));

// 파랑·초록·주황을 제외한 색을 무작위 배정. 한 상품의 색은 저장된 값을 계속 사용
export function assignFavoriteHues(existing, favorites, random = Math.random) {
  let result = existing;
  const used = Object.values(existing).filter(validFavoriteHue);
  const distance = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  for (const favorite of favorites) {
    const key = favoriteOfferingKey(favorite);
    if (validFavoriteHue(result[key])) continue;
    if (result === existing) result = { ...existing };
    let choices = [];
    for (const separation of [12, 6, 1]) {
      choices = allowedHues.filter(hue => used.every(value => distance(value, hue) >= separation));
      if (choices.length) break;
    }
    if (!choices.length) {
      let hue = 275;
      while (used.includes(hue)) hue = Number((hue + .001).toFixed(3));
      choices = [hue];
    }
    const hue = choices[Math.min(choices.length - 1, Math.max(0, Math.floor(random() * choices.length)))];
    result[key] = hue;
    used.push(hue);
  }
  return result;
}

export function favoriteGraphOffers(providers, favorites, model, hues, { term = null, visible = {} } = {}, providerOptions = []) {
  const saved = new Set(favorites.filter(item => item.model === model).map(favoriteOfferingKey));
  return providers.flatMap(provider => (provider.configurations || []).flatMap(row => {
    const id = favoriteOfferingKey({ model, id: row.id });
    const key = billingKeys[row.billing_type];
    if (!saved.has(id) || !validFavoriteHue(hues[id]) || visible[key] === false
      || !Number.isFinite(row.normalized_price_usd_per_gpu_hour)
      || (row.billing_type === 'reserved' && term !== null && row.contract_months !== term)) return [];
    const catalogLogo = logoCatalog.find(item => item.name.toLowerCase() === provider.name.toLowerCase())?.logo;
    return [{ id, offeringId: row.id, providerId: provider.id || providerOptions.find(item => item.name.toLowerCase() === provider.name.toLowerCase())?.id || null,
      providerName: provider.name, logo: provider.logo || catalogLogo || null, productName: offeringName(row.name, model),
      model, gpuCount: row.gpu_count, memory: row.memory_gb_per_gpu, billingType: row.billing_type,
      contractMonths: row.contract_months ?? null, key, price: row.normalized_price_usd_per_gpu_hour,
      color: `hsl(${hues[id]} 68% var(--favorite-graph-lightness, 46%))` }];
  }));
}

// 이전 가격의 관측 날짜는 없으므로 current_price와 changed_at만 사용. 없는 날·주는 생성하지 않음
export function favoriteChangeSeries(offers, changes) {
  return offers.flatMap(offer => {
    const rowsByDate = new Map();
    changes.filter(row => row.offering_id === offer.offeringId
      && (offer.providerId ? row.provider.id === offer.providerId : row.provider.name === offer.providerName)
      && row.billing_type === offer.billingType && (row.contract_months ?? null) === offer.contractMonths)
      .sort((a, b) => Date.parse(a.changed_at) - Date.parse(b.changed_at)).forEach(row => {
        rowsByDate.set(new Date(row.changed_at).toISOString().slice(0, 10), row);
      });
    const rows = [...rowsByDate].map(([date, row]) => ({ date, observedAt: row.changed_at,
      min_price: row.current_price, median_price: row.current_price, max_price: row.current_price,
      provider_count: 1, offering_count: 1 }));
    return rows.length ? [{ id: `favorite:${offer.id}`, key: offer.key, color: offer.color,
      favorite: true, offer, label: `${offer.providerName} · ${offer.productName}`, rows }] : [];
  });
}

// 같은 회사의 즐겨찾기는 한 요청으로 묶고 최대 4개씩 조회. 요청 취소·개별 실패를 구분
export async function loadFavoriteChanges(providerIds, query, request, signal, concurrency = 4) {
  const ids = [...new Set(providerIds.filter(Boolean))];
  const results = Array(ids.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, async () => {
    while (cursor < ids.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const index = cursor++;
      try {
        const data = await request({ ...query, provider: ids[index], limit: 200 }, { signal });
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        results[index] = { providerId: ids[index], status: 'success', changes: data.changes, limited: data.changes.length === 200 };
      } catch (error) {
        if (signal?.aborted || error.name === 'AbortError') throw error;
        results[index] = { providerId: ids[index], status: 'error', changes: [] };
      }
    }
  }));
  return results;
}
