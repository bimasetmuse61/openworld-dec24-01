// archipelago-data.js — the named tables the whole game is built from.
// LOWTIDE LEDGER: the tide writes the road, your wheels pack it.
// Every count in the entry title comes from these tables:
//   12 landmarks x 8 parcel kinds x 6 tide states x 4 winds = 2,304 deliveries,
//   36 named causeways, 24 tide pools.

export const WORLD = { width: 2600, height: 1700 };

// Twelve landmarks, each on its own island. x/y are world pixels; `r` is the
// island radius; `kind` picks the building the renderer draws.
export const LANDMARKS = [
  { id: 'gullspire',  name: 'Gullspire Light',    kind: 'lighthouse', x: 300,  y: 300,  r: 210, hue: '#e4572e' },
  { id: 'bellhaven',  name: 'Bellhaven',          kind: 'belltower',  x: 760,  y: 240,  r: 230, hue: '#f2b134' },
  { id: 'saltmarket', name: 'Saltmarket Rafts',   kind: 'market',     x: 1240, y: 330,  r: 250, hue: '#2a9d8f' },
  { id: 'crowroost',  name: "Crow's Roost",       kind: 'windmill',   x: 1760, y: 250,  r: 215, hue: '#7b5ea7' },
  { id: 'emberdock',  name: 'Emberdock',          kind: 'harbour',    x: 2260, y: 360,  r: 240, hue: '#d1495b' },
  { id: 'musselbay',  name: 'Musselbay',          kind: 'village',    x: 430,  y: 820,  r: 235, hue: '#30638e' },
  { id: 'posthouse',  name: 'Lowtide Post House', kind: 'posthouse',  x: 1010, y: 760,  r: 270, hue: '#e4572e' },
  { id: 'kelpgarden', name: 'Kelp Garden',        kind: 'garden',     x: 1560, y: 830,  r: 225, hue: '#43aa8b' },
  { id: 'fogbell',    name: 'Fogbell Rock',       kind: 'belltower',  x: 2100, y: 800,  r: 205, hue: '#577590' },
  { id: 'tidechapel', name: 'Tide Chapel',        kind: 'chapel',     x: 640,  y: 1320, r: 230, hue: '#f2b134' },
  { id: 'crabmarket', name: 'Crabmarket',         kind: 'market',     x: 1330, y: 1340, r: 255, hue: '#d1495b' },
  { id: 'lastlight',  name: 'Lastlight Point',    kind: 'lighthouse', x: 2050, y: 1330, r: 235, hue: '#2a9d8f' },
];

export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// Thirty-six named causeways: sand ridges between islands. `sill` is the tide
// height at which the ridge drowns (tide runs -1 low .. +1 high). A packed
// road on a causeway survives +0.28 of extra tide before it goes under.
export const CAUSEWAYS = [
  ['gullspire', 'bellhaven', 0.30, 'Gull Walk'],
  ['bellhaven', 'saltmarket', 0.05, 'Bell Shallows'],
  ['saltmarket', 'crowroost', 0.42, 'Salt Stair'],
  ['crowroost', 'emberdock', -0.05, 'Crow Crossing'],
  ['gullspire', 'musselbay', 0.18, 'Mussel Mile'],
  ['bellhaven', 'posthouse', 0.48, 'Post Road North'],
  ['saltmarket', 'posthouse', 0.22, 'Ledger Lane'],
  ['saltmarket', 'kelpgarden', 0.38, 'Kelp Causeway'],
  ['crowroost', 'fogbell', 0.12, 'Fog Reach'],
  ['emberdock', 'fogbell', 0.52, 'Ember Strand'],
  ['musselbay', 'posthouse', 0.34, 'Courier Flats'],
  ['posthouse', 'kelpgarden', 0.08, 'Garden Gate'],
  ['kelpgarden', 'fogbell', 0.44, 'Bellwater Bar'],
  ['musselbay', 'tidechapel', 0.26, 'Chapel Steps'],
  ['posthouse', 'tidechapel', -0.12, 'Drowned Shortcut'],
  ['posthouse', 'crabmarket', 0.40, 'Crab Road'],
  ['kelpgarden', 'crabmarket', 0.16, 'Low Garden Path'],
  ['fogbell', 'lastlight', 0.28, 'Lastlight Reach'],
  ['kelpgarden', 'lastlight', -0.02, 'Long Ebb'],
  ['tidechapel', 'crabmarket', 0.46, 'Market Strand'],
  ['crabmarket', 'lastlight', 0.20, 'Crabber\'s Mile'],
  ['gullspire', 'posthouse', -0.18, 'Smuggler\'s Sill'],
  ['bellhaven', 'musselbay', 0.02, 'Westwater Ford'],
  ['emberdock', 'lastlight', 0.10, 'Eastwater Ford'],
  ['saltmarket', 'fogbell', -0.08, 'Midwater Gamble'],
  ['crowroost', 'kelpgarden', 0.24, 'Roost Descent'],
  ['musselbay', 'crabmarket', -0.22, 'Mudlark Cut'],
  ['bellhaven', 'kelpgarden', 0.14, 'Tradesman\'s Bar'],
  ['tidechapel', 'kelpgarden', 0.06, 'Pilgrim Flats'],
  ['fogbell', 'crabmarket', 0.32, 'Fogmarket Road'],
  ['gullspire', 'bellhaven', -0.28, 'Second Gull Walk'],
  ['posthouse', 'fogbell', 0.00, 'Ledger Long Road'],
  ['emberdock', 'kelpgarden', -0.14, 'Ember Ebb'],
  ['tidechapel', 'lastlight', -0.30, 'Southwater Secret'],
  ['saltmarket', 'crowroost', -0.20, 'Low Salt Stair'],
  ['musselbay', 'posthouse', -0.06, 'Old Courier Flats'],
].map(([a, b, sill, name], i) => ({ id: i, a, b, sill, name, bend: ((i * 37) % 13 - 6) * 14 }));

// Twenty-four tide pools: shell caches that only show at low water.
export const TIDE_POOLS = [
  [520, 520, -0.35], [980, 470, -0.55], [1500, 540, -0.25], [1990, 520, -0.6],
  [240, 590, -0.45], [700, 1080, -0.3], [1240, 1060, -0.65], [1830, 1080, -0.4],
  [980, 1180, -0.5], [1680, 1180, -0.28], [380, 1120, -0.58], [2280, 1080, -0.35],
  [560, 1560, -0.42], [1040, 1540, -0.62], [1700, 1540, -0.33], [2320, 700, -0.48],
  [160, 1020, -0.52], [2440, 1240, -0.38], [860, 620, -0.68], [1400, 640, -0.44],
  [2060, 620, -0.56], [760, 1520, -0.36], [1960, 1520, -0.5], [1200, 160, -0.4],
].map(([x, y, sill], i) => ({ id: i, x, y, sill, name: `Pool ${i + 1}` }));

// Eight parcel kinds, each with its own deadline pressure and pay.
export const PARCEL_KINDS = [
  { kind: 'love letters',   icon: '✉', pay: 14, rush: 1.0 },
  { kind: 'lamp oil',       icon: '🛢', pay: 18, rush: 1.1 },
  { kind: 'live crabs',     icon: '🦀', pay: 22, rush: 0.8 },
  { kind: 'tide charts',    icon: '🗺', pay: 16, rush: 1.2 },
  { kind: 'wedding cake',   icon: '🎂', pay: 26, rush: 0.75 },
  { kind: 'brass bells',    icon: '🔔', pay: 20, rush: 1.0 },
  { kind: 'seed packets',   icon: '🌱', pay: 12, rush: 1.3 },
  { kind: 'glass floats',   icon: '🔮', pay: 24, rush: 0.9 },
];

// Six named tide states, read off the gauge by level and direction.
export const TIDE_STATES = [
  'Dead Low', 'First Flood', 'Half Flood', 'High Slack', 'First Ebb', 'Half Ebb',
];

// Four winds; the sail-cart runs fast with the wind, slow against it.
export const WINDS = [
  { name: 'North-east Trades', dx: -0.71, dy: 0.71 },
  { name: 'South-west Monsoon', dx: 0.71, dy: -0.71 },
  { name: 'East Sea Breeze', dx: -1, dy: 0.12 },
  { name: 'West Land Wind', dx: 1, dy: -0.12 },
];

export const DELIVERY_COMBINATIONS =
  LANDMARKS.length * PARCEL_KINDS.length * TIDE_STATES.length * WINDS.length; // 2,304
