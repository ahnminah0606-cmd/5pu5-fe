// 2026-12-08 | 화면 구역이 채팅에 자기 상태·동작을 알리는 React 연결. 등록만 하고 화면 모양은 바꾸지 않는다.
import { createContext, createElement, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';

const WorkspaceBridgeContext = createContext(null);

export function WorkspaceBridgeProvider({ registry, children }) {
  return createElement(WorkspaceBridgeContext.Provider, { value: registry }, children);
}

export function useWorkspaceRegistry() {
  return useContext(WorkspaceBridgeContext);
}

// source: { base?: true, order?, read(base) => 부분 상태|null, handlers?: { [동작 type]: async fn } }
// 매 렌더의 최신 함수를 ref에 두어 등록을 다시 하지 않고도 지금 상태를 읽는다.
export function useWorkspaceSource(id, source) {
  const registry = useWorkspaceRegistry();
  const ref = useRef(source);
  useLayoutEffect(() => { ref.current = source; });
  useEffect(() => registry?.register(id, ref), [registry, id]);
}

// 마지막 화면 동작 실행 상태({ requestId, status, steps, error })를 구독한다. 표시 방법은 화면에서 정한다.
export function useWorkspaceRun() {
  const registry = useWorkspaceRegistry();
  return useSyncExternalStore(registry?.subscribe || (() => () => {}), () => registry?.getRun() ?? null, () => null);
}
