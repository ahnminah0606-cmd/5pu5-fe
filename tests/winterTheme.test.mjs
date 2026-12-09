import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function boot(saved, dark = false, blocked = false) {
  const dataset = {};
  runInNewContext(script, { document: { documentElement: { dataset } },
    localStorage: { getItem() { if (blocked) throw new Error('storage disabled'); return saved; } },
    matchMedia: () => ({ matches: dark }) });
  return dataset;
}
test('저장된 겨울 모드는 첫 화면부터 남색 테마용 속성으로 복원한다', () => {
  assert.deepEqual(boot('winter'), { theme: 'dark', season: 'winter' });
  assert.deepEqual(boot('winter', true), { theme: 'dark', season: 'winter' });
});
test('화이트·다크·기기 설정·저장 제한에서는 기존 모드를 보존한다', () => {
  assert.deepEqual(boot('light', true), { theme: 'light', season: '' });
  assert.deepEqual(boot('dark'), { theme: 'dark', season: '' });
  assert.deepEqual(boot(null, true), { theme: 'dark', season: '' });
  assert.deepEqual(boot('unknown'), { theme: 'light', season: '' });
  assert.deepEqual(boot(null, false, true), { theme: 'light' });
});
