import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { readCostInvoice, parseCostInvoiceWorkbook, INVOICE_PARSER_VERSION } from '../src/services/readCostInvoice.js';

test('팀 상세청구서 원본은 구분 4개·전력검침 744시간·제외 경고 3개로 읽는다', async () => {
  const bytes = await readFile(new URL('./fixtures/GPUaaS_IDC_상세청구서_예시.xlsx', import.meta.url));
  const result = await readCostInvoice({ name: 'GPUaaS_IDC_상세청구서_예시.xlsx', size: bytes.byteLength, arrayBuffer: async () => bytes });
  assert.deepEqual(result.values, { facility: '20000000', network: '4260000', operations: '800000', usage: '280000', billingHours: '744' });
  assert.equal(result.billingHoursSource, 'invoice_hours');
  assert.equal(result.warnings.length, 3);
  for (const label of ['NRC', 'SLA', '부가가치세']) assert.ok(result.warnings.some(text => text.includes(label)), label);
  assert.equal(result.bill.billing_hours, 744); assert.equal(result.bill.billing_hours_source, 'invoice_hours');
  assert.equal(result.bill.parser_version, '5pus-browser-invoice/2.1.0');
  assert.equal(INVOICE_PARSER_VERSION, '5pus-browser-invoice/2.1.0');
  assert.equal(result.bill.facility_krw + result.bill.network_krw + result.bill.operations_krw + result.bill.usage_krw, 25340000);
});

test('다른 시트 시간은 비용 표의 시간·청구 일수를 덮지 않고 숨긴 시트는 건너뛴다', () => {
  const book = new ExcelJS.Workbook();
  const costs = book.addWorksheet('비용'); costs.addRows([['과금 분류', '공급가액 (원)'], ['네트워크·상호연결', 4260000], ['총 청구금액', 4260000]]);
  const hidden = book.addWorksheet('숨긴 시트', { state: 'hidden' }); hidden.addRow(['월 시간', 999]);
  const meter = book.addWorksheet('전력검침'); meter.addRow(['월 시간', 744]);
  assert.equal(parseCostInvoiceWorkbook(book).values.billingHours, '744');
  costs.addRow(['청구 일수', 30]);
  assert.equal(parseCostInvoiceWorkbook(book).values.billingHours, '720');
  assert.equal(parseCostInvoiceWorkbook(book).billingHoursSource, 'days_x24');
  costs.addRow(['월 시간', 700]);
  assert.equal(parseCostInvoiceWorkbook(book).values.billingHours, '700');
});
