// 명시된 근거·한계 구역만 접는다. 본문·경고·코드 블록은 추측해서 분류하지 않는다.
const nodeText = node => node.value ?? (node.children || []).map(nodeText).join('');
function boldTitle(node) {
  return node.type === 'paragraph' && node.children?.[0]?.type === 'strong'
    && (node.children.length === 1 || node.children[1].type === 'break' || (node.children[1].type === 'text' && node.children[1].value.startsWith('\n')));
}
function sectionLabel(node) {
  const standaloneBold = boldTitle(node);
  if (node.type !== 'heading' && !standaloneBold) return null;
  const label = nodeText(standaloneBold ? node.children[0] : node).trim().replace(/[:：]$/, '').trim();
  return ['근거', '한계', '근거와 한계', '근거 및 한계'].includes(label) ? label : null;
}
function boundary(node, depth) {
  return (node.type === 'heading' && node.depth <= depth)
    || boldTitle(node);
}
export function remarkAgentSupportingDetails() {
  return tree => {
    const visible = [], supporting = [];
    for (let index = 0; index < tree.children.length;) {
      const node = tree.children[index];
      if (!sectionLabel(node)) { visible.push(node);index++;continue; }
      const depth = node.type === 'heading' ? node.depth : 6;
      supporting.push(node);index++;
      while (index < tree.children.length && !boundary(tree.children[index], depth)) supporting.push(tree.children[index++]);
    }
    if (!supporting.length) return;
    tree.children = [...visible, {
      type:'agentSupportingDetails',data:{hName:'details'},children:[
        {type:'paragraph',data:{hName:'summary'},children:[{type:'text',value:'근거와 한계'}]},
        ...supporting,
      ],
    }];
  };
}
