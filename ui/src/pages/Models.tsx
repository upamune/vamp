import Custom from "./Custom";
import { useLayoutEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, Pencil, ArrowUp, ArrowDown, PinOff, Plus, Trash2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionMenu } from "@/components/action-menu";
import { ModelPicker } from "@/components/model-picker";
import { SelectField } from "@/components/ui/select";
import { Pagination } from "@/components/pagination";
import { type Overview, type RouteModel, post, useGraph } from "../api";

const FEATURES = ["default", "coding", "review", "quick"];
const FEATURE_PAGE = 20;
const MAX_PINS = 32;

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

type EditorDraft = {
  kind: "pin" | "effort" | "alias" | "feature";
  key: string;
  model: string;
  effort: string;
};

function Editor({
  draft,
  models,
  pending,
  onCancel,
  onClear,
  onSave,
  onChange,
}: {
  draft: EditorDraft;
  models: RouteModel[];
  pending: boolean;
  onCancel: () => void;
  onClear?: () => void;
  onSave: () => void;
  onChange: (patch: Partial<EditorDraft>) => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    editorRef.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const selected = models.find((m) => m.model === draft.model);
  const options = uniqueEfforts(selected?.efforts ?? []);
  if (!options.includes(draft.effort)) options.push(draft.effort);
  return (
    <div
      ref={editorRef}
      className="scroll-mt-20 border border-border bg-muted/20 p-3 rounded-lg grid grid-cols-1 gap-3"
    >
      {draft.kind === "alias" && (
        <label>
          Alias
          <Input
            autoFocus
            value={draft.key}
            onChange={(e) => onChange({ key: e.target.value })}
            placeholder="Alias name"
            disabled={pending}
          />
        </label>
      )}
      {draft.kind === "feature" && <h3>Assign {draft.key}</h3>}
      <div className="flex flex-col md:flex-row gap-3 md:items-end">
        <div className="flex-1 min-w-0">
          <span className="block mb-1 text-xs text-muted-foreground">Model</span>
          {draft.kind === "effort" ? (
            <div className="py-2 font-mono text-sm">{draft.model}</div>
          ) : (
            <ModelPicker
              label={draft.kind === "alias" ? "Target model" : "Model"}
              models={models}
              value={draft.model}
              disabled={pending}
              onValueChange={(m) => onChange({ model: m, effort: "auto" })}
            />
          )}
        </div>
        <div className="md:w-36 shrink-0">
          <span className="block mb-1 text-xs text-muted-foreground">Reasoning effort</span>
          <SelectField
            label="Effort"
            options={options}
            value={draft.effort}
            disabled={pending}
            onValueChange={(e) => onChange({ effort: e })}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-1">
        {onClear ? (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            disabled={pending}
            onClick={onClear}
          >
            <Trash2 className="hidden sm:block" aria-hidden /> Clear
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            disabled={
              pending || !draft.model.trim() || (draft.kind === "alias" && !draft.key.trim())
            }
            size="sm"
            onClick={onSave}
          >
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function Models({ data }: { data: Overview }) {
  const qc = useQueryClient();
  const graph = useGraph();
  const models = graph.data?.models ?? [];
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorDraft | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [featFilter, setFeatFilter] = useState("");
  const [featPage, setFeatPage] = useState(0);

  async function run(fn: () => Promise<unknown>) {
    setPending(true);
    setErr(null);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["overview"] });
      await qc.invalidateQueries({ queryKey: ["graph"] });
      setEditor(null);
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

  const pins = data.pins ?? [];
  const pinnedSet = new Set(pins.map((p) => p.model));
  const allAliases = Array.from(
    new Set([
      ...FEATURES,
      ...data.aliases.map((a) => a.alias),
      ...data.features.map((f) => f.alias),
    ]),
  );
  const filteredAliases = allAliases.filter((a) =>
    a.toLowerCase().includes(featFilter.toLowerCase()),
  );
  const featPages = Math.max(1, Math.ceil(filteredAliases.length / FEATURE_PAGE));
  const featCur = Math.min(featPage, featPages - 1);
  const pagedAliases = filteredAliases.slice(
    featCur * FEATURE_PAGE,
    featCur * FEATURE_PAGE + FEATURE_PAGE,
  );

  const availableForPin = models.filter((m) => !pinnedSet.has(m.model));
  const featAliasInEditor = editor?.kind === "alias" || editor?.kind === "feature";

  function openPin() {
    if (pins.length >= MAX_PINS) return;
    setEditor({ kind: "pin", key: "new", model: "", effort: "auto" });
  }
  function openAlias() {
    setEditor({ kind: "alias", key: "", model: "", effort: "auto" });
  }
  function openEffort(model: string, effort: string | null) {
    setEditor({ kind: "effort", key: model, model, effort: effort ?? "auto" });
  }
  function openFeature(alias: string) {
    const cur = data.aliases.find((a) => a.alias === alias);
    const eff = data.features.find((f) => f.alias === alias)?.effort ?? "auto";
    setEditor({
      kind: "feature",
      key: alias,
      model: cur?.target_model ?? "",
      effort: eff,
    });
  }

  function saveEditor() {
    if (!editor) return;
    const target = editor.model.trim();
    const eff = editor.effort || "auto";
    if (editor.kind === "pin" || editor.kind === "effort") {
      void onWrite(target, editor.kind, eff);
    } else {
      const alias = editor.key.trim();
      if (editor.kind === "alias" && allAliases.includes(alias))
        return setErr("That alias already exists. Edit its assignment instead.");
      void onFeature(alias, target, eff);
    }
  }
  function clearEditor() {
    if (editor?.kind === "feature" && confirm("Clear the assignment for " + editor.key + "?"))
      void onRemove(editor.key);
  }
  return (
    <div className="stack gap-6">
      {err && (
        <div role="alert" className="panel text-destructive">
          {err}
        </div>
      )}
      {graph.isError && (
        <div role="alert" className="panel">
          Failed to load models: {errText(graph.error)}
        </div>
      )}

      <section className="panel stack" aria-label="Pinned models">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Pinned models</h3>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              aria-expanded={customOpen}
              disabled={customOpen || !!editor || pending}
              onClick={() => setCustomOpen(true)}
            >
              <Link2 aria-hidden />
              Custom URL
            </Button>
            <Button
              size="sm"
              disabled={
                customOpen ||
                pending ||
                !!editor ||
                pins.length >= MAX_PINS ||
                !availableForPin.length
              }
              onClick={openPin}
            >
              <Plus aria-hidden /> Add model
            </Button>
          </div>
        </div>
        {customOpen && <Custom data={data} onClose={() => setCustomOpen(false)} />}
        {editor && (editor.kind === "pin" || editor.kind === "effort") && (
          <Editor
            draft={editor}
            models={editor.kind === "pin" ? availableForPin : models}
            pending={pending}
            onCancel={() => {
              setErr(null);
              setEditor(null);
            }}
            onChange={(p) => setEditor((e) => (e ? { ...e, ...p } : e))}
            onSave={saveEditor}
          />
        )}
        <ul className="divide-y divide-border">
          {pins.length === 0 && <li className="py-2 muted">No pinned models.</li>}
          {pins.map((p, i) => (
            <li key={p.model + ":" + p.effort} className="flex items-center gap-2 py-2">
              <span className="mono min-w-0 wrap-anywhere flex-1" title={p.model}>
                {p.model}
              </span>
              <span className="meta-label shrink-0">{p.effort ?? "auto"}</span>
              <ActionMenu
                label={`Actions for ${p.model}`}
                disabled={customOpen || pending || !!editor}
                items={[
                  { value: "edit", label: "Edit effort", icon: Pencil },
                  { value: "up", label: "Move up", icon: ArrowUp, disabled: i === 0 },
                  {
                    value: "down",
                    label: "Move down",
                    icon: ArrowDown,
                    disabled: i === pins.length - 1,
                  },
                  {
                    value: "unpin",
                    label: "Unpin",
                    icon: PinOff,
                    destructive: true,
                  },
                ]}
                onAction={(a) => {
                  if (a === "edit") openEffort(p.model, p.effort ?? null);
                  else if (a !== "unpin" || confirm("Unpin " + p.model + "?"))
                    void onWrite(p.model, a);
                }}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="panel stack" aria-label="Feature models">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Feature models</h3>
          <Button
            size="sm"
            variant="outline"
            disabled={customOpen || pending || !!editor}
            onClick={openAlias}
          >
            <Plus aria-hidden /> Add alias
          </Button>
        </div>
        {editor && featAliasInEditor && (
          <Editor
            draft={editor}
            models={models}
            pending={pending}
            onCancel={() => {
              setErr(null);
              setEditor(null);
            }}
            onClear={
              editor.kind === "feature" && data.aliases.some((a) => a.alias === editor.key)
                ? clearEditor
                : undefined
            }
            onChange={(p) => setEditor((e) => (e ? { ...e, ...p } : e))}
            onSave={saveEditor}
          />
        )}
        {allAliases.length > FEATURE_PAGE && (
          <label className="relative">
            <Search
              aria-hidden
              size={16}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              className="pl-8"
              aria-label="Filter aliases"
              placeholder="Filter aliases"
              value={featFilter}
              onChange={(e) => {
                setFeatFilter(e.target.value);
                setFeatPage(0);
              }}
            />
          </label>
        )}
        <ul className="divide-y divide-border">
          {pagedAliases.length === 0 && <li className="py-2 muted">No aliases.</li>}
          {pagedAliases.map((alias) => {
            const current = data.aliases.find((a) => a.alias === alias);
            const feat = data.features.find((f) => f.alias === alias);
            return (
              <li
                key={alias}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_5rem_auto]"
              >
                <span className="font-medium min-w-0 wrap-anywhere">{alias}</span>
                <span
                  className="min-w-0 wrap-anywhere text-sm text-muted-foreground max-sm:col-start-1"
                  title={current?.target_model ?? ""}
                >
                  {current?.target_model ?? "Not assigned"}
                </span>
                <span className="meta-label max-sm:col-start-2 max-sm:row-start-1">
                  {current ? (feat?.effort ?? "auto") : ""}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="max-sm:col-start-3 max-sm:row-start-1 max-sm:row-span-2"
                  aria-label={`Edit ${alias}`}
                  disabled={customOpen || pending || !!editor}
                  onClick={() => openFeature(alias)}
                >
                  <Pencil aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
        {filteredAliases.length > FEATURE_PAGE && (
          <Pagination page={featCur} pages={featPages} onPage={setFeatPage} />
        )}
      </section>
    </div>
  );
}
