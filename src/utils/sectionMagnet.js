// 화면 상단 고정 내비게이션을 제외한 영역의 중앙에 콘텐츠를 맞춘다.
export function centeredSectionScroll(top, height, viewportHeight, header) {
  const available = viewportHeight - header;
  const inset = Math.max(16, (available - height) / 2);
  return Math.max(0, top - header - inset);
}

// # 2026-11-25 | 자료 장면 근처에서 손을 떼면 짧은 스프링으로 정렬한다.
// 소개 전환도 이 컨트롤러만 처리한다. 진행 방향 뒤의 정지점으로 되끌지 않는다.
export function sectionSnapTarget(targets, from, direction, viewportHeight, introExitReached = false) {
  const valid = targets.filter(Number.isFinite).sort((a, b) => a - b);
  const first = valid[0];
  // 위로 돌아가는 길은 열어 두고, 아래로 진입할 때는 반쯤 보이는 첫 자료까지 당긴다.
  if (direction < 0 && from < first) return null;
  const candidates = valid.filter(target => direction > 0 ? target > from + 1.5 : direction < 0 ? target < from - 1.5 : false);
  const target = candidates.sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0];
  // 한 화면 크기의 자료 장면 사이는 반경에 빈틈을 두지 않는다.
  // 출발점을 24px 벗어난 의도가 있으면 진행 방향의 다음 장면까지 연결한다.
  const lower = [...valid].reverse().find(point => point <= from);
  const upper = valid.find(point => point >= from);
  const betweenScenes = Number.isFinite(lower) && Number.isFinite(upper)
    && upper - lower <= viewportHeight * 1.35;
  if (betweenScenes) {
    if (direction > 0 && from - lower >= 24) return upper;
    if (direction < 0 && upper - from >= 24) return lower;
    return null;
  }
  const radius = direction > 0 && from < first && target === first
    ? viewportHeight * (introExitReached ? 1.5 : .9) : Math.min(360, viewportHeight * .48);
  return Number.isFinite(target) && Math.abs(target - from) >= 1.5
    && Math.abs(target - from) <= radius ? target : null;
}

export function createSectionMagnet(workspace) {
  if (!workspace) return;
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  root.dataset.sectionMagnet = 'active';
  let timer = 0, frame = 0, disposed = false;
  let lastScroll = window.scrollY, scrollDirection = 0, trackPointer = false;
  const cancel = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    timer = frame = 0;
  };
  function settle() {
    timer = 0;
    if (disposed || reduced.matches || workspace.hidden) return;
    const header = document.querySelector('.gpu-navigation')?.getBoundingClientRect().height || 54;
    const offset = header + 16;
    const targets = [...workspace.querySelectorAll('.gpu-content-section')].flatMap(section => {
      const detail = section.querySelector('.provider-ranking.has-detail');
      if (detail && detail.getBoundingClientRect().height > innerHeight - header - 24) return [];
      const element = detail || section;
      if (section.id === 'price-history' && innerWidth > 760) {
        const boxes = [...section.children].map(child => child.getBoundingClientRect()).filter(box => box.width > 0 && box.height > 0);
        if (boxes.length) {
          const top = Math.min(...boxes.map(box => box.top));
          const bottom = Math.max(...boxes.map(box => box.bottom));
          return [centeredSectionScroll(window.scrollY + top, bottom - top, innerHeight, header)];
        }
      }
      return [window.scrollY + element.getBoundingClientRect().top - offset];
    });
    const from = window.scrollY;
    const intro = document.querySelector('.data-story-intro:not([hidden])');
    const stage = intro?.querySelector('.data-story-stage');
    const span = intro && stage ? intro.offsetHeight - stage.clientHeight : 0;
    const introExitReached = span > 0 && (header - intro.getBoundingClientRect().top) / span >= .84;
    const target = sectionSnapTarget(targets, from, scrollDirection, innerHeight, introExitReached);
    if (target === null) return;
    let started;
    function step(now) {
      if (disposed || reduced.matches) { cancel(); return; }
      started ??= now;
      const t = Math.min(1, (now - started) / 380);
      const eased = 1 - Math.pow(1 - t, 4);
      window.scrollTo({ top: t === 1 ? target : from + (target - from) * eased, behavior: 'instant' });
      if (t < 1) frame = requestAnimationFrame(step);
      else { frame = 0; lastScroll = window.scrollY; scrollDirection = 0; trackPointer = false; }
    }
    frame = requestAnimationFrame(step);
  }
  function schedule() {
    const position = window.scrollY;
    // 자동 정렬·브라우저의 지연 scroll 이벤트로 사용자 방향을 뒤집지 않는다.
    if (!frame && trackPointer && position !== lastScroll) scrollDirection = position > lastScroll ? 1 : -1;
    lastScroll = position;
    if (frame || reduced.matches || !scrollDirection) return;
    clearTimeout(timer);
    timer = setTimeout(settle, 70);
  }
  function interrupt(event) {
    if (event.type === 'keydown' && !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape'].includes(event.key)) return;
    const pending = timer || frame;
    cancel();
    lastScroll = window.scrollY;
    // 관성 끝의 휠 입력이 마지막 scroll 이벤트의 타이머를 없애도 다시 예약한다.
    if (event.type === 'wheel' && event.deltaY) {
      trackPointer = false;
      scrollDirection = Math.sign(event.deltaY);
      if (pending) timer = setTimeout(settle, 70);
    } else if (event.type === 'keydown') {
      trackPointer = false;
      scrollDirection = ['ArrowUp', 'PageUp', 'Home'].includes(event.key) || (event.key === ' ' && event.shiftKey)
        ? -1 : ['ArrowDown', 'PageDown', 'End', ' '].includes(event.key) ? 1 : 0;
    } else { scrollDirection = 0; trackPointer = true; }
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('wheel', interrupt, { passive: true });
  window.addEventListener('touchstart', interrupt, { passive: true });
  window.addEventListener('pointerdown', interrupt, { passive: true });
  window.addEventListener('keydown', interrupt);
  reduced.addEventListener('change', cancel);
  return () => {
    disposed = true;
    cancel();
    delete root.dataset.sectionMagnet;
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('wheel', interrupt);
    window.removeEventListener('touchstart', interrupt);
    window.removeEventListener('pointerdown', interrupt);
    window.removeEventListener('keydown', interrupt);
    reduced.removeEventListener('change', cancel);
  };
}
