import { ConnectionStatus, ProviderIcon } from "@/components/connection";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Coins,
  DollarSign,
  Gauge,
  KeyRound,
  Plug,
  ReceiptText,
  ChevronDown,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { fmt, money, stamp } from "../api";
import type { Overview, Connection, RequestRow } from "../api";

function Metric({
  icon,
  label,
  value,
  context,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  context?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 px-3 sm:px-5 py-4">
      <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-1.5 text-xl xl:text-[28px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
        {value}
      </div>
      {context ? (
        <div className="mt-1.5 text-xs leading-snug text-muted-foreground">{context}</div>
      ) : null}
    </div>
  );
}

type ConnState = "disabled" | "active" | "paused" | "auth_error";
function connState(c: Connection, lim?: Overview["limits"][number]): ConnState {
  if (c.auth_error || lim?.auth_error) return "auth_error";
  if (c.state === "disabled") return "disabled";
  if (c.state !== "active") return "paused";
  return "active";
}
function Quota({
  label,
  q,
}: {
  label: string;
  q: { used: number; remaining: number; resets_at_ms?: number | null } | null;
}) {
  if (!q) return null;
  const total = q.used + q.remaining;
  if (total <= 0) return null;
  const pct = Math.max(0, Math.min(100, Math.round((q.remaining / total) * 100)));
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          <span className="font-medium text-foreground">{pct}%</span> left
        </span>
      </div>
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-border"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label} remaining`}
      >
        <div
          className={`h-full rounded-full ${pct <= 15 ? "bg-red-500" : "bg-primary"}`}
          style={{ width: pct + "%" }}
        />
      </div>
      <div className="text-[11px] tabular-nums text-muted-foreground">
        {q.resets_at_ms ? "Resets " + stamp(q.resets_at_ms) : ""}
      </div>
    </div>
  );
}

function ConnRow({ c, lim }: { c: Connection; lim?: Overview["limits"][number] }) {
  const state = connState(c, lim);
  return (
    <div className="flex flex-col gap-3 border-b border-border py-3 last:border-0 sm:py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <ProviderIcon provider={c.provider} />
          <span className="font-mono text-sm wrap-anywhere">{c.id}</span>
        </div>
        <ConnectionStatus state={state} />
      </div>
      {lim?.short_quota || lim?.weekly_quota ? (
        <div className={lim.short_quota && lim.weekly_quota ? "grid gap-3 sm:grid-cols-2" : ""}>
          <Quota label="5 hours" q={lim?.short_quota ?? null} />
          <Quota label="Weekly" q={lim?.weekly_quota ?? null} />
        </div>
      ) : (
        <div className="text-xs text-muted-foreground">No quota data reported.</div>
      )}
    </div>
  );
}

function LatencyChart({ rows }: { rows: RequestRow[] }) {
  const last = useMemo(() => rows.slice(0, 30).toReversed(), [rows]);
  const vals = useMemo(
    () =>
      last
        .map((r) => r.latency_ms)
        .filter((n) => Number.isFinite(n))
        .toSorted((a, b) => a - b),
    [last],
  );
  const hasErr = last.some((r) => r.status >= 400 || r.error);
  const errCount = last.filter((r) => r.status >= 400 || r.error).length;
  if (!vals.length)
    return (
      <div className="flex min-h-[180px] items-center justify-center text-sm text-muted-foreground">
        No latency samples yet.
      </div>
    );
  const p50 = vals[Math.floor((vals.length - 1) * 0.5)];
  const p95 = vals[Math.min(vals.length - 1, Math.ceil(vals.length * 0.95) - 1)];
  const max = Math.max(p95, vals[vals.length - 1], 1) * 1.05;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex gap-6">
          <div>
            <div className="text-[11px] tracking-wide text-muted-foreground">p50</div>
            <div className="text-lg font-semibold tabular-nums">
              {fmt(p50)}
              <span className="ml-0.5 text-xs font-normal text-muted-foreground">ms</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] tracking-wide text-muted-foreground">p95</div>
            <div className="text-lg font-semibold tabular-nums">
              {fmt(p95)}
              <span className="ml-0.5 text-xs font-normal text-muted-foreground">ms</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-primary/70" />
            ok
          </span>
          {hasErr ? (
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-red-500" />
              error
            </span>
          ) : null}
        </div>
      </div>
      <svg
        viewBox={`0 0 ${Math.max(last.length, 1)} 100`}
        preserveAspectRatio="none"
        width="100%"
        height={165}
        role="img"
        aria-label={`Latency of last ${last.length} requests, p50 ${p50}ms, p95 ${p95}ms`}
        className="overflow-visible"
      >
        <line
          x1={0}
          x2={last.length}
          y1={50}
          y2={50}
          className="stroke-border"
          strokeWidth={0.5}
          strokeDasharray="2 2"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={0}
          x2={last.length}
          y1={100}
          y2={100}
          className="stroke-border"
          strokeWidth={0.5}
          vectorEffect="non-scaling-stroke"
        />
        {last.map((r, i) => {
          const err = r.status >= 400 || !!r.error;
          const bh = Math.max(1, (Math.min(r.latency_ms, max) / max) * 96);
          const bw = 0.62;
          return (
            <rect
              key={`${r.ts_ms}-${i}`}
              x={i + (1 - bw) / 2}
              y={100 - bh}
              width={bw}
              height={bh}
              className={err ? "fill-red-500" : "fill-primary/70"}
            />
          );
        })}
      </svg>
      <div className="text-[11px] tabular-nums text-muted-foreground">
        Oldest to newest · {last.length} sample{last.length === 1 ? "" : "s"}
        {errCount ? ` · ${errCount} error${errCount === 1 ? "" : "s"}` : ""}
      </div>
    </div>
  );
}

function RequestValue({ value }: { value: string }) {
  return (
    <Tooltip content={value}>
      <span className="block truncate font-mono text-xs">{value}</span>
    </Tooltip>
  );
}

function ReqRow({ r }: { r: RequestRow }) {
  const [open, setOpen] = useState(false);
  const ok = r.status < 400 && !r.error;
  return (
    <>
      <tr className="align-middle">
        <td className="whitespace-nowrap tabular-nums text-muted-foreground">{stamp(r.ts_ms)}</td>
        <td className="max-w-[160px]">
          <RequestValue value={r.model} />
        </td>
        <td className="hidden max-w-[140px] text-muted-foreground sm:table-cell">
          <RequestValue value={r.connection_id} />
        </td>
        <td>
          <Badge
            variant={ok ? "outline" : "secondary"}
            className={ok ? "text-success" : "text-destructive"}
          >
            {r.status}
          </Badge>
        </td>
        <td className="whitespace-nowrap tabular-nums">
          {fmt(r.latency_ms)}
          <span className="text-muted-foreground">ms</span>
        </td>
        <td className="hidden whitespace-nowrap tabular-nums text-muted-foreground sm:table-cell">
          {r.ttft_ms == null ? "—" : `${fmt(r.ttft_ms)}ms`}
        </td>
        <td className="whitespace-nowrap tabular-nums">
          {r.cost_usd == null ? (
            <Badge variant="secondary" className="font-normal text-muted-foreground">
              unpriced
            </Badge>
          ) : (
            money(r.cost_usd)
          )}
        </td>
        <td className="text-right">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-expanded={open}
            aria-label={open ? "Hide details" : "Show details"}
            onClick={() => setOpen((v) => !v)}
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </Button>
        </td>
      </tr>
      {open ? (
        <tr className="bg-muted/40">
          <td colSpan={8} className="px-3 py-3">
            <div className="grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2 md:grid-cols-3">
              <Field label="Model" value={r.model} mono />
              <Field label="Upstream model" value={r.upstream_model} mono />
              <Field label="Protocol" value={r.client_protocol} mono />
              <Field label="Connection" value={r.connection_id} mono />
              <Field
                label="Tokens in / out"
                value={`${fmt(r.input_tokens)} / ${fmt(r.output_tokens)}`}
              />
              <Field
                label="Cache read / write"
                value={`${fmt(r.cache_read_tokens)} / ${fmt(r.cache_write_tokens)}`}
              />
              <Field label="Fallbacks" value={String(r.fallback_count)} />
              {r.error ? (
                <div className="sm:col-span-2 md:col-span-3">
                  <div className="mb-0.5 text-[11px] tracking-wide text-muted-foreground">
                    Error
                  </div>
                  <div role="alert" className="font-mono text-xs text-destructive">
                    {r.error}
                  </div>
                </div>
              ) : null}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-[11px] tracking-wide text-muted-foreground">{label}</div>
      <div className={`wrap-anywhere text-foreground ${mono ? "font-mono" : "tabular-nums"}`}>
        {value}
      </div>
    </div>
  );
}

export default function OverviewPage({ data }: { data: Overview }) {
  const { today, month, connections, limits, requests } = data;
  const cachePct = Math.round(today.cache_hit_rate * 100);
  const monthHint = <>{money(month.cost_usd)} this month</>;
  const byId = useMemo(() => new Map(limits.map((l) => [l.connection_id, l])), [limits]);
  const hasRequests = today.requests > 0;

  return (
    <div className="space-y-6">
      {/* Today strip */}
      <section
        aria-label="Today"
        className="overflow-hidden rounded-lg border border-border bg-card"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground">Today · UTC</h2>
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {stamp(data.at_ms)}
          </span>
        </div>
        <div
          className={`grid divide-border xl:divide-x ${[fmt(today.requests), fmt(today.input_tokens + today.output_tokens), money(today.cost_usd)].some((x) => x.length > 10) ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4" : "grid-cols-2 lg:grid-cols-4"}`}
        >
          <Metric
            icon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
            label="Requests"
            value={fmt(today.requests)}
            context={
              <>
                {today.errors > 0 ? (
                  <span className="text-destructive">
                    {fmt(today.errors)} {today.errors === 1 ? "error" : "errors"}
                  </span>
                ) : (
                  "No errors"
                )}{" "}
                · {fmt(month.requests)} this month
              </>
            }
          />
          <Metric
            icon={<Coins className="h-3.5 w-3.5" aria-hidden="true" />}
            label="Tokens"
            value={fmt(today.input_tokens + today.output_tokens)}
            context={
              <>
                <span className="tabular-nums">
                  {fmt(today.input_tokens)} in · {fmt(today.output_tokens)} out
                </span>
              </>
            }
          />
          <Metric
            icon={<Gauge className="h-3.5 w-3.5" aria-hidden="true" />}
            label="Cache hit"
            value={`${cachePct}%`}
            context={<>Monthly {Math.round(month.cache_hit_rate * 100)}%</>}
          />
          <Metric
            icon={<DollarSign className="h-3.5 w-3.5" aria-hidden="true" />}
            label="Cost"
            value={money(today.cost_usd)}
            context={
              <>
                {today.unpriced_requests > 0 ? (
                  <span className="text-amber-700 dark:text-amber-400">
                    {fmt(today.unpriced_requests)} unpriced
                  </span>
                ) : (
                  monthHint
                )}
              </>
            }
          />
        </div>
      </section>

      {/* Health + latency */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-label="Connection health" className="rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="text-sm font-medium">Connection health</h2>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {connections.length} total
            </span>
          </div>
          <div className="max-h-[345px] overflow-auto px-5">
            {connections.length === 0 ? (
              <div className="flex flex-col items-center gap-4 py-10 text-center">
                <img
                  src="/admin/assets/mark.svg"
                  alt=""
                  aria-hidden="true"
                  width={40}
                  height={40}
                  className="opacity-90"
                />
                <div className="space-y-1">
                  <h3 className="text-sm font-medium">Start routing traffic</h3>
                  <p className="mx-auto max-w-[36ch] text-sm text-muted-foreground">
                    Add a provider connection, attach a subscription, and issue an API key to send
                    your first request.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Link className={buttonVariants()} to="/connections">
                    <Plug className="h-4 w-4" aria-hidden="true" />
                    Add connection
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link className={buttonVariants({ variant: "outline" })} to="/subscriptions">
                    <ReceiptText className="h-4 w-4" aria-hidden="true" />
                    Subscriptions
                  </Link>
                  <Link className={buttonVariants({ variant: "outline" })} to="/keys">
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    Keys
                  </Link>
                </div>
              </div>
            ) : (
              connections.map((c) => <ConnRow key={c.id} c={c} lim={byId.get(c.id)} />)
            )}
          </div>
        </section>

        <section aria-label="Request latency" className="rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="text-sm font-medium">Recent latency</h2>
            <span className="text-[11px] text-muted-foreground">last 30</span>
          </div>
          <div className="px-5 py-4">
            <LatencyChart rows={requests} />
          </div>
        </section>
      </div>

      {/* Recent requests */}
      <section aria-label="Recent requests" className="rounded-lg border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 className="text-sm font-medium">Recent requests</h2>
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {fmt(month.requests)} this month
          </span>
        </div>
        <div className="max-w-full overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-medium">Time</th>
                <th className="px-3 py-2 font-medium">Model</th>
                <th className="hidden px-3 py-2 font-medium sm:table-cell">Connection</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Duration</th>
                <th className="hidden px-3 py-2 font-medium sm:table-cell">TTFT</th>
                <th className="px-3 py-2 font-medium">Cost</th>
                <th className="px-3 py-2" aria-label="Details" />
              </tr>
            </thead>
            <tbody className="[&>tr]:border-b [&>tr]:border-border last:[&>tr]:border-0">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-sm text-muted-foreground">
                    No requests yet. They'll appear here as traffic flows.
                  </td>
                </tr>
              ) : (
                requests.slice(0, 50).map((r, i) => <ReqRow key={`${r.ts_ms}-${i}`} r={r} />)
              )}
            </tbody>
          </table>
        </div>
      </section>
      {!hasRequests && connections.length > 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          No traffic today yet — metrics will populate as requests arrive.
        </p>
      ) : null}
    </div>
  );
}
