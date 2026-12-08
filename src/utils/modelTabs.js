export const MODEL_TABS_KEY = '5pus-model-tabs-v1';
export const baseModel = models => models.includes('B300') ? 'B300' : models[0];
export function normalizeModelTabs(value, models) {
  const saved = Array.isArray(value) ? value : [];
  const tabs = [...new Set(saved.filter(model => models.includes(model)))];
  const primary = baseModel(models);
  if (primary && !tabs.length) tabs.unshift(primary);
  return tabs;
}
export function readModelTabs(raw, models) {
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) && !value.length ? [] : normalizeModelTabs(value, models);
  }
  catch { return normalizeModelTabs([], models); }
}
export function moveModelTab(tabs, model, target, after = false) {
  if (model === target || !tabs.includes(model) || !tabs.includes(target)) return tabs;
  const next = tabs.filter(item => item !== model);
  next.splice(next.indexOf(target) + (after ? 1 : 0), 0, model);
  return next;
}
export function closeModelTab(tabs, model, selected, models) {
  if (tabs.length <= 1 || !tabs.includes(model)) return { tabs, selected };
  const index = tabs.indexOf(model), next = tabs.filter(item => item !== model);
  return { tabs: next, selected: selected === model ? next[Math.max(0, index - 1)] || baseModel(models) : selected };
}
