// 2026-12-08 | AI 화면 동작 묶음을 순서대로 한 번만 실행한다(React와 무관한 순수 실행기).
// 규칙(AI docs/workspace-actions.md): done.completed 뒤에만, request_id당 한 번, 요청 때 revision이 그대로일 때만 실행.
// 동작 사이에는 상태 반영과 API 응답을 기다리고, 사용자가 도중에 화면을 바꾸거나 한 단계가 실패하면 나머지를 멈춘다.
// 이미 성공한 앞 단계는 되돌리지 않는다. 과거 대화를 다시 열 때는 호출하지 않는다.
import { workspaceActionLabel, workspaceActionPage } from './workspaceContract.js';

export const workspaceStepStatuses = Object.freeze(['pending', 'running', 'done', 'failed', 'skipped']);
export const workspaceRunStatuses = Object.freeze(['running', 'completed', 'failed', 'stale', 'cancelled', 'duplicate']);
const cancelledMessage = '화면 동작을 멈췄어요.';

export function createWorkspaceLedger(limit = 200) {
  const seen = new Set();
  return {
    // 처음 보는 request_id만 true. 같은 응답을 두 번 소비해도 한 번만 실행한다.
    claim(requestId) {
      if (typeof requestId !== 'string' || !requestId || seen.has(requestId)) return false;
      seen.add(requestId);
      if (seen.size > limit) seen.delete(seen.values().next().value);
      return true;
    },
    has: requestId => seen.has(requestId),
  };
}

// 진행 상태 객체: { status, steps: [{ type, label, status, error }], error }. 화면은 이 값만 보고 그린다.
const initialSteps = actions => actions.map(action => ({ type: action.type, label: workspaceActionLabel(action), status: 'pending', error: null }));
const snapshotOf = (status, steps, error = null) => ({ status, steps: steps.map(step => ({ ...step })), error });

// 실행 전 준비 중(추가 상품 대조 등)인 묶음. 모든 단계가 대기 상태다.
export function pendingRun(batch) {
  return snapshotOf('running', initialSteps(batch.actions));
}

// 실행 전에 멈춘 묶음(추가 상품 대조 실패 등). 모든 단계를 건너뜀으로 표시한다.
export function haltedRun(batch, status, error) {
  return snapshotOf(status, initialSteps(batch.actions).map(step => ({ ...step, status: 'skipped' })), error);
}

// handlers[type](action, { refs, context, batch, signal })는 동작을 실행하고 끝날 때까지 기다린다(실패는 throw).
// refs는 요청 당시 상품 + 대조를 마친 resolved_offerings 순서다. 응답 시점의 표 정렬로 다시 해석하지 않는다.
// handlers.navigate는 필터·비교·원가 동작 전에 해당 화면을 여는 데도 쓴다.
// currentRevision()은 지금 화면 상태의 revision, settle()은 React 반영을 기다리는 함수다.
export async function runWorkspaceBatch({ batch, snapshot, handlers, currentRevision, settle = async () => {},
  onProgress = () => {}, signal, refs = snapshot.refs }) {
  const steps = initialSteps(batch.actions);
  const report = (status, error) => {
    const value = snapshotOf(status, steps, error);
    onProgress(value);
    return value;
  };
  // from번째부터 아직 시작하지 않은 단계를 건너뜀으로 표시하고 끝낸다.
  const stop = (from, status, message) => {
    for (const step of steps.slice(from)) if (step.status === 'pending') step.status = 'skipped';
    return report(status, message);
  };

  // 동작 하나: 목적 화면이 있으면 먼저 열고(암묵 navigate), 처리기를 부른 뒤 화면이 가라앉기를 기다린다.
  const runAction = async action => {
    const handler = handlers[action.type];
    if (typeof handler !== 'function') throw new Error('이 화면에서 지원하지 않는 동작이에요.');
    const options = { refs, context: snapshot.context, batch, signal };
    const destination = workspaceActionPage[action.type];
    if (destination && typeof handlers.navigate === 'function') {
      await handlers.navigate({ type: 'navigate', page: destination }, { ...options, implicit: true });
      await settle();
    }
    await handler(action, options);
    await settle();
    if (signal?.aborted) throw Object.assign(new Error(cancelledMessage), { name: 'AbortError' });
  };

  if (currentRevision() !== batch.revision) return stop(0, 'stale', '질문한 뒤 화면이 바뀌어 요청한 동작을 실행하지 않았어요.');
  report('running');
  let expected = batch.revision;
  for (const [index, action] of batch.actions.entries()) {
    if (signal?.aborted) return stop(index, 'cancelled', cancelledMessage);
    // 앞 단계가 만든 변경 말고 다른 변경(사용자 조작)이 있으면 멈춘다.
    if (currentRevision() !== expected) return stop(index, 'stale', '실행 중 화면이 바뀌어 남은 동작을 멈췄어요.');
    const step = steps[index];
    step.status = 'running';
    report('running');
    try {
      await runAction(action);
      step.status = 'done';
      expected = currentRevision();
    } catch (error) {
      if (error?.name === 'AbortError') {
        step.status = 'skipped';
        return stop(index + 1, 'cancelled', cancelledMessage);
      }
      step.status = 'failed';
      step.error = error?.message || '동작을 실행하지 못했어요.';
      return stop(index + 1, 'failed', step.error);
    }
  }
  return report('completed');
}

// 채팅 말풍선 아래 한 줄 표시용 문구. 모양(아이콘·단계 목록)은 화면에서 정한다.
export function workspaceRunSummary(run) {
  if (!run || run.status === 'duplicate') return '';
  const done = run.steps.filter(step => step.status === 'done').length;
  const current = run.steps.find(step => step.status === 'running');
  if (run.status === 'running') return `화면 동작 ${done}/${run.steps.length}${current ? ` · ${current.label}` : ''}`;
  if (run.status === 'completed') return `화면 동작 완료 · ${run.steps.map(step => step.label).join(' → ')}`;
  const prefix = done ? `${done}/${run.steps.length}단계까지 적용 · ` : '';
  return `${prefix}${run.error || '화면 동작을 마치지 못했어요.'}`;
}
