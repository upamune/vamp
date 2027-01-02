import { KeyHint, useShortcut } from "@/components/shortcuts";
import { ConnectionList } from "@/components/connection-list";
import { Pagination } from "@/components/pagination";
import SubscriptionPanel from "./SubscriptionPanel";
import Advanced from "./Advanced";
import Custom from "./Custom";
import { useMemo, useState, useRef, useLayoutEffect, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, KeyRound, X, LogIn } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PauseDialog } from "@/components/ui/pause-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { post, type Connection, type Overview } from "../api";

const num = (v: string): number | undefined => (v.trim() === "" ? undefined : Number(v));

function useErr(): [string, (m: string) => void, (e: unknown) => void] {
  const [err, setErr] = useState("");
  return [err, setErr, (e: unknown) => setErr(e instanceof Error ? e.message : String(e))];
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid grid-cols-1 gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ErrAlert({ msg }: { msg: string }) {
  return msg ? (
    <p
      role="alert"
      className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {msg}
    </p>
  ) : null;
}

function Section({ name }: { name: string }) {
  return <h2 className="text-xs font-semibold tracking-wide text-muted-foreground">{name}</h2>;
}

type Panel = { kind: "limits" | "probe"; conn: Connection };
type Editor = { open: boolean; advanced?: boolean; subscription?: boolean; conn?: Connection };
type Attempt = {
  upstream_model: string;
  connection_id: string;
  status: number | null;
  error: string | null;
  latency_ms: number;
};
type Excluded = { connection_id: string; reason: string };
type ProbeResult = { attempts: Attempt[]; excluded: Excluded[] };

type Props = { data: Overview };

export default function Connections({ data }: Props) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr, setErrFrom] = useErr();
  const [editor, setEditor] = useState<Editor>({ open: false });
  const [panel, setPanel] = useState<Panel | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (editor.open || panel) editorRef.current?.scrollIntoView({ block: "nearest" });
  }, [editor, panel]);
  const [probe, setProbe] = useState<ProbeResult | null>(null);

  const refresh = async () => {
    await qc.invalidateQueries();
  };

  const run = async (key: string, action: string, body: object) => {
    setBusy(key);
    setErr("");
    try {
      await post(action, body);
      await refresh();
      return true;
    } catch (e) {
      setErrFrom(e);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return data.connections.filter(
      (c) => !t || c.id.toLowerCase().includes(t) || c.provider.toLowerCase().includes(t),
    );
  }, [data.connections, q]);

  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(list.length / 20));
  const cursor = Math.min(page, pages - 1);
  const resume = (c: Connection) =>
    void run("resume-" + c.id, "set_connection_state", { id: c.id, action: "resume" });

  const move = async (c: Connection, priority: number) => {
    if (busy || priority === c.priority || priority < 0 || priority >= data.connections.length)
      return;
    const prior = data.connections;
    const next = prior.filter((row) => row.id !== c.id);
    next.splice(priority, 0, c);
    const reordered = next.map((row, index) => ({ ...row, priority: index }));
    setBusy(c.id);
    setErr("");
    try {
      await qc.cancelQueries({ queryKey: ["overview"] });
      qc.setQueryData<Overview>(
        ["overview"],
        (prev) => prev && { ...prev, connections: reordered },
      );
      await post("set_priority", { id: c.id, priority });
      if (!q.trim()) setPage(Math.floor(priority / 20));
      await refresh();
    } catch (e) {
      qc.setQueryData<Overview>(["overview"], (prev) => prev && { ...prev, connections: prior });
      setErrFrom(e);
    } finally {
      setBusy(null);
    }
  };
  const [dialog, setDialog] = useState<{
    kind: "pause" | "remove" | "position";
    conn: Connection;
  } | null>(null);
  const closeDialog = () => setDialog(null);
  const act = (c: Connection, action: string) => {
    switch (action) {
      case "pause":
      case "remove":
      case "position":
        return setDialog({ kind: action, conn: c });
      case "resume":
        return resume(c);
      case "activate":
      case "deactivate":
        return void run("state-" + c.id, "set_connection_state", { id: c.id, action });
      case "probe":
        openProbe(c);
        break;
      case "limits":
        openLimits(c);
        break;
      case "edit":
        openEditor(c);
        break;
    }
  };

  const openEditor = (conn?: Connection) => {
    setProbe(null);
    setPanel(null);
    setEditor({ open: true, conn, advanced: conn ? !conn.custom_models.length : false });
  };

  const openAdvanced = (subscription = false) => {
    setProbe(null);
    setPanel(null);
    setEditor({ open: true, advanced: !subscription, subscription });
  };

  const closeEditor = () => setEditor({ open: false });

  const openLimits = (c: Connection) => {
    closeEditor();
    setProbe(null);
    setPanel({ kind: "limits", conn: c });
  };

  const openProbe = (c: Connection) => {
    closeEditor();
    setProbe(null);
    setPanel({ kind: "probe", conn: c });
  };

  const searchRef = useRef<HTMLInputElement>(null);
  useShortcut("search", () => {
    searchRef.current?.focus();
    searchRef.current?.select();
  });
  useShortcut("custom", () => openEditor(), !editor.open && !panel && !busy);
  useShortcut("subscription", () => openAdvanced(true), !editor.open && !panel && !busy);
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative max-w-sm flex-1 basis-56">
          <Search
            aria-hidden
            size={16}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={searchRef}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !e.nativeEvent.isComposing && e.keyCode !== 229)
                e.currentTarget.blur();
            }}
            aria-keyshortcuts="/"
            aria-label="Search connections"
            placeholder="Search connections"
            value={q}
            onChange={(e) => {
              setPage(0);
              setQ(e.target.value);
            }}
            className="pl-8 pr-10"
          />
          <KeyHint
            name="search"
            className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 text-muted-foreground md:inline-flex"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={editor.open}
            onClick={() => openAdvanced(true)}
          >
            <LogIn aria-hidden /> Subscription{" "}
            <KeyHint name="subscription" className="hidden lg:inline-flex text-muted-foreground" />
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={editor.open}
            onClick={() => openAdvanced()}
          >
            <KeyRound aria-hidden /> Use credential
          </Button>
          <Button
            type="button"
            variant="default"
            disabled={editor.open}
            onClick={() => openEditor()}
          >
            <Plus aria-hidden size={16} /> Custom URL{" "}
            <KeyHint name="custom" className="hidden lg:inline-flex opacity-80" />
          </Button>
        </div>
      </div>
      <ErrAlert msg={err} />
      {(editor.open || panel) && (
        <div data-block-navigation className="scroll-mt-20" ref={editorRef}>
          {editor.open && editor.advanced && (
            <div key={editor.conn?.id ?? "new-advanced"}>
              <Advanced data={data} connection={editor.conn} onClose={closeEditor} />
            </div>
          )}
          {editor.open && editor.subscription && (
            <section className="panel grid gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Add subscription</h2>
                <Button
                  aria-label="Close subscription"
                  size="icon"
                  variant="ghost"
                  onClick={closeEditor}
                >
                  <X aria-hidden />
                </Button>
              </div>
              <SubscriptionPanel credentials={data.credentials.map((c) => c.ref_id)} />
            </section>
          )}
          {editor.open && !editor.advanced && !editor.subscription && (
            <div key={editor.conn?.id ?? "new-custom"}>
              <Custom data={data} connection={editor.conn} onClose={closeEditor} />
            </div>
          )}
          {panel?.kind === "limits" && (
            <LimitsPanel
              key={"limits-" + panel.conn.id}
              conn={panel.conn}
              onClose={() => setPanel(null)}
              onSave={(body) =>
                run("lim-" + panel.conn.id, "set_account_limits", {
                  connection_id: panel.conn.id,
                  ...body,
                })
              }
              busy={busy !== null}
            />
          )}
          {panel?.kind === "probe" && (
            <ProbePanel
              key={"probe-" + panel.conn.id}
              conn={panel.conn}
              onClose={() => {
                setProbe(null);
                setPanel(null);
              }}
              result={probe}
              setResult={setProbe}
              onRun={async (body) => {
                setBusy("probe");
                setErr("");
                try {
                  setProbe(
                    await post<ProbeResult>("check_access", {
                      connection_id: panel.conn.id,
                      ...body,
                    }),
                  );
                  await refresh();
                } catch (e) {
                  setErrFrom(e);
                } finally {
                  setBusy(null);
                }
              }}
              busy={busy !== null}
            />
          )}
        </div>
      )}
      <Pagination page={cursor} pages={pages} onPage={setPage} />
      <ConnectionList
        rows={list.slice(cursor * 20, cursor * 20 + 20)}
        busy={busy !== null || editor.open}
        filtered={!!q.trim()}
        total={list.length}
        onMove={move}
        onAction={act}
      />
      {dialog?.kind === "pause" && (
        <PauseDialog
          name={dialog.conn.id}
          onClose={closeDialog}
          onPause={(seconds) => {
            closeDialog();
            const { id } = dialog.conn;
            void run("pause-" + id, "set_connection_state", {
              id,
              action: "pause",
              pause_seconds: seconds,
            });
          }}
        />
      )}
      {dialog?.kind === "remove" && (
        <ConfirmDialog
          title={`Remove ${dialog.conn.id} from routing?`}
          description="The credential stays registered."
          confirmLabel="Remove"
          destructive
          onClose={closeDialog}
          onConfirm={() => {
            const { id } = dialog.conn;
            void run("rm-" + id, "remove_connection", { id });
          }}
        />
      )}
      {dialog?.kind === "position" && (
        <PositionDialog
          conn={dialog.conn}
          count={data.connections.length}
          onClose={closeDialog}
          onMove={(index) => {
            closeDialog();
            void move(dialog.conn, index);
          }}
        />
      )}
    </div>
  );
}

function PositionDialog({
  conn,
  count,
  onClose,
  onMove,
}: {
  conn: Connection;
  count: number;
  onClose: () => void;
  onMove: (index: number) => void;
}) {
  return (
    <Dialog
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-80" initialFocus="input">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            onMove(Number(new FormData(e.currentTarget).get("position")) - 1);
          }}
        >
          <DialogTitle className="font-semibold">Move {conn.id}</DialogTitle>
          <Field label={`Position (1 to ${count})`}>
            <Input
              type="number"
              name="position"
              min={1}
              max={count}
              defaultValue={String(conn.priority + 1)}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Move</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LimitsPanel({
  conn,
  onClose,
  onSave,
  busy,
}: {
  conn: Connection;
  onClose: () => void;
  onSave: (b: object) => void;
  busy: boolean;
}) {
  const [f, setF] = useState({
    rpm: conn.limits.rpm?.toString() ?? "",
    itpm: conn.limits.itpm?.toString() ?? "",
    otpm: conn.limits.otpm?.toString() ?? "",
    daily_budget_usd: conn.limits.daily_budget_usd?.toString() ?? "",
    monthly_budget_usd: conn.limits.monthly_budget_usd?.toString() ?? "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b: Record<string, number | null> = {};
    for (const k of Object.keys(f) as (keyof typeof f)[]) {
      const v = num(f[k]);
      b[k] = v === undefined || Number.isNaN(v) ? null : v;
    }
    onSave(b);
  };
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <Section name={"Limits · " + conn.id} />
      <form className="mt-2 grid gap-2" onSubmit={submit}>
        <p className="text-xs text-muted-foreground">Leave blank to remove a limit.</p>
        {(
          [
            ["daily_budget_usd", "Daily USD"],
            ["monthly_budget_usd", "Monthly USD"],
            ["rpm", "RPM"],
            ["itpm", "Input tokens / min"],
            ["otpm", "Output tokens / min"],
          ] as const
        ).map(([k, l]) => (
          <Field key={k} label={l}>
            <Input type="number" min="0" step="any" id={k} value={f[k]} onChange={set(k)} />
          </Field>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Save limits
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}

function ProbePanel({
  conn,
  onClose,
  result,
  setResult,
  onRun,
  busy,
}: {
  conn: Connection;
  onClose: () => void;
  result: ProbeResult | null;
  setResult: (r: ProbeResult | null) => void;
  onRun: (b: object) => void;
  busy: boolean;
}) {
  const [model, setModel] = useState("");
  const [confirming, setConfirming] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) setConfirming(true);
  };
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <Section name={"Test access · " + conn.id} />
      <p role="note" className="mt-2 text-sm text-warning">
        A real request may incur charges.
      </p>
      <form className="mt-2 grid gap-2" onSubmit={submit}>
        <Field label="Model (optional)">
          <Input
            id="probe-model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="auto"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Send probe
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setResult(null);
              onClose();
            }}
          >
            Close
          </Button>
        </div>
      </form>
      {confirming && (
        <ConfirmDialog
          title={`Send a real probe request for ${conn.id}?`}
          description="It may incur charges."
          confirmLabel="Send probe"
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            setResult(null);
            onRun(model.trim() ? { model: model.trim() } : {});
          }}
        />
      )}
      {result && result.attempts.length > 0 && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 pr-2">Upstream</th>
                <th className="py-1 pr-2">Via</th>
                <th className="py-1 pr-2">Status</th>
                <th className="py-1 pr-2">Error</th>
                <th className="py-1 pr-2">ms</th>
              </tr>
            </thead>
            <tbody>
              {result.attempts.map((a, i) => (
                <tr key={i}>
                  <td className="py-1 pr-2 font-mono">{a.upstream_model}</td>
                  <td className="py-1 pr-2 font-mono">{a.connection_id}</td>
                  <td className="py-1 pr-2">{a.status ?? "—"}</td>
                  <td className="py-1 pr-2 text-muted-foreground">{a.error ?? "—"}</td>
                  <td className="py-1 pr-2">{a.latency_ms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result && result.excluded.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Excluded: {result.excluded.map((x) => `${x.connection_id} (${x.reason})`).join(", ")}
        </p>
      )}
    </div>
  );
}
