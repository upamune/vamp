import { useState } from "react";

import { Plug, CircleCheck, Pause, Ban, ShieldAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface ProviderIconProps {
  provider: string;
  size?: number;
}

const KNOWN_PROVIDERS = new Set([
  "anthropic",
  "claude",
  "codex",
  "deepseek",
  "fireworks",
  "gemini",
  "kimi",
  "ollama",
  "openai",
  "qwen",
  "routerplus",
  "zai",
]);

function normalizeProvider(provider: string): string {
  const lower = provider.trim().toLowerCase();
  const dashIndex = lower.indexOf("-");
  if (dashIndex > 0) {
    const prefix = lower.slice(0, dashIndex);
    if (KNOWN_PROVIDERS.has(prefix)) {
      return prefix;
    }
  }
  return lower;
}

export function ProviderIcon({ provider, size = 18 }: ProviderIconProps) {
  const slug = normalizeProvider(provider);
  const [failed, setFailed] = useState("");
  if (!KNOWN_PROVIDERS.has(slug) || slug === failed)
    return <Plug size={size} className="shrink-0" aria-hidden="true" />;
  return (
    <img
      src={`/admin/assets/${slug}.svg`}
      width={size}
      height={size}
      className="shrink-0 object-contain"
      alt=""
      onError={() => setFailed(slug)}
    />
  );
}
interface ConnectionStatusProps {
  state: string;
}

interface StatusDescriptor {
  icon: LucideIcon;
  label: string;
  className: string;
}

const STATUS_MAP: Record<string, StatusDescriptor> = {
  active: {
    icon: CircleCheck,
    label: "Active",
    className: "text-success",
  },
  paused: {
    icon: Pause,
    label: "Paused",
    className: "text-warning",
  },
  disabled: {
    icon: Ban,
    label: "Disabled",
    className: "text-muted-foreground",
  },
  auth_error: {
    icon: ShieldAlert,
    label: "Auth error",
    className: "text-destructive",
  },
};

export function ConnectionStatus({ state }: ConnectionStatusProps) {
  const key = state.trim().toLowerCase();
  const descriptor = STATUS_MAP[key];
  if (!Object.hasOwn(STATUS_MAP, key)) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium shrink-0 whitespace-nowrap text-muted-foreground">
        {state}
      </span>
    );
  }
  const Icon = descriptor.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 whitespace-nowrap ${descriptor.className}`}
    >
      <Icon size={14} className="shrink-0" aria-hidden="true" />
      <span>{descriptor.label}</span>
    </span>
  );
}
