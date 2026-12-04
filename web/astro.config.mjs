import { defineConfig } from "astro/config";

// Demo build for the Arthatis landing: PUBLIC_DEMO=1 WEB_BASE=/wallet/demo/ (see `npm run build:demo`).
const demo = process.env.PUBLIC_DEMO === "1";

export default defineConfig({
  site: "https://wallet.arthatis.com",
  base: process.env.WEB_BASE || "/",
  build: { inlineStylesheets: "auto" },
  vite: { define: { __DEMO__: JSON.stringify(demo) } },
});
