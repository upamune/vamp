import { ConnectionStatus, ProviderIcon } from "@/components/connection";
import { Pagination } from "@/components/pagination";
import Advanced from "./Advanced";
import Custom from "./Custom";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Gauge,
  Pencil,
  Pause,
  Play,
  Plus,
  Search,
  ShieldQuestion,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmt, money, post, stamp, type Connection, type Overview } from "../api";

const num = (v: string): number | undefined => (v.trim() === "" ? undefined : Number(v));

function useErr(): [string, (m: string) => void, (e: unknown) => void] {
  const [err, setErr] = useState("");
  return [err, setErr, (e: unknown) => setErr(e instanceof Error ? e.message : String(e))];
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid grid-cols-1 gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ErrAlert({ msg }: { msg: string }) {
  return msg ? (
    <p
      role="alert"
      className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {msg}
    </p>
  ) : null;
}

function Section({ name }: { name: string }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{name}</h2>
  );
}

type Panel = { kind: "limits" | "probe"; conn: Connection };
type Editor = { open: boolean; advanced?: boolean; conn?: Connection };
type Attempt = {
  upstream_model: string;
  connection_id: string;
  status: number | null;
  error: string | null;
  latency_ms: number;
};
type Excluded = { connection_id: string; reason: string };
type ProbeResult = { attempts: Attempt[]; excluded: Excluded[] };

type Props = { data: Overview };

export default function Connections({ data }: Props) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr, setErrFrom] = useErr();
  const [editor, setEditor] = useState<Editor>({ open: false });
  const [panel, setPanel] = useState<Panel | null>(null);
  const [probe, setProbe] = useState<ProbeResult | null>(null);

  const refresh = async () => {
    await qc.invalidateQueries();
  };

  const run = async (key: string, action: string, body: object) => {
    setBusy(key);
    setErr("");
    try {
      await post(action, body);
      await refresh();
      return true;
    } catch (e) {
      setErrFrom(e);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return data.connections.filter(
      (c) => !t || c.id.toLowerCase().includes(t) || c.provider.toLowerCase().includes(t),
    );
  }, [data.connections, q]);

  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(list.length / 20));
  const cursor = Math.min(page, pages - 1);
  const maxPriority = useMemo(
    () => data.connections.reduce((m, c) => Math.max(m, c.priority), 0),
    [data.connections],
  );

  const pause = (c: Connection) => {
    const raw = prompt(
      `Pause ${c.id} for how many seconds? Leave blank to pause indefinitely.`,
      "",
    );
    if (raw === null) return;
    const body: { id: string; action: "pause"; pause_seconds?: number } = {
      id: c.id,
      action: "pause",
    };
    const n = num(raw);
    if (n !== undefined) {
      if (!Number.isSafeInteger(n) || n < 1)
        return setErr("Enter a positive whole number of seconds.");
      body.pause_seconds = n;
    }
    void run("pause-" + c.id, "set_connection_state", body);
  };

  const resume = (c: Connection) =>
    void run("resume-" + c.id, "set_connection_state", { id: c.id, action: "resume" });

  const remove = (c: Connection) => {
    if (confirm(`Remove ${c.id} from routing? The credential stays registered.`)) {
      void run("rm-" + c.id, "remove_connection", { id: c.id });
    }
  };

  const reprioritize = (c: Connection, delta: number) => {
    const next = Math.max(0, c.priority + delta);
    if (next === c.priority) return;
    void run("pri-" + c.id, "set_priority", { id: c.id, priority: next });
  };

  const openEditor = (conn?: Connection) => {
    setProbe(null);
    setPanel(null);
    setEditor({ open: true, conn, advanced: conn ? !conn.custom_models.length : false });
  };

  const openAdvanced = () => {
    setProbe(null);
    setPanel(null);
    setEditor({ open: true, advanced: true });
  };

  const closeEditor = () => setEditor({ open: false });

  const openLimits = (c: Connection) => {
    setProbe(null);
    setPanel({ kind: "limits", conn: c });
  };

  const openProbe = (c: Connection) => {
    setProbe(null);
    setPanel({ kind: "probe", conn: c });
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full max-w-sm">
          <Search
            aria-hidden
            size={16}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Search connections"
            placeholder="Search id or provider"
            value={q}
            onChange={(e) => {
              setPage(0);
              setQ(e.target.value);
            }}
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={openAdvanced}>
            Use credential
          </Button>
          <Button type="button" variant="default" onClick={() => openEditor()}>
            <Plus aria-hidden size={16} /> Add connection
          </Button>
        </div>
      </div>
      <ErrAlert msg={err} />
      {editor.open && editor.advanced && (
        <div key={editor.conn?.id ?? "new-advanced"}>
          <Advanced data={data} connection={editor.conn} onClose={closeEditor} />
        </div>
      )}
      {editor.open && !editor.advanced && (
        <div key={editor.conn?.id ?? "new-custom"}>
          <Custom data={data} connection={editor.conn} onClose={closeEditor} />
        </div>
      )}
      {panel?.kind === "limits" && (
        <LimitsPanel
          key={"limits-" + panel.conn.id}
          conn={panel.conn}
          onClose={() => setPanel(null)}
          onSave={(body) =>
            run("lim-" + panel.conn.id, "set_account_limits", {
              connection_id: panel.conn.id,
              ...body,
            })
          }
          busy={busy !== null}
        />
      )}
      {panel?.kind === "probe" && (
        <ProbePanel
          key={"probe-" + panel.conn.id}
          conn={panel.conn}
          onClose={() => {
            setProbe(null);
            setPanel(null);
          }}
          result={probe}
          setResult={setProbe}
          onRun={async (body) => {
            setBusy("probe");
            setErr("");
            try {
              setProbe(
                await post<ProbeResult>("check_access", { connection_id: panel.conn.id, ...body }),
              );
              await refresh();
            } catch (e) {
              setErrFrom(e);
            } finally {
              setBusy(null);
            }
          }}
          busy={busy !== null}
        />
      )}
      {list.length === 0 && (
        <p className="text-sm text-muted-foreground">No connections matched.</p>
      )}
      <Pagination page={cursor} pages={pages} onPage={setPage} />{" "}
      <div className="grid grid-cols-1 gap-2">
        {list.slice(cursor * 20, cursor * 20 + 20).map((c) => {
          const disabled = c.state === "disabled";
          const paused = c.state === "paused";
          const rowBusy = busy !== null;
          return (
            <div key={c.id} className="rounded-lg border border-border bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap min-w-0 items-center gap-2">
                  <div className="flex items-center gap-2">
                    <ProviderIcon provider={c.provider} />
                    <strong className="font-mono text-sm wrap-anywhere">{c.id}</strong>
                  </div>
                  <ConnectionStatus state={c.auth_error ? "auth_error" : c.state} />
                  <span className="text-xs text-muted-foreground">{c.billing}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={rowBusy || c.priority === 0}
                    onClick={() => reprioritize(c, -1)}
                    aria-label="Raise priority"
                  >
                    <ArrowUp aria-hidden size={16} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={rowBusy || c.priority >= maxPriority}
                    onClick={() => reprioritize(c, 1)}
                    aria-label="Lower priority"
                  >
                    <ArrowDown aria-hidden size={16} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={rowBusy}
                    onClick={() =>
                      run("state-" + c.id, "set_connection_state", {
                        id: c.id,
                        action: disabled ? "activate" : "deactivate",
                      })
                    }
                  >
                    {disabled ? "Activate" : "Deactivate"}
                  </Button>
                  {!disabled && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={rowBusy}
                      onClick={() => (paused ? resume(c) : pause(c))}
                    >
                      {paused ? <Play aria-hidden size={16} /> : <Pause aria-hidden size={16} />}
                      {paused ? "Resume" : "Pause"}
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="outline" onClick={() => openLimits(c)}>
                    <Gauge aria-hidden size={16} /> Limits
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => openProbe(c)}>
                    <ShieldQuestion aria-hidden size={16} /> Test
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => openEditor(c)}>
                    <Pencil aria-hidden size={16} /> Edit
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={rowBusy}
                    onClick={() => remove(c)}
                  >
                    <Trash2 aria-hidden size={16} /> Remove
                  </Button>
                </div>
              </div>

              <div className="mt-2 grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
                <span>
                  Provider: <span className="font-mono">{c.provider}</span> ·{" "}
                  <span className="font-mono">{c.protocol}</span>
                </span>
                <span>
                  Credential:{" "}
                  <span className="font-mono">
                    {c.credential ? c.credential.preview : "No key"}
                  </span>
                </span>
                <span>
                  Priority: {c.priority}
                  {c.pause_until_ms ? ` · resumes ${stamp(c.pause_until_ms)}` : ""}
                </span>
                <span>
                  This month: {fmt(c.month.requests)} req · {fmt(c.month.input_tokens)} in /{" "}
                  {fmt(c.month.output_tokens)} out · {money(c.month.cost_usd)}
                </span>
              </div>

              {(c.limits.rpm ||
                c.limits.itpm ||
                c.limits.otpm ||
                c.limits.daily_budget_usd ||
                c.limits.monthly_budget_usd) && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Limits: {c.limits.rpm ? `${c.limits.rpm} rpm ` : ""}
                  {c.limits.itpm ? `${fmt(c.limits.itpm)} itpm ` : ""}
                  {c.limits.otpm ? `${fmt(c.limits.otpm)} otpm ` : ""}
                  {c.limits.daily_budget_usd != null
                    ? `· daily ${money(c.limits.daily_budget_usd)} `
                    : ""}
                  {c.limits.monthly_budget_usd != null
                    ? `· monthly ${money(c.limits.monthly_budget_usd)}`
                    : ""}
                </p>
              )}

              {c.cooldowns.map((cd) => (
                <p key={cd.model} className="mt-1 font-mono text-xs text-destructive">
                  {cd.model} · {cd.status} {cd.until_ms ? stamp(cd.until_ms) : ""}
                </p>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LimitsPanel({
  conn,
  onClose,
  onSave,
  busy,
}: {
  conn: Connection;
  onClose: () => void;
  onSave: (b: object) => void;
  busy: boolean;
}) {
  const [f, setF] = useState({
    rpm: conn.limits.rpm?.toString() ?? "",
    itpm: conn.limits.itpm?.toString() ?? "",
    otpm: conn.limits.otpm?.toString() ?? "",
    daily_budget_usd: conn.limits.daily_budget_usd?.toString() ?? "",
    monthly_budget_usd: conn.limits.monthly_budget_usd?.toString() ?? "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b: Record<string, number | null> = {};
    for (const k of Object.keys(f) as (keyof typeof f)[]) {
      const v = num(f[k]);
      b[k] = v === undefined || Number.isNaN(v) ? null : v;
    }
    onSave(b);
  };
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <Section name={"Limits · " + conn.id} />
      <form className="mt-2 grid gap-2" onSubmit={submit}>
        <p className="text-xs text-muted-foreground">Leave blank to remove a limit.</p>
        {(
          [
            ["daily_budget_usd", "Daily USD"],
            ["monthly_budget_usd", "Monthly USD"],
            ["rpm", "RPM"],
            ["itpm", "Input tokens / min"],
            ["otpm", "Output tokens / min"],
          ] as const
        ).map(([k, l]) => (
          <Field key={k} label={l}>
            <Input type="number" min="0" step="any" id={k} value={f[k]} onChange={set(k)} />
          </Field>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Save limits
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}

function ProbePanel({
  conn,
  onClose,
  result,
  setResult,
  onRun,
  busy,
}: {
  conn: Connection;
  onClose: () => void;
  result: ProbeResult | null;
  setResult: (r: ProbeResult | null) => void;
  onRun: (b: object) => void;
  busy: boolean;
}) {
  const [model, setModel] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!confirm(`Send a real probe request for ${conn.id}? It may incur charges.`)) return;
    setResult(null);
    onRun(model.trim() ? { model: model.trim() } : {});
  };
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <Section name={"Test access · " + conn.id} />
      <p role="note" className="mt-2 text-sm text-warning">
        A real request may incur charges.
      </p>
      <form className="mt-2 grid gap-2" onSubmit={submit}>
        <Field label="Model (optional)">
          <Input
            id="probe-model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="auto"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Send probe
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setResult(null);
              onClose();
            }}
          >
            Close
          </Button>
        </div>
      </form>
      {result && result.attempts.length > 0 && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 pr-2">Upstream</th>
                <th className="py-1 pr-2">Via</th>
                <th className="py-1 pr-2">Status</th>
                <th className="py-1 pr-2">Error</th>
                <th className="py-1 pr-2">ms</th>
              </tr>
            </thead>
            <tbody>
              {result.attempts.map((a, i) => (
                <tr key={i}>
                  <td className="py-1 pr-2 font-mono">{a.upstream_model}</td>
                  <td className="py-1 pr-2 font-mono">{a.connection_id}</td>
                  <td className="py-1 pr-2">{a.status ?? "—"}</td>
                  <td className="py-1 pr-2 text-muted-foreground">{a.error ?? "—"}</td>
                  <td className="py-1 pr-2">{a.latency_ms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result && result.excluded.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Excluded: {result.excluded.map((x) => `${x.connection_id} (${x.reason})`).join(", ")}
        </p>
      )}
    </div>
  );
}
