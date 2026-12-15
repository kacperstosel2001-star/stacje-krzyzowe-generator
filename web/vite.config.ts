import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const LONG_MS = 10 * 60 * 1000;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
        timeout: LONG_MS,
        proxyTimeout: LONG_MS,
      },
    },
  },
});
