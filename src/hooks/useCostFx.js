import { useEffect, useRef, useState } from 'react';
import { createRetryableRequest } from '../utils/retryableRequest.js';
import { fetchUsdKrw } from '../services/fxApi.js';
import { getPublicSettings } from '../services/publicSettings.js';
const settings = getPublicSettings();
export default function useCostFx(active) {
  const request = useRef(null), [state, setState] = useState({status:'idle',data:null});
  const [attempt,setAttempt] = useState(0);
  useEffect(() => {
    if (!active || !settings.costApiEnabled) return;
    let current = true;
    // 탭 왕복과 StrictMode 재실행도 같은 요청을 사용한다. 늦은 응답은 열린 화면에서만 반영한다.
    request.current ??= createRetryableRequest(() => fetchUsdKrw({baseUrl:settings.costApiBaseUrl}));
    setState({status:'loading',data:null});
    request.current.read().then(data => {if(current)setState({status:'success',data});}, () => { if(current)setState({status:'error',data:null}); });
    return () => {current = false;};
  },[active,attempt]);
  return { ...state,retry:() => { request.current?.reset();setAttempt(value => value + 1); } };
}
