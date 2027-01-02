# vamp

Run DeepSeek Harness through a personal vamp gateway. The plugin lists models permitted by your inference key and sends prompts and tool results via Chat Completions. The first listed model is the default.

Requires Paseo 0.23.3 or later and an ACP-capable dsh CLI. The gateway defaults to loopback port 8787. Set VAMP_BASE_URL for a remote HTTPS inference origin. Provide an issued key through a private ~/.config/vamp/paseo.key file or VAMP_API_KEY. The Harness process receives that key and can access the workspace and persist sessions.
