import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { providers } from '../src/services/providers.js';
import { localProviderLogo } from '../src/utils/providerLogo.js';
test('즐겨찾기의 API ID가 로고 파일명과 달라도 실제 사업자 이름으로 보유 로고를 찾는다', () => {
  assert.equal(localProviderLogo('cyfuture-ai', 'Cyfuture AI'), '/assets/providers/cyfuture.png');
  assert.equal(localProviderLogo('uuid-provider-id', 'Impossible Cloud'), '/assets/providers/impossible-cloud.png');
  assert.equal(localProviderLogo(null, 'Bentaus'), '/assets/providers/bentaus.png');
  for (const provider of providers) {
    const path = localProviderLogo('api-provider-id', provider.name);
    assert.equal(path, provider.logo, provider.name);
    assert.equal(existsSync(`public${path}`), true);
  }
});
test('기존 파일 ID를 우선하고 이름 표기 차이는 처리하며 모르는 사업자는 추정하지 않는다', () => {
  assert.equal(localProviderLogo('cyfuture', '다른 이름'), '/assets/providers/cyfuture.png');
  assert.equal(localProviderLogo('other', '  CYFUTURE AI  '), '/assets/providers/cyfuture.png');
  assert.equal(localProviderLogo('other', 'Impossible-Cloud'), '/assets/providers/impossible-cloud.png');
  for (const [id, name] of [['unknown', 'Unknown vendor'], ['../secret', null], [null, null], ['cyfuture-ai', 'Cyfuture AI clone']]) assert.equal(localProviderLogo(id, name), null);
});
