// tide-and-terrain.js — the physical heart of LOWTIDE LEDGER.
// One height field: island domes plus 36 causeway ridges. The tide is a
// single number that rises and falls; everything passable or drowned is
// decided by comparing terrain height against that number. Wheels pack
// sand into a road grid that raises the effective height where you drove.

import { WORLD, LANDMARKS, CAUSEWAYS, landmarkById } from './archipelago-data.js';

export const CELL = 20;
export const GRID_W = Math.ceil(WORLD.width / CELL);
export const GRID_H = Math.ceil(WORLD.height / CELL);

// A causeway is a quadratic curve between its two landmarks, bowed sideways
// by `bend` so parallel ridges (the two Gull Walks) do not overlap.
export function causewayCurve(c) {
  const A = landmarkById(c.a), B = landmarkById(c.b);
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
  const dx = B.x - A.x, dy = B.y - A.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    ax: A.x, ay: A.y, bx: B.x, by: B.y,
    cx: mx + (-dy / len) * c.bend, cy: my + (dx / len) * c.bend,
    length: len,
  };
}
export function curvePoint(curve, t) {
  const u = 1 - t;
  return {
    x: u * u * curve.ax + 2 * u * t * curve.cx + t * t * curve.bx,
    y: u * u * curve.ay + 2 * u * t * curve.cy + t * t * curve.by,
  };
}
const CURVES = CAUSEWAYS.map(causewayCurve);
export const curveOf = (c) => CURVES[c.id];

// Distance from a point to a causeway curve, sampled coarsely (terrain bake).
function distanceToCurve(curve, x, y) {
  let best = Infinity;
  for (let i = 0; i <= 24; i++) {
    const p = curvePoint(curve, i / 24);
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// Deterministic value noise for coastline wobble.
function hashNoise(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function smoothNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const s = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
  return s(
    s(hashNoise(xi, yi), hashNoise(xi + 1, yi), xf),
    s(hashNoise(xi, yi + 1), hashNoise(xi + 1, yi + 1), xf), yf);
}

// Bake the height field once: sea floor -1.6, island tops up to ~1.9,
// causeway crests at sill + 0.12.
export const HEIGHT = new Float32Array(GRID_W * GRID_H);
for (let gy = 0; gy < GRID_H; gy++) {
  for (let gx = 0; gx < GRID_W; gx++) {
    const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
    let h = -1.6 + smoothNoise(x / 260, y / 260) * 0.35;
    for (const lm of LANDMARKS) {
      const d = Math.hypot(x - lm.x, y - lm.y);
      const wobble = 0.82 + smoothNoise(x / 150 + lm.x, y / 150) * 0.36;
      const t = Math.max(0, 1 - d / (lm.r * wobble));
      h = Math.max(h, -0.55 + t * t * 2.5);
    }
    for (const c of CAUSEWAYS) {
      const curve = CURVES[c.id];
      if (x < Math.min(curve.ax, curve.bx) - 90 || x > Math.max(curve.ax, curve.bx) + 90) continue;
      if (y < Math.min(curve.ay, curve.by) - 90 || y > Math.max(curve.ay, curve.by) + 90) continue;
      const d = distanceToCurve(curve, x, y);
      const ridge = (c.sill + 0.12) - Math.max(0, d - 16) * 0.022;
      if (ridge > h) h = ridge;
    }
    HEIGHT[gy * GRID_W + gx] = h;
  }
}

export function heightAt(x, y) {
  const gx = Math.max(0, Math.min(GRID_W - 1, Math.floor(x / CELL)));
  const gy = Math.max(0, Math.min(GRID_H - 1, Math.floor(y / CELL)));
  return HEIGHT[gy * GRID_W + gx];
}

// The packed-sand road: 0 = loose, 1 = hard-packed by your wheels.
export const PACKED = new Float32Array(GRID_W * GRID_H);
export function packedAt(x, y) {
  const gx = Math.max(0, Math.min(GRID_W - 1, Math.floor(x / CELL)));
  const gy = Math.max(0, Math.min(GRID_H - 1, Math.floor(y / CELL)));
  return PACKED[gy * GRID_W + gx];
}
export function packSandAt(x, y, amount) {
  const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const cx = gx + ox, cy = gy + oy;
    if (cx < 0 || cy < 0 || cx >= GRID_W || cy >= GRID_H) continue;
    const fall = ox === 0 && oy === 0 ? 1 : 0.22;
    const i = cy * GRID_W + cx;
    PACKED[i] = Math.min(1, PACKED[i] + amount * fall);
  }
}
export function decayPackedRoads(dt) {
  const keep = Math.pow(0.5, dt / 420); // half-life ~7 minutes of play
  for (let i = 0; i < PACKED.length; i++) if (PACKED[i] > 0.01) PACKED[i] *= keep;
}

// Effective ground: packed sand stands +0.28 proud of loose sand, which is
// why a road you packed survives the first of the flood.
export const effectiveHeight = (x, y) => heightAt(x, y) + packedAt(x, y) * 0.28;

// Surface under a point, given the tide: drives speed and drawing.
export function surfaceAt(x, y, tide) {
  const depth = tide - effectiveHeight(x, y);
  if (depth > 0.42) return 'deep';
  if (depth > 0.05) return 'wading';
  if (depth > -0.22) return 'wetmud';
  if (packedAt(x, y) > 0.35) return 'packedroad';
  if (heightAt(x, y) > 0.75) return 'grass';
  return 'drysand';
}

// Is a causeway crossable right now? Its crest must clear the tide, with a
// bonus if you have already packed a road along it.
export function causewayState(c, tide) {
  const curve = CURVES[c.id];
  let packedSum = 0, samples = 0, minClear = Infinity;
  for (let i = 2; i <= 22; i++) {
    const p = curvePoint(curve, i / 24);
    packedSum += packedAt(p.x, p.y); samples++;
    minClear = Math.min(minClear, effectiveHeight(p.x, p.y) - tide);
  }
  const packedFrac = packedSum / samples;
  return { open: minClear > -0.05, minClear, packedFrac };
}

// The tide itself: a 360-second cycle, -1 (dead low) .. +1 (high slack).
export const TIDE_PERIOD = 360;
export const tideLevelAt = (t) => -Math.cos((t / TIDE_PERIOD) * Math.PI * 2);
export const tideRisingAt = (t) => Math.sin((t / TIDE_PERIOD) * Math.PI * 2) > 0;

export function tideStateName(t) {
  const level = tideLevelAt(t), rising = tideRisingAt(t);
  if (level < -0.82) return 'Dead Low';
  if (level > 0.82) return 'High Slack';
  if (rising) return level < 0 ? 'First Flood' : 'Half Flood';
  return level > 0 ? 'First Ebb' : 'Half Ebb';
}

// Seconds until the tide next crosses `level` (for drowning countdowns).
export function secondsUntilTide(t, level) {
  for (let s = 1; s <= TIDE_PERIOD; s += 1) {
    const a = tideLevelAt(t + s - 1) - level, b = tideLevelAt(t + s) - level;
    if (a === 0 || a * b < 0) return s;
  }
  return TIDE_PERIOD;
}
