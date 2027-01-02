# Security review for v0.1.1

> This historical review covers v0.1.1. See [the current security guide](../SECURITY.md) for passkeys, administrative access and inference keys.

Reviewed on 2026-12-31 against the Linux AMD64 gateway with Blood 0.0.28.
The review covers operating assumptions, existing safeguards and their
regression tests. All test identities and upstreams are fixtures.

| Boundary | Check and evidence | Remaining exposure |
| --- | --- | --- |
| Listener | [Server tests](../src/proxy/server_tests.blood) restrict binding to loopback. The [service](../deploy/vamp.service) explicitly selects 127.0.0.1. | Every process with local network access must be trusted. Do not use port forwarding. |
| Dashboard | [UI tests](../src/mcp/ui_tests.blood) cover local Host and Origin checks, same-origin JSON writes, the custom header and rejection of credential values. [UI responses](../src/mcp/ui.blood) disable caching and framing. | The UI intentionally has no user login. Local callers can manage connections, change spending policies and trigger paid checks. |
| Inference and MCP | [Vault tests](../src/store/vault_tests.blood) require distinct tokens. [End-to-end tests](../src/e2e/control_plane_tests.blood) exercise separation at the HTTP boundary. | Grant the admin token only to trusted tools. Disable MCP when unused. |
| Storage | [Key tests](../src/store/vault_tests.blood) check file permissions and missing-key handling. [Credential tests](../src/store/credentials_tests.blood) bind credentials to their registered origin. [End-to-end tests](../src/e2e/control_plane_tests.blood) check dummy markers against the database, WAL, audit output and tool responses. | Metadata such as model IDs, timestamps and usage remains on disk. Keep the database and key private. |
| Spending | [Router tests](../src/core/router_tests.blood) and [failover tests](../src/e2e/failover_tests.blood) exercise paid fallback denial and stopping retries after streaming starts. | Finite models cover only their declared state spaces. Provider-side billing and quota semantics are outside the model. |
| Distribution | [PR checks](../.github/workflows/quality.yml) run with read-only repository access. [Release jobs](../.github/workflows/release.yml) separate packaging, signing and publication. | Verify the repository pin before installation. GitHub Pages publishes a static site with sample data only. |

The review did not exercise live providers, inspect user credentials or
independently audit TLS or cryptography. Continue to restrict deployment
to a single trusted user. See [SECURITY.md](../SECURITY.md) for reporting.
