import { chromium } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const label = process.argv[2];
if (!["before", "after"].includes(label)) throw Error("Choose before or after");
const dir = fileURLToPath(new URL("../../out/layout-shift/" + label + "/", import.meta.url));
await mkdir(dir, { recursive: true });
const base = "http://127.0.0.1:4173/admin/";
const probe = await fetch(base + "api/ui/overview", { redirect: "error" });
if ((await probe.json()).at_ms !== Date.UTC(2025, 0, 15, 12))
  throw Error("Run mise run preview with the sample fixtures");
const routes = [
  "overview",
  "usage",
  "models",
  "routing",
  "connections",
  "keys",
  "subscriptions",
  "devices",
];
const browser = await chromium.launch({ channel: "chrome" });
const jobs = routes.flatMap((route) => [390, 1440].map((width) => ({ route, width })));
const reports = [];
function observe() {
  window.__shifts = [];
  window.__phase = "load";
  const path = (node) => {
    const names = [];
    for (
      let el = node?.nodeType === 1 ? node : node?.parentElement;
      el && names.length < 3;
      el = el.parentElement
    ) {
      const test = el.dataset.testid;
      names.unshift(
        el.localName +
          (el.id ? "#" + el.id : "") +
          [...el.classList]
            .slice(0, 3)
            .map((x) => "." + x)
            .join("") +
          (test ? "[data-testid=" + test + "]" : ""),
      );
    }
    return names.join(" > ");
  };
  const rect = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const sources = (e.sources ?? []).map((s) => {
        const r = s.currentRect;
        if (r.width && r.height) {
          const flash = document.createElement("div");
          flash.style.cssText =
            "position:fixed;pointer-events:none;z-index:99999;outline:3px solid red;left:" +
            r.x +
            "px;top:" +
            r.y +
            "px;width:" +
            r.width +
            "px;height:" +
            r.height +
            "px";
          document.body.append(flash);
          flash.animate([{ opacity: 1 }, { opacity: 0 }], 950).onfinish = () => flash.remove();
        }
        return {
          node: path(s.node),
          interactive: !!(s.node?.closest ? s.node : s.node?.parentElement)?.closest(
            "a,button,input,select,textarea,[role=button],[role=tab]",
          ),
          from: rect(s.previousRect),
          to: rect(s.currentRect),
        };
      });
      window.__shifts.push({
        phase: window.__phase,
        t: e.startTime,
        value: e.value,
        afterInput: e.hadRecentInput,
        sources,
      });
    }
  }).observe({ type: "layout-shift", buffered: true });
}
function cls(rows) {
  let first = -Infinity,
    last = -Infinity,
    sum = 0,
    max = 0;
  for (const e of rows.filter((x) => !x.afterInput)) {
    if (e.t - last >= 1000 || e.t - first > 5000) {
      first = e.t;
      sum = 0;
    }
    last = e.t;
    sum += e.value;
    max = Math.max(max, sum);
  }
  return max.toFixed(5);
}
async function flow(p, route) {
  const click = (name) => p.getByRole("button", { name, exact: true }).first().click();
  switch (route) {
    case "overview":
      await click("Show details");
      await click("Hide details");
      await click("Refresh data");
      break;
    case "usage":
      await click("Today");
      await p.getByLabel("Group by").click();
      await p.getByRole("option", { name: "Model", exact: true }).click();
      break;
    case "models":
      await click("Add model");
      await p.getByLabel("Model", { exact: true }).click();
      await p.getByPlaceholder("Search models").fill("missing");
      await p.keyboard.press("Escape");
      await click("Cancel");
      break;
    case "routing":
      await p.getByPlaceholder("Search models").fill("missing");
      break;
    case "connections":
      await click("Custom URL");
      await click("Cancel");
      await p
        .getByRole("button", { name: /^Actions for / })
        .first()
        .click();
      await p.getByRole("menuitem", { name: "Limits" }).click();
      break;
    case "keys":
      await click("New key");
      await p.getByLabel("All models").check();
      await p.getByLabel("Restricted").check();
      break;
    case "subscriptions":
      await click("Scan");
      break;
    case "devices":
      await p.getByPlaceholder("XXXX-XXXX").fill("invalid");
      await click("Review");
      break;
  }
}
async function run({ route, width }) {
  const mobile = width === 390,
    size = { width, height: mobile ? 844 : 900 };
  const ctx = await browser.newContext({
    viewport: size,
    isMobile: mobile,
    hasTouch: mobile,
    recordVideo: { dir, size },
  });
  const p = await ctx.newPage();
  const name = route + "-" + width;
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.name));
  p.setDefaultTimeout(6000);
  try {
    await p.addInitScript(observe);
    const c = await ctx.newCDPSession(p);
    await c.send("Network.enable");
    await c.send("Network.setCacheDisabled", { cacheDisabled: true });
    await c.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 562.5,
      downloadThroughput: 180000,
      uploadThroughput: 84375,
    });
    if (mobile) await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const settle = async () => {
      await p.waitForLoadState("networkidle", { timeout: 20000 });
      await p.waitForTimeout(3000);
    };
    await p.goto(base + "#/" + (route === "overview" ? "" : route), {
      waitUntil: "load",
      timeout: 35000,
    });
    await p.waitForSelector("main:not(:has([aria-busy=true]))", { timeout: 20000 });
    await settle();
    await p.evaluate(() => {
      window.__phase = "flow";
    });
    try {
      await flow(p, route);
    } catch (e) {
      errors.push(e.message.split("\n")[0]);
    }
    await settle();
    const rows = await p.evaluate(() => window.__shifts);
    const load = cls(rows.filter((x) => x.phase === "load")),
      interaction = cls(rows.filter((x) => x.phase === "flow"));
    const summary = [
      name,
      load,
      interaction,
      rows.length,
      rows.filter((e) => e.sources.some((s) => s.interactive)).length,
      rows.filter((e) => e.afterInput).length,
      errors.join(","),
    ].join(" | ");
    console.log(summary);
    reports.push({ summary, name, rows, errors });
  } finally {
    await ctx.close();
    await p.video().saveAs(dir + name + ".webm");
    await p.video().delete();
  }
}
try {
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (jobs.length) await run(jobs.shift());
    }),
  );
} finally {
  await browser.close();
}
reports.sort((a, b) => a.name.localeCompare(b.name));
await writeFile(dir + "report.json", JSON.stringify(reports, null, 2));
const lines = [
  "# " + label,
  "",
  "Page | Load CLS | Flow CLS | Shifts | Interactive | Recent input | Errors",
  "---|---|---|---|---|---|---",
  ...reports.map((r) => r.summary),
];
for (const r of reports) {
  lines.push("", "## " + r.name, "");
  for (const x of r.rows) {
    lines.push(
      "- " +
        x.phase +
        " " +
        Math.round(x.t) +
        "ms, " +
        x.value.toFixed(6) +
        (x.afterInput ? " (recent input)" : ""),
    );
    for (const s of x.sources)
      lines.push(
        "  - `" +
          s.node +
          "` " +
          s.from.join(",") +
          " → " +
          s.to.join(",") +
          (s.interactive ? " (interactive)" : ""),
      );
  }
}
await writeFile(dir + "report.md", lines.join("\n") + "\n");
if (reports.some((r) => r.errors.length)) process.exitCode = 1;
