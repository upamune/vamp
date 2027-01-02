# Deploying vamp

## Encrypted credentials for the user service

The optional [drop-in](vamp-credentials.conf) uses [systemd Credentials](https://systemd.io/CREDENTIALS/). Each startup supplies the vault key and admin key as private runtime files. Restarts and normal CLI calls require no password. The database format stays the same.

Use a user manager with `systemd-creds encrypt --user` (tested with systemd 259). This procedure assumes the default `vamp.service`, default database, and unmodified files created by `vamp init`. Confirm neither key is overridden in the environment. Move unrelated settings out of `env` first. The drop-in clears the unit's environment file list. Run from the checkout or extracted release as the service user.

1. Save an encrypted recovery copy of `master.key` and `env` off the host, separately from database backups. Verify you can restore it. Host-bound credentials alone cannot recover a lost host. Stop the foreground gateway if it is running.
2. Use the existing keys to create the two encrypted credentials. This checks both round trips before activating the directory, and refuses to overwrite an existing setup.

```sh
(
  set -eu
  umask 077
  dir="$HOME/.config/vamp"
  test ! -e "$dir/credentials"
  test -z "${VAMP_MASTER_KEY-}${VAMP_PROXY_MASTER_KEY-}${VAMP_CREDENTIALS_DIR-}"
  stage=$(mktemp -d "$dir/.staging.XXXXXXXX")
  for name in master.key proxy.env; do
    source="$dir/master.key"
    if [ "$name" = proxy.env ]; then source="$dir/env"; fi
    systemd-creds encrypt --user --with-key=host --name="$name" "$source" "$stage/$name.cred"
    systemd-creds decrypt --user --name="$name" "$stage/$name.cred" - | cmp - "$source"
  done
  install -Dm644 deploy/vamp-credentials.conf "$HOME/.config/systemd/user/vamp.service.d/credentials.conf"
  mv -T "$stage" "$dir/credentials"
  systemctl --user daemon-reload
  systemctl --user restart vamp.service
)
```

3. Check `vamp status` and `vamp status --live`. Both must succeed. Verify the recovery copy before removing the original plaintext `master.key` and `env` from the host. Review old staging directories, snapshots and backups for additional copies. The systemd setup does not remove them.

The encrypted blobs are scoped to the user and host. A copy of the configuration directory alone no longer contains the decryption key after the plaintext files are removed. The host secret can travel with a full disk image. The same user and root can still access runtime secrets.

**Recovery.** Stop the service. Restore the original keys at mode `0600` from the separate recovery copy. Move the drop-in and the entire `credentials` directory aside, reload the user manager, and restart the service. Re-encrypt on the new host. Generating a new vault key does not recover old provider credentials.

**CLI behavior.** The private `~/.config/vamp/credentials/` directory (mode `0700`) selects the running user unit for the default database. Keep it in place even if a credential is missing. When the unit is stopped, commands that need these keys fail. Start the unit with `systemctl --user start vamp`. In managed mode `vamp init` only validates the supplied files and prepares the database.

**Other launchers.** Set `VAMP_CREDENTIALS_DIR` to an absolute private runtime directory containing `master.key` and `proxy.env` (the literal `VAMP_PROXY_MASTER_KEY=sk-…` assignment). The inference-only listener requires just `master.key`. Use regular owner-only files. This setting also applies to explicit database paths. Both secret environment variables are ignored, and `--key-file` is rejected. With no managed source configured, the existing file and environment behavior remains available.

## Scoped inference with Cloudflare Tunnel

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
- `GET /models` and `GET /v1/models` list allowed catalog IDs. A listing does not guarantee a route is currently available.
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

## Optional dashboard under `/admin`

Keep the admin rule out of your tunnel unless you need the dashboard remotely. First create a [self-hosted Access application](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) for the dashboard hostname with path `admin` (no trailing slash) with an explicit Allow policy for the owner. Do not add a bypass. Configure HTTPS only, disable caching and replace the example hostname, team slug and application audience in the [tunnel configuration](cloudflared.yml). The connector must [verify the Access token](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/origin-parameters/#access) before proxying. Keep the Host override and the final 404. Set `VAMP_UI_ORIGIN=https://admin.example.com` to the exact public origin on the gateway. This rule excludes MCP and inference.

For a shared hostname, use the same hostname in all enabled rules. Start one gateway with `vamp serve --with-inference` to share the database safely between the dashboard on 8787 and the inference listener on 8788. Keep Access on `/admin` and its descendants only. Set the origin to the scheme and hostname without a path. The inference routes require a scoped vamp key.

Verify that `/admin`, `/admin/`, `/admin/device`, `/admin/assets/vamp.css` and `/admin/api/ui/overview` select the Access-protected rule. Test rejection without Access and without a vamp session separately. The root, old dashboard paths, `/mcp` and `/healthz` must hit the final 404. Check that the inference hostname returns 401 for requests without a key, including `POST /v1/responses`.

## Optional terminal pairing

The exact `/cli` rule uses the dashboard hostname and its own Host override, `vamp-cli.invalid`. Remove this rule unless you need remote terminals. Keep `/admin/device` behind Access and passkey sign-in. The CLI uses JSON POST without cookies. Do not route a wildcard to the management listener or bypass Access on any dashboard path.

Only pairing initiation is anonymous. Rate limit POST requests at the edge, allowing for a poll every 2.5 seconds per waiting terminal. Check that a POST with `{"action":"list"}` and no token returns 401, that `/cli/` is 404, and that `/admin/device` first requires Access. Pairing expires after five minutes. Review and revoke terminals in **Devices**. Each terminal can add accounts that can receive real traffic, including traffic from unrestricted inference keys.
