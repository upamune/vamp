<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/identity/vamp-dark.svg">
    <img src="docs/brand/identity/vamp-light.svg" alt="vamp" width="240" align="middle">
  </picture>
  &nbsp;&nbsp;
  <img src="docs/brand/mascot/poses/001.png" alt="vamp courier mascot" width="96" align="middle">
</p>

<h3 align="center">One local endpoint for all your LLM API keys and subscriptions.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/language-Blood%20v0.0.28-F43B38?style=flat-square" alt="Blood v0.0.28">
  <img src="https://img.shields.io/badge/FFI-zero-19171D?style=flat-square" alt="Zero FFI">
  <img src="https://img.shields.io/badge/platform-Linux%20x86__64-19171D?style=flat-square" alt="Linux x86_64">
  <img src="https://img.shields.io/badge/MCP-2026--07--28%20%7C%202025--11--25-19171D?style=flat-square" alt="MCP Streamable HTTP">
  <img src="https://img.shields.io/badge/TTFT%20overhead-0.74%20ms-19171D?style=flat-square" alt="0.74 ms TTFT overhead">
  <img src="https://img.shields.io/badge/peak%20RSS-28%20MiB-19171D?style=flat-square" alt="28 MiB Peak RSS">
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> ·
  <a href="#web-ui">Web UI</a> ·
  <a href="#connecting-clients">Clients</a> ·
  <a href="#routing--failover">Routing</a> ·
  <a href="#mcp-server">MCP</a> ·
  <a href="#benchmarks">Benchmarks</a>
</p>

---

**vamp** is a personal LLM gateway for Linux x86\_64 written entirely in pure [Blood](https://github.com/anomalyco/blood) with zero native FFI. Point Claude Code, Codex CLI, T3 Code, or any OpenAI / Anthropic / Google SDK at `http://127.0.0.1:8787`, and route across your API keys and ChatGPT / Claude / Gemini subscriptions with automatic protocol translation, smart failover, flat-rate cost guardrails, and a built-in Streamable HTTP MCP server.

> [!WARNING]
> **Experimental project.** vamp uses Blood v0.0.28 on a real systems workload. Both upstream TLS 1.3 and at-rest AES-256-GCM encryption use unaudited pure-Blood implementations, and all verification so far has run against mock upstreams and dummy credentials. Keep it strictly on loopback, do not expose it behind a reverse proxy, and verify live provider behavior and subscription terms before relying on it.

## Highlights

- **Four wire protocols, one gateway** — Accepts OpenAI Chat Completions (`/v1/chat/completions`), OpenAI Responses (`/v1/responses`), Anthropic Messages (`/v1/messages`), and Google GenAI (`/v1beta/models/...`). Same-protocol requests pass through with zero loss; cross-protocol requests translate cleanly in pure code, including tool use, reasoning effort, and SSE streaming.
- **API keys and subscriptions side by side** — Mix multiple API keys (OpenAI, Anthropic, Google, OpenRouter, custom/local endpoints) with ChatGPT (`codex`), Claude (`setup-token` / isolated `claude` CLI bridge), and Gemini (AI Pro/Ultra credit keys / Code Assist OAuth) accounts under one routing table.
- **Proven routing & failover primitives** — per-connection [CEL routing](#cel-routing), LiteLLM-style cooldowns (`429`/`402` instant cooldown, `5xx` sliding window, `401` single-flight OAuth refresh), Magpie selection modes (`order`, `smart`, `least-used`), and sticky sessions for prompt cache locality.
- **Hard flat-rate protection** — Paid fallback policy is locked from the configured primary route *before* checking cooldowns, budgets, or stickiness (enforced at the type level and exhaustively model-checked). A cooled-down or exhausted subscription will never silently spill over to a pay-as-you-go API key unless you explicitly opt in.
- **Built-in Streamable HTTP MCP server (`POST /mcp`)** — Dual-era support for MCP `2026-07-28` (stateless) and `2025-11-25` / `2025-06-18` (session handshake), exposing 20 tools and 4 resources so AI agents can manage routes, inspect cooldowns, run live health checks, and query usage.
- **Zero native FFI, zero-content, tiny footprint** — Embedded pure-Blood SQLite (WAL + reader pool), Fail-Closed AES-256-GCM vault with origin-bound AAD, strict `NO_CONTENT` storage (prompts and responses are never logged or written to disk), **0.74 ms** median TTFT overhead, and **14–28 MiB** RSS.

## Quick Start

On Linux x86_64 with glibc, install the [signed release](https://github.com/upamune/vamp/releases/latest) with [packslip](https://packslip.dev/docs/install/). The command verifies the signing repository and installs the Web UI alongside the executable.

```sh
packslip install github.com/upamune/vamp --pin ps1_byflrnh6ixtnvddhdptp5vos5m
export PATH="$HOME/.local/bin:$PATH"
vamp --version
```

<details>
<summary>Build from source instead</summary>

Install [Blood v0.0.28](https://github.com/anomalyco/blood/tree/v0.0.28) and `wasm-ld` (LLVM lld).

```sh
git clone https://github.com/upamune/vamp.git
cd vamp
blood pkg fetch
make build
install -Dm755 build/vamp ~/.local/bin/vamp
install -Dm644 -t ~/.local/bin/assets build/assets/*
export PATH="$HOME/.local/bin:$PATH"
```

</details>

On first use, initialize vamp and connect a Codex account.

```sh
# 1. Create the 0600 master key and SQLite database under ~/.config/vamp
vamp init

# 2. Generate separate client (inference) and admin (MCP) tokens
(set -C; umask 077; printf 'VAMP_CLIENT_TOKEN=%s\nVAMP_ADMIN_TOKEN=%s\n' \
  "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > ~/.config/vamp/env)
set -a; . ~/.config/vamp/env; set +a

# 3. Register an account (or import existing CLI logins with `vamp import`)
vamp login codex

# 4. Start the gateway on http://127.0.0.1:8787
vamp serve
```

> [!IMPORTANT]
> Back up `~/.config/vamp/master.key`. If it is lost, stored credentials cannot be decrypted.

Send a test request from another terminal:

```sh
. ~/.config/vamp/env
curl http://127.0.0.1:8787/v1/chat/completions \
  -H "Authorization: Bearer $VAMP_CLIENT_TOKEN" \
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

The unit loads `~/.config/vamp/env`. If you use `vamp login claude-cli`, add its config directory to `ReadWritePaths` in the unit file.

On systems that restrict unprivileged user namespaces (such as Ubuntu 24.04+), systemd silently ignores `ProtectSystem` and `ProtectHome`. You can check whether filesystem isolation is active:

```sh
systemd-run --user --wait --pipe -p ProtectHome=read-only touch ~/x
```

If that command fails, isolation is enforced.

</details>

## Web UI

Open [http://127.0.0.1:8787/](http://127.0.0.1:8787/) directly. The dashboard and `/api/ui/*` work without logging in or sending an admin token. Overview refreshes every 15 seconds. Manage priority and budgets, test a route without sending a request, review usage and metadata, or import a local CLI login. **Check access** sends a real request and can incur charges.

To run without configuring `VAMP_ADMIN_TOKEN`, disable MCP. After `vamp init`, with `VAMP_CLIENT_TOKEN` set for inference, run

```sh
make build
./build/vamp serve --no-mcp
```

With MCP enabled, `vamp serve` still requires its separate admin token. Keep `assets/` next to the executable when installing. The build compiles the shared Blood views to native HTML and a WebAssembly island and copies the official [blood-web runtime](https://github.com/anomalyco/blood-web/tree/7455e0ebf55a8fe4691380ed100dc1eef2054687/js). No Node.js or external asset server is needed.

Use a trusted, single-user machine. **Any local process can manage the gateway.** Keep the listener on loopback and avoid proxies, tunnels and port forwarding. The server validates Host and Origin and requires JSON, `X-Vamp-UI: 1` and a local fetch context for browser writes. Register keys with `vamp login` first. The browser selects a credential reference and sees only a masked preview.

## Accounts & CLI

### Subscriptions & CLI Imports

| Provider | Command | Notes |
| --- | --- | --- |
| **ChatGPT (Codex)** | `vamp login codex` | Pass `--device` for headless device-code login |
| **Claude (OAuth)** | `claude setup-token` → `vamp login claude` | Reads token from stdin |
| **Claude (CLI bridge)** | `vamp login claude-cli --config-dir <abs> --binary <abs>` | Runs an isolated `claude` process per request with a 3-var env allowlist (`PATH`, `HOME`, `CLAUDE_CONFIG_DIR`) |
| **Gemini (OAuth)** | `vamp login gemini` | Requires your own `VAMP_GEMINI_CLIENT_ID` and `VAMP_GEMINI_CLIENT_SECRET` |
| **Gemini (AI Pro/Ultra credits)** | `vamp login gemini-key` | Reads API key from stdin; billed as `credits` |
| **Import existing CLIs** | `vamp import` | Imports credentials from Codex, Claude Code, and Gemini CLI (filter with `--vendor`) |

Each command also creates a ready-to-use connection. Pass `--id <name>` to register multiple accounts for the same provider.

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
| `vamp init` | Generate the `0600` master key and initialize SQLite (idempotent) |
| `vamp serve` | Start the loopback gateway (`--addr 127.0.0.1`, `--port 8787`, `--workers 32`) |
| `vamp login <kind>` | Register a subscription (`codex`, `claude`, `claude-cli`, `gemini`, `gemini-key`) or `api-key` |
| `vamp import` | Import logins from Codex, Claude Code, and Gemini CLIs |
| `vamp status` | Inspect connections, limits, quota windows, and cooldowns |
| `vamp usage` | Aggregate tokens, estimated micro-USD cost, cache hits, and errors (`--period`, `--by`) |
| `vamp alias list` / `set <alias> <target_model>` / `remove <alias>` | Manage client-facing model names |
| `vamp graph` | Display the routing graph, or dry-run one model with `--explain --model <id>` |
| `vamp check` | Run a minimal live probe against `--connection <id>` or `--model <id>` |

`status`, `usage`, `alias`, `graph`, and `check` all support `--json`. By default `status`, `alias`, `graph`, and `check` use SQLite directly. Pass `--live` (requires `VAMP_ADMIN_TOKEN`) to use the running gateway. Changes made via the CLI are picked up automatically by a running `vamp serve` within ~1 second.

## Connecting Clients

Use `$VAMP_CLIENT_TOKEN` for all inference clients. Models use canonical `provider/model` IDs (e.g., `anthropic/claude-opus-5-6`); unprefixed names resolve automatically when present in the built-in catalog.

### Model Aliases

Use **Routing → Model Aliases** in the local dashboard or run the following commands.

```sh
vamp alias set "DeepSeek V4.1 Flash Latest" deepseek/deepseek-v4.1-flash
vamp alias set deepseek-v4.1-flash-latest deepseek/deepseek-v4.1-flash
vamp alias list --json
vamp graph --explain --model "DeepSeek V4.1 Flash Latest"
vamp alias remove deepseek-v4.1-flash-latest
```

Send the exact alias in the JSON `model` field. Names are case-sensitive and take precedence over built-in short names and full IDs. Removing an override restores normal lookup. Each of up to 1,024 aliases accepts 1–256 printable ASCII bytes with no leading or trailing spaces. Use a path-safe name for Gemini URLs.

Targets must be valid `provider/model` IDs. Resolution stops after one mapping. CEL, sticky sessions, cooldowns, usage records and `x-vamp-model` use the canonical ID. For example, `provider == "deepseek"` matches both names above. `GET /v1/models` lists each reachable alias once in name order after the catalog, using the same default CEL inputs.

### Claude Code

```sh
export ANTHROPIC_BASE_URL=http://127.0.0.1:8787
export ANTHROPIC_AUTH_TOKEN="$VAMP_CLIENT_TOKEN"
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
env_key = "VAMP_CLIENT_TOKEN"
wire_api = "responses"
```

### T3 Code

Configure provider environment variables in T3 Code's settings:

- **Claude:** `ANTHROPIC_BASE_URL=http://127.0.0.1:8787` and `ANTHROPIC_AUTH_TOKEN=$VAMP_CLIENT_TOKEN`
- **Codex:** `VAMP_CLIENT_TOKEN` alongside `CODEX_HOME` pointing to the directory containing the `config.toml` above

### Official SDKs

```python
from openai import OpenAI
client = OpenAI(base_url="http://127.0.0.1:8787/v1", api_key="<VAMP_CLIENT_TOKEN>")

from anthropic import Anthropic
client = Anthropic(base_url="http://127.0.0.1:8787", auth_token="<VAMP_CLIENT_TOKEN>")

from google import genai
client = genai.Client(api_key="<VAMP_CLIENT_TOKEN>", http_options={"base_url": "http://127.0.0.1:8787"})
```

> **Note on Amp:** Amp-specific inference endpoints are not yet implemented, so Amp cannot proxy inference through vamp directly. `x-amp-thread-id` sticky routing and `/mcp` administration are supported.

## Routing & Failover

### CEL routing

Set one `routing_rule` per connection in the dashboard or via `add_connection` / `update_connection`. vamp uses [upamune/cel-blood](https://github.com/upamune/cel-blood/tree/57be04e7a724234417bb0a12b63dce83fa66bc3d) with no host functions, capabilities or native FFI. Configuration writes validate the expression. Each snapshot compiles it once and reuses it for every request. Login and import default to a provider check such as `provider == "openai"`.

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

`vamp graph` and `/v1/models` evaluate the built-in catalog with healthy accounts, OpenAI Chat, zero tokens, no streaming and no thread. Use `--model provider/model` to evaluate a specific ID, including a custom one. For a dry run with request attributes, use the dashboard, `explain_route` or the command below. The output limit defaults to 16,384 for a dry run. Add `--live` for the running gateway's current state.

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

vamp embeds a Streamable HTTP MCP server at `http://127.0.0.1:8787/mcp` supporting both **`2026-07-28`** (stateless, strict `MCP-Protocol-Version` / `Mcp-Method` / `Mcp-Name` header checks, SSE progress with disconnect cancellation) and **`2025-11-25` / `2025-06-18`** (`initialize`, `MCP-Session-Id`, `DELETE /mcp`).

```sh
# Claude Code
claude mcp add --transport http vamp http://127.0.0.1:8787/mcp \
  --header "Authorization: Bearer $VAMP_ADMIN_TOKEN"
```

```toml
# Codex CLI (~/.codex/config.toml)
[mcp_servers.vamp]
url = "http://127.0.0.1:8787/mcp"
bearer_token_env_var = "VAMP_ADMIN_TOKEN"
```

`/mcp` requires `VAMP_ADMIN_TOKEN` (client tokens are rejected with `401`), validates loopback `Host` and `Origin` headers (`403` on mismatch), rejects duplicate headers and duplicate JSON keys, never accepts or returns raw secrets, and hot-reloads the data plane immediately after configuration changes.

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
make fuzz FUZZ=200      # 200 fuzz cases per seeded property target (31 targets)
make bench              # microbenchmarks via `blood bench`
```

- **Exhaustive model checking (`pkg/verify`)** — Finite-state models invoke the production pure-core functions directly and verify flat-rate protection & retry caps (94,993 + 235,376 states), cooldown state transitions (4,204 states), and shared multi-model budget reservations (967 states) to `Proved`, with 23/23 dropped-guard mutations caught.
- **Property-based fuzzing (`std.Tape`)** — 31 fuzz targets covering CEL compilation, evaluation and safe remapping, protocol translation, arbitrary SSE chunk splitting, header/URL parsing, egress classification, and MCP header sentinels.
- **Full-stack E2E suite (`src/e2e/`)** — Runs the real loopback server, SQLite WAL database, encrypted Vault, and mock upstreams to test failover, cross-protocol tool use (non-stream & SSE), dual-era MCP, token separation, and raw SQLite/WAL byte scans verifying that zero secrets or conversation text hit disk.

## Benchmarks

Measured on **2026-12-30** on Ubuntu 26.04 LTS (Linux 7.0.0-38, KVM, 4 vCPU Intel Broadwell, 5.7 GiB RAM, Blood v0.0.26 release `x86-64-v3`).

### End-to-End Gateway (`vamp serve`, 32 workers)

These gateway measurements predate CEL routing. Each figure is the median across three runs against local mock upstreams over cleartext loopback, excluding upstream TLS and model generation time.

| Metric | Direct (median / p95) | via vamp (median / p95) | Overhead / Throughput |
| --- | ---: | ---: | ---: |
| **TTFT**, Chat passthrough, 200 B (1,000 req) | 0.63 / 1.29 ms | 1.40 / 2.76 ms | **+0.74 ms** / +1.93 ms |
| **TTFT**, Chat passthrough, 100 KiB (500 req) | 1.41 / 2.85 ms | 2.95 / 6.31 ms | **+1.50 ms** / +4.50 ms |
| **Non-stream**, concurrency 1 (4,000 req, 200 B) | 0.57 / 0.99 ms | 1.36 / 2.67 ms | **606 req/s** |
| **Non-stream**, concurrency 8 (4,000 req, 200 B) | 1.29 / 4.32 ms | 4.01 / 8.79 ms | **1,722 req/s** |
| **Non-stream**, concurrency 16 (4,000 req, 200 B) | 2.71 / 7.25 ms | 8.71 / 20.13 ms | **1,534 req/s** |
| **SSE passthrough**, 1 stream × 20,000 events | 870k ev/s (121 MB/s) | **288k ev/s** (40 MB/s) | 8 streams: **707k ev/s** (98 MB/s) |
| **SSE translation** (Messages → Chat), 1 stream | — | **225k ev/s** (40 MB/s) | 8 streams: **573k ev/s** (101 MB/s) |

**Memory & durability:** `14 MiB` RSS at startup, `28 MiB` peak RSS (`VmHWM`) after full load runs, and `14,970 / 14,970` usage events persisted with zero drops.

<details>
<summary><strong>Pure-core and translation microbenchmarks with CEL (<code>blood --json bench --samples 31</code>)</strong></summary>

One run on Linux AMD64 with Blood v0.0.26 and 31 samples per benchmark. Each routing iteration binds one request and dispatches once. Of 12 connections, the first four are subscriptions and the other eight are paid. Two subscriptions are cooling down. The first matching subscription forbids paid fallback, so dispatch evaluates four CEL expressions. Route explanations still evaluate all 12 to distinguish rule rejection from paid fallback protection. The separate policy benchmark starts with the CEL results already available and a flat-rate primary that denies paid fallback. The CEL evaluation benchmark reuses the request bindings.

| Component | Median | p95 | Heap allocs | Buffer copies | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: |
| CEL environment and compilation | 383.94 µs | 444.18 µs | 2,004 | 866 | 3.51 MiB |
| One CEL evaluation | 1.73 µs | 2.31 µs | 3 | 0 | 3.66 MiB |
| Routing, `order` | 9.39 µs | 11.66 µs | 18 | 0 | 5.98 MiB |
| Routing, `smart` | 9.66 µs | 11.32 µs | 18 | 0 | 6.07 MiB |
| Routing, `least-used` | 9.91 µs | 12.36 µs | 18 | 0 | 6.05 MiB |
| Paid fallback policy after CEL | 3.45 ns | 4.95 ns | 0 | 0 | 5.89 MiB |
| Budget reserve and settle | 96.00 ns | 105.51 ns | 0 | 0 | 2.70 MiB |
| Cooldown cycle | 21.73 ns | 25.67 ns | 0 | 0 | 2.73 MiB |
| Request passthrough (102 KiB) | 300.21 µs | 341.20 µs | 2 | 0 | 3.05 MiB |
| Request translation, Messages → Chat (102 KiB) | 467.59 µs | 591.43 µs | 1,028 | 140 | 3.59 MiB |
| Request translation, Messages → Gemini (102 KiB) | 421.88 µs | 484.61 µs | 988 | 140 | 3.59 MiB |
| SSE passthrough (1,000 events, 124 KiB) | 733.79 µs | 1.10 ms | 1,016 | 0 | 3.03 MiB |
| SSE translation, Messages → Chat (1,000 events) | 2.14 ms | 2.89 ms | 8,042 | 0 | 3.25 MiB |
| SSE translation, Messages → Responses (1,000 events) | 2.22 ms | 3.19 ms | 8,134 | 0 | 3.52 MiB |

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

Read the [security policy](SECURITY.md) before using real credentials.
[Report security issues privately](https://github.com/upamune/vamp/security/advisories/new).

vamp's original code and documentation are [MIT licensed](LICENSE). The logo,
mascot and brand artwork, including their rendered and pixel versions, are
excluded from this grant. The [Blood web runtime](ui/runtime/LICENSE) and
third-party tools and skills retain their own licenses.
