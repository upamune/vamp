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

In another terminal, run `vamp passkey add`. Open [the dashboard](http://localhost:8787/admin/), register your passkey and create an inference key under **API keys**. Give your agent that key and the base URL `http://127.0.0.1:8787/v1`.

> **Experimental.** The TLS and encryption implementations are unaudited. Keep listeners on loopback and back up `~/.config/vamp/master.key` securely.

## Dashboard development

The React dashboard uses TanStack Router, TanStack Query, Tailwind CSS and shadcn/ui with UI SDK Nova. From the repository root, run `mise install` and `mise run ci` to install locked dependencies, run checks and build both the dashboard and Storybook.

- `mise run storybook` opens a local design system at [localhost:6006](http://127.0.0.1:6006/). Use **Pages / Stress** to switch between demo, worst case, empty, one and 1,000 rows. The standalone canvas keeps the selection in its URL.
- `mise run dev` serves a [read-only demo](http://127.0.0.1:5173/admin/) with synthetic data. `mise run preview` serves the production build on port 4173 with the same mock API.
- `mise run build` writes production files to `build/assets/`. Only the gateway serves the authenticated dashboard. Storybook stays in `build/storybook/`.
- With the preview running, use `mise run interaction` to check reordering, rollback, model selection and mobile controls in Chrome. Writes are intercepted in the browser.
- To compare layout shifts, run `mise run preview` and `mise run layout-shift before` in separate terminals. Rebuild after changes and run `mise run layout-shift after`. The harness uses Chrome, Playwright FFmpeg, a cold cache and Slow 4G. Reports and recordings are in `out/layout-shift/`.

[Guide](docs/guide.md) · [Paseo and DeepSeek Harness](plugins/README.md) · [Deployment](deploy/README.md) · [Security](SECURITY.md) · [License and artwork](docs/guide.md#security-and-license)
