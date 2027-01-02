# Security policy

[Report a vulnerability privately](https://github.com/upamune/vamp/security/advisories/new).
Include the release or commit, your OS, the affected component, and a minimal
reproduction using mock upstreams and dummy credentials. Do not post secrets,
conversation text, database files, OAuth codes, logs, or live account details.
Please keep security reports out of public issues and pull requests.

## Scope

vamp is experimental. Fixes target main and the next release. Older releases
do not receive separate patches. The pure Blood TLS and cryptography
implementations have not been independently audited.

## Operating boundaries

- Run on a trusted, single-user Linux machine. Keep all listeners on loopback.
  Never forward the whole dashboard port. Keep MCP private. Review the [deployment checklist](deploy/README.md)
  before considering external access. Edge TLS alone does not secure the host.
- Issue separate, short-lived service keys with minimal model and connection
  lists. Revoke a compromised key immediately and check usage. Enforce billing
  caps at the provider and protect stored credentials and tunnel configuration.
- Register dashboard passkeys on `localhost` or the configured HTTPS origin. Protect CLI enrollment codes and revoke a lost credential with `vamp passkey revoke`. Require Cloudflare Access before enabling the remote dashboard rule.
- Keep `VAMP_PROXY_MASTER_KEY` private. Use separate issued inference keys per client. Disable MCP with `vamp serve --no-mcp` if unused.
- On Linux, use [encrypted systemd credentials](deploy/README.md#encrypted-credentials-for-the-user-service)
  to separate stored credentials from the host key. Keep a separate recovery
  copy of the vault key. A full disk copy that includes the host key, root,
  or processes running as the service user can still expose credentials.
- Keep the config directory private and keep `env` and `master.key` at mode
  0600. Protect database backups and store the key separately. If credentials
  might have leaked, revoke them with the provider and rotate affected keys.
- Use the signed package and verify the repository pin in the
  [installation guide](https://github.com/upamune/vamp#quick-start).
  The published website is a demonstration and should never receive a key.
