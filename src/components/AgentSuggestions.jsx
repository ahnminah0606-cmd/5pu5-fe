// # 2026-11-16 | 완료된 최신 답변에만 추천 표시. 클릭 문자열을 그대로 message로 전송
import { visibleSuggestions } from '../utils/agentSuggestions.js';
export default function AgentSuggestions({ message, latestId, pending, onSelect }) {
  const questions = visibleSuggestions(message, latestId, pending);
  if (!questions.length) return null;
  return <div className="agent-related-questions" role="group" aria-label="연관 질문">
    <p>이어서 물어보세요</p>
    {questions.map(question => <button type="button" key={question} onClick={() => onSelect(question)}><span>{question}</span><span aria-hidden="true">↗</span></button>)}
  </div>;
}
