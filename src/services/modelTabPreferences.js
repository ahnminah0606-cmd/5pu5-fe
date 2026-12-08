// 한 로그인 세션에서 읽기가 끝난 뒤에만 쓰고, 변경이 겹치면 가장 최근 목록까지 순서대로 저장한다.
export function createModelTabPreferences({ browserTabs, read, write, saveBrowser }) {
  let state = { tabs: browserTabs, status: read ? 'loading' : 'ready' };
  const listeners = new Set();
  let controller = null;
  let acknowledged = null;
  let writing = false;

  function publish(tabs, status) {
    state = { tabs, status };
    listeners.forEach(notify => notify());
  }

  async function flush() {
    if (writing || !controller || acknowledged === null) return;
    const active = controller;
    writing = true;
    try {
      while (JSON.stringify(state.tabs) !== acknowledged) {
        const tabs = state.tabs;
        publish(tabs, 'saving');
        await write(tabs, active.signal);
        if (active !== controller) return;
        acknowledged = JSON.stringify(tabs);
      }
      publish(state.tabs, 'ready');
    } catch {
      if (active === controller) publish(state.tabs, 'save-error');
    } finally {
      if (active === controller) writing = false;
    }
  }

  async function load() {
    if (!read) return;
    controller?.abort();
    const active = controller = new AbortController();
    acknowledged = null;
    writing = false;
    publish(browserTabs, 'loading');
    try {
      const { saved, gpu_models: tabs } = await read(active.signal);
      if (active !== controller) return;
      acknowledged = saved ? JSON.stringify(tabs) : '';
      publish(saved ? tabs : browserTabs, 'ready');
      if (!saved) await flush();
    } catch {
      if (active === controller) publish(browserTabs, 'load-error');
    }
  }

  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    getSnapshot: () => state,
    load,
    change(tabs) {
      if (read && acknowledged === null) return;
      if (JSON.stringify(tabs) === JSON.stringify(state.tabs)) return;
      publish(tabs, read ? 'saving' : 'ready');
      if (read) void flush();
      else saveBrowser(tabs);
    },
    retry() { return state.status === 'save-error' ? flush() : load(); },
    dispose() {
      const active = controller;
      controller = null;
      active?.abort();
    },
  };
}
