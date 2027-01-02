import { useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, RotateCw, Ban, Copy, Check, Search, Plus, X, AlertTriangle } from "lucide-react";
import { post, useGraph, fmt, money, stamp, type Overview, type RouteModel } from "../api";
import { useClipboard } from "@mantine/hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = { data: Overview };
type Scope = "all" | "restricted";
type Form = {
  id: string;
  days: number;
  scope: Scope;
  models: string[];
  connections: string[];
  rpm: number;
  tpm: number;
  concurrent: number;
  monthly_cents: number;
  allow_paid_fallback: boolean;
};
const DEF: Form = {
  id: "",
  days: 30,
  scope: "restricted",
  models: [],
  connections: [],
  rpm: 30,
  tpm: 100000,
  concurrent: 2,
  monthly_cents: 0,
  allow_paid_fallback: false,
};
const MAXM = 128,
  MAXC = 64,
  LISTCAP = 100;
const num = (v: string, min = 0) => Math.max(min, Number(v) || 0);

export default function Keys({ data }: Props) {
  const qc = useQueryClient();
  const g = useGraph();
  const models = useMemo<RouteModel[]>(() => g.data?.models ?? [], [g.data]);
  const [form, setF] = useState<Form>(DEF);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [action, setA] = useState<{ kind: "rotate" | "revoke"; id: string } | null>(null);
  const [q, setQ] = useState("");
  const [connQ, setConnQ] = useState("");
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((f) => ({ ...f, [k]: v }));

  const eligible = useMemo(() => {
    if (form.scope === "all") return [] as string[];
    const ids = new Set<string>();
    for (const m of models) {
      if (!form.models.includes(m.model)) continue;
      for (const s of m.routes) ids.add(s.connection_id);
    }
    return data.connections.filter((c) => ids.has(c.id)).map((c) => c.id);
  }, [form.scope, form.models, models, data.connections]);
  const coverage = useMemo(() => {
    if (form.scope === "all") return { missing: [] as string[], paid: false };
    const missing: string[] = [];
    let paid = false;
    for (const name of form.models) {
      const m = models.find((x) => x.model === name);
      if (!m) {
        missing.push(name);
        continue;
      }
      if (!m.routes.some((s) => form.connections.includes(s.connection_id))) missing.push(name);
      if (!paid && (m.paid_allowed || m.routes.some((s) => s.billing === "paid"))) paid = true;
    }
    return { missing, paid };
  }, [form.scope, form.models, form.connections, models]);
  const canSubmit =
    !pending &&
    form.id.trim().length > 0 &&
    (form.scope === "all" ||
      (form.models.length > 0 && form.connections.length > 0 && coverage.missing.length === 0));

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["overview"] });
    await qc.invalidateQueries({ queryKey: ["graph"] });
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setErr(null);
    setPending(true);
    try {
      const body: Record<string, unknown> = {
        id: form.id.trim(),
        days: form.days,
        scope: form.scope,
        rpm: form.rpm,
        tpm: form.tpm,
        concurrent: form.concurrent,
        monthly_cents: form.monthly_cents,
        allow_paid_fallback: form.allow_paid_fallback,
      };
      if (form.scope === "restricted") {
        body.models = form.models.join("\n");
        body.connections = form.connections.join("\n");
      }
      const res = await post<{ key: string }>("create_key", body);
      setSecret(res.key);
      setF(DEF);
      setOpen(false);
      setQ("");
      setConnQ("");
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  }
  async function confirmAction() {
    if (!action) return;
    setErr(null);
    setPending(true);
    try {
      if (action.kind === "rotate") {
        const res = await post<{ key: string }>("rotate_key", { id: action.id });
        setSecret(res.key);
      } else {
        await post<unknown>("revoke_key", { id: action.id });
      }
      setA(null);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  }
  function toggleModel(name: string, on: boolean) {
    setF((f) => {
      const next = on ? [...f.models, name] : f.models.filter((x) => x !== name);
      // reset ineligible connections when a model is deselected
      let conns = f.connections;
      if (!on) {
        const stillEligible = new Set<string>();
        for (const m of models) {
          if (!next.includes(m.model)) continue;
          for (const s of m.routes) stillEligible.add(s.connection_id);
        }
        conns = conns.filter((id) => stillEligible.has(id));
      }
      return { ...f, models: next, connections: conns };
    });
  }

  // Only one op visible at a time: secret > confirm > create form
  const showCreate = open && !secret && !action;
  const mt = models
    .filter((m) => m.model.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, LISTCAP);
  const ct = eligible
    .map((id) => data.connections.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => !!c)
    .filter((c) => {
      const t = connQ.trim().toLowerCase();
      return !t || c.id.toLowerCase().includes(t) || c.provider.toLowerCase().includes(t);
    })
    .slice(0, LISTCAP);

  return (
    <div className="flex flex-col gap-4">
      {err && (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {err}
        </div>
      )}

      {secret && <SecretPanel value={secret} onDone={() => setSecret(null)} />}

      {action && !secret && (
        <section className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {action.kind === "rotate" ? (
              <RotateCw aria-hidden="true" size={16} />
            ) : (
              <Ban aria-hidden="true" size={16} />
            )}
            Confirm {action.kind} key
          </h2>
          <p className="text-sm">
            Are you sure you want to {action.kind} key{" "}
            <span className="mono break-all">{action.id}</span>?{" "}
            {action.kind === "revoke"
              ? "This cannot be undone."
              : "The current key will stop working."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={action.kind === "revoke" ? "destructive" : "default"}
              disabled={pending}
              onClick={confirmAction}
            >
              {pending ? "Working…" : `Yes, ${action.kind}`}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setA(null)}>
              Cancel
            </Button>
          </div>
        </section>
      )}

      {!secret && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <KeyRound aria-hidden="true" size={16} /> API keys
            </h2>
            {!showCreate && !action && (
              <Button type="button" variant="default" onClick={() => setOpen(true)}>
                <Plus aria-hidden="true" size={14} /> New key
              </Button>
            )}
          </div>
          {data.keys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No keys yet.</p>
          ) : (
            <div className="max-h-[28rem] overflow-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="text-left">
                    <th className="p-2 font-medium">ID</th>
                    <th className="p-2 font-medium">Status</th>
                    <th className="p-2 font-medium">Expires</th>
                    <th className="p-2 font-medium">Scope</th>
                    <th className="p-2 font-medium">Limits</th>
                    <th className="p-2 font-medium">Usage</th>
                    <th className="p-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.keys.map((k) => {
                    const expired = k.expires_ms > 0 && k.expires_ms <= data.at_ms;
                    const status = k.revoked ? (
                      <span className="text-xs text-destructive">revoked</span>
                    ) : expired ? (
                      <span className="text-xs text-muted-foreground">expired</span>
                    ) : (
                      <span className="text-xs text-success">active</span>
                    );
                    return (
                      <tr key={k.id} className="border-t">
                        <td className="p-2 mono min-w-0 max-w-[16rem] break-all">{k.id}</td>
                        <td className="p-2">{status}</td>
                        <td className="p-2 whitespace-nowrap">
                          {k.expires_ms > 0 ? stamp(k.expires_ms) : "Never"}
                        </td>
                        <td className="p-2 text-xs">
                          {k.all_models
                            ? "All models"
                            : `${k.policy.models.length} models / ${k.policy.connections.length} conns`}
                        </td>
                        <td className="p-2 text-xs text-muted-foreground whitespace-nowrap">
                          {fmt(k.policy.rpm)} rpm ·{" "}
                          {k.policy.tpm === 0 ? "Unlimited TPM" : `${fmt(k.policy.tpm)} tpm`} ·{" "}
                          {fmt(k.policy.concurrent)} conc
                          {k.policy.monthly_micros > 0
                            ? ` · ${money(k.policy.monthly_micros / 1e6)}/mo`
                            : ""}
                        </td>
                        <td className="p-2 whitespace-nowrap">
                          {fmt(k.requests)} req{k.micros > 0 ? ` · ${money(k.micros / 1e6)}` : ""}
                          {k.denied > 0 && (
                            <span className="ml-2 text-xs text-destructive">
                              {fmt(k.denied)} denied
                            </span>
                          )}
                        </td>
                        <td className="p-2">
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={pending || k.revoked}
                              onClick={() => setA({ kind: "rotate", id: k.id })}
                            >
                              <RotateCw aria-hidden="true" size={14} /> Rotate
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              disabled={pending || k.revoked}
                              onClick={() => setA({ kind: "revoke", id: k.id })}
                            >
                              <Ban aria-hidden="true" size={14} /> Revoke
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {showCreate && (
        <section className="flex flex-col gap-4 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <KeyRound aria-hidden="true" size={16} /> Create key
            </h2>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setOpen(false);
                setF(DEF);
                setQ("");
                setConnQ("");
              }}
            >
              <X aria-hidden="true" size={14} /> Cancel
            </Button>
          </div>
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="k-id" className="text-sm font-medium">
                  Key ID
                </label>
                <Input
                  id="k-id"
                  maxLength={128}
                  className="mono"
                  value={form.id}
                  onChange={(e) => set("id", e.target.value)}
                  placeholder="e.g. laptop-2024"
                  autoComplete="off"
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="k-days" className="text-sm font-medium">
                  Expiry in days (1–365 or 0 for never)
                </label>
                <Input
                  id="k-days"
                  max={365}
                  type="number"
                  min={0}
                  value={String(form.days)}
                  onChange={(e) => set("days", num(e.target.value))}
                />
              </div>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">Scope</legend>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex flex-row! items-center gap-2">
                  <input
                    type="radio"
                    name="scope"
                    checked={form.scope === "all"}
                    onChange={() => set("scope", "all")}
                  />{" "}
                  All models
                </label>
                <label className="flex flex-row! items-center gap-2">
                  <input
                    type="radio"
                    name="scope"
                    checked={form.scope === "restricted"}
                    onChange={() => set("scope", "restricted")}
                  />{" "}
                  Restricted
                </label>
              </div>
            </fieldset>

            {form.scope === "all" && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 p-3 text-sm text-warning"
              >
                <AlertTriangle aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
                <span>
                  <strong>Warning:</strong> This key allows <em>all models</em>,{" "}
                  <em>paid routes</em> and <em>no limits</em> — unless restricted separately.
                  Restricted-only fields are hidden.
                </span>
              </div>
            )}

            {form.scope === "restricted" && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="k-mq" className="text-sm font-medium">
                      Models ({form.models.length}/{MAXM})
                    </label>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Search aria-hidden="true" size={14} />
                      <Input
                        id="k-mq"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="filter"
                        className="h-8 w-36"
                      />
                    </div>
                  </div>
                  <div className="max-h-64 overflow-y-auto rounded-md border p-2">
                    {mt.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No models.</p>
                    ) : (
                      mt.map((m) => {
                        const checked = form.models.includes(m.model);
                        const disabled = !checked && form.models.length >= MAXM;
                        return (
                          <label key={m.model} className="flex flex-row! items-center gap-2 py-1">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={(e) => toggleModel(m.model, e.target.checked)}
                            />
                            <span className="mono min-w-0 wrap-anywhere">{m.model}</span>
                            {m.paid_allowed && <span className="text-xs text-warning">paid</span>}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="k-cq" className="text-sm font-medium">
                      Connections ({form.connections.length}/{MAXC})
                    </label>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Search aria-hidden="true" size={14} />
                      <Input
                        id="k-cq"
                        value={connQ}
                        onChange={(e) => setConnQ(e.target.value)}
                        placeholder="filter"
                        className="h-8 w-36"
                      />
                    </div>
                  </div>
                  <div className="max-h-64 overflow-y-auto rounded-md border p-2">
                    {eligible.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        Select models to list eligible connections.
                      </p>
                    ) : ct.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No matching connections.</p>
                    ) : (
                      ct.map((c) => {
                        const checked = form.connections.includes(c.id);
                        const disabled = !checked && form.connections.length >= MAXC;
                        return (
                          <label key={c.id} className="flex flex-row! items-center gap-2 py-1">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={(e) =>
                                set(
                                  "connections",
                                  e.target.checked
                                    ? [...form.connections, c.id]
                                    : form.connections.filter((x) => x !== c.id),
                                )
                              }
                            />
                            <span className="mono min-w-0 wrap-anywhere">{c.id}</span>
                            <span className="text-xs text-muted-foreground">{c.provider}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {form.scope === "restricted" && coverage.missing.length > 0 && (
              <p role="alert" className="text-sm text-red-700">
                Uncovered models: <span className="mono">{coverage.missing.join(", ")}</span>
              </p>
            )}
            {form.scope === "restricted" && coverage.paid && (
              <p role="status" className="flex items-center gap-2 text-sm text-warning">
                <AlertTriangle aria-hidden="true" size={14} /> Warning: includes models that may
                route to paid billing.
              </p>
            )}

            {form.scope === "restricted" && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="k-rpm" className="text-sm font-medium">
                      RPM (min 1)
                    </label>
                    <Input
                      id="k-rpm"
                      type="number"
                      min={1}
                      value={String(form.rpm)}
                      onChange={(e) => set("rpm", num(e.target.value, 1))}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="k-tpm" className="text-sm font-medium">
                      TPM (0 for unlimited)
                    </label>
                    <Input
                      id="k-tpm"
                      type="number"
                      min={0}
                      max={1_000_000_000}
                      value={String(form.tpm)}
                      onChange={(e) => set("tpm", Math.min(1_000_000_000, num(e.target.value)))}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="k-conc" className="text-sm font-medium">
                      Concurrent (min 1)
                    </label>
                    <Input
                      id="k-conc"
                      type="number"
                      min={1}
                      value={String(form.concurrent)}
                      onChange={(e) => set("concurrent", num(e.target.value, 1))}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="k-mc" className="text-sm font-medium">
                      Monthly budget (cents)
                    </label>
                    <Input
                      id="k-mc"
                      type="number"
                      min={0}
                      value={String(form.monthly_cents)}
                      onChange={(e) => set("monthly_cents", num(e.target.value))}
                    />
                  </div>
                </div>
                <label className="flex flex-row! items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.allow_paid_fallback}
                    onChange={(e) => set("allow_paid_fallback", e.target.checked)}
                  />{" "}
                  Allow paid fallback
                </label>
              </>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="default" disabled={!canSubmit}>
                {pending ? "Creating…" : "Create key"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setOpen(false);
                  setF(DEF);
                  setQ("");
                  setConnQ("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

function SecretPanel({ value, onDone }: { value: string; onDone: () => void }) {
  const { copied, copy } = useClipboard();
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-emerald-400 bg-emerald-500/10 p-4">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Check aria-hidden="true" size={16} /> Key issued — copy now
      </h2>
      <p className="text-sm text-muted-foreground">
        This secret will not be shown again. Click <strong>Done</strong> to clear it.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Issued API key"
          autoComplete="off"
          readOnly
          className="mono min-w-0 grow"
          value={value}
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button
          type="button"
          className="min-w-24"
          aria-live="polite"
          variant="outline"
          onClick={() => copy(value)}
        >
          {copied ? (
            <>
              <Check aria-hidden="true" size={14} /> Copied
            </>
          ) : (
            <>
              <Copy aria-hidden="true" size={14} /> Copy
            </>
          )}
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="default" onClick={onDone}>
          Done
        </Button>
      </div>
    </section>
  );
}
