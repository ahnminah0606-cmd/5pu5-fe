// # 2026-11-16 | PRICE-003의 필터 누락·재고·404로 목록 상태를 추정하지 않는다.
export function listingLabel(status) {
  return status === 'delisted' ? '목록에서 내려감' : status === 'listed' ? '목록에 있음' : '목록 상태 미확인';
}
export function lastCheckedLabel(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? `마지막 확인 ${date.getUTCMonth() + 1}/${date.getUTCDate()} (UTC)` : null;
}
export function removedFavorites(favorites, model, results) {
  return favorites.filter(item => item.model === model).flatMap(item => {
    const result = results.find(row => row.model === item.model && row.offeringId === item.id);
    return result?.status === 'success' && result.data.listing_status === 'delisted' ? [{ favorite: item, data: result.data }] : [];
  });
}
// 상품 ID별 최대 4개씩 조회. 요청별 오류를 분리하고 이전 요청은 취소한다.
export async function loadFavoriteDetails(targets, request, signal, concurrency = 4) {
  const unique = [...new Map(targets.map(item => [JSON.stringify([item.model, item.offeringId]), item])).values()];
  const results = Array(unique.length); let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), unique.length) }, async () => {
    while (cursor < unique.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const index = cursor++; const { model, offeringId } = unique[index];
      try {
        const data = await request({ gpu_model: model, offering_id: offeringId }, { signal });
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        results[index] = { model, offeringId, status: 'success', data };
      } catch (error) {
        if (signal?.aborted || error.name === 'AbortError') throw error;
        results[index] = { model, offeringId, status: 'error', error: { status: error.status, code: error.code } };
      }
    }
  }));
  return results;
}
