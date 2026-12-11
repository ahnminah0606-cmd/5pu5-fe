import { providerRegionLabel } from '../utils/regionLabel.js';
import { distributionPrices, priceDistribution } from '../utils/priceDistribution.js';

const labels = { on_demand:'On-Demand', spot:'Spot', reserved:'Reserved', custom:'Custom' };
const historyTypes = { on_demand:'ON_DEMAND', spot:'SPOT', reserved:'RESERVATION' };

// Only use contributors returned with this historical aggregate, never today's list.
function historyProviderNames(row) {
  if (!Array.isArray(row.providers) || row.providers.length !== row.provider_count
    || row.providers.some(provider => typeof provider?.name !== 'string' || !provider.name.trim())) return '사업자명 미제공';
  return row.providers.length ? row.providers.map(provider => provider.name).join('\n') : '없음';
}

// Plain data workbook: header row, sortable numbers, no cover, charts or merged cells.
export async function createMarketReport({ model, groups, mode, query = {}, hideUnknown = false,
  currency = 'USD', factor = 1, periodMonths = 3, cadence, currentProviders = [], now = new Date() }) {
  if (!groups.length || !['demo','api'].includes(mode) || !['USD','KRW'].includes(currency)
    || (currency === 'USD' ? factor !== 1 : factor !== null)) throw new Error('엑셀 조건을 확인해 주세요.');
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  book.creator='5PUS'; book.created=now;
  const missingKrw=currency==='KRW';
  const price=value=>!missingKrw && Number.isFinite(value)?value:null;
  const monthsFor=(type,months)=>type==='reserved'?months??null:null;
  const summary=[],history=[],distribution=[];
  const lastDate=groups.flatMap(group=>group.history.rows||[]).map(row=>row.date).sort().at(-1);
  const cutoff=lastDate?new Date(`${lastDate}T00:00:00Z`):null;
  if(cutoff)cutoff.setUTCMonth(cutoff.getUTCMonth()-periodMonths);

  for(const group of groups){
    const {type,months,summary:stats,providers,history:observations}=group;
    const filter={...query,billing_type:type,contract_months:months};
    const prices=distributionPrices(providers,filter,{demo:mode==='demo'});
    summary.push([model,labels[type],monthsFor(type,months),currency,
      price(stats.min),price(stats.p25),price(stats.median),price(stats.p75),price(stats.max),
      missingKrw?null:stats.sample_count??null,missingKrw?null:stats.provider_count??null,
      missingKrw?'원화 미제공':stats.sample_count===0?'현재 표본 없음 (표본 0개)':stats.median==null?'가격 미제공':null]);
    if(missingKrw)continue;
    for(const row of observations.rows||[]){
      if(row.billing_type!==historyTypes[type] || (type==='reserved' && months!=null && row.reservation_months!==months)
        || (mode==='demo' && cutoff && Date.parse(row.date)<cutoff.getTime()))continue;
      history.push([model,new Date(`${row.date}T00:00:00Z`),labels[type],monthsFor(type,row.reservation_months),currency,
        price(row.min_price),price(row.median_price),price(row.max_price),row.offering_count??null,row.provider_count??null,historyProviderNames(row)]);
    }
    const bins=priceDistribution(prices);
    bins.forEach((bin,index)=>distribution.push([model,labels[type],monthsFor(type,months),currency,
      bin.lower,bin.upper,index===bins.length-1?'포함':'미포함',bin.count,prices.length?bin.count/prices.length:null]));
  }
  history.sort((a,b)=>a[1]-b[1] || a[2].localeCompare(b[2]) || (a[3]??0)-(b[3]??0));

  function table(name,headers,rows,widths,formats={}){
    const sheet=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1,showGridLines:true}]});
    sheet.columns=headers.map((header,index)=>({header,width:widths[index]??16}));
    sheet.addRows(rows);
    sheet.getRow(1).height=28;
    sheet.getRow(1).eachCell(cell=>{
      cell.font={name:'Arial',size:11,bold:true,color:{argb:'FF17191E'}};
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF0F2F5'}};
      cell.alignment={vertical:'middle',wrapText:true};
      cell.border={bottom:{style:'thin',color:{argb:'FFD8DDE5'}}};
    });
    rows.forEach((values,index)=>{
      const row=sheet.getRow(index+2);row.height=23;
      values.forEach((value,col)=>{
        const cell=row.getCell(col+1);
        cell.font={name:'Arial',size:11,color:{argb:'FF17191E'}};
        cell.alignment={vertical:'middle',horizontal:typeof value==='number'?'right':'left',indent:1};
      });
    });
    for(const [column,format] of Object.entries(formats))sheet.getColumn(Number(column)).numFmt=format;
    sheet.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,rows.length+1),column:headers.length}};
    return sheet;
  }
  const amount='#,##0.00'; // Formatting only; underlying numeric precision is retained.
  const availability={in_stock:'재고 있음',out_of_stock:'품절',preorder:'예약 판매',waitlist:'대기',unknown:'미확인'};
  const priceStatuses={valid:'확정 가격',VALID:'확정 가격',confirmed:'확정 가격',starting:'시작 가격',range:'범위 가격',quote:'견적 문의'};
  const numeric=value=>Number.isFinite(value)?value:null;
  const configurations=currentProviders.flatMap(provider=>(provider.configurations||[]).map(item=>{
    const checkedAt=item.fetched_at||provider.checkedAt;
    return [provider.name,model,typeof item.name === 'string' && item.name.trim() ? item.name : model,item.gpu_count??null,numeric(item.memory_gb_per_gpu),numeric(item.vcpu),numeric(item.ram_gb),
      labels[item.billing_type]||item.billing_type,item.contract_months??null,
      numeric(item.normalized_price_usd_per_gpu_hour),numeric(item.node_price_usd_per_hour),
      availability[item.availability]||'미확인',priceStatuses[item.price_status]||item.price_status||'상태 미제공',
      checkedAt&&Number.isFinite(Date.parse(checkedAt))?new Date(checkedAt):null];
  }));
  const productsSheet=table('상품 구성',['사업자명','GPU 모델','상품명','GPU 수량 (장)','메모리/GPU (GB)','CPU (vCPU)','RAM (GB)','계약 유형','약정 (개월)',
    '단가 (USD/GPU/시간)','전체 가격 (USD/시간)','재고','가격 상태','마지막 확인 (UTC)'],configurations,
    [25,21,38,16,20,15,15,18,15,25,25,17,20,25],{4:'#,##0',5:'#,##0.##',6:'#,##0.##',7:'#,##0.##',9:'#,##0',10:amount,11:amount,14:'yyyy-mm-dd hh:mm:ss'});
  productsSheet.views=[{state:'frozen',ySplit:1,xSplit:1,showGridLines:true}];
  table('요약',['GPU 모델','계약 유형','약정 (개월)','통화','최저가','25% 가격','중앙값','75% 가격','최고가','표본 상품','사업자','비고'],summary,
    [21,18,14,10,15,15,15,15,15,19,14,30],{5:amount,6:amount,7:amount,8:amount,9:amount,10:'#,##0',11:'#,##0'});
  const historySheet=table('추이',['GPU 모델',`관측일 (${cadence.timeZone||cadence.dateLabel})`,'계약 유형','약정 (개월)','통화','최저가','중앙값','최고가','상품 수','사업자 수','사업자명'],history,
    [21,24,18,14,10,15,15,15,14,14,42],{2:'yyyy-mm-dd',6:amount,7:amount,8:amount,9:'#,##0',10:'#,##0'});
  historySheet.getColumn(11).alignment={vertical:'middle',wrapText:true};
  history.forEach((values,index)=>{
    const lines=values[10].split('\n').reduce((sum,name)=>sum+Math.max(1,Math.ceil(name.length/30)),0);
    historySheet.getRow(index+2).height=Math.max(23,lines*16+8);
  });
  table('가격대 분포',['GPU 모델','계약 유형','약정 (개월)','통화','하한 (이상)','상한','상한 포함 여부','상품 수','비중'],distribution,
    [21,18,14,10,15,15,18,14,14],{5:amount,6:amount,8:'#,##0',9:'0.0%'});
  const basis=table('조회 조건',['항목','값'],[
    ['데이터 구분',mode==='demo'?'예시 데이터 · 실제 시장 데이터가 아닙니다':'가격 API 응답'],
    ['GPU 모델',model],['통화',currency],['가격 단위','GPU 1장 / 1시간'],
    ['계약 탭',query.billing_type||'all'],['약정 (개월)',query.contract_months??'전체'],
    ['사업자 국가',providerRegionLabel(query.region)],['사업자',query.provider||'all'],['재고 미확인 숨기기',hideUnknown?'켜짐':'꺼짐'],
    ['가격 최솟값 (USD)',query.price_min??null],['가격 최댓값 (USD)',query.price_max??null],
    ['GPU 수량 최솟값',query.gpu_count_min??null],['GPU 수량 최댓값',query.gpu_count_max??null],
    ['메모리 최솟값 (GB/GPU)',query.memory_gb_min??null],['메모리 최댓값 (GB/GPU)',query.memory_gb_max??null],
    ['추이 기간 (개월)',periodMonths],['관측 간격',cadence.label],['날짜 기준',cadence.dateLabel],
    ['원화 제공',missingKrw?'미제공 · 수집 원화 응답이 없어 가격을 비워 둡니다. 환율로 대체하지 않습니다.':'해당 없음'],
    ['빈칸 기준','빈 가격은 미제공이며 0원이 아닙니다. 약정 빈칸은 해당 없음 또는 기간 미확인, 필터 빈칸은 제한 없음입니다.'],
    ['요약 기준','통계·표본 상품·사업자 수 모두 같은 서버 요약 응답 기준입니다. 표본 수 미제공은 빈칸으로 두며 현재 상품 목록 건수로 대체하지 않습니다.'],
    ['분포 기준','중복을 제외한 확정 가격 구성. 재고 숨김은 목록·분포에 적용되며 시장 요약·추이에는 적용되지 않습니다.'],
    ['출처','5PUS 가격 요약·시장 추이·상품 목록 응답. 상품 구성 시트에는 현재 조회된 사업자명과 개별 상품 구성을 포함합니다.'],
    ['수집 기준일',groups.map(group=>group.history.snapshotDate).filter(Boolean).sort().at(-1)||null],
    ['파일 생성 시각 (UTC)',now.toISOString()],
    ['현재 조회 사업자 (곳)',currentProviders.length],['내보낸 상품 구성 (개)',configurations.length],
    ['추이 사업자명','각 관측일·계약 조건의 providers 응답 기준. 이름 목록이 없거나 개수와 맞지 않으면 사업자명 미제공이며 현재 목록으로 대체하지 않습니다.'],
    ['상품 구성 가격 단위','원본 USD / GPU 1장 / 1시간. 전체 가격은 상품 전체 / 1시간이며 재계산하지 않습니다.'],
  ],[29,98]);
  basis.getColumn(2).alignment={vertical:'middle',wrapText:true};
  basis.eachRow((row,index)=>{if(index>1)row.height=32;});
  return book.xlsx.writeBuffer();
}

export async function downloadMarketReport(options){
  const bytes=await createMarketReport(options);
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const link=document.createElement('a');link.href=url;
  link.download=`5PUS_가격데이터_${options.model.replace(/\s+/g,'_')}_${options.currency}_${options.mode==='demo'?'예시_':''}${new Date().toISOString().slice(0,10)}.xlsx`;
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
