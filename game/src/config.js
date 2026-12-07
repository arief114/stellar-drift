// Stellar Drift — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Mission length in days; a jump costs 1 day, long flights add days slowly. */
export const MISSION_DAYS = 30;

export const SHIP = {
  radius: 14,
  thrust: 260,
  turnSpeed: 3.4,
  brake: 0.86,
  drag: 0.12,
  maxSpeed: 420,
  fuelBurn: 1.6,
  hullMax: 100,
  fuelMax: 100,
};

export const SCAN = {
  radius: 260,
  radiusUpgrade: 70,
  cooldown: 3,
  cost: 1,
};

export const MINING = {
  range: 110,
  secondsPerUnit: 0.8,
  maxPerPlanet: 5,
  he3Fuel: 10,
};

export const JUMP = {
  baseFuel: 10,
  fuelPer100: 1,
  dayCost: 1,
};

export const SLINGSHOT = {
  ringGap: 95,
  minSpeed: 170,
  boost: 1.9,
  cooldown: 5,
  points: 25,
};

export const HAZARD = {
  asteroidDamage: 12,
  stormDrain: 3,
  planetBump: 6,
};

export const SCORE = {
  scan: 20,
  mineUnit: 10,
  crystal: 100,
  anomaly: 200,
  systemCharted: 150,
  slingshot: 25,
  rescue: -50,
  winDayBonus: 20,
};

export const UPGRADES = {
  tank: { name: 'Tangki Besar', desc: '+40 fuel maks', cost: 10, max: 2 },
  scan: { name: 'Scan Jauh', desc: '+70 jangkauan scan', cost: 8, max: 2 },
  engine: { name: 'Mesin Hemat', desc: '-25% bakar fuel', cost: 12, max: 2 },
  repair: { name: 'Perbaiki Hull', desc: 'Hull kembali 100', cost: 5, max: 99 },
  refuel: { name: 'Isi Fuel Penuh', desc: 'Fuel kembali penuh', cost: 3, max: 99 },
};

export const PALETTE = {
  backdrop: '#070a18',
  panel: '#10182b',
  panelEdge: '#2a3a5c',
  text: '#eef1f5',
  muted: '#93a0b8',
  dim: '#5d6b87',
  fuel: '#4fc3f7',
  hull: '#7ee787',
  danger: '#ff6b5e',
  gold: '#f2c94c',
  crystal: '#c792ea',
  he3: '#4fd1c5',
  titanium: '#d7dee8',
  star: '#ffd166',
  ship: '#e8f4ff',
  thrust: '#ff9f43',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'stellar-drift.best';
