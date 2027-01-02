# Paseo and DeepSeek Harness

Choose **vamp** in Paseo to run DeepSeek Harness with the models allowed by a vamp key. Choose **DeepSeek Harness** for the native provider with its own credentials. Both use the [Paseo ACP adapter](https://paseo.sh/docs/plugins/providers) and run on the daemon host.

## Install

Use Paseo 0.23.3 or later and a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) CLI with the ACP profile. Tested with Node 24.24.0 and `@deepseek-ai/dsh@0.4.0-rc.2`. Check `dsh --profile acp --help` on the daemon host. If your normal CLI lacks ACP, install that version separately and override the provider command in Paseo with the absolute Node path, the path to `dsh/lib/bin.js`, `--profile` and `acp`.

Enable plugins on the intended host. Plugins run with the daemon user's permissions. From this directory run

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin install "$PWD/vamp"
paseo plugin install "$PWD/deepseek-harness"
```

## Connect vamp

Create a separate [inference key](../docs/guide.md#service-api-keys). Save just the key in `~/.config/vamp/paseo.key` on the daemon host with mode 0600. Use a restricted key for untrusted workspaces. The child process receives the key through its environment.

Set `VAMP_BASE_URL` for the vamp provider in Paseo to your inference origin. It defaults to `http://127.0.0.1:8787` and accepts HTTPS or loopback HTTP, with or without `/v1`. The host must accept bearer authentication on both `/v1/models` and `/v1/chat/completions`. An interactive Access login will block discovery. You can override the key file with `VAMP_API_KEY_FILE` or supply `VAMP_API_KEY` directly.

Run `paseo plugin reload vamp` and `paseo provider models vamp` after setup or changes to credentials or routing. The first allowed model is the default. Discovery makes one authenticated catalog request per connection. The adapter uses a 65,536-token context estimate and a 16,384-token output limit. Confirm that your model supports these settings. Harness may persist session history on the daemon host.

## Use Harness without Paseo

The optional Cordis patch adds a vamp route to the local web or headless profile. Set `VAMP_API_KEY` from your secret manager. The default model is the `deepseek` alias. Restricted keys require a canonical ID. For example, from the repository root run

```sh
VAMP_MODEL=routerplus/deepseek-v4.1-flash-1214 \
  dsh --profile web --patch "$PWD/plugins/deepseek-harness/vamp.patch.yml"
```

The overlay uses the local gateway on port 8787. For a remote inference host, change `baseURL` in a private copy. Keep the API key out of YAML. Other Harness routes and web tools retain their own settings.
