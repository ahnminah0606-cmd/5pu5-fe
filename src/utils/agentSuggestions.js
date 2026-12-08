// # 2026-11-16 | 과거·실패·중단·생성 중 메시지의 추천은 노출하지 않는다.
export function visibleSuggestions(message, latestId, pending, fallbackQuestions = []) {
  return !pending && message.id === latestId && message.status === 'completed' ? (message.suggestedQuestions?.length ? message.suggestedQuestions : fallbackQuestions) : [];
}

// 실제 단계가 도착했을 때만 AI의 정형화된 실행 목록을 카드로 대체한다. 설명과 복원된 이력은 보존한다.
export function workspaceAnswerText(content, run) {
  if (!run?.steps?.length || run.status === 'duplicate' || !content) return content;
  const [heading, ...lines] = content.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const planOnly = heading === '다음 화면 동작을 요청했어요.' && lines.length === run.steps.length
    && lines.every((line, index) => line.startsWith(`${index + 1}. `));
  return planOnly ? '' : content;
}
