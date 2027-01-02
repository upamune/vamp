<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/identity/vamp-dark.svg">
    <img src="docs/brand/identity/vamp-light.svg" alt="vamp" width="240" align="middle">
  </picture>
  &nbsp;&nbsp;
  <img src="docs/brand/mascot/poses/001.png" alt="vamp courier mascot" width="96" align="middle">
</p>

**vamp** is a personal LLM gateway written in [Blood](https://github.com/anomalyco/blood). Point your coding agent at one local URL and switch between subscriptions and API keys without changing the agent’s configuration.

## Two subscriptions. One model pool.

Your agent asks for `deepseek`. When RouterPlus Pass hits its rate limit, vamp retries on Fireworks Nexus with the same DeepSeek V4.1 Flash model. If both plans run out, vamp stops. Paid fallback is off by default.

[![A bat keeps coding as vamp switches from RouterPlus Pass to Fireworks Nexus. The paid API key stays blocked.](docs/brand/model-pool.gif)](https://upamune.github.io/vamp/#routing)

[Set up this pool](docs/guide.md#deepseek-model-pool) · [Try the interactive demo](https://upamune.github.io/vamp/#routing)

## Quick start

On Linux x86_64 with glibc, install the signed release with [packslip](https://packslip.dev/docs/install/). This example uses a ChatGPT subscription.

```sh
packslip install github.com/upamune/vamp --pin ps1_byflrnh6ixtnvddhdptp5vos5m
vamp init
vamp login codex --device
vamp serve
```

In another terminal, run `vamp passkey add`. Open [the dashboard](http://localhost:8787/admin/), register your passkey and create an inference key under **API Keys**. Give your agent that key and the base URL `http://127.0.0.1:8787/v1`.

> **Experimental.** The TLS and encryption implementations are unaudited. Keep listeners on loopback and back up `~/.config/vamp/master.key` securely.

[Guide](docs/guide.md) · [Paseo and DeepSeek Harness](plugins/README.md) · [Deployment](deploy/README.md) · [Security](SECURITY.md) · [License and artwork](docs/guide.md#security-and-license)
