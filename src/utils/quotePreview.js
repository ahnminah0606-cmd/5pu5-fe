import { emptyDraft, emptyLine, priceInput } from './quoteModel.js';

// AI 조건은 견적 초안에만 채운다. 설비 장수·원가 입력과 저장된 견적은 바꾸지 않는다.
export function quotePreviewDraft(action, { calculatedCost, calculationId = null, result, offerings = [] } = {}) {
  if (action.page !== 'quote') throw new Error('견적 초안만 열 수 있어요.');
  const fx = calculatedCost?.exchange_rate;
  const customer = action.customerTerms;
  const index = action.referencePrice?.index ?? action.offeringIndex;
  const reference = index == null ? null : offerings[index]?.fixed_usd_gpu_hour;
  let usd = customer?.unitPriceUsd;
  if (usd == null && index != null) {
    if (!Number.isFinite(reference) || reference < 0) throw new Error('선택 상품의 확정 단가가 없어 견적에 채우지 않았어요.');
    usd = reference * (1 + (action.referencePrice?.changePercent ?? 0) / 100);
  }
  let unitPrice;
  if (usd != null) {
    if (!Number.isFinite(fx) || fx <= 0) throw new Error('원가를 먼저 계산해 주세요. 그 계산에 사용한 환율로 견적 단가를 채울 수 있어요.');
    const krw = usd * fx;
    if (!Number.isFinite(krw) || krw <= 0 || krw > 1e15) throw new Error('견적 단가의 범위를 확인해 주세요.');
    unitPrice = krw.toFixed(2);
  } else {
    const basis = action.priceBasis;
    const price = basis && basis !== 'cost_minimum' ? result?.strategies?.find(row => row.strategy === basis)?.price_krw : calculatedCost?.minimum_krw_gpu_hour;
    if (!Number.isFinite(price) || price <= 0) throw new Error('원가 계산 결과나 고객 제안 단가가 필요해요.');
    unitPrice = priceInput(price);
  }
  if (action.contractMonths != null && (!Number.isInteger(action.contractMonths) || action.contractMonths < 1 || action.contractMonths > 120)) throw new Error('견적 기간은 1~120개월로 정해 주세요.');
  return emptyDraft({ note: customer?.note || '', lines: [emptyLine({
    calculationId: calculationId == null ? '' : String(calculationId),
    gpuCount: customer ? String(customer.gpuCount) : '',
    months: action.contractMonths == null ? '1' : String(action.contractMonths), unitPrice,
  })] });
}
