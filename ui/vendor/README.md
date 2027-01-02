# Dashboard assets

- Basecoat CSS 1.5.3, Vega, MIT. The precompiled stylesheet is unchanged from
  `dist/basecoat.cdn.min.css` in [basecoat-css](https://registry.npmjs.org/basecoat-css/-/basecoat-css-1.5.3.tgz).
  Archive integrity `sha512-m0rKzIptsmVa5DN3YTNSZJPGKLhxXfuVYRUiZ03sW7NXsUKNaqXxeFxuQLaxFmzRX1wszfv1VKkrRx+1U6OKgQ==`.
  No Basecoat JavaScript, external requests or Node build step.
- Brand SVGs in `../icons` are from [Lobe Icons](https://github.com/lobehub/lobe-icons),
  package `@lobehub/icons-static-svg@1.107.0`, MIT. Color variants omit the
  `-color` filename suffix here. RouterPlus uses its [site icon](https://app.routerplus.com/favicon.svg)
  separately. Trademarks belong to their owners. The nav-* symbols are vamp originals.
- Copy both license files into the binary distribution. When updating, check the
  published integrity, review SVGs for active content and external references,
  and check the local asset allowlist in src/mcp/ui.blood.
