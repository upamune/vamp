import { KeyHint, useShortcut } from "@/components/shortcuts";
import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Check, Copy, KeyRound, Plus, RotateCw, X } from "lucide-react";
import { post, fmt, money, stamp, type Overview } from "../api";
import { useClipboard } from "@mantine/hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionMenu } from "@/components/action-menu";

type Props = { data: Overview };

const NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const EXPIRY_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: "Never" },
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 365, label: "365 days" },
];

type Action = { kind: "rotate" | "revoke"; id: string };

export default function Keys({ data }: Props) {
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [showRevoked, setShowRevoked] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const now = data.at_ms;
  const active = useMemo(
    () => data.keys.filter((k) => !k.revoked && (k.expires_ms === 0 || k.expires_ms > now)),
    [data.keys, now],
  );
  const revoked = useMemo(() => data.keys.filter((k) => k.revoked), [data.keys]);
  const expired = useMemo(
    () => data.keys.filter((k) => !k.revoked && k.expires_ms > 0 && k.expires_ms <= now),
    [data.keys, now],
  );
  const visible = useMemo(() => {
    if (showRevoked) return data.keys;
    return data.keys.filter((k) => !k.revoked);
  }, [data.keys, showRevoked]);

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
      setAction(null);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  }

  function onAction(id: string, value: string) {
    if (value === "rotate" || value === "revoke") setAction({ kind: value, id });
  }

  useShortcut("newKey", () => setModalOpen(true), !modalOpen && !secret && !action && !pending);
  const closeSecret = () => setSecret(null);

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

      {secret && <SecretPanel value={secret} onDone={closeSecret} />}

      {action && !secret && (
        <section className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {action.kind === "rotate" ? (
              <RotateCw aria-hidden="true" size={16} />
            ) : (
              <Ban aria-hidden="true" size={16} />
            )}
            {action.kind === "rotate" ? "Rotate API key?" : "Revoke API key?"}
          </h2>
          <p className="text-sm">
            {action.kind === "revoke" ? (
              <>
                Revoke key <span className="mono break-all">{action.id}</span>? This cannot be
                undone.
              </>
            ) : (
              <>
                Rotate key <span className="mono break-all">{action.id}</span>? The previous secret
                will stop working. Update your clients with the new secret.
              </>
            )}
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
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setAction(null)}
            >
              Cancel
            </Button>
          </div>
        </section>
      )}

      {!secret && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
              <KeyRound aria-hidden="true" size={16} /> API keys
              <span className="text-xs font-normal text-muted-foreground">
                {active.length} active
                {expired.length > 0 ? ` · ${expired.length} expired` : ""}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              {revoked.length > 0 && (
                <label className="flex flex-row! items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={showRevoked}
                    onChange={(e) => setShowRevoked(e.target.checked)}
                  />
                  Show revoked ({revoked.length})
                </label>
              )}
              {!action && (
                <Button type="button" variant="default" onClick={() => setModalOpen(true)}>
                  <Plus aria-hidden="true" size={14} /> New key{" "}
                  <KeyHint name="newKey" className="hidden md:inline-flex opacity-80" />
                </Button>
              )}
            </div>
          </div>

          {data.keys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No keys yet.</p>
          ) : visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active keys.</p>
          ) : (
            <ul className="flex flex-col divide-y rounded-lg border">
              {visible.map((k) => {
                const isExpired = k.expires_ms > 0 && k.expires_ms <= now;
                const status = k.revoked
                  ? { label: "revoked", cls: "text-destructive" }
                  : isExpired
                    ? { label: "expired", cls: "text-muted-foreground" }
                    : { label: "active", cls: "text-success" };
                const actionable = !k.revoked && !isExpired;
                return (
                  <li key={k.id} className="flex items-start justify-between gap-2 p-3 sm:gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="mono break-all text-sm font-medium">{k.id}</span>
                        <span className={`text-xs ${status.cls}`}>{status.label}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="whitespace-nowrap">
                          Expires: {k.expires_ms > 0 ? stamp(k.expires_ms) : "Never"}
                        </span>
                        <span className="whitespace-nowrap">
                          Scope: {k.all_models ? "All models" : "Restricted"}
                        </span>
                        <span className="whitespace-nowrap">
                          Usage: {fmt(k.requests)} req
                          {k.micros > 0 ? ` · ${money(k.micros / 1e6)}` : ""}
                          {k.denied > 0 ? ` · ${fmt(k.denied)} denied` : ""}
                        </span>
                      </div>
                    </div>
                    {actionable && (
                      <div className="shrink-0 sm:self-center">
                        <ActionMenu
                          label={`Actions for ${k.id}`}
                          disabled={pending}
                          items={[
                            { value: "rotate", label: "Rotate", icon: RotateCw },
                            {
                              value: "revoke",
                              label: "Revoke",
                              icon: Ban,
                              destructive: true,
                            },
                          ]}
                          onAction={(v) => onAction(k.id, v)}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {modalOpen && (
        <CreateKeyDialog
          onClose={() => setModalOpen(false)}
          onCreated={async (secretValue) => {
            setSecret(secretValue);
            setModalOpen(false);
            await refresh();
          }}
          onBusy={setPending}
        />
      )}
    </div>
  );
}

function CreateKeyDialog({
  onClose,
  onCreated,
  onBusy,
}: {
  onClose: () => void;
  onCreated: (secret: string) => void | Promise<void>;
  onBusy: (b: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [days, setDays] = useState(0);
  const [localErr, setLocalErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useLayoutEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    dlg.showModal();
    nameRef.current?.focus();
    return () => dlg.close();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 128 || !NAME_RE.test(trimmed)) {
      setLocalErr(
        "Name must start with a letter or digit and may contain letters, digits, _ . - (max 128).",
      );
      return;
    }
    setLocalErr(null);
    setSubmitting(true);
    onBusy(true);
    try {
      const res = await post<{ key: string }>("create_key", {
        id: trimmed,
        days: Number(days),
        scope: "all",
      });
      await onCreated(res.key);
    } catch (e2) {
      setLocalErr(e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setSubmitting(false);
      onBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-key-title"
      className="fixed inset-0 m-auto h-fit w-[min(32rem,calc(100vw-2rem))] rounded-lg border bg-background p-0 text-foreground shadow-lg backdrop:bg-black/50 open:flex open:flex-col"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="create-key-title" className="flex items-center gap-2 text-base font-semibold">
            <KeyRound aria-hidden="true" size={16} /> New API key
          </h2>
          <Button
            type="button"
            variant="ghost"
            aria-label="Close"
            disabled={submitting}
            onClick={onClose}
          >
            <X aria-hidden="true" size={16} />
          </Button>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="ck-name" className="text-sm font-medium">
            Name
          </label>
          <Input
            ref={nameRef}
            id="ck-name"
            name="name"
            className="mono"
            autoComplete="off"
            spellCheck={false}
            maxLength={128}
            disabled={submitting}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="laptop"
            required
            aria-describedby="ck-name-help"
          />
          <p id="ck-name-help" className="text-xs text-muted-foreground">
            This key can use all models without per-key limits.
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="ck-days" className="text-sm font-medium">
            Expiration
          </label>
          <ExpiryPicker id="ck-days" value={days} onChange={setDays} disabled={submitting} />
        </div>

        {localErr && (
          <p role="alert" className="text-sm text-destructive">
            {localErr}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="default" disabled={submitting}>
            {submitting ? "Creating…" : "Create key"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

function ExpiryPicker({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <div
      id={id}
      role="radiogroup"
      aria-label="Expiration"
      className="grid grid-cols-3 gap-1 sm:grid-cols-5"
    >
      {EXPIRY_OPTIONS.map((opt) => {
        const checked = value === opt.value;
        return (
          <label
            key={opt.value}
            className={`flex cursor-pointer focus-within:ring-2 focus-within:ring-ring items-center justify-center rounded-md border px-1 py-2 text-center text-sm transition-colors ${
              checked
                ? "border-primary bg-primary/10 font-medium"
                : "border-border hover:bg-accent/50"
            } ${disabled ? "pointer-events-none opacity-50" : ""}`}
          >
            <input
              type="radio"
              name={`${id}-opt`}
              className="sr-only"
              value={opt.value}
              checked={checked}
              disabled={disabled}
              onChange={() => onChange(opt.value)}
            />
            <span>{opt.label}</span>
          </label>
        );
      })}
    </div>
  );
}

function SecretPanel({ value, onDone }: { value: string; onDone: () => void }) {
  const { copied, copy } = useClipboard();
  return (
    <section
      data-block-navigation
      className="flex flex-col gap-3 rounded-lg border border-emerald-400 bg-emerald-500/10 p-4"
    >
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Check aria-hidden="true" size={16} /> Key issued — copy now
      </h2>
      <p className="text-sm text-muted-foreground">
        This secret will not be shown again. Clear it when you have stored it safely.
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
      <div>
        <Button type="button" variant="default" onClick={onDone}>
          Done
        </Button>
      </div>
    </section>
  );
}
