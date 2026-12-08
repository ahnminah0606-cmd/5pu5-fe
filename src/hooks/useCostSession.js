import { useMemo } from 'react';
import { createCostApi } from '../services/costApi.js';
import { authSession } from '../services/authSession.js';
import useAuthSession from './useAuthSession.js';
import { getPublicSettings } from '../services/publicSettings.js';
const settings = getPublicSettings();
export const costApiEnabled = settings.costApiEnabled;
export default function useCostSession() {
  const session = useAuthSession();
  const api = useMemo(() => createCostApi({ baseUrl: settings.costApiBaseUrl,
    getAccessToken: authSession.getAccessToken, onUnauthorized: authSession.invalidate, renewAccessToken: authSession.renew }), []);
  return { ...session, api };
}
