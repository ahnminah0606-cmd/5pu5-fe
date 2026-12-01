// 완료된 최신 답변에만 AI 제안 또는 팀이 정한 질문을 표시한다.
import { visibleSuggestions } from '../utils/agentSuggestions.js';
export default function AgentSuggestions({ message, latestId, pending, onSelect, fallbackQuestions = [] }) {
  const questions = visibleSuggestions(message, latestId, pending, fallbackQuestions);
  if (!questions.length) return null;
  return <div className="agent-related-questions" role="group" aria-label="연관 질문">
    <p>이어서 물어보세요</p>
    {questions.map(question => {
      const label = typeof question === 'string' ? question : question.label;
      const prompt = typeof question === 'string' ? question : question.prompt;
      return <button type="button" key={prompt} onClick={() => onSelect(prompt)}><span>{label}</span><span aria-hidden="true">↗</span></button>;
    })}
  </div>;
}
