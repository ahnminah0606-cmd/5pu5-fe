// # 2026-11-05 | React 개발 서버와 배포용 빌드 설정
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import { localChatAuth } from './dev/localChatAuth.js';
// # 2026-11-10 | 로컬 AI 전용 프록시. Spring API와 분리하며 배포 서버 프록시는 별도 구성
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_PRICE_', 'VITE_COST_', 'VITE_API_', 'VITE_AI_']);
  const backendOrigin = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8080';
  return {
  // 2026-12-08 | 로컬 AI 채팅 인증 중계. 로그인한 BE(/api 프록시 대상)의 /api/v1/me로 사용자 ID를 확인해 X-User-Id를 붙인다(개발 서버만).
  plugins: [react(), tailwindcss(), localChatAuth({ backendOrigin })],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy: {
    // # 2026-11-13 | 로컬 가격 API 연결. BE CORS 설정 변경 없이 개발 서버에서 중계
    '/price-api': {
      target: env.VITE_PRICE_PROXY_TARGET || 'http://127.0.0.1:8080',
      changeOrigin: true,
      rewrite: path => path.replace(/^\/price-api/, ''),
    },
    '/cost-api': {
      target: env.VITE_COST_PROXY_TARGET || 'http://127.0.0.1:8082',
      changeOrigin: true,
      rewrite: path => path.replace(/^\/cost-api/, ''),
    },
    '/api': {
      target: backendOrigin,
      changeOrigin: true,
    },
    '/ai-api': {
      target: env.VITE_AI_PROXY_TARGET || 'http://127.0.0.1:8000',
      changeOrigin: true,
      rewrite: path => path.replace(/^\/ai-api/, ''),
    },
  } },
  };
});
