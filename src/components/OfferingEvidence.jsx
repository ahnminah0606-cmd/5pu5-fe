const fields = { gpu_model:'GPU 모델',gpu_count:'GPU 수량',memory_gb_per_gpu:'GPU 1장 메모리',gpu_memory_bytes:'GPU 메모리',memory_bytes:'메모리',vcpu:'CPU',cpu_count:'CPU 수량',ram_gb:'RAM',ram_bytes:'RAM',billing_type:'계약 유형',contract_months:'약정 기간',price_evidence:'가격 근거',normalized_price_usd_per_gpu_hour:'GPU 1장 시간당 단가',node_price_usd_per_hour:'상품 전체 시간당 가격',supported_precisions:'지원 정밀도',network_bandwidth_bps:'네트워크 대역폭',interconnect:'GPU 연결 방식' };
const statuses = { reported:'출처 보고',verified:'공식 문서 대조',unresolved:'미확인' };
export default function OfferingEvidence({ rows = [] }) {
  return <details className="offering-evidence"><summary>출처와 근거{rows.length ? ` · ${rows.length}건` : ''}</summary>
    <p className="price-improvement-note">원본 단위의 근거입니다. 가격 근거는 달러 기준이며 현재 표시 통화로 환산하지 않습니다.</p>
    {rows.length ? <ul>{rows.map((row,index) => <li key={`${row.field}:${index}`}>
      <strong>{fields[row.field] || '상품 사양 근거'}</strong><span>{['string','number'].includes(typeof row.value) ? String(row.value) : '값 미제공'} · {statuses[row.status] || '미확인'}</span>
      {row.source?.url && <a href={row.source.url} target="_blank" rel="noreferrer">{row.source.name || '근거 출처'}</a>}
      {row.note && <p>{row.note}</p>}{row.locator && <small>{row.locator}</small>}
      {row.fetched_at && <small>수집 {row.fetched_at}</small>}
    </li>)}</ul> : <p>제공된 근거 목록이 없어요.</p>}
  </details>;
}
