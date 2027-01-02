import type { Connection, LimitStatus, Overview, RequestRow, Usage } from "./api";

const AT_MS = Date.UTC(2025, 0, 15, 12, 0, 0);

function usage(over: Partial<Usage> = {}): Usage {
  return {
    requests: 0,
    errors: 0,
    rate_limited: 0,
    fallbacks: 0,
    input_tokens: 0,
    output_tokens: 0,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
    cost_usd: 0,
    unpriced_requests: 0,
    cache_hit_rate: 0,
    ...over,
  };
}

function connection(over: Partial<Connection> & Pick<Connection, "id" | "provider">): Connection {
  const base: Connection = {
    custom_models: [],
    id: over.id,
    provider: over.provider,
    protocol: "openai-chat",
    auth: "api_key",
    billing: "paid",
    state: "active",
    pause_until_ms: null,
    priority: 1,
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
    month: usage(),
  };
  return { ...base, ...over };
}

function limitStatus(over: Partial<LimitStatus> & Pick<LimitStatus, "connection_id">): LimitStatus {
  return {
    limits: { rpm: null, itpm: null, otpm: null, daily_budget_usd: null, monthly_budget_usd: null },
    daily_spent_usd: 0,
    daily_remaining_usd: null,
    monthly_spent_usd: 0,
    monthly_remaining_usd: null,
    used: 0,
    short_quota: null,
    weekly_quota: null,
    auth_error: false,
    cooldowns: [],
    ...over,
  };
}

function requestRow(i: number, over: Partial<RequestRow> = {}): RequestRow {
  const conns = ["routerplus", "fireworks", "codex"];
  const models = ["gpt-4o", "gpt-4o-mini", "claude-sonnet", "o3-mini"];
  const model = models[i % models.length]!;
  return {
    ts_ms: AT_MS - i * 60_000,
    connection_id: conns[i % conns.length]!,
    model,
    upstream_model: model,
    client_protocol: "openai-chat",
    status: i % 11 === 0 ? 429 : 200,
    fallback_count: i % 7 === 0 ? 1 : 0,
    ttft_ms: 120 + ((i * 37) % 400),
    latency_ms: 300 + ((i * 131) % 2400),
    input_tokens: 100 + ((i * 53) % 900),
    output_tokens: 40 + ((i * 29) % 500),
    cache_read_tokens: i % 3 === 0 ? 128 : 0,
    cache_write_tokens: i % 5 === 0 ? 64 : 0,
    cost_usd: i % 6 === 0 ? null : 0.002 + (i % 20) * 0.0003,
    error: i % 11 === 0 ? "rate_limit_exceeded" : null,
    ...over,
  };
}

function baseOverview(over: Partial<Overview> = {}): Overview {
  return {
    devices: [],
    device_page: false,
    at_ms: AT_MS,
    policy: {
      config_version: 1,
      mode: "order",
      allowed_fails: 3,
      cooldown_sec: 60,
      sticky_enabled: true,
      sticky_ttl_sec: 300,
    },
    connections: [],
    today: usage(),
    month: usage(),
    requests: [],
    limits: [],
    aliases: [],
    features: [],
    pins: [],
    paths: [],
    credentials: [],
    keys: [],
    ...over,
  };
}

export const healthy: Overview = baseOverview({
  connections: [
    connection({
      id: "routerplus",
      provider: "routerplus",
      priority: 0,
      base_url: "https://routerplus.example.com/v1",
      routing_rule: "primary",
      credential: {
        provider: "routerplus",
        origin: "inline",
        ref_id: "rp-1",
        kind: "api_key",
        preview: "sk-…abcd",
        updated_at_ms: AT_MS - 86_400_000,
      },
      limits: {
        rpm: 600,
        itpm: 200_000,
        otpm: 100_000,
        daily_budget_usd: 20,
        monthly_budget_usd: 400,
      },
      month: usage({
        requests: 1200,
        errors: 4,
        rate_limited: 2,
        cost_usd: 12.345,
        cache_hit_rate: 0.42,
      }),
    }),
    connection({
      id: "fireworks",
      provider: "fireworks",
      priority: 1,
      protocol: "anthropic-messages",
      base_url: "https://fireworks.example.com",
      credential: {
        provider: "fireworks",
        origin: "env",
        ref_id: "fw-2",
        kind: "api_key",
        preview: "fw-…9876",
        updated_at_ms: AT_MS - 172_800_000,
      },
      limits: {
        rpm: 300,
        itpm: 150_000,
        otpm: 80_000,
        daily_budget_usd: null,
        monthly_budget_usd: 250,
      },
      month: usage({
        requests: 800,
        errors: 12,
        rate_limited: 6,
        cost_usd: 8.2,
        cache_hit_rate: 0.31,
      }),
    }),
    connection({
      id: "codex",
      provider: "codex",
      priority: 2,
      state: "paused",
      pause_until_ms: AT_MS + 3_600_000,
      base_url: "https://codex.example.com",
      credential: {
        provider: "codex",
        origin: "inline",
        ref_id: "cx-3",
        kind: "api_key",
        preview: "cx-…0000",
        updated_at_ms: AT_MS - 3_600_000,
      },
      month: usage({ requests: 150, errors: 0, rate_limited: 0, cost_usd: 1.1 }),
    }),
  ],
  today: usage({
    requests: 210,
    input_tokens: 218932,
    output_tokens: 50910,
    errors: 5,
    rate_limited: 3,
    fallbacks: 2,
    cost_usd: 2.05,
    cache_hit_rate: 0.5,
  }),
  month: usage({
    requests: 2150,
    errors: 16,
    rate_limited: 8,
    fallbacks: 11,
    cost_usd: 21.645,
    cache_hit_rate: 0.39,
  }),
  requests: Array.from({ length: 30 }, (_, i) => requestRow(i)),
  limits: [
    limitStatus({
      connection_id: "routerplus",
      limits: {
        rpm: 600,
        itpm: 200_000,
        otpm: 100_000,
        daily_budget_usd: 20,
        monthly_budget_usd: 400,
      },
      daily_spent_usd: 2.05,
      daily_remaining_usd: 17.95,
      monthly_spent_usd: 12.345,
      monthly_remaining_usd: 387.655,
      used: 0.8,
      short_quota: { used: 0.8, remaining: 0.2, resets_at_ms: AT_MS + 1_800_000 },
      weekly_quota: { used: 0.42, remaining: 0.58, resets_at_ms: AT_MS + 259_200_000 },
    }),
    limitStatus({
      connection_id: "fireworks",
      limits: {
        rpm: 300,
        itpm: 150_000,
        otpm: 80_000,
        daily_budget_usd: null,
        monthly_budget_usd: 250,
      },
      monthly_spent_usd: 8.2,
      monthly_remaining_usd: 241.8,
      used: 0.93,
      short_quota: { used: 0.93, remaining: 0.07, resets_at_ms: AT_MS + 900_000 },
    }),
    limitStatus({
      connection_id: "codex",
      monthly_spent_usd: 1.1,
      used: 0,
      cooldowns: [{ model: "gpt-4o", status: "paused", until_ms: AT_MS + 3_600_000 }],
    }),
  ],
});

export const empty: Overview = baseOverview({ requests: [], connections: [], limits: [] });

const longName =
  "meta-llama/llama-3.3-70b-instruct-extremely-long-variant-revision-2025-01-15-turbo-preview";

export const longNames: Overview = baseOverview({
  connections: [
    connection({
      id: "routerplus-very-long-connection-identifier-with-suffix",
      provider: "routerplus",
      custom_models: [longName, `${longName}-secondary`],
      base_url:
        "https://api.routerplus.example.com/v1/orgs/organization-identifier/projects/project-identifier",
      credential: {
        provider: "routerplus",
        origin: "inline",
        ref_id: "rp-long",
        kind: "api_key",
        preview: "sk-…wxyz",
        updated_at_ms: AT_MS - 86_400_000,
      },
    }),
    connection({
      id: "fireworks-enterprise-connection-with-a-long-name",
      provider: "fireworks",
      state: "paused",
      pause_until_ms: AT_MS + 7_200_000,
      base_url:
        "https://fireworks.example.com/enterprise/accounts/account-1234567890/deployments/default",
    }),
  ],
  today: usage({ requests: 80, errors: 1, cost_usd: 1.23, cache_hit_rate: 0.2 }),
  month: usage({ requests: 900, errors: 3, cost_usd: 12.5, cache_hit_rate: 0.27 }),
  requests: Array.from({ length: 12 }, (_, i) =>
    requestRow(i, {
      connection_id: "routerplus-very-long-connection-identifier-with-suffix",
      model: longName,
      upstream_model: `${longName}-secondary`,
    }),
  ),
  limits: [
    limitStatus({
      connection_id: "routerplus-very-long-connection-identifier-with-suffix",
      limits: {
        rpm: 1200,
        itpm: 400_000,
        otpm: 200_000,
        daily_budget_usd: 50,
        monthly_budget_usd: 1000,
      },
      daily_spent_usd: 1.23,
      daily_remaining_usd: 48.77,
      monthly_spent_usd: 12.5,
      monthly_remaining_usd: 987.5,
      used: 0.98,
      short_quota: { used: 0.98, remaining: 0.02, resets_at_ms: AT_MS + 600_000 },
    }),
  ],
});

export const authError: Overview = baseOverview({
  connections: [
    connection({
      id: "routerplus",
      provider: "routerplus",
      auth_error: true,
      credential: {
        provider: "routerplus",
        origin: "inline",
        ref_id: "rp-1",
        kind: "api_key",
        preview: "sk-…abcd",
        updated_at_ms: AT_MS - 86_400_000,
      },
    }),
    connection({ id: "fireworks", provider: "fireworks" }),
  ],
  today: usage({ requests: 10, errors: 8 }),
  month: usage({ requests: 100, errors: 40 }),
  requests: Array.from({ length: 6 }, (_, i) =>
    requestRow(i, { connection_id: "routerplus", status: 401, error: "upstream unauthorized" }),
  ),
  limits: [
    limitStatus({ connection_id: "routerplus", auth_error: true }),
    limitStatus({ connection_id: "fireworks" }),
  ],
});
