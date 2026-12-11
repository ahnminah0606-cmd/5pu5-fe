// # 2026-11-11 | 실제 XLSX를 다시 열어 조회 조건과 0원·견적 가격 보존 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { createProviderWorkbook } from '../src/services/exportProviders.js';

test('엑셀은 실제 조회 조건과 전체 필터 목록을 보존', async () => {
  const bytes = await createProviderWorkbook({ model: 'H100', tab: 'reserved', hideUnknown: true, favoritesOnly: true,
    query: { region: 'eu', provider: 'one', contract_months: 36, gpu_count_min: 2, price_max: 20, memory_gb_min: 80, memory_gb_max: 94 },
    rows: [{ company: '무료', price: 0 }, { company: '견적', price: null }] });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  const conditions = new Map();
  workbook.getWorksheet('조회 조건').eachRow(row => conditions.set(row.getCell(1).value, row.getCell(2).value));
  assert.equal(conditions.get('사업자 국가'), '유럽 연합');
  assert.equal(conditions.get('사업자'), 'one');
  assert.equal(conditions.get('약정기간 (개월)'), 36);
  assert.equal(conditions.get('GPU 수량 최솟값'), 2);
  assert.equal(conditions.get('GPU 수량 최댓값'), '제한 없음');
  assert.equal(conditions.get('가격 최댓값 (USD/GPU-hour)'), 20);
  assert.equal(conditions.get('내보낸 행 수'), 2);
  assert.equal(conditions.get('즐겨찾기 상품만 보기'), '켜짐');
  assert.equal(workbook.getWorksheet('사업자 가격').getCell('E2').value, 0);
  assert.equal(workbook.getWorksheet('사업자 가격').getCell('E3').value, null);
});
