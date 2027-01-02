# Changelog

## [v0.1.6](https://github.com/upamune/vamp/compare/v0.1.5...v0.1.6) - 2027-01-02

## [v0.1.5](https://github.com/upamune/vamp/compare/v0.1.4...v0.1.5) - 2027-01-02

### Encrypted service credentials

- Use [systemd Credentials](https://github.com/upamune/vamp/blob/v0.1.5/deploy/README.md#encrypted-credentials-for-the-user-service) to protect the vault key and admin key across unattended restarts. The release includes the optional user service drop-in.
- The CLI can read keys from the running user service. If managed credentials are unavailable, vamp stops without generating replacements or using old plaintext keys.

### DeepSeek routing demo

- The [interactive diagram](https://upamune.github.io/vamp/#routing) now shows the active route on a 3D router. The bat keeps typing while either subscription is available. Narrow screens stack the diagram vertically.

## [v0.1.4](https://github.com/upamune/vamp/compare/v0.1.3...v0.1.4) - 2027-01-02

### Simpler startup

- Run `vamp init` once to create the database and separate vault and proxy keys. Existing keys are preserved.
- Start with `vamp serve`. The gateway and `--live` commands read the proxy key from the private configuration file. An explicit `VAMP_PROXY_MASTER_KEY` still takes precedence.

### DeepSeek model pool

- Try the [interactive demo](https://upamune.github.io/vamp/#routing) to see how RouterPlus Pass and Fireworks Nexus handle rate limits.
- Follow the [pool setup guide](https://github.com/upamune/vamp/blob/v0.1.4/README.md#deepseek-model-pool) to configure both subscriptions for one model.

## [v0.1.3](https://github.com/upamune/vamp/compare/v0.1.2...v0.1.3) - 2027-01-02

### Breaking authentication changes

- Back up the database and `master.key`. Replace the two legacy tokens in the service environment with `VAMP_PROXY_MASTER_KEY` (use `sk-` followed by 32 random bytes encoded as hex). Restart vamp and issue a separate inference key to each client. Keep the vault encryption key unchanged.
- Run `vamp passkey add` on the host. Open [the dashboard](http://localhost:8787/) and register a passkey with the single-use code within five minutes. Sign in with a passkey to add more from **Passkeys**. Use a discoverable ES256 credential with user verification.
- Create, rotate and revoke inference keys from **API Keys** or the CLI. Both listeners accept issued keys. The master key is for local administration and MCP. Keep remote dashboard access behind Cloudflare Access.

### Dashboard and website

- Dashboard actions use SVG icons. The English-only website shows measured first-token overhead alongside direct and routed timings with an issued API key.

## [v0.1.2](https://github.com/upamune/vamp/compare/v0.1.1...v0.1.2) - 2027-01-02

### Gateway and dashboard

- Choose pinned models and reasoning effort in Model Selector. Preview primary and fallback connections by model or task in Model Routing.
- Connect Fireworks Nexus, RouterPlus Pass and custom upstream URLs.
- Issue revocable service keys with limits on models, connections and spend. The separate inference listener is opt-in. Keep the dashboard on loopback.
- Back up the database and master key before upgrading. The first start applies the new schema.

### Other Changes
- chore: upgrade Blood toolchain from 0.0.28 to 0.0.29 by @upamune in https://github.com/upamune/vamp/pull/4
- chore: upgrade Blood toolchain from 0.0.29 to 0.0.30 by @upamune in https://github.com/upamune/vamp/pull/6

## [v0.1.1](https://github.com/upamune/vamp/compare/v0.1.0...v0.1.1) - 2026-12-31

### Other Changes
- chore: upgrade Blood toolchain from 0.0.26 to 0.0.28 by @upamune in https://github.com/upamune/vamp/pull/3

## [v0.1.0](https://github.com/upamune/vamp/commits/v0.1.0) - 2026-12-30

Initial release of vamp, a personal LLM gateway written in Blood for Linux x86-64.

- Route requests across API keys and subscriptions with per-connection CEL rules and custom model aliases.
- Translate OpenAI Chat Completions, Responses, Anthropic Messages and Gemini requests, including streaming and tool calls.
- Keep subscriptions from falling back to paid API keys unless explicitly allowed.
- Manage connections and inspect usage from the CLI, local dashboard or MCP.

Experimental. Keep vamp on loopback. The dashboard has no login, and the Blood TLS and cryptography implementations are unaudited.
