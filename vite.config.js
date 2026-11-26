// # 2026-11-05 | React 개발 서버와 배포용 빌드 설정
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
// # 2026-11-10 | 로컬 AI 전용 프록시. Spring API와 분리하며 배포 서버 프록시는 별도 구성
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_PRICE_', 'VITE_COST_', 'VITE_API_']);
  return {
  plugins: [react(), tailwindcss()],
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
      target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8080',
      changeOrigin: true,
    },
    '/ai-api': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: true,
      rewrite: path => path.replace(/^\/ai-api/, ''),
    },
  } },
  };
});
