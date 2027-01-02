import { SelectField } from "@/components/ui/select";
import { ProviderIcon } from "@/components/connection";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, ExternalLink, LogIn, ScanLine, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { post } from "../api";

type Flow = "import" | "signin";
type LoginVendor = "codex" | "gemini";
type LoginState = { session_id: string; url: string; user_code: string } | null;

const VENDORS = ["codex", "gemini", "claude"] as const;
type Vendor = (typeof VENDORS)[number];
const VENDOR_LABEL: Record<Vendor, string> = {
  codex: "Codex",
  gemini: "Gemini CLI",
  claude: "Claude Code",
};

export default function SubscriptionPanel({ credentials }: { credentials: string[] }) {
  const qc = useQueryClient();
  const [flow, setFlow] = useState<Flow>("import");

  // Import flow
  const [detected, setDetected] = useState<string[]>([]);
  const [scanned, setScanned] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [pendingImport, setPendingImport] = useState<Vendor | null>(null);
  const [importing, setImporting] = useState<Vendor | null>(null);
  const [imported, setImported] = useState<Record<string, string>>({});
  const [scanError, setScanError] = useState("");
  const [importError, setImportError] = useState("");

  // Sign-in flow
  const [loginVendor, setLoginVendor] = useState<LoginVendor>("codex");
  const [method, setMethod] = useState<"device" | "browser">("browser");
  const [credentialRef, setCredentialRef] = useState("codex-login");
  const [starting, setStarting] = useState(false);
  const [login, setLogin] = useState<LoginState>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [completing, setCompleting] = useState(false);
  const [signinStatus, setSigninStatus] = useState("");
  const [signinError, setSigninError] = useState("");
  const [savedCredential, setSavedCredential] = useState<string | null>(null);

  const loginActive = login !== null || starting;

  async function scan() {
    if (scanning) return;
    setScanning(true);
    setScanError("");
    setImported({});
    try {
      setDetected(await post<string[]>("discover", {}));
      setScanned(true);
    } catch (e) {
      setScanError(`Scan failed. ${(e as Error).message}`);
    } finally {
      setScanning(false);
    }
  }

  async function doImport(vendor: Vendor) {
    if (importing) return;
    setImporting(vendor);
    setImportError("");
    try {
      const res = await post<{ results: { vendor: string; status: string; reason?: string }[] }>(
        "import_cli_subscriptions",
        { vendors: [vendor], create_connections: true },
      );
      await qc.invalidateQueries({ queryKey: ["overview"] });
      await qc.invalidateQueries({ queryKey: ["graph"] });
      const r = res.results.find((x) => x.vendor === vendor);
      const ok = r?.status === "imported";
      setImported((prev) => ({
        ...prev,
        [vendor]: ok ? "Imported." : r?.status === "not_found" ? "Not found." : "failed",
      }));
      if (!ok && r?.reason) setImportError(`${VENDOR_LABEL[vendor]}: ${r.reason}`);
    } catch (e) {
      setImportError(`Import failed for ${vendor}. ${(e as Error).message}`);
    } finally {
      setImporting(null);
    }
  }

  async function startLogin() {
    if (starting || !credentialRef) return;
    setStarting(true);
    setSigninError("");
    setSigninStatus("");
    setSavedCredential(null);
    try {
      setLogin(
        await post("start_subscription_login", {
          vendor: loginVendor,
          credential_ref: credentialRef,
          method,
        }),
      );
      setSigninStatus("Complete sign-in, then confirm below.");
    } catch (e) {
      setSigninError(`Could not start login. ${(e as Error).message}`);
    } finally {
      setStarting(false);
    }
  }

  async function completeLogin() {
    if (!login || completing) return;
    setCompleting(true);
    setSigninError("");
    setSigninStatus("");
    try {
      const body: Record<string, unknown> = {
        session_id: login.session_id,
        create_connection: true,
      };
      if (method === "browser") body.callback_url = callbackUrl.trim();
      const res = await post<{ status: string; connection_id?: string }>(
        "complete_subscription_login",
        body,
      );
      if (res.status === "pending") {
        setSigninStatus("Still pending. Finish sign-in, then confirm again.");
      } else if (res.status === "done") {
        await qc.invalidateQueries({ queryKey: ["overview"] });
        await qc.invalidateQueries({ queryKey: ["graph"] });
        setSavedCredential(res.connection_id ?? credentialRef);
        setLogin(null);
        setCallbackUrl("");
      } else {
        setSigninStatus(`Status: ${res.status}.`);
      }
    } catch (e) {
      setSigninError(`Could not complete login. ${(e as Error).message}`);
    } finally {
      setCompleting(false);
    }
  }

  const detectedVendors = VENDORS.filter((v) => detected.includes(v));
  const overwrite = credentials.includes(credentialRef);

  return (
    <div className="space-y-3">
      <div
        role="group"
        aria-label="Subscription flow"
        className="inline-flex rounded-md border border-border bg-muted/40 p-0.5"
      >
        {(["import", "signin"] as const).map((f) => (
          <Button
            key={f}
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={flow === f}
            onClick={() => setFlow(f)}
            className={cn(
              "rounded-sm px-3 text-xs",
              flow === f
                ? "bg-background text-foreground shadow-xs hover:bg-background"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {f === "import" ? (
              <Download className="size-3.5" aria-hidden="true" />
            ) : (
              <LogIn className="size-3.5" aria-hidden="true" />
            )}
            {f === "import" ? "Import from CLI" : "Sign in"}
          </Button>
        ))}
      </div>

      {flow === "import" ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Scan the gateway host for local CLI logins. Nothing is imported until you confirm.
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={scan}
              disabled={scanning || !!importing}
              className="gap-1.5"
            >
              <ScanLine
                className={cn("size-3.5", scanning && "animate-pulse")}
                aria-hidden="true"
              />
              {scanning ? "Scanning…" : scanned ? "Scan again" : "Scan gateway"}
            </Button>
            {scanError && (
              <span role="alert" className="text-xs text-destructive">
                {scanError}
              </span>
            )}
          </div>
          {scanned &&
            (detectedVendors.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No CLI login detected on the gateway host.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {detectedVendors.map((v) => {
                  const result = imported[v];
                  const ok = result === "Imported.";
                  return (
                    <li key={v} className="flex items-center gap-3 px-3 py-2">
                      <ProviderIcon provider={v} size={20} />
                      <span className="flex-1 text-sm font-medium">{VENDOR_LABEL[v]}</span>
                      {result ? (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 text-xs",
                            ok ? "text-success" : "text-destructive",
                          )}
                        >
                          {ok ? (
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          ) : (
                            <TriangleAlert className="size-3.5" aria-hidden="true" />
                          )}
                          {result}
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPendingImport(v)}
                          disabled={scanning || importing !== null}
                          className="h-7 gap-1.5 px-2.5 text-xs"
                        >
                          <Download className="size-3.5" aria-hidden="true" />
                          {importing === v ? "Importing…" : "Import"}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ))}
          {pendingImport && (
            <ConfirmDialog
              title={`Import ${VENDOR_LABEL[pendingImport]} from the gateway?`}
              description={`This replaces any saved "${pendingImport}-import" credential.`}
              confirmLabel="Import"
              onClose={() => setPendingImport(null)}
              onConfirm={() => void doImport(pendingImport)}
            />
          )}
          {importError && (
            <p role="alert" className="text-xs text-destructive">
              {importError}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {savedCredential ? (
            <>
              <div className="flex items-start gap-2 rounded-md border border-border bg-muted/30 px-3 py-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                <p className="text-xs text-foreground">
                  Connected {VENDOR_LABEL[loginVendor]} as {savedCredential}.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSavedCredential(null);
                  setCredentialRef(`${loginVendor}-login`);
                }}
              >
                Sign in another
              </Button>
            </>
          ) : !loginActive ? (
            <>
              <p className="text-sm text-muted-foreground">
                Sign in to connect your account. To use Claude Code, import its CLI login.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sub-vendor" className="text-xs font-medium text-foreground">
                    Vendor
                  </label>
                  <SelectField
                    id="sub-vendor"
                    label="Vendor"
                    value={loginVendor}
                    options={[
                      { value: "codex", label: "Codex" },
                      { value: "gemini", label: "Gemini CLI" },
                    ]}
                    onValueChange={(v) => {
                      if (v !== "codex" && v !== "gemini") return;
                      if (v === "gemini") setMethod("browser");
                      if (credentialRef === loginVendor + "-login") setCredentialRef(v + "-login");
                      setLoginVendor(v);
                      setSigninError("");
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sub-method" className="text-xs font-medium text-foreground">
                    Method
                  </label>
                  <SelectField
                    id="sub-method"
                    label="Method"
                    value={method}
                    disabled={loginVendor === "gemini"}
                    options={
                      loginVendor === "codex"
                        ? [
                            { value: "browser", label: "Browser" },
                            { value: "device", label: "Device code" },
                          ]
                        : [{ value: "browser", label: "Browser" }]
                    }
                    onValueChange={(v) => setMethod(v as "device" | "browser")}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sub-ref" className="text-xs font-medium text-foreground">
                  Credential reference
                </label>
                <Input
                  id="sub-ref"
                  value={credentialRef}
                  onChange={(e) => setCredentialRef(e.target.value)}
                  placeholder={`${loginVendor}-login`}
                />
              </div>
              {overwrite && (
                <p className="flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-500">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  Signing in will replace this saved credential.
                </p>
              )}
              <Button
                size="sm"
                onClick={startLogin}
                disabled={!credentialRef.trim()}
                className="gap-1.5"
              >
                <LogIn className="size-3.5" aria-hidden="true" /> Start sign-in
              </Button>
            </>
          ) : (
            <>
              {login && (
                <div className="space-y-2 rounded-md border border-border px-3 py-2.5 text-xs">
                  <p className="text-muted-foreground">
                    {method === "device"
                      ? "Open the sign-in page and enter this code."
                      : "Open the sign-in page and approve access."}
                  </p>
                  <a
                    href={login.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2"
                  >
                    Open sign-in page <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                  <p className="font-mono text-sm tracking-wider text-foreground">
                    {login.user_code}
                  </p>
                  {method === "browser" && (
                    <>
                      <p className="text-muted-foreground">
                        Paste the full redirect URL, even if the page fails to load.
                      </p>
                      <Input
                        value={callbackUrl}
                        onChange={(e) => setCallbackUrl(e.target.value)}
                        placeholder="http://localhost…/callback?code=…"
                        aria-label="Callback URL"
                      />
                    </>
                  )}
                </div>
              )}
              {signinStatus && <p className="text-sm text-muted-foreground">{signinStatus}</p>}
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={completeLogin}
                  disabled={
                    !login || completing || (method === "browser" && !!login && !callbackUrl)
                  }
                  className="gap-1.5"
                >
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />{" "}
                  {completing ? "Confirming…" : "Confirm sign-in"}
                </Button>
                {login && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setLogin(null);
                      setCallbackUrl("");
                      setSigninStatus("");
                      setSigninError("");
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </>
          )}
          {signinError && (
            <p role="alert" className="text-xs text-destructive">
              {signinError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
