// # 2026-11-09 | 제공된 Runpod B300 스크린샷의 상품 3개. 다른 회사 사양은 임의 생성하지 않음
export const demoConfigurations = {
  B300: {
    Runpod: [
      { id: 'b300-community-1', name: 'B300 SXM Community Cloud', gpu_count: 1, memory_gb_per_gpu: 288, vcpu: 26, ram_gb: 120, billing_type: 'on_demand', contract_months: null, normalized_price_usd_per_gpu_hour: 6.94, node_price_usd_per_hour: 6.94, availability: 'out_of_stock' },
      { id: 'b300-secure-1', name: 'B300 SXM Secure Cloud', gpu_count: 1, memory_gb_per_gpu: 288, vcpu: 26, ram_gb: 120, billing_type: 'on_demand', contract_months: null, normalized_price_usd_per_gpu_hour: 8.99, node_price_usd_per_hour: 8.99, availability: 'in_stock' },
      { id: 'b300-secure-2', name: 'B300 SXM Secure Cloud', gpu_count: 2, memory_gb_per_gpu: 288, vcpu: 52, ram_gb: 240, billing_type: 'on_demand', contract_months: null, normalized_price_usd_per_gpu_hour: 8.99, node_price_usd_per_hour: 17.98, availability: 'in_stock' },
    ],
  },
};

// # 2026-11-09 | UI 확인용 합성 구성. 실제 사업자 사양·견적이 아니며 API 모드에서는 사용하지 않음
export function getDemoConfigurations(model, provider) {
  const supplied = demoConfigurations[model]?.[provider.name];
  if (supplied) return supplied;
  const memoryByModel = { B300: [288], H100: [80, 94], H200: [141] };
  const memories = memoryByModel[model] || [null];
  const quantities = model.includes('NVL72') ? [72] : [1, 2, 8];
  const stock = { 'In stock': 'in_stock', 'Out of stock': 'out_of_stock', 'Pre-order': 'preorder', Waitlist: 'waitlist' };
  return Object.entries(provider.prices).flatMap(([billing, amount]) => {
    const terms = billing === 'reserved' ? [12, 36] : [null];
    return terms.flatMap(term => quantities.flatMap(quantity => memories.map(memory => {
      const rate = Number.isFinite(amount) ? Number((amount * (term === 36 ? 0.85 : 1)).toFixed(2)) : null;
      return {
        id: `${provider.name}-${billing}-${term || 0}-${quantity}-${memory || 0}`,
        name: `${model} · ${quantity} GPU`, gpu_count: quantity,
        memory_gb_per_gpu: memory, vcpu: quantity * 16, ram_gb: quantity * 64,
        billing_type: billing, contract_months: term,
        normalized_price_usd_per_gpu_hour: rate,
        node_price_usd_per_hour: rate === null ? null : Number((rate * quantity).toFixed(2)),
        availability: stock[provider.status] || 'unknown',
      };
    })));
  });
}
