import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";

// Keep the preview build compatible with is_hashed_asset in src/mcp/ui.blood.
for (const name of await readdir(new URL("../../build/assets/", import.meta.url))) {
  if (!/\.(js|css)$/.test(name) || name === "passkey.js" || name === "login.css") continue;
  assert.match(name, /^[a-zA-Z0-9_-]+-[a-zA-Z0-9_-]{8}\.(js|css)$/);
  assert(name.length >= 14 && name.length <= 512);
}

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
    routes: overview.connections.map((c) => ({ connection_id: c.id })),
    excluded: [],
    primary: null,
    paid_allowed: false,
  }));
  await page.route("**/admin/api/ui/*", async (route) => {
    const req = route.request(),
      action = new URL(req.url()).pathname.split("/").pop();
    if (action === "get_usage") return route.continue();
    if (action === "overview") return route.fulfill({ json: overview });
    if (action === "get_routing_graph") return route.fulfill({ json: { models: graph } });
    const body = req.postDataJSON();
    writes.push({ action, body });
    if (fail) return route.fulfill({ status: 409, json: { error: "Order was not saved" } });
    if (action === "save_path") overview.paths = [body];
    if (action === "clear_path") overview.paths = [];
    if (action === "discover") return route.fulfill({ json: ["claude", "codex"] });
    if (action === "create_key") return route.fulfill({ json: { key: "dummy" } });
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
  const press = (key) => page.keyboard.press(key);
  const jump = page.getByLabel("Go to", { exact: true });
  const go = async (key, title) => {
    await press("g");
    await jump.waitFor();
    await press(key);
    await page.getByRole("heading", { level: 1, name: title, exact: true }).waitFor();
    await jump.waitFor({ state: "hidden" });
  };
  const search = select("Search connections");
  const commands = page.getByRole("combobox", { name: "Search commands" });
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await page.goto(base);
  await button("Shortcuts").waitFor();
  assert.equal(await page.locator("aside nav kbd").count(), 12);
  await press("g");
  await jump.waitFor();
  await press("Escape");
  await jump.waitFor({ state: "hidden" });
  await press("g");
  await jump.waitFor();
  await jump.waitFor({ state: "hidden" });
  await press("Shift+Slash");
  await help.waitFor();
  await help.getByRole("checkbox").uncheck();
  await press("Escape");
  await page.reload();
  await button("Shortcuts").waitFor();
  assert.equal(await page.locator("aside nav kbd").count(), 0);
  await press("g");
  await press("a");
  assert.equal(await jump.count(), 0);
  await press("ControlOrMeta+k");
  await commands.fill("keyboard shortcuts");
  await press("Enter");
  await help.getByRole("checkbox").check();
  await press("Escape");
  await go("c", "Connections");
  await search.waitFor();
  await press("/");
  await page.keyboard.type("gns?");
  assert.equal(await search.inputValue(), "gns?");
  await search.clear();
  await press("Escape");
  await press("ControlOrMeta+k");
  await commands.waitFor();
  const top = (await commands.boundingBox()).y;
  await press("ArrowDown");
  await page.getByRole("option", { name: "Add custom URL", selected: true }).waitFor();
  await commands.fill("nosuchcommand");
  await page.getByText("No commands found.").waitFor();
  assert.equal((await commands.boundingBox()).y, top);
  await commands.fill("ga");
  await page.getByRole("option", { name: "Aliases", selected: true }).waitFor();
  await commands.evaluate((el) =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        key: "Enter",
        isComposing: true,
      }),
    ),
  );
  assert(await commands.isVisible());
  await press("Enter");
  await button("New alias").waitFor();
  await press("n");
  await page.getByPlaceholder("e.g. fast").waitFor();
  await button("Cancel").focus();
  await press("g");
  await press("c");
  await button("Cancel").click();
  await go("k", "API keys");
  await button("New key").waitFor();
  await page.evaluate(() =>
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        key: "n",
        code: "KeyN",
        isComposing: true,
      }),
    ),
  );
  assert.equal(await page.getByRole("dialog").count(), 0);
  await press("n");
  await page.getByRole("dialog").waitFor();
  await button("Cancel").focus();
  await press("g");
  await press("c");
  await press("ControlOrMeta+k");
  assert.equal(await commands.count(), 0);
  await press("Escape");
  await button("New key").waitFor();
  await go("d", "Devices");
  const code = page.getByPlaceholder("XXXX-XXXX");
  await code.waitFor();
  await press("p");
  assert(await code.evaluate((el) => el === document.activeElement));
  await code.blur();
  await go("u", "Usage");
  await go("o", "Overview");
  await go("c", "Connections");
  await search.waitFor();
  await button("Actions for routerplus").click();
  await page.getByRole("menu").waitFor();
  await press("g");
  assert.equal(await jump.count(), 0);
  await press("Escape");
  await page.getByRole("menu").waitFor({ state: "detached" });
  await press("s");
  await button("Close subscription").click();
  await press("n");
  await button("Cancel").click();
  const refreshed = page.waitForResponse(base + "api/ui/overview");
  await press("r");
  await refreshed;
  console.log(
    "Shortcut hints, preferences, command search, navigation, actions and input guards OK",
  );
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
  await press("g");
  assert.equal(await jump.count(), 0);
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
  await page.goto(base + "#/aliases");
  await button("New alias").click();
  await page.getByPlaceholder("e.g. fast").fill("fast");
  for (const [n, id] of [
    [1, "routerplus"],
    [2, "fireworks"],
  ]) {
    if (n === 2) await button("Add target").click();
    await select("Connection for target " + n).click();
    await option(id).click();
    await select("Model for target " + n).click();
    await page.getByPlaceholder("Search models").fill("long-model");
    await option(model).click();
  }
  await handle("target 1").focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(200);
  await page.keyboard.press("Space");
  await button("Create").click();
  await button("Edit").waitFor();
  assert.deepEqual(writes.at(-1), {
    action: "save_path",
    body: {
      model: "fast",
      targets: [
        { connection: "fireworks", model },
        { connection: "routerplus", model },
      ],
    },
  });
  await page.setViewportSize({ width: 320, height: 780 });
  await checkWidth();
  await button("Edit").click();
  await select("Model for target 1").click();
  await page.getByPlaceholder("Search models").waitFor();
  await checkWidth();
  await page.keyboard.press("Escape");
  await button("Cancel").click();
  console.log("Alias model search, target order and persistence OK");
  await page.goto(base + "#/connections");
  await button("Subscription").click();
  await button("Scan gateway").click();
  await page.getByText("Claude Code", { exact: true }).waitFor();
  assert.equal(await button("Import").count(), 2);
  await checkWidth();
  await button("Sign in").click();
  await button("Start sign-in").waitFor();
  await checkWidth();
  const key = {
    id: "demo-key",
    policy: {},
    revoked: false,
    expires_ms: 0,
    all_models: true,
    requests: 0,
    denied: 0,
    micros: 0,
  };
  overview.keys = [key, { ...key, id: "old-key", revoked: true }];
  await page.goto(base + "#/keys");
  await page.reload();
  await button("New key").waitFor();
  assert.equal(await page.getByText("old-key").count(), 0);
  await page.getByLabel(/Show revoked/).check();
  await page.getByText("old-key").waitFor();
  assert.equal(await button("Rotate").count(), 0);
  await menu("demo-key", "Rotate");
  await button("Cancel").click();
  await button("New key").click();
  await page.getByRole("dialog").waitFor();
  await select("Name").fill("demo");
  await page.getByText("30 days", { exact: true }).click();
  await checkWidth();
  await button("Create key").click();
  await button("Done").waitFor();
  assert.deepEqual(writes.at(-1), {
    action: "create_key",
    body: { id: "demo", days: 30, scope: "all" },
  });
  await press("g");
  await press("c");
  await button("Done").click();
  await button("Open navigation").click();
  await button("Commands").click();
  await commands.fill("usage");
  await checkWidth();
  await page.getByRole("option", { name: "Usage", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Usage" }).waitFor();
  console.log("Subscription discovery, revoked filter, menu and full key dialog OK");
  await page.goto(base + "device?user_code=ABCD-2345");
  await page.getByPlaceholder("XXXX-XXXX").waitFor();
  assert.equal(await page.getByPlaceholder("XXXX-XXXX").inputValue(), "ABCD-2345");
  assert.equal(new URL(page.url()).search, "");
  assert.equal(
    writes.some((w) => w.action.endsWith("_device")),
    false,
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(await page.evaluate(() => window.policyViolations), []);
  console.log("Narrow layout and escape OK");
} finally {
  await browser.close();
}
