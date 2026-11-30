// 선택 추가/해제 중에도 같은 조회 조건·재시도 회차의 남은 상품만 유지한다.
// 모델·기간·필터 변경과 명시적 재시도에는 다른 조건의 관측을 섞지 않는다.
export function retainedHistoryResults(state, nextKey) {
  if (!state.key) return [];
  const previous = JSON.parse(state.key), next = JSON.parse(nextKey);
  if (previous.revision !== next.revision || JSON.stringify(previous.query) !== JSON.stringify(next.query)) return [];
  const identity = target => JSON.stringify([target.model, target.offeringId]);
  const remaining = new Set(next.targets.map(identity));
  return state.results.filter(result => remaining.has(identity(result)));
}
