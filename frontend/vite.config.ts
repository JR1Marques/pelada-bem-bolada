import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const buildId = new Date().toISOString().slice(2, 16).replace(/[-:T]/g, "");

export default defineConfig({
  define: {
    "import.meta.env.VITE_BUILD_ID": JSON.stringify(buildId),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      includeAssets: ["brasao.png", "icone-app.png", "apple-touch-icon.png"],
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
          { src: "icone-app.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icone-app.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icone-app.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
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