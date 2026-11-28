import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const agentTarget = process.env.AGENT_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Host index + Agent SDK multi-agent mounts (/<slug>/v1/*, /playground, …)
      "/v1": { target: agentTarget, changeOrigin: true },
      "^/[^/]+/v1": { target: agentTarget, changeOrigin: true },
      "^/[^/]+/playground": { target: agentTarget, changeOrigin: true },
    },
  },
});
