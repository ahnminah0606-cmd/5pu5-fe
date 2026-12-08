// 조회 실패 중에도 화면 편집은 허용한다. 계정 조회가 성공한 뒤 변경분만 합쳐 저장한다.
export function createModelTabPreferences({ browserTabs, read, write, saveBrowser }) {
  let state = { tabs: browserTabs, status: read ? 'loading' : 'ready' };
  const listeners = new Set();
  let controller = null;
  let acknowledged = null;
  let writing = false;
  let pendingEdits = [];
  let disposed = false;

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
    disposed = false;
    if (!read) return;
    controller?.abort();
    const active = controller = new AbortController();
    acknowledged = null;
    writing = false;
    publish(state.tabs, 'loading');
    try {
      const { saved, gpu_models: tabs } = await read(active.signal);
      if (active !== controller) return;
      acknowledged = saved ? JSON.stringify(tabs) : '';
      const merged = pendingEdits.reduce(replayEdit, saved ? tabs : browserTabs);
      pendingEdits = [];
      publish(merged, 'ready');
      if (!saved || JSON.stringify(merged) !== acknowledged) await flush();
    } catch {
      if (active === controller) publish(state.tabs, 'load-error');
    }
  }

  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    getSnapshot: () => state,
    load,
    change(tabs) {
      if (disposed || JSON.stringify(tabs) === JSON.stringify(state.tabs)) return;
      if (read && acknowledged === null) {
        pendingEdits.push(tabEdit(state.tabs, tabs));
        publish(tabs, state.status);
        return;
      }
      publish(tabs, read ? 'saving' : 'ready');
      if (read) void flush();
      else saveBrowser(tabs);
    },
    retry() { return state.status === 'save-error' ? flush() : load(); },
    dispose() {
      disposed = true;
      pendingEdits = [];
      const active = controller;
      controller = null;
      active?.abort();
    },
  };
}

// Unknown server-only tabs survive; only explicit removals/additions/reorders are replayed.
function tabEdit(before, after) {
  const commonBefore = before.filter(model => after.includes(model));
  const commonAfter = after.filter(model => before.includes(model));
  return { removed: before.filter(model => !after.includes(model)),
    added: after.filter(model => !before.includes(model)),
    order: JSON.stringify(commonBefore) === JSON.stringify(commonAfter) ? null : after };
}
function replayEdit(tabs, edit) {
  let next = tabs.filter(model => !edit.removed.includes(model));
  next = [...next, ...edit.added.filter(model => !next.includes(model))];
  if (edit.order) {
    const ordered = edit.order.filter(model => next.includes(model));
    let index = 0;
    next = next.map(model => ordered.includes(model) ? ordered[index++] : model);
  }
  return next;
}
