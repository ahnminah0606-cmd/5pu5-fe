import { getLoadedRuntimeConfig } from './runtimeConfig.js';

// 모두 브라우저에 공개되는 설정이다. 토큰·비밀번호를 이 객체에 넣지 않는다.
export function resolvePublicSettings(config = {}, env = {}) {
  const value = (key, envKey, fallback) => config[key] ?? env[envKey] ?? fallback;
  const mode = (key, envKey, fallback) => {
    const selected = value(key, envKey, fallback) || fallback;
    if (!['demo', 'api'].includes(selected)) throw new Error(`배포 설정 ${key}를 확인해 주세요.`);
    return selected;
  };
  const flag = (key, envKey) => {
    const selected = value(key, envKey, 'false');
    if (!['true', 'false'].includes(selected)) throw new Error(`배포 설정 ${key}는 true 또는 false여야 합니다.`);
    return selected === 'true';
  };
  const agentEndpoint = value('agentEndpoint', 'VITE_AGENT_ENDPOINT', '');
  const agentMode = mode('agentMode', 'VITE_AGENT_MODE', agentEndpoint ? 'api' : 'demo');
  const costApiEnabled = flag('costApiEnabled', 'VITE_COST_API_ENABLED');
  // 2026-12-08 | 데모 채팅에서 화면 동작·추천 질문을 흉내 낼지(services/demoWorkspace.js). 공개 데모는 false.
  const agentDemoWorkspace = flag('agentDemoWorkspace', 'VITE_AGENT_DEMO_WORKSPACE');
  // 운영 AI가 view_context 계약을 지원할 때만 켠다. 이전 AI는 추가 필드를 거부한다.
  const agentWorkspaceEnabled = flag('agentWorkspaceEnabled', 'VITE_AGENT_WORKSPACE_ENABLED');
  const priceDataMode = mode('priceDataMode', 'VITE_PRICE_DATA_MODE', 'demo');
  const priceApiBaseUrl = value('priceApiBaseUrl', 'VITE_PRICE_API_BASE_URL', '');
  // 2026-12-09 | 뉴스(GET {newsApiBaseUrl}/news)는 따로 정하지 않으면 가격 모드와 가격 API 서버를 따른다.
  // 운영(가격 api)은 /api/v1/news, 공개 데모·로컬 기본(가격 demo)은 public/news-articles.json 예시 기사.
  const newsDataMode = mode('newsDataMode', 'VITE_NEWS_DATA_MODE', priceDataMode);
  const priceApiRoot = /\/prices\/?$/.test(priceApiBaseUrl) ? priceApiBaseUrl.replace(/\/prices\/?$/, '') : '';
  const newsApiBaseUrl = value('newsApiBaseUrl', 'VITE_NEWS_API_BASE_URL', '') || priceApiRoot || '/api/v1';
  return Object.freeze({
    priceDataMode, priceApiBaseUrl, newsDataMode, newsApiBaseUrl,
    agentMode, agentEndpoint, agentDemoWorkspace, agentWorkspaceEnabled, costApiEnabled,
    costApiBaseUrl: value('costApiBaseUrl', 'VITE_COST_API_BASE_URL', '/api/v1') || '/api/v1',
    authEnabled: flag('authEnabled', 'VITE_AUTH_ENABLED') || costApiEnabled || agentMode === 'api',
    authApiBaseUrl: value('authApiBaseUrl', 'VITE_AUTH_API_BASE_URL', '/api/v1') || '/api/v1',
  });
}
export const getPublicSettings = () => resolvePublicSettings(getLoadedRuntimeConfig(), import.meta.env || {});
