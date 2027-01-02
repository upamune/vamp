# vamp

Run DeepSeek Harness through a personal vamp gateway. The plugin lists models permitted by your inference key and sends prompts and tool results via Chat Completions. The first listed model is the default.

Requires Paseo 0.23.3 or later and an ACP-capable dsh CLI. Set `VAMP_API_KEY` to your vamp inference key in the Paseo provider environment. The gateway defaults to loopback port 8787. Set `VAMP_BASE_URL` for a remote HTTPS inference origin. The Harness process receives the key and can access the workspace and persist sessions.
