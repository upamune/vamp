import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { type Overview, type Connection, post } from "../api";

export default function Advanced({
  data,
  connection: c,
  onClose,
}: {
  data: Overview;
  connection?: Connection;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const fd = new FormData(e.currentTarget);
    const body: Record<string, unknown> = {
      billing: fd.get("billing"),
      priority: Number(fd.get("priority")),
      routing_rule: String(fd.get("routing_rule") || ""),
      keep_provider_prefix: fd.get("keep_provider_prefix") === "on",
      allow_paid_fallback: fd.get("allow_paid_fallback") === "on",
      max_cost_multiplier: Number(fd.get("max_cost_multiplier")),
    };
    if (!c) {
      body.id = fd.get("id");
      body.credential_ref = fd.get("credential_ref");
      body.provider = fd.get("provider");
      body.base_url = fd.get("base_url");
      body.protocol = fd.get("protocol");
      body.auth = fd.get("auth");
    } else {
      body.id = c.id;
    }
    try {
      await post(c ? "update_connection" : "add_connection", body);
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
    <form className="panel stack" onSubmit={onSubmit}>
      {!c && (
        <div className="grid2">
          <label>
            ID
            <input name="id" required defaultValue="" />
          </label>
          <label>
            Credential
            <select name="credential_ref" required defaultValue="">
              <option value="" disabled>
                Select credential
              </option>
              {data.credentials.map((cr) => (
                <option key={cr.ref_id} value={cr.ref_id}>
                  {cr.ref_id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Provider
            <input name="provider" required defaultValue="" />
          </label>
          <label>
            Base URL
            <input name="base_url" type="url" required defaultValue="" />
          </label>
          <label>
            Protocol
            <select name="protocol" required defaultValue="openai-chat">
              <option value="openai-chat">openai-chat</option>
              <option value="openai-responses">openai-responses</option>
              <option value="anthropic-messages">anthropic-messages</option>
              <option value="google-genai">google-genai</option>
            </select>
          </label>
          <label>
            Auth
            <select name="auth" required defaultValue="api_key">
              <option value="api_key">api_key</option>
              <option value="oauth">oauth</option>
            </select>
          </label>
        </div>
      )}
      <div className="grid2">
        <label>
          Billing
          <select name="billing" defaultValue={c?.billing ?? "subscription"}>
            <option value="subscription">subscription</option>
            <option value="credits">credits</option>
            <option value="free">free</option>
            <option value="paid">paid</option>
          </select>
        </label>
        <label>
          Priority
          <input name="priority" type="number" defaultValue={c?.priority ?? 0} />
        </label>
        <label>
          Max cost multiplier
          <input
            name="max_cost_multiplier"
            type="number"
            step="any"
            defaultValue={c?.max_cost_multiplier ?? 1}
          />
        </label>
        <label className="row">
          <input
            name="keep_provider_prefix"
            type="checkbox"
            defaultChecked={c?.keep_provider_prefix ?? false}
          />
          Keep provider prefix
        </label>
        <label className="row">
          <input
            name="allow_paid_fallback"
            type="checkbox"
            defaultChecked={c?.allow_paid_fallback ?? false}
          />
          Allow paid fallback
        </label>
      </div>
      <label>
        Routing rule (CEL)
        <Textarea name="routing_rule" defaultValue={c?.routing_rule ?? ""} />
      </label>
      {error && <div className="error">{error}</div>}
      <div className="row">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : c ? "Update" : "Add"}
        </Button>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
