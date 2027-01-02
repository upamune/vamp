# Dashboard assets

- Vite writes bundled dependency notices to `build/assets/THIRD-PARTY.md`.
- Brand SVGs in `../icons` are from [Lobe Icons](https://github.com/lobehub/lobe-icons),
  package `@lobehub/icons-static-svg@1.107.0`, MIT. Color variants omit the
  `-color` filename suffix here. RouterPlus uses its [site icon](https://app.routerplus.com/favicon.svg)
  separately. Trademarks belong to their owners.
- Copy the Lobe license and bundled notices into the binary distribution. When updating, check the
  published integrity, review SVGs for active content and external references,
  and check the local asset allowlist in src/mcp/ui.blood.
