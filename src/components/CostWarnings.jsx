import { groupCostWarnings } from '../utils/costWarnings.js';
export default function CostWarnings({ warnings = [] }) {
  if (!warnings.length) return null;
  return <section className="cost-warnings" aria-label="계산 결과 확인할 점">
    <h3>확인할 점</h3>
    <p>계산은 완료됐어요. 아래 내용을 함께 확인해 주세요.</p>
    {groupCostWarnings(warnings).map(group => <div key={group.title}>
      <h4>{group.title}</h4>
      <ul>{group.items.map((warning, index) => <li key={`${warning.code}:${warning.field}:${index}`}>{warning.message}</li>)}</ul>
    </div>)}
  </section>;
}
