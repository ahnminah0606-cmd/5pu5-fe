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
