// Checks that the form, the Cloudflare function, the n8n workflow and the sheet header agree.
// No network and no accounts. Run from the repo root: node --test automations/n8n/lead-contract.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
const html = await read("../../sites/tech/index.html");
const readme = await read("./README.md");
const workflow = JSON.parse(await read("./smarkethink-tech-lead-routing.json"));
const src = await read("../../sites/tech/functions/api/lead.js");
const { onRequestPost } = await import("data:text/javascript," + encodeURIComponent(src));

const node = (type) => workflow.nodes.find((n) => n.type === `n8n-nodes-base.${type}`);
const assignments = node("set").parameters.assignments.assignments;
const env = { LEAD_WEBHOOK_URL: "https://n8n.invalid/webhook/x", LEAD_WEBHOOK_SECRET: "s3cret" };
const valid = { name: "בדיקה", phone: "0500000000" };

async function send(body, { env: e = env, upstream = () => new Response('{"ok":true}') } = {}) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, headers: init.headers, lead: JSON.parse(init.body) });
    return upstream();
  };
  try {
    const request = new Request("https://site.invalid/api/lead", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    const res = await onRequestPost({ request, env: e });
    return { status: res.status, json: await res.json(), calls };
  } finally {
    globalThis.fetch = original;
  }
}

test("every form field reaches n8n and the sheet under the same name", async () => {
  const formFields = [...html.match(/var data=\{([\s\S]*?)\};/)[1].matchAll(/(\w+):(?:v\(|qs\.|location)/g)].map((m) => m[1]);
  assert.ok(formFields.length > 10);
  const filled = Object.fromEntries(formFields.map((f) => [f, f === "phone" ? "0500000000" : `v-${f}`]));
  const { calls } = await send({ ...filled, website: "" });
  const sent = calls[0].lead;
  for (const f of formFields.filter((f) => f !== "website")) assert.equal(sent[f], filled[f], f);

  const fromBody = assignments.map((a) => a.value.match(/\$json\.body\.(\w+)/)?.[1]).filter(Boolean);
  assert.deepEqual(fromBody.sort(), Object.keys(sent).sort());

  const header = readme.match(/^name \| phone.*$/m)[0].split(" | ");
  assert.deepEqual(header, assignments.map((a) => a.name));
});

test("the secret header is the one n8n checks", async () => {
  const { calls } = await send(valid);
  const checked = node("if").parameters.conditions.conditions[0].leftValue.match(/headers\['(.+?)'\]/)[1];
  assert.equal(new Headers(calls[0].headers).get(checked), "s3cret");
});

test("responses the form relies on", async () => {
  assert.deepEqual((await send(valid)).json, { ok: true });
  assert.equal((await send("not json")).status, 400);
  assert.equal((await send("null")).status, 400);
  assert.equal((await send({ name: "x", phone: "12" })).status, 422);
  assert.equal((await send(valid, { env: {} })).status, 503);
  assert.equal((await send(valid, { upstream: () => new Response("{}", { status: 401 }) })).status, 502);
  assert.equal((await send(valid, { upstream: () => { throw new TypeError("down"); } })).status, 502);
});

test("honeypot submissions are not forwarded", async () => {
  const { json, calls } = await send({ ...valid, website: "spam" });
  assert.deepEqual(json, { ok: true });
  assert.equal(calls.length, 0);
});

test("the sheet stores text as typed (keeps the leading 0, never runs formulas)", () => {
  assert.equal(node("googleSheets").parameters.options.cellFormat, "RAW");
});
