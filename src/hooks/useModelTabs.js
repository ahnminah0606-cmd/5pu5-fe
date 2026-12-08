import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { authSession } from '../services/authSession.js';
import { createAuthApi } from '../services/authApi.js';
import { getPublicSettings } from '../services/publicSettings.js';
import { createModelTabPreferences } from '../services/modelTabPreferences.js';
import { GPU_MODELS } from '../utils/gpuModels.js';
import { MODEL_TABS_KEY, readModelTabs } from '../utils/modelTabs.js';

const api = createAuthApi({ baseUrl: getPublicSettings().authApiBaseUrl });

function browserTabs() {
  try { return readModelTabs(localStorage.getItem(MODEL_TABS_KEY), GPU_MODELS); }
  catch { return readModelTabs(null, GPU_MODELS); }
}

export function useModelTabs(session) {
  const userId = session.status === 'signed-in' ? session.user.user_id : null;
  const revision = session.revision;
  const store = useMemo(() => {
    const sameSession = () => authSession.getSnapshot().revision === revision && authSession.getSnapshot().user?.user_id === userId;
    async function request(tabs, signal) {
      function send(token) {
        signal.throwIfAborted();
        if (!token || !sameSession()) throw new Error('로그인 세션이 변경됐어요.');
        return tabs === undefined ? api.getGpuTabs(token, signal) : api.saveGpuTabs(tabs, token, signal);
      }
      let token = authSession.getAccessToken();
      try { return await send(token); }
      catch (error) {
        if (error.status !== 401 || !sameSession() || signal.aborted) throw error;
        const fresh = await authSession.renew(token);
        if (fresh && fresh !== token && sameSession()) {
          token = fresh;
          try { return await send(token); }
          catch (retryError) { if (retryError.status !== 401) throw retryError; }
        }
        if (!signal.aborted && sameSession()) authSession.invalidate(token);
        throw error;
      }
    }
    return createModelTabPreferences({
      browserTabs: browserTabs(),
      read: userId ? signal => request(undefined, signal) : null,
      write: request,
      saveBrowser(tabs) {
        try { localStorage.setItem(MODEL_TABS_KEY, JSON.stringify(tabs)); } catch { /* 저장 제한 */ }
      },
    });
  }, [userId, revision]);
  useEffect(() => { void store.load(); return () => store.dispose(); }, [store]);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...snapshot, change: store.change, retry: store.retry };
}
