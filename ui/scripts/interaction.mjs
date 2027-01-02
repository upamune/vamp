import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const base = "http://127.0.0.1:4173/admin/";
const sample = await (await fetch(base + "api/ui/overview", { redirect: "error" })).json();
assert.equal(sample.at_ms, Date.UTC(2025, 0, 15, 12), "Start the local demo with mise run preview");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1740, height: 910 } });
  page.setDefaultTimeout(5000);
  // Run the production bundle under the same policy as the Blood gateway.
  await page.route(base, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
      },
    });
  });
  await page.addInitScript(() => {
    window.policyViolations = [];
    document.addEventListener("securitypolicyviolation", (event) =>
      window.policyViolations.push(event.violatedDirective),
    );
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let overview = structuredClone(sample);
  const writes = [];
  let fail = false;
  const model = "demo/long-model-".repeat(7);
  const graph = Array.from({ length: 1000 }, (_, i) => ({
    model: i === 999 ? model : "demo/model-" + i,
    efforts: ["low", "high"],
    routes: [],
    excluded: [],
    primary: null,
    paid_allowed: false,
  }));
  await page.route("**/admin/api/ui/*", async (route) => {
    const req = route.request(),
      action = new URL(req.url()).pathname.split("/").pop();
    if (action === "overview") return route.fulfill({ json: overview });
    if (action === "get_routing_graph") return route.fulfill({ json: { models: graph } });
    const body = req.postDataJSON();
    writes.push({ action, body });
    if (fail) return route.fulfill({ status: 409, json: { error: "Order was not saved" } });
    if (action === "set_priority") {
      const rows = overview.connections;
      const [row] = rows.splice(
        rows.findIndex((c) => c.id === body.id),
        1,
      );
      rows.splice(body.priority, 0, row);
      rows.forEach((c, i) => (c.priority = i));
    }
    return route.fulfill({ json: { ok: true } });
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const handle = (id) => button("Reorder " + id);
  const menu = async (id, item) => {
    await button("Actions for " + id).click();
    await page.getByRole("menuitem", { name: item, exact: true }).click();
  };
  const select = (name) => page.getByLabel(name, { exact: true });
  const option = (name) => page.getByRole("option", { name, exact: true });
  const checkWidth = async () =>
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await page.goto(base + "#/connections");
  await handle("routerplus").waitFor();
  assert.equal((await page.locator("aside").boundingBox()).x, 0);
  assert.equal(
    await page.locator("link[rel=icon]").getAttribute("href"),
    "/admin/assets/favicon.svg",
  );
  assert.equal(await button("Remove").count(), 0);
  await menu("routerplus", "Limits");
  await button("Save limits").waitFor();
  await button("Cancel").click();
  const drag = async (from, to) => {
    const a = await handle(from).boundingBox(),
      b = await handle(to).boundingBox();
    await page.mouse.move(a.x + 10, a.y + 15);
    await page.mouse.down();
    await page.mouse.move(a.x + 10, a.y + 25);
    await page.mouse.move(b.x + 10, b.y + 18, { steps: 12 });
    await page.mouse.up();
  };
  await drag("routerplus", "codex");
  const first = page.locator('button[aria-label^="Reorder "]').first();
  const waitForFirst = async (name) =>
    page.waitForFunction(
      (id) =>
        document.querySelector('button[aria-label^="Reorder "]')?.ariaLabel === "Reorder " + id &&
        !document.querySelector('button[aria-label^="Reorder "]')?.disabled,
      name,
    );
  await waitForFirst("fireworks");
  assert.deepEqual(writes, [{ action: "set_priority", body: { id: "routerplus", priority: 2 } }]);
  await first.focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(80);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(160);
  await page.keyboard.press("Space");
  await waitForFirst("codex");
  assert.deepEqual(writes.at(-1), {
    action: "set_priority",
    body: { id: "fireworks", priority: 1 },
  });
  await select("Search connections").fill("codex");
  assert(await handle("codex").isDisabled());
  await select("Search connections").fill("");
  fail = true;
  await drag("codex", "routerplus");
  await page.getByText("Order was not saved").waitFor();
  await waitForFirst("codex");
  fail = false;
  await menu("routerplus", "Move to position");
  await page.getByRole("spinbutton").fill("1");
  await button("Move").click();
  await waitForFirst("routerplus");
  assert.equal(writes.length, 4);
  console.log("Pointer, keyboard, filtered list, rollback and position OK");
  await button("Custom URL").click();
  await select("Protocol").click();
  await option("google-genai").click();
  assert.equal(await button("Custom URL").count(), 1);
  await button("Cancel").click();
  await button("Use credential").click();
  await select("Protocol").click();
  await option("anthropic-messages").click();
  assert.equal(
    await page.locator("main form").evaluate((f) => new FormData(f).get("protocol")),
    "anthropic-messages",
  );
  await page.goto(base + "#/models");
  await button("Add model").click();
  await select("Model").click();
  await page.getByPlaceholder("Search models").fill("long-model");
  await option(model).click();
  await select("Effort").click();
  await option("high").click();
  assert(await button("Add model").isVisible());
  assert.equal(writes.length, 4);
  await button("Save").click();
  await button("Add model").waitFor();
  await button("Edit default").click();
  await select("Model").click();
  await page.getByPlaceholder("Search models").fill("long-model");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await button("Save").click();
  await button("Edit default").click();
  assert.deepEqual(writes.slice(4), [
    { action: "change_top", body: { action: "pin", model, effort: "high" } },
    { action: "set_feature", body: { alias: "default", target_model: model, effort: "auto" } },
  ]);
  await button("Cancel").click();
  await checkWidth();
  console.log("Custom URL, FormData, model search, feature and pin payloads OK");
  overview.aliases = [{ alias: "default", target_model: model }];
  await page.setViewportSize({ width: 320, height: 780 });
  assert.deepEqual(await page.evaluate(() => window.policyViolations), []);
  await page.reload();
  await button("Edit default").click();
  await checkWidth();
  const ys = await Promise.all(
    ["Save", "Cancel", "Clear"].map(async (name) => (await button(name).boundingBox()).y),
  );
  assert(Math.max(...ys) - Math.min(...ys) < 3, "Misaligned actions");
  await select("Model").click();
  await page.getByPlaceholder("Search models").waitFor();
  await checkWidth();
  await page.keyboard.press("Escape");
  await button("Cancel").click();
  assert.deepEqual(errors, []);
  assert.deepEqual(await page.evaluate(() => window.policyViolations), []);
  console.log("Narrow layout and escape OK");
} finally {
  await browser.close();
}
