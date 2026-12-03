import test from 'node:test';
import assert from 'node:assert/strict';
import { centeredSectionScroll, sectionSnapTarget } from '../src/utils/sectionMagnet.js';

test('첫 가격 화면이 반쯤 보인 진입 구간도 아래 방향이면 끝까지 정렬한다', () => {
  assert.equal(sectionSnapTarget([2000, 2700], 1500, 1, 768), 2000);
  assert.equal(sectionSnapTarget([2000, 2700], 1000, 1, 768), null);
});
test('동일한 빈 구간에서 위로 돌아가려는 입력은 막지 않는다', () => {
  assert.equal(sectionSnapTarget([2000, 2700], 1500, -1, 768), null);
  assert.equal(sectionSnapTarget([2000, 2700], 1900, -1, 768), null);
});
test('자료 사이의 가까운 장면만 정렬하며 이미 도착한 위치는 재시작하지 않는다', () => {
  assert.equal(sectionSnapTarget([2000, 2700], 2500, 1, 768), 2700);
  assert.equal(sectionSnapTarget([2000, 2700], 2700.5, -1, 768), null);
  assert.equal(sectionSnapTarget([], 1500, 1, 768), null);
});

test('마스코트가 떠난 뒤 긴 빈 공간도 첫 자료로 연결하고 위 방향은 열어 둔다', () => {
  assert.equal(sectionSnapTarget([2325, 3185], 1250, 1, 930, true), 2325);
  assert.equal(sectionSnapTarget([2325, 3185], 1250, -1, 930, true), null);
});
test('작은 휠 입력을 지난 정지점으로 되돌리지 않는다', () => {
  assert.equal(sectionSnapTarget([2000, 2860], 2010, 1, 930), null);
  assert.equal(sectionSnapTarget([2000, 2860], 2850, -1, 930), null);
});
test('두 자료 화면 사이 중간 위치에서도 방향에 맞는 장면으로 정렬한다', () => {
  assert.equal(sectionSnapTarget([2325, 3185], 2735, 1, 930), 3185);
  assert.equal(sectionSnapTarget([2325, 3185], 2735, -1, 930), 2325);
  assert.equal(sectionSnapTarget([2325, 3185], 2355, 1, 930), 3185);
});
test('긴 모바일 자료 영역은 끝까지 읽을 수 있게 유지한다', () => {
  assert.equal(sectionSnapTarget([2000, 4000], 2200, 1, 768), null);
});

test('위로 복귀한 뒤 아래 입력과 자동 정렬의 지연 이벤트를 구분한다', async () => {
  const { createSectionMagnet } = await import('../src/utils/sectionMagnet.js');
  const names = ['window', 'document', 'matchMedia', 'innerHeight', 'setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'];
  const original = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const listeners = new Map(), timers = new Map(), frames = new Map();
  let serial = 0;
  const win = { scrollY: 1500,
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: type => listeners.delete(type),
    scrollTo: ({ top }) => { win.scrollY = top; listeners.get('scroll')?.(); },
  };
  const globals = { window: win, innerHeight: 930,
    document: { documentElement: { dataset: {} }, querySelector: selector => selector === '.gpu-navigation' ? { getBoundingClientRect: () => ({ height: 54 }) } : null },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    setTimeout: fn => { const id = ++serial; timers.set(id, fn); return id; },
    clearTimeout: id => timers.delete(id),
    requestAnimationFrame: fn => { const id = ++serial; frames.set(id, fn); return id; },
    cancelAnimationFrame: id => frames.delete(id),
  };
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  let dispose;
  const flushTimers = () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); };
  const tick = time => { const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(time)); };
  try {
    const sections = [2000, 2860].map(top => ({ querySelector: () => null, getBoundingClientRect: () => ({ top: top + 70 - win.scrollY }) }));
    dispose = createSectionMagnet({ hidden: false, querySelectorAll: () => sections });
    listeners.get('wheel')({ type: 'wheel', deltaY: -20 });
    win.scrollY = 1480; listeners.get('scroll')(); flushTimers();
    assert.equal(frames.size, 0);
    listeners.get('wheel')({ type: 'wheel', deltaY: 20 });
    // 브라우저의 이전 위쪽 관성 이벤트가 늦게 도착해도 새 아래 의도를 유지한다.
    win.scrollY = 1475; listeners.get('scroll')(); flushTimers(); tick(0); tick(380);
    assert.equal(win.scrollY, 2000);
    win.scrollY = 1999; listeners.get('scroll')(); flushTimers();
    assert.equal(frames.size, 0, '자동 정렬이 만든 지연 이벤트로 재정렬하지 않는다');
  } finally {
    dispose?.();
    for (const [name, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});

 test('가격 콘텐츠는 고정 헤더를 뺀 가용 화면의 중앙에서 멈추고 긴 콘텐츠는 위에서 읽는다', () => {
  assert.equal(centeredSectionScroll(1200, 600, 900, 54), 1023);
  assert.equal(centeredSectionScroll(1200, 1000, 900, 54), 1130);
  assert.equal(centeredSectionScroll(100, 600, 900, 54), 0);
});
