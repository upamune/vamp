# DeepSeek Harness

Adds the official DeepSeek Harness agent to Paseo. The daemon starts `dsh --profile acp` and uses the agent's native models and reasoning options. Configure authentication in the Harness environment. Prompts and tool results go to the selected provider. The agent can access the workspace and persist sessions on the daemon host.

Requires Paseo 0.23.3 or later and an ACP-capable Harness CLI. The optional vamp overlay for web and headless sessions is separate from the native Paseo provider.
