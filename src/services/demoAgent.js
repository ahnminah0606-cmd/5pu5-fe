// # 2026-11-10 | 화면 확인용 답변. 실제 AI 호출과 분리하며 데모 데이터만 사용
import { demoPrices } from './demoPrices.js';
import { agentConversationModel } from '../utils/agentQuestionCatalog.js';
import { getModelPriceSample, historiesByModel } from './modelData.js';
import { createDemoWorkspaceReply } from './demoWorkspace.js';

const money = value => `$${value.toFixed(2)}`;
export function createDemoAnswer(message, context) {
  const model = agentConversationModel(context.gpu_model, [{role:'user',content:message}]);
  if (!model) return '비교할 GPU 모델을 하나씩 정확한 모델명으로 알려 주세요.';
  const sample = demoPrices[model] || getModelPriceSample(model);
  const history = historiesByModel[model];
  const rows = history?.rows || [];
  const unit = 'USD / GPU 1장 / 1시간';
  if (/전기료|메모리 가격|사라진|단종|고객 제안가|내 원가|5년|지난주와 지난달/.test(message)) {
    return '### 확인이 필요한 질문이에요\n\n이 화면은 **고정된 예시 데이터**로 질문 흐름을 확인하는 환경입니다.\n\n다음 정보는 이 환경에서 제공하지 않아요.\n\n- 장기 약정 및 비용 시계열\n- 사라진 상품과 단종 이력\n- 개인 원가를 반영한 고객 제안가\n\n실제 Agent 연결 환경에서 확인해 주세요.';
  }
  if (/시장가격|가격 분포/.test(message)) {
    const prices = (sample.offers || []).map(row => row.price).filter(Number.isFinite).sort((a,b) => a-b);
    if (!prices.length) return `${model}의 화면 확인용 가격 표본이 없습니다.`;
    const middle = Math.floor(prices.length / 2);
    const median = prices.length % 2 ? prices[middle] : (prices[middle-1] + prices[middle]) / 2;
    return `### ${model} 시장가격 요약\n\n**On-Demand · 화면 확인용 예시**\n\n- **가격 범위:** ${money(prices[0])} ~ ${money(prices.at(-1))}\n- **중앙값:** ${money(median)}\n- **표본:** ${prices.length}개 상품 구성\n\n**단위:** ${unit}\n\n> 실제 현재 시장가격이 아닙니다. 리전·구성·관측 시각이 다른 예시를 포함하므로 실제 제안가의 근거로 사용할 수 없습니다.`;
  }
  if (/최저가|사업자/.test(message)) {
    const billing = context.billing_type || 'on_demand';
    const offers = billing === 'on_demand' ? sample.offers : (sample.billingOffers?.[billing] || []);
    const usable = offers.filter(row => Number.isFinite(row.price)
      && (billing !== 'reserved' || row.contractMonths === context.contract_months));
    const best = [...usable].sort((a, b) => a.price - b.price)[0];
    return best
      ? `### ${model} 최저가\n\n${billing === 'on_demand' ? 'On-Demand' : billing} 기준입니다.\n\n- **사업자:** ${best.provider}\n- **GPU당 시간 가격:** ${money(best.price)}\n\n기준: ${unit}\n실제 재고와 계약 조건은 사업자의 가격 페이지에서 확인해 주세요. 리전·수량·가격 범위 필터까지 반영한 실시간 조회는 아닙니다.`
      : `${model}의 현재 계약 조건에 해당하는 최저가 정보가 없어요. On-Demand로 바꾸거나 다른 모델을 선택해 주세요.`;
  }
  if (/약정|1년|3년/.test(message)) {
    const latest = term => rows.filter(row => row.billing_type === 'RESERVATION' && row.reservation_months === term).sort((a, b) => b.date.localeCompare(a.date))[0];
    const one = latest(12), three = latest(36);
    if (!one || !three) return `${model}의 1년·3년 약정을 비교할 이력이 충분하지 않아요.`;
    return `### ${model} 약정 가격 비교\n\n- **1년 약정:** ${money(one.median_price)} (${one.date})\n- **3년 약정:** ${money(three.median_price)} (${three.date})\n\n기준: ${unit} · 주간 중앙값\n기간별로 집계된 상품이 달라 3년 가격이 항상 더 낮지는 않아요. 같은 상품의 할인율을 뜻하지 않습니다.`;
  }
  if (/최근|변했|추이/.test(message)) {
    const data = rows.filter(row => row.billing_type === 'ON_DEMAND').sort((a, b) => a.date.localeCompare(b.date));
    const end = data.at(-1);
    const start = end && data.find(row => Date.parse(row.date) >= Date.parse(end.date) - 90 * 86400000);
    if (!start || !end) return `${model}의 가격 추이 이력이 아직 없어요.`;
    const delta = start.median_price ? (end.median_price / start.median_price - 1) * 100 : null;
    return `### ${model} 가격 추이\n\n최근 약 3개월 · On-Demand\n\n- **${start.date}:** ${money(start.median_price)}\n- **${end.date}:** ${money(end.median_price)}\n${delta === null ? '' : `- **변화:** ${Math.abs(delta).toFixed(1)}% ${delta > 0 ? '상승' : delta < 0 ? '하락' : '유지'}\n`}\n기준: ${unit} · 주간 중앙값\n저장된 이력 기준이며 실시간 가격은 아닙니다.`;
  }
  return '최저가·약정 비교·가격 추이 중 궁금한 내용을 질문해 주세요.';
}

function waitForDemoStage(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
  });
}

export async function sendDemoMessage({ message, context, conversationId, viewContext = null, workspace = false, signal, onEvent = () => {}, wait = waitForDemoStage }) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  // 명시적인 데모에서만 단계 표시를 시연한다. 실제 API 실패의 대체 경로가 아니다.
  for (const stage of ['accepted', 'analyzing', 'querying', 'generating']) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    onEvent('status', { stage });
    await wait(900, signal);
  }
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const reply = { conversationId: conversationId || crypto.randomUUID(), sources: [], suggestedQuestions: [], memoryResetReason: null };
  // 기본 데모의 연계 질문은 Agent의 팀 질문 목록에서 고른다(suggestedQuestions가 비면 화면이 대신 채움).
  if (!workspace) return { ...reply, answer: createDemoAnswer(message, context) };
  const demo = createDemoWorkspaceReply(message, viewContext);
  return { ...reply, ...demo, answer: demo.answer ?? createDemoAnswer(message, context) };
}
