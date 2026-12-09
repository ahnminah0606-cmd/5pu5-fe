import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePublicSettings } from '../src/services/publicSettings.js';

test('빈 ConfigMap은 기존 Vite 기본값과 로컬 데모를 유지한다', () => {
  assert.deepEqual(resolvePublicSettings(), { priceDataMode: 'demo', priceApiBaseUrl: '', newsDataMode: 'demo', newsApiBaseUrl: '/api/v1', agentMode: 'demo', agentEndpoint: '', agentDemoWorkspace: false, agentWorkspaceEnabled: false, costApiEnabled: false, costApiBaseUrl: '/api/v1', authEnabled: false, authApiBaseUrl: '/api/v1' });
  const settings = resolvePublicSettings({}, { VITE_PRICE_DATA_MODE: 'api', VITE_PRICE_API_BASE_URL: '/local/prices', VITE_AGENT_MODE: '', VITE_AGENT_ENDPOINT: '/chat', VITE_COST_API_ENABLED: 'true', VITE_COST_API_BASE_URL: '/local/cost', VITE_AUTH_API_BASE_URL: '/local/auth' });
  assert.equal(settings.priceDataMode, 'api'); assert.equal(settings.agentMode, 'api');
  assert.equal(settings.costApiBaseUrl, '/local/cost'); assert.equal(settings.authApiBaseUrl, '/local/auth'); assert.equal(settings.authEnabled, true);
});
test('런타임 가격·채팅·인증·원가 키가 빌드 설정보다 우선하고 false도 보존한다', () => {
  const config = { priceDataMode: 'api', priceApiBaseUrl: '/runtime/prices', agentMode: 'demo', agentEndpoint: '', authEnabled: 'true', authApiBaseUrl: '/runtime/auth', costApiEnabled: 'true', costApiBaseUrl: '/runtime/cost' };
  const settings = resolvePublicSettings(config, { VITE_PRICE_DATA_MODE: 'demo', VITE_AGENT_MODE: 'api', VITE_AGENT_ENDPOINT: '/build/chat', VITE_AUTH_ENABLED: 'false', VITE_COST_API_ENABLED: 'false' });
  assert.equal(settings.priceApiBaseUrl, '/runtime/prices'); assert.equal(settings.agentMode, 'demo'); assert.equal(settings.agentEndpoint, '');
  assert.equal(settings.costApiEnabled, true); assert.equal(settings.authEnabled, true);
  assert.equal(settings.authApiBaseUrl, '/runtime/auth'); assert.equal(settings.costApiBaseUrl, '/runtime/cost');
  const demo = resolvePublicSettings({ ...config, priceDataMode: 'demo', authEnabled: 'false', costApiEnabled: 'false' }, { VITE_AUTH_ENABLED: 'true', VITE_COST_API_ENABLED: 'true' });
  assert.equal(demo.authEnabled, false); assert.equal(demo.costApiEnabled, false);
});
test('실제 원가·채팅은 인증을 사용하며 잘못된 모드·켜짐 값은 실패한다', () => {
  assert.equal(resolvePublicSettings({ costApiEnabled: 'true', authEnabled: 'false' }).authEnabled, true);
  assert.equal(resolvePublicSettings({ agentMode: 'api', authEnabled: 'false' }).authEnabled, true);
  for (const config of [{ costApiEnabled: 'yes' }, { authEnabled: 'TRUE' }, { priceDataMode: 'unknown' }, { agentMode: 'unknown' }]) assert.throws(() => resolvePublicSettings(config), /배포 설정/);
});

test('운영 AI 화면 동작은 지원 버전 확인 뒤 명시적으로 켠다', () => {
  assert.equal(resolvePublicSettings({ agentMode: 'api' }).agentWorkspaceEnabled, false);
  assert.equal(resolvePublicSettings({ agentWorkspaceEnabled: 'true' }).agentWorkspaceEnabled, true);
  assert.equal(resolvePublicSettings({ agentWorkspaceEnabled: 'false' }, { VITE_AGENT_WORKSPACE_ENABLED: 'true' }).agentWorkspaceEnabled, false);
  assert.throws(() => resolvePublicSettings({ agentWorkspaceEnabled: 'yes' }), /배포 설정/);
});
