// Longer names win: GB300 must never be interpreted as B300.
export function searchModelInText(text, models) {
  const input = String(text || '').toUpperCase();
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...models].sort((a,b)=>b.length-a.length).find(model => {
    const names = [model, model.split(' ')[0]];
    return names.some(name=>new RegExp(`(^|[^A-Z0-9])${escape(name.toUpperCase())}(?=$|[^A-Z0-9])`).test(input));
  }) || null;
}

// Only a model name or an unbroken model prefix is a product search.
export function resolveSearchInput(value, models) {
  const text = String(value || '').trim();
  if (!text) return null;
  const exact = models.find(model => model.toLowerCase() === text.toLowerCase());
  const prefix = !/\s/.test(text) && models.find(model => model.toLowerCase().startsWith(text.toLowerCase()));
  return exact || prefix ? { model: exact || prefix, question: '' } : { model: null, question: text };
}
