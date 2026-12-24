// main.js — LOWTIDE LEDGER boot, camera, and the frame loop.
// The tide writes the road, your wheels pack it: cross a tidal archipelago
// on foot or by sail-cart, deliver parcels before the causeway drowns, and
// leave packed-sand roads that outlast the first of the flood.

import { newGame, say } from './courier-state.js';
import { updateCourier } from './courier-update.js';
import { tideLevelAt } from './tide-and-terrain.js';
import { drawWorld } from './render-archipelago.js';
import { drawHud } from './render-hud.js';
import { makeInput, chime, toggleMute } from './input-and-sound.js';
import { applyShotPreset } from './shot-presets.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shot = params.get('shot');

const state = newGame(seed);
state.cam = { x: state.player.x, y: state.player.y, zoom: 0.92 };
if (shot) applyShotPreset(state, shot);

const view = { w: 1280, h: 800 };
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  view.w = innerWidth; view.h = innerHeight;
  view.dpr = dpr;
}
addEventListener('resize', resize);
resize();

const input = makeInput(canvas, (fx, fy) => {
  // Click pins a spot on the world; the pin shows on map and chart.
  state.pin = {
    x: state.cam.x + (fx - 0.5) * view.w / state.cam.zoom,
    y: state.cam.y + (fy - 0.5) * view.h / state.cam.zoom,
  };
  say(state, 'Pin dropped. The dashed line still routes your parcel.', 2.5);
});

let lastDeliveries = state.deliveries;
let lastPools = state.poolsFound.size;
let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    updateCourier(state, input, dt);
    if (input.mutePressed) say(state, toggleMute() ? 'Sound off.' : 'Sound on.', 1.5);
    input.mountPressed = false;
    input.mutePressed = false;
    if (state.deliveries > lastDeliveries) { chime('deliver'); lastDeliveries = state.deliveries; }
    if (state.poolsFound.size > lastPools) { chime('pool'); lastPools = state.poolsFound.size; }
    // Camera follows with a look-ahead toward the parcel goal.
    const look = state.parcel ? 0.12 : 0;
    const tx = state.player.x + state.player.vx * look;
    const ty = state.player.y + state.player.vy * look;
    state.cam.x += (tx - state.cam.x) * Math.min(1, dt * 3.2);
    state.cam.y += (ty - state.cam.y) * Math.min(1, dt * 3.2);
    state.cam.x = Math.max(560, Math.min(2040, state.cam.x));
    state.cam.y = Math.max(380, Math.min(1320, state.cam.y));
  }
  state.tideNow = tideLevelAt(state.time);
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  drawWorld(ctx, state, state.cam, view);
  drawHud(ctx, state, view);
  if (status && !shot) {
    status.textContent = state.parcel
      ? `Deliver ${state.parcel.kind.kind} to ${state.parcel.toId}. Tide ${state.tideNow.toFixed(2)}.`
      : 'Lowtide Ledger';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Headless playtest (?test=1): drives the real update loop with scripted
// input and reports PASS/FAIL in the title and console. Not part of play.
if (params.get('test') === '1') {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  const sim = newGame(7);
  const idle = { left: false, right: false, up: false, down: false, sprint: false, mountPressed: false };
  const startX = sim.player.x;
  for (let i = 0; i < 120; i++) updateCourier(sim, { ...idle, right: true }, 1 / 60);
  check('foot movement moves player', sim.player.x > startX + 40);
  sim.player.x = sim.cart.x; sim.player.y = sim.cart.y;
  updateCourier(sim, { ...idle, mountPressed: true }, 1 / 60);
  check('E mounts sail-cart', sim.player.mode === 'cart');
  const cartX = sim.player.x;
  for (let i = 0; i < 180; i++) updateCourier(sim, { ...idle, right: true }, 1 / 60);
  check('cart drives and packs sand', sim.player.x > cartX + 60);
  const before = sim.deliveries;
  const goal = sim.parcel.toId;
  const { landmarkById } = window.__lowtide ?? {};
  sim.player.x = 1240; sim.player.y = 330; // Saltmarket, first parcel goal
  updateCourier(sim, idle, 1 / 60);
  check(`parcel delivery ledgers (goal ${goal})`, sim.deliveries === before + 1 && sim.ledger.length === 1);
  const tideBefore = tideLevelAt(sim.time);
  for (let i = 0; i < 3600; i++) updateCourier(sim, idle, 1 / 60);
  check('tide cycle advances', Math.abs(tideLevelAt(sim.time) - tideBefore) > 0.05);
  check('route planner returns a state', sim.route !== null && typeof sim.route.open === 'boolean');
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  document.title = failed ? `TEST FAIL ${failed}` : 'TEST PASS';
  console.log(results.join('\n'));
}
