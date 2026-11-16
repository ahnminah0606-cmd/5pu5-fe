// # 2026-11-10 | 화면 확인용 답변. 실제 AI 호출과 분리하며 데모 데이터만 사용
import { demoPrices } from './demoPrices.js';
import { getModelPriceSample, historiesByModel } from './modelData.js';

const money = value => `$${value.toFixed(2)}`;
export function createDemoAnswer(message, context) {
  const model = context.gpu_model;
  const sample = demoPrices[model] || getModelPriceSample(model);
  const history = historiesByModel[model];
  const rows = history?.rows || [];
  const unit = 'USD / GPU 1장 / 1시간';
  if (/최저가|사업자/.test(message)) {
    const billing = context.billing_type || 'on_demand';
    const offers = billing === 'on_demand' ? sample.offers : (sample.billingOffers?.[billing] || []);
    const usable = offers.filter(row => Number.isFinite(row.price)
      && (billing !== 'reserved' || row.contractMonths === context.contract_months));
    const best = [...usable].sort((a, b) => a.price - b.price)[0];
    return best
      ? `데모 표본에서 ${model}의 ${billing === 'on_demand' ? 'On-Demand' : billing} 최저가는 ${best.provider}, ${money(best.price)}입니다.\n\n기준: ${unit}\n실제 재고와 계약 조건은 사업자의 가격 페이지에서 확인해 주세요. 리전·수량·가격 범위 필터까지 반영한 실시간 조회는 아닙니다.`
      : `${model}의 현재 계약 조건에 해당하는 최저가 데모가 아직 없어요. On-Demand로 바꾸거나 다른 모델을 선택해 주세요.`;
  }
  if (/약정|1년|3년/.test(message)) {
    const latest = term => rows.filter(row => row.billing_type === 'RESERVATION' && row.reservation_months === term).sort((a, b) => b.date.localeCompare(a.date))[0];
    const one = latest(12), three = latest(36);
    if (!one || !three) return `${model}의 1년·3년 약정을 비교할 데모 이력이 충분하지 않아요. 실제 데이터가 연결되면 기간별 조건을 비교해 드릴게요.`;
    return `${model} 약정 가격의 데모 이력입니다.\n\n1년 약정: ${money(one.median_price)} (${one.date})\n3년 약정: ${money(three.median_price)} (${three.date})\n\n기준: ${unit} · 주간 중앙값\n기간별로 집계된 상품이 달라 3년 가격이 항상 더 낮지는 않아요. 같은 상품의 할인율을 뜻하지 않습니다.`;
  }
  if (/최근|변했|추이/.test(message)) {
    const data = rows.filter(row => row.billing_type === 'ON_DEMAND').sort((a, b) => a.date.localeCompare(b.date));
    const end = data.at(-1);
    const start = end && data.find(row => Date.parse(row.date) >= Date.parse(end.date) - 90 * 86400000);
    if (!start || !end) return `${model}의 가격 추이 데모가 아직 없어요. 이력이 쌓이면 최근 변화를 안내해 드릴게요.`;
    const delta = start.median_price ? (end.median_price / start.median_price - 1) * 100 : null;
    return `${model}의 최근 약 3개월 On-Demand 데모 추이입니다.\n\n${start.date}: ${money(start.median_price)}\n${end.date}: ${money(end.median_price)}\n${delta === null ? '' : `변화: ${Math.abs(delta).toFixed(1)}% ${delta > 0 ? '상승' : delta < 0 ? '하락' : '유지'}\n`}\n기준: ${unit} · 주간 중앙값\n저장된 이력 기준이며 실시간 가격은 아닙니다.`;
  }
  return '지금은 데모 답변을 확인할 수 있어요. 위의 최저가·약정 비교·가격 추이 질문 중 하나를 눌러보세요.';
}

export async function sendDemoMessage({ message, context, conversationId, signal }) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const history = historiesByModel[context.gpu_model]?.rows || [];
  const sample = demoPrices[context.gpu_model] || getModelPriceSample(context.gpu_model);
  const suggestions = [
    !/최저가|사업자/.test(message) && sample.offers?.some(row => Number.isFinite(row.price)) ? `${context.gpu_model} 최저가 사업자는 어디인가요?` : null,
    !/최근|변했|추이/.test(message) && history.some(row => row.billing_type === 'ON_DEMAND') ? `${context.gpu_model} 최근 가격은 어떻게 변했나요?` : null,
  ].filter(Boolean);
  return { answer: createDemoAnswer(message, context), conversationId: conversationId || crypto.randomUUID(), sources: [], suggestedQuestions: suggestions, memoryResetReason: null };
}
