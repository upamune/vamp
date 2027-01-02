import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

export function gatewayURL(input = "http://127.0.0.1:8787") {
  const url = new URL(input);
  const local = ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username || url.password || url.search || url.hash ||
      !["/", "/v1", "/v1/"].includes(url.pathname)) {
    throw new Error("Set VAMP_BASE_URL to the HTTPS or loopback inference origin.");
  }
  return url.origin + "/v1";
}

export async function inferenceKey(env: Record<string, string>) {
  const file = env.VAMP_API_KEY_FILE || join(homedir(), ".config", "vamp", "paseo.key");
  let key = env.VAMP_API_KEY;
  if (!key) {
    const info = await stat(file).catch(() => null);
    if (!info?.isFile() || info.mode & 0o077 || info.size > 128) {
      throw new Error("Provide a private vamp inference key file (0600) at " + file);
    }
    key = (await readFile(file, "utf8")).trim();
  }
  if (!/^vamp_sk_[A-Za-z0-9_-]{43}$/.test(key)) {
    throw new Error("Expected an issued vamp inference key.");
  }
  return key;
}

const catalog = z.object({
  object: z.literal("list"),
  data: z.array(z.object({
    id: z.string().min(1).max(256).regex(/^[ -~]+$/).refine(id => id.trim() === id),
  })),
});

export async function listModels(baseURL: string, key: string) {
  // The versioned path also works with gateways released before GET /models.
  const response = await fetch(baseURL + "/models", {
    headers: { Authorization: "Bearer " + key },
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("vamp model discovery returned HTTP " + response.status);
  const result = catalog.safeParse(await response.json());
  if (!result.success) throw new Error("Invalid vamp model catalog.");
  const ids = [...new Set(result.data.data.map(model => model.id))];
  if (!ids.length) throw new Error("No models available to this vamp key.");
  return ids;
}

// JSON is a subset of YAML. Never interpolate model IDs into Cordis expressions.
export function profile(baseURL: string, ids: string[]) {
  const selected = { provider: "vamp", model: ids[0] };
  return [
    ...["llm-deepseek", "llm-deepseek-account", "web-search-deepseek", "session-telemetry-otel"]
      .map(id => ({ id, disabled: true })),
    { id: "llm-pi-ai", config: { providers: { vamp: {
      displayName: "vamp", apiKeyEnv: "VAMP_API_KEY", api: "openai-completions", baseURL,
      retryPolicy: { mode: "normal", maxRetries: 0 },
      models: ids.map(id => ({ id, contextWindow: 65536, maxTokens: 16384 })),
    } } } },
    { id: "agent-default-model", config: selected },
    { id: "acp", config: selected },
  ];
}
