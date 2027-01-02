import { readFileSync } from "node:fs";
import { readdirSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, type Connect } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { healthy } from "./src/fixtures.ts";
import type { Graph } from "./src/api";

const root = fileURLToPath(new URL(".", import.meta.url));
const iconDirs = [
  fileURLToPath(new URL("./icons", import.meta.url)),
  fileURLToPath(new URL("../docs/brand/identity", import.meta.url)),
];
const iconName = /^[a-z0-9][a-z0-9-]*\.svg$/;

const syntheticGraph = {
  mode: healthy.policy.mode,
  models: [
    {
      efforts: ["low", "medium", "high"],
      model: "claude-sonnet-4",
      primary: "routerplus",
      paid_allowed: false,
      routes: [
        {
          connection_id: "routerplus",
          upstream_model: "claude-sonnet-4",
          protocol: "anthropic",
          billing: "subscription",
          reason: "synthetic",
          translated: null,
        },
      ],
      excluded: [],
    },
  ],
} satisfies Graph;

function readIcon(name: string): Buffer | null {
  if (!iconName.test(name)) return null;
  for (const dir of iconDirs) {
    if (!readdirSync(dir).includes(name)) continue;
    return readFileSync(`${dir}/${name}`);
  }
  return null;
}

function json(res: import("node:http").ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Length", Buffer.byteLength(payload));
  res.end(payload);
}

const api: Connect.NextHandleFunction = (req, res, next) => {
  const url = (req.url ?? "").split("?")[0] ?? "";
  const method = req.method ?? "GET";
  if (url === "/admin/api/ui/overview" && method === "GET") {
    json(res, 200, healthy);
    return;
  }
  if (url === "/admin/api/ui/get_routing_graph" && method === "POST") {
    json(res, 200, syntheticGraph);
    return;
  }
  if (url === "/admin/api/ui/get_usage" && method === "POST") {
    json(res, 200, {
      from_ms: healthy.at_ms - 86400000,
      to_ms: healthy.at_ms,
      total: healthy.month,
      groups: healthy.connections.map((c) => ({ key: c.id, usage: c.month })),
    });
    return;
  }
  if (
    url.startsWith("/admin/api") ||
    url === "/admin/logout" ||
    url.startsWith("/admin/passkeys")
  ) {
    json(res, 403, { error: "Read-only preview" });
    return;
  }
  next();
};
const icons: Connect.NextHandleFunction = (req, res, next) => {
  const url = (req.url ?? "").split("?")[0] ?? "";
  const prefix = "/admin/assets/";
  if (!url.startsWith(prefix)) return next();
  const buf = readIcon(url.slice(prefix.length));
  if (buf === null) return next();
  res.statusCode = 200;
  res.setHeader("Content-Type", "image/svg+xml");
  res.setHeader("Content-Length", buf.byteLength);
  res.end(buf);
};
const rewriteAssets: Connect.NextHandleFunction = (req, _res, next) => {
  const url = req.url ?? "";
  const prefix = "/admin/assets/";
  if (url.startsWith(prefix)) req.url = "/admin/" + url.slice(prefix.length);
  next();
};
function previewPlugin(): import("vite").Plugin {
  return {
    name: "vamp-admin-preview",
    configureServer(server) {
      server.middlewares.use(icons);
      server.middlewares.use(api);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteAssets);
      server.middlewares.use(api);
    },
  };
}

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/admin/assets/" : "/admin/",
  root,
  publicDir: false,
  plugins: [react(), tailwindcss(), previewPlugin()],
  build: {
    outDir: fileURLToPath(new URL("../build/assets", import.meta.url)),
    emptyOutDir: true,
    assetsDir: "",
    license: { fileName: "THIRD-PARTY.md" },
    rollupOptions: {
      input: fileURLToPath(new URL("./index.html", import.meta.url)),
      output: {
        entryFileNames: "[name]-[hash].js",
        // Blood only serves hashed stems without dots (dependencies can use names like sortable.esm).
        chunkFileNames: "chunk-[hash].js",
        assetFileNames: "[name]-[hash][extname]",
      },
    },
  },
  server: {
    host: "127.0.0.1",
  },
  preview: {
    host: "127.0.0.1",
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
}));
