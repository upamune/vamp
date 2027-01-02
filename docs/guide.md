# vamp guide

[Overview](../README.md) · [Setup](#quick-start) · [Dashboard](#web-ui) · [Providers](#accounts--cli) · [Clients](#connecting-clients) · [Routing](#routing--failover) · [MCP](#mcp-server) · [Benchmarks](#benchmarks)

## Quick Start

On Linux x86_64 with glibc, install the [signed release](https://github.com/upamune/vamp/releases/latest) with [packslip](https://packslip.dev/docs/install/). The command verifies the signing repository and installs the Web UI alongside the executable.

```sh
packslip install github.com/upamune/vamp --pin ps1_byflrnh6ixtnvddhdptp5vos5m
export PATH="$HOME/.local/bin:$PATH"
vamp --version
```

<details>
<summary>Build from source instead</summary>

Install [Blood v0.0.30](https://github.com/anomalyco/blood/tree/v0.0.30) and [mise](https://mise.jdx.dev/) for the pinned Bun and Node.js versions.

```sh
git clone https://github.com/upamune/vamp.git
cd vamp
mise install
blood pkg fetch
mise exec -- make build
install -Dm755 build/vamp ~/.local/bin/vamp
install -Dm644 -t ~/.local/bin/assets build/assets/*
export PATH="$HOME/.local/bin:$PATH"
```

</details>

Start with ChatGPT, or follow the [DeepSeek pool setup](#deepseek-model-pool).

```sh
vamp init
vamp login codex --device
vamp serve
```

On subsequent starts, just run `vamp serve`. To use the dashboard, [register a passkey](#web-ui).

> [!IMPORTANT]
> Back up `~/.config/vamp/master.key`. If it is lost, stored credentials cannot be decrypted.

In another terminal, send a test request. Create a key once per client. This example grants all models and connections, including paid routes, for 30 days. Use a [restricted key](#service-api-keys) for narrower access. Save the secret securely when issued.

```sh
VAMP_API_KEY="$(vamp key all --id quickstart)"
curl http://127.0.0.1:8787/v1/chat/completions \
  -H "Authorization: Bearer $VAMP_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"openai/gpt-5.4","messages":[{"role":"user","content":"Hello from vamp"}]}'
```

Every inference response includes `x-vamp-connection`, `x-vamp-model`, and `x-vamp-fallback-count` headers showing which account served the request.

<details>
<summary><strong>Run as a background systemd user service</strong></summary>

```sh
# Stop the foreground server first. Run from the checkout for a source build.
unit="$(dirname "$(readlink -f "$HOME/.local/bin/vamp")")/vamp.service"
test -f "$unit" || unit=deploy/vamp.service
install -Dm644 "$unit" ~/.config/systemd/user/vamp.service
systemctl --user daemon-reload
systemctl --user enable --now vamp
loginctl enable-linger   # optional: keep running after logout
```

For unattended restarts, [protect both keys with systemd Credentials](../deploy/README.md#encrypted-credentials-for-the-user-service). The user service decrypts the keys at startup. The CLI uses the running service's credentials without a password prompt.

The default unit uses the private `~/.config/vamp/env` created by `vamp init`. If you use `vamp login claude-cli`, add its config directory to `ReadWritePaths` in the unit file.

On systems that restrict unprivileged user namespaces (such as Ubuntu 24.04+), systemd silently ignores `ProtectSystem` and `ProtectHome`. You can check whether filesystem isolation is active:

```sh
systemd-run --user --wait --pipe -p ProtectHome=read-only touch ~/x
```

If that command fails, isolation is enforced.

</details>

## Web UI

[View the dashboard with sample data](https://upamune.github.io/vamp/dashboard.png)

Run `vamp passkey add` on the gateway host. Open [http://localhost:8787/admin/](http://localhost:8787/admin/) and choose **Register a passkey**. Enter the four groups of four characters within five minutes, then sign in with the new passkey. Lowercase letters work and separators are optional. Codes omit 0, O, 1 and I. For a private remote host use an SSH local forward to its loopback port and keep the same localhost URL. Use a browser and authenticator supporting discoverable ES256 credentials and user verification.

- **Passkeys** lets a signed-in admin add another device. `vamp passkey list` shows the credential IDs. `vamp passkey revoke --id ID` invalidates the credential and its sessions. For recovery, run `vamp passkey add` again. A new code replaces the previous unused one.
- Each credential is bound to its origin. Sessions expire after 12 hours or on restart. The browser has no password or master-key login. The proxy master key authorizes local management API requests and MCP. Keep the separate encryption file `master.key` private.
- **Upgrading from 0.1.2** requires replacing the old token pair in the service environment with `VAMP_PROXY_MASTER_KEY`, issuing keys to clients, and registering a passkey. Back up the database and encryption key before starting the new version.

Overview refreshes every 15 seconds. The dashboard shows timestamps in your browser’s time zone. Billing periods still use UTC. Manage priority and budgets, test a route without sending a request, review usage and metadata, or import a local CLI login. **Check access** sends a real request and can incur charges.

- **Connections** lists upstreams in priority order. Drag the handle to reorder a row, or focus it and use Space, the arrow keys and Space again. Escape cancels. Use the row menu to move to a specific position across pages, edit limits, test access or change state. Select a connection name to see usage and credential details.
- **Model Selector** pins up to 32 models at the front of `/v1/models`. Open the row menu and choose **Move up** or **Move down** to reorder it. Reasoning effort options follow the primary upstream model, including xhigh and max where supported. An explicit client setting wins, followed by the feature setting and then the pinned model setting. Auto inherits the next setting or the provider default. Support depends on the upstream model. Unpinning removes the default.
- Assign `default`, `coding`, `review` or `quick` to a model and optionally set a different reasoning effort for each use. Send that name in the client’s `model` field. Clients control their own picker and new threads. Set the client's starting model to `default` to follow the dashboard. Custom aliases appear under Feature Models too.
- **Subscriptions** scans the gateway host for CLI accounts. Use **Import** to create a connection or **Refresh** to update the imported credentials. For a separate account, choose **Sign in** next to Codex or Gemini and give it a new credential ID.
- **Model Routing** lists all models and their primary connections. Type to filter the list or switch to **By task**. Select a row to preview the primary and fallback using healthy accounts and default inputs. Use **Test route** to inspect exclusions or **Edit route** to change destinations. A saved route applies to the canonical model and all its aliases. It overrides global selection and stickiness with one primary and an optional fallback. Each destination still has to pass its own CEL rule, limits and billing checks. A disabled or unmatched primary closes the route. Use **Restore automatic routing** to return to the global policy before deleting a referenced connection.

Disable MCP with `vamp serve --no-mcp` if unused. Keep `assets/` next to the executable when installing. Blood serves the compiled React dashboard and local assets. The browser adapter in `ui/runtime/passkey.js` calls WebAuthn. Blood validates challenges, origins, authenticator data and signatures. Node.js and Bun are only needed at build time.

Use a trusted, single-user machine. Keep the listener on loopback. See the [deployment checklist](../deploy/README.md) before considering remote access. The server validates Host and Origin and requires JSON, `X-Vamp-UI: 1` and a local fetch context for browser writes. Use **Add connection** to enter a new provider key, or register it with `vamp login`. The dashboard only returns masked previews of saved keys.

### Service API keys

**API Keys** lets you create, rotate and revoke keys. Select one or more models, then choose the connections that can serve them. Every selected model needs at least one selected connection. Choose **Never** for no expiry, or pass `--days 0` to either CLI command. The default is 30 days. Secrets appear only on creation or rotation. `vamp key all --id coding-agent` grants all models, aliases and connections without per-key limits. It cannot administer vamp. Gateway routing and billing rules still apply.

For restricted access, give each client its own key with an expiry, allowed models and connections, rate limits and a monthly budget. Paid routes are disabled by default. For an existing `lab` connection, run

```sh
vamp key create --id amp --model lab/org/fast --connection lab --days 30
vamp serve --inference-only --port 8788
```

The default limit is 100,000 tokens per minute. Each attempt reserves estimated input and maximum output for the rest of the UTC minute. Set **Tokens per minute** to `0` for unlimited tokens. On the gateway, `vamp key limit --id amp --tpm 0` removes the token limit from an existing restricted key. Set a positive value to restore a cap. The secret, allowed routes, request rate, concurrency and budget stay unchanged.

Save the secret when it appears. Both listeners accept issued keys. The dedicated listener requires `Host: vamp-inference.invalid`. Use `vamp key list`, `vamp key rotate --id amp` or `vamp key revoke --id amp`. To run the local dashboard alongside this listener in a single process, use `vamp serve --with-inference`. See the [local smoke test and Cloudflare Tunnel template](../deploy/README.md) for client setup, billing limits and required edge protections.

### Connect a terminal with a passkey

Run the CLI on the machine you want to pair. Use the gateway origin without `/admin`.

```sh
vamp connect https://admin.example.com --name laptop
vamp auth status
vamp auth list
```

Enter the terminal's code at `/admin/device` within five minutes. Sign in with your passkey, review the terminal name and approve only a request you started. Add `--device` on a headless machine to open the link yourself on another device. For a local gateway use `http://localhost:8787`.

A paired terminal can list connections and add provider accounts for 30 days. Run `vamp auth codex`, `vamp auth gemini`, `vamp auth claude`, `vamp auth fireworks-nexus` or `vamp auth routerplus-pass` and follow the prompt. These accounts become available for routing. A terminal token cannot run inference, issue keys or sign in to the dashboard.

The CLI keeps its credential in `~/.config/vamp/terminal.json` with mode `0600`. Use `vamp disconnect` to revoke it, or **Devices** in the dashboard for a lost terminal. `vamp disconnect --forget` removes only the local file. See [terminal ingress](../deploy/README.md#optional-terminal-pairing) for remote deployments.

## Accounts & CLI

### Subscriptions & CLI Imports

| Provider | Command | Notes |
| --- | --- | --- |
| **ChatGPT (Codex)** | `vamp login codex` | Pass `--device` for headless device-code login |
| **Claude (OAuth)** | `claude setup-token` → `vamp login claude` | Reads token from stdin |
| **Claude (CLI bridge)** | `vamp login claude-cli --config-dir <abs> --binary <abs>` | Runs an isolated `claude` process per request with a 3-var env allowlist (`PATH`, `HOME`, `CLAUDE_CONFIG_DIR`) |
| **Gemini (OAuth)** | `vamp login gemini` | Requires your own `VAMP_GEMINI_CLIENT_ID` and `VAMP_GEMINI_CLIENT_SECRET` |
| **Gemini (AI Pro/Ultra credits)** | `vamp login gemini-key` | Reads API key from stdin; billed as `credits` |
| **Fireworks Nexus** | `vamp login fireworks-nexus` | Use a Nexus API key (`fw_…`) |
| **RouterPlus Pass** | `vamp login routerplus-pass` | Use a Pass-eligible API key (`tm_vk_…`) |
| **Import existing CLIs** | `vamp import` | Imports credentials from Codex, Claude Code, and Gemini CLI (filter with `--vendor`) |

Each command also creates a ready-to-use connection. Pass `--id <name>` to register multiple accounts for the same provider.

#### Fireworks Nexus and RouterPlus Pass

Run the login command above and paste the key at the prompt. Both presets use `subscription` billing in vamp and disable fallback to paid connections by default. **Check billing with the provider first.** vamp cannot see your remaining allowance or stop charges made within the same account.

- **[Fireworks Nexus](https://docs.fireworks.ai/nexus/apis-and-sdks)** forwards Chat Completions, Responses, and Messages to their native endpoints. Use `fireworks/auto` to let Nexus choose a model. [Auto can use linked provider keys](https://docs.fireworks.ai/nexus/llm-gateways) and incur charges. To pin an [open model](https://docs.fireworks.ai/nexus/open-models), use an ID such as `fireworks/kimi-k3`.
- **[RouterPlus Pass](https://app.routerplus.com/docs/pricing)** covers `routerplus/deepseek-v4.1-flash-1214`. In **Billing → RouterPlus Pass**, turn off **Pay as you go** to avoid spending prepaid credit when your allowance runs out. Use a key without a routing policy and leave **Use credit only** off. vamp sends [Chat Completions](https://app.routerplus.com/docs/api-chat-completions) as `deepseek/deepseek-v4.1-flash-1214`, allows local function tools, and rejects server tools.

Check the selected connection and upstream model locally, without sending a request:

```sh
vamp graph --model fireworks/auto --explain
vamp graph --model fireworks/deepseek-v4p1-flash-1214-flex --explain
vamp graph --model routerplus/deepseek-v4.1-flash-1214 --explain
```

##### Flex on Fireworks Nexus

Select a Flex ID explicitly in Model Selector or Model Routing. Regular models keep their original speed tier. The Nexus preset supports these [Fireworks Flex models](https://docs.fireworks.ai/serverless/serverless-modes#flex).

- `fireworks/deepseek-v4p1-flash-1214-flex` and `fireworks/deepseek-v4p1-flash-1017-flex`
- `fireworks/glm-5p3-flex` and `fireworks/glm-5p3-flash-flex`
- `fireworks/kimi-k3p1-pro-flex` and `fireworks/kimi-k3p2-flash-flex`

Check availability and billing for your Nexus account before use. Select the public model and its connection. vamp records the matching router ID automatically.

Existing connections retain their saved rules. To add the 1214 Flex model to an older stock Nexus allowlist, open **Connections**, choose **Edit**, and replace the rule with the expression below, substituting the original `model in [...]` expression for `OLD_ALLOWLIST`.

```text
model == 'fireworks/deepseek-v4p1-flash-1214-flex'
  ? 'accounts/fireworks/routers/deepseek-v4p1-flash-1214-flex'
  : (OLD_ALLOWLIST ? model_name : '')
```

### Custom URL

Use any compatible API without adding a provider preset. Run this on the gateway host and paste the key at the prompt.

```sh
vamp login custom-url --id lab --base-url https://api.example.com/proxy/v1 \
  --model org/fast --model reasoning
vamp graph --model lab/org/fast --explain
```

The default is `openai-chat` with `paid` billing. Other `--protocol` values are `openai-responses`, `anthropic-messages` and `google-genai`. Set `--billing` to match your account. The label does not change how the upstream bills you. Supply the API base including its version, or the full Chat, Responses or Messages endpoint. Leave keys, query parameters and fragments out of the URL.

For a server on the same machine, HTTP and `--no-auth` are available on `127.0.0.1` and `[::1]`.

```sh
vamp login custom-url --id local --base-url http://127.0.0.1:11434/v1 \
  --no-auth --billing free --model llama3:8b
```

Choose **Custom URL** in **Connections**, **Model selector** or **Routing**. To configure a connection with an existing credential and a routing rule, choose **Use credential** in **Connections**.

1. Set a connection ID, billing type, API protocol and base URL such as `https://api.example.com/v1`. Paste a provider API key or select a saved key for the same origin. Only loopback servers can omit the key.
2. Choose **Fetch models**. The gateway sends a GET to the provider's model list, such as `/v1/models`. This contacts the provider without creating a connection or running inference.
3. Filter the list and check the models to expose. **Add connection** stores the connection and encrypts a new key under its ID. **Edit** keeps saved models selected, including any no longer returned by the provider. Uncheck those to remove them.

If a provider does not publish a compatible list, use the CLI example above.

Only the listed models can use this connection. They appear in both model views and `/v1/models` without a network probe. The prefix is the key's provider, or the connection ID for a keyless server. Sending `lab/org/fast` forwards `org/fast`. Each connection accepts up to 128 unique IDs within the 4,096-byte CEL rule limit. Replacing the generated allowlist with arbitrary CEL switches back to advanced configuration.

### API Keys

Register the secret first (read from stdin so it never hits shell history or `ps`), bound to its exact destination origin:

```sh
vamp login api-key --id openai-main --provider openai --origin https://api.openai.com
```

Then attach it to a connection via the MCP `add_connection` tool (secrets are never passed over MCP, and decrypting a key for any other origin fails AAD verification):

```json
{
  "id": "openai-api",
  "provider": "openai",
  "protocol": "openai-responses",
  "billing": "paid",
  "base_url": "https://api.openai.com",
  "credential_ref": "openai-main",
  "routing_rule": "provider == 'openai'"
}
```

Supported `protocol` values: `openai-chat`, `openai-responses`, `anthropic-messages`, `google-genai`. Supported `billing` values: `subscription`, `credits`, `free`, `paid`. `credential_ref` may only be omitted for loopback upstreams (e.g., local Ollama/vLLM).

### CLI Reference

| Command | Description |
| --- | --- |
| `vamp init` | Create separate private vault and proxy keys and initialize SQLite (idempotent) |
| `vamp serve` | Start the loopback gateway (`--addr 127.0.0.1`, `--port 8787`, `--workers 32`) |
| `vamp login <kind>` | Register a `custom-url`, a subscription (`codex`, `claude`, `claude-cli`, `gemini`, `gemini-key`, `fireworks-nexus`, `routerplus-pass`) or `api-key` |
| `vamp import` | Import logins from Codex, Claude Code, and Gemini CLIs |
| `vamp status` | Inspect connections, limits, quota windows, and cooldowns |
| `vamp usage` | Aggregate tokens, estimated micro-USD cost, cache hits, and errors (`--period`, `--by`) |
| `vamp alias list` / `set <alias> <target_model>` / `remove <alias>` | Manage client-facing model names |
| `vamp graph` | Display the routing graph, or dry-run one model with `--explain --model <id>` |
| `vamp check` | Run a minimal live probe against `--connection <id>` or `--model <id>` |

`status`, `usage`, `alias`, `graph`, and `check` all support `--json`. By default `status`, `alias`, `graph`, and `check` use SQLite directly. Pass `--live` to use the running gateway. Changes made via the CLI are picked up automatically by a running `vamp serve` within ~1 second.

## Connecting Clients

Use a separate issued key for each inference client. `VAMP_API_KEY` is a client-side variable only. Models use canonical `provider/model` IDs (e.g., `anthropic/claude-opus-5-6`); unprefixed names resolve automatically when present in the built-in catalog.

`GET /models` and `GET /v1/models` return the same OpenAI-compatible list for the supplied inference key. Both use the local catalog without calling an upstream. Restricted keys see only allowed canonical IDs. Pinned models appear first.

```sh
curl -fsS http://127.0.0.1:8787/models -H "Authorization: Bearer $VAMP_API_KEY"
```

See [Paseo and DeepSeek Harness](../plugins/README.md) for agent setup.

### Model Aliases

Use **Model Routing → Routing settings → Model Aliases** in the local dashboard or run the following commands.

```sh
vamp alias set "DeepSeek V4.1 Flash Latest" deepseek/deepseek-v4.1-flash
vamp alias set deepseek-v4.1-flash-latest deepseek/deepseek-v4.1-flash
vamp alias list --json
vamp graph --explain --model "DeepSeek V4.1 Flash Latest"
vamp alias remove deepseek-v4.1-flash-latest
```

Send the exact alias in the JSON `model` field. Names are case-sensitive and take precedence over built-in short names and full IDs. Removing an override restores normal lookup. Each of up to 1,024 aliases accepts 1–256 printable ASCII bytes with no leading or trailing spaces. Use a path-safe name for Gemini URLs.

Targets must be valid `provider/model` IDs. Resolution stops after one mapping. CEL, sticky sessions, cooldowns, usage records and `x-vamp-model` use the canonical ID. For example, `provider == "deepseek"` matches both names above. `GET /v1/models` lists each reachable alias once in name order after pinned and catalog models, using the same default CEL inputs.

### DeepSeek model pool

Use one client model name for two subscriptions. Check [provider billing settings](#fireworks-nexus-and-routerplus-pass) first. Only pool accounts if you can send the request to either provider.

```sh
vamp init
vamp login routerplus-pass
vamp login fireworks-nexus
vamp alias set deepseek routerplus/deepseek-v4.1-flash-1214
vamp serve
```

In the [dashboard](#web-ui), open **Model Routing**, select `routerplus/deepseek-v4.1-flash-1214` and choose **Edit route**. Save these destinations.

| Order | Connection | Model |
| --- | --- | --- |
| Primary | `routerplus-pass` | `routerplus/deepseek-v4.1-flash-1214` |
| Fallback | `fireworks-nexus` | `fireworks/deepseek-v4p1-flash-1214` |

Run `vamp graph --model deepseek --explain` in another terminal to check the order locally. For a trusted personal app, choose **Use all models instead** under **API Keys** or run `vamp key all --id coding-agent`. This grants access to every model and connection, including paid routes. Set the app’s model to `deepseek`. If both subscriptions are unavailable, the request stops. Once streaming starts, vamp never retries.

For a [restricted key](#service-api-keys), use the canonical ID `routerplus/deepseek-v4.1-flash-1214` in the app. Restricted keys reject aliases. Select both connections. vamp binds the appropriate upstream name to each route when issuing the key.

### Claude Code

```sh
export ANTHROPIC_BASE_URL=http://127.0.0.1:8787
export ANTHROPIC_AUTH_TOKEN="$VAMP_API_KEY"
claude --model claude-opus-5-6
```

`/v1/messages/count_tokens` is not implemented; Claude Code falls back to local character-based estimation.

### Codex CLI

Add a provider entry to `~/.codex/config.toml`:

```toml
model = "gpt-6.2-sol"
model_provider = "vamp"

[model_providers.vamp]
name = "vamp"
base_url = "http://127.0.0.1:8787/v1"
env_key = "VAMP_API_KEY"
wire_api = "responses"
```

### T3 Code

Configure provider environment variables in T3 Code's settings:

- **Claude:** `ANTHROPIC_BASE_URL=http://127.0.0.1:8787` and `ANTHROPIC_AUTH_TOKEN=$VAMP_API_KEY`
- **Codex:** `VAMP_API_KEY` alongside `CODEX_HOME` pointing to the directory containing the `config.toml` above

### Official SDKs

```python
from openai import OpenAI
client = OpenAI(base_url="http://127.0.0.1:8787/v1", api_key="<VAMP_API_KEY>")

from anthropic import Anthropic
client = Anthropic(base_url="http://127.0.0.1:8787", auth_token="<VAMP_API_KEY>")

from google import genai
client = genai.Client(api_key="<VAMP_API_KEY>", http_options={"base_url": "http://127.0.0.1:8787"})
```

> **Note on Amp:** Amp-specific inference endpoints are not yet implemented, so Amp cannot proxy inference through vamp directly. `x-amp-thread-id` sticky routing and `/mcp` administration are supported.

## Routing & Failover

### CEL routing

Set one `routing_rule` per connection in the dashboard or via `add_connection` / `update_connection`. vamp uses [upamune/cel-blood](https://github.com/upamune/cel-blood/tree/57be04e7a724234417bb0a12b63dce83fa66bc3d) with no host functions, capabilities or native FFI. Configuration writes validate the expression. Each snapshot compiles it once and reuses it for every request. Most presets default to a provider check such as `provider == "openai"`. Nexus and Pass use model allowlists.

| CEL variable | Type | Value |
| --- | --- | --- |
| `model` | string | Canonical `provider/model` ID |
| `provider`, `model_name` | string | Parts before and after the first slash |
| `protocol` | string | Client protocol, one of `openai-chat`, `openai-responses`, `anthropic-messages`, `google-genai` |
| `input_tokens`, `max_output_tokens` | int | Estimated input and requested output limit |
| `stream` | bool | Whether the client requests streaming |
| `thread` | string | Session ID or an empty string |

Each row below is a complete expression.

| Rule | Result |
| --- | --- |
| `true` | Allow any model |
| `model.startsWith("anthropic/") && !model.endsWith("-haiku")` | Filter by prefix and suffix |
| `model == "anthropic/claude-opus-5-6" && input_tokens <= 100000` | Limit the input estimate for one model |
| `model == "moonshotai/kimi-k3" ? "kimi-k3-turbo" : ""` | Remap one model and deny the rest |
| `stream ? optional.of("fast") : optional.none()` | Serve only streams and send them to `fast` |

A boolean `true` keeps the normal upstream ID (the name alone unless `keep_provider_prefix` is set). A string or optional string supplies the exact upstream ID. False, empty, absent or unsafe values deny the connection. The checker also permits `dyn`, with the same runtime checks. Other result types, parse errors and type errors reject the configuration. Rules are limited to 4,096 UTF-8 bytes, 2,000 cost units, depth 32 and 64 comprehension iterations. Errors, unknown results and exhausted limits deny the connection. The chosen IDs, prices and paid fallback policy stay fixed across retries.

`vamp graph` and `/v1/models` evaluate the built-in catalog, plan models and configured custom models with healthy accounts, OpenAI Chat, zero tokens, no streaming and no thread. Use `--model provider/model` to evaluate a specific ID, including a custom one. For a dry run with request attributes, use the dashboard, `explain_route` or the command below. The output limit defaults to 16,384 for a dry run. Add `--live` for the running gateway's current state.

```sh
vamp graph --explain --model anthropic/claude-opus-5-6 --protocol anthropic-messages \
  --input-tokens 80000 --max-output-tokens 4096 --stream --thread-id example
```

### Selection Modes & Sticky Sessions

| Mode | Behavior |
| --- | --- |
| `order` *(default)* | Walk priority order (`0, 1, 2...`), failing over only on cooldown or exhaustion |
| `smart` | Among eligible accounts with remaining quota, consume the one whose reset window arrives soonest |
| `least-used` | Pick the account with the lowest utilization ratio across active limits and quotas |

When `x-session-id` or `x-amp-thread-id` is present, vamp pins `(thread, model)` to the responding connection (bounded `SecureMap`, 1-hour TTL) to preserve upstream prompt caches, moving to the next eligible connection only if the pinned one cools down or hits a limit.

### Cooldowns & Retry Guarantees

| Upstream Event | Behavior |
| --- | --- |
| **`429` / `402`** | Instant cooldown until `Retry-After` / rate-limit reset header (fallback: 60s for 429, 60m for quota), then try next account |
| **`5xx` / `529` / timeout** | Try next account; 3 failures in a 60s sliding window trigger a 60s cooldown with exponential backoff up to 1h |
| **`401` / `403`** | For OAuth, perform one single-flight token refresh and retry on the same reservation; if it still fails, mark `auth_error` and fail over |
| **`400`** | Returned directly to the client with no cooldown and no fallback |

vamp tries at most **4 connections** per request and waits for the first valid SSE event before emitting HTTP `200` (so an immediate `overloaded_error` after `200` still fails over). **Once SSE bytes are sent to the client, vamp never retries.**

### Flat-Rate Protection & Budgets

If the highest-priority enabled (or paused) connection for a model is `subscription`, `credits`, or `free`, all `paid` connections are excluded across every retry attempt—even when the primary is cooling down or over limit—unless `allow_paid_fallback: true` is explicitly set via `set_account_limits`. Between paid connections, `max_cost_multiplier` prevents silent jumps to unexpectedly expensive upstreams. Per-account daily/monthly budgets and RPM/ITPM/OTPM limits are checked and reserved atomically across all models, then settled against actual token usage.

## MCP Server

By default, `vamp init` creates a random proxy master key in `~/.config/vamp/env` (mode `0600`). This key is separate from the vault key in `master.key`. The gateway and `--live` commands read the literal `VAMP_PROXY_MASTER_KEY=sk-…` assignment directly. A custom database uses `<database>.env`. An explicit `VAMP_PROXY_MASTER_KEY` environment variable takes precedence and skips file creation. Set it in the MCP client's environment when using the examples below. [Managed credentials](../deploy/README.md#encrypted-credentials-for-the-user-service) take precedence over both key environment variables.

vamp embeds a Streamable HTTP MCP server at `http://127.0.0.1:8787/mcp` supporting both **`2026-07-28`** (stateless, strict `MCP-Protocol-Version` / `Mcp-Method` / `Mcp-Name` header checks, SSE progress with disconnect cancellation) and **`2025-11-25` / `2025-06-18`** (`initialize`, `MCP-Session-Id`, `DELETE /mcp`).

```sh
# Claude Code
claude mcp add --transport http vamp http://127.0.0.1:8787/mcp \
  --header "Authorization: Bearer $VAMP_PROXY_MASTER_KEY"
```

```toml
# Codex CLI (~/.codex/config.toml)
[mcp_servers.vamp]
url = "http://127.0.0.1:8787/mcp"
bearer_token_env_var = "VAMP_PROXY_MASTER_KEY"
```

`/mcp` requires `VAMP_PROXY_MASTER_KEY` (inference keys are rejected with `401`), validates loopback `Host` and `Origin` headers (`403` on mismatch), rejects duplicate headers and duplicate JSON keys, never accepts or returns raw secrets, and hot-reloads the data plane immediately after configuration changes.

| Category | Tools (20) |
| --- | --- |
| **Connections** | `list_connections`, `add_connection`, `update_connection`, `remove_connection`, `set_connection_state` |
| **Subscriptions** | `import_cli_subscriptions`, `start_subscription_login`, `complete_subscription_login` |
| **Model Aliases** | `list_model_aliases`, `set_model_alias`, `remove_model_alias` |
| **Routing & Probes** | `set_priority`, `set_routing_policy`, `get_routing_graph`, `explain_route`, `check_access` |
| **Usage & Limits** | `get_usage`, `get_limits_status`, `set_account_limits`, `get_recent_requests` |

**Resources (4):** `vamp://connections`, `vamp://routing/graph`, `vamp://usage/summary`, `vamp://limits/status`

## Verification

```sh
make check lint test    # type/ownership check, 0-warning lint, native and UI tests
make test-release       # full suite compiled with release optimizations
make fuzz FUZZ=200      # 200 fuzz cases per seeded property target (32 targets)
make bench              # microbenchmarks via `blood bench`
make bench-loopback     # five release-mode runs against a local mock
```

- **Exhaustive model checking (`pkg/verify`)** — Finite-state models invoke the production pure-core functions directly and verify flat-rate protection & retry caps (94,993 states / 148,436 transitions and 235,376 states / 256,828 transitions), cooldown state transitions (4,204 states / 62,682 transitions), and shared multi-model budget reservations (967 states / 8,284 transitions) to `Proved`, with 23/23 dropped-guard mutations caught.
- **Property-based fuzzing (`std.Tape`)** — 35 fuzz targets covering CEL compilation, evaluation and safe remapping, protocol translation, arbitrary SSE chunk splitting, header/URL parsing, egress classification, and MCP header sentinels.
- **Full-stack E2E suite (`src/e2e/`)** — Runs the real loopback server, SQLite WAL database, encrypted Vault, and mock upstreams to test failover, cross-protocol tool use (non-stream & SSE), dual-era MCP, master and inference key separation, and raw SQLite/WAL byte scans verifying that zero secrets or conversation text hit disk.

## Benchmarks

### First text event over loopback

Measured on 2027-01-02 with Blood v0.0.30 and a database-backed inference key on Ubuntu 24.04 (Linux AMD64 via Rosetta, 5 vCPUs, 6.8 GiB RAM).

Run `make bench-loopback` on Linux AMD64. The [Blood fixture](../src/e2e/latency_tests.blood) alternates direct and routed requests to the same mock. Each of five release-mode runs discards 20 warm-up pairs and measures 1,000 pairs with one request in flight. The gateway uses eight workers, a subscription route with a CEL model rewrite and a temporary SQLite database.

Timing starts before opening a fresh TCP connection and ends when the first complete SSE event containing text arrives. The 105-byte Chat request and mock stream are fixed. All 10,000 measured responses passed status and full-stream checks. Each routed response also passed the route and fallback checks. The simulator, gateway and client share a process. TLS, provider traffic and model generation are excluded.

| Path | Median | Range of medians | p95 |
| --- | ---: | ---: | ---: |
| Direct | 0.053 ms | 0.052–0.054 ms | 0.061 ms |
| Through vamp | 0.389 ms | 0.380–0.426 ms | 0.496 ms |

The added **0.337 ms** is the median of the five differences in run medians, calculated before rounding. Each percentile above is the median of its five run values. On the same machine the previous shared-token setup took 0.167 ms through vamp (p95 0.187 ms). Issued keys add a database lookup and usage tracking.

<details>
<summary>Individual runs (milliseconds)</summary>

| Run | Direct median | Direct p95 | Gateway median | Gateway p95 | Added median |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.053 | 0.061 | 0.403 | 1.431 | 0.349 |
| 2 | 0.054 | 0.065 | 0.426 | 0.565 | 0.372 |
| 3 | 0.053 | 0.062 | 0.388 | 0.496 | 0.335 |
| 4 | 0.052 | 0.061 | 0.389 | 0.468 | 0.337 |
| 5 | 0.052 | 0.059 | 0.380 | 0.425 | 0.328 |

</details>

<details>
<summary><strong>Pure-core and translation microbenchmarks with CEL (<code>blood --json bench --samples 31</code>)</strong></summary>

Measured on 2026-12-31 with Blood v0.0.28 on Ubuntu 26.04 LTS (KVM, 4 Broadwell vCPUs, 5.7 GiB RAM). Five runs with 31 samples each. Median and p95 are medians of the corresponding run statistics. Counts and peak RSS are maxima across runs. Each routing iteration binds one request and dispatches once. Of 12 connections, the first four are subscriptions and the other eight are paid. Two subscriptions are cooling down. The first matching subscription forbids paid fallback, so dispatch evaluates four CEL expressions. Route explanations still evaluate all 12 to distinguish rule rejection from paid fallback protection. The separate policy benchmark starts with the CEL results already available and a flat-rate primary that denies paid fallback. The CEL evaluation benchmark reuses the request bindings.

| Component | Median | Range of medians | p95 | Heap allocs | Buffer copies | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| CEL environment and compilation | 287.39 µs | 253.72 µs–298.93 µs | 352.90 µs | 2,004 | 866 | 3.57 MiB |
| One CEL evaluation | 1.55 µs | 1.42 µs–2.24 µs | 2.23 µs | 3 | 0 | 3.55 MiB |
| Routing, `order` | 9.32 µs | 9.14 µs–11.73 µs | 12.15 µs | 18 | 0 | 5.93 MiB |
| Routing, `smart` | 9.18 µs | 8.46 µs–9.94 µs | 10.98 µs | 18 | 0 | 6.00 MiB |
| Routing, `least-used` | 10.00 µs | 8.68 µs–13.97 µs | 12.91 µs | 18 | 0 | 6.00 MiB |
| Paid fallback policy after CEL | 3.29 ns | 3.09 ns–3.35 ns | 3.96 ns | 0 | 0 | 6.00 MiB |
| Budget reserve and settle | 87.91 ns | 85.90 ns–107.77 ns | 109.47 ns | 0 | 0 | 2.76 MiB |
| Cooldown cycle | 22.27 ns | 20.41 ns–23.12 ns | 27.29 ns | 0 | 0 | 2.70 MiB |
| Request passthrough (102 KiB) | 268.83 µs | 238.37 µs–293.09 µs | 324.53 µs | 2 | 0 | 3.10 MiB |
| Request translation, Messages → Chat (102 KiB) | 428.66 µs | 392.55 µs–462.26 µs | 529.91 µs | 1,028 | 140 | 3.64 MiB |
| Request translation, Messages → Gemini (102 KiB) | 431.70 µs | 371.14 µs–455.13 µs | 540.82 µs | 988 | 140 | 3.62 MiB |
| SSE passthrough (1,000 events, 124 KiB) | 713.52 µs | 630.35 µs–798.71 µs | 931.54 µs | 1,016 | 0 | 2.97 MiB |
| SSE translation, Messages → Chat (1,000 events) | 2.27 ms | 2.01 ms–2.43 ms | 3.04 ms | 8,042 | 0 | 3.21 MiB |
| SSE translation, Messages → Responses (1,000 events) | 2.20 ms | 1.96 ms–3.00 ms | 3.15 ms | 8,134 | 0 | 3.38 MiB |

Allocation and copy counts are per iteration. Peak RSS is for the benchmark process, including setup.

</details>

## Current Limitations

- **One request per connection:** Each HTTP connection serves a single request and closes; `Transfer-Encoding: chunked` request bodies are not accepted (`501`).
- **Strict translation:** Requests containing fields that cannot be faithfully translated to a target protocol skip that connection and return `400` if no eligible connection can represent them.
- **Sticky headers:** `x-claude-code-session-id` is not yet wired into sticky session lookup (use `x-session-id` or `x-amp-thread-id`).
- **Crash window:** An ungraceful kill can drop up to ~1 second of buffered usage events.
- **Static pricing snapshot:** Built-in model rates reflect public pricing as of 2026-12-30 and exclude batch, regional, or priority multipliers.
- **Missing admin ops:** Deleting stored credentials and querying the audit log are not yet exposed via CLI or MCP.

## Security and license

Read the [security policy](../SECURITY.md) and [review of the local trust boundary](security-review.md) before using real credentials.
[Report security issues privately](https://github.com/upamune/vamp/security/advisories/new).

vamp's original code and documentation are [MIT licensed](../LICENSE). The logo,
mascot and brand artwork, including their rendered and pixel versions, are
excluded from this grant. Bundled dependencies (see `assets/THIRD-PARTY.md` and
`assets/LICENSE-Lobe-Icons.txt`), tools and skills retain their own licenses.
