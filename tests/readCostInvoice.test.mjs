import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { readCostInvoice, parseCostInvoiceWorkbook, MAX_INVOICE_BYTES } from '../src/services/readCostInvoice.js';
import { createCostDraft, monthlyCostTotal } from '../src/utils/costDraft.js';

function table(rows, headers = ['항목', '금액', '단위']) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('청구서');
  sheet.addRow(headers);
  sheet.addRows(rows);
  return { book, sheet };
}
async function fileFor(book, name = '청구서.xlsx') {
  const bytes = await book.xlsx.writeBuffer();
  return { name, size: bytes.byteLength, arrayBuffer: async () => bytes };
}

test('실제 XLSX 바이트를 읽어 7개 비용을 채우고 합계·GPU 취득가를 중복 가산하지 않음', async () => {
  const { book, sheet } = table([
    ['상면·전력·냉각', 18000000, '원/월'], ['네트워크', 1200000, '원/월'],
    ['운영·부가서비스', 2000000, '원/월'], ['종량·초과 요금', 640000, '원/월'],
    ['운영인건비', 2500000, '원/월'], ['소프트웨어·라이선스', 600000, '원/월'],
    ['유지보수·기술지원', 400000, '원/월'], ['월 운영비 합계', { formula: 'SUM(B2:B8)', result: 25340000 }, '원/월'],
    ['GPU 1장 취득가', 40000000, '원/장'],
  ], ['월 운영비 항목', '금액', '단위']);
  sheet.getCell('B2').numFmt = '#,##0';
  const result = await readCostInvoice(await fileFor(book));
  assert.equal(result.sheetName, '청구서');
  assert.equal(Object.keys(result.values).length, 7);
  assert.equal(monthlyCostTotal({ ...createCostDraft(), ...result.values }), 25340000);
  assert.deepEqual(result.warnings, []);
  assert.equal('purchasePrice' in result.values, false);
});

test('열 순서·띄어쓰기·원화 텍스트·0원을 처리하고 같은 분류의 행은 합산', () => {
  const { book } = table([
    ['₩ 1,000.15', '원', '상 면 비'], ['KRW 2,000.25', 'KRW', '전력비'],
    [0, '원/월', '냉각비'], ['0원', '원', '네트워크'],
  ], ['금액 (원)', '단위', '항목']);
  assert.deepEqual(parseCostInvoiceWorkbook(book).values, { facility: '3000.4', network: '0' });
});

test('수식은 저장된 계산 결과만 읽고 리치 텍스트 항목을 인식', () => {
  const { book } = table([[{ richText: [{ text: '네트' }, { text: '워크' }] }, { formula: '10+20', result: 30 }, '원']]);
  assert.equal(parseCostInvoiceWorkbook(book).values.network, '30');
});

test('표준 네임스페이스에 접두사가 있는 XLSX도 셀 값과 계산 결과를 그대로 읽음', async () => {
  const { book } = table([['네트워크', { formula: '10+20', result: 30 }, '원'], ['상면비', 100, '원']]);
  const file = await fileFor(book);
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  for (const entry of zip.file(/^xl\/(?:workbook|styles|sharedStrings|worksheets\/[^/]+)\.xml$/)) {
    const original = await entry.async('string');
    const xml = original.replace('xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"')
      .replace(/<(\/?)([A-Za-z][\w.-]*)(?=[\s/>])/g, '<$1x:$2');
    zip.file(entry.name, xml);
  }
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const result = await readCostInvoice({ name: 'prefixed.xlsx', size: bytes.byteLength, arrayBuffer: async () => bytes });
  assert.deepEqual(result.values, { network: '30', facility: '100' });
});

test('저장된 0원 수식 결과는 빈칸으로 바꾸지 않음', async () => {
  const { book } = table([['네트워크', { formula: '0+0', result: 0 }, '원']]);
  const result = await readCostInvoice(await fileFor(book));
  assert.equal(result.values.network, '0');
});

test('읽을 수 없는 금액은 일부 합계로 적용하지 않고 파일 전체를 거절', () => {
  for (const value of [null, '', -1, '-1', '(100)', '1,23', '1e3', 'abc', true, new Date(), { formula: '1+1' }, { error: '#REF!' }]) {
    const { book } = table([['상면비', 100, '원'], ['네트워크', value, '원']]);
    assert.throws(() => parseCostInvoiceWorkbook(book), /3행: 금액을 확인/);
  }
});

test('달러·천원 등 다른 통화·단위는 원화로 추정하지 않음', () => {
  for (const [value, unit, format] of [['$100', '원', 'General'], [100, 'USD', 'General'], [100, '천원', 'General'], [100, '', '$#,##0']]) {
    const { book, sheet } = table([['네트워크', value, unit]]);
    sheet.getCell('B2').numFmt = format;
    assert.throws(() => parseCostInvoiceWorkbook(book), /금액을 확인/);
  }
});

test('미확인 분류·부가세·일회성 비용은 경고로 남기고 합계·소계는 제외', () => {
  const { book } = table([
    ['네트워크', 100, '원'], ['네트워크 소계', 100, '원'], ['부가세', 10, '원'],
    ['설치비 NRC', 200, '원'], ['기타 비용', 50, '원'], ['총계', 460, '원'],
  ]);
  const result = parseCostInvoiceWorkbook(book);
  assert.deepEqual(result.values, { network: '100' });
  assert.equal(result.warnings.length, 3);
});

test('원화 금액 열이 두 개거나 비용 표가 여러 개면 선택을 추측하지 않음', () => {
  const ambiguous = table([['네트워크', 100, 110]], ['항목', '공급가액', '금액']);
  assert.throws(() => parseCostInvoiceWorkbook(ambiguous.book), /금액 열이 여러 개/);
  const { book } = table([['네트워크', 100, '원']]);
  const second = book.addWorksheet('다른 월');
  second.addRows([['항목', '금액'], ['네트워크', 200]]);
  assert.throws(() => parseCostInvoiceWorkbook(book), /비용 표가 여러 개/);
  second.state = 'hidden';
  assert.deepEqual(parseCostInvoiceWorkbook(book).values, { network: '100' });
});

test('금액 셀 병합은 한 번만 합산', () => {
  const { book, sheet } = table([['네트워크', 100, '원'], ['네트워크', null, '원']]);
  sheet.mergeCells('B2:B3');
  assert.deepEqual(parseCostInvoiceWorkbook(book).values, { network: '100' });
});

test('파일 형식·크기·손상·항목 없음·범위 초과를 구분', async () => {
  await assert.rejects(readCostInvoice({ name: 'wrong.xls', size: 10 }), /xlsx 엑셀/);
  await assert.rejects(readCostInvoice({ name: 'empty.xlsx', size: 0 }), /5MB 이하/);
  await assert.rejects(readCostInvoice({ name: 'big.xlsx', size: MAX_INVOICE_BYTES + 1 }), /5MB 이하/);
  await assert.rejects(readCostInvoice({ name: 'broken.xlsx', size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]) }), /읽지 못했어요/);
  const { book } = table([['모르는 항목', 100, '원']]);
  assert.throws(() => parseCostInvoiceWorkbook(book), /비용 항목을 찾지 못/);
  const tooLarge = table([['네트워크', Number.MAX_SAFE_INTEGER, '원']]);
  assert.throws(() => parseCostInvoiceWorkbook(tooLarge.book), /금액을 확인/);
});
