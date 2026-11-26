async function fetchPublicConfig(url, fetchImpl) {
  const response = await fetchImpl(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const config = await response.json();
  if (!config || typeof config !== 'object' || Array.isArray(config)
    || !Object.values(config).every(value => typeof value === 'string')) {
    throw new TypeError('배포 설정은 문자열 값으로 구성된 JSON 객체여야 합니다.');
  }
  return config;
}

// 한 페이지의 가격·채팅 요청은 설정을 공유하고, 일시적으로 읽기에 실패하면 재시도한다.
export function createRuntimeConfigReader(url, fetchImpl = globalThis.fetch) {
  let pending;
  return function readConfig() {
    if (!url) return Promise.resolve({});
    pending ??= fetchPublicConfig(url, fetchImpl).catch(cause => {
      pending = undefined;
      throw new Error('배포 설정을 불러올 수 없어요. 다시 시도해 주세요.', { cause });
    });
    return pending;
  };
}

const readRuntimeConfig = createRuntimeConfigReader(
  import.meta.env?.PROD ? `${import.meta.env.BASE_URL}runtime-config.json` : undefined,
);

let loadedConfig = {};
export const getLoadedRuntimeConfig = () => loadedConfig;
export async function getRuntimeConfig() {
  loadedConfig = await readRuntimeConfig();
  return loadedConfig;
}
