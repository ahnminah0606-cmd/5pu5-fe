import { useLayoutEffect } from 'react';

// Menus participate in layout, so opening them expands the filter card downward.
// Only scroll the card itself when its height has reached the viewport limit.
export default function useContainedFilterMenu(open, root, trigger, menu, revision) {
  useLayoutEffect(() => {
    if (!open || !menu.current) return;
    const panel = root.current?.closest('.gpu-hover-panel-box');
    if (!panel) return;
    const bounds = panel.getBoundingClientRect();
    const expanded = menu.current.getBoundingClientRect();
    if (expanded.bottom > bounds.bottom - 12) panel.scrollTop += expanded.bottom - bounds.bottom + 12;
  }, [open, root, trigger, menu, revision]);
  return { position: 'relative', top: 'auto', bottom: 'auto', left: 'auto', right: 'auto', marginTop: 6, maxHeight: 'min(260px, 40svh)' };
}
