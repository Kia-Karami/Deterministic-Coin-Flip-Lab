"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Vec3 = { x: number; y: number; z: number };
type Quat = { w: number; x: number; y: number; z: number };
type Face = "HEADS" | "TAILS" | "EDGE";

type Params = {
  verticalSpeed: number;
  flipSpeed: number;
  axialSpin: number;
  tilt: number;
  wind: number;
  airDrag: boolean;
  uncertainty: number;
};

type Sample = {
  time: number;
  position: Vec3;
  orientation: Quat;
  omega: Vec3;
};

type Result = {
  face: Face;
  time: number;
  samples: Sample[];
  impactNormal: Vec3;
  impactSpeed: number;
  rotations: number;
};

const G = 9.80665;
const MASS = 0.007;
const RADIUS = 0.012;
const THICKNESS = 0.0018;
const I1 = MASS * (3 * RADIUS * RADIUS + THICKNESS * THICKNESS) / 12;
const I3 = MASS * RADIUS * RADIUS / 2;
const BASE_PARAMS: Params = {
  verticalSpeed: 3.35,
  flipSpeed: 56,
  axialSpin: 7,
  tilt: 2,
  wind: 0.4,
  airDrag: true,
  uncertainty: 0,
};

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function magnitude(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}

function normalize(a: Vec3): Vec3 {
  const m = magnitude(a) || 1;
  return scale(a, 1 / m);
}

function qMultiply(a: Quat, b: Quat): Quat {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

function qNormalize(q: Quat): Quat {
  const m = Math.hypot(q.w, q.x, q.y, q.z) || 1;
  return { w: q.w / m, x: q.x / m, y: q.y / m, z: q.z / m };
}

function qAxisAngle(axis: Vec3, angle: number): Quat {
  const n = normalize(axis);
  const s = Math.sin(angle / 2);
  return { w: Math.cos(angle / 2), x: n.x * s, y: n.y * s, z: n.z * s };
}

function qRotate(q: Quat, v: Vec3): Vec3 {
  const p: Quat = { w: 0, x: v.x, y: v.y, z: v.z };
  const qc: Quat = { w: q.w, x: -q.x, y: -q.y, z: -q.z };
  const r = qMultiply(qMultiply(q, p), qc);
  return { x: r.x, y: r.y, z: r.z };
}

function classify(normal: Vec3): Face {
  if (Math.abs(normal.y) < 0.035) return "EDGE";
  return normal.y > 0 ? "HEADS" : "TAILS";
}

function simulate(params: Params): Result {
  const dt = 0.001;
  let time = 0;
  let position: Vec3 = { x: -0.72, y: 1.08, z: 0 };
  let velocity: Vec3 = { x: 0.82, y: params.verticalSpeed, z: 0.06 };
  let orientation = qAxisAngle(
    { x: 1, y: 0, z: 0 },
    -Math.PI / 2 + params.tilt * Math.PI / 180,
  );
  let omega: Vec3 = { x: params.flipSpeed, y: 0, z: params.axialSpin };
  const wind: Vec3 = { x: params.wind, y: 0, z: 0 };
  const samples: Sample[] = [{ time, position, orientation, omega }];
  let step = 0;

  while (time < 3.2) {
    const normal = qRotate(orientation, { x: 0, y: 0, z: 1 });
    const relative = add(velocity, scale(wind, -1));
    const relativeSpeed = magnitude(relative);
    let acceleration: Vec3 = { x: 0, y: -G, z: 0 };

    if (params.airDrag && relativeSpeed > 0.0001) {
      const relHat = scale(relative, 1 / relativeSpeed);
      const faceArea = Math.PI * RADIUS * RADIUS;
      const edgeArea = 2 * RADIUS * THICKNESS;
      const incidence = Math.abs(normal.x * relHat.x + normal.y * relHat.y + normal.z * relHat.z);
      const area = faceArea * incidence + edgeArea * (1 - incidence);
      const force = 0.5 * 1.225 * 1.12 * area * relativeSpeed * relativeSpeed;
      acceleration = add(acceleration, scale(relHat, -force / MASS));
    }

    velocity = add(velocity, scale(acceleration, dt));
    position = add(position, scale(velocity, dt));

    const omegaDot: Vec3 = {
      x: ((I1 - I3) / I1) * omega.y * omega.z,
      y: ((I3 - I1) / I1) * omega.z * omega.x,
      z: 0,
    };
    omega = add(omega, scale(omegaDot, dt));
    if (params.airDrag) omega = scale(omega, Math.exp(-0.012 * dt));
    const qDot = qMultiply(orientation, { w: 0, x: omega.x, y: omega.y, z: omega.z });
    orientation = qNormalize({
      w: orientation.w + 0.5 * qDot.w * dt,
      x: orientation.x + 0.5 * qDot.x * dt,
      y: orientation.y + 0.5 * qDot.y * dt,
      z: orientation.z + 0.5 * qDot.z * dt,
    });

    time += dt;
    step += 1;
    if (step % 5 === 0) samples.push({ time, position, orientation, omega });

    const nextNormal = qRotate(orientation, { x: 0, y: 0, z: 1 });
    const verticalExtent =
      RADIUS * Math.sqrt(Math.max(0, 1 - nextNormal.y * nextNormal.y)) +
      THICKNESS * 0.5 * Math.abs(nextNormal.y);
    if (position.y <= verticalExtent && velocity.y < 0) break;
  }

  const impactNormal = qRotate(orientation, { x: 0, y: 0, z: 1 });
  samples.push({ time, position, orientation, omega });
  return {
    face: classify(impactNormal),
    time,
    samples,
    impactNormal,
    impactSpeed: magnitude(velocity),
    rotations: params.flipSpeed * time / (2 * Math.PI),
  };
}

function interpolateResult(result: Result, progress: number): Sample {
  const index = Math.min(result.samples.length - 1, Math.floor(progress * (result.samples.length - 1)));
  return result.samples[index];
}

function project(point: Vec3, width: number, height: number) {
  const scaleFactor = Math.min(width / 2.25, height / 1.8);
  return {
    x: width * 0.5 + point.x * scaleFactor + point.z * scaleFactor * 0.28,
    y: height * 0.89 - point.y * scaleFactor + point.z * scaleFactor * 0.09,
    scale: scaleFactor,
  };
}

function drawCoin(
  ctx: CanvasRenderingContext2D,
  sample: Sample,
  width: number,
  height: number,
) {
  const center = project(sample.position, width, height);
  const normal = qRotate(sample.orientation, { x: 0, y: 0, z: 1 });
  const axisU = qRotate(sample.orientation, { x: 1, y: 0, z: 0 });
  const axisV = qRotate(sample.orientation, { x: 0, y: 1, z: 0 });
  const camera: Vec3 = normalize({ x: 0.1, y: 0.05, z: 1 });
  const facing = normal.x * camera.x + normal.y * camera.y + normal.z * camera.z;
  const faceIsHeads = normal.y >= 0;
  const frontNormal = facing >= 0 ? normal : scale(normal, -1);
  const frontOffset = scale(frontNormal, THICKNESS / 2);
  const backOffset = scale(frontNormal, -THICKNESS / 2);
  const count = 64;

  function ring(offset: Vec3) {
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i <= count; i += 1) {
      const a = i / count * Math.PI * 2;
      const world = add(
        add(sample.position, offset),
        add(scale(axisU, Math.cos(a) * RADIUS), scale(axisV, Math.sin(a) * RADIUS)),
      );
      points.push(project(world, width, height));
    }
    return points;
  }

  const back = ring(backOffset);
  const front = ring(frontOffset);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(back[0].x, back[0].y);
  for (const p of back) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fillStyle = "#7b6031";
  ctx.fill();

  for (let i = 0; i < count; i += 1) {
    ctx.beginPath();
    ctx.moveTo(back[i].x, back[i].y);
    ctx.lineTo(back[i + 1].x, back[i + 1].y);
    ctx.lineTo(front[i + 1].x, front[i + 1].y);
    ctx.lineTo(front[i].x, front[i].y);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? "#b58a43" : "#8f6d38";
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(front[0].x, front[0].y);
  for (const p of front) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  const visibleHeads = facing >= 0 ? faceIsHeads : !faceIsHeads;
  ctx.fillStyle = visibleHeads ? "#f1c86b" : "#78a9ff";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.66)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const apparent = Math.abs(facing);
  if (apparent > 0.22) {
    ctx.fillStyle = "#0b1020";
    ctx.font = `600 ${Math.max(12, center.scale * RADIUS * 0.85)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(visibleHeads ? "H" : "T", center.x, center.y);
  }
  ctx.restore();
}

function drawFlight(
  canvas: HTMLCanvasElement,
  result: Result,
  progress: number,
  wind: number,
) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(320, rect.width);
  const height = Math.max(330, rect.height);
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#101933");
  gradient.addColorStop(1, "#080c18");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(139,165,218,.12)";
  ctx.lineWidth = 1;
  const floorY = project({ x: 0, y: 0, z: 0 }, width, height).y;
  for (let z = -1.2; z <= 1.2; z += 0.2) {
    const a = project({ x: -1.25, y: 0, z }, width, height);
    const b = project({ x: 1.25, y: 0, z }, width, height);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (let x = -1.2; x <= 1.2; x += 0.2) {
    const a = project({ x, y: 0, z: -1.2 }, width, height);
    const b = project({ x, y: 0, z: 1.2 }, width, height);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  const pathEnd = Math.floor(progress * (result.samples.length - 1));
  ctx.strokeStyle = "rgba(241,200,107,.66)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  result.samples.forEach((s, i) => {
    if (i > pathEnd) return;
    const p = project(s.position, width, height);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);

  const sample = interpolateResult(result, progress);
  const shadowCenter = project({ x: sample.position.x, y: 0, z: sample.position.z }, width, height);
  const altitude = Math.max(0, sample.position.y);
  ctx.beginPath();
  ctx.ellipse(shadowCenter.x, floorY + (shadowCenter.y - floorY), 31 + altitude * 5, 7 + altitude, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(0,0,0,${Math.max(0.08, 0.28 - altitude * 0.1)})`;
  ctx.fill();

  if (Math.abs(wind) > 0.05) {
    ctx.strokeStyle = "rgba(120,169,255,.28)";
    ctx.lineWidth = 1;
    const direction = Math.sign(wind);
    for (let i = 0; i < 7; i += 1) {
      const y = 58 + i * 31;
      const x = width * 0.12 + ((i * 83) % Math.max(120, width * 0.65));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + direction * (22 + Math.abs(wind) * 4), y);
      ctx.stroke();
    }
  }

  drawCoin(ctx, sample, width, height);
}

function drawPhaseMap(canvas: HTMLCanvasElement, params: Params) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(300, rect.width);
  const height = Math.max(230, rect.height);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const margin = { left: 46, right: 14, top: 18, bottom: 38 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const cols = 100;
  const rows = 46;
  const theta0 = params.tilt * Math.PI / 180;

  for (let row = 0; row < rows; row += 1) {
    const v = 1 + (1 - (row + 0.5) / rows) * 4;
    for (let col = 0; col < cols; col += 1) {
      const omega = (col + 0.5) / cols * 120;
      const flight = 2 * v / G;
      const heads = Math.cos(theta0 + omega * flight) >= 0;
      ctx.fillStyle = heads ? "rgba(241,200,107,.34)" : "rgba(120,169,255,.31)";
      ctx.fillRect(
        margin.left + col / cols * plotW,
        margin.top + row / rows * plotH,
        plotW / cols + 0.4,
        plotH / rows + 0.4,
      );
    }
  }

  ctx.strokeStyle = "rgba(164,184,226,.28)";
  ctx.lineWidth = 1;
  ctx.strokeRect(margin.left, margin.top, plotW, plotH);
  ctx.fillStyle = "rgba(220,230,255,.65)";
  ctx.font = "11px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = "center";
  [0, 30, 60, 90, 120].forEach((value) => {
    const x = margin.left + value / 120 * plotW;
    ctx.fillText(String(value), x, height - 18);
  });
  ctx.fillText("flip angular speed ω₀ (rad/s)", margin.left + plotW / 2, height - 3);
  ctx.textAlign = "right";
  [1, 2, 3, 4, 5].forEach((value) => {
    const y = margin.top + (5 - value) / 4 * plotH;
    ctx.fillText(String(value), margin.left - 9, y + 4);
  });
  ctx.save();
  ctx.translate(12, margin.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.fillText("upward speed v₀ (m/s)", 0, 0);
  ctx.restore();

  const x = margin.left + Math.min(120, params.flipSpeed) / 120 * plotW;
  const y = margin.top + (5 - params.verticalSpeed) / 4 * plotH;
  ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#f7f9ff"; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = "#0b1020"; ctx.fill();
}

function RangeControl({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="control-row">
      <span>{label}</span>
      <output>{value.toFixed(step < 1 ? 1 : 0)} {unit}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function FlipLab() {
  const [params, setParams] = useState<Params>(BASE_PARAMS);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [replays, setReplays] = useState<Face[]>([]);
  const flightCanvas = useRef<HTMLCanvasElement>(null);
  const phaseCanvas = useRef<HTMLCanvasElement>(null);
  const result = useMemo(() => simulate(params), [params]);

  const ensemble = useMemo(() => {
    if (params.uncertainty === 0) return { heads: result.face === "HEADS" ? 41 : 0, tails: result.face === "TAILS" ? 41 : 0, edge: result.face === "EDGE" ? 41 : 0 };
    const counts = { heads: 0, tails: 0, edge: 0 };
    for (let i = 0; i < 41; i += 1) {
      const a = Math.sin((i + 1) * 12.9898);
      const b = Math.sin((i + 1) * 78.233 + 0.7);
      const spread = params.uncertainty / 100;
      const varied = {
        ...params,
        verticalSpeed: Math.max(0.2, params.verticalSpeed * (1 + a * spread)),
        flipSpeed: Math.max(0, params.flipSpeed * (1 + b * spread)),
      };
      const face = simulate(varied).face;
      if (face === "HEADS") counts.heads += 1;
      else if (face === "TAILS") counts.tails += 1;
      else counts.edge += 1;
    }
    return counts;
  }, [params, result.face]);

  useEffect(() => {
    const canvas = flightCanvas.current;
    if (!canvas) return;
    const render = () => drawFlight(canvas, result, progress, params.wind);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [result, progress, params.wind]);

  useEffect(() => {
    const canvas = phaseCanvas.current;
    if (!canvas) return;
    const render = () => drawPhaseMap(canvas, params);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [params]);

  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const duration = Math.min(2800, Math.max(1250, result.time * 1150));
    let frame = 0;
    const tick = (now: number) => {
      const next = Math.min(1, (now - start) / duration);
      setProgress(next);
      if (next < 1) frame = requestAnimationFrame(tick);
      else {
        setRunning(false);
        setReplays((current) => [...current.slice(-4), result.face]);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, result.face, result.time]);

  const setParam = useCallback(<K extends keyof Params>(key: K, value: Params[K]) => {
    setParams((current) => ({ ...current, [key]: value }));
    setProgress(0);
    setRunning(false);
    setReplays([]);
  }, []);

  const applyParams = useCallback((next: Params) => {
    setParams(next);
    setProgress(0);
    setRunning(false);
    setReplays([]);
  }, []);

  const run = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setProgress(1);
      setRunning(false);
      setReplays((current) => [...current.slice(-4), result.face]);
      return;
    }
    setProgress(0);
    setRunning(false);
    requestAnimationFrame(() => setRunning(true));
  };

  const presets: Record<string, Params> = {
    "Clear heads": { ...BASE_PARAMS, verticalSpeed: 3.1, flipSpeed: 61.8, axialSpin: 3, tilt: 0, wind: 0 },
    "Sensitive boundary": { ...BASE_PARAMS, verticalSpeed: 3.2, flipSpeed: 57.7, axialSpin: 0, tilt: 0, wind: 0, uncertainty: 0.4 },
    "Clear tails": { ...BASE_PARAMS, verticalSpeed: 3.45, flipSpeed: 60.2, axialSpin: 4, tilt: -3, wind: 0.2 },
  };
  const total = ensemble.heads + ensemble.tails + ensemble.edge;

  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="Deterministic Flip Lab home">
          <span className="mark">φ</span>
          <span>Deterministic Flip Lab</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#lab">Simulation</a>
          <a href="#method">Method</a>
          <a href="#sources">Sources</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">INTERACTIVE CLASSICAL MECHANICS</p>
          <h1>A coin toss is a trajectory before it is a probability.</h1>
          <p className="hero-deck">
            Define the initial position, orientation, linear velocity, angular velocity, and environment.
            The solver returns one reproducible path—and one final face.
          </p>
          <div className="hero-actions">
            <a className="primary-button" href="#lab">Open the simulation <span aria-hidden="true">↓</span></a>
            <a className="text-link" href="#method">Read the model</a>
          </div>
        </div>
        <div className="hero-proof" aria-label="Core claim">
          <span className="proof-label">CLASSICAL STATE MAP</span>
          <code>X₀ = (r₀, v₀, q₀, ω₀)</code>
          <span className="proof-arrow" aria-hidden="true">⟶</span>
          <code>F(X₀) ∈ {`{H, T, E}`}</code>
          <p>Same state. Same equations. Same outcome.</p>
        </div>
      </section>

      <section className="lab-shell" id="lab">
        <div className="lab-heading">
          <div>
            <p className="eyebrow">THE EXPERIMENT</p>
            <h2>Set the state. Predict the face.</h2>
          </div>
          <p>3D symmetric rigid-body solver · fixed 1 ms timestep · soft inelastic landing</p>
        </div>

        <div className="simulator-grid">
          <aside className="control-panel">
            <div className="panel-topline">
              <span>INITIAL CONDITIONS</span>
              <button type="button" className="reset-button" onClick={() => applyParams(BASE_PARAMS)}>Reset</button>
            </div>
            <RangeControl label="Upward velocity" value={params.verticalSpeed} min={1} max={5} step={0.05} unit="m/s" onChange={(v) => setParam("verticalSpeed", v)} />
            <RangeControl label="Flip angular speed" value={params.flipSpeed} min={0} max={120} step={0.1} unit="rad/s" onChange={(v) => setParam("flipSpeed", v)} />
            <RangeControl label="Axial spin" value={params.axialSpin} min={0} max={50} step={0.5} unit="rad/s" onChange={(v) => setParam("axialSpin", v)} />
            <RangeControl label="Initial tilt" value={params.tilt} min={-18} max={18} step={0.5} unit="°" onChange={(v) => setParam("tilt", v)} />
            <RangeControl label="Horizontal wind" value={params.wind} min={-5} max={5} step={0.1} unit="m/s" onChange={(v) => setParam("wind", v)} />
            <label className="toggle-row">
              <span>
                <strong>Air resistance</strong>
                <small>Orientation-dependent drag</small>
              </span>
              <input type="checkbox" checked={params.airDrag} onChange={(e) => setParam("airDrag", e.target.checked)} />
            </label>
            <div className="preset-row" aria-label="Example initial states">
              {Object.entries(presets).map(([name, preset]) => (
                <button type="button" key={name} onClick={() => applyParams(preset)}>{name}</button>
              ))}
            </div>
          </aside>

          <div className="stage-panel">
            <div className="stage-status">
              <div>
                <span className="status-label">PREDICTED OUTCOME</span>
                <strong className={`outcome ${result.face.toLowerCase()}`}>{result.face}</strong>
              </div>
              <div className="stage-metrics">
                <span><small>Flight</small>{result.time.toFixed(3)} s</span>
                <span><small>Impact</small>{result.impactSpeed.toFixed(2)} m/s</span>
                <span><small>Turns</small>{result.rotations.toFixed(2)}</span>
              </div>
            </div>
            <canvas
              ref={flightCanvas}
              className="flight-canvas"
              aria-label={`Deterministic 3D coin trajectory predicting ${result.face.toLowerCase()}`}
            />
            <div className="stage-controls">
              <button type="button" className="run-button" onClick={run} disabled={running}>
                {running ? "Solving trajectory…" : progress === 1 ? "Replay identical state" : "Run deterministic toss"}
              </button>
              <div className="replay-proof" aria-live="polite">
                <span>REPEAT LOG</span>
                <div>{replays.length ? replays.map((face, i) => <b key={`${face}-${i}`}>{face[0]}</b>) : <em>Run the same state more than once</em>}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="analysis-section" aria-label="Initial-state analysis">
        <div className="phase-panel">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">PHASE-SPACE SLICE</p>
              <h3>Every initial state has an address.</h3>
            </div>
            <div className="map-legend"><span className="legend-heads" /> Heads <span className="legend-tails" /> Tails</div>
          </div>
          <canvas ref={phaseCanvas} className="phase-canvas" aria-label="Map assigning each upward velocity and angular speed to heads or tails" />
          <p className="micro-note">Ideal planar slice with the selected initial tilt. The white point is your current state.</p>
        </div>

        <div className="uncertainty-panel">
          <p className="eyebrow">MEASUREMENT UNCERTAINTY</p>
          <h3>Deterministic does not mean easy to measure.</h3>
          <p>
            Expand a small uncertainty cloud around the exact state. Each sampled state still has one definite outcome,
            but the cloud can cross a heads–tails boundary.
          </p>
          <RangeControl label="Uncertainty in v₀ and ω₀" value={params.uncertainty} min={0} max={3} step={0.1} unit="%" onChange={(v) => setParam("uncertainty", v)} />
          <div className="ensemble-bar" aria-label={`${ensemble.heads} heads, ${ensemble.tails} tails, and ${ensemble.edge} edge cases among ${total} deterministic samples`}>
            <span className="ensemble-heads" style={{ width: `${ensemble.heads / total * 100}%` }} />
            <span className="ensemble-tails" style={{ width: `${ensemble.tails / total * 100}%` }} />
            <span className="ensemble-edge" style={{ width: `${ensemble.edge / total * 100}%` }} />
          </div>
          <div className="ensemble-counts">
            <span><b>{ensemble.heads}</b> heads</span>
            <span><b>{ensemble.tails}</b> tails</span>
            <span><b>{ensemble.edge}</b> edge</span>
          </div>
          <div className="precision-statement">
            {params.uncertainty === 0
              ? "At zero measurement uncertainty, all 41 evaluations are identical."
              : "The uncertainty is in our knowledge of the state—not in the classical solver."}
          </div>
        </div>
      </section>

      <section className="method-section" id="method">
        <div className="method-intro">
          <p className="eyebrow">HOW THE MODEL WORKS</p>
          <h2>From six degrees of freedom to one final face.</h2>
          <p>
            This educational model evolves translation and rigid-body rotation together. It uses a symmetric cylindrical coin,
            orientation-dependent aerodynamic drag, constant wind, and a soft surface that absorbs the first impact.
          </p>
        </div>
        <ol className="method-steps">
          <li><span>01</span><div><h3>Define the state</h3><p>Position, velocity, quaternion orientation, angular velocity, coin geometry, and environment.</p></div></li>
          <li><span>02</span><div><h3>Integrate the equations</h3><p>Newton’s equation advances the centre of mass; Euler’s rigid-body equations advance rotation.</p></div></li>
          <li><span>03</span><div><h3>Evaluate contact</h3><p>The coin’s oriented cylindrical support function determines first contact with the landing plane.</p></div></li>
          <li><span>04</span><div><h3>Classify the face</h3><p>The sign of the coin-normal’s vertical component determines heads or tails at soft capture.</p></div></li>
        </ol>
      </section>

      <section className="equations-section" aria-label="Equations used">
        <div><span>TRANSLATION</span><code>m r̈ = mg + F_drag(v − v_wind, q)</code></div>
        <div><span>ROTATION</span><code>I ω̇ + ω × (Iω) = τ</code></div>
        <div><span>ORIENTATION</span><code>q̇ = ½ q ⊗ (0, ω)</code></div>
        <div><span>OUTCOME</span><code>sign(n(q_impact) · ŷ) → H / T</code></div>
      </section>

      <section className="limits-section">
        <div>
          <p className="eyebrow">SCIENTIFIC SCOPE</p>
          <h2>What this demonstrates—and what it does not.</h2>
        </div>
        <div className="limits-grid">
          <article><span>DEMONSTRATES</span><p>Within a specified classical model, the complete initial state maps reproducibly to one final outcome.</p></article>
          <article><span>DOES NOT CLAIM</span><p>That ordinary cameras can measure every real-world variable precisely enough for perfect prediction.</p></article>
          <article><span>NEXT EXPERIMENT</span><p>Estimate a real coin’s 6-DoF state from synchronized high-speed video and compare prediction with observation.</p></article>
        </div>
      </section>

      <section className="sources-section" id="sources">
        <div>
          <p className="eyebrow">PRIMARY REFERENCES</p>
          <h2>Built on the mechanics literature.</h2>
        </div>
        <div className="source-list">
          <a href="https://doi.org/10.1016/j.physrep.2008.08.003" target="_blank" rel="noreferrer"><span>2008 · PHYSICS REPORTS</span><strong>Dynamics of coin tossing is predictable</strong><em>Strzałko, Grabski, Stefański, Perlikowski & Kapitaniak ↗</em></a>
          <a href="https://doi.org/10.1137/S0036144504446436" target="_blank" rel="noreferrer"><span>2007 · SIAM REVIEW</span><strong>Dynamical Bias in the Coin Toss</strong><em>Diaconis, Holmes & Montgomery ↗</em></a>
          <a href="https://arxiv.org/abs/1008.4559" target="_blank" rel="noreferrer"><span>2011 · AMERICAN JOURNAL OF PHYSICS</span><strong>Probability, geometry, and dynamics in the toss of a thick coin</strong><em>Yong & Mahadevan ↗</em></a>
        </div>
      </section>

      <footer>
        <div className="wordmark"><span className="mark">φ</span><span>Deterministic Flip Lab</span></div>
        <p>An open educational simulation about classical determinism and epistemic uncertainty.</p>
        <a href="#top">Back to top ↑</a>
      </footer>
    </main>
  );
}
