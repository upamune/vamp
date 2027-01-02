import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
            <Input name="id" required defaultValue="" />
          </label>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="advanced-credential">Credential</label>
            <SelectField
              id="advanced-credential"
              label="Credential"
              options={data.credentials.map((credential) => credential.ref_id)}
              name="credential_ref"
              required
              placeholder="Select credential"
            />
          </div>
          <label>
            Provider
            <Input name="provider" required defaultValue="" />
          </label>
          <label>
            Base URL
            <Input name="base_url" type="url" required defaultValue="" />
          </label>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="advanced-protocol">Protocol</label>
            <SelectField
              id="advanced-protocol"
              label="Protocol"
              name="protocol"
              options={["openai-chat", "openai-responses", "anthropic-messages", "google-genai"]}
              defaultValue="openai-chat"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="advanced-auth">Auth</label>
            <SelectField
              id="advanced-auth"
              label="Auth"
              name="auth"
              options={["api_key", "oauth"]}
              defaultValue="api_key"
              required
            />
          </div>
        </div>
      )}
      <div className="grid2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="advanced-billing">Billing</label>
          <SelectField
            id="advanced-billing"
            label="Billing"
            name="billing"
            options={["subscription", "credits", "free", "paid"]}
            defaultValue={c?.billing ?? "subscription"}
          />
        </div>
        <label>
          Priority
          <Input name="priority" type="number" defaultValue={String(c?.priority ?? 0)} />
        </label>
        <label>
          Max cost multiplier
          <Input
            name="max_cost_multiplier"
            type="number"
            step="any"
            defaultValue={String(c?.max_cost_multiplier ?? 1)}
          />
        </label>
        <label className="row">
          <Checkbox
            name="keep_provider_prefix"
            value="on"
            defaultChecked={c?.keep_provider_prefix ?? false}
          />
          Keep provider prefix
        </label>
        <label className="row">
          <Checkbox
            name="allow_paid_fallback"
            value="on"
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
