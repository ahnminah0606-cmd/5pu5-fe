// # 2026-11-13 | PRICE-003 전체 응답 기준 집계. 더보기로 표시한 행 수와 구분
export function providerCounts(providers) {
  return { providers: providers.length, configurations: providers.reduce((sum, provider) => sum + (provider.configurations?.length || 0), 0) };
}
