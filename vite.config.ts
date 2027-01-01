import { createReadStream, existsSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const RIESGOS_STORE = "/cursor/stores/store-5b664994-cf69-4065-b535-afad6c773813/politika-riesgos-reales/riesgos-municipios.json";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "riesgos-reales",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url?.split("?")[0] !== "/data/riesgos-municipios.json" || !existsSync(RIESGOS_STORE)) {
            next();
            return;
          }
          res.setHeader("content-type", "application/json; charset=utf-8");
          createReadStream(RIESGOS_STORE).pipe(res);
        });
      },
    },
  ],
  server: { host: "127.0.0.1", port: 4173 },
});
