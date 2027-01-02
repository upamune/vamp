import { SelectField } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { post, type Overview, type Connection } from "../api";

const PROTOCOLS = [
  "openai-chat",
  "openai-responses",
  "anthropic-messages",
  "google-genai",
] as const;
const BILLINGS = ["paid", "subscription", "credits", "free"] as const;
const EXCLUDED_PROVIDERS = ["fireworks", "routerplus"];
const MAX_SELECTED = 128;
const MAX_RENDERED = 100;

type Protocol = (typeof PROTOCOLS)[number];
type Billing = (typeof BILLINGS)[number];
type KeyMode = "saved" | "new" | "none";

export default function Custom({
  data,
  connection,
  onClose,
}: {
  data: Overview;
  connection?: Connection;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(connection);

  const [id, setId] = useState<string>(connection?.id ?? "");
  const [baseUrl, setBaseUrl] = useState<string>(connection?.base_url ?? "");
  const [protocol, setProtocol] = useState<Protocol>(
    (connection?.protocol as Protocol | undefined) ?? "openai-chat",
  );
  const [billing, setBilling] = useState<Billing>(
    (connection?.billing as Billing | undefined) ?? "paid",
  );

  const savedCredentialRef = connection?.credential?.ref_id ?? "";
  const [keyMode, setKeyMode] = useState<KeyMode>(savedCredentialRef ? "saved" : "none");
  const [savedRef, setSavedRef] = useState<string>(savedCredentialRef);
  const apiKeyRef = useRef<HTMLInputElement>(null);

  const [loadedModels, setLoadedModels] = useState<string[]>(connection?.custom_models ?? []);
  const [selectedModels, setSelectedModels] = useState<Set<string>>(
    new Set(connection?.custom_models ?? []),
  );
  const [filter, setFilter] = useState<string>("");
  const [hasLoaded, setHasLoaded] = useState<boolean>(isEdit);

  const [pending, setPending] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const savedCredentials = useMemo(
    () =>
      (data.credentials ?? []).filter(
        (c) => c.kind === "api_key" && !EXCLUDED_PROVIDERS.includes(c.provider),
      ),
    [data.credentials],
  );

  const matches = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return loadedModels;
    return loadedModels.filter((m) => m.toLowerCase().includes(q));
  }, [loadedModels, filter]);

  const rendered = matches.slice(0, MAX_RENDERED);
  const truncated = matches.length > rendered.length;

  function buildCredentialPayload(): { credential_ref?: string; api_key?: string } {
    if (keyMode === "saved" && savedRef) return { credential_ref: savedRef };
    if (keyMode === "new") {
      const val = apiKeyRef.current?.value?.trim();
      if (val) return { api_key: val };
    }
    return {};
  }

  function resetLoaded() {
    setLoadedModels([]);
    setSelectedModels(new Set());
    setHasLoaded(false);
    setFilter("");
  }

  function toggleModel(model: string) {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      if (next.has(model)) {
        next.delete(model);
      } else {
        if (next.size >= MAX_SELECTED) return prev;
        next.add(model);
      }
      return next;
    });
  }

  async function handleFetchModels() {
    setError("");
    setPending(true);
    try {
      const body = { base_url: baseUrl, protocol, ...buildCredentialPayload() };
      if ((body.api_key || body.credential_ref) && new URL(baseUrl).protocol !== "https:")
        throw new Error("Use HTTPS with credentials.");
      const models = await post<string[]>("discover_models", body);
      setLoadedModels(models);
      setSelectedModels(new Set());
      setHasLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }

  async function handleSave() {
    setError("");
    if (pending || !selectedModels.size) return;
    if (!id.trim()) {
      setError("Connection ID is required.");
      return;
    }
    setPending(true);
    try {
      const payload: {
        id: string;
        base_url: string;
        protocol: string;
        billing: string;
        models: string;
        credential_ref?: string;
      } = {
        id: id.trim(),
        base_url: baseUrl.trim(),
        protocol,
        billing,
        models: Array.from(selectedModels).join("\n"),
      };

      let apiKeyToSend: string | undefined;

      if (isEdit) {
        if (savedCredentialRef) payload.credential_ref = savedCredentialRef;
      } else {
        if (keyMode === "saved" && savedRef) {
          payload.credential_ref = savedRef;
        } else if (keyMode === "new") {
          const val = apiKeyRef.current?.value?.trim();
          if (val) apiKeyToSend = val;
        }
      }

      if ((apiKeyToSend || payload.credential_ref) && new URL(baseUrl).protocol !== "https:")
        throw new Error("Use HTTPS with credentials.");
      if (apiKeyToSend) {
        await post("add_custom_url_with_key", {
          connection: payload,
          api_key: apiKeyToSend,
        });
      } else if (isEdit) {
        await post("edit_custom_url", payload);
      } else {
        await post("add_custom_url", payload);
      }

      await qc.invalidateQueries({ queryKey: ["overview"] });
      await qc.invalidateQueries({ queryKey: ["graph"] });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        void handleSave();
      }}
    >
      <fieldset disabled={pending} className="stack">
        <div className="grid2">
          <label>
            <span>Connection ID</span>
            <input
              type="text"
              value={id}
              readOnly={isEdit}
              required
              onChange={(e) => setId(e.target.value)}
            />
          </label>
          <label>
            <span>Base URL</span>
            <input
              type="url"
              value={baseUrl}
              required
              onChange={(e) => {
                setBaseUrl(e.target.value);
                resetLoaded();
              }}
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="custom-protocol">Protocol</label>
            <SelectField
              id="custom-protocol"
              label="Protocol"
              options={PROTOCOLS}
              value={protocol}
              onValueChange={(x) => {
                setProtocol(x as Protocol);
                resetLoaded();
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="custom-billing">Billing</label>
            <SelectField
              id="custom-billing"
              label="Billing"
              options={BILLINGS}
              value={billing}
              onValueChange={(x) => setBilling(x as Billing)}
            />
          </div>
        </div>

        <div className="stack">
          <span>Credential</span>
          {isEdit ? (
            savedCredentialRef ? (
              <div className="row spread">
                <span className="mono">Saves using saved credential</span>
                <span className="mono">{connection?.credential?.ref_id}</span>
              </div>
            ) : (
              <span className="muted">Local (no stored key)</span>
            )
          ) : (
            <>
              <div className="row">
                <label>
                  <input
                    type="radio"
                    name="keyMode"
                    checked={keyMode === "saved"}
                    disabled={savedCredentials.length === 0}
                    onChange={() => {
                      setKeyMode("saved");
                      resetLoaded();
                    }}
                  />
                  <span>Saved key</span>
                </label>
                <label>
                  <input
                    type="radio"
                    name="keyMode"
                    checked={keyMode === "new"}
                    onChange={() => {
                      setKeyMode("new");
                      resetLoaded();
                    }}
                  />
                  <span>New key</span>
                </label>
                <label>
                  <input
                    type="radio"
                    name="keyMode"
                    checked={keyMode === "none"}
                    onChange={() => {
                      setKeyMode("none");
                      resetLoaded();
                    }}
                  />
                  <span>No key (local)</span>
                </label>
              </div>
              {keyMode === "saved" && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="custom-saved-credential">Saved credential</label>
                  <SelectField
                    id="custom-saved-credential"
                    label="Saved credential"
                    options={savedCredentials.map((c) => ({
                      value: c.ref_id,
                      label: c.provider + " · " + c.ref_id,
                    }))}
                    value={savedRef}
                    placeholder="Select credential"
                    onValueChange={(x) => {
                      setSavedRef(x);
                      resetLoaded();
                    }}
                  />
                </div>
              )}
              {keyMode === "new" && (
                <label>
                  <span>API key</span>
                  <input
                    ref={apiKeyRef}
                    onChange={resetLoaded}
                    type="password"
                    autoComplete="off"
                  />
                </label>
              )}
            </>
          )}
        </div>
      </fieldset>

      <div className="row spread">
        <Button
          type="button"
          variant="outline"
          disabled={pending || !baseUrl.trim()}
          onClick={() => {
            void handleFetchModels();
          }}
        >
          Fetch models
        </Button>
        <span className="muted">
          {selectedModels.size} / {MAX_SELECTED} selected
        </span>
      </div>

      {hasLoaded && (
        <div className="stack">
          <label>
            <span>Filter models</span>
            <input type="text" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </label>
          <div className="stack">
            {rendered.length === 0 && <span className="muted">No models match.</span>}
            {rendered.map((m) => {
              const checked = selectedModels.has(m);
              const atLimit = !checked && selectedModels.size >= MAX_SELECTED;
              return (
                <label key={m} className="mono">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={pending || atLimit}
                    onChange={() => toggleModel(m)}
                  />
                  <span>{m}</span>
                </label>
              );
            })}
          </div>
          {truncated && (
            <span className="muted">
              Showing {rendered.length} of {matches.length} matches — narrow the filter.
            </span>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="muted">
          {error}
        </div>
      )}

      <div className="row spread">
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || !selectedModels.size}>
          {isEdit ? "Save changes" : "Add connection"}
        </Button>
      </div>
    </form>
  );
}
