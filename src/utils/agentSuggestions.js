// # 2026-11-16 | 과거·실패·중단·생성 중 메시지의 추천은 노출하지 않는다.
export function visibleSuggestions(message, latestId, pending, fallbackQuestions = []) {
  return !pending && message.id === latestId && message.status === 'completed' ? (message.suggestedQuestions?.length ? message.suggestedQuestions : fallbackQuestions) : [];
}
