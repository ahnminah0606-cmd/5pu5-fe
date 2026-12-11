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

// 공급 상태 세부 표와 반복 조건은 접어 두고 가격 표와 해석 한계는 바로 보여 준다.
export function remarkAgentSupplyDetails() {
  const textOf = node => node.value ?? (node.children || []).map(textOf).join('');
  const details = (title, children) => ({type:'agentSupplyDetails',data:{hName:'details',hProperties:{className:['agent-supply-details']}},children:[
    {type:'paragraph',data:{hName:'summary'},children:[{type:'text',value:title}]}, ...children,
  ]});
  return tree => {
    const result = [];
    for (let index = 0; index < tree.children.length; index++) {
      const node = tree.children[index];
      const title = textOf(node).trim();
      const following = tree.children[index + 1];
      if (node.type === 'paragraph' && /^저장된 상품 조건별 공급 상태/.test(title) && following?.type === 'table') {
        result.push(details('상품 조건별 공급 상태', [node, following])); index++; continue;
      }
      if (node.type === 'paragraph' && /^공급·비교 조건\s*$/.test(title) && following?.type === 'list') {
        result.push(details('상품별 공급·리전 보기', [following])); index++; continue;
      }
      result.push(node);
    }
    tree.children = result;
  };
}

// 조회 범위와 진단 정보는 접고, 단일 상품은 좁은 화면에서도 읽기 쉬운 목록으로 표시한다.
export function remarkAgentMarketOrder() {
  const textOf = node => node.value ?? (node.children || []).map(textOf).join('');
  const paragraph = value => ({type:'paragraph',children:[{type:'text',value}]});
  return tree => {
    const hasMarketScope = tree.children.some(node => node.type === 'paragraph' && /조회[:：].*\bcurrent\b/.test(textOf(node)));
    if (!hasMarketScope) return;
    const index = tree.children.findIndex(node => node.type === 'table' && /USD\/GPU[·\s]*시간/.test(textOf(node)));
    if (index < 0) return;
    const priceTable = tree.children[index];
    const before = tree.children.slice(0, index), after = tree.children.slice(index + 1);
    const scope = before.filter(node => node.type === 'paragraph' && /^(조회|판정|데이터 범위)[:：]/.test(textOf(node).trim()));
    const other = before.filter(node => !scope.includes(node));
    const rows = priceTable.children || [];
    let price = priceTable;
    if (rows.length === 2 && rows[0].type === 'tableRow' && rows[1].type === 'tableRow') {
      const headers = rows[0].children || [], cells = rows[1].children || [];
      const fields = headers.map((header, i) => ({label:textOf(header).trim(), cell:cells[i]})).filter(field => field.cell && field.label !== '#' && textOf(field.cell).trim());
      if (fields.length) price = {type:'list',ordered:false,spread:false,children:fields.map(({label,cell}) => ({type:'listItem',spread:false,children:[{type:'paragraph',children:[{type:'strong',children:[{type:'text',value:label + ':'}]},{type:'text',value:' '},...(cell.children || [])]}]}))};
    }
    const supporting = after.find(node => node.type === 'agentSupportingDetails');
    const diagnostic = scope.length ? [{type:'agentSupplyDetails',data:{hName:'details',hProperties:{className:['agent-supply-details']}},children:[{type:'paragraph',data:{hName:'summary'},children:[{type:'text',value:'조회 상세 정보'}]},...scope]}] : [];
    if (supporting) supporting.children.push(...diagnostic);
    tree.children = [{type:'heading',depth:3,children:[{type:'text',value:'조회된 상품 가격'}]},price,...other,...after,...(supporting ? [] : diagnostic)];
  };
}
