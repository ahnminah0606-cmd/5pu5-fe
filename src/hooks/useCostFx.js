import { useEffect, useRef, useState } from 'react';
import { fetchUsdKrw } from '../services/fxApi.js';
import { getPublicSettings } from '../services/publicSettings.js';
const settings = getPublicSettings();
export default function useCostFx(active) {
  const request = useRef(null), [state, setState] = useState({status:'idle',data:null});
  useEffect(() => {
    if (!active || !settings.costApiEnabled) return;
    let current = true;
    // 탭 왕복과 StrictMode 재실행도 같은 요청을 사용한다. 늦은 응답은 열린 화면에서만 반영한다.
    request.current ??= fetchUsdKrw({baseUrl:settings.costApiBaseUrl});
    setState(previous => previous.status === 'idle' ? {status:'loading',data:null} : previous);
    request.current.then(data => {if(current)setState({status:'success',data});}, () => {if(current)setState({status:'error',data:null});});
    return () => {current = false;};
  },[active]);
  return state;
}
