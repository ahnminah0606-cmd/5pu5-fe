import { useMemo } from 'react';
import { createCostApi } from '../services/costApi.js';
import { authSession } from '../services/authSession.js';
import useAuthSession from './useAuthSession.js';
export const costApiEnabled = import.meta.env.VITE_COST_API_ENABLED === 'true';
export default function useCostSession() {
  const session = useAuthSession();
  const api = useMemo(() => createCostApi({ baseUrl: import.meta.env.VITE_COST_API_BASE_URL || '/api/v1',
    getAccessToken: authSession.getAccessToken, onUnauthorized: authSession.invalidate }), []);
  return { ...session, api };
}
