import { Command, defaultFilter } from "cmdk";
import React, { useLayoutEffect, useRef } from "react";
import { X, Search } from "lucide-react";
import { useHotkeyRegistrations, useSuspendCharacterKeys } from "@tanstack/react-hotkeys";
import {
  canNavigate,
  shortcuts,
  names,
  preferenceKey,
  keysFor,
  KeyHint,
  type Shortcut,
} from "./shortcuts";

type Mode = "help" | "palette";

interface ShortcutDialogProps {
  mode: Mode;
  onClose: () => void;
}

function isShortcutId(id: unknown): id is Shortcut {
  return typeof id === "string" && Object.hasOwn(shortcuts, id);
}

export default function ShortcutDialog({ mode, onClose }: ShortcutDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  useLayoutEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    el.showModal();
    el.querySelector<HTMLInputElement>("input[role=combobox]")?.focus();
    return () => {
      if (el.open) el.close();
    };
  }, []);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) onClose();
  };

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="shortcut-title"
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className="m-auto w-[calc(100vw-2rem)] max-w-xl rounded-xl border border-border bg-popover p-0 text-popover-foreground shadow-lg backdrop:bg-black/50 backdrop:backdrop-blur-sm"
      style={{ maxHeight: "80dvh", marginTop: mode === "palette" ? "min(10dvh, 96px)" : undefined }}
    >
      <div className="flex max-h-[80dvh] flex-col overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 id="shortcut-title" className="text-sm font-semibold">
            {mode === "help" ? "Keyboard shortcuts" : "Command menu"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Close"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
        {mode === "help" ? (
          <HelpBody />
        ) : (
          <PaletteBody
            onRun={(trigger) => {
              dialogRef.current?.close();
              onClose();
              trigger();
            }}
          />
        )}
      </div>
    </dialog>
  );
}

const groups = [...new Set(names.map((name) => shortcuts[name].group))].map(
  (group) => [group, names.filter((name) => shortcuts[name].group === group)] as const,
);

function HelpBody() {
  const [suspended, setSuspended] = useSuspendCharacterKeys();
  return (
    <div className="overflow-y-auto px-4 py-4">
      <p className="mb-4 text-sm text-muted-foreground">
        Press G, then the destination key. Hold {keysFor("palette")[0]} and press K to search
        commands.
      </p>
      <div className="grid grid-cols-1 gap-x-7 gap-y-4 sm:grid-cols-2">
        {groups.map(([group, ids]) => (
          <div key={group}>
            <div className="mb-1 text-xs font-medium text-muted-foreground">{group}</div>
            <ul className="space-y-2">
              {ids.map((id) => (
                <li key={id} className="flex items-center justify-between gap-3 text-sm">
                  <span>{shortcuts[id].label}</span>
                  <KeyHint name={id} always className="text-muted-foreground" />
                </li>
              ))}
              {group === "General" && (
                <li className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">Close</span>
                  <kbd className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                    Esc
                  </kbd>
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>
      <label className="mt-5 flex flex-row! items-center gap-2 border-t pt-3 text-sm">
        <input
          type="checkbox"
          checked={!suspended}
          onChange={(e) => {
            const off = !e.target.checked;
            setSuspended(off);
            try {
              localStorage.setItem(preferenceKey, String(off));
            } catch {
              /* Session only. */
            }
          }}
        />
        Enable single-key shortcuts and G sequences
      </label>
    </div>
  );
}

function groupRank(group: string) {
  if (group === "General") return 2;
  if (group === "Navigation") return 1;
  return 0;
}

function PaletteBody({ onRun }: { onRun: (trigger: () => void) => void }) {
  const registrations = useHotkeyRegistrations();
  const navigation = canNavigate();
  const items = registrations.flatMap((reg) => {
    const id = reg.options.meta?.name;
    if (!isShortcutId(id) || id === "palette") return [];
    const { label, group } = shortcuts[id];
    if (group === "Navigation" && !navigation) return [];
    const keys = keysFor(id);
    return [{ id, label, group, keys, trigger: reg.trigger }];
  });
  const sequences = new Set(
    items.filter(({ keys }) => keys.length > 1).map(({ keys }) => keys.join("")),
  );
  const grouped = groups
    .map(([group]) => [group, items.filter((item) => item.group === group)] as const)
    .filter(([, entries]) => entries.length)
    .toSorted(([a], [b]) => groupRank(a) - groupRank(b));

  return (
    <Command
      filter={(value, query, keywords) => {
        const text = query.trim();
        const code = text.toUpperCase().replaceAll(" ", "");
        if (keywords?.includes(code)) return 1;
        if (sequences.has(code)) return 0;
        return defaultFilter(value, text);
      }}
      label="Search commands"
      className="flex min-h-0 flex-1 flex-col"
      loop
    >
      <div className="relative border-b border-border px-3 py-2">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <Command.Input
          aria-label="Search commands"
          placeholder="Search commands…"
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) {
              e.stopPropagation();
              return;
            }
            if (e.key === "Enter" && e.repeat) e.preventDefault();
          }}
          className="w-full rounded-md border border-input bg-transparent py-1.5 pl-8 pr-2 text-sm outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring"
        />
      </div>
      <Command.List className="min-h-0 flex-1 overflow-y-auto p-1.5">
        <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">
          No commands found.
        </Command.Empty>
        {grouped.map(([group, groupItems]) => (
          <Command.Group
            key={group}
            heading={group}
            className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            {groupItems.map((item) => (
              <Command.Item
                key={item.id}
                value={item.label}
                keywords={[item.keys.join("")]}
                onSelect={() => onRun(item.trigger)}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-sm text-foreground transition-colors data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
              >
                <span className="truncate">{item.label}</span>
                <KeyHint name={item.id} className="shrink-0" />
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command>
  );
}
