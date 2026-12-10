// 팀에서 정한 질문 목록. 답변 데이터나 AI가 생성한 추천으로 취급하지 않는다.
export function agentQuestionCatalog(model) {
  return [
    {id:'market',label:`현재 ${model} 시장가격은 얼마인가요?`,prompt:`현재 ${model}의 시장가격을 알려 주세요. 계약 조건과 리전, GPU 1장·1시간 기준의 단위, 가격 기준일과 출처를 함께 설명해 주세요.`},
    {id:'range',label:`${model} 가격은 어느 범위에 분포하나요?`,prompt:`${model}의 가격 분포와 최저·최고 가격, 중앙값을 알려 주세요. 비교한 계약 조건과 리전, 표본 수, 기준일을 함께 보여 주세요.`},
    {id:'cheapest',label:`${model} 최저가 사업자는 어디인가요?`,prompt:`${model}을 가장 저렴하게 제공하는 사업자와 상품을 알려 주세요. GPU 수량, 리전, 계약 기간, 재고 상태를 함께 비교해 주세요.`},
    {id:'change',label:`${model} 가격은 지난주·지난달보다 얼마나 변했나요?`,prompt:`${model}의 시장가격은 지난주와 지난달 대비 얼마나 변했나요? 같은 조건의 관측값으로 변동액과 변동률, 비교 기간과 출처를 보여 주세요. 이력이 부족한 기간은 확인할 수 없다고 알려 주세요.`},
    {id:'contract',label:`${model} 3년·5년 약정가와 할인율은 얼마인가요?`,prompt:`${model}의 온디맨드 가격과 3년·5년 장기 약정 공시가, 할인율을 비교해 주세요. 같은 사업자·구성·리전 및 선불 조건으로 비교하고, 공시가가 없는 기간은 임의의 할인율로 환산하지 말고 확인 불가로 표시해 주세요.`},
    {id:'correlation',label:'전기료·메모리 가격 변동이 GPU 임대료에도 반영됐나요?',prompt:`전기료나 메모리 가격이 오른 뒤 ${model} 임대료가 움직이기까지 몇 주가 걸렸나요? 비교 가능한 시계열이 있을 때 시차와 통계적으로 의미 있는 관계를 확인해 주세요. 상관관계와 인과관계를 구분하고 데이터가 부족하면 분석할 수 없다고 알려 주세요.`},
    {id:'delisted',label:`지난주 가격표에서 사라진 ${model} 상품이 있나요?`,prompt:`지난주 가격표에는 있었지만 현재 목록에서 사라진 ${model} 상품이 있나요? 마지막 확인 시각과 출처를 알려 주세요. 단순 목록 제외나 일시 품절과 공식 단종을 구분하고, 단종 근거가 없으면 단정하지 말아 주세요.`},
    {id:'quote',label:`${model} 고객 제안가와 근거를 알려 주세요.`,prompt:`저장한 내 원가 기록을 바탕으로 ${model}의 적절한 고객 제안가를 이유와 함께 알려 주세요. 원가, 목표 매출총이익률, 같은 계약 조건의 시장가격과 국내 경쟁가를 구분해 설명하고, 필요한 기록이나 조건이 없으면 먼저 물어봐 주세요.`},
  ];
}
export const agentEntryQuestions = [
  {id:'market',label:'지금 GPU 시장가격이 궁금해요'},
  {id:'cheapest',label:'사업자별 가격을 비교하고 싶어요'},
  {id:'quote',label:'우리 고객에게 제안할 가격을 정하고 싶어요'},
];
export function agentEntryQuestion(model, intentId) {
  if (!model || !agentEntryQuestions.some(question => question.id === intentId)) return null;
  const questions = agentQuestionCatalog(model);
  if (intentId === 'cheapest') return {...questions.find(question => question.id === intentId),prompt:`${model}의 사업자별 가격을 비교해 주세요. 같은 구성·리전·계약 조건의 GPU 1장·1시간 가격을 기준으로 최저가 상품과 가격 차이, 재고 상태, 출처와 확인 시각을 함께 알려 주세요.`};
  return questions.find(question => question.id === intentId);
}
// 가장 최근에 명시한 GPU를 따른다. 복수 모델·오타는 한 모델로 단정하지 않는다.
export function agentConversationModel(selectedModel, messages) {
  const aliases = {B300:'B300',GB300:'GB300 NVL72',VR200:'VR200 NVL72',GB200:'GB200 NVL72',H100:'H100',H200:'H200'};
  const users = messages.filter(message => message.role === 'user');
  for (const message of [...users].reverse()) {
    const tokens = [...message.content.toUpperCase().matchAll(/(?<![A-Z0-9])(?:GB|VR|B|H|A|L)\s*\d+(?:\s*NVL\s*\d+)?(?![A-Z0-9])/g)].map(match => match[0].replace(/\s/g,''));
    if (!tokens.length) continue;
    const models = tokens.map(token => {
      const base = token.replace(/NVL72$/, '');
      return aliases[base] && (!token.includes('NVL') || ['GB300','GB200','VR200'].includes(base)) ? aliases[base] : null;
    });
    return models.some(model => model === null) || new Set(models).size !== 1 ? null : models[0];
  }
  return selectedModel;
}
export function agentFollowupQuestions(model, messages) {
  model = agentConversationModel(model, messages);
  if (!model) return [];
  const catalog = agentQuestionCatalog(model);
  const asked = messages.filter(message => message.role === 'user').map(message => message.content);
  const last = asked.at(-1) || '';
  const topic = catalog.find(question => question.prompt === last || question.label === last)?.id;
  const order = topic === 'market' || topic === 'range' || /시장가격|가격 분포/.test(last)
    ? ['range','cheapest','change','contract','quote','delisted','correlation','market']
    : topic === 'contract' ? ['quote','cheapest','change','range','market','delisted','correlation']
    : topic === 'correlation' ? ['change','range','quote','market','cheapest','contract','delisted']
    : ['market','change','quote','range','cheapest','contract','delisted','correlation'];
  return order.map(id => catalog.find(question => question.id === id))
    .filter(question => !asked.includes(question.prompt) && !asked.includes(question.label)).slice(0,3);
}

const pageQuestions = {
  picker: ['현재 목록에서 앞의 두 상품을 비교해줘.', '첫 번째 상품의 GPU 구성과 계약 조건을 알려줘.'],
  comparison: ['선택한 상품의 시간당 가격과 계약 조건을 비교해줘.', '장기 약정이 필요한 상품은 어느 쪽이야?'],
  favorites: ['즐겨찾기에 담은 상품의 가격 차이를 알려줘.', '저장한 상품 중 같은 조건으로 비교할 수 있는 게 있어?'],
  cost: ['원가계산 입력해줘', '현재 원가를 계산하려면 어떤 입력이 더 필요해?', 'GPU 수량을 바꾸면 시간당 원가는 어떻게 달라져?'],
  quote: ['견적을 작성하기 전에 확인할 비용 항목은 뭐야?', '권장 판매가와 최종 견적 금액은 어떻게 달라?'],
};

export function pageStarterQuestions(page, model) {
  if (page === 'prices' && model) {
    return [agentEntryQuestion(model, 'market'), agentEntryQuestion(model, 'cheapest'),
      { label: '앞의 두 상품을 비교해줘.', prompt: '현재 가격표에서 앞의 두 상품을 비교해줘.' }];
  }
  return (pageQuestions[page] ?? []).map(label => ({ label, prompt: label }));
}
