import { defineConfig } from "vite";

// GitHub Pages hosts this project under /Crimson-OS/.
// Cloudflare Pages hosts it at the project-domain root.
export default defineConfig(({ mode }) => ({
  base: mode === "cloudflare" ? "/" : "/Crimson-OS/"
}));
