import { comparisonCompanies, comparisonCompanyKey, comparisonContractColor } from './providerComparison.js';
import { historySeries } from './historySeries.js';
export function providerHistoryQuery(target,query){
 const {offering_id,provider,gpu_model,include_unknown_stock,...filters}=query;
 if(!target.providerId)throw new Error('사업자 ID를 확인할 수 없어요.');
 return {...filters,provider:target.providerId,gpu_model:target.model};
}
export async function loadProviderHistories(targets,query,request,signal){
 return Promise.all(comparisonCompanies(targets).map(async target=>{
  try {const data=await request(providerHistoryQuery(target,query),{signal});return {...target,status:'success',data};}
  catch(error){if(signal?.aborted)throw error;return {...target,status:'error',message:error.message};}
 }));
}
export function providerHistorySeries(targets,results,colors){
 return comparisonCompanies(targets).flatMap(target=>{
  const result=results.find(r=>comparisonCompanyKey(r)===comparisonCompanyKey(target));
  if(result?.status!=='success')return [];
  const baseColor=colors[comparisonCompanyKey(target)];
  const kinds=[{key:'ON_DEMAND',label:'On-Demand'},{key:'SPOT',label:'Spot'},{key:'RESERVATION',label:'Reserved'}];
  return historySeries(kinds,result.data.rows).filter(line=>line.rows.length).map(line=>{const color=comparisonContractColor(baseColor,line.key);return {...line,
   id:`provider:${comparisonCompanyKey(target)}:${line.id}`,label:`${target.providerName} · ${line.label}`,color,favorite:true,
   snapshotDate:result.data.snapshotDate,offer:{...target,color,id:`provider:${comparisonCompanyKey(target)}:${line.id}`,aggregate:'provider',productName:'사업자 가격 중앙값',billingType:{ON_DEMAND:'on_demand',SPOT:'spot',RESERVATION:'reserved'}[line.key],contractMonths:line.rows[0].reservation_months??null}
  };});
 });
}
