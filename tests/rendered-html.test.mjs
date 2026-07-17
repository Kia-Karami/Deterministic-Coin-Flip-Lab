import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the finished educational experience", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /Deterministic Flip Lab/);
  assert.match(html, /A coin toss is a trajectory before it is a probability/);
  assert.match(html, /Set the state\. Predict the face\./);
  assert.match(html, /Measurement uncertainty/i);
  assert.match(html, /Scientific scope/i);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("the client model is deterministic and transparent about scope", async () => {
  const source = await readFile(new URL("../app/FlipLab.tsx", import.meta.url), "utf8");
  assert.match(source, /const dt = 0\.001/);
  assert.match(source, /function simulate\(params: Params\)/);
  assert.match(source, /Euler’s rigid-body equations/);
  assert.match(source, /soft surface that absorbs the first impact/);
  assert.match(source, /Does not claim/i);
  assert.doesNotMatch(source, /Math\.random/);
});
