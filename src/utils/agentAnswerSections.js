// 연속된 마크다운 항목을 분리하되, 원문 내용과 순서는 그대로 둔다.
const labels = new Set(['조회', '판정', '데이터 범위']);
export function remarkAgentAnswerSections() {
  return tree => {
    tree.children = tree.children.flatMap(node => {
      if (node.type !== 'paragraph' || !node.children) return [node];
      const groups = [[]];
      for (const child of node.children) {
        const label = child.type === 'strong' ? (child.children || []).map(part => part.value || '').join('').trim().replace(/[:：]$/, '') : '';
        if (labels.has(label) && groups.at(-1).some(part => part.type !== 'text' || part.value.trim())) groups.push([]);
        groups.at(-1).push(child);
      }
      return groups.map(children => ({ ...node, children }));
    });
  };
}

// 강조가 없는 일반 문단에서 주요 원가 용어만 한 번씩 표시한다.
export function remarkAgentKeyTerms() {
  const terms = ['GPU 1장·1시간당 원가', 'GPU 1장·시간당 원가', '시간당 원가', '월 총원가', '실효 GPU 사용시간', '장당 감가상각비', '장당 시간 원가', '유상가동률', '서비스 가용률', '목표 매출총이익률'];
  const pattern = new RegExp(terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  return tree => {
    const seen = new Set();
    const visit = node => {
      if (!node.children || ['strong', 'link', 'linkReference', 'inlineCode', 'code', 'table', 'heading'].includes(node.type)) return;
      node.children = node.children.flatMap(child => {
        if (child.type !== 'text' || node.type !== 'paragraph') { visit(child); return [child]; }
        const result = []; let cursor = 0; pattern.lastIndex = 0;
        for (const match of child.value.matchAll(pattern)) {
          if (seen.size >= 3) break;
          if (seen.has(match[0])) continue;
          if (match.index > cursor) result.push({type:'text',value:child.value.slice(cursor, match.index)});
          result.push({type:'strong',children:[{type:'text',value:match[0]}]});
          cursor = match.index + match[0].length; seen.add(match[0]);
          if (seen.size >= 3) break;
        }
        if (!result.length) return [child];
        if (cursor < child.value.length) result.push({type:'text',value:child.value.slice(cursor)});
        return result;
      });
    };
    visit(tree);
  };
}
