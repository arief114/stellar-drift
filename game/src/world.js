// World: the simulation glue. One fixed step advances the ship, the hazards, mining,
// scanning, quests and the mission clock, and turns everything into events (sounds),
// banners (big text) and log entries. The game loop in main.js only reads input and
// paints; every rule lives here.

import { STEP, MISSION_DAYS, SCORE, SCAN } from './config.js';
import { createRandom } from './random.js';
import { buildSystems, planetPosition } from './planets.js';
import { createShip, stepShip } from './ship.js';
import { buildBelt, stepHazards } from './hazards.js';
import { refreshCharted, doJump, canJump } from './map.js';
import { doScan, scanTarget } from './scan.js';
import { stepMining, mineTarget } from './mining.js';
import { createQuests, refreshQuests, artifactReady, allQuestsDone } from './quests.js';
import { nearStation, buyUpgrade } from './station.js';
import { ACTION_CONFIRM, ACTION_SCAN, ACTION_RESTART } from './input.js';

const DAY_SECONDS = 120;

/** A fresh mission state for `seed`. */
export function freshState(seed) {
  const rng = createRandom(seed);
  const systems = buildSystems(rng);
  for (const system of systems) buildBelt(system, rng);
  const home = systems[0];
  const ship = createShip(home.station.x + 70, home.station.y + 70);
  const state = {
    seed,
    rng,
    time: 0,
    day: 1,
    dayTimer: 0,
    score: 0,
    best: 0,
    fuel: 100,
    fuelMax: 100,
    hull: 100,
    res: { he3: 0, titanium: 0, crystal: 0 },
    upgrades: { tank: 0, scan: 0, engine: 0 },
    systems,
    current: 0,
    ship,
    scanCooldown: 0,
    scanCard: null,
    mineProgress: 0,
    mineTarget: null,
    log: [],
    quests: createQuests(),
    anomaliesFound: 0,
    artifactCollected: false,
    slingshots: 0,
    particles: [],
    floats: [],
    banners: [],
    shake: 0,
    inStorm: false,
    events: [],
    mode: 'title',
    overReason: '',
    winStats: null,
    showLog: true,
    dockOpen: false,
    mapOpen: false,
    rescueOffered: false,
    stationMsg: '',
    jumpMsg: '',
  };
  state.log.push({ day: 1, text: 'Misi dimulai — petakan Gugus Pelita dalam 30 hari.' });
  state.log.push({ day: 1, text: 'Kapal Survey Pelita merapat di Stasiun Mercusuar. Fuel penuh, hull 100%.' });
  return state;
}

export function createWorld(seed) {
  const world = { seed, state: freshState(seed) };
  world.reset = () => { world.state = freshState(seed); };
  return world;
}

function banner(state, text, sub, color) {
  state.banners.push({ text, sub: sub || '', life: 2.6, max: 2.6, color: color || '#eef1f5' });
  if (state.banners.length > 2) state.banners.shift();
}

function floatText(state, x, y, text, color) {
  state.floats.push({ x, y, text, life: 1.4, color: color || '#eef1f5' });
}

function thrustParticles(state) {
  const ship = state.ship;
  for (let i = 0; i < 3; i += 1) {
    const back = ship.angle + Math.PI + (state.rng() - 0.5) * 0.5;
    const speed = 90 + state.rng() * 60;
    state.particles.push({
      x: ship.x + Math.cos(ship.angle) * -14,
      y: ship.y + Math.sin(ship.angle) * -14,
      vx: Math.cos(back) * speed + ship.vx * 0.4,
      vy: Math.sin(back) * speed + ship.vy * 0.4,
      life: 0.5, max: 0.5,
      size: 2 + state.rng() * 2.5,
      color: state.rng() < 0.5 ? '#ff9f43' : '#ffd166',
    });
  }
  if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
}

function gameOver(state, reason) {
  state.mode = 'over';
  state.overReason = reason;
  state.events.push('lose');
}

function winGame(state) {
  const daysLeft = Math.max(0, MISSION_DAYS - state.day);
  const timeBonus = daysLeft * SCORE.winDayBonus;
  const hullBonus = Math.round(state.hull);
  const total = state.score + timeBonus + hullBonus;
  state.winStats = {
    score: state.score,
    daysLeft,
    timeBonus,
    hullBonus,
    total,
    charted: state.systems.filter((s) => s.charted).length,
    anomalies: Math.min(state.anomaliesFound, 3),
    crystals: state.res.crystal,
    slingshots: state.slingshots,
  };
  state.score = total;
  state.mode = 'win';
  state.events.push('win');
  state.log.push({ day: state.day, text: `GUGUS TERPETAKAN — skor akhir ${total}.` });
}

/**
 * One fixed step while playing. `input` is {thrust, turn, brake, mineHeld};
 * `actions` is the ACTION_* bitmask taken this frame. Attract mode (title screen)
 * only orbits the planets and drifts the ship.
 */
export function stepWorld(state, dt, input, actions) {
  if (state.mode === 'title') {
    state.time += dt;
    return;
  }
  if (state.mode !== 'play') return;
  state.time += dt;

  // Mission clock: a day passes every two minutes of flight, plus one per jump.
  state.dayTimer += dt;
  if (state.dayTimer >= DAY_SECONDS) {
    state.dayTimer = 0;
    state.day += 1;
    state.log.push({ day: state.day, text: `Hari ${state.day} — ${MISSION_DAYS - state.day} hari tersisa.` });
    if (state.day > MISSION_DAYS) {
      gameOver(state, 'time');
      return;
    }
  }

  // Fly.
  const shipEvents = stepShip(state.ship, input, dt, state);
  if (shipEvents.includes('slingshot')) {
    const system = state.systems[state.current];
    banner(state, 'SLINGSHOT GRAVITASI!', `Bintang ${system.star} melemparmu — +${25} skor`, '#ffd166');
    state.log.push({ day: state.day, text: `Slingshot di bintang ${system.star} (+25 skor).` });
    state.events.push('slingshot');
  }
  if (state.ship.thrusting) thrustParticles(state);

  // Hazards.
  const hazardEvents = stepHazards(state, dt);
  if (hazardEvents.includes('asteroid')) {
    banner(state, 'TABRAKAN ASTEROID!', 'Hull -12 — jangan berlama di sabuk batu', '#ff6b5e');
    state.log.push({ day: state.day, text: 'Tabrakan asteroid — hull -12.' });
    state.events.push('hit');
  }
  if (hazardEvents.includes('planet')) {
    state.log.push({ day: state.day, text: 'Kapal membentur planet — hull -6.' });
    state.events.push('hit');
  }
  if (hazardEvents.includes('star')) {
    banner(state, 'TERLALU DEKAT BINTANG!', 'Hull -24', '#ff6b5e');
    state.events.push('hit');
  }
  if (state.hull <= 0) {
    gameOver(state, 'hull');
    return;
  }

  // Scan (E): artifact first, then station, then a scan.
  if (actions & ACTION_SCAN) {
    const system = state.systems[state.current];
    const dArt = Math.hypot(state.ship.x - system.anomaly.x, state.ship.y - system.anomaly.y);
    if (artifactReady(state) && system.anomaly.kind === 'artifact' && dArt < 120) {
      state.artifactCollected = true;
      state.score += 500;
      state.log.push({ day: state.day, text: 'ARTEFAK PELITA DIRAKIT — jantung gugus ada di tanganmu!' });
      state.events.push('discovery');
      refreshQuests(state);
      winGame(state);
      return;
    }
    if (nearStation(state)) {
      state.dockOpen = !state.dockOpen;
      state.stationMsg = state.dockOpen ? 'Stasiun terbuka — pilih upgrade (1-5).' : '';
    } else {
      const result = doScan(state);
      if (result.ok) {
        state.scanCard = { result, until: state.time + 6 };
        state.events.push(result.kind === 'anomaly' ? 'discovery' : 'scan');
        if (result.kind === 'anomaly') {
          banner(state, 'ANOMALI DITEMUKAN!', result.anomaly.name, '#c792ea');
        }
      } else {
        state.stationMsg = result.why;
      }
    }
  }
  if (state.scanCooldown > 0) state.scanCooldown -= dt;
  if (state.scanCard && state.time > state.scanCard.until) state.scanCard = null;

  // Mining (hold H).
  const mineResult = stepMining(state, input.mineHeld, dt);
  if (mineResult === 'unit') {
    const target = state.mineTarget;
    state.events.push(target && target.planet.resource === 'crystal' ? 'crystal' : 'pickup');
    if (target) floatText(state, target.pos.x, target.pos.y - 30, '+1', '#f2c94c');
  } else if (mineResult === 'depleted') {
    banner(state, 'PLANET HABIS DITAMBANG', 'Cari planet lain di sistem ini', '#93a0b8');
  }

  // Fuel empty: rescue or game over.
  if (state.fuel <= 0 && !state.rescueOffered) {
    if (state.res.titanium >= 15) {
      state.rescueOffered = true;
      banner(state, 'FUEL HABIS!', 'Tekan R — rescue tug (-15 Titanium)', '#ff6b5e');
      state.log.push({ day: state.day, text: 'Fuel habis — kapal melayang. Rescue tug siap membantu.' });
    } else {
      gameOver(state, 'fuel');
      return;
    }
  }
  if (state.rescueOffered && (actions & ACTION_RESTART)) {
    state.res.titanium -= 15;
    state.fuel = 50;
    state.score = Math.max(0, state.score - 50);
    state.day += 1;
    const home = state.systems[0];
    state.current = 0;
    state.ship.x = home.station.x + 70;
    state.ship.y = home.station.y + 70;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.rescueOffered = false;
    banner(state, 'RESCUE TUG DATANG', 'Kapal ditarik ke Mercusuar — fuel 50', '#4fc3f7');
    state.log.push({ day: state.day, text: 'Rescue tug menarik kapal ke Mercusuar (-15 Titanium, -50 skor).' });
    state.events.push('jump');
    if (state.day > MISSION_DAYS) {
      gameOver(state, 'time');
      return;
    }
  }

  // Quests and charting.
  const before = state.quests.filter((q) => q.done).length;
  refreshCharted(state);
  const done = refreshQuests(state);
  if (done.length > 0) {
    const q = state.quests.find((x) => x.id === done[0]);
    banner(state, 'MISI SELESAI', q.title, '#7ee787');
    state.events.push('discovery');
  }
  if (state.quests.filter((q) => q.done).length > before && allQuestsDone(state) && !state.artifactCollected) {
    // Artifact quest completes only by collecting; nothing extra here.
  }

  // Particles, floating texts, banners, shake.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floats.length - 1; i >= 0; i -= 1) {
    const f = state.floats[i];
    f.y -= 30 * dt;
    f.life -= dt;
    if (f.life <= 0) state.floats.splice(i, 1);
  }
  for (let i = state.banners.length - 1; i >= 0; i -= 1) {
    state.banners[i].life -= dt;
    if (state.banners[i].life <= 0) state.banners.splice(i, 1);
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
}

/** The one-line context prompt under the ship ("E — SCAN …", "H — MINING …"). */
export function contextPrompt(state) {
  if (state.mode !== 'play') return '';
  const system = state.systems[state.current];
  if (state.rescueOffered) return 'R — PANGGIL RESCUE TUG  (-15 Titanium)';
  const dArt = Math.hypot(state.ship.x - system.anomaly.x, state.ship.y - system.anomaly.y);
  if (artifactReady(state) && system.anomaly.kind === 'artifact' && dArt < 120) return 'E — RAKIT ARTEFAK PELITA';
  if (nearStation(state)) return 'E — DOCK  Stasiun ' + system.station.name + '  (jual/beli upgrade)';
  const mine = mineTarget(state);
  if (mine) return `H (tahan) — MINING ${mine.planet.name}  ${mine.planet.mined}/${mine.planet.amount}`;
  const scan = scanTarget(state);
  if (scan) {
    if (scan.kind === 'planet') return `E — SCAN ${scan.planet.name}`;
    return `E — SCAN Anomali: ${scan.anomaly.name}`;
  }
  return '';
}

export { canJump, doJump };
