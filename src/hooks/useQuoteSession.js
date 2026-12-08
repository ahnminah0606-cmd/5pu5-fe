// 2026-12-04 | 견적 API는 원가와 같은 BE와 로그인을 쓴다. 원가 기록 목록도 같은 토큰으로 읽는다.
import { useMemo } from 'react';
import { createQuoteApi } from '../services/quoteApi.js';
import { createCostApi } from '../services/costApi.js';
import { authSession } from '../services/authSession.js';
import { getPublicSettings } from '../services/publicSettings.js';
import useAuthSession from './useAuthSession.js';
const settings = getPublicSettings();
export const quoteApiEnabled = settings.costApiEnabled;
export default function useQuoteSession() {
  const session = useAuthSession();
  const api = useMemo(() => createQuoteApi({ baseUrl: settings.costApiBaseUrl, getAccessToken: authSession.getAccessToken, onUnauthorized: authSession.invalidate, renewAccessToken: authSession.renew }), []);
  const costApi = useMemo(() => createCostApi({ baseUrl: settings.costApiBaseUrl, getAccessToken: authSession.getAccessToken, onUnauthorized: authSession.invalidate, renewAccessToken: authSession.renew }), []);
  return { ...session, api, costApi };
}
