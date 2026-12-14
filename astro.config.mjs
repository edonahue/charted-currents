import { defineConfig } from "astro/config";

// Packet 1 starts from a real static Astro application. Do not add an adapter
// unless the architecture contract changes: Cloudflare Pages serves `dist/`.
export default defineConfig({
  site: "https://charted-currents.com",
  output: "static",
  vite: {
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: "maplibre-vendor",
                test: /node_modules\/maplibre-gl/,
              },
            ],
          },
        },
      },
    },
  },
});
