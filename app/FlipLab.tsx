"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { SiteFooter, SiteHeader } from "./SiteChrome";

type Vec3 = { x: number; y: number; z: number };
type Quat = { w: number; x: number; y: number; z: number };
type Face = "HEADS" | "TAILS" | "EDGE";

export type Params = {
  releaseHeight: number;
  horizontalSpeed: number;
  verticalSpeed: number;
  initialPhase: number;
  cant: number;
  flipSpeed: number;
  wobbleSpeed: number;
  axialSpin: number;
  wind: number;
  airDrag: boolean;
  uncertainty: number;
};

type Sample = {
  time: number;
  position: Vec3;
  velocity: Vec3;
  orientation: Quat;
  omega: Vec3;
  energy: number;
};

export type Result = {
  face: Face;
  time: number;
  samples: Sample[];
  impactNormal: Vec3;
  impactSpeed: number;
  rotations: number;
  apexHeight: number;
  horizontalRange: number;
  impactAngle: number;
  energyRetained: number;
  steps: number;
};

type SimulationOptions = {
  dt?: number;
  record?: boolean;
};

type PhaseMap = {
  cols: number;
  rows: number;
  faces: Face[];
};

const G = 9.80665;
const MASS = 0.007;
const RADIUS = 0.012;
const THICKNESS = 0.0018;
const I1 = MASS * (3 * RADIUS * RADIUS + THICKNESS * THICKNESS) / 12;
const I3 = MASS * RADIUS * RADIUS / 2;
export const BASE_PARAMS: Params = {
  releaseHeight: 1.08,
  horizontalSpeed: 0.82,
  verticalSpeed: 3.35,
  initialPhase: 2,
  cant: 0,
  flipSpeed: 56,
  wobbleSpeed: 0,
  axialSpin: 7,
  wind: 0.4,
  airDrag: true,
  uncertainty: 0,
};

export const PRESETS: Record<string, Params> = {
  "Clear heads": { ...BASE_PARAMS, verticalSpeed: 3.2, initialPhase: 0, flipSpeed: 35.2, wobbleSpeed: 0, axialSpin: 0, wind: 0 },
  "Near boundary": { ...BASE_PARAMS, verticalSpeed: 3.2, initialPhase: 0, flipSpeed: 51.1, wobbleSpeed: 0, axialSpin: 0, wind: 0, uncertainty: 0.4 },
  "Clear tails": { ...BASE_PARAMS, verticalSpeed: 3.2, initialPhase: 0, flipSpeed: 38.7, wobbleSpeed: 0, axialSpin: 0, wind: 0 },
  "Near edge": { ...BASE_PARAMS, verticalSpeed: 3.2, initialPhase: 0, flipSpeed: 58.2, wobbleSpeed: 0, axialSpin: 0, wind: 0 },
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

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}

function qSlerp(a: Quat, b: Quat, t: number): Quat {
  let end = b;
  let dot = a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z;
  if (dot < 0) {
    dot = -dot;
    end = { w: -b.w, x: -b.x, y: -b.y, z: -b.z };
  }
  if (dot > 0.9995) {
    return qNormalize({
      w: lerp(a.w, end.w, t),
      x: lerp(a.x, end.x, t),
      y: lerp(a.y, end.y, t),
      z: lerp(a.z, end.z, t),
    });
  }
  const angle = Math.acos(Math.min(1, dot));
  const scaleA = Math.sin((1 - t) * angle) / Math.sin(angle);
  const scaleB = Math.sin(t * angle) / Math.sin(angle);
  return {
    w: a.w * scaleA + end.w * scaleB,
    x: a.x * scaleA + end.x * scaleB,
    y: a.y * scaleA + end.y * scaleB,
    z: a.z * scaleA + end.z * scaleB,
  };
}

function classify(normal: Vec3): Face {
  if (Math.abs(normal.y) < 0.035) return "EDGE";
  return normal.y > 0 ? "HEADS" : "TAILS";
}

function mechanicalEnergy(position: Vec3, velocity: Vec3, omega: Vec3) {
  const potential = MASS * G * Math.max(0, position.y);
  const translational = 0.5 * MASS * magnitude(velocity) ** 2;
  const rotational = 0.5 * (I1 * (omega.x ** 2 + omega.y ** 2) + I3 * omega.z ** 2);
  return potential + translational + rotational;
}

function omegaDerivative(omega: Vec3): Vec3 {
  return {
    x: ((I1 - I3) / I1) * omega.y * omega.z,
    y: ((I3 - I1) / I1) * omega.z * omega.x,
    z: 0,
  };
}

function accelerationFor(velocity: Vec3, orientation: Quat, wind: Vec3, airDrag: boolean): Vec3 {
  let acceleration: Vec3 = { x: 0, y: -G, z: 0 };
  if (!airDrag) return acceleration;
  const normal = qRotate(orientation, { x: 0, y: 0, z: 1 });
  const relative = add(velocity, scale(wind, -1));
  const relativeSpeed = magnitude(relative);
  if (relativeSpeed <= 0.0001) return acceleration;
  const relHat = scale(relative, 1 / relativeSpeed);
  const incidence = Math.abs(normal.x * relHat.x + normal.y * relHat.y + normal.z * relHat.z);
  const projectedArea =
    Math.PI * RADIUS * RADIUS * incidence +
    2 * RADIUS * THICKNESS * Math.sqrt(Math.max(0, 1 - incidence * incidence));
  const force = 0.5 * 1.225 * 1.12 * projectedArea * relativeSpeed * relativeSpeed;
  acceleration = add(acceleration, scale(relHat, -force / MASS));
  return acceleration;
}

function supportGap(position: Vec3, orientation: Quat) {
  const normal = qRotate(orientation, { x: 0, y: 0, z: 1 });
  const verticalExtent =
    RADIUS * Math.sqrt(Math.max(0, 1 - normal.y * normal.y)) +
    THICKNESS * 0.5 * Math.abs(normal.y);
  return position.y - verticalExtent;
}

function orientationFromParams(params: Params) {
  const phase = qAxisAngle(
    { x: 1, y: 0, z: 0 },
    -Math.PI / 2 + params.initialPhase * Math.PI / 180,
  );
  const cant = qAxisAngle({ x: 0, y: 0, z: 1 }, params.cant * Math.PI / 180);
  return qNormalize(qMultiply(cant, phase));
}

function createSample(time: number, position: Vec3, velocity: Vec3, orientation: Quat, omega: Vec3): Sample {
  return { time, position, velocity, orientation, omega, energy: mechanicalEnergy(position, velocity, omega) };
}

export function simulate(params: Params, options: SimulationOptions = {}): Result {
  const dt = options.dt ?? 0.001;
  const record = options.record ?? true;
  let time = 0;
  const initialPosition: Vec3 = { x: -0.72, y: params.releaseHeight, z: 0 };
  let position = initialPosition;
  let velocity: Vec3 = { x: params.horizontalSpeed, y: params.verticalSpeed, z: 0 };
  let orientation = orientationFromParams(params);
  let omega: Vec3 = { x: params.flipSpeed, y: params.wobbleSpeed, z: params.axialSpin };
  const wind: Vec3 = { x: params.wind, y: 0, z: 0 };
  const samples: Sample[] = [createSample(time, position, velocity, orientation, omega)];
  const initialEnergy = samples[0].energy;
  const sampleEvery = Math.max(1, Math.round(0.005 / dt));
  let tumbleAngle = 0;
  let apexHeight = position.y;
  let step = 0;

  while (time < 3.5) {
    const previousTime = time;
    const previousPosition = position;
    const previousVelocity = velocity;
    const previousOrientation = orientation;
    const previousOmega = omega;
    const previousGap = supportGap(previousPosition, previousOrientation);

    const acceleration1 = accelerationFor(velocity, orientation, wind, params.airDrag);
    const velocityMid = add(velocity, scale(acceleration1, dt / 2));
    const omegaMid = add(omega, scale(omegaDerivative(omega), dt / 2));
    const angularStep = magnitude(omegaMid) * dt;
    const deltaOrientation = angularStep > 0
      ? qAxisAngle(omegaMid, angularStep)
      : { w: 1, x: 0, y: 0, z: 0 };
    const nextOrientation = qNormalize(qMultiply(orientation, deltaOrientation));
    const acceleration2 = accelerationFor(velocityMid, nextOrientation, wind, params.airDrag);
    const nextVelocity = add(velocity, scale(acceleration2, dt));
    const nextPosition = add(position, scale(velocityMid, dt));
    let nextOmega = add(omega, scale(omegaDerivative(omegaMid), dt));
    if (params.airDrag) nextOmega = scale(nextOmega, Math.exp(-0.012 * dt));
    const nextTime = time + dt;
    const nextGap = supportGap(nextPosition, nextOrientation);

    step += 1;
    if (nextGap <= 0 && nextVelocity.y < 0) {
      const alpha = Math.max(0, Math.min(1, previousGap / Math.max(1e-12, previousGap - nextGap)));
      time = lerp(previousTime, nextTime, alpha);
      position = lerpVec(previousPosition, nextPosition, alpha);
      velocity = lerpVec(previousVelocity, nextVelocity, alpha);
      orientation = qSlerp(previousOrientation, nextOrientation, alpha);
      omega = lerpVec(previousOmega, nextOmega, alpha);
      tumbleAngle += Math.hypot(omegaMid.x, omegaMid.y) * dt * alpha;
      apexHeight = Math.max(apexHeight, position.y);
      break;
    }

    time = nextTime;
    position = nextPosition;
    velocity = nextVelocity;
    orientation = nextOrientation;
    omega = nextOmega;
    tumbleAngle += Math.hypot(omegaMid.x, omegaMid.y) * dt;
    apexHeight = Math.max(apexHeight, position.y);
    if (record && step % sampleEvery === 0) {
      samples.push(createSample(time, position, velocity, orientation, omega));
    }
  }

  const impactNormal = qRotate(orientation, { x: 0, y: 0, z: 1 });
  const finalSample = createSample(time, position, velocity, orientation, omega);
  if (record) samples.push(finalSample);
  else samples[0] = finalSample;
  const horizontalRange = Math.hypot(position.x - initialPosition.x, position.z - initialPosition.z);
  return {
    face: classify(impactNormal),
    time,
    samples,
    impactNormal,
    impactSpeed: magnitude(velocity),
    rotations: tumbleAngle / (2 * Math.PI),
    apexHeight,
    horizontalRange,
    impactAngle: Math.acos(Math.min(1, Math.abs(impactNormal.y))) * 180 / Math.PI,
    energyRetained: finalSample.energy / initialEnergy * 100,
    steps: step,
  };
}

function interpolateResult(result: Result, progress: number): Sample {
  const target = result.time * Math.max(0, Math.min(1, progress));
  const upper = result.samples.findIndex((sample) => sample.time >= target);
  if (upper <= 0) return result.samples[Math.max(0, upper)];
  if (upper === -1) return result.samples[result.samples.length - 1];
  const a = result.samples[upper - 1];
  const b = result.samples[upper];
  const mix = (target - a.time) / Math.max(1e-9, b.time - a.time);
  return {
    time: target,
    position: lerpVec(a.position, b.position, mix),
    velocity: lerpVec(a.velocity, b.velocity, mix),
    orientation: qSlerp(a.orientation, b.orientation, mix),
    omega: lerpVec(a.omega, b.omega, mix),
    energy: lerp(a.energy, b.energy, mix),
  };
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
  const displayScale = 5.5;
  const displayRadius = RADIUS * displayScale;
  const displayThickness = THICKNESS * displayScale;
  const center = project(sample.position, width, height);
  const normal = qRotate(sample.orientation, { x: 0, y: 0, z: 1 });
  const axisU = qRotate(sample.orientation, { x: 1, y: 0, z: 0 });
  const axisV = qRotate(sample.orientation, { x: 0, y: 1, z: 0 });
  const camera: Vec3 = normalize({ x: 0.1, y: 0.05, z: 1 });
  const facing = normal.x * camera.x + normal.y * camera.y + normal.z * camera.z;
  const frontNormal = facing >= 0 ? normal : scale(normal, -1);
  const frontOffset = scale(frontNormal, displayThickness / 2);
  const backOffset = scale(frontNormal, -displayThickness / 2);
  const count = 64;

  function ring(offset: Vec3) {
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i <= count; i += 1) {
      const a = i / count * Math.PI * 2;
      const world = add(
        add(sample.position, offset),
        add(scale(axisU, Math.cos(a) * displayRadius), scale(axisV, Math.sin(a) * displayRadius)),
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
  const visibleHeads = facing >= 0;
  ctx.fillStyle = visibleHeads ? "#f1c86b" : "#78a9ff";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.66)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const apparent = Math.abs(facing);
  if (apparent > 0.22) {
    ctx.fillStyle = "#0b1020";
    ctx.font = `600 ${Math.max(12, center.scale * displayRadius * 0.72)}px ui-monospace, SFMono-Regular, monospace`;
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
  const width = Math.max(1, rect.width);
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

  const apex = result.samples.reduce((highest, sample) => sample.position.y > highest.position.y ? sample : highest, result.samples[0]);
  const altitudeMax = Math.max(1.5, Math.ceil(result.apexHeight * 2) / 2);
  ctx.font = "10px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = "left";
  for (let altitude = 0.5; altitude <= altitudeMax; altitude += 0.5) {
    const a = project({ x: -1.25, y: altitude, z: 0 }, width, height);
    const b = project({ x: 1.25, y: altitude, z: 0 }, width, height);
    ctx.strokeStyle = "rgba(139,165,218,.07)";
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.fillStyle = "rgba(180,196,228,.42)";
    ctx.fillText(`${altitude.toFixed(1)} m`, Math.max(8, a.x + 5), a.y - 5);
  }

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

  ctx.strokeStyle = "rgba(196,210,240,.16)";
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 7]);
  ctx.beginPath();
  result.samples.forEach((sample, index) => {
    const p = project(sample.position, width, height);
    if (index === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  const currentTime = result.time * progress;
  ctx.strokeStyle = "rgba(241,200,107,.66)";
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  ctx.beginPath();
  let started = false;
  result.samples.forEach((s) => {
    if (s.time > currentTime) return;
    const p = project(s.position, width, height);
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);

  function drawMarker(sample: Sample, label: string, visible = true) {
    if (!visible) return;
    const p = project(sample.position, width, height);
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#f1c86b"; ctx.fill();
    ctx.fillStyle = "rgba(231,237,250,.72)";
    ctx.font = "10px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "left";
    ctx.fillText(label, p.x + 8, p.y - 8);
  }
  drawMarker(result.samples[0], "RELEASE");
  drawMarker(apex, `APEX ${apex.position.y.toFixed(2)} m`, currentTime >= apex.time);
  drawMarker(result.samples[result.samples.length - 1], "FIRST CONTACT", progress >= 0.995);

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

  const normal = qRotate(sample.orientation, { x: 0, y: 0, z: 1 });
  const center = project(sample.position, width, height);
  function drawVector(vector: Vec3, length: number, color: string, label: string) {
    const end = project(add(sample.position, scale(normalize(vector), length)), width, height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(center.x, center.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = "10px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "left";
    ctx.fillText(label, end.x + 4, end.y - 3);
  }
  drawVector(normal, 0.16, "rgba(120,169,255,.82)", "n");
  if (magnitude(sample.velocity) > 0.01) drawVector(sample.velocity, 0.13, "rgba(241,200,107,.72)", "v");
  drawCoin(ctx, sample, width, height);

  ctx.fillStyle = "rgba(232,238,250,.76)";
  ctx.font = "11px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = "right";
  ctx.fillText(`t = ${sample.time.toFixed(3)} s`, width - 18, height - 18);
}

function buildPhaseMap(params: Params): PhaseMap {
  const cols = 44;
  const rows = 24;
  const faces: Face[] = [];
  for (let row = 0; row < rows; row += 1) {
    const verticalSpeed = 1 + (1 - (row + 0.5) / rows) * 4;
    for (let col = 0; col < cols; col += 1) {
      const flipSpeed = (col + 0.5) / cols * 120;
      faces.push(simulate({ ...params, verticalSpeed, flipSpeed, uncertainty: 0 }, { dt: 0.002, record: false }).face);
    }
  }
  return { cols, rows, faces };
}

function drawPhaseMap(canvas: HTMLCanvasElement, map: PhaseMap, params: Params, nominalFace: Face) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, rect.width);
  const height = Math.max(230, rect.height);
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0b1122";
  ctx.fillRect(0, 0, width, height);
  const margin = { left: 46, right: 14, top: 18, bottom: 38 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  for (let row = 0; row < map.rows; row += 1) {
    for (let col = 0; col < map.cols; col += 1) {
      const face = map.faces[row * map.cols + col];
      ctx.fillStyle = face === "HEADS"
        ? "rgba(241,200,107,.42)"
        : face === "TAILS" ? "rgba(120,169,255,.38)" : "rgba(220,226,238,.5)";
      ctx.fillRect(
        margin.left + col / map.cols * plotW,
        margin.top + row / map.rows * plotH,
        plotW / map.cols + 0.45,
        plotH / map.rows + 0.45,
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
  if (params.uncertainty > 0) {
    const spread = params.uncertainty / 100;
    const radiusX = Math.max(4, params.flipSpeed * spread / 120 * plotW);
    const radiusY = Math.max(4, params.verticalSpeed * spread / 4 * plotH);
    ctx.beginPath(); ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(247,249,255,.1)"; ctx.fill();
    ctx.strokeStyle = "rgba(247,249,255,.8)"; ctx.stroke();
  }
  ctx.strokeStyle = "#f7f9ff";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x - 11, y); ctx.lineTo(x + 11, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x, y + 11); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#f7f9ff"; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = nominalFace === "HEADS" ? "#9c762f" : nominalFace === "TAILS" ? "#456da8" : "#757b86"; ctx.fill();
}

function RangeControl({
  id,
  label,
  symbol,
  help,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  symbol: string;
  help?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const precision = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const helpId = help ? `${id}-help` : undefined;
  const commit = (raw: string) => {
    const next = Number(raw);
    if (!Number.isFinite(next)) return false;
    onChange(Math.max(min, Math.min(max, next)));
    return true;
  };
  return (
    <div className="control-row detailed-control">
      <div className="control-label">
        <label htmlFor={id}>{label}</label>
        <span>{symbol}</span>
      </div>
      <label className="numeric-readout">
        <span className="sr-only">Exact value for {label}</span>
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          key={`${id}-${value}`}
          defaultValue={value.toFixed(precision)}
          aria-describedby={helpId}
          onBlur={(event) => {
            if (!commit(event.currentTarget.value)) event.currentTarget.value = value.toFixed(precision);
          }}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
        />
        <span>{unit}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-describedby={helpId}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {help ? <small id={helpId}>{help}</small> : null}
    </div>
  );
}

function stateFingerprint(params: Params) {
  const state = [
    params.releaseHeight,
    params.horizontalSpeed,
    params.verticalSpeed,
    params.initialPhase,
    params.cant,
    params.flipSpeed,
    params.wobbleSpeed,
    params.axialSpin,
    params.wind,
    params.airDrag ? 1 : 0,
  ].map((value) => typeof value === "number" ? value.toFixed(4) : value).join("|");
  let hash = 2166136261;
  for (let index = 0; index < state.length; index += 1) {
    hash ^= state.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

function sameParams(a: Params, b: Params) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function statePayload(params: Params, orientation: Quat) {
  return JSON.stringify({
    r0_m: [-0.72, params.releaseHeight, 0],
    v0_m_per_s: [params.horizontalSpeed, params.verticalSpeed, 0],
    q0_wxyz: [orientation.w, orientation.x, orientation.y, orientation.z],
    omega0_rad_per_s: [params.flipSpeed, params.wobbleSpeed, params.axialSpin],
    environment: { gravity_m_per_s2: G, wind_x_m_per_s: params.wind, air_drag: params.airDrag },
  }, null, 2);
}

export function FlipLab() {
  const [params, setParams] = useState<Params>(BASE_PARAMS);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [stateCopied, setStateCopied] = useState(false);
  const flightCanvas = useRef<HTMLCanvasElement>(null);
  const phaseCanvas = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(0);
  const result = useMemo(() => simulate(params), [params]);
  const initialOrientation = useMemo(() => orientationFromParams(params), [params]);
  const stateId = useMemo(() => stateFingerprint(params), [params]);

  const mapParams = useMemo<Params>(() => ({
    releaseHeight: params.releaseHeight,
    horizontalSpeed: params.horizontalSpeed,
    verticalSpeed: BASE_PARAMS.verticalSpeed,
    initialPhase: params.initialPhase,
    cant: params.cant,
    flipSpeed: BASE_PARAMS.flipSpeed,
    wobbleSpeed: params.wobbleSpeed,
    axialSpin: params.axialSpin,
    wind: params.wind,
    airDrag: params.airDrag,
    uncertainty: 0,
  }), [
    params.releaseHeight,
    params.horizontalSpeed,
    params.initialPhase,
    params.cant,
    params.wobbleSpeed,
    params.axialSpin,
    params.wind,
    params.airDrag,
  ]);
  const deferredMapParams = useDeferredValue(mapParams);
  const phaseMap = useMemo(() => buildPhaseMap(deferredMapParams), [deferredMapParams]);

  const convergence = useMemo(() => {
    const half = simulate(params, { dt: 0.0005, record: false });
    const quarter = simulate(params, { dt: 0.00025, record: false });
    const timeSpread = Math.max(result.time, half.time, quarter.time) - Math.min(result.time, half.time, quarter.time);
    const normalSpread = Math.max(result.impactNormal.y, half.impactNormal.y, quarter.impactNormal.y) -
      Math.min(result.impactNormal.y, half.impactNormal.y, quarter.impactNormal.y);
    return {
      stable: result.face === half.face && half.face === quarter.face,
      timeSpread,
      normalSpread,
    };
  }, [params, result.face, result.impactNormal.y, result.time]);

  const ensemble = useMemo(() => {
    const count = 81;
    if (params.uncertainty === 0) return { heads: result.face === "HEADS" ? count : 0, tails: result.face === "TAILS" ? count : 0, edge: result.face === "EDGE" ? count : 0 };
    const counts = { heads: 0, tails: 0, edge: 0 };
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i += 1) {
      const radius = Math.sqrt((i + 0.5) / count);
      const angle = i * goldenAngle;
      const a = Math.cos(angle) * radius;
      const b = Math.sin(angle) * radius;
      const spread = params.uncertainty / 100;
      const varied = {
        ...params,
        verticalSpeed: Math.max(0.2, params.verticalSpeed * (1 + a * spread)),
        flipSpeed: Math.max(0, params.flipSpeed * (1 + b * spread)),
      };
      const face = simulate(varied, { record: false }).face;
      if (face === "HEADS") counts.heads += 1;
      else if (face === "TAILS") counts.tails += 1;
      else counts.edge += 1;
    }
    return counts;
  }, [params, result.face]);

  const currentSample = useMemo(() => interpolateResult(result, progress), [result, progress]);
  const total = ensemble.heads + ensemble.tails + ensemble.edge;
  const robustness = Math.max(ensemble.heads, ensemble.tails, ensemble.edge) / total * 100;
  const activePreset = Object.entries(PRESETS).find(([, preset]) => sameParams(params, preset))?.[0] ?? "";

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    const canvas = flightCanvas.current;
    if (!canvas) return;
    const render = () => drawFlight(canvas, result, progressRef.current, params.wind);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [result, params.wind]);

  useEffect(() => {
    const canvas = flightCanvas.current;
    if (canvas) drawFlight(canvas, result, progress, params.wind);
  }, [result, progress, params.wind]);

  useEffect(() => {
    const canvas = phaseCanvas.current;
    if (!canvas) return;
    const render = () => drawPhaseMap(canvas, phaseMap, params, result.face);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [params, phaseMap, result.face]);

  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const initialProgress = progressRef.current;
    const duration = Math.min(3200, Math.max(1350, result.time * 1200));
    let frame = 0;
    const tick = (now: number) => {
      const next = Math.min(1, initialProgress + (now - start) / duration);
      setProgress(next);
      if (next < 1) frame = requestAnimationFrame(tick);
      else setRunning(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, result.time]);

  const setParam = useCallback(<K extends keyof Params>(key: K, value: Params[K]) => {
    setParams((current) => ({ ...current, [key]: value }));
    setProgress(0);
    setRunning(false);
    setStateCopied(false);
  }, []);

  const applyParams = useCallback((next: Params) => {
    setParams(next);
    setProgress(0);
    setRunning(false);
    setStateCopied(false);
  }, []);

  const togglePlayback = () => {
    if (running) {
      setRunning(false);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setProgress(1);
      setRunning(false);
      return;
    }
    if (progress >= 0.999) {
      progressRef.current = 0;
      setProgress(0);
    }
    requestAnimationFrame(() => setRunning(true));
  };

  const restart = () => {
    setRunning(false);
    progressRef.current = 0;
    setProgress(0);
  };

  const copyState = async () => {
    await navigator.clipboard.writeText(statePayload(params, initialOrientation));
    setStateCopied(true);
  };

  return (
    <>
      <SiteHeader active="simulation" />
      <main className="simulation-page">
        <section className="simulation-hero" id="top">
          <div className="hero-index" aria-hidden="true">01</div>
          <div className="simulation-title">
            <p className="eyebrow">DETERMINISTIC MECHANICS</p>
            <h1>Control<br />the toss.</h1>
          </div>
          <div className="simulation-intro-copy">
            <p>A coin toss is a trajectory before it is a probability. Set the initial state; the model returns one reproducible path to first contact.</p>
            <code>{"X₀ → F(X₀) ∈ {H, T, E}"}</code>
          </div>
        </section>

        <section className="lab-shell" id="lab">
          <div className="lab-heading">
            <div>
              <p className="eyebrow">02 / SIMULATION</p>
              <h2>One state.<br />One trajectory.</h2>
            </div>
            <div className={`lab-outcome ${result.face.toLowerCase()}`} role="status" aria-live="polite">
              <span>First-contact outcome</span>
              <strong>{result.face}</strong>
            </div>
          </div>

          <div className="simulator-grid detailed-simulator">
            <aside className="control-panel" aria-label="Initial-state controls">
              <div className="panel-topline">
                <span>STATE SETUP</span>
                <button type="button" className="reset-button" onClick={() => applyParams(BASE_PARAMS)}>Reset</button>
              </div>

              <label className="preset-select">
                <span>Example state</span>
                <select
                  value={activePreset}
                  onChange={(event) => {
                    const next = PRESETS[event.target.value];
                    if (next) applyParams(next);
                  }}
                >
                  <option value="">Custom state</option>
                  {Object.keys(PRESETS).map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>

              <fieldset className="control-group core-controls">
                <legend>Core state</legend>
                <RangeControl id="initial-phase" label="Initial face phase" symbol="θ₀" help="0° = heads up · ±180° = tails up" value={params.initialPhase} min={-180} max={180} step={0.5} unit="°" onChange={(v) => setParam("initialPhase", v)} />
                <RangeControl id="flip-speed" label="Flip speed" symbol="ωₓ₀" value={params.flipSpeed} min={0} max={120} step={0.1} unit="rad/s" onChange={(v) => setParam("flipSpeed", v)} />
                <RangeControl id="vertical-speed" label="Upward velocity" symbol="vᵧ₀" value={params.verticalSpeed} min={1} max={5} step={0.05} unit="m/s" onChange={(v) => setParam("verticalSpeed", v)} />
                <RangeControl id="release-height" label="Release height" symbol="y₀" value={params.releaseHeight} min={0.4} max={2} step={0.01} unit="m" onChange={(v) => setParam("releaseHeight", v)} />
              </fieldset>

              <details className="advanced-controls">
                <summary>Advanced state + environment <span aria-hidden="true">+</span></summary>
                <fieldset className="control-group">
                  <legend>Secondary variables</legend>
                  <RangeControl id="horizontal-speed" label="Forward velocity" symbol="vₓ₀" value={params.horizontalSpeed} min={0} max={2} step={0.01} unit="m/s" onChange={(v) => setParam("horizontalSpeed", v)} />
                  <RangeControl id="initial-cant" label="Out-of-plane cant" symbol="φ₀" value={params.cant} min={-30} max={30} step={0.5} unit="°" onChange={(v) => setParam("cant", v)} />
                  <RangeControl id="wobble-speed" label="Wobble rate" symbol="ωᵧ₀" value={params.wobbleSpeed} min={-30} max={30} step={0.5} unit="rad/s" onChange={(v) => setParam("wobbleSpeed", v)} />
                  <RangeControl id="axial-spin" label="Axial spin" symbol="ωᶻ₀" value={params.axialSpin} min={-50} max={50} step={0.5} unit="rad/s" onChange={(v) => setParam("axialSpin", v)} />
                  <RangeControl id="horizontal-wind" label="Horizontal wind" symbol="uₓ" value={params.wind} min={-5} max={5} step={0.1} unit="m/s" onChange={(v) => setParam("wind", v)} />
                  <label className="toggle-row">
                    <span><strong>Air resistance</strong><small>Projected-area drag + spin damping</small></span>
                    <input type="checkbox" checked={params.airDrag} onChange={(event) => setParam("airDrag", event.target.checked)} />
                  </label>
                </fieldset>
              </details>
            </aside>

            <section className="stage-panel" aria-label="Solved trajectory">
              <div className="stage-viewport">
                <canvas
                  ref={flightCanvas}
                  className="flight-canvas"
                  aria-label={`Deterministic coin trajectory at ${currentSample.time.toFixed(3)} seconds, predicting ${result.face.toLowerCase()} at first contact`}
                >The solved trajectory reaches {result.apexHeight.toFixed(2)} metres and predicts {result.face.toLowerCase()}.</canvas>
              </div>
              <div className="stage-controls">
                <div className="playback-row">
                  <button type="button" className="run-button" onClick={togglePlayback}>
                    {running ? "Pause trajectory" : progress > 0 && progress < 0.999 ? "Resume trajectory" : progress >= 0.999 ? "Replay exact state" : "Play solved trajectory"}
                  </button>
                  <button type="button" className="secondary-button" onClick={restart} disabled={progress === 0}>Return to release</button>
                </div>
                <label className="timeline-control">
                  <span>Trajectory time</span>
                  <input type="range" min={0} max={1000} value={Math.round(progress * 1000)} onChange={(event) => { setRunning(false); setProgress(Number(event.target.value) / 1000); }} />
                  <output>{currentSample.time.toFixed(3)} / {result.time.toFixed(3)} s</output>
                </label>
                <p className="same-state-note">Replay uses state {stateId} unchanged.</p>
              </div>
              <dl className="result-strip" aria-label="Live trajectory values">
                <div><dt>Time</dt><dd>{currentSample.time.toFixed(3)} s</dd></div>
                <div><dt>Height</dt><dd>{currentSample.position.y.toFixed(3)} m</dd></div>
                <div><dt>Impact speed</dt><dd>{result.impactSpeed.toFixed(2)} m/s</dd></div>
                <div><dt>Impact nᵧ</dt><dd>{result.impactNormal.y.toFixed(4)}</dd></div>
              </dl>
            </section>
          </div>

          <details className="state-details">
            <summary>
              <span>Exact initial state X₀</span>
              <code>STATE {stateId}</code>
              <em aria-hidden="true">+</em>
            </summary>
            <div className="state-detail-body">
              <button type="button" className="copy-state-button" onClick={copyState}>{stateCopied ? "State copied ✓" : "Copy state JSON"}</button>
              <div className="state-vector-grid">
                <code><span>r₀ [m]</span>(−0.720, {params.releaseHeight.toFixed(3)}, 0.000)</code>
                <code><span>v₀ [m/s]</span>({params.horizontalSpeed.toFixed(3)}, {params.verticalSpeed.toFixed(3)}, 0.000)</code>
                <code><span>q₀ [w,x,y,z]</span>({initialOrientation.w.toFixed(4)}, {initialOrientation.x.toFixed(4)}, {initialOrientation.y.toFixed(4)}, {initialOrientation.z.toFixed(4)})</code>
                <code><span>ω₀ [rad/s]</span>({params.flipSpeed.toFixed(2)}, {params.wobbleSpeed.toFixed(2)}, {params.axialSpin.toFixed(2)})</code>
              </div>
              <p className={`convergence-line ${convergence.stable ? "stable" : "sensitive"}`}>
                <strong>{convergence.stable ? "Resolution stable" : "Timestep sensitive"}</strong>
                <span>Δt 1 / 0.5 / 0.25 ms · contact spread {(convergence.timeSpread * 1000).toFixed(3)} ms · Δnᵧ {convergence.normalSpread.toExponential(1)}</span>
              </p>
            </div>
          </details>

          <div className="scope-strip">
            <p><strong>Model boundary</strong> Predicts orientation at idealized first contact. Bounce, friction, rocking, rolling, and settling are not modeled.</p>
            <p>{convergence.stable ? `1 / 0.5 / 0.25 ms agree → ${result.face}` : "Timestep-sensitive state"}</p>
          </div>
        </section>

        <section className="analysis-section" aria-label="Initial-state sensitivity analysis">
          <div className="analysis-heading">
            <p className="eyebrow">03 / SENSITIVITY</p>
            <h2>One point is certain.<br />A region may not be.</h2>
          </div>

          <div className="phase-panel">
            <div className="section-title-row">
              <div>
                <p className="eyebrow">INITIAL-STATE MAP</p>
                <h3>Neighboring states, solved one by one.</h3>
              </div>
              <div className="map-legend"><span className="legend-heads" /> Heads <span className="legend-tails" /> Tails <span className="legend-edge" /> Edge</div>
            </div>
            <canvas ref={phaseCanvas} className="phase-canvas" aria-label="Solver-generated map assigning each upward velocity and flip speed to heads, tails, or edge">The map assigns each upward velocity and flip speed to heads, tails, or edge.</canvas>
            <p className="micro-note">The crosshair follows the upward-velocity and flip-speed controls. Each cell is another deterministic solve.</p>
          </div>

          <aside className="uncertainty-panel" aria-label="Measurement uncertainty">
            <p className="eyebrow">MEASUREMENT UNCERTAINTY</p>
            <h3>Precision changes what can be predicted.</h3>
            <p>Expand the measured region around the exact state. Every point still has one outcome; the region can cross an outcome boundary.</p>
            <RangeControl id="measurement-uncertainty" label="Uncertainty radius" symbol="±ε" help="Applied to vᵧ₀ and ωₓ₀" value={params.uncertainty} min={0} max={3} step={0.1} unit="%" onChange={(v) => setParam("uncertainty", v)} />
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
            <p className="ensemble-summary"><strong>{robustness.toFixed(1)}%</strong> dominant outcome share across 81 deterministic neighboring states. No random-number generator.</p>
            <div className="precision-statement">
              {params.uncertainty === 0
                ? `At zero uncertainty, all 81 evaluations are the same exact state: 81 ${result.face.toLowerCase()}.`
                : "The uncertainty is in our knowledge of the state—not in the classical solver."}
            </div>
          </aside>
        </section>
      </main>
      <SiteFooter active="simulation" />
    </>
  );
}
