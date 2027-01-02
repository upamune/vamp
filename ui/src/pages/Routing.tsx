import Custom from "./Custom";
import { SelectField } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, ArrowDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import {
  type Connection,
  type Overview,
  type Policy,
  type RouteModel,
  post,
  useGraph,
} from "../api";
type PathForm = {
  model: string;
  first: string;
  first_model: string;
  second: string;
  second_model: string;
};
type PolicyForm = {
  mode: string;
  allowed_fails: number;
  cooldown_sec: number;
  sticky_enabled: boolean;
  sticky_ttl_sec: number;
};
const PAGE = 20;
const PROTOCOLS = ["openai-chat", "openai-responses", "anthropic-messages", "google-genai"];
const MODES = ["order", "smart", "least-used"];
const isEmpty = (v: string) => v.trim() === "";
const emptyPath = (model = ""): PathForm => ({
  model,
  first: "",
  first_model: "",
  second: "",
  second_model: "",
});
const toPolicy = (p: Policy): PolicyForm => ({
  mode: p.mode,
  allowed_fails: p.allowed_fails,
  cooldown_sec: p.cooldown_sec,
  sticky_enabled: p.sticky_enabled,
  sticky_ttl_sec: p.sticky_ttl_sec,
});
type ModelEntry = { detail: string; tasks: string[] };
function NameRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="row">
      <span className="muted">{label}</span>
      <span className="mono">{value == null || value === "" ? "—" : value}</span>
    </div>
  );
}
function Preview({ model, connections }: { model: RouteModel; connections: Connection[] }) {
  const conn = (id: string) => connections.find((c) => c.id === id);
  return (
    <div className="stack">
      <div className="spread">
        <span className="mono">{model.model}</span>
        <span className="meta-label">
          {model.paid_allowed ? "paid allowed" : "paid fallback off"}
        </span>
      </div>
      {model.primary ? (
        <NameRow label="primary" value={model.primary} />
      ) : (
        <p className="muted">No primary connection.</p>
      )}
      {model.routes.length === 0 ? (
        <p className="muted">No fallback steps.</p>
      ) : (
        <ol className="stack">
          {model.routes.map((s, i) => {
            const c = conn(s.connection_id);
            return (
              <li key={`${s.connection_id}-${i}`} className="panel">
                <div className="row">
                  {i > 0 ? <ArrowDown aria-hidden width={16} height={16} /> : null}
                  <span className="mono">{s.connection_id}</span>
                </div>
                <div className="grid2">
                  <NameRow label="upstream" value={s.upstream_model} />
                  <NameRow label="protocol" value={s.protocol} />
                  <NameRow
                    label="connection"
                    value={c ? `${c.provider} (${c.state})` : "unknown"}
                  />
                  <NameRow label="billing" value={s.billing} />
                  <NameRow label="reason" value={s.reason} />
                  <NameRow
                    label="translated"
                    value={s.translated == null ? "—" : s.translated ? "yes" : "no"}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div>
        <p className="muted">exclusions</p>
        {model.excluded.length === 0 ? (
          <p className="muted">None.</p>
        ) : (
          <ul className="stack">
            {model.excluded.map((e, i) => (
              <li key={`${e.connection_id}-${i}`} className="row">
                <span className="mono">{e.connection_id}</span>
                <span className="muted">{e.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
function PathEdit({
  initial,
  connections,
  onSaved,
}: {
  initial: PathForm;
  connections: Connection[];
  onSaved: () => void;
}) {
  const [form, setForm] = useState<PathForm>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const field = (k: keyof PathForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const reset = () => {
    setForm(emptyPath());
    setErr(null);
    setOk(null);
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (isEmpty(form.model) || isEmpty(form.first)) {
      setErr("Model and first connection are required.");
      return;
    }
    if (isEmpty(form.second) && !isEmpty(form.second_model)) {
      setErr("Second connection and upstream model must both be set or both empty.");
      return;
    }
    if (!confirm(`Save route for ${form.model}?`)) return;
    setBusy(true);
    setErr(null);
    setOk(null);
    try {
      await post<unknown>("save_path", {
        model: form.model.trim(),
        first: form.first.trim(),
        first_model: isEmpty(form.first_model) ? form.model.trim() : form.first_model.trim(),
        second: form.second.trim(),
        second_model: !form.second
          ? ""
          : isEmpty(form.second_model)
            ? form.model.trim()
            : form.second_model.trim(),
      });
      setOk("Route saved.");
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to save route.");
    } finally {
      setBusy(false);
    }
  }
  async function clear() {
    if (isEmpty(form.model) || !confirm(`Clear route for ${form.model}? Destructive.`)) return;
    setBusy(true);
    setErr(null);
    setOk(null);
    try {
      await post<unknown>("clear_path", { model: form.model.trim() });
      setOk("Route cleared.");
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to clear route.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack panel" onSubmit={submit}>
      <h3>Edit route</h3>
      <label>
        Model
        <Input
          value={form.model}
          onChange={field("model")}
          placeholder="canonical model"
          required
        />
      </label>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="routing-first-connection">First connection</label>
        <SelectField
          id="routing-first-connection"
          label="First connection"
          required
          value={form.first}
          placeholder="Select connection"
          options={connections.map((c) => ({ value: c.id, label: c.id + " · " + c.provider }))}
          onValueChange={(first) => setForm((f) => ({ ...f, first }))}
        />
      </div>
      <label>
        First upstream model
        <Input
          value={form.first_model}
          onChange={field("first_model")}
          placeholder="defaults to canonical"
        />
      </label>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="routing-second-connection">Second connection</label>
        <SelectField
          id="routing-second-connection"
          label="Second connection"
          value={form.second}
          options={[
            { value: "", label: "None" },
            ...connections.map((c) => ({ value: c.id, label: c.id + " · " + c.provider })),
          ]}
          onValueChange={(second) => setForm((f) => ({ ...f, second }))}
        />
      </div>
      <label>
        Second upstream model
        <Input
          value={form.second_model}
          onChange={field("second_model")}
          placeholder="defaults to canonical"
        />
      </label>
      <div className="row">
        <Button variant="default" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save route"}
        </Button>
        <Button
          variant="destructive"
          type="button"
          onClick={clear}
          disabled={busy || isEmpty(form.model)}
        >
          Clear route
        </Button>
        <Button variant="outline" type="button" onClick={reset} disabled={busy}>
          Reset
        </Button>
      </div>
      {err ? (
        <p role="alert" className="text-sm text-destructive">
          {err}
        </p>
      ) : null}
      {ok ? <p className="muted">{ok}</p> : null}
    </form>
  );
}
function DryRun({ initial, connections }: { initial: string; connections: Connection[] }) {
  const [model, setModel] = useState(initial);
  const [protocol, setProtocol] = useState(PROTOCOLS[0]);
  const [stream, setStream] = useState(false);
  const [thread, setThread] = useState("");
  const [inputTokens, setInputTokens] = useState("");
  const [maxOutput, setMaxOutput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<RouteModel | null>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (isEmpty(model)) {
      setErr("Model is required.");
      return;
    }
    setBusy(true);
    setErr(null);
    setResult(null);
    const body: Record<string, unknown> = { model: model.trim(), protocol, stream };
    if (!isEmpty(thread)) body.thread_id = thread.trim();
    if (!isEmpty(inputTokens)) body.input_tokens = Number(inputTokens);
    if (!isEmpty(maxOutput)) body.max_output_tokens = Number(maxOutput);
    try {
      setResult(await post<RouteModel>("explain_route", body));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Dry run failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack panel" onSubmit={submit}>
      <h3>Test route</h3>
      <label>
        Model
        <Input value={model} onChange={(e) => setModel(e.target.value)} required />
      </label>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="routing-protocol">Protocol</label>
        <SelectField
          id="routing-protocol"
          label="Protocol"
          value={protocol}
          options={PROTOCOLS}
          onValueChange={setProtocol}
        />
      </div>
      <label className="row flex-row!">
        <input type="checkbox" checked={stream} onChange={(e) => setStream(e.target.checked)} />{" "}
        Stream
      </label>
      <label>
        Thread ID
        <Input value={thread} onChange={(e) => setThread(e.target.value)} placeholder="optional" />
      </label>
      <label>
        Input tokens
        <Input
          type="number"
          min={0}
          value={inputTokens}
          onChange={(e) => setInputTokens(e.target.value)}
          placeholder="optional"
        />
      </label>
      <label>
        Max output tokens
        <Input
          type="number"
          min={0}
          value={maxOutput}
          onChange={(e) => setMaxOutput(e.target.value)}
          placeholder="optional"
        />
      </label>
      <Button variant="default" type="submit" disabled={busy}>
        {busy ? "Testing…" : "Run dry test"}
      </Button>
      {err ? (
        <p role="alert" className="text-sm text-destructive">
          {err}
        </p>
      ) : null}
      {result ? (
        <div className="stack">
          <p className="muted">Result</p>
          <Preview model={result} connections={connections} />
        </div>
      ) : null}
    </form>
  );
}
function PolicyEdit({ policy, onSaved }: { policy: Policy; onSaved: () => void }) {
  const [form, setForm] = useState<PolicyForm>(() => toPolicy(policy));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!confirm("Update global routing policy?")) return;
    setBusy(true);
    setErr(null);
    setOk(null);
    try {
      await post<unknown>("set_routing_policy", {
        mode: form.mode,
        allowed_fails: form.allowed_fails,
        cooldown_sec: form.cooldown_sec,
        sticky_enabled: form.sticky_enabled,
        sticky_ttl_sec: form.sticky_ttl_sec,
      });
      setOk("Policy updated.");
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to update policy.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack panel" onSubmit={submit}>
      <h3>Global routing policy</h3>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="routing-mode">Mode</label>
        <SelectField
          id="routing-mode"
          label="Mode"
          value={form.mode}
          options={MODES}
          onValueChange={(mode) => setForm((f) => ({ ...f, mode }))}
        />
      </div>
      <label>
        Allowed fails
        <Input
          type="number"
          min={1}
          max={8}
          value={String(form.allowed_fails)}
          onChange={(e) => setForm((f) => ({ ...f, allowed_fails: Number(e.target.value) }))}
        />
      </label>
      <label>
        Cooldown seconds
        <Input
          type="number"
          min={0}
          value={String(form.cooldown_sec)}
          onChange={(e) => setForm((f) => ({ ...f, cooldown_sec: Number(e.target.value) }))}
        />
      </label>
      <label className="row flex-row!">
        <input
          type="checkbox"
          checked={form.sticky_enabled}
          onChange={(e) => setForm((f) => ({ ...f, sticky_enabled: e.target.checked }))}
        />{" "}
        Sticky enabled
      </label>
      <label>
        Sticky TTL seconds
        <Input
          type="number"
          min={0}
          value={String(form.sticky_ttl_sec)}
          onChange={(e) => setForm((f) => ({ ...f, sticky_ttl_sec: Number(e.target.value) }))}
        />
      </label>
      <Button variant="default" type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save policy"}
      </Button>
      {err ? (
        <p role="alert" className="text-sm text-destructive">
          {err}
        </p>
      ) : null}
      {ok ? <p className="muted">{ok}</p> : null}
    </form>
  );
}
export default function Routing({ data }: { data: Overview }) {
  const qc = useQueryClient();
  const graph = useGraph();
  const aliasMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of data.aliases) {
      const list = map.get(a.target_model);
      if (list) list.push(a.alias);
      else map.set(a.target_model, [a.alias]);
    }
    return map;
  }, [data.aliases]);
  const entries = useMemo<ModelEntry[]>(
    () =>
      (graph.data?.models ?? []).map((m) => ({
        detail: m.model,
        tasks: aliasMap.get(m.model) ?? [],
      })),
    [graph.data, aliasMap],
  );
  const [search, setSearch] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [byAlias, setByAlias] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["overview"] });
    qc.invalidateQueries({ queryKey: ["graph"] });
  };
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return byAlias ? entries.filter((e) => e.tasks.length) : entries;
    return entries.filter((e) =>
      byAlias
        ? e.tasks.some((t) => t.toLowerCase().includes(q))
        : e.detail.toLowerCase().includes(q),
    );
  }, [entries, search, byAlias]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const slice = filtered.slice(safePage * PAGE, safePage * PAGE + PAGE);
  const ready = !graph.isPending;
  const current = graph.data?.models.find((m) => m.model === selected) ?? graph.data?.models[0];
  const resolvedModel = current?.model;
  const skeletonList = (
    <ul className="stack scroll h-44 gap-1!" aria-busy="true" aria-label="Loading models">
      {Array.from({ length: 6 }).map((_, i) => (
        <li key={i}>
          <div className="w-full h-9 rounded-md bg-muted/40 animate-pulse" aria-hidden />
        </li>
      ))}
    </ul>
  );
  return (
    <div className="stack">
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="outline"
          aria-expanded={customOpen}
          disabled={customOpen}
          onClick={() => setCustomOpen(true)}
        >
          <Link2 aria-hidden />
          Custom URL
        </Button>
      </div>
      {customOpen && <Custom data={data} onClose={() => setCustomOpen(false)} />}
      <section className="grid2">
        <div className="stack panel">
          <div className="spread">
            <h3>Models</h3>
            <span className="meta-label">{ready ? filtered.length : "…"}</span>
          </div>
          <label className="relative">
            <Search
              aria-hidden
              size={16}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              className="pl-8"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              aria-label="Search models"
              aria-controls="routing-model-list"
              placeholder="Search models"
            />
          </label>
          <label className="row flex-row!">
            <input
              type="checkbox"
              checked={byAlias}
              onChange={(e) => setByAlias(e.target.checked)}
              aria-controls="routing-model-list"
            />{" "}
            Search by task alias
          </label>
          {graph.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Failed to load graph.
            </p>
          ) : null}
          <div id="routing-model-list">
            {!ready ? (
              skeletonList
            ) : slice.length === 0 ? (
              <div className="h-44 scroll">
                <p className="muted">No models.</p>
              </div>
            ) : (
              <ul className="stack scroll h-44 gap-1!">
                {slice.map((e) => (
                  <li key={e.detail}>
                    <Button
                      type="button"
                      variant={resolvedModel === e.detail ? "secondary" : "ghost"}
                      className="w-full justify-start truncate"
                      onClick={() => setSelected(e.detail)}
                      aria-pressed={resolvedModel === e.detail}
                      title={e.detail}
                    >
                      <span title={e.detail} className="mono truncate">
                        {byAlias && e.tasks.length ? e.tasks.join(", ") + " · " : ""}
                        {e.detail}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="spread">
            <Button
              variant="outline"
              type="button"
              onClick={() => setPage(Math.max(0, safePage - 1))}
              disabled={!ready || safePage === 0}
              aria-label="Previous page"
            >
              <ChevronLeft aria-hidden width={16} height={16} /> Prev
            </Button>
            <span className="muted">
              {ready ? safePage + 1 : "–"} / {ready ? totalPages : "–"}
            </span>
            <Button
              variant="outline"
              type="button"
              onClick={() => setPage(Math.min(totalPages - 1, safePage + 1))}
              disabled={!ready || safePage >= totalPages - 1}
              aria-label="Next page"
            >
              Next <ChevronRight aria-hidden width={16} height={16} />
            </Button>
          </div>
        </div>
        <div className="stack">
          <div className="panel min-h-[27rem] sm:min-h-[22rem]">
            {!ready ? (
              <div className="stack" aria-busy="true" aria-label="Loading route preview">
                <div className="spread">
                  <div
                    className="h-4 w-40 max-w-full rounded bg-muted/40 animate-pulse"
                    aria-hidden
                  />
                  <div className="h-5 w-24 rounded bg-muted/40 animate-pulse" aria-hidden />
                </div>
                <div
                  className="h-4 w-56 max-w-full rounded bg-muted/40 animate-pulse"
                  aria-hidden
                />
                <div className="panel">
                  <div className="h-4 w-32 rounded bg-muted/40 animate-pulse" aria-hidden />
                  <div className="grid2 mt-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-3 w-full rounded bg-muted/40 animate-pulse"
                        aria-hidden
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : current ? (
              <Preview model={current} connections={data.connections} />
            ) : (
              <p className="muted">Select a model to preview its route.</p>
            )}
          </div>
        </div>
      </section>
      <section className="grid2">
        {!ready ? (
          <div className="stack panel" aria-busy="true" aria-label="Loading route editor">
            <h3>Edit route</h3>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="stack">
                <div className="h-3 w-24 rounded bg-muted/40 animate-pulse" aria-hidden />
                <div className="h-9 w-full rounded-md bg-muted/40 animate-pulse" aria-hidden />
              </div>
            ))}
            <div className="row">
              <div className="h-9 w-28 rounded-md bg-muted/40 animate-pulse" aria-hidden />
              <div className="h-9 w-28 rounded-md bg-muted/40 animate-pulse" aria-hidden />
              <div className="h-9 w-20 rounded-md bg-muted/40 animate-pulse" aria-hidden />
            </div>
          </div>
        ) : (
          <PathEdit
            key={"edit-" + (current?.model ?? "none")}
            initial={
              (current && data.paths.find((p) => p.model === current.model)) ??
              emptyPath(current?.model ?? "")
            }
            connections={data.connections}
            onSaved={refresh}
          />
        )}
        {!ready ? (
          <div className="stack panel" aria-busy="true" aria-label="Loading route tester">
            <h3>Test route</h3>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="stack">
                <div className="h-3 w-24 rounded bg-muted/40 animate-pulse" aria-hidden />
                <div className="h-9 w-full rounded-md bg-muted/40 animate-pulse" aria-hidden />
              </div>
            ))}
            <div className="h-9 w-32 rounded-md bg-muted/40 animate-pulse" aria-hidden />
          </div>
        ) : (
          <DryRun
            connections={data.connections}
            key={current?.model ?? "none"}
            initial={current?.model ?? ""}
          />
        )}
      </section>
      <section className="grid2">
        <PolicyEdit policy={data.policy} onSaved={refresh} />
      </section>
    </div>
  );
}
