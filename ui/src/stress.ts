import type {
  Connection,
  Graph,
  KeyView,
  LimitStatus,
  ModelAlias,
  Overview,
  RequestRow,
  RouteModel,
  Terminal,
} from "./api";
import { empty, healthy, longNames } from "./fixtures";

const MAX_ID = "routerplus-enterprise-northamerica-analytics-staging-fallback-02";
const ONE_ID = "z";
const MISSING_PROVIDER = "unknown-provider";

function aliasFor(target: string, alias: string): ModelAlias {
  return { alias, target_model: target, updated_at_ms: 1_735_689_600_000 };
}

function keyView(id: string, over: Partial<KeyView> = {}): KeyView {
  return {
    id,
    all_models: false,
    policy: {
      models: ["gpt-4o"],
      connections: [],
      upstream: [],
      mappings: [],
      rpm: 60,
      tpm: 10_000,
      concurrent: 4,
      monthly_micros: 5_000_000,
      allow_paid_fallback: false,
    },
    created_ms: 1_735_689_600_000,
    expires_ms: 1_767_225_600_000,
    revoked: false,
    last_ms: 1_735_689_900_000,
    requests: 0,
    micros: 0,
    denied: 0,
    ...over,
  };
}

function terminal(id: string, name: string, over: Partial<Terminal> = {}): Terminal {
  return {
    id,
    name,
    created_ms: 1_735_689_600_000,
    expires_ms: 1_767_225_600_000,
    ...over,
  };
}

const worstConn: Connection = {
  custom_models: [],
  id: MAX_ID,
  provider: MISSING_PROVIDER,
  protocol: "openai-chat",
  auth: "oauth",
  billing: "paid",
  state: "active",
  pause_until_ms: null,
  priority: 0,
  base_url: "https://unknown.example.com/v1",
  routing_rule: "auto",
  allow_private_host: true,
  keep_provider_prefix: true,
  allow_paid_fallback: false,
  max_cost_multiplier: 1.42,
  credential: null,
  limits: {
    rpm: null,
    itpm: null,
    otpm: null,
    daily_budget_usd: null,
    monthly_budget_usd: null,
  },
  auth_error: true,
  cooldowns: [{ model: "gpt-4o", status: "paused", until_ms: 1_735_690_600_000 }],
  month: {
    requests: 12_345_678,
    errors: 987_654,
    rate_limited: 4_321,
    fallbacks: 7_654,
    input_tokens: 9_876_543_210,
    output_tokens: 1_234_567_890,
    cache_read_tokens: 555_555_555,
    cache_write_tokens: 444_444_444,
    cost_usd: 12_345_678.9,
    unpriced_requests: 42,
    cache_hit_rate: 0.99,
  },
};

const worstLimit: LimitStatus = {
  connection_id: MAX_ID,
  limits: { rpm: null, itpm: null, otpm: null, daily_budget_usd: null, monthly_budget_usd: null },
  daily_spent_usd: 12_345_678.9,
  daily_remaining_usd: null,
  monthly_spent_usd: 12_345_678.9,
  monthly_remaining_usd: null,
  used: 1.42,
  short_quota: { used: 1, remaining: 0, resets_at_ms: 1_735_690_600_000 },
  weekly_quota: null,
  auth_error: true,
  cooldowns: [{ model: "gpt-4o", status: "paused", until_ms: 1_735_690_600_000 }],
};

const worstRequest: RequestRow = {
  ts_ms: 1_735_689_600_000,
  connection_id: MAX_ID,
  model: longNames.requests[0]?.model ?? "gpt-4o",
  upstream_model: longNames.requests[0]?.upstream_model ?? "gpt-4o",
  client_protocol: "openai-chat",
  status: 401,
  fallback_count: 3,
  ttft_ms: null,
  latency_ms: 128_010,
  input_tokens: 9_876_543_210,
  output_tokens: 1_234_567_890,
  cache_read_tokens: 555_555_555,
  cache_write_tokens: 444_444_444,
  cost_usd: null,
  error: "upstream unauthorized",
};

const worstAliases: ModelAlias[] = [
  aliasFor("gpt-4o", ONE_ID),
  aliasFor("gpt-4o", "gpt-4o"),
  aliasFor(
    longNames.connections[0]?.custom_models[0] ?? "gpt-4o",
    "engineering-production-fallback-us-west-priority-long-context-review",
  ),
  aliasFor("gpt-4o", "auth_error"),
];

const worstDevices: Terminal[] = [
  terminal("d-1", "A"),
  terminal("d-2", "prod-deployment-northeast-cluster-0042-operator"),
  terminal("d-3", "workstation-01", { expires_ms: 1_700_000_000_000 }),
  terminal("d-4", "revoked-tablet", { expires_ms: 1_700_000_000_000 }),
];

const worstKeys: KeyView[] = [
  keyView("k-expired", { expires_ms: 1_700_000_000_000 }),
  keyView("k-revoked", { revoked: true }),
  keyView("k-active", { requests: 12_345_678, micros: 12_345_678_900, denied: 42 }),
];

export const worst: Overview = {
  ...longNames,
  connections: [
    ...longNames.connections,
    worstConn,
    ...healthy.connections,
    { ...worstConn, id: "J", state: "disabled", auth_error: false },
  ],
  requests: [worstRequest, ...longNames.requests, ...healthy.requests].slice(0, 30),
  limits: [...longNames.limits, ...healthy.limits, worstLimit],
  credentials: [],
  aliases: [...worstAliases, ...healthy.aliases],
  devices: worstDevices,
  device_page: true,
  keys: worstKeys,
  paths: [
    {
      model: MAX_ID,
      targets: [worstConn, ...healthy.connections]
        .slice(0, 4)
        .map((c) => ({ connection: c.id, model: "demo/" + MAX_ID.repeat(3) })),
    },
  ],
  today: { ...worstConn.month },
  month: { ...worstConn.month },
};

export const one: Overview = {
  ...empty,
  connections: [healthy.connections[0]!],
  limits: [healthy.limits[0]!],
  requests: [healthy.requests[0]!],
  today: { ...healthy.today, requests: 1, errors: 1 },
  month: { ...healthy.month, requests: 1, errors: 1 },
  devices: [terminal("d-only", "solo-device")],
  paths: [
    { model: "fast", targets: [{ connection: healthy.connections[0]!.id, model: "demo/fast" }] },
  ],
  keys: [keyView("k-only", { requests: 1 })],
  aliases: [aliasFor("gpt-4o", "gpt-4o")],
};

const HUGE_MODELS = Array.from({ length: 1_000 }, (_, i) => `model-${String(i).padStart(4, "0")}`);

const hugeConnections: Connection[] = Array.from({ length: 256 }, (_, i) => ({
  custom_models: [],
  id: `conn-${String(i).padStart(3, "0")}`,
  provider: i % 2 === 0 ? "routerplus" : "fireworks",
  protocol: "openai-chat",
  auth: "api_key",
  billing: "paid",
  state: "active",
  pause_until_ms: null,
  priority: i,
  base_url: "https://api.example.com/v1",
  routing_rule: "auto",
  allow_private_host: false,
  keep_provider_prefix: false,
  allow_paid_fallback: true,
  max_cost_multiplier: 1,
  credential: null,
  limits: { rpm: null, itpm: null, otpm: null, daily_budget_usd: null, monthly_budget_usd: null },
  auth_error: false,
  cooldowns: [],
  month: healthy.month,
}));

const hugeRequests: RequestRow[] = Array.from({ length: 30 }, (_, i) => ({
  ...healthy.requests[i % healthy.requests.length]!,
  ts_ms: 1_735_689_600_000 - i * 60_000,
  connection_id: hugeConnections[i % hugeConnections.length]!.id,
  model: HUGE_MODELS[i % HUGE_MODELS.length]!,
  upstream_model: HUGE_MODELS[(i + 1) % HUGE_MODELS.length]!,
}));

export const huge: Overview = {
  ...healthy,
  connections: hugeConnections,
  limits: [],
  requests: hugeRequests,
  aliases: HUGE_MODELS.map((m, i) => aliasFor(m, `alias-${String(i).padStart(4, "0")}`)),
  credentials: [],
  devices: [],
  keys: [],
  paths: HUGE_MODELS.map((model) => ({
    model,
    targets: [{ connection: hugeConnections[0]!.id, model: "demo/" + model }],
  })),
};

export function graphFor(data: Overview): Graph {
  const targets = new Set([
    ...data.paths.flatMap((p) => p.targets.map((t) => t.model)),
    ...data.aliases.map((a) => a.target_model),
    ...data.requests.map((r) => r.model),
  ]);
  const models: RouteModel[] = Array.from(targets, (model) => ({
    model,
    primary: data.connections[0]?.id ?? null,
    efforts: ["low", "high"],
    paid_allowed: false,
    excluded: [],
    routes: data.connections.slice(0, 2).map((c) => ({
      connection_id: c.id,
      upstream_model: model,
      protocol: c.protocol,
      billing: c.billing,
      reason: "preview",
      translated: false,
    })),
  }));
  return { mode: data.policy.mode, models };
}
