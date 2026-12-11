// BE code로만 묶고 message는 서버 문장을 그대로 표시한다. 숫자/입력은 수정하지 않는다.
const categories = {
  MONTHLY_OPEX_NOT_ENTERED: '입력한 운영비',
  TARGET_MARGIN_CAPPED: '계산에 적용된 이익률',
  MARKET_DATA_UNAVAILABLE: '시장 비교',
  RECOMMENDED_PRICE_BELOW_MARKET_MIN: '시장 비교',
  RECOMMENDED_PRICE_ABOVE_MARKET_MAX: '시장 비교',
};
export function groupCostWarnings(warnings = []) {
  const groups = new Map();
  for (const warning of warnings) {
    const title = categories[warning.code] || '기타 확인 사항';
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push(warning);
  }
  return [...groups].sort(([a], [b]) => Number(b === '시장 비교') - Number(a === '시장 비교')).map(([title, items]) => ({ title, items }));
}
