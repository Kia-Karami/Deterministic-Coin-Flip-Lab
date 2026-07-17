import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the simulation page", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /Deterministic Flip Lab/);
  assert.match(html, /Control[\s\S]*the toss\./);
  assert.match(html, /Initial face phase/i);
  assert.match(html, /id="initial-phase"/);
  assert.match(html, /id="vertical-speed"/);
  assert.match(html, /id="flip-speed"/);
  assert.match(html, /Play trajectory/i);
  assert.match(html, /First-contact outcome/i);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /<canvas[^>]*class="flight-canvas"[^>]*role="img"/);
  assert.match(html, /Predicted side:/i);
  assert.doesNotMatch(html, /Replay uses state|Return to release|Impact speed|Impact nᵧ/i);
  assert.match(html, /Initial-state map/i);
  assert.match(html, /Measurement uncertainty/i);
  assert.match(html, /href="\/explanation"/);
  assert.match(html, /Explanation/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("server-renders the explanation page", async () => {
  const response = await render("/explanation");
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(html, /Deterministic in the equations\. Uncertain in the measurement\./);
  assert.match(html, /From an initial state to one contact orientation\./);
  assert.match(html, /Scientific scope/i);
  assert.match(html, /Mechanics that motivated the model/i);
  assert.match(html, /href="\/"/);
  assert.match(html, /Simulation/);
});

test("the client model is deterministic and transparent about scope", async () => {
  const source = await readFile(new URL("../app/FlipLab.tsx", import.meta.url), "utf8");
  const explanation = await readFile(new URL("../app/explanation/page.tsx", import.meta.url), "utf8");
  assert.match(source, /options\.dt \?\? 0\.001/);
  assert.match(source, /function simulate\(params: Params, options: SimulationOptions/);
  assert.match(source, /qAxisAngle\(omegaMid, angularStep\)/);
  assert.match(source, /function supportGap/);
  assert.match(source, /function buildPhaseMap/);
  assert.match(source, /count = 81/);
  assert.match(source, /const SWISS_CANVAS/);
  assert.match(source, /SOLVED TRAJECTORY/);
  assert.match(source, /PREDICTED SIDE/);
  assert.match(source, /n_y\(t_c\)/);
  assert.match(source, /n\(t_c\) = R\(q\(t_c\)\) e_z/);
  assert.match(source, /Bounce, friction, rocking, rolling/);
  assert.match(explanation, /Euler’s rigid-body equations/);
  assert.match(explanation, /soft surface that absorbs the first impact/);
  assert.match(explanation, /Does not claim/i);
  assert.doesNotMatch(source, /createLinearGradient/);
  assert.doesNotMatch(source, /Math\.random/);
});
