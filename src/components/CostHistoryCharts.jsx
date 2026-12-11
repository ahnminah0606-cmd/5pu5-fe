import { useState } from 'react';
import { costAmount } from '../utils/costFormat.js';
const resultFields = [['result.cost_per_gpu_hour_krw','시간당 원가','원 / 장·시간'],['result.recommended_price_krw','최저 판매가 (목표 이익률 유지)','원 / 장·시간'],['selected_price_krw','선택 판매가','원 / 장·시간']];
const expenseFields = [['result.monthly_total_cost_krw','월 총원가'],['result.monthly_opex_krw','월 운영비 합계'],['result.monthly_depreciation_krw','월 감가상각비'],...Object.entries({facility_krw:'상면·전력·냉각',network_krw:'네트워크',operations_krw:'운영·부가서비스',usage_krw:'종량·초과 요금',labor_krw:'운영인건비',software_license_krw:'소프트웨어·라이선스',maintenance_support_krw:'유지보수·기술지원'}).map(([key,label])=>[`input.monthly_opex.${key}`,label])].map(([key,label])=>[key,label,'원 / 월']);
const operationFields = [['gpu_count','GPU 수량','장'],['unit_price_krw','GPU 1장 취득가','원'],['useful_life_months','내용연수','개월'],['billing_hours','월 시간','시간'],['availability_rate','서비스 가용률','%'],['paid_utilization_rate','유상가동률','%'],['target_margin_rate','목표 매출총이익률','%'],['fx_krw_per_usd','환율','원 / USD']].map(([key,label,unit])=>[`input.${key}`,label,unit]);
export const recordDay = value => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date(value));
function read(record,key,unit){const value=key.split('.').reduce((v,k)=>v?.[k],record);return typeof value==='number'&&Number.isFinite(value)?value*(unit==='%'?100:1):null;}
function Chart({records,field,selected,onSelect,primary}){
 const [key,label,unit]=field, values=records.map(r=>read(r,key,unit)), valid=values.filter(v=>v!==null);
 const chosen=records.find(r=>r.calculation_id===selected)||records.at(-1), value=chosen?read(chosen,key,unit):null;
 const low=valid.length?Math.min(...valid):0, high=valid.length?Math.max(...valid):1, pad=Math.max((high-low)*.18,Math.abs(high)*.05,1), bottom=Math.max(0,low-pad), top=high+pad;
 const dates=records.map(r=>Date.parse(r.created_at)), start=Math.min(...dates), end=Math.max(...dates);
 const width=primary?950:500, plotWidth=width-80;
 const x=i=>60+(end===start?.5:(dates[i]-start)/(end-start))*plotWidth,y=v=>25+(top-v)/(top-bottom)*165;
 let connected=false;const path=values.map((v,i)=>{if(v===null){connected=false;return '';}const part=`${connected?'L':'M'}${x(i)},${y(v)}`;connected=true;return part;}).join(' ');
 return <article className={`cost-trend-card${primary?' is-primary':''}`}><header><h3>{label}</h3><div><small>{selected?'선택':'최신'}</small> <strong>{costAmount(value)}</strong> <small>{unit}</small></div></header>{!valid.length?<p className="cost-card-note">이 항목을 입력한 기록이 없어요.</p>:<svg viewBox={`0 0 ${width} 225`} role="group" aria-label={`${label} 저장 기록 추이`}>
 {[top,(top+bottom)/2,bottom].map((v,i)=><g key={i}><line x1="60" x2={width-20} y1={25+i*82.5} y2={25+i*82.5} stroke="var(--theme-line)"/><text x="48" y={29+i*82.5} textAnchor="end">{costAmount(v)}</text></g>)}
 <path d={path} fill="none" stroke="#3165ff" strokeWidth="2"/>
 {values.map((v,i)=>v===null?null:<circle key={records[i].calculation_id} cx={x(i)} cy={y(v)} r={selected===records[i].calculation_id?7:5} fill="#3165ff" stroke="var(--theme-surface)" strokeWidth="2" tabIndex="0" role="button" aria-label={`${records[i].label} · ${label} ${costAmount(v)} ${unit}`} onClick={()=>onSelect(records[i].calculation_id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(records[i].calculation_id);}}}><title>{records[i].label} · {costAmount(v)} {unit}</title></circle>)}
 {[0,Math.floor((records.length-1)/2),records.length-1].filter((v,i,a)=>a.indexOf(v)===i).map(i=><text key={i} x={x(i)} y="217" textAnchor={i===0?'start':i===records.length-1?'end':'middle'}>{recordDay(records[i].created_at).slice(5).replace('-','/')}</text>)}
 </svg>}</article>;
}
export default function CostHistoryCharts({records,status,selected,onSelect,recordsOpen,onToggleRecords}){
 const [tab,setTab]=useState('result'),[model,setModel]=useState('all');
 const models=[...new Set(records.map(r=>r.input?.gpu_model).filter(Boolean))];
 const ordered=records.filter(r=>model==='all'||r.input?.gpu_model===model).sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
 const fields=tab==='result'?resultFields:tab==='expense'?expenseFields:operationFields;
 return <section className="cost-history-trends"><button type="button" className="cost-history-list-toggle cost-heading-button" aria-expanded={recordsOpen} onClick={onToggleRecords}>저장 기록</button><div className="cost-history-tabs" role="group" aria-label="기록 항목"><div>{[['result','결과'],['expense','비용'],['operation','운영 조건']].map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)}>{label}</button>)}</div><label>GPU 모델 <select value={model} onChange={e=>setModel(e.target.value)}><option value="all">전체 모델</option>{models.map(m=><option key={m}>{m}</option>)}</select></label></div>
 {status==='loading'?<p role="status">저장 기록의 추이를 불러오는 중…</p>:<div className="cost-history-charts">{fields.map((field,i)=><Chart key={field[0]} field={field} records={ordered} selected={selected} onSelect={onSelect} primary={i===0}/>)}</div>}
 </section>;
}
