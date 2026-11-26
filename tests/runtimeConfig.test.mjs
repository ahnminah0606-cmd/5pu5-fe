import assert from 'node:assert/strict';
import test from 'node:test';
import { createRuntimeConfigReader } from '../src/services/runtimeConfig.js';

test('로컬 개발은 설정 파일을 요청하지 않고 Vite 설정을 사용한다', async () => {
  const read = createRuntimeConfigReader(undefined, () => assert.fail('unexpected request'));
  assert.deepEqual(await read(), {});
});

test('한 페이지의 요청은 설정을 공유하고 새 페이지는 변경된 설정을 받는다', async () => {
  let reads = 0;
  const fetchConfig = async (url, options) => {
    assert.equal(url, '/runtime-config.json');
    assert.equal(options.cache, 'no-store');
    reads++;
    return Response.json({ priceApiBaseUrl: `/prices-${reads}` });
  };
  const read = createRuntimeConfigReader('/runtime-config.json', fetchConfig);
  const [prices, agent] = await Promise.all([read(), read()]);
  assert.equal(prices.priceApiBaseUrl, '/prices-1');
  assert.deepEqual(prices, agent);
  assert.equal(reads, 1);
  const nextPage = createRuntimeConfigReader('/runtime-config.json', fetchConfig);
  assert.equal((await nextPage()).priceApiBaseUrl, '/prices-2');
});

test('잘못된 설정과 HTTP 오류는 표시하고 다음 요청에서 다시 읽는다', async () => {
  const responses = [Response.json([]), new Response(null, { status: 503 }), Response.json({})];
  const read = createRuntimeConfigReader('/runtime-config.json', () => responses.shift());
  await assert.rejects(read(), /배포 설정/);
  await assert.rejects(read(), /배포 설정/);
  assert.deepEqual(await read(), {});
});
