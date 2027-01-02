export type Credential = {
  provider: string;
  origin: string;
  ref_id: string;
  kind: string;
  preview: string;
  updated_at_ms: number;
};

export type Limits = {
  rpm: number | null;
  itpm: number | null;
  otpm: number | null;
  daily_budget_usd: number | null;
  monthly_budget_usd: number | null;
};

export type Cooldown = {
  model: string;
  status: string;
  until_ms: number | null;
};

export type Usage = {
  requests: number;
  errors: number;
  rate_limited: number;
  fallbacks: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  cost_usd: number;
  unpriced_requests: number;
  cache_hit_rate: number;
};

export type Connection = {
  custom_models: string[];
  id: string;
  provider: string;
  protocol: string;
  auth: string;
  billing: string;
  state: string;
  pause_until_ms: number | null;
  priority: number;
  base_url: string;
  routing_rule: string;
  allow_private_host: boolean;
  keep_provider_prefix: boolean;
  allow_paid_fallback: boolean;
  max_cost_multiplier: number;
  credential: Credential | null;
  limits: Limits;
  auth_error: boolean;
  cooldowns: Cooldown[];
  month: Usage;
};

export type Policy = {
  config_version: number;
  mode: string;
  allowed_fails: number;
  cooldown_sec: number;
  sticky_enabled: boolean;
  sticky_ttl_sec: number;
};

export type Step = {
  connection_id: string;
  upstream_model: string;
  protocol: string;
  billing: string;
  reason: string;
  translated: boolean | null;
};

export type Excluded = {
  connection_id: string;
  reason: string;
  until_ms: number | null;
};

export type RouteModel = {
  efforts: string[];
  model: string;
  primary: string | null;
  paid_allowed: boolean;
  routes: Step[];
  excluded: Excluded[];
};

export type Graph = {
  mode: string;
  models: RouteModel[];
};

export type Quota = {
  used: number;
  remaining: number;
  resets_at_ms: number;
};

export type LimitStatus = {
  connection_id: string;
  limits: Limits;
  daily_spent_usd: number;
  daily_remaining_usd: number | null;
  monthly_spent_usd: number;
  monthly_remaining_usd: number | null;
  used: number;
  short_quota: Quota | null;
  weekly_quota: Quota | null;
  auth_error: boolean;
  cooldowns: Cooldown[];
};

export type RequestRow = {
  ts_ms: number;
  connection_id: string;
  model: string;
  upstream_model: string;
  client_protocol: string;
  status: number;
  fallback_count: number;
  ttft_ms: number | null;
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  cost_usd: number | null;
  error: string | null;
};

export type Terminal = { id: string; name: string; created_ms: number; expires_ms: number };

export type ModelAlias = {
  alias: string;
  target_model: string;
  updated_at_ms: number;
};

export type PinRow = {
  model: string;
  effort: string;
};

export type FeatureEffort = {
  alias: string;
  effort: string;
};

export type PathTarget = { connection: string; model: string };
export type ModelPath = { model: string; targets: PathTarget[] };

export type KeyMapping = Record<string, unknown>;

export type KeyPolicy = {
  models: string[];
  connections: string[];
  upstream: string[];
  mappings: KeyMapping[];
  rpm: number;
  tpm: number;
  concurrent: number;
  monthly_micros: number;
  allow_paid_fallback: boolean;
};

export type KeyView = {
  id: string;
  all_models: boolean;
  policy: KeyPolicy;
  created_ms: number;
  expires_ms: number;
  revoked: boolean;
  last_ms: number;
  requests: number;
  micros: number;
  denied: number;
};

export type Overview = {
  devices: Terminal[];
  device_page: boolean;
  at_ms: number;
  policy: Policy;
  connections: Connection[];
  today: Usage;
  month: Usage;
  requests: RequestRow[];
  limits: LimitStatus[];
  aliases: ModelAlias[];
  pins: PinRow[];
  features: FeatureEffort[];
  paths: ModelPath[];
  credentials: Credential[];
  keys: KeyView[];
};

import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { isOverview } from "./overviewGuard";
const UI_HEADER = "X-Vamp-UI";
const BASE = "/admin/api/ui";

async function request(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(60_000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const res = await fetch(path, {
    ...init,
    cache: "no-store",
    mode: "same-origin",
    redirect: "error",
    signal: combined,
    headers: { [UI_HEADER]: "1", ...init.headers },
  });
  if (res.status === 401) {
    location.reload();
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body && typeof body.error === "string") message = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return res;
}

export async function getOverview(signal?: AbortSignal): Promise<Overview> {
  const res = await request(`${BASE}/overview`, { method: "GET" }, signal);
  const data = await res.json();
  if (!isOverview(data)) throw new Error("invalid overview response");
  return data;
}

export async function post<T>(action: string, body: object, signal?: AbortSignal): Promise<T> {
  const res = await request(
    `${BASE}/${action}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    signal,
  );
  return (await res.json()) as T;
}

export function useGraph(): UseQueryResult<Graph> {
  return useQuery({
    queryKey: ["graph"],
    queryFn: ({ signal }) => post<Graph>("get_routing_graph", {}, signal),
    staleTime: 30_000,
  });
}

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
export function fmt(n: number): string {
  return Number.isFinite(n) ? numberFormat.format(n) : "—";
}

const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
});
export function money(n: number): string {
  return Number.isFinite(n) ? currency.format(n) : "—";
}

let stampFmt: Intl.DateTimeFormat | undefined;
export function stamp(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  stampFmt ??= new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
  return stampFmt.format(new Date(ms));
}
