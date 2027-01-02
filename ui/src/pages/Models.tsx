import { Pagination } from "@/components/pagination";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pin, ArrowUp, ArrowDown, PinOff, Plus, Trash2, Search } from "lucide-react";
import { type Overview, type RouteModel, post, useGraph } from "../api";
const PAGE = 25;
const FEATURES = ["default", "coding", "review", "quick"];
function errText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
function uniqueEfforts(efforts: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of ["auto", ...efforts]) {
    if (!seen.has(e)) {
      seen.add(e);
      out.push(e);
    }
  }
  return out;
}
function EffortSelect({
  value,
  options,
  onChange,
  name,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  name: string;
}) {
  return (
    <select
      name={name}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Effort"
    >
      {options.map((x) => (
        <option key={x} value={x}>
          {x}
        </option>
      ))}
    </select>
  );
}
function PinnedRow({
  m,
  index,
  count,
  savedEffort,
  efforts,
  onWrite,
  pending,
}: {
  m: RouteModel;
  index: number;
  count: number;
  savedEffort: string | null;
  efforts: string[];
  onWrite: (action: string, effort?: string) => void;
  pending: boolean;
}) {
  const options = uniqueEfforts(efforts);
  const initial = savedEffort && options.includes(savedEffort) ? savedEffort : options[0];
  const [effort, setEffort] = useState(initial);

  return (
    <div className="spread gap-2 items-center border-b border-border py-2 last:border-0">
      <span className="mono truncate" title={m.model}>
        {m.model}
      </span>
      <div className="row">
        <EffortSelect
          name={`eff-${m.model}`}
          value={effort}
          options={options}
          onChange={setEffort}
        />
        <Button
          variant="outline"
          disabled={pending}
          title="Set effort"
          onClick={() => onWrite("effort", effort)}
        >
          Set effort
        </Button>
        <Button
          variant="outline"
          disabled={pending || index <= 0}
          aria-label={`Move ${m.model} up`}
          onClick={() => onWrite("up")}
        >
          <ArrowUp aria-hidden />
        </Button>
        <Button
          variant="outline"
          disabled={pending || index >= count - 1}
          aria-label={`Move ${m.model} down`}
          onClick={() => onWrite("down")}
        >
          <ArrowDown aria-hidden />
        </Button>
        <Button
          variant="destructive"
          disabled={pending}
          aria-label={`Unpin ${m.model}`}
          onClick={() => {
            if (confirm(`Unpin ${m.model}?`)) onWrite("unpin");
          }}
        >
          <PinOff aria-hidden />
        </Button>
      </div>
    </div>
  );
}
function PinPanel({
  data,
  models,
  onWrite,
  pending,
}: {
  data: Overview;
  models: RouteModel[];
  onWrite: (model: string, action: string, effort?: string) => void;
  pending: boolean;
}) {
  const pins = data.pins ?? [];
  const map = new Map(models.map((m) => [m.model, m]));
  const rows = pins.map((p) => ({
    pin: p,
    model: map.get(p.model) ?? {
      model: p.model,
      efforts: [],
      primary: null,
      paid_allowed: false,
      routes: [],
      excluded: [],
    },
  }));
  return (
    <section className="panel stack" aria-label="Pinned models">
      <h3 className="font-semibold">Pinned models</h3>
      {rows.length === 0 && <p className="muted">No pinned models.</p>}
      {rows.map(({ pin, model }, i) => (
        <PinnedRow
          key={model.model + ":" + pin.effort}
          m={model}
          index={i}
          count={rows.length}
          savedEffort={pin.effort}
          efforts={model.efforts}
          pending={pending}
          onWrite={(a, e) => onWrite(model.model, a, e)}
        />
      ))}
    </section>
  );
}
function UnpinnedPicker({
  models,
  pinned,
  onPin,
  pending,
}: {
  models: RouteModel[];
  pinned: Set<string>;
  onPin: (m: string) => void;
  pending: boolean;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [model, setModel] = useState("");
  const list = models.filter(
    (m) => !pinned.has(m.model) && m.model.toLowerCase().includes(q.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const slice = list.slice(cur * PAGE, cur * PAGE + PAGE);
  return (
    <section className="panel stack" aria-label="Pin a model">
      <h3 className="font-semibold">Pin a model</h3>
      <label className="relative">
        <Search
          aria-hidden
          size={16}
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          className="pl-8"
          aria-label="Filter"
          value={q}
          placeholder="Search models"
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
      </label>
      <div className="scroll h-40">
        {slice.map((m) => (
          <label key={m.model} className="row flex-nowrap! gap-2 py-1">
            <input
              type="radio"
              name="pinpick"
              checked={model === m.model}
              onChange={() => setModel(m.model)}
            />
            <span className="mono flex-1" title={m.model}>
              {m.model}
            </span>
          </label>
        ))}
        {slice.length === 0 && <p className="muted">No matching models.</p>}
      </div>
      <div className="spread">
        <div className="row">
          <Button variant="outline" disabled={cur <= 0} onClick={() => setPage(cur - 1)}>
            Prev
          </Button>
          <span className="muted">
            {cur + 1} / {pages}
          </span>
          <Button variant="outline" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>
            Next
          </Button>
        </div>
        <Button
          variant="default"
          disabled={pending || !model}
          onClick={() => {
            onPin(model);
            setModel("");
          }}
        >
          <Pin aria-hidden /> Pin
        </Button>
      </div>
    </section>
  );
}
function FeatureForm({
  alias,
  onSave,
  onRemove,
  pending,
  data,
  models,
}: {
  alias: string;
  onSave: (target: string, effort: string) => void;
  onRemove: () => void;
  pending: boolean;
  data: Overview;
  models: RouteModel[];
}) {
  const current = data.aliases.find((a) => a.alias === alias);
  const savedEffort = data.features.find((f) => f.alias === alias)?.effort ?? "auto";
  const [target, setTarget] = useState(current?.target_model ?? "");
  const [effort, setEffort] = useState(savedEffort);
  const selected = models.find((m) => m.model === target);
  const efforts = uniqueEfforts(selected?.efforts ?? []);

  return (
    <div className="stack gap-2 border-t border-border pt-2">
      {current ? (
        <p className="muted">
          Target: <span className="mono">{current.target_model}</span>
        </p>
      ) : (
        <p className="muted">Not configured.</p>
      )}
      <label className="stack gap-1">
        Target model
        <select
          value={target}
          onChange={(e) => {
            setTarget(e.target.value);
            setEffort("auto");
          }}
          aria-label="Target model"
        >
          <option value="">Select model…</option>
          {models.map((m) => (
            <option key={m.model} value={m.model}>
              {m.model}
            </option>
          ))}
        </select>
      </label>
      <label className="stack gap-1">
        Effort
        <EffortSelect name={`fe-${alias}`} value={effort} options={efforts} onChange={setEffort} />
      </label>
      <div className="row">
        <Button
          variant="default"
          disabled={pending || !target.trim()}
          onClick={() => onSave(target.trim(), effort)}
        >
          Save
        </Button>
        {current && (
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              if (confirm(`Remove alias ${alias}?`)) onRemove();
            }}
          >
            <Trash2 aria-hidden /> Remove
          </Button>
        )}
      </div>
    </div>
  );
}
function FeaturePanel({
  data,
  models,
  onFeature,
  onRemove,
  pending,
}: {
  data: Overview;
  models: RouteModel[];
  onFeature: (alias: string, target: string, effort: string) => void;
  onRemove: (alias: string) => void;
  pending: boolean;
}) {
  const [custom, setCustom] = useState("");
  const [aliases, setAliases] = useState<string[]>(FEATURES);
  const targets = new Set([
    ...FEATURES,
    ...data.aliases.map((a) => a.alias).filter((a) => !FEATURES.includes(a)),
    ...aliases,
  ]);
  const [q, setQ] = useState("");
  const all = Array.from(targets)
    .filter((a) => a.toLowerCase().includes(q.toLowerCase()))
    .toSorted();
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(all.length / 20));
  const cursor = Math.min(page, pages - 1);
  const [open, setOpen] = useState<string>("default");
  return (
    <section className="panel stack" aria-label="Feature assignments">
      <h3 className="font-semibold">Feature assignments</h3>
      <div className="row gap-2">
        <Input
          aria-label="Filter"
          value={q}
          placeholder="Filter aliases"
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
        <Input
          value={custom}
          aria-label="New custom alias"
          placeholder="New custom alias"
          onChange={(e) => setCustom(e.target.value)}
        />
        <Button
          variant="outline"
          disabled={!custom.trim()}
          onClick={() => {
            const a = custom.trim();
            if (!targets.has(a)) setAliases((s) => [...s, a]);
            setOpen(a);
            setQ(a);
            setPage(0);
            setCustom("");
          }}
        >
          <Plus aria-hidden /> Add
        </Button>
      </div>
      <Pagination page={cursor} pages={pages} onPage={setPage} />{" "}
      <div className="grid2">
        {all.slice(cursor * 20, cursor * 20 + 20).map((alias) => (
          <div key={alias} className="panel">
            <Button
              variant="ghost"
              className="w-full h-auto min-h-8 justify-between whitespace-normal text-left"
              aria-expanded={open === alias}
              onClick={() => setOpen(open === alias ? "" : alias)}
            >
              <span className="font-medium">{alias}</span>
              {data.features.find((f) => f.alias === alias) && (
                <span className="meta-label">
                  {data.features.find((f) => f.alias === alias)?.effort}
                </span>
              )}
            </Button>
            {open === alias && (
              <FeatureForm
                key={alias + ":" + data.policy.config_version}
                alias={alias}
                pending={pending}
                data={data}
                models={models}
                onSave={(t, e) => onFeature(alias, t, e)}
                onRemove={() => onRemove(alias)}
              />
            )}
          </div>
        ))}
        {all.length === 0 && <p className="muted">No aliases.</p>}
      </div>
    </section>
  );
}
export default function Models({ data }: { data: Overview }) {
  const qc = useQueryClient();
  const graph = useGraph();
  const models = graph.data?.models ?? [];
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function run(fn: () => Promise<unknown>, routing = true) {
    setPending(true);
    setErr(null);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["overview"] });
      if (routing) await qc.invalidateQueries({ queryKey: ["graph"] });
    } catch (e) {
      setErr(errText(e));
    } finally {
      setPending(false);
    }
  }
  const onWrite = (model: string, action: string, effort?: string) =>
    run(() => post("change_top", { model, action, ...(effort ? { effort } : {}) }));
  const onFeature = (alias: string, target_model: string, effort: string) =>
    run(() => post("set_feature", { alias, target_model, effort }));
  const onRemove = (alias: string) => run(() => post("remove_model_alias", { alias }));
  const pinned = new Set((data.pins ?? []).map((p) => p.model));
  return (
    <div className="stack">
      {err && (
        <div role="alert" className="error">
          {err}
        </div>
      )}
      {graph.isError && (
        <div role="alert" className="panel">
          Failed to load models: {errText(graph.error)}
        </div>
      )}
      <PinPanel data={data} models={models} onWrite={onWrite} pending={pending} />
      <UnpinnedPicker
        models={models}
        pinned={pinned}
        onPin={(m) => onWrite(m, "pin")}
        pending={pending}
      />
      <FeaturePanel
        data={data}
        models={models}
        onFeature={onFeature}
        onRemove={onRemove}
        pending={pending}
      />
    </div>
  );
}
