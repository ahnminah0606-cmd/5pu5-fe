// 2026-12-08 | 개발 서버 전용 채팅 인증 중계(AI docs/fe-workspace-handoff.md 5절).
// 배포에서는 Ingress가 Bearer 토큰을 확인해 AI에 X-User-Id를 붙인다. 로컬 FastAPI(8000)로 바로 프록시하면 이 헤더가 없어 401이 나므로,
// Vite 서버가 같은 BE의 GET /api/v1/me로 토큰을 확인하고 그 사용자 ID만 붙인다. 브라우저가 보낸 X-User-Id는 항상 지운다.
// 빌드(공개 배포)에는 들어가지 않는다(apply: 'serve').

const chatRoutes = [['POST', '/api/v1/chat/stream'], ['GET', '/api/v1/chat/history']];

// req.url은 /ai-api 접두사를 뗀 경로다(connect 마운트).
export function createChatAuthMiddleware({ backendOrigin, fetchImpl = globalThis.fetch, timeoutMs = 5000 }) {
  const meUrl = `${backendOrigin.replace(/\/$/, '')}/api/v1/me`;
  return async function chatAuth(req, res, next) {
    delete req.headers['x-user-id'];
    const path = (req.url || '').split('?')[0];
    if (req.method === 'GET' && ['/ready', '/health'].includes(path)) return next();
    if (!chatRoutes.some(([method, route]) => req.method === method && path === route)) return res.writeHead(404).end();
    const token = req.headers.authorization;
    if (typeof token !== 'string' || !token.startsWith('Bearer ')) return res.writeHead(401).end();
    try {
      const me = await fetchImpl(meUrl, { headers: { Authorization: token, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
      if (!me.ok) return res.writeHead([401, 403].includes(me.status) ? me.status : 502).end();
      const body = await me.json();
      const id = body?.data?.user_id;
      if (body?.success !== true || !Number.isSafeInteger(id) || id <= 0) return res.writeHead(502).end();
      req.headers['x-user-id'] = String(id);
    } catch {
      return res.writeHead(502).end();
    }
    return next();
  };
}

export function localChatAuth({ backendOrigin }) {
  return {
    name: 'local-chat-auth',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/ai-api', createChatAuthMiddleware({ backendOrigin }));
    },
  };
}
