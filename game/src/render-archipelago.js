// render-archipelago.js — draws the tidal world: sea, islands, causeways
// drowning and re-emerging, the packed-sand road your wheels wrote, tide
// pools, named landmarks, the dashed route, you and your sail-cart.
// Terrain is baked once to an offscreen canvas; the moving water is an
// alpha mask cached per tide step, so the shoreline visibly breathes.

import { WORLD, LANDMARKS, CAUSEWAYS, TIDE_POOLS, landmarkById } from './archipelago-data.js';
import {
  CELL, GRID_W, GRID_H, HEIGHT, PACKED, curveOf, curvePoint, causewayState,
} from './tide-and-terrain.js';
import { currentWind } from './courier-state.js';

const BAKE = 0.5; // terrain canvas pixels per world pixel
let landCanvas = null;
const waterMasks = new Map();

function landColour(h, n) {
  if (h < -1.05) return [16, 74, 96];
  if (h < -0.55) return [27, 105, 122];
  if (h < -0.18) return [74, 150, 148];            // shallows over sand
  if (h < 0.08) return [196, 164, 106];            // wet sand / causeway crest
  if (h < 0.42) return [236, 210, 154];            // dry sand
  if (h < 0.78) return [168, 196, 116];            // dune grass
  if (h < 1.25) return [106, 168, 92];             // meadow
  if (h < 1.62) return [74, 138, 80];              // high green
  return [138, 127, 114];                          // rock top
}

function smoothHeight(wx, wy) {
  const gx = Math.max(0, Math.min(GRID_W - 1.001, wx / CELL - 0.5));
  const gy = Math.max(0, Math.min(GRID_H - 1.001, wy / CELL - 0.5));
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const fx = gx - x0, fy = gy - y0;
  const a = HEIGHT[y0 * GRID_W + x0], b = HEIGHT[y0 * GRID_W + x0 + 1];
  const c = HEIGHT[(y0 + 1) * GRID_W + x0], d = HEIGHT[(y0 + 1) * GRID_W + x0 + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function bakeLand() {
  landCanvas = document.createElement('canvas');
  landCanvas.width = GRID_W * CELL * BAKE;
  landCanvas.height = GRID_H * CELL * BAKE;
  const ctx = landCanvas.getContext('2d');
  const img = ctx.createImageData(landCanvas.width, landCanvas.height);
  for (let y = 0; y < landCanvas.height; y++) {
    for (let x = 0; x < landCanvas.width; x++) {
      const h = smoothHeight(x / BAKE, y / BAKE);
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const jitter = ((n - Math.floor(n)) - 0.5) * 14;
      const [r, g, b] = landColour(h, n);
      const i = (y * landCanvas.width + x) * 4;
      img.data[i] = r + jitter; img.data[i + 1] = g + jitter;
      img.data[i + 2] = b + jitter; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function waterMask(tide) {
  const key = Math.round(tide * 24);
  if (waterMasks.has(key)) return waterMasks.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = GRID_W * CELL * BAKE;
  canvas.height = GRID_H * CELL * BAKE;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const depth = tide - smoothHeight(x / BAKE, y / BAKE);
      const i = (y * canvas.width + x) * 4;
      if (depth > 0.03) {
        img.data[i] = 18; img.data[i + 1] = 92; img.data[i + 2] = 128;
        img.data[i + 3] = Math.min(215, 60 + depth * 190);
      } else if (depth > -0.07) { // foam line at the water's edge
        img.data[i] = 255; img.data[i + 1] = 252; img.data[i + 2] = 240;
        img.data[i + 3] = 150;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  if (waterMasks.size > 30) waterMasks.clear();
  waterMasks.set(key, canvas);
  return canvas;
}

export function drawWorld(ctx, state, cam, view) {
  if (!landCanvas) bakeLand();
  const tide = state.tideNow;
  const t = state.time;

  // Sea beyond the map edge.
  const sea = ctx.createLinearGradient(0, 0, 0, view.h);
  sea.addColorStop(0, '#155e75'); sea.addColorStop(1, '#0c4258');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, view.w, view.h);

  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(landCanvas, 0, 0, WORLD.width, WORLD.height);
  drawWaveSparkle(ctx, cam, view, t, tide);
  ctx.drawImage(waterMask(tide), 0, 0, WORLD.width, WORLD.height);
  drawCausewayWarnings(ctx, state, tide, t);
  drawPackedRoads(ctx, cam, view);
  drawTidePools(ctx, state, tide, t);
  drawRouteLine(ctx, state, t);
  for (const lm of LANDMARKS) drawLandmark(ctx, lm, state, t);
  drawSailCart(ctx, state, t);
  if (state.player.mode === 'foot') drawCourier(ctx, state.player, t, false);
  drawGulls(ctx, t);
  ctx.restore();
}

function visibleRect(cam, view) {
  const hw = view.w / 2 / cam.zoom, hh = view.h / 2 / cam.zoom;
  return { x0: cam.x - hw, y0: cam.y - hh, x1: cam.x + hw, y1: cam.y + hh };
}

function drawWaveSparkle(ctx, cam, view, t, tide) {
  const r = visibleRect(cam, view);
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const x = r.x0 + ((i * 733 + Math.floor(t * 14) * 37) % Math.max(1, r.x1 - r.x0));
    const y = r.y0 + ((i * 389) % Math.max(1, r.y1 - r.y0));
    if (smoothHeight(x, y) > tide - 0.35) continue;
    const w = 16 + (i % 5) * 7;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w / 2, y - 4, x + w, y);
  }
  ctx.stroke();
}

// Amber dashes on a causeway that is about to drown; pale dashes where a
// packed road is holding back the flood.
function drawCausewayWarnings(ctx, state, tide, t) {
  for (const c of CAUSEWAYS) {
    const st = causewayState(c, tide);
    const curve = curveOf(c);
    if (st.open && st.minClear < 0.22) {
      ctx.strokeStyle = `rgba(255,176,32,${0.55 + 0.35 * Math.sin(t * 5)})`;
      ctx.lineWidth = 7; ctx.setLineDash([16, 12]);
    } else if (st.packedFrac > 0.3) {
      ctx.strokeStyle = 'rgba(90,62,32,0.35)';
      ctx.lineWidth = 10; ctx.setLineDash([]);
    } else continue;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const p = curvePoint(curve, i / 24);
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// The road your wheels packed: dark, hard, and yours.
function drawPackedRoads(ctx, cam, view) {
  const r = visibleRect(cam, view);
  const gx0 = Math.max(0, Math.floor(r.x0 / CELL)), gx1 = Math.min(GRID_W - 1, Math.ceil(r.x1 / CELL));
  const gy0 = Math.max(0, Math.floor(r.y0 / CELL)), gy1 = Math.min(GRID_H - 1, Math.ceil(r.y1 / CELL));
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const pack = PACKED[gy * GRID_W + gx];
    if (pack < 0.3) continue;
    ctx.fillStyle = `rgba(122,90,51,${Math.min(0.8, pack * 0.88)})`;
    ctx.beginPath();
    ctx.arc(gx * CELL + CELL / 2, gy * CELL + CELL / 2, CELL * 0.72, 0, Math.PI * 2);
    ctx.fill();
    if (pack > 0.62) { // twin wheel ruts on a well-packed road
      ctx.fillStyle = 'rgba(70,48,24,0.5)';
      ctx.fillRect(gx * CELL + 3, gy * CELL + 3, 4, CELL - 6);
      ctx.fillRect(gx * CELL + CELL - 7, gy * CELL + 3, 4, CELL - 6);
    }
  }
}

function drawTidePools(ctx, state, tide, t) {
  for (const pool of TIDE_POOLS) {
    const exposed = tide < pool.sill;
    const found = state.poolsFound.has(pool.id);
    ctx.save();
    ctx.translate(pool.x, pool.y);
    ctx.fillStyle = exposed ? 'rgba(64,224,208,0.85)' : 'rgba(64,180,200,0.13)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 19, 0.4, 0, Math.PI * 2); ctx.fill();
    if (exposed) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5; ctx.stroke(); }
    if (exposed && !found) {
      ctx.font = '22px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('🐚', 0, 8 + Math.sin(t * 3 + pool.id) * 2);
    }
    ctx.restore();
  }
}

function drawRouteLine(ctx, state, t) {
  const goal = state.parcel ? landmarkById(state.parcel.toId) : null;
  if (goal) { // pulsing beacon over the destination
    const pulse = 46 + Math.sin(t * 4) * 9;
    ctx.strokeStyle = 'rgba(255,209,102,0.95)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(goal.x, goal.y, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '34px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(state.parcel.kind.icon, goal.x, goal.y - 66 + Math.sin(t * 3) * 4);
  }
  const route = state.route;
  if (!route) return;
  ctx.lineCap = 'round';
  if (route.open && route.points.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 13;
    ctx.setLineDash([1, 30]); ctx.lineDashOffset = -t * 60;
    ctx.beginPath();
    route.points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.stroke();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 8;
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (goal) { // no dry way: red dashes straight at the problem
    ctx.strokeStyle = 'rgba(230,57,70,0.85)'; ctx.lineWidth = 5;
    ctx.setLineDash([12, 14]);
    ctx.beginPath();
    ctx.moveTo(state.player.x, state.player.y);
    ctx.lineTo(goal.x, goal.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (state.pin) {
    ctx.font = '30px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('📍', state.pin.x, state.pin.y);
  }
}

function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(20,40,30,0.28)';
  ctx.beginPath(); ctx.ellipse(x + 8, y + 10, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}
function house(ctx, x, y, w, h, wall, roof) {
  shadow(ctx, x, y, w * 0.62, h * 0.4);
  ctx.fillStyle = wall; ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 6, y - h / 2); ctx.lineTo(x, y - h / 2 - h * 0.62);
  ctx.lineTo(x + w / 2 + 6, y - h / 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5b3a1e'; ctx.fillRect(x - 5, y + h / 2 - 16, 10, 16);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(x - w / 2 + 7, y - 6, 9, 9); ctx.fillRect(x + w / 2 - 16, y - 6, 9, 9);
}

function drawLandmark(ctx, lm, state, t) {
  const { x, y } = lm;
  const wind = currentWind(state);
  ctx.save();
  if (lm.kind === 'lighthouse') {
    shadow(ctx, x, y, 34, 18);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#f4f1de' : lm.hue;
      const w = 40 - i * 6;
      ctx.fillRect(x - w / 2, y - i * 30 - 30, w, 30);
    }
    ctx.fillStyle = '#2b2d42'; ctx.fillRect(x - 13, y - 146, 26, 18);
    ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(x, y - 137, 8, 0, Math.PI * 2); ctx.fill();
    const beam = t * 0.5 + x;
    const grad = ctx.createLinearGradient(x, y - 137, x + Math.cos(beam) * 260, y - 137 + Math.sin(beam) * 60);
    grad.addColorStop(0, 'rgba(255,230,109,0.35)'); grad.addColorStop(1, 'rgba(255,230,109,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, y - 137);
    ctx.lineTo(x + Math.cos(beam - 0.09) * 260, y - 137 + Math.sin(beam - 0.09) * 260);
    ctx.lineTo(x + Math.cos(beam + 0.09) * 260, y - 137 + Math.sin(beam + 0.09) * 260);
    ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'belltower') {
    house(ctx, x - 44, y + 26, 52, 40, '#f4f1de', lm.hue);
    shadow(ctx, x, y, 26, 14);
    ctx.fillStyle = '#e9e2cf'; ctx.fillRect(x - 17, y - 108, 34, 108);
    ctx.fillStyle = lm.hue;
    ctx.beginPath(); ctx.moveTo(x - 24, y - 108); ctx.lineTo(x, y - 148); ctx.lineTo(x + 24, y - 108);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a6d1f'; ctx.beginPath(); ctx.arc(x, y - 88, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b2d42'; ctx.fillRect(x - 6, y - 40, 12, 40);
  } else if (lm.kind === 'windmill') {
    shadow(ctx, x, y, 40, 18);
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath(); ctx.moveTo(x - 30, y); ctx.lineTo(x - 16, y - 104);
    ctx.lineTo(x + 16, y - 104); ctx.lineTo(x + 30, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = lm.hue;
    ctx.beginPath(); ctx.moveTo(x - 22, y - 104); ctx.lineTo(x, y - 136); ctx.lineTo(x + 22, y - 104);
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(x, y - 112); ctx.rotate(t * 0.9 + x);
    ctx.fillStyle = 'rgba(244,241,222,0.95)';
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(4, -7, 62, 14); }
    ctx.restore();
    house(ctx, x + 58, y + 30, 48, 38, '#fff8e7', lm.hue);
  } else if (lm.kind === 'market') {
    const stalls = [[-58, 6], [0, -26], [58, 8], [-30, 44], [34, 46]];
    stalls.forEach(([ox, oy], i) => {
      shadow(ctx, x + ox, y + oy, 30, 14);
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(x + ox - 24, y + oy - 8, 48, 22);
      ctx.fillStyle = [lm.hue, '#f2b134', '#2a9d8f', '#e4572e', '#577590'][i];
      for (let s = 0; s < 4; s++) if (s % 2 === 0) ctx.fillRect(x + ox - 28 + s * 14, y + oy - 30, 14, 24);
      ctx.fillStyle = '#f4f1de';
      for (let s = 0; s < 4; s++) if (s % 2 === 1) ctx.fillRect(x + ox - 28 + s * 14, y + oy - 30, 14, 24);
    });
  } else if (lm.kind === 'harbour') {
    house(ctx, x - 52, y - 6, 56, 42, '#f4f1de', lm.hue);
    house(ctx, x + 30, y - 30, 48, 38, '#fff8e7', '#30638e');
    for (const [ox, oy, a] of [[-70, 66, 0.4], [16, 82, -0.3], [86, 52, 0.9]]) {
      ctx.save(); ctx.translate(x + ox, y + oy); ctx.rotate(a);
      ctx.fillStyle = '#7a4a21';
      ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.lineTo(22, 15); ctx.lineTo(-22, 15);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -52); ctx.stroke();
      ctx.fillStyle = '#f4f1de';
      ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -4); ctx.lineTo(26, -4); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  } else if (lm.kind === 'garden') {
    for (let row = 0; row < 4; row++) {
      ctx.strokeStyle = row % 2 ? '#2f7d4f' : '#43aa8b'; ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x - 84, y - 44 + row * 28);
      ctx.quadraticCurveTo(x, y - 58 + row * 28, x + 84, y - 44 + row * 28);
      ctx.stroke();
    }
    house(ctx, x, y + 66, 50, 38, '#fff8e7', lm.hue);
  } else if (lm.kind === 'chapel') {
    house(ctx, x, y + 8, 66, 52, '#fbf7ea', lm.hue);
    ctx.fillStyle = '#e9e2cf'; ctx.fillRect(x - 11, y - 92, 22, 62);
    ctx.strokeStyle = '#8a6d1f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, y - 122); ctx.lineTo(x, y - 92);
    ctx.moveTo(x - 11, y - 112); ctx.lineTo(x + 11, y - 112); ctx.stroke();
    ctx.fillStyle = '#7fc8bc'; ctx.fillRect(x - 20, y - 16, 12, 24); ctx.fillRect(x + 8, y - 16, 12, 24);
  } else if (lm.kind === 'posthouse') {
    house(ctx, x, y, 92, 62, '#fff3d6', lm.hue);
    house(ctx, x - 86, y + 34, 48, 38, '#f4f1de', '#30638e');
    house(ctx, x + 88, y + 30, 48, 38, '#f4f1de', '#2a9d8f');
    ctx.fillStyle = '#5b3a1e'; ctx.fillRect(x - 34, y - 78, 68, 24);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('✉ POST', x, y - 61);
    ctx.font = '26px system-ui'; ctx.fillText('📮', x + 58, y + 66);
  } else { // village
    house(ctx, x - 52, y + 10, 54, 42, '#f4f1de', lm.hue);
    house(ctx, x + 34, y - 24, 60, 46, '#fff8e7', '#e4572e');
    house(ctx, x + 58, y + 44, 46, 36, '#f4f1de', '#2a9d8f');
    house(ctx, x - 18, y + 62, 48, 36, '#fff8e7', '#f2b134');
  }

  // Wind flag on every landmark: the wind, made visible.
  const fx = x + 74, fy = y - 58;
  ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(fx, fy + 44); ctx.lineTo(fx, fy); ctx.stroke();
  const flap = Math.sin(t * 7 + x) * 5;
  ctx.fillStyle = lm.hue;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(fx + wind.dx * 34, fy + wind.dy * 20 + flap);
  ctx.lineTo(fx, fy + 15);
  ctx.closePath(); ctx.fill();

  // Name plate — landmarks must read at thumbnail size.
  ctx.font = 'bold 21px system-ui';
  const w = ctx.measureText(lm.name).width + 22;
  ctx.fillStyle = 'rgba(16,42,54,0.82)';
  ctx.beginPath(); ctx.roundRect(x - w / 2, y + 74, w, 30, 15); ctx.fill();
  ctx.fillStyle = '#fff8e7'; ctx.textAlign = 'center';
  ctx.fillText(lm.name, x, y + 96);
  ctx.restore();
}

export function drawCourier(ctx, p, t, seated) {
  ctx.save();
  ctx.translate(p.x, p.y);
  shadow(ctx, 0, 4, 17, 8);
  const bob = seated ? 0 : Math.abs(Math.sin(p.stepPhase)) * 3;
  ctx.translate(0, -bob);
  if (!seated) { // legs
    ctx.strokeStyle = '#2b2d42'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    const swing = Math.sin(p.stepPhase) * 9;
    ctx.beginPath();
    ctx.moveTo(0, 6); ctx.lineTo(swing, 20);
    ctx.moveTo(0, 6); ctx.lineTo(-swing, 20);
    ctx.stroke();
  }
  ctx.fillStyle = '#e4572e'; // courier coat
  ctx.beginPath(); ctx.roundRect(-11, -20, 22, 28, 8); ctx.fill();
  ctx.fillStyle = '#f2b134'; ctx.fillRect(-11, -4, 22, 6); // sash
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(8, -12, 13, 16); // parcel satchel
  ctx.fillStyle = '#ffe9a8'; ctx.fillRect(10, -10, 9, 7);
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(0, -30, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#30638e'; // wide tide hat
  ctx.beginPath(); ctx.ellipse(0, -38, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -40, 10, Math.PI, 0); ctx.fill();
  ctx.restore();
}

function drawSailCart(ctx, state, t) {
  const cart = state.cart, p = state.player;
  const occupied = p.mode === 'cart';
  ctx.save();
  ctx.translate(cart.x, cart.y);
  shadow(ctx, 0, 8, 44, 16);
  ctx.rotate(cart.angle);
  // hull bed + wheels
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath(); ctx.roundRect(-34, -15, 72, 30, 9); ctx.fill();
  ctx.fillStyle = '#a9713d'; ctx.fillRect(-34, -15, 72, 8);
  for (const [wx, wy] of [[-24, -20], [-24, 20], [26, 0]]) {
    ctx.fillStyle = '#2b2d42';
    ctx.beginPath(); ctx.arc(wx, wy, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2b134';
    ctx.beginPath(); ctx.arc(wx, wy, 4, 0, Math.PI * 2); ctx.fill();
  }
  // parcels in the bed
  ctx.fillStyle = '#d9b380'; ctx.fillRect(-30, -11, 20, 16);
  ctx.fillStyle = '#c49a5f'; ctx.fillRect(-14, -8, 16, 13);
  ctx.restore();

  // Mast and sail stay upright whatever the heading: it reads as a vehicle.
  ctx.save();
  ctx.translate(cart.x, cart.y);
  ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(6, -104); ctx.stroke();
  const wind = currentWind(state);
  const belly = 26 + Math.sin(t * 2.4) * 5;
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.moveTo(6, -104);
  ctx.quadraticCurveTo(6 + wind.dx * belly + 34, -62, 44, -16);
  ctx.lineTo(6, -16);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#e4572e'; // sail stripe + pennant
  ctx.beginPath();
  ctx.moveTo(6, -78);
  ctx.quadraticCurveTo(30, -62, 36, -44);
  ctx.lineTo(6, -44);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(6, -104);
  ctx.lineTo(6 + wind.dx * 36, -98 + wind.dy * 14 + Math.sin(t * 8) * 3);
  ctx.lineTo(6, -92);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  if (occupied) drawCourier(ctx, { ...p, x: cart.x - 12, y: cart.y - 6 }, t, true);
  else {
    ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16,42,54,0.8)';
    ctx.beginPath(); ctx.roundRect(cart.x - 62, cart.y + 26, 124, 26, 13); ctx.fill();
    ctx.fillStyle = '#fff8e7';
    ctx.fillText('⛵ sail-cart · E', cart.x, cart.y + 45);
  }
}

function drawGulls(ctx, t) {
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x = ((i * 431 + t * (22 + i * 3)) % (WORLD.width + 200)) - 100;
    const y = 180 + (i * 197) % 1250 + Math.sin(t * 1.3 + i * 2) * 22;
    const flap = Math.sin(t * 6 + i * 1.7) * 7;
    ctx.beginPath();
    ctx.moveTo(x - 15, y + flap);
    ctx.quadraticCurveTo(x, y - 7, x, y);
    ctx.quadraticCurveTo(x, y - 7, x + 15, y + flap);
    ctx.stroke();
  }
}
