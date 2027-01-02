import { Pagination } from "@/components/pagination";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { post, fmt, money, stamp, type Usage as U } from "../api";

type Req = {
  from_ms: number;
  to_ms: number;
  total: U;
  groups: { key: string; usage: U }[];
};
type Params = { period: string; group_by: string };

const PERIODS: [string, string][] = [
  ["today", "Today"],
  ["last_7_days", "Week"],
  ["this_month", "Month"],
  ["all", "All"],
];
const GROUPS: [string, string][] = [
  ["connection", "Connection"],
  ["model", "Model"],
  ["day", "Day"],
];

function useUsage(p: Params) {
  return useQuery({
    queryKey: ["usage", p.period, p.group_by],
    retry: false,
    queryFn: ({ signal }) =>
      post<Req>("get_usage", { period: p.period, group_by: p.group_by }, signal),
  });
}

function pct(part: number, whole: number): number {
  if (!(whole > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 1000) / 10));
}

function Stat({
  label,
  value,
  emphasis,
  hint,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-card p-3">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          "font-mono tabular-nums break-words",
          emphasis ? "text-xl font-semibold text-foreground" : "text-base text-foreground",
        )}
      >
        {value}
      </span>
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

function GroupBar({ value, max, label }: { value: number; max: number; label: string }) {
  const p = pct(value, max);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      <rect x="0" y="0" width={p} height="6" className="fill-primary" rx="3" ry="3" />
    </svg>
  );
}

function Tokens({ u }: { u: U }) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <Row label="Input" value={fmt(u.input_tokens)} />
        <Row label="Output" value={fmt(u.output_tokens)} />
        <Row label="Cache read" value={fmt(u.cache_read_tokens)} />
        <Row label="Cache write" value={fmt(u.cache_write_tokens)} />
        <Row label="Cache hit" value={`${(u.cache_hit_rate * 100).toFixed(1)}%`} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Row label="Requests" value={fmt(u.requests)} />
        <Row label="Errors" value={fmt(u.errors)} />
        <Row label="Rate limited" value={fmt(u.rate_limited)} />
        <Row label="Fallbacks" value={fmt(u.fallbacks)} />
        <Row label="Unpriced" value={fmt(u.unpriced_requests)} />
        <Row label="Cost" value={money(u.cost_usd)} />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border/60 pb-1 last:border-b-0 last:pb-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-mono text-sm tabular-nums text-foreground">{value}</span>
    </div>
  );
}

function Breakdown({ data }: { data: Req }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(data.groups.length / 20));
  const cursor = Math.min(page, pages - 1);
  const max = data.total.requests;
  if (data.groups.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        No activity in this period.
      </p>
    );
  }
  return (
    <>
      <Pagination page={cursor} pages={pages} onPage={setPage} />
      <ul className="flex flex-col divide-y divide-border">
        {data.groups.slice(cursor * 20, cursor * 20 + 20).map((g) => (
          <li key={g.key} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="font-mono text-sm font-medium break-all text-foreground">
                {g.key}
              </span>
              <span className="font-mono text-sm tabular-nums text-muted-foreground">
                {pct(g.usage.requests, max)}%
              </span>
            </div>
            <GroupBar
              value={g.usage.requests}
              max={max}
              label={`${g.key}: ${pct(g.usage.requests, max)}% of requests`}
            />
            <dl className="flex flex-wrap justify-between gap-2 text-xs sm:grid sm:grid-cols-3">
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted-foreground">Requests</dt>
                <dd className="font-mono tabular-nums text-foreground">{fmt(g.usage.requests)}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted-foreground">Errors</dt>
                <dd className="font-mono tabular-nums text-foreground">{fmt(g.usage.errors)}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted-foreground">Cost</dt>
                <dd className="font-mono tabular-nums text-foreground">
                  {money(g.usage.cost_usd)}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Usage() {
  const [period, setPeriod] = useState("this_month");
  const [groupBy, setGroupBy] = useState("connection");

  const q = useUsage({ period, group_by: groupBy });
  const used = q.data?.total;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Period
            </span>
            <div
              className="flex w-full flex-wrap gap-1.5"
              role="group"
              aria-label="Select time period"
            >
              {PERIODS.map(([k, l]) => (
                <Button
                  key={k}
                  type="button"
                  size="sm"
                  variant={period === k ? "default" : "outline"}
                  aria-pressed={period === k}
                  onClick={() => setPeriod(k)}
                  className="flex-1 sm:flex-none"
                >
                  {l}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="usage-group-by"
              className="text-xs font-medium uppercase tracking-wide text-muted-foreground"
            >
              Group by
            </label>
            <select
              id="usage-group-by"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-48"
            >
              {GROUPS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
        {q.data ? (
          <p className="font-mono text-xs text-muted-foreground">
            <span>{stamp(q.data.from_ms)}</span>
            {" to "}
            <span>{stamp(q.data.to_ms)}</span>
          </p>
        ) : null}
      </div>

      {q.isLoading ? (
        <p className="text-sm text-muted-foreground" role="status">
          Loading usage…
        </p>
      ) : null}

      {q.isError ? (
        <div
          className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <span className="text-sm text-foreground">Failed to load usage.</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => q.refetch()}
            aria-label="Retry loading usage"
          >
            Retry
          </Button>
        </div>
      ) : null}

      {used ? (
        <>
          <div
            className={`grid gap-2 sm:gap-3 lg:grid-cols-4 ${money(used.cost_usd).length > 10 || fmt(used.requests).length > 10 ? "sm:grid-cols-2" : "grid-cols-2"}`}
          >
            <Stat label="Cost" value={money(used.cost_usd)} emphasis />
            <Stat label="Requests" value={fmt(used.requests)} emphasis />
            <Stat
              label="Errors"
              value={fmt(used.errors)}
              hint={
                used.requests > 0 ? `${pct(used.errors, used.requests)}% of requests` : undefined
              }
            />
            <Stat label="Cache hit" value={`${(used.cache_hit_rate * 100).toFixed(1)}%`} />
          </div>

          <div className="rounded-lg border border-border bg-card p-3 sm:p-4">
            <h2 className="mb-3 text-sm font-medium text-foreground">Token & request details</h2>
            <Tokens u={used} />
          </div>

          <div className="rounded-lg border border-border bg-card p-3 sm:p-4">
            <h2 className="mb-4 text-sm font-medium">Breakdown</h2>
            {q.data && <Breakdown data={q.data} />}
          </div>
        </>
      ) : null}
    </div>
  );
}
