import { configurationPrice } from './priceCurrency.js';
// # 2026-11-16 | 개별 상품의 현재 단가와 PRICE-002 상품별 주간 관측을 구분
import { favoriteOfferingKey } from './favoriteOfferings.js';
import { offeringName } from './offeringName.js';
import { historySeries } from './historySeries.js';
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
      || !Number.isFinite(configurationPrice(row))
      || (row.billing_type === 'reserved' && term !== null && row.contract_months !== term)) return [];
    const catalogLogo = logoCatalog.find(item => item.name.toLowerCase() === provider.name.toLowerCase())?.logo;
    return [{ id, offeringId: row.id, providerId: provider.id || providerOptions.find(item => item.name.toLowerCase() === provider.name.toLowerCase())?.id || null,
      providerName: provider.name, logo: provider.logo || catalogLogo || null, productName: offeringName(row.name, model),
      model, gpuCount: row.gpu_count, memory: row.memory_gb_per_gpu, billingType: row.billing_type,
      contractMonths: row.contract_months ?? null, key, price: configurationPrice(row),
      color: `hsl(${hues[id]} 68% var(--favorite-graph-lightness, 46%))` }];
  }));
}

// 현재 목록에서 빠졌거나 현재 가격이 null인 상품도 자신의 ID로 이력을 조회한다.
// 저장한 사양은 툴팁용이며, 과거/현재 가격을 저장값으로 만들지 않는다.
export function favoriteHistoryTargets(favorites, model, hues, providers = [], details = []) {
  return favorites.filter(item => item.model === model).flatMap(item => {
    const id = favoriteOfferingKey(item);
    if (!validFavoriteHue(hues[id])) return [];
    const provider = providers.find(company => company.configurations?.some(row => row.id === item.id));
    const row = provider?.configurations.find(row => row.id === item.id);
    const name = provider?.name || item.providerName;
    const detail = details.find(result => result.model === model && result.offeringId === item.id && result.status === 'success')?.data;
    return [{ id, offeringId: item.id, model: item.model, providerId: provider?.id || item.providerId,
      providerName: name, logo: provider?.logo || logoCatalog.find(company => company.name.toLowerCase() === name.toLowerCase())?.logo || null,
      listingStatus: detail?.listing_status ?? item.listing_status ?? null, fetchedAt: detail?.fetched_at ?? item.fetched_at ?? null,
      productName: offeringName(row ? row.name : item.name, model), gpuCount: row?.gpu_count ?? item.gpu_count,
      memory: row ? row.memory_gb_per_gpu : item.memory_gb_per_gpu, billingType: row?.billing_type ?? item.billing_type,
      contractMonths: row ? row.contract_months ?? null : item.contract_months,
      color: `hsl(${hues[id]} 68% var(--favorite-graph-lightness, 46%))` }];
  });
}

// 응답에는 상품 ID가 없으므로 요청의 (모델, ID)로 매칭. 같은 가격의 주도 그대로 보존한다.
export function favoriteHistorySeries(offers, results) {
  return offers.flatMap(offer => {
    const result = results.find(item => item.model === offer.model && item.offeringId === offer.offeringId);
    if (result?.status !== 'success') return [];
    const kinds = Object.entries(billingKeys).filter(([type]) => type !== 'custom')
      .map(([type, key]) => ({ key, label: type, color: offer.color }));
    return historySeries(kinds, result.data.rows).filter(line => line.rows.length).map(line => ({ ...line,
      id: `favorite:${offer.id}:${line.id}`, favorite: true, snapshotDate: result.data.snapshotDate,
      offer: { ...offer, key: line.key, billingType: Object.keys(billingKeys).find(type => billingKeys[type] === line.key),
        contractMonths: line.rows[0].reservation_months ?? null },
      label: `${offer.providerName} · ${offer.productName}` }));
  });
}

// 상품별 한 번씩 최대 4개 동시 요청. 공통 필터를 유지하고 모델/상품 ID만 요청 대상에 맞춘다.
export async function loadFavoriteHistories(offers, query, request, signal, concurrency = 4) {
  const targets = [...new Map(offers.map(offer => [JSON.stringify([offer.model, offer.offeringId]), offer])).values()];
  const results = Array(targets.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), targets.length) }, async () => {
    while (cursor < targets.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const index = cursor++;
      const { model, offeringId } = targets[index];
      try {
        const data = await request({ ...query, gpu_model: model, offering_id: offeringId }, { signal });
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        results[index] = { model, offeringId, status: 'success', data };
      } catch (error) {
        if (signal?.aborted || error.name === 'AbortError') throw error;
        results[index] = { model, offeringId, status: 'error', error: { status: error.status, code: error.code, details: error.details } };
      }
    }
  }));
  return results;
}
