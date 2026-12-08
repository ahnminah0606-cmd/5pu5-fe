import { useEffect, useSyncExternalStore } from 'react';
import { favoriteOfferingKey, favoriteOfferingsStorageKey } from '../utils/favoriteOfferings.js';
import { createFavoriteApi } from '../services/favoriteApi.js';
import { createFavoriteStore } from '../services/favoriteStore.js';
import { authEnabled, authSession } from '../services/authSession.js';
import { getPublicSettings } from '../services/publicSettings.js';
const settings = getPublicSettings();
// 데모 상품 ID는 실제 계정으로 옮기지 않는다. 실제 가격·공통 인증 모드에서 서버 저장을 사용한다.
const store = createFavoriteStore({ auth: authSession, enabled: authEnabled && settings.priceDataMode === 'api',
  api: createFavoriteApi({ baseUrl: settings.authApiBaseUrl, getAccessToken: authSession.getAccessToken, onUnauthorized: authSession.invalidate, renewAccessToken: authSession.renew }) });
export default function useFavoriteOfferings() {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => {
    store.start();
    const sync = event => { if (event.storageArea === localStorage && (event.key === favoriteOfferingsStorageKey || event.key === null)) store.storageChanged(); };
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('storage', sync); store.stop(); };
  }, []);
  return { ...state, orderScope: state.storageMode === 'server' ? `account:${authSession.getSnapshot().user?.user_id}` : 'browser', retry: store.refresh, toggleFavorite: store.toggleFavorite, setFavorite: store.setFavorite,
    blocked: state.busy || ['loading', 'syncing'].includes(state.status),
    isFavorite: item => state.favorites.some(value => favoriteOfferingKey(value) === favoriteOfferingKey(item)) };
}
