export const agentPanelMinimum = 320;
export const agentPanelDefault = 360;
export function agentPanelMaximum(viewportWidth) {
  // 데스크톱에서는 본문 공간을 남기고, 작은 화면에서는 레일 밖으로 넘치지 않는다.
  return Math.max(agentPanelMinimum, Math.min(720, viewportWidth - (viewportWidth >= 1024 ? 520 : 80)));
}
export function clampAgentPanelWidth(width, viewportWidth) {
  return Math.max(agentPanelMinimum, Math.min(agentPanelMaximum(viewportWidth), Number.isFinite(width) ? width : agentPanelDefault));
}
export const draggedAgentPanelWidth = (initialWidth, startX, currentX, viewportWidth) => clampAgentPanelWidth(initialWidth + startX - currentX, viewportWidth);
