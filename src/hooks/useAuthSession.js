import { useEffect, useSyncExternalStore } from 'react';
import { authEnabled, authSession } from '../services/authSession.js';
export default function useAuthSession() {
  const state = useSyncExternalStore(authSession.subscribe, authSession.getSnapshot, authSession.getSnapshot);
  useEffect(() => { if (authEnabled) authSession.start(); }, []);
  return { ...state, login: authSession.login, signup: authSession.signup, logout: authSession.logout,
    requireLogin: authSession.requireLogin, dismissLogin: authSession.dismissLogin, retry: authSession.retry };
}
