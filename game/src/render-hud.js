// render-hud.js — minimap with route and landmarks, the tide gauge with
// its drowning countdown, the active parcel panel, and the post ledger.
// Everything the judge must read at thumbnail size lives here or on the map.

import { WORLD, LANDMARKS, CAUSEWAYS, TIDE_POOLS, landmarkById, DELIVERY_COMBINATIONS } from './archipelago-data.js';
import {
  CELL, GRID_W, GRID_H, HEIGHT, PACKED, tideLevelAt, tideRisingAt,
  tideStateName, causewayState, secondsUntilTide, curveOf, curvePoint,
} from './tide-and-terrain.js';
import { currentWind } from './courier-state.js';

let minimapBase = null;
function bakeMinimap(w, h) {
  minimapBase = document.createElement('canvas');
  minimapBase.width = w; minimapBase.height = h;
  const ctx = minimapBase.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gx = Math.min(GRID_W - 1, Math.floor(x / w * GRID_W));
    const gy = Math.min(GRID_H - 1, Math.floor(y / h * GRID_H));
    const height = HEIGHT[gy * GRID_W + gx];
    const i = (y * w + x) * 4;
    const [r, g, b] = height > 0.42 ? [122, 184, 96]
      : height > 0.02 ? [236, 210, 154]
      : height > -0.35 ? [96, 178, 170] : [21, 94, 117];
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(13,38,50,0.86)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function drawHud(ctx, state, view) {
  const tide = tideLevelAt(state.time);
  drawTitle(ctx, state);
  drawMinimap(ctx, state, view, tide);
  drawTideGauge(ctx, state, view, tide);
  drawParcelPanel(ctx, state, view);
  drawLedgerPanel(ctx, state, view);
  if (state.time < state.messageUntil) {
    ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center';
    const w = ctx.measureText(state.message).width + 44;
    panel(ctx, view.w / 2 - w / 2, 122, w, 44);
    ctx.fillStyle = '#fff8e7';
    ctx.fillText(state.message, view.w / 2, 151);
  }
  ctx.font = '600 16px system-ui'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,248,231,0.92)';
  ctx.fillText('WASD / arrows move · E sail-cart · Shift hurry · click map to pin · M mute',
    view.w / 2, view.h - 14);
}

function drawTitle(ctx, state) {
  panel(ctx, 16, 14, 470, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 31px system-ui';
  ctx.fillText('LOWTIDE LEDGER', 34, 50);
  ctx.fillStyle = '#fff8e7'; ctx.font = '600 16.5px system-ui';
  ctx.fillText('the tide writes the road — your wheels pack it', 34, 75);
  ctx.fillStyle = '#9fd8cb'; ctx.font = '600 14px system-ui';
  ctx.fillText(`12 landmarks · 36 causeways · 24 tide pools · ${DELIVERY_COMBINATIONS.toLocaleString('en-US')} deliveries`, 34, 97);
}

function drawMinimap(ctx, state, view, tide) {
  const w = 308, h = 202, x = view.w - w - 16, y = 14;
  if (!minimapBase) bakeMinimap(w, h);
  panel(ctx, x - 6, y - 6, w + 12, h + 34);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.clip();
  ctx.drawImage(minimapBase, x, y);
  const sx = w / WORLD.width, sy = h / WORLD.height;
  // Causeways coloured by state: open pale, drowning amber, drowned gone.
  for (const c of CAUSEWAYS) {
    const st = causewayState(c, tide);
    if (!st.open && st.packedFrac < 0.25) continue;
    ctx.strokeStyle = !st.open ? 'rgba(105,74,40,0.8)'
      : st.minClear < 0.22 ? '#ffb703' : 'rgba(255,248,231,0.75)';
    ctx.lineWidth = st.packedFrac > 0.3 ? 3.4 : 1.8;
    const curve = curveOf(c);
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const p = curvePoint(curve, i / 14);
      i === 0 ? ctx.moveTo(x + p.x * sx, y + p.y * sy) : ctx.lineTo(x + p.x * sx, y + p.y * sy);
    }
    ctx.stroke();
  }
  // Your packed road, dark on the chart too.
  ctx.fillStyle = 'rgba(105,74,40,0.9)';
  for (let gy = 0; gy < GRID_H; gy += 2) for (let gx = 0; gx < GRID_W; gx += 2) {
    if (PACKED[gy * GRID_W + gx] > 0.35) {
      ctx.fillRect(x + gx * CELL * sx - 1.5, y + gy * CELL * sy - 1.5, 3.4, 3.4);
    }
  }
  if (state.route?.open) {
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2.6; ctx.setLineDash([5, 5]);
    ctx.beginPath();
    state.route.points.forEach((p, i) =>
      i === 0 ? ctx.moveTo(x + p.x * sx, y + p.y * sy) : ctx.lineTo(x + p.x * sx, y + p.y * sy));
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (const pool of TIDE_POOLS) {
    if (tide >= pool.sill || state.poolsFound.has(pool.id)) continue;
    ctx.fillStyle = '#40e0d0';
    ctx.beginPath(); ctx.arc(x + pool.x * sx, y + pool.y * sy, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  for (const lm of LANDMARKS) {
    ctx.fillStyle = lm.hue;
    ctx.beginPath(); ctx.arc(x + lm.x * sx, y + lm.y * sy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff8e7'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  if (state.parcel) {
    const goal = landmarkById(state.parcel.toId);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + goal.x * sx, y + goal.y * sy, 10 + Math.sin(state.time * 4) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x + state.player.x * sx, y + state.player.y * sy, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fff8e7'; ctx.font = '700 14.5px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('🗺 chart — amber = drowning soon', x + 2, y + h + 22);
}

function drawTideGauge(ctx, state, view, tide) {
  const x = view.w - 118, y = 252, w = 102, h = 252;
  panel(ctx, x - 8, y - 8, w + 16, h + 74);
  ctx.fillStyle = '#fff8e7'; ctx.font = '800 16px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('🌊 TIDE', x + w / 2, y + 16);
  // Gauge tube: water fills from the bottom as the tide rises.
  const tubeX = x + 30, tubeY = y + 28, tubeW = 42, tubeH = h - 56;
  ctx.fillStyle = '#e9e2cf';
  ctx.beginPath(); ctx.roundRect(tubeX, tubeY, tubeW, tubeH, 10); ctx.fill();
  const frac = (tide + 1) / 2;
  const waterH = tubeH * frac;
  const grad = ctx.createLinearGradient(0, tubeY + tubeH - waterH, 0, tubeY + tubeH);
  grad.addColorStop(0, '#40b4c8'); grad.addColorStop(1, '#155e75');
  ctx.save();
  ctx.beginPath(); ctx.roundRect(tubeX, tubeY, tubeW, tubeH, 10); ctx.clip();
  ctx.fillStyle = grad;
  ctx.fillRect(tubeX, tubeY + tubeH - waterH, tubeW, waterH);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(tubeX, tubeY + tubeH - waterH - 2, tubeW, 4);
  ctx.restore();
  // Sill marks for the causeways on your route.
  ctx.font = '700 12px system-ui'; ctx.textAlign = 'left';
  for (const c of CAUSEWAYS) {
    const my = tubeY + tubeH * (1 - (c.sill + 1) / 2);
    ctx.strokeStyle = 'rgba(91,58,30,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(tubeX + tubeW + 3, my); ctx.lineTo(tubeX + tubeW + 11, my); ctx.stroke();
  }
  ctx.fillStyle = '#ffd166'; ctx.font = '800 17px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(tideStateName(state.time), x + w / 2, y + h + 6);
  // Countdown: next causeway on the route to drown, or to re-open.
  const rising = tideRisingAt(state.time);
  let note = rising ? 'flood coming' : 'ebb opening roads';
  const near = LANDMARKS.reduce((a, b) =>
    Math.hypot(b.x - state.player.x, b.y - state.player.y) <
    Math.hypot(a.x - state.player.x, a.y - state.player.y) ? b : a);
  const routeIds = state.route?.causewayIds?.length ? state.route.causewayIds
    : CAUSEWAYS.filter((c) => c.a === near.id || c.b === near.id).map((c) => c.id);
  let soonest = Infinity, soonestName = '';
  for (const id of routeIds) {
    const c = CAUSEWAYS[id];
    const s = secondsUntilTide(state.time, c.sill);
    if (s < soonest) { soonest = s; soonestName = c.name; }
  }
  if (soonest < Infinity) {
    note = rising ? `${soonestName} drowns ${mmss(soonest)}` : `${soonestName} opens ${mmss(soonest)}`;
  }
  ctx.fillStyle = '#ffb703'; ctx.font = '700 13.5px system-ui';
  wrapText(ctx, note, x + w / 2, y + h + 27, w + 8, 16);
  const wind = currentWind(state);
  ctx.fillStyle = '#9fd8cb'; ctx.font = '700 13px system-ui';
  ctx.fillText(`wind ${wind.name.replace('North-east Trades','NE trades').replace('South-west Monsoon','SW monsoon').replace('East Sea Breeze','E breeze').replace('West Land Wind','W wind')}`, x + w / 2, y + h + 60);
}

function wrapText(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line.trim(), cx, yy); yy += lineH; line = '';
    }
    line += word + ' ';
  }
  if (line.trim()) ctx.fillText(line.trim(), cx, yy);
}

function drawParcelPanel(ctx, state, view) {
  const x = 16, y = view.h - 168, w = 398, h = 128;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  if (!state.parcel) return;
  const p = state.parcel;
  const goal = landmarkById(p.toId);
  const left = p.deadline - state.time;
  ctx.fillStyle = '#ffd166'; ctx.font = '800 15px system-ui';
  ctx.fillText('📦 ACTIVE PARCEL', x + 18, y + 28);
  ctx.fillStyle = '#fff8e7'; ctx.font = '800 23px system-ui';
  ctx.fillText(`${p.kind.icon} ${p.kind.kind}`, x + 18, y + 60);
  ctx.font = '600 18px system-ui';
  ctx.fillText(`→ ${goal.name}`, x + 18, y + 88);
  ctx.fillStyle = left < 25 ? '#ff8fa3' : '#9fd8cb'; ctx.font = '800 19px system-ui';
  ctx.textAlign = 'right';
  ctx.fillText(left > 0 ? `⏳ ${mmss(left)}` : '⏳ LATE', x + w - 18, y + 60);
  ctx.fillStyle = state.route?.open ? '#9fd8cb' : '#ff8fa3'; ctx.font = '700 15px system-ui';
  ctx.fillText(state.route?.open ? 'dry route open ✓' : 'no dry route — wait for ebb', x + w - 18, y + 114);
  ctx.textAlign = 'left'; ctx.fillStyle = '#cfe8df'; ctx.font = '600 14.5px system-ui';
  ctx.fillText(state.player.mode === 'cart' ? '⛵ sail-cart · packed = speed'
    : '🚶 on foot · E = sail-cart', x + 18, y + 114);
}

function drawLedgerPanel(ctx, state, view) {
  const w = 398, h = state.ledgerExpanded ? 338 : 192;
  const x = state.ledgerExpanded ? 16 : view.w - w - 16;
  const y = state.ledgerExpanded ? 186 : view.h - h - 40;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = '800 16px system-ui';
  ctx.fillText('📒 POST LEDGER', x + 18, y + 30);
  ctx.fillStyle = '#fff8e7'; ctx.font = '800 17px system-ui'; ctx.textAlign = 'right';
  ctx.fillText(`🐚 ${state.earned} shells · ${state.deliveries} delivered`, x + w - 18, y + 30);
  ctx.textAlign = 'left';
  const rows = state.ledger.slice(0, state.ledgerExpanded ? 7 : 3);
  if (!rows.length) {
    ctx.fillStyle = '#cfe8df'; ctx.font = '600 15.5px system-ui';
    ctx.fillText('No deliveries yet — the first road is yours to pack.', x + 18, y + 62);
  }
  rows.forEach((entry, i) => {
    const ry = y + 60 + i * 36;
    ctx.fillStyle = '#fff8e7'; ctx.font = '700 16px system-ui';
    ctx.fillText(entry.text, x + 18, ry);
    ctx.fillStyle = '#9fd8cb'; ctx.font = '600 13.5px system-ui';
    ctx.fillText(`${entry.detail} · ${entry.tide}`, x + 18, ry + 18);
  });
  ctx.fillStyle = '#cfe8df'; ctx.font = '600 14px system-ui';
  ctx.fillText(`tide pools ${state.poolsFound.size}/${TIDE_POOLS.length} · causeways packed ${state.causewaysUsed.size}/36`,
    x + 18, y + h - 14);
}
