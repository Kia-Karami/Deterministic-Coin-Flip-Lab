import assert from "node:assert/strict";
import test from "node:test";
import {
  BASE_PARAMS,
  PRESETS,
  fitFlightView,
  formatContactDecision,
  projectFlightPoint,
  simulate,
  type Params,
} from "../app/FlipLab";

test("identical complete states produce identical trajectories", () => {
  const first = simulate(BASE_PARAMS);
  const second = simulate(BASE_PARAMS);
  assert.deepEqual(second, first);
});

test("zero-spin face phase selects heads or tails", () => {
  const still: Params = {
    ...BASE_PARAMS,
    airDrag: false,
    flipSpeed: 0,
    wobbleSpeed: 0,
    axialSpin: 0,
    cant: 0,
  };
  assert.equal(simulate({ ...still, initialPhase: 0 }).face, "HEADS");
  assert.equal(simulate({ ...still, initialPhase: 180 }).face, "TAILS");
});

test("no-drag ballistic flight and energy match the analytical case", () => {
  const params: Params = {
    ...BASE_PARAMS,
    airDrag: false,
    flipSpeed: 0,
    wobbleSpeed: 0,
    axialSpin: 0,
    initialPhase: 0,
    cant: 0,
  };
  const result = simulate(params);
  const gravity = 9.80665;
  const faceContactHeight = 0.0018 / 2;
  const expectedTime = (params.verticalSpeed + Math.sqrt(
    params.verticalSpeed ** 2 + 2 * gravity * (params.releaseHeight - faceContactHeight),
  )) / gravity;
  assert.ok(Math.abs(result.time - expectedTime) < 0.002);
  assert.ok(Math.abs(result.energyRetained - 100) < 0.01);
});

test("default prediction converges as the timestep is refined", () => {
  const coarse = simulate(BASE_PARAMS, { dt: 0.001, record: false });
  const medium = simulate(BASE_PARAMS, { dt: 0.0005, record: false });
  const fine = simulate(BASE_PARAMS, { dt: 0.00025, record: false });
  assert.equal(coarse.face, medium.face);
  assert.equal(medium.face, fine.face);
  assert.ok(Math.max(coarse.time, medium.time, fine.time) - Math.min(coarse.time, medium.time, fine.time) < 0.0001);
});

test("presets demonstrate the outcomes named in the interface", () => {
  assert.equal(simulate(PRESETS["Clear heads"], { record: false }).face, "HEADS");
  assert.equal(simulate(PRESETS["Clear tails"], { record: false }).face, "TAILS");
  assert.equal(simulate(PRESETS["Near edge"], { record: false }).face, "EDGE");
});

test("the displayed contact equation matches the solver classification rule", () => {
  const heads = simulate(PRESETS["Clear heads"], { record: false });
  const tails = simulate(PRESETS["Clear tails"], { record: false });
  const edge = simulate(PRESETS["Near edge"], { record: false });

  assert.match(formatContactDecision(heads), /≥ \+0\.035 ⇒ HEADS$/);
  assert.match(formatContactDecision(tails), /≤ −0\.035 ⇒ TAILS$/);
  assert.match(formatContactDecision(edge), /< ε = 0\.035 ⇒ EDGE$/);
});

test("all valid control extremes remain finite and normalized", () => {
  const extremes: Params[] = [
    { ...BASE_PARAMS, releaseHeight: 0.4, horizontalSpeed: 0, verticalSpeed: 1, initialPhase: -180, cant: -30, flipSpeed: 0, wobbleSpeed: -30, axialSpin: -50, wind: -5 },
    { ...BASE_PARAMS, releaseHeight: 2, horizontalSpeed: 2, verticalSpeed: 5, initialPhase: 180, cant: 30, flipSpeed: 120, wobbleSpeed: 30, axialSpin: 50, wind: 5 },
  ];
  for (const params of extremes) {
    const result = simulate(params);
    assert.ok(Number.isFinite(result.time));
    assert.ok(Number.isFinite(result.impactSpeed));
    for (const sample of result.samples) {
      const values = [...Object.values(sample.position), ...Object.values(sample.velocity), ...Object.values(sample.omega), sample.energy];
      assert.ok(values.every(Number.isFinite));
      const norm = Math.hypot(sample.orientation.w, sample.orientation.x, sample.orientation.y, sample.orientation.z);
      assert.ok(Math.abs(norm - 1) < 1e-9);
    }
  }
});

test("the fitted flight view keeps trajectory sample centers inside responsive canvases", () => {
  const states: Params[] = [
    BASE_PARAMS,
    { ...BASE_PARAMS, releaseHeight: 0.4, horizontalSpeed: 0, verticalSpeed: 1, initialPhase: -180, cant: -30, flipSpeed: 0, wobbleSpeed: -30, axialSpin: -50, wind: -5 },
    { ...BASE_PARAMS, releaseHeight: 2, horizontalSpeed: 2, verticalSpeed: 5, initialPhase: 180, cant: 30, flipSpeed: 120, wobbleSpeed: 30, axialSpin: 50, wind: 5 },
  ];
  const viewports = [[280, 210], [720, 405], [1000, 562]] as const;

  for (const params of states) {
    const result = simulate(params);
    for (const [width, height] of viewports) {
      const view = fitFlightView(result.samples, width, height);
      assert.ok(Number.isFinite(view.scale) && view.scale > 0);
      for (const sample of result.samples) {
        const point = projectFlightPoint(sample.position, view);
        assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
        assert.ok(point.x >= view.left - 1 && point.x <= width - view.right + 1);
        assert.ok(point.y >= view.top - 1 && point.y <= height - view.bottom + 1);
      }
    }
  }
});

test("the flight view keeps a stable physical scale until a trajectory needs more room", () => {
  const baseView = fitFlightView(simulate(BASE_PARAMS).samples, 720, 405);
  const smallerView = fitFlightView(simulate({
    ...BASE_PARAMS,
    releaseHeight: 0.8,
    horizontalSpeed: 0.4,
    verticalSpeed: 2,
  }).samples, 720, 405);
  const expandedView = fitFlightView(simulate({
    ...BASE_PARAMS,
    releaseHeight: 2,
    horizontalSpeed: 2,
    verticalSpeed: 5,
  }).samples, 720, 405);

  assert.deepEqual(smallerView, baseView);
  assert.ok(expandedView.scale < baseView.scale);
});
