import { CircleCheck, CircleAlert, CirclePause, LoaderCircle } from 'lucide-react';

const states = {
  running: ['실행 중', LoaderCircle],
  completed: ['실행 완료', CircleCheck],
  failed: ['실행 실패', CircleAlert],
  stale: ['화면 변경으로 중단', CirclePause],
  cancelled: ['실행 중단', CirclePause],
};
const stepLabels = { pending: '대기', running: '진행 중', done: '완료', failed: '실패', skipped: '건너뜀' };

export default function WorkspaceRunStatus({ run, onStop }) {
  const state = states[run?.status];
  if (!state) return null;
  const [label, Icon] = state;
  const done = run.steps.filter(step => step.status === 'done').length;
  return <div className="agent-workspace-run" data-state={run.status}>
    <div className="agent-run-heading">
      <span role="status"><Icon size={16} aria-hidden="true" />{label}
        {run.steps.length > 1 && <small>{done}/{run.steps.length}단계 완료</small>}
      </span>
      {run.status === 'running' && <button type="button" onClick={onStop}>멈추기</button>}
    </div>
    {run.steps.length > 0 && <ol>{run.steps.map((step, index) =>
      <li key={index}><span>{step.label}</span><small>{stepLabels[step.status]}</small></li>)}</ol>}
    {run.error && <p>{run.error}</p>}
  </div>;
}
