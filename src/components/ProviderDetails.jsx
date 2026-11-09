// # 2026-11-09 | 회사별 상세 상품 펼치기. GPU 수량과 1장당 메모리를 구분해 선택
import { useState } from 'react';

const money = value => Number.isFinite(value) ? `$${value.toFixed(2)}` : '—';
const types = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' };
const availability = { in_stock: '재고 있음', out_of_stock: '품절', unknown: '미확인', preorder: '예약 판매', waitlist: '대기' };

export default function ProviderDetails({ configurations = [], billingType, hideUnknown }) {
  const [count, setCount] = useState('all');
  const [memory, setMemory] = useState('all');
  const base = configurations.filter(row => (billingType === 'all' || row.billing_type === billingType)
    && (!hideUnknown || row.availability !== 'unknown'));
  const counts = [...new Set(base.map(row => row.gpu_count).filter(Number.isFinite))].sort((a, b) => a - b);
  const memories = [...new Set(base.map(row => row.memory_gb_per_gpu).filter(Number.isFinite))].sort((a, b) => a - b);
  const rows = base.filter(row => (count === 'all' || !counts.includes(count) || row.gpu_count === count)
    && (memory === 'all' || !memories.includes(memory) || row.memory_gb_per_gpu === memory));
  return <details className="provider-details">
    <summary>상품 구성 보기{base.length ? ` (${base.length})` : ''}</summary>
    <div className="provider-details-content">
      {counts.length > 1 && <div className="provider-spec-toggle" role="group" aria-label="상품 GPU 수량">
        <span>GPU 수량</span>{['all', ...counts].map(value => <button key={value} type="button" aria-pressed={(counts.includes(count) ? count : 'all') === value} onClick={() => setCount(value)}>{value === 'all' ? '전체' : `${value}장`}</button>)}
      </div>}
      {memories.length > 1 && <div className="provider-spec-toggle" role="group" aria-label="GPU 1장당 메모리">
        <span>메모리 / GPU 1장</span>{['all', ...memories].map(value => <button key={value} type="button" aria-pressed={(memories.includes(memory) ? memory : 'all') === value} onClick={() => setMemory(value)}>{value === 'all' ? '전체' : `${value}GB`}</button>)}
      </div>}
      {rows.length ? <div className="provider-details-scroll"><table>
        <thead><tr><th>상품</th><th>GPU 수량</th><th>메모리 / 1장</th><th>vCPU</th><th>RAM</th><th>계약</th><th>GPU 1장·1시간</th><th>상품 전체·1시간</th><th>재고</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <td>{row.name}</td><td>{row.gpu_count}장</td><td>{row.memory_gb_per_gpu == null ? '—' : `${row.memory_gb_per_gpu}GB`}</td>
          <td>{row.vcpu ?? '—'}</td><td>{row.ram_gb == null ? '—' : `${row.ram_gb}GB`}</td>
          <td>{types[row.billing_type]}{row.contract_months ? ` · ${row.contract_months / 12}년` : ''}</td>
          <td className="provider-detail-unit-price">{money(row.normalized_price_usd_per_gpu_hour)}</td>
          <td>{money(row.node_price_usd_per_hour)}</td><td>{availability[row.availability] || '미확인'}</td>
        </tr>)}</tbody>
      </table></div> : <p className="model-empty">확인된 상세 사양 없음</p>}
    </div>
  </details>;
}
