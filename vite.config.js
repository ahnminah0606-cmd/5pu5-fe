// # 2026-11-05 | React 개발 서버와 배포용 빌드 설정
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// # 2026-11-10 | 로컬 AI 전용 프록시. Spring API와 분리하며 배포 서버 프록시는 별도 구성
export default defineConfig({
  plugins: [react()],
  server: { proxy: {
    '/ai-api': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: true,
      rewrite: path => path.replace(/^\/ai-api/, ''),
    },
  } },
});
