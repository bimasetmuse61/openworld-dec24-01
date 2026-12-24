// courier-update.js — movement on foot and by sail-cart, packing sand,
// drowning roads, parcel hand-ins, tide pools, and the turning wind.
// Speed is read off the surface: packed road fast, wet mud slow, wading
// slower, deep water a wall. The sail-cart multiplies by wind alignment.

import { CAUSEWAYS, TIDE_POOLS, WINDS, landmarkById } from './archipelago-data.js';
import {
  tideLevelAt, surfaceAt, packSandAt, decayPackedRoads, effectiveHeight,
} from './tide-and-terrain.js';
import { planRoute, deliverParcel, collectPool, say, currentWind } from './courier-state.js';

const FOOT_SPEED = { grass: 168, drysand: 152, packedroad: 196, wetmud: 92, wading: 66, deep: 0 };
const CART_SPEED = { grass: 210, drysand: 252, packedroad: 348, wetmud: 104, wading: 0, deep: 0 };

export function updateCourier(state, input, dt) {
  state.time += dt;
  const tide = tideLevelAt(state.time);
  const p = state.player;

  if (state.time > state.windUntil) {
    state.windIndex = (state.windIndex + 1 + Math.floor(state.rng() * 2)) % WINDS.length;
    state.windUntil = state.time + 45;
    say(state, `Wind veers: ${currentWind(state).name}.`, 3);
  }

  // Mount / dismount the sail-cart.
  const cartDist = Math.hypot(state.cart.x - p.x, state.cart.y - p.y);
  if (input.mountPressed) {
    if (p.mode === 'cart') { p.mode = 'foot'; p.x += 26; say(state, 'On foot. The cart waits where you left it.', 2.5); }
    else if (cartDist < 64) { p.mode = 'cart'; say(state, 'Sail up. Packed sand and a fair wind are speed.', 2.5); }
    else say(state, 'The sail-cart is too far — walk to it and press E.', 2.5);
  }

  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mLen = Math.hypot(mx, my);
  if (mLen > 0) { mx /= mLen; my /= mLen; }

  const surface = surfaceAt(p.x, p.y, tide);
  let speed;
  if (p.mode === 'cart') {
    speed = CART_SPEED[surface];
    if (mLen > 0 && speed > 0) {
      const wind = currentWind(state);
      const align = mx * wind.dx + my * wind.dy; // -1 headwind .. +1 tailwind
      speed *= 0.72 + 0.55 * Math.max(-0.6, align);
    }
  } else {
    speed = FOOT_SPEED[surface] * (input.sprint ? 1.45 : 1);
  }

  const tx = mx * speed, ty = my * speed;
  const grip = p.mode === 'cart' ? 2.2 : 9; // cart carries momentum, feet stop
  p.vx += (tx - p.vx) * Math.min(1, grip * dt);
  p.vy += (ty - p.vy) * Math.min(1, grip * dt);

  // Deep water is a wall: try each axis, refuse the step that drowns you.
  const tryMove = (nx, ny) => effectiveHeight(nx, ny) - tide > -0.42;
  if (tryMove(p.x + p.vx * dt, p.y)) p.x += p.vx * dt; else p.vx = 0;
  if (tryMove(p.x, p.y + p.vy * dt)) p.y += p.vy * dt; else p.vy = 0;
  p.x = Math.max(30, Math.min(2570, p.x));
  p.y = Math.max(30, Math.min(1670, p.y));

  const moving = Math.hypot(p.vx, p.vy);
  if (moving > 12) {
    p.facing = Math.atan2(p.vy, p.vx);
    p.stepPhase += dt * moving * 0.055;
    // Wheels (and, slower, boots) pack the sand they cross.
    if (surface === 'drysand' || surface === 'wetmud' || surface === 'packedroad') {
      packSandAt(p.x, p.y, (p.mode === 'cart' ? 0.5 : 0.14) * dt);
    }
    // Note which causeway you are crossing, for the new-road bonus.
    if (state.parcel) {
      for (const c of CAUSEWAYS) {
        const A = landmarkById(c.a), B = landmarkById(c.b);
        const d = pointSegmentDistance(p.x, p.y, A.x, A.y, B.x, B.y);
        if (d < 70) state.parcel.viaCauseways.add(c.id);
      }
    }
  }
  if (p.mode === 'cart') {
    state.cart.x = p.x; state.cart.y = p.y;
    state.cart.angle = p.facing; state.cart.speed = moving;
  }
  decayPackedRoads(dt);

  // Parcel hand-in at the destination landmark.
  if (state.parcel) {
    const goal = landmarkById(state.parcel.toId);
    if (Math.hypot(goal.x - p.x, goal.y - p.y) < 78) deliverParcel(state);
    else if (state.time > state.parcel.deadline && !state.parcel.lateWarned) {
      state.parcel.lateWarned = true;
      say(state, 'The parcel is late — deliver anyway, the tide bonus is gone.', 4);
    }
  }

  // Tide pools open only when the water leaves them.
  for (const pool of TIDE_POOLS) {
    if (state.poolsFound.has(pool.id)) continue;
    if (tide < pool.sill && Math.hypot(pool.x - p.x, pool.y - p.y) < 46) collectPool(state, pool);
  }

  // Replan the dashed route a few times a second as the tide moves.
  if (state.time - state.routeAt > 0.4) {
    state.route = planRoute(state);
    state.routeAt = state.time;
  }
  return surface;
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
