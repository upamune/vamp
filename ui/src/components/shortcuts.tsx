import {
  detectPlatform,
  getHotkeyManager,
  useHotkey,
  useHotkeyRegistrations,
  useSuspendCharacterKeys,
} from "@tanstack/react-hotkeys";
import { Command } from "lucide-react";
import { cn } from "@/lib/utils";

export const shortcuts = {
  overview: { label: "Overview", hotkey: ["G", "O"], group: "Navigation" },
  usage: { label: "Usage", hotkey: ["G", "U"], group: "Navigation" },
  aliases: { label: "Aliases", hotkey: ["G", "A"], group: "Navigation" },
  connections: { label: "Connections", hotkey: ["G", "C"], group: "Navigation" },
  keys: { label: "API keys", hotkey: ["G", "K"], group: "Navigation" },
  devices: { label: "Devices", hotkey: ["G", "D"], group: "Navigation" },
  palette: { label: "Command menu", hotkey: "Mod+K", group: "General" },
  help: { label: "Keyboard shortcuts", hotkey: "?", group: "General" },
  refresh: { label: "Refresh data", hotkey: "R", group: "General" },
  search: { label: "Search connections", hotkey: "/", group: "Connections" },
  subscription: { label: "Add subscription", hotkey: "S", group: "Connections" },
  custom: { label: "Add custom URL", hotkey: "N", group: "Connections" },
  newAlias: { label: "New alias", hotkey: "N", group: "Aliases" },
  newKey: { label: "New key", hotkey: "N", group: "API keys" },
  pair: { label: "Focus pairing code", hotkey: "P", group: "Devices" },
} as const;

export type Shortcut = keyof typeof shortcuts;

export type Destination = {
  [K in Shortcut]: (typeof shortcuts)[K]["group"] extends "Navigation" ? K : never;
}[Shortcut];
export const names = Object.keys(shortcuts) as Shortcut[];

export function keysFor(name: Shortcut): readonly string[] {
  const keys = shortcuts[name].hotkey;
  if (typeof keys !== "string") return keys;
  return keys
    .split("+")
    .map((key) => (key === "Mod" ? (detectPlatform() === "mac" ? "Cmd" : "Ctrl") : key));
}

export const preferenceKey = "vamp.shortcuts.suspended";

export function restoreShortcuts() {
  try {
    getHotkeyManager().setSuspendCharacterKeys(localStorage.getItem(preferenceKey) === "true");
  } catch {
    // Storage is optional in private windows.
  }
}

// Evaluate on the key event so portal menus and drag handles can take priority.
export function canRunShortcut() {
  return !document.querySelector(
    "dialog[open], [role=dialog]:not([data-closed]), [role=alertdialog]:not([data-closed]), [role=menu], [role=listbox], [data-dragging=true]",
  );
}

// Do not discard a one-time key or an editor draft via a navigation sequence.
export function canNavigate() {
  return !document.querySelector("[data-block-navigation]");
}

export const commonOptions = {
  enabled: canRunShortcut,
  ignoreInputs: true,
  ignoreDefaultPrevented: true,
};

export function useShortcut(name: Exclude<Shortcut, Destination>, run: () => void, enabled = true) {
  useHotkey(enabled ? shortcuts[name].hotkey : null, run, {
    ...commonOptions,
    meta: { name },
    requireReset: true,
  });
}

export function KeyHint({
  name,
  className,
  always = false,
}: {
  name: Shortcut;
  className?: string;
  always?: boolean;
}) {
  const [suspended] = useSuspendCharacterKeys();
  if (!always && suspended && name !== "palette") return null;
  return (
    <span
      aria-hidden={!always}
      className={cn("inline-flex shrink-0 items-center gap-1", className)}
    >
      {keysFor(name).map((token) => (
        <kbd
          key={token}
          className="inline-grid min-w-[1.6em] place-items-center rounded-[3px] border border-current/25 px-1 font-mono text-[11px] leading-[1.55] font-medium tracking-normal"
        >
          {token === "Cmd" ? (
            <>
              <Command className="size-3" aria-hidden />
              <span className="sr-only">Command</span>
            </>
          ) : (
            token
          )}
        </kbd>
      ))}
    </span>
  );
}

export function JumpHints() {
  const registrations = useHotkeyRegistrations();
  if (!registrations.some((reg) => reg.kind === "sequence" && reg.matchedStepCount === 1))
    return null;
  return (
    <output
      aria-label="Go to"
      className="pointer-events-none fixed inset-x-3 bottom-5 z-50 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap justify-center gap-x-4 gap-y-2 rounded-lg bg-foreground px-4 py-3 text-xs text-background shadow-lg"
    >
      {names
        .filter((name) => shortcuts[name].group === "Navigation")
        .map((name) => (
          <span key={name} className="inline-flex items-center gap-1.5">
            <KeyHint name={name} />
            {shortcuts[name].label}
          </span>
        ))}
    </output>
  );
}
