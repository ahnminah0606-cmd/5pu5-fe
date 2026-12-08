import {useEffect,useState} from 'react';
import {getPriceData} from '../services/priceApi.js';
import {loadProviderHistories} from '../utils/providerHistory.js';
export default function useProviderHistory(targets,query,enabled,revision){
 const key=JSON.stringify({targets:targets.map(({model,providerId})=>({model,providerId})),query,revision});
 const [state,setState]=useState({key:'',status:'loading',results:[]});
 useEffect(()=>{
  if(!enabled)return;const controller=new AbortController();const captured=JSON.parse(key);
  loadProviderHistories(captured.targets,captured.query,(params,options)=>getPriceData('history',params,options),controller.signal)
   .then(results=>{if(!controller.signal.aborted)setState({key,status:'success',results});})
   .catch(()=>{if(!controller.signal.aborted)setState({key,status:'error',results:[]});});
  return ()=>controller.abort();
 },[key,enabled]);
 return enabled&&state.key===key?state:{status:'loading',results:[]};
}
