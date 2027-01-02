import type { Overview } from "./api";
import { isNumber, isObject as isRecord, isString } from "effect/Predicate";

const isFiniteNumber = (u: unknown): u is number => isNumber(u) && Number.isFinite(u);
const isNullableNumber = (u: unknown): u is number | null => u === null || isFiniteNumber(u);
const hasString = (r: Record<string, unknown>, k: string): boolean => isString(r[k]);

function isLimits(u: unknown): boolean {
  if (!isRecord(u)) return false;
  return (
    isNullableNumber(u.rpm) &&
    isNullableNumber(u.itpm) &&
    isNullableNumber(u.otpm) &&
    isNullableNumber(u.daily_budget_usd) &&
    isNullableNumber(u.monthly_budget_usd)
  );
}

function isConnection(u: unknown): boolean {
  if (!isRecord(u)) return false;
  return (
    hasString(u, "id") &&
    hasString(u, "provider") &&
    isNumber(u.priority) &&
    isLimits(u.limits) &&
    (isRecord(u.credential) || u.credential === null) &&
    isRecord(u.month) &&
    Array.isArray(u.cooldowns) &&
    Array.isArray(u.custom_models)
  );
}

function isRequest(u: unknown): boolean {
  if (!isRecord(u)) return false;
  return (
    isNumber(u.ts_ms) &&
    hasString(u, "connection_id") &&
    hasString(u, "model") &&
    isNumber(u.status) &&
    isNumber(u.latency_ms)
  );
}

function isLimitStatus(u: unknown): boolean {
  if (!isRecord(u)) return false;
  return hasString(u, "connection_id") && isLimits(u.limits);
}

function isKeyView(u: unknown): boolean {
  if (!isRecord(u)) return false;
  return hasString(u, "id") && isRecord(u.policy) && isNumber(u.requests);
}

function isTerminal(u: unknown): boolean {
  if (!isRecord(u)) return false;
  return hasString(u, "id") && hasString(u, "name") && isNumber(u.created_ms);
}

function all(u: unknown, g: (x: unknown) => boolean): boolean {
  return Array.isArray(u) && u.every(g);
}

export function isOverview(input: unknown): input is Overview {
  if (!isRecord(input)) return false;
  if (!isFiniteNumber(input.at_ms)) return false;
  if (!isRecord(input.policy) || !isRecord(input.today) || !isRecord(input.month)) return false;
  return (
    all(input.connections, isConnection) &&
    all(input.requests, isRequest) &&
    all(input.limits, isLimitStatus) &&
    all(input.keys, isKeyView) &&
    all(input.devices, isTerminal) &&
    all(input.aliases, (x) => isRecord(x) && hasString(x, "alias")) &&
    all(input.pins, (x) => isRecord(x) && hasString(x, "model")) &&
    all(input.features, (x) => isRecord(x) && hasString(x, "alias")) &&
    all(
      input.paths,
      (x) =>
        isRecord(x) &&
        hasString(x, "model") &&
        all(x.targets, (t) => isRecord(t) && hasString(t, "connection") && hasString(t, "model")),
    ) &&
    all(input.credentials, (x) => isRecord(x) && hasString(x, "provider"))
  );
}
