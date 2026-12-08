// 2026-12-08 | AI가 화면 목록 밖에서 찾아 덧붙인 상품(result.workspace.resolved_offerings)을 실행 전에 BE 상품 상세(PRICE-004)와 대조한다.
// AI 명세: "FE는 추가 상품의 ID·구성·단가를 BE에서 대조한 뒤 실행한다." 확인할 수 없는 값(사업자·장수)은 AI 값을 그대로 쓰고,
// 상세가 알려 주는 계약 방식·약정 기간·확정 단가가 다르면 실행하지 않는다.
import { getPriceData } from './priceApi.js';

const closeEnough = (a, b) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-6);

export async function verifyResolvedOffering(row, { signal, getPrice = getPriceData } = {}) {
  const detail = await getPrice('offering', { offering_id: row.id, currency: 'USD' }, { signal });
  if (detail?.id !== row.id) throw new Error('상품 ID가 서버 상품과 달라요.');
  if (detail.listing_status === 'delisted') throw new Error('판매가 끝난 상품이에요.');
  if (row.billing_type != null && row.billing_type !== detail.billing_type) throw new Error('계약 방식이 서버 상품과 달라요.');
  if (row.contract_months != null && row.contract_months !== detail.contract_months) throw new Error('약정 기간이 서버 상품과 달라요.');
  if (row.fixed_usd_gpu_hour != null && (detail.normalized_price_usd_per_gpu_hour == null
    || !closeEnough(row.fixed_usd_gpu_hour, detail.normalized_price_usd_per_gpu_hour))) throw new Error('단가가 서버 상품과 달라요.');
  // favoriteOffering()과 같은 모양. 사업자 이름은 상세에 없어 ID로 대신 표시한다.
  return { id: row.id, model: row.model, providerId: row.provider ?? null, providerName: row.provider ?? '',
    name: detail.name ?? null, gpu_count: row.gpu_count ?? null, memory_gb_per_gpu: detail.memory_gb_per_gpu ?? null,
    billing_type: detail.billing_type, contract_months: detail.contract_months ?? null };
}
