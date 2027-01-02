import { KeyHint, useShortcut } from "@/components/shortcuts";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Monitor, X, Check, Trash2 } from "lucide-react";
import { type Overview, type Terminal, post, stamp } from "../api";
type Pending = { id: string; name: string };
type Err = { msg: string; id?: string };
function Row({
  t,
  onRevoke,
  busy,
}: {
  t: Terminal;
  onRevoke: (t: Terminal) => void;
  busy: boolean;
}) {
  return (
    <tr>
      <td className="mono">{t.name}</td>
      <td className="muted">{stamp(t.created_ms)}</td>
      <td className="muted">{stamp(t.expires_ms)}</td>
      <td className="text-right">
        <Button variant="destructive" disabled={busy} onClick={() => onRevoke(t)}>
          <Trash2 aria-hidden size={14} /> Revoke
        </Button>
      </td>
    </tr>
  );
}
export default function Devices({ data }: { data: Overview }) {
  const qc = useQueryClient();
  const [code, setCode] = useState(() => {
    const codes = new URLSearchParams(location.search).getAll("user_code");
    return location.pathname === "/admin/device" &&
      codes.length === 1 &&
      /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(codes[0])
      ? codes[0]
      : "";
  });
  useEffect(() => {
    if (location.pathname === "/admin/device")
      history.replaceState(history.state, "", "/admin/#/devices");
  }, []);
  const [pending, setPending] = useState<Pending | null>(null);
  const [err, setErr] = useState<Err | null>(null);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState("");
  const [confirm, setConfirm] = useState<Terminal | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  useShortcut("pair", () => codeRef.current?.focus(), !busy && !confirm && !pending);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["overview"] });
  async function review(e: React.FormEvent) {
    e.preventDefault();
    const c = code.trim();
    if (!c) return;
    setErr(null);
    setOk("");
    setBusy(true);
    try {
      const p = await post<Pending>("review_device", { code: c });
      setPending(p);
    } catch (x) {
      setErr({ msg: x instanceof Error ? x.message : String(x) });
    } finally {
      setBusy(false);
    }
  }
  async function decide(kind: "approve_device" | "deny_device") {
    if (!pending) return;
    setErr(null);
    setOk("");
    setBusy(true);
    try {
      await post(kind, { id: pending.id });
      setOk(kind === "approve_device" ? "Device approved." : "Device denied.");
      setPending(null);
      setCode("");
      await invalidate();
    } catch (x) {
      setErr({ id: pending.id, msg: x instanceof Error ? x.message : String(x) });
    } finally {
      setBusy(false);
    }
  }
  async function revoke(t: Terminal) {
    setErr(null);
    setOk("");
    setBusy(true);
    try {
      await post("revoke_device", { id: t.id });
      setOk(`Revoked ${t.name}.`);
      setConfirm(null);
      await invalidate();
    } catch (x) {
      setErr({ id: t.id, msg: x instanceof Error ? x.message : String(x) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="spread">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Monitor aria-hidden size={18} /> Pair a terminal
          </h2>
          <span className="meta-label">30-day access</span>
        </div>
        <p className="muted">
          Run <span className="mono">vamp connect</span> on your terminal. Check that the code
          matches before reviewing the device.
        </p>
        <form className="row items-end!" onSubmit={review}>
          <label className="flex-1 basis-48">
            <span className="label inline-flex items-center gap-1.5">
              Pairing code{" "}
              <KeyHint name="pair" className="hidden md:inline-flex text-muted-foreground" />
            </span>
            <Input
              ref={codeRef}
              aria-keyshortcuts="P"
              className="input mono"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="XXXX-XXXX"
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              required
            />
          </label>
          <Button
            variant="default"
            className="min-w-28"
            type="submit"
            disabled={busy || !code.trim()}
          >
            {busy ? "Checking…" : "Review"}
          </Button>
        </form>
        <div role="status" className="min-h-6 text-sm">
          {err && !err.id && <span className="text-destructive">{err.msg}</span>}
          {ok && <span className="text-success">{ok}</span>}
        </div>
        {pending && (
          <div className="panel stack">
            <div className="spread">
              <div>
                <div className="muted text-sm">Terminal</div>
                <div className="mono text-base">{pending.name}</div>
              </div>
              <ShieldCheck aria-hidden className="text-emerald-600" />
            </div>
            <div
              role="note"
              className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            >
              Approving grants this terminal permission to list your connections and add provider
              accounts for the next 30 days.
            </div>
            {err && err.id === pending.id && (
              <p role="alert" className="text-red-600">
                {err.msg}
              </p>
            )}
            <div className="row">
              <Button variant="default" disabled={busy} onClick={() => decide("approve_device")}>
                <Check aria-hidden size={14} /> Approve
              </Button>
              <Button variant="destructive" disabled={busy} onClick={() => decide("deny_device")}>
                <X aria-hidden size={14} /> Deny
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setPending(null);
                  setErr(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </section>
      <section className="panel stack">
        <h2 className="text-lg font-semibold">Current devices</h2>
        {data.devices.length === 0 ? (
          <p className="muted">No paired terminals.</p>
        ) : (
          <div className="scroll">
            <table className="w-full">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Created</th>
                  <th>Expires</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.devices.map((t) => (
                  <Row
                    key={t.id}
                    t={t}
                    busy={busy}
                    onRevoke={(x) => {
                      setConfirm(x);
                      setErr(null);
                      setOk("");
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {confirm && (
          <div className="panel stack">
            <p>
              Revoke <span className="mono">{confirm.name}</span>? This terminal loses access
              immediately.
            </p>
            {err && err.id === confirm.id && (
              <p role="alert" className="text-red-600">
                {err.msg}
              </p>
            )}
            <div className="row">
              <Button variant="destructive" disabled={busy} onClick={() => revoke(confirm)}>
                Revoke
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
