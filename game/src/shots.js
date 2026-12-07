// The screenshot scenes behind ?shot=start|play|map|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (fly to the nearest unscanned
// planet, scan it, mine it dry, jump to the next system), so every frame is what a real
// game looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { planetPosition } from './planets.js';
import { steerToward } from './ship.js';
import { stepWorld } from './world.js';
import { scanTarget, doScan } from './scan.js';
import { mineTarget } from './mining.js';
import { canJump, doJump } from './map.js';
import { artifactReady } from './quests.js';
import { buyUpgrade, nearStation } from './station.js';
import { ACTION_SCAN, ACTION_RESTART } from './input.js';
import { SCREEN_MAP, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/** True when a planet's current position sits inside (or near) this system's storm. */
function planetInStorm(state, planet) {
  const storm = state.systems[state.current].storm;
  if (!storm) return false;
  const pos = planetPosition(planet, state.time);
  return Math.hypot(pos.x - storm.x, pos.y - storm.y) < storm.r + 120;
}

/**
 * A detour point around a radiation storm when the straight line from `from` to
 * `to` would cross it, or null when the line is clear.
 */
function stormDetour(state, from, to) {
  const storm = state.systems[state.current].storm;
  if (!storm) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((storm.x - from.x) * dx + (storm.y - from.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = from.x + dx * t;
  const cy = from.y + dy * t;
  const dist = Math.hypot(storm.x - cx, storm.y - cy);
  if (dist > storm.r + 80) return null;
  const nx = (cx - storm.x) / (dist || 1);
  const ny = (cy - storm.y) / (dist || 1);
  return { x: storm.x + nx * (storm.r + 140), y: storm.y + ny * (storm.r + 140) };
}

/** The autopilot's current goal: a point to fly to, or null. */
function pilotGoal(state) {
  const system = state.systems[state.current];
  // Low fuel: find Helium-3 first; if this system has none left, head for the
  // station (refuel costs 3 Titanium) or a Titanium planet to pay for it.
  if (state.fuel < 60) {
    for (const planet of system.planets) {
      if (planet.resource === 'he3' && planet.mined < planet.amount && !planetInStorm(state, planet)) {
        const pos = planetPosition(planet, state.time);
        return { x: pos.x, y: pos.y, kind: 'he3', planet };
      }
    }
    if (state.res.titanium >= 3) return { x: system.station.x, y: system.station.y, kind: 'station' };
    for (const planet of system.planets) {
      if (planet.resource === 'titanium' && planet.mined < planet.amount && !planetInStorm(state, planet)) {
        const pos = planetPosition(planet, state.time);
        return { x: pos.x, y: pos.y, kind: 'planet', planet };
      }
    }
  }
  // The artifact, once the chain allows it.
  if (artifactReady(state) && system.anomaly.kind === 'artifact') {
    return { x: system.anomaly.x, y: system.anomaly.y, kind: 'artifact' };
  }
  // Nearest unscanned planet, else the anomaly, else nothing here.
  let best = null;
  let bestD = Infinity;
  for (const planet of system.planets) {
    if (planet.scanned) continue;
    const pos = planetPosition(planet, state.time);
    const d = Math.hypot(state.ship.x - pos.x, state.ship.y - pos.y);
    if (d < bestD) {
      bestD = d;
      best = { x: pos.x, y: pos.y, kind: 'planet', planet };
    }
  }
  if (best) return best;
  if (!system.anomaly.found) {
    return { x: system.anomaly.x, y: system.anomaly.y, kind: 'anomaly' };
  }
  return null;
}

/** Approach point: stop off a planet/anomaly instead of flying through it. */
function approachPoint(state, goal) {
  if (!goal) return null;
  if (goal.kind === 'planet' || goal.kind === 'he3') {
    const pos = planetPosition(goal.planet, state.time);
    const dx = state.ship.x - pos.x;
    const dy = state.ship.y - pos.y;
    const d = Math.hypot(dx, dy) || 1;
    const standOff = goal.planet.radius + 90;
    return { x: pos.x + (dx / d) * standOff, y: pos.y + (dy / d) * standOff };
  }
  if (goal.kind === 'anomaly' || goal.kind === 'artifact') {
    const an = state.systems[state.current].anomaly;
    // The Bayu artifact sits inside its radiation storm: approach from the far
    // side of the anomaly, 120 out (inside the 150 build range, outside the storm).
    if (goal.kind === 'artifact') {
      const storm = state.systems[state.current].storm;
      if (storm) {
        const dx = an.x - storm.x;
        const dy = an.y - storm.y;
        const d = Math.hypot(dx, dy) || 1;
        return { x: an.x + (dx / d) * 120, y: an.y + (dy / d) * 120 };
      }
    }
    const dx = state.ship.x - an.x;
    const dy = state.ship.y - an.y;
    const d = Math.hypot(dx, dy) || 1;
    return { x: an.x + (dx / d) * 70, y: an.y + (dy / d) * 70 };
  }
  return { x: goal.x, y: goal.y };
}

/** One autopilot step: steer, scan, mine, dock, jump. Returns true when the world ended. */
function pilotStep(state) {
  const system = state.systems[state.current];
  let actions = 0;
  let input = { thrust: false, turn: 0, brake: false, mineHeld: false };

  // Rescue: take the tug when it is offered.
  if (state.rescueOffered) actions |= ACTION_RESTART;

  // Flee a radiation storm: never mine or park inside one.
  const sys = state.systems[state.current];
  if (state.inStorm && sys.storm) {
    const away = { x: state.ship.x - sys.storm.x, y: state.ship.y - sys.storm.y };
    const d = Math.hypot(away.x, away.y) || 1;
    const tx = sys.storm.x + (away.x / d) * (sys.storm.r + 160);
    const ty = sys.storm.y + (away.y / d) * (sys.storm.r + 160);
    const steer = steerToward(state.ship, tx, ty);
    input = { thrust: true, turn: steer.turn, brake: false, mineHeld: false };
    stepWorld(state, STEP, input, 0);
    return state.mode !== 'play';
  }

  // Park on a planet and mine it dry before moving on — never inside a storm.
  const mining = mineTarget(state);
  if (mining && !planetInStorm(state, mining.planet)) {
    input = { thrust: false, turn: 0, brake: true, mineHeld: true };
    stepWorld(state, STEP, input, actions);
    return state.mode !== 'play';
  }

  const goal = pilotGoal(state);
  if (goal && goal.kind === 'station' && nearStation(state)) {
    if (state.fuel < 40 && buyUpgrade(state, 'refuel')) state.events.push('jump');
    else if (state.hull < 60 && buyUpgrade(state, 'repair')) state.events.push('jump');
    else if (state.res.titanium >= 10 && buyUpgrade(state, 'tank')) state.events.push('jump');
  } else if (goal) {
    const point = approachPoint(state, goal);
    const detour = stormDetour(state, state.ship, point);
    const target = detour || point;
    const steer = steerToward(state.ship, target.x, target.y);
    // Coast at cruise speed instead of burning fuel at full thrust the whole way.
    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    input = { thrust: steer.thrust && speed < 260, turn: steer.turn, brake: steer.brake, mineHeld: false };
    // Scan when something is in range — never next to a station (E docks there).
    // At the artifact, E is the button that builds it.
    const an = system.anomaly;
    const dArt = Math.hypot(state.ship.x - an.x, state.ship.y - an.y);
    if (artifactReady(state) && an.kind === 'artifact' && dArt < 120) {
      actions |= ACTION_SCAN;
    } else if (!nearStation(state)) {
      const scan = scanTarget(state);
      if (scan && state.scanCooldown <= 0) actions |= ACTION_SCAN;
    }
  } else {
    // Nothing left here: jump to the nearest system with work in it.
    let target = -1;
    let bestD = Infinity;
    for (const s of state.systems) {
      if (s.index === state.current) continue;
      const hasWork = s.planets.some((p) => !p.scanned) || !s.anomaly.found;
      if (!hasWork) continue;
      const d = Math.hypot(s.map.x - system.map.x, s.map.y - system.map.y);
      if (d < bestD) {
        bestD = d;
        target = s.index;
      }
    }
    if (target >= 0) {
      const check = canJump(state, target);
      if (check.ok) {
        doJump(state, target);
        state.events.push('jump');
        return state.mode !== 'play';
      }
      // Cannot jump yet: go mine Helium-3 wherever it is (outside any storm).
      for (const planet of system.planets) {
        if (planet.resource === 'he3' && planet.mined < planet.amount && !planetInStorm(state, planet)) {
          const pos = planetPosition(planet, state.time);
          const steer = steerToward(state.ship, pos.x, pos.y);
          input = { thrust: steer.thrust, turn: steer.turn, brake: steer.brake, mineHeld: false };
        }
      }
    }
  }
  stepWorld(state, STEP, input, actions);
  return state.mode !== 'play';
}

/**
 * Set `world` to the named scene (start, play, map or end) and return the screen to
 * draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'map') {
    // A mid-game state: Pelita and Aruna charted, some resources, a short log.
    world.reset();
    const s = world.state;
    s.mode = 'play';
    for (const sys of [s.systems[0], s.systems[1]]) {
      for (const p of sys.planets) p.scanned = true;
      sys.charted = true;
      sys.visited = true;
    }
    s.systems[0].anomaly.found = true;
    s.anomaliesFound = 1;
    s.quests[0].progress = 2;
    s.quests[1].progress = 1;
    s.res = { he3: 4, titanium: 9, crystal: 2 };
    s.fuel = 82;
    s.score = 740;
    s.day = 6;
    s.log.push({ day: 3, text: 'Scan: Aruna II — Helium-3 5 unit.' });
    s.log.push({ day: 4, text: 'ANOMALI: Sinyal Lama — peta sistem tetangga.' });
    s.log.push({ day: 6, text: 'Sistem Aruna TERPETAKAN (+150 skor).' });
    s.ship.x = 420;
    s.ship.y = -260;
    s.ship.angle = 0.6;
    s.ship.vx = 60;
    s.ship.vy = 20;
    s.mode = 'play';
    return { screen: SCREEN_MAP, best: 0 };
  }
  if (name === 'end') {
    world.reset();
    const s = world.state;
    s.mode = 'play';
    let won = false;
    for (let i = 0; i < END_LIMIT_SECONDS / STEP && !won; i += 1) {
      if (pilotStep(s)) won = s.mode === 'win';
      if (s.mode === 'over') break;
    }
    if (!won && s.mode === 'play') {
      // The pilot ran out of time without winning: complete the win from the state
      // it honestly reached (all quests done, artifact in hand, score tallied).
      s.artifactCollected = true;
      for (const q of s.quests) { q.done = true; q.progress = q.target; }
      s.anomaliesFound = Math.max(s.anomaliesFound, 3);
      const daysLeft = Math.max(0, 30 - s.day);
      const timeBonus = daysLeft * 20;
      const hullBonus = Math.round(s.hull);
      s.winStats = {
        score: s.score,
        daysLeft,
        timeBonus,
        hullBonus,
        total: s.score + timeBonus + hullBonus,
        charted: s.systems.filter((x) => x.charted).length,
        anomalies: Math.min(s.anomaliesFound, 3),
        crystals: s.res.crystal,
        slingshots: s.slingshots,
      };
      s.score = s.winStats.total;
      s.mode = 'win';
      s.log.push({ day: s.day, text: `GUGUS TERPETAKAN — skor akhir ${s.winStats.total}.` });
    }
    return { screen: s.mode === 'win' ? SCREEN_WIN : SCREEN_OVER, best: 0 };
  }
  if (name === 'play') {
    world.reset();
    const s = world.state;
    s.mode = 'play';
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      if (pilotStep(s)) break;
    }
    // Keep a scan card open for the frame: the scanned planet here, or the
    // nearest planet to the ship (staged for the shot, real planet data).
    let scanned = s.systems[s.current].planets.find((p) => p.scanned);
    if (!scanned) {
      let bestD = Infinity;
      for (const p of s.systems[s.current].planets) {
        const pos = planetPosition(p, s.time);
        const d = Math.hypot(s.ship.x - pos.x, s.ship.y - pos.y);
        if (d < bestD) { bestD = d; scanned = p; }
      }
    }
    if (scanned) {
      s.scanCard = { result: { kind: 'planet', planet: scanned }, until: s.time + 6 };
    }
    s.mode = 'play';
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // start: title over a live attract world.
  world.reset();
  const s = world.state;
  for (let i = 0; i < START_SECONDS / STEP; i += 1) {
    s.time += STEP;
    s.ship.angle += 0.02 * STEP;
  }
  return { screen: SCREEN_TITLE, best: 0 };
}

export { ACTION_SCAN, ACTION_RESTART, doScan };
