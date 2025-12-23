import { fileURLToPath, URL } from 'node:url';


import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import WindiCSS from "vite-plugin-windicss";  
import vueJsx from '@vitejs/plugin-vue-jsx';



export default defineConfig({
  plugins: [
    vue(),
    vueJsx(),
    WindiCSS(),
  ],
  server: {
    host: '0.0.0.0', // 👈 关键配置：监听所有网络接口
    port: 3006, // 设置端口为 8080
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '/@': fileURLToPath(new URL('./src', import.meta.url)),
    }
  }
});