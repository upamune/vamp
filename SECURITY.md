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
  Never forward the normal gateway, dashboard or MCP port. Only the separate
  scoped inference listener is designed for a trusted reverse proxy
  on the same machine. Review the [deployment checklist](deploy/README.md)
  before considering external access. Edge TLS alone does not secure the host.
- Issue separate, short-lived service keys with minimal model and connection
  lists. Revoke a compromised key immediately and check usage. Enforce billing
  caps at the provider and protect stored credentials and tunnel configuration.
- The dashboard and its management API have no login. Other local processes
  can change routing and trigger paid requests. Browser origin checks do not
  authenticate a local caller.
- Use separate random tokens for inference and MCP. Give clients only their
  inference token. Disable MCP with `vamp serve --no-mcp` if unused.
- Keep the config directory private and keep `env` and `master.key` at mode
  0600. Protect database backups and store the key separately. If credentials
  might have leaked, revoke them with the provider and rotate local tokens.
- Use the signed package and verify the repository pin in the
  [installation guide](https://github.com/upamune/vamp#quick-start).
  The published website is a demonstration and should never receive a key.
