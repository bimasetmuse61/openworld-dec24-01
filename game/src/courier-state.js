// courier-state.js — you, the parcel, the ledger, and the route planner.
// The route planner runs Dijkstra over the 36 causeways that are open at
// the current tide, so the dashed line on screen is a real answer to
// "short drowning causeway, or the long high way round?".

import { LANDMARKS, CAUSEWAYS, PARCEL_KINDS, WINDS, TIDE_POOLS, landmarkById } from './archipelago-data.js';
import { causewayState, curveOf, tideLevelAt, tideStateName } from './tide-and-terrain.js';

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function newGame(seed = 1) {
  const home = landmarkById('posthouse');
  const state = {
    time: 30,               // start on a falling tide, roads opening
    rng: makeRng(seed),
    player: { x: home.x + 40, y: home.y + 60, vx: 0, vy: 0, facing: -0.6, mode: 'foot', stepPhase: 0 },
    cart: { x: home.x + 96, y: home.y + 88, angle: -0.6, speed: 0 },
    parcel: null,
    ledger: [],
    shells: 0,
    poolsFound: new Set(),
    causewaysUsed: new Set(),
    pin: null,
    message: '',
    messageUntil: 0,
    windIndex: 0,
    windUntil: 45,
    deliveries: 0,
    earned: 0,
    route: null,
    routeAt: -9,
  };
  issueParcel(state, 'posthouse', 'saltmarket');
  return state;
}

export function issueParcel(state, fromId, forceToId = null) {
  const kinds = PARCEL_KINDS;
  const kind = kinds[Math.floor(state.rng() * kinds.length)];
  let to = forceToId ? landmarkById(forceToId) : null;
  if (!to) {
    do { to = LANDMARKS[Math.floor(state.rng() * LANDMARKS.length)]; } while (to.id === fromId);
  }
  const from = landmarkById(fromId);
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  state.parcel = {
    kind, fromId, toId: to.id,
    deadline: state.time + (dist / 9) * kind.rush + 55,
    issuedAt: state.time,
    viaCauseways: new Set(),
  };
  state.routeAt = -9;
}

export function say(state, text, seconds = 4) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

// Dijkstra over open causeways from the landmark nearest the player to the
// parcel's destination. Returns { points, causewayIds, open } or null.
export function planRoute(state) {
  if (!state.parcel) return null;
  const tide = tideLevelAt(state.time);
  const start = nearestLandmark(state.player.x, state.player.y);
  const goalId = state.parcel.toId;
  const dist = new Map([[start.id, 0]]);
  const prev = new Map();
  const open = new Set(LANDMARKS.map((l) => l.id));
  while (open.size) {
    let u = null, best = Infinity;
    for (const id of open) if ((dist.get(id) ?? Infinity) < best) { best = dist.get(id); u = id; }
    if (u === null) break;
    open.delete(u);
    if (u === goalId) break;
    for (const c of CAUSEWAYS) {
      if (c.a !== u && c.b !== u) continue;
      const v = c.a === u ? c.b : c.a;
      const st = causewayState(c, tide);
      if (!st.open) continue;
      // Prefer packed, high, short causeways; fear ones about to drown.
      const w = curveOf(c).length * (1.25 - st.packedFrac * 0.45) + Math.max(0, 0.35 - st.minClear) * 900;
      if (best + w < (dist.get(v) ?? Infinity)) {
        dist.set(v, best + w);
        prev.set(v, { from: u, causeway: c });
      }
    }
  }
  if (!prev.has(goalId) && start.id !== goalId) return { open: false, points: [], causewayIds: [] };
  const chain = [];
  let cur = goalId;
  while (cur !== start.id && prev.has(cur)) {
    chain.unshift(prev.get(cur));
    cur = prev.get(cur).from;
  }
  const points = [{ x: state.player.x, y: state.player.y }];
  const causewayIds = [];
  for (const step of chain) {
    causewayIds.push(step.causeway.id);
    const curve = curveOf(step.causeway);
    const forward = step.causeway.a === step.from;
    for (let i = 1; i <= 16; i++) {
      const t = forward ? i / 16 : 1 - i / 16;
      const u = 1 - t;
      points.push({
        x: u * u * curve.ax + 2 * u * t * curve.cx + t * t * curve.bx,
        y: u * u * curve.ay + 2 * u * t * curve.cy + t * t * curve.by,
      });
    }
  }
  const goal = landmarkById(goalId);
  points.push({ x: goal.x, y: goal.y });
  return { open: true, points, causewayIds };
}

export function nearestLandmark(x, y) {
  let best = LANDMARKS[0], bd = Infinity;
  for (const lm of LANDMARKS) {
    const d = (lm.x - x) ** 2 + (lm.y - y) ** 2;
    if (d < bd) { bd = d; best = lm; }
  }
  return best;
}

export function deliverParcel(state) {
  const p = state.parcel;
  const left = Math.max(0, p.deadline - state.time);
  const newRoads = [...p.viaCauseways].filter((id) => !state.causewaysUsed.has(id));
  for (const id of p.viaCauseways) state.causewaysUsed.add(id);
  const tideBonus = Math.round(left / 6);
  const roadBonus = newRoads.length * 6;
  const pay = p.kind.pay + tideBonus + roadBonus;
  state.earned += pay;
  state.deliveries++;
  state.ledger.unshift({
    text: `${p.kind.icon} ${p.kind.kind} → ${landmarkById(p.toId).name}`,
    detail: `${pay} shells · ${Math.round(left)}s of tide to spare` +
      (roadBonus ? ` · +${roadBonus} new road` : ''),
    tide: tideStateName(state.time),
  });
  say(state, `Delivered to ${landmarkById(p.toId).name} — ${pay} shells in the ledger.`, 5);
  issueParcel(state, p.toId);
}

export function collectPool(state, pool) {
  state.poolsFound.add(pool.id);
  state.shells += 8;
  state.earned += 8;
  say(state, `Tide pool opened: +8 shells (${state.poolsFound.size}/${TIDE_POOLS.length} pools found).`, 4);
}

export const currentWind = (state) => WINDS[state.windIndex];
