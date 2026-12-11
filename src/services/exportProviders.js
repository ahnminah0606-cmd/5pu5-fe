import { providerRegionLabel } from '../utils/regionLabel.js';
// # 2026-11-09 | 현재 표시 순서와 조건을 실제 XLSX 파일로 내보내기
export async function createProviderWorkbook({ model, tab, hideUnknown, rows, query = {}, favoritesOnly = false }) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('사업자 가격', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = [
    { header: '순위', key: 'rank', width: 8 },
    { header: '회사', key: 'company', width: 24 },
    { header: 'GPU 모델', key: 'model', width: 20 },
    { header: '계약 유형', key: 'billing', width: 18 },
    { header: '시작 가격 (USD / GPU 1장 / 1시간)', key: 'price', width: 28 },
    { header: '가격 상태', key: 'priceStatus', width: 20 },
    { header: '재고', key: 'stock', width: 18 },
    { header: '출처', key: 'source', width: 65 },
    { header: '출처 확인 시각', key: 'checkedAt', width: 26 },
  ];
  sheet.addRows(rows.map(row => ({ ...row, model })));
  sheet.getColumn('price').numFmt = '0.00';
  sheet.getRow(1).font = { bold: true };
  sheet.autoFilter = { from: 'A1', to: 'I1' };
  const conditions = workbook.addWorksheet('조회 조건');
  conditions.columns = [{ width: 24 }, { width: 80 }];
  conditions.addRows([
    ['GPU 모델', model], ['계약 탭', tab], ['재고 미확인 숨기기', hideUnknown ? '켜짐' : '꺼짐'], ['즐겨찾기 상품만 보기', favoritesOnly ? '켜짐' : '꺼짐'],
    // # 2026-11-11 | 화면 조회에 실제 사용한 조건 기록. 기본 경계 생략은 제한 없음
    // # 2026-11-13 | PRICE-005 region은 판매 리전이 아닌 본사 국가 코드
    ['사업자 국가', providerRegionLabel(query.region)], ['사업자', query.provider || 'all'],
    ['약정기간 (개월)', query.contract_months ?? '제한 없음'],
    ['GPU 수량 최솟값', query.gpu_count_min ?? '제한 없음'], ['GPU 수량 최댓값', query.gpu_count_max ?? '제한 없음'],
    ['가격 최솟값 (USD/GPU-hour)', query.price_min ?? '제한 없음'], ['가격 최댓값 (USD/GPU-hour)', query.price_max ?? '제한 없음'],
    ['GPU 1장 메모리 최솟값 (GB)', query.memory_gb_min ?? '제한 없음'], ['GPU 1장 메모리 최댓값 (GB)', query.memory_gb_max ?? '제한 없음'],
    ['내보낸 행 수', rows.length], ['파일 생성 시각 (UTC)', new Date().toISOString()],
    ['가격 기준', '사업자별 시작 가격 표본. 계약 유형·상품 조건이 다를 수 있음.'],
  ]);
  return workbook.xlsx.writeBuffer();
}

export async function downloadProviderWorkbook(options) {
  const buffer = await createProviderWorkbook(options);
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `5PUS_${options.model.replace(/\s+/g, '_')}_${options.tab}${options.favoritesOnly ? '_favorites' : ''}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
