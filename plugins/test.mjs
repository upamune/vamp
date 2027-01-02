import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROVIDER_CAPABILITIES, PROVIDER_PROTOCOL_VERSION } from "@getpaseo/plugin/server/provider";
import register from "./vamp/index.server.ts";
import { gatewayURL, inferenceKey, listModels } from "./vamp/server/gateway.ts";

const key = "vamp_sk_" + "x".repeat(43);
test("URL and key boundaries", () => {
  assert.equal(gatewayURL("https://gateway.example/v1/"), "https://gateway.example/v1");
  for (const url of ["http://gateway.example", "https://a@b", "https://b/?key=x", "https://b/admin"]) {
    assert.throws(() => gatewayURL(url));
  }
  assert.equal(inferenceKey({ VAMP_API_KEY: key }), key);
  assert.throws(() => inferenceKey({ VAMP_API_KEY: "sk-master" }), /Invalid VAMP_API_KEY/);
});

test("vamp requires the provider environment key before connecting", async () => {
  let provider;
  register({ registerProvider(p) { provider = p; } });
  for (const env of [{}, { VAMP_API_KEY: "" }]) {
    const launch = { env };
    const status = await provider.status({ launch });
    assert.equal(status.available, false);
    assert.match(status.diagnostic, /Set VAMP_API_KEY in Paseo/);
    await assert.rejects(provider.connect({ launch }), /Set VAMP_API_KEY in Paseo/);
  }
  assert.deepEqual(await provider.status({ launch: { env: { VAMP_API_KEY: key } } }), { available: true });
});

test("Paseo lists and runs only the vamp catalog through Harness ACP", {timeout: 30000}, async t => {
  const dataDir = await mkdtemp(join(tmpdir(), "paseo-vamp-"));
  t.after(() => rm(dataDir, {recursive:true, force:true}));
  const requests = [];
  const server = createServer(async (req, res) => {
    requests.push(req.url);
    if (req.headers.authorization !== "Bearer " + key) return res.writeHead(401).end();
    if (req.url === "/v1/models") {
      return res.writeHead(200, {"Content-Type":"application/json"}).end(JSON.stringify({
        object: "list", data: ["deepseek", "lab/org/fast", "deepseek"].map(id => ({id})),
      }));
    }
    if (req.url !== "/v1/chat/completions") return res.writeHead(404).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    const {model, stream} = JSON.parse(body);
    assert.equal(model, "lab/org/fast");
    assert.equal(stream, true);
    res.writeHead(200, {"Content-Type":"text/event-stream"});
    for (const stop of [false,true]) {
      res.write("data: " + JSON.stringify({
        id:"chatcmpl-test", object:"chat.completion.chunk", created:1, model,
        choices:[{index:0, delta:stop ? {} : {role:"assistant",content:"mock-answer"}, finish_reason:stop ? "stop" : null}],
      }) + "\n\n");
    }
    res.end("data: [DONE]\n\n");
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  await assert.rejects(listModels(gatewayURL(base), "wrong"), /401/);
  let provider;
  register({ dataDir, registerProvider(p) { provider = p; } });
  const conn = await provider.connect({
    versions: [PROVIDER_PROTOCOL_VERSION], capabilities: PROVIDER_CAPABILITIES,
    launch: { command:"dsh", args:["--profile","acp"], env:{
      PATH:process.env.PATH, HOME:dataDir, VAMP_API_KEY:key, VAMP_BASE_URL:base,
    }},
  });
  const events = [];
  const send = async (input, until) => {
    const terminal = new Promise((resolve, reject) => {
      const timer = setTimeout(()=>reject(Error("Timed out at " + input.type)), 15000);
      const off = conn.onEvent(event=>{
        events.push(event);
        if (!until(event) && !event.error) return;
        clearTimeout(timer);
        off();
        if (event.error) reject(Error(event.error.message));
        else resolve(event);
      });
    });
    await conn.send(input);
    return terminal;
  };
  try {
    const {catalog} = await send({type:"catalog",requestId:"list"}, e=>e.type==="catalog");
    assert.deepEqual(catalog.models.map(m=>m.id), ['["vamp","deepseek"]','["vamp","lab/org/fast"]']);
    const sessionId = "test";
    await send({type:"session.open",requestId:"open",sessionId,history:"skip",
      config:{cwd:dataDir,env:{},mcpServers:{},settings:{},model:catalog.models[1].id,persist:false}},
      e=>e.type==="session.ready");
    await send({type:"session.prompt",sessionId,prompt:{clientMessageId:"message",delivery:"auto",
      input:{type:"message",content:[{type:"text",text:"test"}]}}},e=>e.type==="session.turn" && e.state==="completed");
    assert.ok(JSON.stringify(events).includes("mock-answer"));
    assert.ok(!JSON.stringify(events).includes(key));
    assert.deepEqual(requests, ["/v1/models", "/v1/models", "/v1/chat/completions"]);
  } finally { await conn.close(); }
  assert.ok(!(await readdir(dataDir)).some(f=>f.endsWith(".patch.yml")));
});
