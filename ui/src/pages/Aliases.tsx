import { KeyHint, useShortcut } from "@/components/shortcuts";
import * as React from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQueryClient } from "@tanstack/react-query";
import { useClipboard } from "@mantine/hooks";
import { ChevronRight, Check, Copy, GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";

import { Pagination } from "@/components/pagination";
import { ModelPicker } from "../components/model-picker";
import { ProviderIcon } from "../components/connection";
import { SelectField } from "../components/ui/select";
import { Button } from "../components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/ui/collapsible";
import { Input } from "../components/ui/input";
import { Tooltip } from "../components/ui/tooltip";
import { useGraph, post, type Overview, type PathTarget, type RouteModel } from "../api";

type Props = { data: Overview };

const NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/;
const MAX_TARGETS = 4;

type EditorTarget = PathTarget & { key: string };
type EditorState = {
  mode: "create" | "edit";
  alias: string;
  targets: EditorTarget[];
  error: string | null;
};

const rid = () => `t-${Math.random().toString(36).slice(2, 10)}`;

type SortableTargetProps = {
  index: number;
  target: EditorTarget;
  connectionOptions: readonly { value: string; label: string }[];
  models: RouteModel[];
  onChange: (key: string, patch: Partial<PathTarget>) => void;
  onRemove: (key: string) => void;
  canRemove: boolean;
};

function SortableTarget({
  index,
  target,
  connectionOptions,
  models,
  onChange,
  onRemove,
  canRemove,
}: SortableTargetProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: target.key });
  const style = {
    transform: CSS.Transform.toString(transform ? { ...transform, x: 0 } : null),
    transition,
  } as React.CSSProperties;

  return (
    <li
      ref={setNodeRef}
      data-dragging={isDragging}
      style={style}
      className={isDragging ? "relative z-10 rounded-md bg-card shadow-md ring-1 ring-border" : ""}
    >
      <div className="flex items-start gap-2 py-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder target ${index + 1}`}
          className="mt-1 touch-none cursor-grab rounded text-muted-foreground active:cursor-grabbing"
        >
          <GripVertical size={15} aria-hidden />
        </Button>
        <span className="mt-1.5 w-4 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">
          {index + 1}
        </span>
        <div className="grid min-w-0 flex-1 gap-1.5 sm:grid-cols-2">
          <SelectField
            label={`Connection for target ${index + 1}`}
            options={connectionOptions}
            value={target.connection || undefined}
            placeholder="Select connection"
            onValueChange={(connection) =>
              onChange(target.key, { connection: connection ?? "", model: "" })
            }
            className="h-9"
          />
          <ModelPicker
            label={`Model for target ${index + 1}`}
            models={models}
            value={target.model}
            onValueChange={(model) => onChange(target.key, { model })}
            disabled={!target.connection}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove target ${index + 1}`}
          onClick={() => onRemove(target.key)}
          disabled={!canRemove}
          className="mt-1 rounded text-muted-foreground hover:text-destructive disabled:opacity-40"
        >
          <X size={15} aria-hidden />
        </Button>
      </div>
    </li>
  );
}

function InlineEditor({
  state,
  data,
  busy,
  onChange,
  onSave,
  onCancel,
  onDelete,
}: {
  state: EditorState;
  data: Overview;
  busy: boolean;
  onChange: (next: EditorState) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const graph = useGraph();
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const connectionOptions = React.useMemo(
    () =>
      data.connections
        .filter((c) => c.state !== "disabled")
        .map((c) => ({ value: c.id, label: c.id }))
        .toSorted((a, b) => a.label.localeCompare(b.label)),
    [data.connections],
  );

  const used = new Set(state.targets.map((t) => t.connection).filter(Boolean));
  const hasDuplicate = used.size < state.targets.filter((t) => t.connection).length;

  const modelsFor = React.useCallback(
    (connectionId: string): RouteModel[] => {
      const all = graph.data?.models;
      if (!all || !connectionId) return [];
      return all
        .filter(
          (m) =>
            m.model.includes("/") &&
            (m.routes.some((r) => r.connection_id === connectionId) ||
              m.excluded.some(
                (r) =>
                  r.connection_id === connectionId &&
                  ["attempt_limit", "paid_fallback_denied", "cost_multiplier"].includes(r.reason),
              )),
        )
        .toSorted((a, b) => a.model.localeCompare(b.model));
    },
    [graph.data],
  );

  const nameValid = state.mode === "edit" || NAME_RE.test(state.alias);
  const taken =
    state.mode === "create" &&
    (data.paths.some((p) => p.model === state.alias) ||
      data.aliases.some((a) => a.alias === state.alias));
  const canAdd = state.targets.length < Math.min(MAX_TARGETS, connectionOptions.length) && !busy;

  const handleChange = (key: string, patch: Partial<PathTarget>) =>
    onChange({
      ...state,
      error: null,
      targets: state.targets.map((t) => (t.key === key ? { ...t, ...patch } : t)),
    });

  const handleRemove = (key: string) =>
    onChange({ ...state, targets: state.targets.filter((t) => t.key !== key) });

  const handleAdd = () => {
    if (!canAdd) return;
    onChange({ ...state, targets: [...state.targets, { key: rid(), connection: "", model: "" }] });
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = state.targets.findIndex((t) => t.key === active.id);
    const newIndex = state.targets.findIndex((t) => t.key === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    onChange({ ...state, targets: arrayMove(state.targets, oldIndex, newIndex) });
  };

  const submitDisabled =
    busy ||
    taken ||
    !nameValid ||
    state.targets.length === 0 ||
    hasDuplicate ||
    state.targets.some((t) => !t.connection || !t.model);

  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 max-w-sm flex-1 flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Alias name</span>
          <Input
            type="text"
            value={state.alias}
            onChange={(e) => onChange({ ...state, alias: e.target.value, error: null })}
            readOnly={state.mode === "edit"}
            autoFocus={state.mode === "create"}
            placeholder="e.g. fast"
            className="rounded-md bg-background px-2 text-sm text-foreground shadow-xs read-only:opacity-70"
          />
          {taken && (
            <span role="alert" className="text-destructive">
              Name already in use.
            </span>
          )}
          {!nameValid && !!state.alias && (
            <span className="text-[11px] text-destructive">
              Letters, digits, underscores, dots and dashes only. Start with a letter or digit.
            </span>
          )}
        </label>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            Priority ({state.targets.length}/{MAX_TARGETS})
          </span>
          <Button variant="outline" size="xs" onClick={handleAdd} disabled={!canAdd}>
            <Plus aria-hidden /> Add target
          </Button>
        </div>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext
            items={state.targets.map((t) => t.key)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="space-y-1.5">
              {state.targets.map((t, i) => (
                <SortableTarget
                  key={t.key}
                  index={i}
                  target={t}
                  connectionOptions={connectionOptions.filter(
                    (c) => c.value === t.connection || !used.has(c.value),
                  )}
                  models={modelsFor(t.connection)}
                  onChange={handleChange}
                  onRemove={handleRemove}
                  canRemove={state.targets.length > 1}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
        {state.targets.some((t) =>
          data.connections.some((c) => c.id === t.connection && c.billing === "paid"),
        ) && (
          <p role="status" className="text-sm text-warning">
            This alias includes paid usage. The first connection’s billing rules apply to fallbacks.
          </p>
        )}
        {graph.isError && (
          <p className="mt-1 text-[11px] text-destructive">
            Could not load routing graph. {graph.error instanceof Error ? graph.error.message : ""}
          </p>
        )}
      </div>

      {state.error && <p className="mt-2 text-xs text-destructive wrap-anywhere">{state.error}</p>}

      <div className="mt-4 flex items-center justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button size="sm" onClick={onSave} disabled={submitDisabled}>
          {busy ? "Saving…" : state.mode === "create" ? "Create" : "Save"}
        </Button>
      </div>
      {state.mode === "edit" && (
        <div className="mt-3 flex items-center justify-end border-t border-border/60 pt-2">
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Delete this alias?</span>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="xs"
                onClick={() => {
                  setConfirmDelete(false);
                  onDelete();
                }}
                disabled={busy}
              >
                Delete
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
            >
              <Trash2 aria-hidden /> Delete alias
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function TargetRow({
  index,
  target,
  provider,
}: {
  index: number;
  target: PathTarget;
  provider: string;
}) {
  return (
    <li className="flex min-w-0 items-start gap-1.5">
      <span className="w-4 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">
        {index + 1}
      </span>
      <ProviderIcon provider={provider} size={16} />
      <span className="min-w-0 wrap-anywhere text-xs">
        <span className="text-muted-foreground">{target.connection}</span>
        <span className="text-muted-foreground/70"> / </span>
        <span className="text-foreground">{target.model}</span>
      </span>
    </li>
  );
}

export default function Aliases({ data }: Props) {
  const queryClient = useQueryClient();
  const clipboard = useClipboard({ timeout: 1200 });
  const [editor, setEditor] = React.useState<EditorState | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const invalidate = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["overview"] }),
      queryClient.invalidateQueries({ queryKey: ["graph"] }),
    ]);
  }, [queryClient]);

  const startCreate = () => {
    setEditor({
      mode: "create",
      alias: "",
      targets: [{ key: rid(), connection: "", model: "" }],
      error: null,
    });
    setNotice(null);
  };

  const startEdit = (model: string, targets: PathTarget[]) => {
    setEditor({
      mode: "edit",
      alias: model,
      targets:
        targets.length > 0
          ? targets.map((t) => ({ key: rid(), ...t }))
          : [{ key: rid(), connection: "", model: "" }],
      error: null,
    });
    setNotice(null);
  };

  const save = async () => {
    if (!editor) return;
    setBusy(true);
    try {
      await post("save_path", {
        model: editor.alias,
        targets: editor.targets.map(({ connection, model }) => ({ connection, model })),
      });
      setEditor(null);
      setNotice("Alias saved.");
      await invalidate();
    } catch (err) {
      setEditor((prev) =>
        prev
          ? { ...prev, error: err instanceof Error ? err.message : "Failed to save alias." }
          : prev,
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!editor) return;
    setBusy(true);
    try {
      await post("clear_path", { model: editor.alias });
      setEditor(null);
      setNotice("Alias deleted.");
      await invalidate();
    } catch (err) {
      setEditor((prev) =>
        prev
          ? { ...prev, error: err instanceof Error ? err.message : "Failed to delete alias." }
          : prev,
      );
    } finally {
      setBusy(false);
    }
  };

  const [page, setPage] = React.useState(0);
  const pages = Math.max(1, Math.ceil(data.paths.length / 20));
  const cursor = Math.min(page, pages - 1);
  const groups = data.paths.slice(cursor * 20, cursor * 20 + 20);
  const providers = new Map(data.connections.map((c) => [c.id, c.provider]));

  const canCreate = !busy && !editor && data.connections.length > 0;
  useShortcut("newAlias", startCreate, canCreate);
  const showCreate = editor?.mode === "create";

  return (
    <div data-block-navigation={editor ? "" : undefined} className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-72">
          <p className="text-sm wrap-pretty text-muted-foreground">
            Use the alias as the model name. If a connection hits its rate limit, vamp tries the
            next one in order.
          </p>
        </div>
        <Button onClick={startCreate} disabled={!canCreate}>
          <Plus aria-hidden /> New alias{" "}
          <KeyHint name="newAlias" className="hidden md:inline-flex opacity-80" />
        </Button>
      </div>

      {notice && (
        <p className="rounded-md border border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
          {clipboard.error ? "Could not copy the alias name." : notice}
        </p>
      )}

      {showCreate && editor && (
        <InlineEditor
          state={editor}
          data={data}
          busy={busy}
          onChange={setEditor}
          onSave={save}
          onCancel={() => setEditor(null)}
          onDelete={remove}
        />
      )}

      {groups.length === 0 ? (
        showCreate ? null : (
          <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-xs text-muted-foreground">
            {data.connections.length
              ? "Create an alias like fast and choose the models it should try."
              : "Add a connection before creating an alias."}
          </p>
        )
      ) : (
        <ul className="overflow-hidden rounded-lg border border-border divide-y divide-border">
          {groups.map(({ model, targets }) =>
            editor?.mode === "edit" && editor.alias === model ? (
              <li key={model} className="p-2">
                <InlineEditor
                  state={editor}
                  data={data}
                  busy={busy}
                  onChange={setEditor}
                  onSave={save}
                  onCancel={() => setEditor(null)}
                  onDelete={remove}
                />
              </li>
            ) : (
              <li
                key={model}
                className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2 hover:bg-muted/30"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1">
                    <Tooltip content="Copy alias name">
                      <Button
                        type="button"
                        variant="plain"
                        size="content"
                        aria-label={`Copy alias name ${model}`}
                        onClick={() => {
                          clipboard.copy(model);
                          setNotice(`Copied "${model}".`);
                        }}
                        className="max-w-full gap-1 rounded-sm border-0 px-0.5 text-left text-foreground hover:text-primary"
                      >
                        <span className="min-w-0 wrap-anywhere">{model}</span>
                        {clipboard.copied && notice === `Copied "${model}".` ? (
                          <Check size={13} aria-hidden className="shrink-0 text-primary" />
                        ) : (
                          <Copy size={12} aria-hidden className="shrink-0 text-muted-foreground" />
                        )}
                      </Button>
                    </Tooltip>
                  </div>
                  <ol className="mt-1 space-y-0.5">
                    {targets.map((t, i) => (
                      <TargetRow
                        key={`${t.connection}\0${t.model}\0${i}`}
                        index={i}
                        target={t}
                        provider={providers.get(t.connection) ?? t.connection}
                      />
                    ))}
                  </ol>
                </div>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => startEdit(model, targets)}
                  disabled={busy || !!editor}
                >
                  <Pencil aria-hidden /> Edit
                </Button>
              </li>
            ),
          )}
        </ul>
      )}
      {!editor && <Pagination page={cursor} pages={pages} onPage={setPage} />}
      {data.aliases.length > 0 && <SingleAliases aliases={data.aliases} />}
    </div>
  );
}

function SingleAliases({ aliases }: { aliases: Overview["aliases"] }) {
  const [page, setPage] = React.useState(0);
  const pages = Math.ceil(aliases.length / 20);
  const cursor = Math.min(page, pages - 1);
  return (
    <Collapsible className="rounded-lg border px-4">
      <CollapsibleTrigger className="group flex w-full items-center gap-2 rounded-md py-3 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronRight aria-hidden className="size-4 shrink-0 group-aria-expanded:rotate-90" />
        Single-model aliases ({aliases.length})
      </CollapsibleTrigger>
      <CollapsibleContent>
        <p className="text-sm text-muted-foreground">
          Manage these shortcuts with <code>vamp alias</code>. Each uses the target model’s
          connection order.
        </p>
        <dl className="my-3 divide-y text-sm">
          {aliases.slice(cursor * 20, cursor * 20 + 20).map((a) => (
            <div key={a.alias} className="grid gap-1 py-2 wrap-anywhere sm:grid-cols-2">
              <dt className="font-medium">{a.alias}</dt>
              <dd className="text-muted-foreground">{a.target_model}</dd>
            </div>
          ))}
        </dl>
        <Pagination page={cursor} pages={pages} onPage={setPage} />
      </CollapsibleContent>
    </Collapsible>
  );
}
