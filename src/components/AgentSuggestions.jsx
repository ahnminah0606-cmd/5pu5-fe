// 완료된 최신 답변에만 AI 제안 또는 팀이 정한 질문을 표시한다.
import { useState } from 'react';
import { GPU_MODELS } from '../utils/gpuModels.js';
import { agentEntryQuestion } from '../utils/agentQuestionCatalog.js';
import { visibleSuggestions } from '../utils/agentSuggestions.js';
export default function AgentSuggestions({ message, latestId, pending, onSelect, fallbackQuestions = [] }) {
  const [choosingModel, setChoosingModel] = useState(false);
  const questions = visibleSuggestions(message, latestId, pending, fallbackQuestions);
  if (!questions.length) return null;
  return <details className="agent-related-questions" open>
    <summary>이어서 물어보세요<svg aria-hidden="true" width="24" height="24" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 8 5 5 5-5"/></svg></summary>
    {questions.map(question => {
      const label = typeof question === 'string' ? question : question.label;
      const prompt = typeof question === 'string' ? question : question.prompt;
      return <button type="button" key={prompt} onClick={() => onSelect(prompt)}><span>{label}</span><span aria-hidden="true">↗</span></button>;
    })}
    <button type="button" className="agent-other-model-toggle" aria-expanded={choosingModel} onClick={() => setChoosingModel(value => !value)}>다른 GPU 모델 질문하기</button>
    {choosingModel && <div className="agent-followup-models" role="group" aria-label="질문할 GPU 모델 선택">
      {GPU_MODELS.map(model => <button type="button" key={model} onClick={() => { setChoosingModel(false); onSelect(agentEntryQuestion(model, 'market').prompt); }}>{model}</button>)}
    </div>}
  </details>;
}
