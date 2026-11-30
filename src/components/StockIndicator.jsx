// # 2026-11-16 | 재고는 점으로만 표시. 실제 상태는 호버와 화면 읽기 프로그램에 제공
const labels = { in_stock: '재고 있음', out_of_stock: '품절', unknown: '미확인', preorder: '예약 판매', waitlist: '대기' };

export default function StockIndicator({ value }) {
  const status = Object.hasOwn(labels, value) ? value : 'unknown';
  return <span className="provider-stock-status" data-stock={status} role="img" aria-label={labels[status]} title={labels[status]}><i aria-hidden="true" /></span>;
}
