import { agentStageLabels } from '../utils/agentProgress.js';

function StageIcon({ status }) {
  return <span className="agent-progress-icon" data-state={status} aria-hidden="true">
    {status === 'active' ? <span className="agent-progress-spinner" /> :
      <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {status === 'completed' ? <path d="m3 8 3 3 7-7" /> : status === 'failed'
          ? <><circle cx="8" cy="8" r="6" /><path d="M8 4.5v4M8 11h.01" /></>
          : <><path d="M5.5 4v8M10.5 4v8" /></>}
      </svg>}
  </span>;
}

export default function AgentProgress({ progress, preview = false }) {
  const running = progress.status === 'streaming';
  if (progress.status === 'completed') return null;
  const last = progress.steps.at(-1);
  const heading = running ? '답변 준비 중' : progress.status === 'completed' ? '답변 완료'
    : progress.status === 'cancelled' ? '답변 생성 중단' : '답변 생성 실패';
  return <section className="agent-progress" aria-label="답변 진행 과정" data-state={progress.status}>
    <div className="agent-progress-heading">
      <span role="status">{heading}</span>
    </div>
    {preview && <span className="agent-progress-preview">화면 확인용 예시 진행</span>}
    {progress.status !== 'completed' && (progress.steps.length ? <ol className="agent-progress-steps" aria-label="받은 진행 단계">
      {progress.steps.map(step => <li key={step.id} className="agent-progress-step" data-state={step.status} aria-current={step.status === 'active' ? 'step' : undefined}>
        <StageIcon status={step.status} />
        <div className="agent-progress-step-body">
          <div className="agent-progress-step-label">
            <span>{step.status === 'active' ? agentStageLabels[step.stage].active : agentStageLabels[step.stage].label}</span>
          </div>
          {/* AI 도구 이벤트 계약이 확정되면 수신한 이름·결과를 이 단계의 details로 연결한다. */}
          {step.details?.map((detail, index) => <div className="agent-progress-detail" key={index}>
            <span>{detail.name}</span>{detail.result && <span> · {detail.result}</span>}
          </div>)}
        </div>
      </li>)}
    </ol> : running && <div className="agent-progress-waiting"><StageIcon status="active" /><span>진행 안내를 기다리고 있어요…</span></div>)}
    {['failed', 'cancelled'].includes(progress.status) && <p className="agent-progress-outcome">
      {last ? `${agentStageLabels[last.stage].label} 단계에서 ${progress.status === 'failed' ? '실패했어요.' : '중단됐어요.'}`
        : `진행 단계를 받기 전에 ${progress.status === 'failed' ? '연결에 실패했어요.' : '중단됐어요.'}`}
    </p>}
  </section>;
}
