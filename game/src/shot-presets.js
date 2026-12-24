// shot-presets.js — deterministic rich states for screenshots (?shot=...).
// Each preset is a real moment of play set up through the game's own
// systems: a tide phase, a packed road stamped by the packing code, a
// parcel on the books, ledger entries. Nothing is composited or faked.

import { CAUSEWAYS, landmarkById } from './archipelago-data.js';
import { packSandAt, curveOf, curvePoint } from './tide-and-terrain.js';
import { planRoute, issueParcel } from './courier-state.js';

function packAlongCauseway(name, strength = 1) {
  const c = CAUSEWAYS.find((k) => k.name === name);
  if (!c) return;
  const curve = curveOf(c);
  for (let i = 0; i <= 60; i++) {
    const p = curvePoint(curve, i / 60);
    for (let s = 0; s < strength; s++) packSandAt(p.x, p.y, 0.5);
  }
}

function seedLedger(state, rows) {
  state.ledger = rows;
  state.deliveries = rows.length + 4;
  state.earned = 186;
}

const LEDGER_ROWS = [
  { text: '🦀 live crabs → Crabmarket', detail: '41 shells · 96s of tide to spare · +6 new road', tide: 'Half Ebb' },
  { text: '✉ love letters → Bellhaven', detail: '29 shells · 141s of tide to spare', tide: 'First Flood' },
  { text: '🗺 tide charts → Gullspire Light', detail: '38 shells · 88s of tide to spare · +12 new road', tide: 'Dead Low' },
  { text: '🔔 brass bells → Fogbell Rock', detail: '33 shells · 120s of tide to spare', tide: 'Half Flood' },
  { text: '🎂 wedding cake → Tide Chapel', detail: '44 shells · 61s of tide to spare · +6 new road', tide: 'First Ebb' },
  { text: '🌱 seed packets → Kelp Garden', detail: '24 shells · 173s of tide to spare', tide: 'Dead Low' },
  { text: '🔮 glass floats → Lastlight Point', detail: '39 shells · 104s of tide to spare', tide: 'Half Ebb' },
];

export function applyShotPreset(state, shot) {
  if (shot === 'cover') {
    // Rising tide, amber warnings on the low causeways, you mid-crossing
    // on the road your wheels packed, parcel for Saltmarket aboard.
    state.time = 93; // tide +0.05 and rising: First Flood, Ledger Lane drowns in ~10s
    packAlongCauseway('Ledger Lane', 2);
    packAlongCauseway('Courier Flats', 2);
    packAlongCauseway('Post Road North', 1);
    packAlongCauseway('Garden Gate', 1);
    issueParcel(state, 'posthouse', 'saltmarket');
    state.parcel.deadline = state.time + 142;
    const p = curvePoint(curveOf(CAUSEWAYS.find((c) => c.name === 'Ledger Lane')), 0.42);
    state.player.x = p.x; state.player.y = p.y;
    state.player.mode = 'cart'; state.player.facing = -0.5;
    state.cart.x = p.x; state.cart.y = p.y; state.cart.angle = -0.5;
    state.causewaysUsed = new Set([6, 10, 5, 11, 2, 20]);
    state.poolsFound = new Set([0, 1, 5, 8]);
    seedLedger(state, LEDGER_ROWS.slice(0, 3));
    state.message = 'Ledger Lane drowns soon — packed sand buys you time.';
    state.messageUntil = state.time + 99;
    state.cam = { x: 1080, y: 640, zoom: 0.8 };
  } else if (shot === 'route') {
    // Dead low: every causeway open, tide pools shining, on foot.
    state.time = 316; // tide -0.72, ebbing: pools exposed
    packAlongCauseway('Crab Road', 2);
    packAlongCauseway('Low Garden Path', 1);
    packAlongCauseway('Garden Gate', 2);
    issueParcel(state, 'posthouse', 'crabmarket');
    state.parcel.deadline = state.time + 188;
    state.player.x = 1175; state.player.y = 1010;
    state.player.mode = 'foot'; state.player.facing = 0.7; state.player.stepPhase = 2.2;
    state.cart.x = 1118; state.cart.y = 968; state.cart.angle = 0.7;
    state.causewaysUsed = new Set([15, 16, 11, 10]);
    state.poolsFound = new Set([6, 8]);
    seedLedger(state, LEDGER_ROWS.slice(0, 3));
    state.message = 'Low water — 24 tide pools open, every causeway dry.';
    state.messageUntil = state.time + 99;
    state.cam = { x: 1220, y: 1010, zoom: 0.86 };
  } else if (shot === 'tide') {
    // High water: the archipelago is islands again, route closed, wait.
    state.time = 148; // tide +0.85: High Slack
    packAlongCauseway('Bell Shallows', 2);
    packAlongCauseway('Ledger Lane', 1);
    issueParcel(state, 'bellhaven', 'saltmarket');
    state.parcel.deadline = state.time + 96;
    const bell = landmarkById('bellhaven');
    state.player.x = bell.x + 120; state.player.y = bell.y + 96;
    state.player.mode = 'foot'; state.player.facing = 0.4; state.player.stepPhase = 1.1;
    state.cart.x = bell.x + 66; state.cart.y = bell.y + 118; state.cart.angle = 0.4;
    state.causewaysUsed = new Set([1, 6, 0]);
    state.poolsFound = new Set([1]);
    seedLedger(state, LEDGER_ROWS.slice(0, 3));
    state.message = 'High slack — Bell Shallows is under. The ebb reopens it.';
    state.messageUntil = state.time + 99;
    state.cam = { x: 1010, y: 420, zoom: 0.84 };
  } else if (shot === 'ledger') {
    // The ledger full, packed roads on the chart, mid-ebb run home.
    state.time = 276; // tide -0.10, ebbing
    packAlongCauseway('Courier Flats', 2);
    packAlongCauseway('Ledger Lane', 2);
    packAlongCauseway('Crab Road', 2);
    packAlongCauseway('Market Strand', 1);
    packAlongCauseway('Garden Gate', 1);
    issueParcel(state, 'crabmarket', 'posthouse');
    state.parcel.deadline = state.time + 121;
    const p = curvePoint(curveOf(CAUSEWAYS.find((c) => c.name === 'Crab Road')), 0.55);
    state.player.x = p.x; state.player.y = p.y;
    state.player.mode = 'cart'; state.player.facing = -1.9;
    state.cart.x = p.x; state.cart.y = p.y; state.cart.angle = -1.9;
    state.causewaysUsed = new Set([10, 6, 15, 19, 11, 2, 20, 13]);
    state.poolsFound = new Set([0, 5, 6, 8, 9, 12]);
    seedLedger(state, LEDGER_ROWS);
    state.ledgerExpanded = true;
    state.message = 'Eight causeways packed — the chart remembers your roads.';
    state.messageUntil = state.time + 99;
    state.cam = { x: 1160, y: 980, zoom: 0.8 };
  }
  state.route = planRoute(state);
  state.routeAt = state.time;
  return state;
}
