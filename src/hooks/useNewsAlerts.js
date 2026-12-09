// 2026-12-09 | 뉴스 키워드 알림 hook. 화면은 아직 없고, UI 담당자가 설정 화면과 종 알림에 붙여 쓴다.
// 사용법과 상태 값은 docs/news-keyword-alerts.md에 있다.
import { useEffect, useSyncExternalStore } from 'react';
import { createNewsAlertApi } from '../services/newsAlertApi.js';
import { createNewsAlertStore } from '../services/newsAlertStore.js';
import { authEnabled, authSession } from '../services/authSession.js';
import { getPublicSettings } from '../services/publicSettings.js';

let store = null;
// 런타임 설정을 읽은 뒤 처음 쓸 때 만든다. 실제 뉴스 API(api 모드)와 로그인이 켜진 배포에서만 BE를 부른다.
function newsAlertStore() {
  if (store) return store;
  const settings = getPublicSettings();
  store = createNewsAlertStore({
    auth: authSession,
    enabled: authEnabled && settings.newsDataMode === 'api',
    api: createNewsAlertApi({ baseUrl: settings.authApiBaseUrl, getAccessToken: authSession.getAccessToken,
      onUnauthorized: authSession.invalidate, renewAccessToken: authSession.renew }),
  });
  return store;
}

export default function useNewsAlerts() {
  const alerts = newsAlertStore();
  const state = useSyncExternalStore(alerts.subscribe, alerts.getSnapshot, alerts.getSnapshot);
  useEffect(() => alerts.start(), [alerts]);
  return {
    ...state,
    hasUnread: typeof state.unreadCount === 'number' && state.unreadCount > 0,
    refreshUnread: alerts.refreshUnread, loadSettings: alerts.loadSettings, saveSettings: alerts.saveSettings,
    addKeyword: alerts.addKeyword, removeKeyword: alerts.removeKeyword, setEnabled: alerts.setEnabled,
    loadNotifications: alerts.loadNotifications, loadMoreNotifications: alerts.loadMoreNotifications,
    markRead: alerts.markRead, markAllRead: alerts.markAllRead, clearErrors: alerts.clearErrors,
  };
}
