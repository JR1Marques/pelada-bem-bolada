import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
const buildId = commit ?? new Date().toISOString().slice(5, 16).replace("T", "-");

export default defineConfig({
  define: {
    "import.meta.env.VITE_BUILD_ID": JSON.stringify(buildId),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      includeAssets: ["brasao.png"],
      manifest: {
        name: "Pelada Bem Bolada",
        short_name: "Bem Bolada",
        description: "Confirma, divide e joga!",
        lang: "pt-BR",
        theme_color: "#1e3a8a",
        background_color: "#0b1220",
        display: "standalone",
        orientation: "portrait",
        scope: "/",
        start_url: "/",
        icons: [
          { src: "brasao.png", sizes: "192x192", type: "image/png" },
          { src: "brasao.png", sizes: "512x512", type: "image/png" },
          { src: "brasao.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,ico,webmanifest}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/rest\//, /^\/auth\//, /\.supabase\.co/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: "NetworkOnly",
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { port: 5173 },
});
