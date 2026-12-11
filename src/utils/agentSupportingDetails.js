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
export function remarkAgentSupportingDetails(options = {}) {
  return tree => {
    const visible = [], supporting = [];
    for (let index = 0; index < tree.children.length;) {
      const node = tree.children[index];
      if (!sectionLabel(node)) { visible.push(node);index++;continue; }
      const depth = node.type === 'heading' ? node.depth : 6;
      supporting.push(node);index++;
      while (index < tree.children.length && !boundary(tree.children[index], depth)) supporting.push(tree.children[index++]);
    }
    const present = new Set();
    const canonical = url => { try { const value = new URL(url); return ['http:', 'https:'].includes(value.protocol) ? value.href : null; } catch { return null; } };
    const definitions = new Map(tree.children.filter(node => node.type === 'definition').map(node => [node.identifier?.toLowerCase(), node.url]));
    const collect = node => {
      const href = node.type === 'link' ? node.url : node.type === 'linkReference' ? definitions.get(node.identifier?.toLowerCase()) : null;
      const key = canonical(href); if (key) present.add(key);
      (node.children || []).forEach(collect);
    };
    supporting.forEach(collect);
    const sourceNodes = [];
    for (const source of options.sources || []) {
      const key = canonical(source.url);
      if (!key || present.has(key)) continue;
      present.add(key);
      const children = [{type:'link',url:key,children:[{type:'text',value:source.title || '출처'}]}];
      if (source.label) children.push({type:'text',value:` · 수집 ${source.label}`});
      sourceNodes.push({type:'listItem',spread:false,children:[{type:'paragraph',children}]});
    }
    if (sourceNodes.length) supporting.push({type:'list',ordered:false,spread:false,children:sourceNodes});
    if (!supporting.length) return;
    tree.children = [...visible, {
      type:'agentSupportingDetails',data:{hName:'details'},children:[
        {type:'paragraph',data:{hName:'summary'},children:[{type:'text',value:'근거와 한계'}]},
        ...supporting,
      ],
    }];
  };
}
