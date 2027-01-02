import { useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  rectIntersection,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronDown,
  ChevronRight,
  Pencil,
  Gauge,
  ShieldQuestion,
  Play,
  Pause,
  Power,
  ListOrdered,
  Trash2,
  GripVertical,
} from "lucide-react";

import { ConnectionStatus, ProviderIcon } from "@/components/connection";
import { fmt, money, stamp, type Connection } from "../api";
import { Button } from "./ui/button";
import { Tooltip } from "./ui/tooltip";
import { ActionMenu } from "./action-menu";

export type ConnectionListProps = {
  rows: Connection[];
  total: number;
  busy: boolean;
  filtered: boolean;
  onMove: (c: Connection, position: number) => void;
  onAction: (c: Connection, action: string) => void;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type RowProps = {
  c: Connection;
  busy: boolean;
  draggable: boolean;
  expanded: boolean;
  onToggle: () => void;
  onAction: (c: Connection, action: string) => void;
};

function ConnectionRow({ c, busy, draggable, expanded, onToggle, onAction }: RowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: c.id,
    disabled: !draggable,
    transition: { duration: 160, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
  });

  const reduced = prefersReducedMotion();
  const style = {
    transform: CSS.Transform.toString(transform ? { ...transform, x: 0 } : null),
    transition: reduced ? undefined : transition,
  } as React.CSSProperties;

  const paused = c.state === "paused";
  const disabled = c.state === "disabled";
  const status = c.auth_error ? "auth_error" : c.state;

  return (
    <li
      ref={setNodeRef}
      data-dragging={isDragging}
      style={style}
      className={
        isDragging
          ? "relative z-10 bg-card shadow-lg ring-1 ring-border"
          : "bg-card hover:bg-muted/35"
      }
    >
      <div className="flex items-center gap-1 px-1 py-2 sm:gap-3 sm:px-3 sm:py-3">
        <Tooltip content="Drag to reorder" disabled={!draggable || busy || isDragging}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            disabled={!draggable || busy}
            aria-label={`Reorder ${c.id}`}
            className="h-10 touch-none cursor-grab rounded-md text-muted-foreground active:cursor-grabbing disabled:opacity-40 disabled:cursor-default pointer-coarse:w-11"
          >
            <GripVertical size={17} aria-hidden />
          </Button>
        </Tooltip>
        <Button
          type="button"
          variant="plain"
          size="content"
          aria-label={`Details for ${c.id}`}
          onClick={onToggle}
          aria-expanded={expanded}
          className="flex-1 gap-2.5 border-0 text-left font-normal sm:gap-3"
        >
          <ProviderIcon provider={c.provider} size={20} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1 text-sm font-medium">
              <span className="min-w-0 wrap-anywhere">{c.id}</span>
              {expanded ? (
                <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              )}
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground wrap-anywhere">
              {c.provider === c.id ? c.protocol : c.provider}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground lg:hidden">
              <ConnectionStatus state={status} />
              <span>{c.billing}</span>
              <span>{fmt(c.month.requests)} req</span>
            </span>
          </span>
        </Button>
        <div className="hidden w-28 shrink-0 lg:block">
          <ConnectionStatus state={status} />
        </div>
        <span className="hidden w-28 shrink-0 text-sm text-muted-foreground lg:block">
          {c.billing}
        </span>
        <span className="hidden w-36 shrink-0 text-right text-sm tabular-nums lg:block">
          {fmt(c.month.requests)}
        </span>
        <ActionMenu
          label={`Actions for ${c.id}`}
          disabled={busy}
          onAction={(action) => onAction(c, action)}
          items={[
            { value: "edit", label: "Edit", icon: Pencil },
            { value: "limits", label: "Limits", icon: Gauge },
            { value: "probe", label: "Test", icon: ShieldQuestion },
            { value: "position", label: "Move to position", icon: ListOrdered },
            ...(disabled
              ? []
              : [
                  {
                    value: paused ? "resume" : "pause",
                    label: paused ? "Resume" : "Pause",
                    icon: paused ? Play : Pause,
                  },
                ]),
            {
              value: disabled ? "activate" : "deactivate",
              label: disabled ? "Activate" : "Deactivate",
              icon: Power,
            },
            { value: "remove", label: "Remove", icon: Trash2, destructive: true },
          ]}
        />
      </div>
      {expanded && (
        <div className="grid gap-x-6 gap-y-1 border-t border-border/60 px-2 py-2 pl-9 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
          <span>
            Provider: <span className="text-foreground">{c.provider}</span> · Protocol:{" "}
            <span className="text-foreground">{c.protocol}</span>
          </span>
          <span>
            Priority: <span className="text-foreground">{c.priority}</span>
            {c.pause_until_ms ? ` · resumes ${stamp(c.pause_until_ms)}` : ""}
          </span>
          <span>
            Credential:{" "}
            <span className="text-foreground">
              {c.credential ? c.credential.preview : "No key"}
            </span>
          </span>
          <span>
            Requests: <span className="text-foreground">{fmt(c.month.requests)}</span> · Input:{" "}
            <span className="text-foreground">{fmt(c.month.input_tokens)}</span> · Output:{" "}
            <span className="text-foreground">{fmt(c.month.output_tokens)}</span>
          </span>
          <span>
            Cost: <span className="text-foreground">{money(c.month.cost_usd)}</span>
          </span>
          {(c.limits.rpm ||
            c.limits.itpm ||
            c.limits.otpm ||
            c.limits.daily_budget_usd != null ||
            c.limits.monthly_budget_usd != null) && (
            <span className="sm:col-span-2 lg:col-span-3">
              Limits:{" "}
              <span className="text-foreground">
                {c.limits.rpm ? `${c.limits.rpm} rpm ` : ""}
                {c.limits.itpm ? `${fmt(c.limits.itpm)} itpm ` : ""}
                {c.limits.otpm ? `${fmt(c.limits.otpm)} otpm ` : ""}
                {c.limits.daily_budget_usd != null
                  ? `· daily ${money(c.limits.daily_budget_usd)} `
                  : ""}
                {c.limits.monthly_budget_usd != null
                  ? `· monthly ${money(c.limits.monthly_budget_usd)}`
                  : ""}
              </span>
            </span>
          )}
          {c.cooldowns.map((cd) => (
            <span key={cd.model} className="text-destructive sm:col-span-2 lg:col-span-3">
              {cd.model} · {cd.status} {cd.until_ms ? stamp(cd.until_ms) : ""}
            </span>
          ))}
        </div>
      )}
    </li>
  );
}

export function ConnectionList({
  rows,
  total,
  busy,
  filtered,
  onMove,
  onAction,
}: ConnectionListProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const toggle = (id: string) => setExpanded((prev) => (prev === id ? null : id));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const canDrag = !busy && !filtered && rows.length > 1;

  const ids = rows.map((r) => r.id);

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const dragged = rows.find((r) => r.id === active.id);
    const target = rows.find((r) => r.id === over.id);
    if (!dragged || !target) return;
    if (dragged.priority === target.priority) return;
    if (!canDrag) return;
    onMove(dragged, target.priority);
  };

  if (rows.length === 0) {
    return (
      <p className="px-2 py-6 text-sm text-muted-foreground">
        {filtered ? "No connections matched." : "No connections."}
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="hidden items-center gap-3 border-b border-border bg-muted/35 px-3 py-2 text-xs font-medium text-muted-foreground lg:flex">
        <span className="w-8 shrink-0 pointer-coarse:w-11" aria-hidden />
        <span className="min-w-0 flex-1">Connection</span>
        <span className="w-28 shrink-0">Status</span>
        <span className="w-28 shrink-0">Billing</span>
        <span className="w-36 shrink-0 text-right">Requests this month</span>
        <span className="w-9 shrink-0" aria-hidden />
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={(args) => (rectIntersection(args).length ? closestCenter(args) : [])}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className="divide-y divide-border">
            {rows.map((c) => (
              <ConnectionRow
                key={c.id}
                c={c}
                busy={busy}
                draggable={canDrag}
                expanded={expanded === c.id}
                onToggle={() => toggle(c.id)}
                onAction={onAction}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {total > rows.length && (
        <div className="border-t border-border px-2 py-1.5 text-[11px] text-muted-foreground">
          Showing {rows.length} of {total}
        </div>
      )}
    </div>
  );
}
