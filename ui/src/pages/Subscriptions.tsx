import { SelectField } from "@/components/ui/select";
import { ProviderIcon } from "@/components/connection";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { post } from "../api";

type LoginState = { session_id: string; url: string; user_code: string } | null;
const VENDORS = ["codex", "gemini", "claude"] as const;
type Vendor = (typeof VENDORS)[number];

export default function Subscriptions() {
  const qc = useQueryClient();
  const [detected, setDetected] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState<string | null>(null);
  const [importResults, setImportResults] = useState<
    { vendor: string; status: string; reason: string }[]
  >([]);
  const [loginVendor, setLoginVendor] = useState<"codex" | "gemini">("codex");
  const [method, setMethod] = useState<"device" | "browser">("browser");
  const [credentialRef, setCredentialRef] = useState("");
  const [starting, setStarting] = useState(false);
  const [login, setLogin] = useState<LoginState>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [completing, setCompleting] = useState(false);

  const [scanError, setScanError] = useState("");
  const [scanStatus, setScanStatus] = useState("");
  const [importError, setImportError] = useState("");
  const [importStatus, setImportStatus] = useState("");
  const [startError, setStartError] = useState("");
  const [startStatus, setStartStatus] = useState("");
  const [completeError, setCompleteError] = useState("");
  const [completeStatus, setCompleteStatus] = useState("");

  const loginActive = login !== null || starting;

  async function scan() {
    if (scanning) return;
    setScanning(true);
    setScanError("");
    setScanStatus("");
    try {
      const res = await post<string[]>("discover", {});
      setDetected(res);
      setScanStatus(
        res.length > 0
          ? `Found ${res.length} subscription${res.length === 1 ? "" : "s"}.`
          : "No subscriptions detected.",
      );
    } catch (e) {
      setScanError(`Scan failed. ${(e as Error).message}`);
    } finally {
      setScanning(false);
    }
  }

  async function doImport(vendor: string) {
    if (importing) return;
    setImporting(vendor);
    setImportError("");
    setImportStatus("");
    try {
      const res = await post<{ results: { vendor: string; status: string; reason: string }[] }>(
        "import_cli_subscriptions",
        { vendors: [vendor] },
      );
      setImportResults((prev) => [...prev, ...res.results]);
      await qc.invalidateQueries({ queryKey: ["overview"] });
      await qc.invalidateQueries({ queryKey: ["graph"] });
      const ok = res.results.every((r) => r.status !== "error");
      setImportStatus(ok ? `Imported ${vendor}.` : `Import for ${vendor} completed with errors.`);
    } catch (e) {
      setImportError(`Import failed for ${vendor}: ${(e as Error).message}. Try again.`);
    } finally {
      setImporting(null);
    }
  }

  async function startLogin() {
    if (starting || !credentialRef) return;
    setStarting(true);
    setStartError("");
    setStartStatus("");
    try {
      const res = await post<{ session_id: string; url: string; user_code: string }>(
        "start_subscription_login",
        { vendor: loginVendor, credential_ref: credentialRef, method },
      );
      setLogin(res);
      setStartStatus("Login session started. Open the sign-in link and complete the flow.");
    } catch (e) {
      setStartError(`Could not start login: ${(e as Error).message}. Try again.`);
    } finally {
      setStarting(false);
    }
  }

  async function completeLogin() {
    if (!login || completing) return;
    setCompleting(true);
    setCompleteError("");
    setCompleteStatus("");
    try {
      const body: { session_id: string; callback_url?: string } = { session_id: login.session_id };
      if (method === "browser") body.callback_url = callbackUrl;
      const res = await post<{ status: string }>("complete_subscription_login", body);
      if (res.status === "pending") {
        setCompleteStatus("Login is still pending. Finish sign-in, then complete again.");
      } else if (res.status === "done") {
        await qc.invalidateQueries({ queryKey: ["overview"] });
        await qc.invalidateQueries({ queryKey: ["graph"] });
        setLogin(null);
        setCredentialRef("");
        setCallbackUrl("");
        setCompleteStatus("Login completed.");
      } else {
        setCompleteStatus(`Login status: ${res.status}.`);
      }
    } catch (e) {
      setCompleteError(`Could not complete login: ${(e as Error).message}. Try again.`);
    } finally {
      setCompleting(false);
    }
  }

  function cancelLogin() {
    setLogin(null);
    setCallbackUrl("");
    setStartError("");
    setStartStatus("");
    setCompleteError("");
    setCompleteStatus("");
  }

  return (
    <div className="panel stack">
      <h2>Subscriptions</h2>

      <section className="stack">
        <h3>Detect CLI subscriptions</h3>
        <div className="row">
          <Button variant="default" className="min-w-28" onClick={scan} disabled={scanning}>
            {scanning ? "Scanning…" : "Scan"}
          </Button>
        </div>
        <div role="status" className="min-h-11 text-sm">
          {scanError ? <span className="text-destructive">{scanError}</span> : scanStatus}
        </div>
        <div className="stack">
          {VENDORS.map((v: Vendor) => (
            <div className="row min-h-11" key={v}>
              <ProviderIcon provider={v} size={24} />
              <span>{v}</span>
              {detected.includes(v) && (
                <Button
                  variant="outline"
                  className="min-w-36"
                  onClick={() => doImport(v)}
                  disabled={importing !== null}
                >
                  {importing === v ? "Importing…" : "Confirm import"}
                </Button>
              )}
            </div>
          ))}
        </div>
        {importError && <p role="alert">{importError}</p>}
        {importStatus && <p className="muted">{importStatus}</p>}
        {importResults.length > 0 && (
          <ul className="muted">
            {importResults.map((r, i) => (
              <li key={i}>
                {r.vendor}: {r.status} {r.reason}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="stack">
        <h3>Log in to a subscription</h3>
        <div className="grid2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="subscriptions-vendor">Vendor</label>
            <SelectField
              id="subscriptions-vendor"
              label="Vendor"
              options={["codex", "gemini"]}
              value={loginVendor}
              disabled={loginActive}
              onValueChange={(x) => {
                setLoginVendor(x as "codex" | "gemini");
                if (x === "gemini") setMethod("browser");
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="subscriptions-method">Method</label>
            <SelectField
              id="subscriptions-method"
              label="Method"
              options={loginVendor === "codex" ? ["device", "browser"] : ["browser"]}
              value={method}
              disabled={loginActive}
              onValueChange={(x) => setMethod(x as "device" | "browser")}
            />
          </div>
        </div>
        <label>
          Credential reference
          <Input
            value={credentialRef}
            disabled={loginActive}
            onChange={(e) => setCredentialRef(e.target.value)}
            placeholder="name of stored credential"
          />
        </label>
        <p className="muted">Warning: using an existing credential reference will overwrite it.</p>
        <div className="row">
          <Button
            variant="default"
            onClick={startLogin}
            disabled={starting || !credentialRef || loginActive}
          >
            {starting ? "Starting…" : "Start login"}
          </Button>
        </div>
        {startError && <p role="alert">{startError}</p>}
        {startStatus && <p className="muted">{startStatus}</p>}
        {login && (
          <div className="stack">
            {/^https:/i.test(login.url) ? (
              <a href={login.url} target="_blank" rel="noreferrer">
                Open sign-in
              </a>
            ) : (
              <span className="muted">Sign-in link is not a secure URL and cannot be opened.</span>
            )}
            {method === "device" ? (
              <p className="muted">Code: {login.user_code}</p>
            ) : (
              <label>
                Callback URL
                <Input value={callbackUrl} onChange={(e) => setCallbackUrl(e.target.value)} />
              </label>
            )}
            <div className="row">
              <Button variant="default" onClick={completeLogin} disabled={completing}>
                {completing ? "Completing…" : "Complete"}
              </Button>
              <Button variant="outline" onClick={cancelLogin} disabled={completing}>
                Cancel
              </Button>
            </div>
            {completeError && <p role="alert">{completeError}</p>}
            {completeStatus && <p className="muted">{completeStatus}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
