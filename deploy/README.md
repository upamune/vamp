# Scoped inference with Cloudflare Tunnel

This is an offline deployment template. The example hostname and UUID are placeholders. No tunnel, DNS record, Access policy, cache rule or WAF rule is created by these files.

```text
Trusted server-side client
    │ HTTPS, service key
    ▼
Cloudflare edge ── encrypted tunnel ── cloudflared
                                          │ HTTP on this host only
                                          ▼
                              127.0.0.1:8788  vamp --inference-only
                                          │ allowed routes
                                          ▼
                                      upstream
```

Keep the normal gateway on `127.0.0.1:8787` private. Never forward the entire port. Use one vamp process per database, on a trusted host. An untrusted process on that host could impersonate a stopped HTTP origin. The fixed Host is a configuration check, not client authentication. Cloudflare can read prompts, responses and headers. Review the provider terms and data handling before any external use. Blood TLS and cryptography have not been independently audited.

## Try it locally

Use a separate, private HOME and a disposable mock on loopback for testing. Run these commands as the same user. The example registers a model without contacting the mock.

```sh
umask 077
vamp init
vamp login custom-url --id lab --base-url http://127.0.0.1:11434/v1 \
  --no-auth --billing free --model org/fast
vamp key create --id amp --model lab/org/fast --connection lab \
  --days 30 --rpm 30 --tpm 100000 --concurrent 2
vamp serve --inference-only --addr 127.0.0.1 --port 8788
```

Save the generated secret directly in the client’s secret manager. Only create and rotate print it, once on stdout. Avoid terminal recording and CI logs. The database stores a SHA-256 digest of the 256-bit random value. Use a new ID per service. In another Bash terminal, test model listing without putting a key in command history or curl arguments.

```bash
read -rsp 'Service key: ' key; echo
printf 'Authorization: Bearer %s\n' "$key" |
  curl --noproxy '*' -fsS -H @- -H 'Host: vamp-inference.invalid' \
    http://127.0.0.1:8788/v1/models
unset key
```

After a future HTTPS rollout, an OpenAI-compatible custom URL client would use `https://inference.example.com/v1`, model `lab/org/fast` and the issued key. Clients that append `/v1` themselves need just the origin. Never give a client an upstream secret, a tunnel credential or a gateway management token.

- Use one header only, `Authorization: Bearer …`, `x-api-key` or `x-goog-api-key`. Browser Origin headers, compressed requests, query credentials and the proxy master key are refused.
- `GET /v1/models` lists allowed catalog IDs. A listing does not guarantee a route is currently available.
- `POST /v1/chat/completions`, `/v1/responses`, `/v1/messages` and `/v1beta/models/{model}:generateContent` accept JSON. Gemini streaming uses `:streamGenerateContent?alt=sse`. No other query is supported.
- Request limits are 2 MiB, 15 seconds to receive and a maximum explicit output of 65,536 tokens. Use a single generation and simple text or local function calls. Only a subset of SDK options is supported. The Claude CLI bridge is disabled for these keys.

## Manage access

```sh
vamp key list
vamp key rotate --id amp
vamp key revoke --id amp
```

Rotation immediately replaces the secret and preserves expiry, scope and usage. Revocation is permanent. Already dispatched work can finish. To change a policy, issue a new ID and revoke the old one. Stop the tunnel first during an incident. If necessary stop vamp, rotate upstream credentials, then inspect usage and audit events without collecting request bodies.

For local operation with the dashboard, use `vamp serve --with-inference --no-mcp` instead of the standalone process. `vamp init` creates a separate administration key in `~/.config/vamp/env`. Both listeners share routing and budget state. **API Keys** on the local dashboard shows scope, usage and expiry, and supports creation, rotation and revocation. The dedicated mode does not serve the dashboard. Its CLI still manages the same database.

Both listeners accept the same issued inference keys. `vamp key all` grants all models and connections including paid routes without per-key budgets. Use `vamp key create` for restricted clients.

### Restricted key policy and accounting

- Repeat `--model` and `--connection` to allow more canonical model IDs and connection IDs. These lists are independent. Use separate keys for distinct pairs. Routes are checked again before sending. A disallowed selection stops the request. To allow a remapped upstream ID that differs from both the full and prefix-stripped model, add `--upstream ID` explicitly. This extends the entire key’s scope. Review the actual upstream and its pricing. Revoke the active keys for a connection before editing or removing it. You can still pause a connection immediately.
- The defaults above apply to each new key. The expiry range is 1–365 days. UTC minute windows count admissions including model listing, and reserve estimated input plus maximum output per attempt. Omitted output limits use an estimate of 16,384. Concurrent requests are counted in process. Rejected authentication attempts need edge rate limiting.
- Paid and credit routes are blocked by default. `--monthly-cents 500` allows up to US$5 in monthly reservations at configured prices. A paid route must have known prices. A key with a positive budget requires an explicit output limit appropriate for the protocol. Paid failover also requires `--allow-paid-fallback` and the gateway’s own permission.
- Reservations persist in SQLite. A response with usage adjusts the reservation. Missing usage, retries, shutdown or failed settlement can leave the reserved amount charged. Token estimates, media, provider pricing, subscription overages and upstream routing can differ from vamp accounting. **Set spending limits at the provider too.** Never mark a paid endpoint free to make a request work.

## Prepare the host and edge before publication

1. Use the [system unit](vamp-inference.service) with an unprivileged `vamp` user and group. The binary at `/usr/local/bin/vamp` should be root-owned. Prepare `/var/lib/vamp` mode 0700 owned by `vamp` and run the setup commands with `HOME=/var/lib/vamp` as that user. Restrict outbound traffic to intended upstreams and DNS. Keep the database, master key and backups private. Review memory and worker limits against your workload.
2. Run cloudflared as a separate account on the same host. Keep its tunnel-specific JSON file readable only by that account. Use a dedicated named tunnel and a dedicated hostname. Substitute the same UUID in both fields of a private copy of [cloudflared.yml](cloudflared.yml). Keep the [ordered ingress rules](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/configuration-file/) with a final 404 and the [Host override](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/origin-parameters/). Avoid quick tunnels and wildcard hostnames.
3. Before routing any traffic, block plaintext HTTP at the edge, require HTTPS clients from the outset, bypass caching on the entire hostname, and restrict source IPs where possible. Add Cloudflare Access service authentication or mTLS if supported by the calling service. Set [rate limits](https://developers.cloudflare.com/waf/rate-limiting-rules/) before the origin, including unauthenticated requests. Ensure API errors do not become browser challenges. Disable request body, query and credential logging, including debug log capture. Keep SSE unbuffered and test streaming and timeout behavior.
4. Validate the local template offline. The first URL must route to 8788, the second to 404. Check all host and path rules again after editing. Test denial, revocation and streaming against a mock before connecting any billed account. No listener needs an inbound firewall opening.

```sh
cloudflared tunnel --config deploy/cloudflared.yml ingress validate
cloudflared tunnel --config deploy/cloudflared.yml ingress rule https://inference.example.com/v1/models
cloudflared tunnel --config deploy/cloudflared.yml ingress rule https://inference.example.com/api/ui/overview
```

## Optional admin hostname

Keep the admin rule out of your tunnel unless you need the dashboard remotely. First create a [self-hosted Access application](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) for the entire admin hostname with an explicit Allow policy for the owner. Do not add a bypass. Configure HTTPS only, disable caching and replace the example hostname, team slug and application audience in the [tunnel configuration](cloudflared.yml). The connector must [verify the Access token](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/origin-parameters/#access) before proxying. Keep the Host override and the final 404. Set `VAMP_UI_ORIGIN=https://admin.example.com` to the exact public origin on the gateway. This rule excludes MCP and inference.

Before publishing DNS, verify the rule for the root, the static assets and the UI API. Check that `/mcp` and `/v1/models` both hit the final 404 on the admin hostname. Test rejection without Access and without a vamp session separately.
