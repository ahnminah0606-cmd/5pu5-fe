// 서버가 보낸 단계만 수신 순서대로 보관한다. 빠진 단계를 추정하지 않는다.
export const agentStageLabels = Object.freeze({
  accepted: { label: '질문 접수', active: '질문을 접수했어요…' },
  analyzing: { label: '질문 분석', active: '질문을 분석하고 있어요…' },
  querying: { label: '가격 조회', active: '가격을 조회하고 있어요…' },
  clarifying: { label: '조건 확인', active: '필요한 조건을 확인하고 있어요…' },
  formatting: { label: '근거 확인', active: '근거를 확인하고 있어요…' },
  generating: { label: '답변 작성', active: '답변을 작성하고 있어요…' },
});

export function createAgentProgress(startedAt = Date.now()) {
  return { startedAt, finishedAt: null, status: 'streaming', steps: [] };
}

export function receiveAgentStage(progress, stage, now = Date.now()) {
  if (progress.status !== 'streaming' || !Object.hasOwn(agentStageLabels, stage)) return progress;
  if (progress.steps.at(-1)?.stage === stage) return progress;
  return { ...progress, steps: [
    ...progress.steps.map(step => step.status === 'active'
      ? { ...step, status: 'completed', finishedAt: now } : step),
    { id: `${stage}-${progress.steps.length}`, stage, status: 'active', startedAt: now, finishedAt: null, details: [] },
  ] };
}

export function finishAgentProgress(progress, status, now = Date.now()) {
  if (progress.status !== 'streaming' || !['completed', 'failed', 'cancelled'].includes(status)) return progress;
  return { ...progress, status, finishedAt: now, steps: progress.steps.map(step => step.status === 'active'
    ? { ...step, status, finishedAt: now } : step) };
}

export function agentElapsedSeconds(progress, now = Date.now()) {
  return Math.max(0, Math.floor(((progress.finishedAt ?? now) - progress.startedAt) / 1000));
}
